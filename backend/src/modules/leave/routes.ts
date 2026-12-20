import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser, type AuthUser } from '../../middleware/auth.js';
import { parseQuery, validateBody } from '../../middleware/validate.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { isoDate, paged, pagination, uuid } from '../../lib/common.js';
import { can } from '../../auth/rbac.js';
import { companyParts, dateOnly, toISODate } from '../../lib/time.js';
import { audit } from '../../lib/audit.js';
import { hrUserIds, notifyEmployees, notifyUsers } from '../notifications/service.js';
import { assertCanReadEmployee } from '../employees/service.js';
import { balancesFor, getOrCreateBalance, pendingDays, workingDays } from './service.js';

export const leaveRouter = Router();

// ── Leave types ──

const typeSchema = z.object({
  code: z.string().trim().min(1).max(30).toUpperCase(),
  nameEn: z.string().trim().min(1).max(100),
  nameAr: z.string().trim().min(1).max(100),
  annualDays: z.number().int().min(0).max(365),
  isPaid: z.boolean().default(true),
  requiresAttachment: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

leaveRouter.get('/types', async (_req, res) => {
  res.json(await prisma.leaveType.findMany({ orderBy: { nameEn: 'asc' } }));
});

leaveRouter.post('/types', authorize('leave.configure'), validateBody(typeSchema), async (req, res) => {
  const t = await prisma.leaveType.create({ data: req.body });
  await audit(currentUser(req).id, 'leave_type.create', 'LeaveType', t.id);
  res.status(201).json(t);
});

leaveRouter.patch('/types/:id', authorize('leave.configure'), validateBody(typeSchema.partial()), async (req, res) => {
  const t = await prisma.leaveType.update({ where: { id: req.params.id as string }, data: req.body });
  await audit(currentUser(req).id, 'leave_type.update', 'LeaveType', t.id, req.body);
  res.json(t);
});

// ── Balances ──

const yearQuery = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() });

leaveRouter.get('/balances/me', authorize('leave.self'), async (req, res) => {
  const me = currentUser(req);
  if (!me.employeeId) throw badRequest('Your account is not linked to an employee profile');
  const { year } = parseQuery(yearQuery, req);
  res.json(await balancesFor(me.employeeId, year ?? companyParts().year));
});

leaveRouter.get('/balances/:employeeId', async (req, res) => {
  const employeeId = req.params.employeeId as string;
  await assertCanReadEmployee(currentUser(req), employeeId);
  const { year } = parseQuery(yearQuery, req);
  res.json(await balancesFor(employeeId, year ?? companyParts().year));
});

const balanceAdjustSchema = z.object({ leaveTypeId: uuid, year: z.number().int(), entitled: z.number().min(0).max(365) });

leaveRouter.put('/balances/:employeeId', authorize('leave.configure'), validateBody(balanceAdjustSchema), async (req, res) => {
  const employeeId = req.params.employeeId as string;
  const b = req.body as z.infer<typeof balanceAdjustSchema>;
  const row = await prisma.leaveBalance.upsert({
    where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId: b.leaveTypeId, year: b.year } },
    update: { entitled: b.entitled },
    create: { employeeId, leaveTypeId: b.leaveTypeId, year: b.year, entitled: b.entitled },
  });
  await audit(currentUser(req).id, 'leave_balance.adjust', 'LeaveBalance', row.id, b);
  res.json(row);
});

// ── Requests ──

const requestInclude = {
  leaveType: true,
  employee: {
    select: {
      id: true, employeeNo: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, managerId: true,
      department: { select: { id: true, nameEn: true, nameAr: true } },
    },
  },
  approver: { select: { id: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } },
} satisfies Prisma.LeaveRequestInclude;

const createRequestSchema = z
  .object({ leaveTypeId: uuid, startDate: isoDate, endDate: isoDate, reason: z.string().trim().max(1000).optional() })
  .refine((b) => b.startDate <= b.endDate, { message: 'End date must be on or after start date', path: ['endDate'] })
  .refine((b) => b.startDate.getUTCFullYear() === b.endDate.getUTCFullYear(), {
    message: 'A request cannot span two calendar years; split it in two',
    path: ['endDate'],
  });

