import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { can } from '../../auth/rbac.js';
import type { AuthUser } from '../../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';

/**
 * Row-level scope for employee data:
 *  - employees.read.all  → everyone
 *  - employees.read.team → self + direct reports
 *  - otherwise           → self only
 */
export function employeeScope(user: AuthUser): Prisma.EmployeeWhereInput {
  if (can(user.role, 'employees.read.all')) return {};
  const me = user.employeeId ?? '__none__';
  if (can(user.role, 'employees.read.team')) return { OR: [{ id: me }, { managerId: me }] };
  return { id: me };
}

export async function assertCanReadEmployee(user: AuthUser, employeeId: string) {
  const found = await prisma.employee.findFirst({
    where: { AND: [{ id: employeeId }, employeeScope(user)] },
    select: { id: true },
  });
  if (!found) {
    // Hide existence from users without access.
    const exists = await prisma.employee.count({ where: { id: employeeId } });
    throw exists ? forbidden() : notFound('Employee');
  }
}

/** Rejects a manager assignment that would point to self or create a reporting cycle. */
export async function assertValidManager(employeeId: string | null, managerId: string | null | undefined) {
  if (!managerId) return;
  if (employeeId && managerId === employeeId) throw badRequest('An employee cannot manage themselves');
  let cursor: string | null = managerId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const row: { managerId: string | null } | null = await prisma.employee.findUnique({
      where: { id: cursor },
      select: { managerId: true },
    });
    if (!row) throw badRequest('Manager not found');
    if (employeeId && row.managerId === employeeId) throw badRequest('This would create a reporting cycle');
    cursor = row.managerId;
  }
}

export const employeeListSelect = {
  id: true,
  employeeNo: true,
  firstNameEn: true,
  lastNameEn: true,
  firstNameAr: true,
  lastNameAr: true,
  workEmail: true,
  phone: true,
  status: true,
  employmentType: true,
  hireDate: true,
  department: { select: { id: true, nameEn: true, nameAr: true } },
  position: { select: { id: true, titleEn: true, titleAr: true } },
  manager: { select: { id: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } },
} satisfies Prisma.EmployeeSelect;

export const employeeDetailInclude = {
  department: { select: { id: true, nameEn: true, nameAr: true } },
  position: { select: { id: true, titleEn: true, titleAr: true } },
  manager: { select: { id: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } },
  schedule: true,
  user: { select: { id: true, email: true, role: true, isActive: true, lastLoginAt: true } },
  _count: { select: { directReports: true, documents: true } },
} satisfies Prisma.EmployeeInclude;
