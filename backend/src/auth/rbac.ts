import type { Role } from '@prisma/client';

export const PERMISSIONS = [
  'users.manage',
  'org.manage', // departments & positions
  'employees.read.all',
  'employees.read.team',
  'employees.write',
  'attendance.self',
  'attendance.read.all',
  'attendance.read.team',
  'attendance.configure',
  'leave.self',
  'leave.approve.all',
  'leave.approve.team',
  'leave.configure',
  'payroll.manage',
  'payslips.self',
  'reports.all',
  'reports.team',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const SELF: Permission[] = ['attendance.self', 'leave.self', 'payslips.self'];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  ADMIN: new Set(PERMISSIONS),
  HR: new Set<Permission>([
    ...SELF,
    'org.manage',
    'employees.read.all',
    'employees.write',
    'attendance.read.all',
    'attendance.configure',
    'leave.approve.all',
    'leave.configure',
    'payroll.manage',
    'reports.all',
  ]),
  MANAGER: new Set<Permission>([
    ...SELF,
    'employees.read.team',
    'attendance.read.team',
    'leave.approve.team',
    'reports.team',
  ]),
  EMPLOYEE: new Set<Permission>(SELF),
};

export const can = (role: Role, perm: Permission) => ROLE_PERMISSIONS[role].has(perm);

export const permissionsFor = (role: Role) => [...ROLE_PERMISSIONS[role]];