leaveRouter.post('/requests', authorize('leave.self'), validateBody(createRequestSchema), async (req, res) => {
  const me = currentUser(req);
  if (!me.employeeId) throw badRequest('Your account is not linked to an employee profile');
  const b = req.body as z.infer<typeof createRequestSchema>;
  const employeeId = me.employeeId;

  const type = await prisma.leaveType.findUnique({ where: { id: b.leaveTypeId } });
  if (!type || !type.isActive) throw badRequest('Unknown or inactive leave type');
  const days = await workingDays(employeeId, b.startDate, b.endDate);
  if (days === 0) throw badRequest('The selected dates contain no working days');

  const overlap = await prisma.leaveRequest.findFirst({
    where: { employeeId, status: { in: ['PENDING', 'APPROVED'] }, startDate: { lte: b.endDate }, endDate: { gte: b.startDate } },
  });
  if (overlap) throw conflict('You already have a leave request for some of these dates');

  const year = b.startDate.getUTCFullYear();
  const created = await prisma.$transaction(async (tx) => {
    const bal = await getOrCreateBalance(tx, employeeId, type.id, year);
    const pending = await pendingDays(tx, employeeId, type.id, year);
    const remaining = bal.entitled.minus(bal.used).minus(pending);
    if (remaining.lessThan(days)) {
      throw badRequest(`Insufficient balance: ${remaining.toString()} day(s) available, ${days} requested`);
    }
    return tx.leaveRequest.create({
      data: { employeeId, leaveTypeId: type.id, startDate: b.startDate, endDate: b.endDate, days, reason: b.reason },
      include: requestInclude,
    });
  });

  const e = created.employee;
  const notice = {
    type: 'LEAVE_REQUESTED' as const,
    titleEn: 'New leave request',
    titleAr: 'طلب إجازة جديد',
    bodyEn: `${e.firstNameEn} ${e.lastNameEn} requested ${type.nameEn} (${days} day(s)) from ${toISODate(b.startDate)}`,
    bodyAr: `${e.firstNameAr ?? e.firstNameEn} ${e.lastNameAr ?? e.lastNameEn} طلب ${type.nameAr} (${days} يوم) من ${toISODate(b.startDate)}`,
    data: { leaveRequestId: created.id },
  };
  if (e.managerId) await notifyEmployees([e.managerId], notice);
  else await notifyUsers(await hrUserIds(), notice);
  res.status(201).json(created);
});

/** Whether `user` may approve/reject this request. Nobody decides their own request. */
function canDecide(user: AuthUser, r: { employeeId: string; employee: { managerId: string | null } }) {
  if (r.employeeId === user.employeeId) return false;
  if (can(user.role, 'leave.approve.all')) return true;
  return can(user.role, 'leave.approve.team') && !!user.employeeId && r.employee.managerId === user.employeeId;
}

