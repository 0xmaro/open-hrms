import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser } from '../../middleware/auth.js';
import { parseQuery, validateBody } from '../../middleware/validate.js';
import { forbidden, notFound } from '../../lib/errors.js';
import { paged } from '../../lib/common.js';
import { hashPassword } from '../../lib/password.js';
import { can } from '../../auth/rbac.js';
import { audit } from '../../lib/audit.js';
import {
  createEmployeeSchema,
  listEmployeesQuery,
  statusSchema,
  updateEmployeeSchema,
} from './schemas.js';
import {
  assertCanReadEmployee,
  assertValidManager,
  employeeDetailInclude,
  employeeListSelect,
  employeeScope,
} from './service.js';

export const employeesRouter = Router();

employeesRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const q = parseQuery(listEmployeesQuery, req);
  const filters: Prisma.EmployeeWhereInput[] = [employeeScope(user)];
  if (q.departmentId) filters.push({ departmentId: q.departmentId });
  if (q.status) filters.push({ status: q.status });
  if (q.managerId) filters.push({ managerId: q.managerId });
  if (q.q) {
    const contains = { contains: q.q, mode: 'insensitive' as const };
    filters.push({
      OR: [
        { firstNameEn: contains },
        { lastNameEn: contains },
        { firstNameAr: contains },
        { lastNameAr: contains },
        { workEmail: contains },
        { employeeNo: contains },
      ],
    });
  }
  const where = { AND: filters };
  const [items, total] = await prisma.$transaction([
    prisma.employee.findMany({
      where,
      select: employeeListSelect,
      orderBy: [{ firstNameEn: 'asc' }, { lastNameEn: 'asc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.employee.count({ where }),
  ]);
  res.json(paged(items, total, q.page, q.pageSize));
});

employeesRouter.get('/:id', async (req, res) => {
  const id = req.params.id as string;
  await assertCanReadEmployee(currentUser(req), id);
  const e = await prisma.employee.findUnique({ where: { id }, include: employeeDetailInclude });
  if (!e) throw notFound('Employee');
  res.json(e);
});

employeesRouter.get('/:id/team', async (req, res) => {
  const id = req.params.id as string;
  await assertCanReadEmployee(currentUser(req), id);
  res.json(
    await prisma.employee.findMany({
      where: { managerId: id },
      select: employeeListSelect,
      orderBy: { firstNameEn: 'asc' },
    }),
  );
});

employeesRouter.post('/', authorize('employees.write'), validateBody(createEmployeeSchema), async (req, res) => {
  const user = currentUser(req);
  const { account, ...data } = req.body as z.infer<typeof createEmployeeSchema>;
  await assertValidManager(null, data.managerId);
  // Only admins may hand out ADMIN or HR accounts.
  if (account && ['ADMIN', 'HR'].includes(account.role) && !can(user.role, 'users.manage')) {
    throw forbidden('Only administrators can create ADMIN or HR accounts');
  }
  const passwordHash = account ? await hashPassword(account.password) : null;

  const employee = await prisma.$transaction(async (tx) => {
    const e = await tx.employee.create({ data });
    if (account && passwordHash) {
      await tx.user.create({
        data: {
          email: data.workEmail,
          passwordHash,
          role: account.role,
          preferredLocale: account.preferredLocale,
          employeeId: e.id,
        },
      });
    }
    return tx.employee.findUniqueOrThrow({ where: { id: e.id }, include: employeeDetailInclude });
  });
  await audit(user.id, 'employee.create', 'Employee', employee.id, { withAccount: !!account });
  res.status(201).json(employee);
});

employeesRouter.patch('/:id', authorize('employees.write'), validateBody(updateEmployeeSchema), async (req, res) => {
  const id = req.params.id as string;
  const data = req.body as z.infer<typeof updateEmployeeSchema>;
  await assertValidManager(id, data.managerId);
  const e = await prisma.employee.update({ where: { id }, data, include: employeeDetailInclude });
  await audit(currentUser(req).id, 'employee.update', 'Employee', id, Object.keys(data));
  res.json(e);
});

/** Lifecycle changes: onboarding → active → offboarding → terminated, etc. */
employeesRouter.post('/:id/status', authorize('employees.write'), validateBody(statusSchema), async (req, res) => {
  const id = req.params.id as string;
  const { status, endDate, note } = req.body as z.infer<typeof statusSchema>;
  const existing = await prisma.employee.findUnique({ where: { id }, include: { user: true } });
  if (!existing) throw notFound('Employee');

  const e = await prisma.$transaction(async (tx) => {
    // Update the login first so the returned employee shows the new account state.
    if (existing.user) {
      const disable = status === 'TERMINATED' || status === 'SUSPENDED';
      await tx.user.update({ where: { id: existing.user.id }, data: { isActive: !disable } });
      if (disable) {
        await tx.refreshToken.updateMany({
          where: { userId: existing.user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }
    return tx.employee.update({
      where: { id },
      data: {
        status,
        endDate: status === 'TERMINATED' ? (endDate ?? new Date()) : (endDate ?? existing.endDate),
      },
      include: employeeDetailInclude,
    });
  });
  await audit(currentUser(req).id, 'employee.status', 'Employee', id, { from: existing.status, to: status, note });
  res.json(e);
});