leaveRouter.get('/requests', async (req, res) => {
  const me = currentUser(req);
  const q = parseQuery(
    pagination.extend({
      scope: z.enum(['mine', 'approvals', 'all']).default('mine'),
      status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
      employeeId: uuid.optional(),
    }),
    req,
  );
  let where: Prisma.LeaveRequestWhereInput;
  if (q.scope === 'mine') {
    where = { employeeId: me.employeeId ?? '__none__' };
  } else if (q.scope === 'approvals') {
    // Requests this user can act on (never their own).
    if (can(me.role, 'leave.approve.all')) where = { employeeId: { not: me.employeeId ?? '__none__' } };
    else if (can(me.role, 'leave.approve.team')) where = { employee: { managerId: me.employeeId ?? '__none__' } };
    else throw forbidden();
  } else {
    if (!can(me.role, 'leave.approve.all')) throw forbidden();
    where = {};
  }
  where = { AND: [where, q.status ? { status: q.status } : {}, q.employeeId ? { employeeId: q.employeeId } : {}] };
  const [items, total] = await prisma.$transaction([
    prisma.leaveRequest.findMany({
      where,
      include: requestInclude,
      orderBy: [{ createdAt: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.leaveRequest.count({ where }),
  ]);
  res.json(paged(items, total, q.page, q.pageSize));
});

leaveRouter.get('/requests/:id', async (req, res) => {
  const me = currentUser(req);
  const r = await prisma.leaveRequest.findUnique({ where: { id: req.params.id as string }, include: requestInclude });
  if (!r) throw notFound('Leave request');
  if (r.employeeId !== me.employeeId && !canDecide(me, r)) throw forbidden();
  res.json(r);
});

const decisionSchema = z.object({ note: z.string().trim().max(1000).optional() });

async function decide(user: AuthUser, id: string, approve: boolean, note?: string) {
  const result = await prisma.$transaction(async (tx) => {
    const r = await tx.leaveRequest.findUnique({ where: { id }, include: requestInclude });
    if (!r) throw notFound('Leave request');
    if (!canDecide(user, r)) throw forbidden('You cannot decide on this request');
    if (r.status !== 'PENDING') throw conflict(`This request is already ${r.status.toLowerCase()}`);

    if (approve) {
      const year = r.startDate.getUTCFullYear();
      const bal = await getOrCreateBalance(tx, r.employeeId, r.leaveTypeId, year);
      const otherPending = await pendingDays(tx, r.employeeId, r.leaveTypeId, year, r.id);
      if (bal.entitled.minus(bal.used).minus(otherPending).lessThan(r.days)) {
        throw conflict('Insufficient balance to approve this request');
      }
      await tx.leaveBalance.update({ where: { id: bal.id }, data: { used: { increment: r.days } } });
    }
    // Guard against a concurrent decision.
    const updated = await tx.leaveRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: approve ? 'APPROVED' : 'REJECTED', approverId: user.employeeId, decidedAt: new Date(), decisionNote: note },
    });
    if (!updated.count) throw conflict('This request was already decided');
    if (approve && r.employee) {
      const today = dateOnly(companyParts().date);
      if (r.startDate <= today) {
        // Leave that already started: mark the employee as on leave.
        await tx.employee.updateMany({ where: { id: r.employeeId, status: 'ACTIVE' }, data: { status: 'ON_LEAVE' } });
      }
    }
    return tx.leaveRequest.findUniqueOrThrow({ where: { id }, include: requestInclude });
  });

  await notifyEmployees([result.employeeId], {
    type: approve ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
    titleEn: approve ? 'Leave approved' : 'Leave rejected',
    titleAr: approve ? 'تمت الموافقة على الإجازة' : 'تم رفض الإجازة',
    bodyEn: `${result.leaveType.nameEn}: ${toISODate(result.startDate)} → ${toISODate(result.endDate)}${note ? ` — ${note}` : ''}`,
    bodyAr: `${result.leaveType.nameAr}: ${toISODate(result.startDate)} ← ${toISODate(result.endDate)}${note ? ` — ${note}` : ''}`,
    data: { leaveRequestId: result.id },
  });
  await audit(user.id, approve ? 'leave.approve' : 'leave.reject', 'LeaveRequest', id, { note });
  return result;
}

leaveRouter.post('/requests/:id/approve', validateBody(decisionSchema), async (req, res) => {
  res.json(await decide(currentUser(req), req.params.id as string, true, req.body.note));
});

leaveRouter.post('/requests/:id/reject', validateBody(decisionSchema), async (req, res) => {
  res.json(await decide(currentUser(req), req.params.id as string, false, req.body.note));
});

/** Employee withdraws a pending request, or an approved one that has not started yet. */
leaveRouter.post('/requests/:id/cancel', async (req, res) => {
  const me = currentUser(req);
  const id = req.params.id as string;
  const r = await prisma.$transaction(async (tx) => {
    const r = await tx.leaveRequest.findUnique({ where: { id } });
    if (!r) throw notFound('Leave request');
    if (r.employeeId !== me.employeeId) throw forbidden();
    const today = dateOnly(companyParts().date);
    if (r.status === 'APPROVED') {
      if (r.startDate <= today) throw conflict('Leave that has already started cannot be cancelled');
      const bal = await getOrCreateBalance(tx, r.employeeId, r.leaveTypeId, r.startDate.getUTCFullYear());
      await tx.leaveBalance.update({ where: { id: bal.id }, data: { used: { decrement: r.days } } });
    } else if (r.status !== 'PENDING') {
      throw conflict(`This request is already ${r.status.toLowerCase()}`);
    }
    return tx.leaveRequest.update({ where: { id }, data: { status: 'CANCELLED' }, include: requestInclude });
  });
  await audit(me.id, 'leave.cancel', 'LeaveRequest', id);
  res.json(r);
});
