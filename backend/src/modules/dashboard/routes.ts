import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser } from '../../middleware/auth.js';
import { companyParts, dateOnly } from '../../lib/time.js';
import { balancesFor } from '../leave/service.js';

export const dashboardRouter = Router();

const empSelect = {
  id: true, employeeNo: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true,
  department: { select: { id: true, nameEn: true, nameAr: true } },
  position: { select: { id: true, titleEn: true, titleAr: true } },
} as const;

/** Today's punch status for a set of employees: present / late / not yet in / on leave. */
async function todayStatus(employeeWhere: object) {
  const local = companyParts();
  const today = dateOnly(local.date);
  const employees = await prisma.employee.findMany({
    where: { ...employeeWhere, status: { in: ['ACTIVE', 'ON_LEAVE', 'ONBOARDING', 'OFFBOARDING'] } },
    select: { ...empSelect, attendance: { where: { date: today } } },
  });
  const onLeave = await prisma.leaveRequest.findMany({
    where: { employeeId: { in: employees.map((e) => e.id) }, status: 'APPROVED', startDate: { lte: today }, endDate: { gte: today } },
    select: { employeeId: true },
  });
  const leaveSet = new Set(onLeave.map((l) => l.employeeId));
  const rows = employees.map(({ attendance, ...e }) => {
    const rec = attendance[0];
    const state = leaveSet.has(e.id) ? 'ON_LEAVE' : rec?.checkIn ? (rec.lateMinutes > 0 ? 'LATE' : 'PRESENT') : 'NOT_IN';
    return { employee: e, state, checkIn: rec?.checkIn ?? null, checkOut: rec?.checkOut ?? null, lateMinutes: rec?.lateMinutes ?? 0 };
  });
  const count = (s: string) => rows.filter((r) => r.state === s).length;
  return {
    date: local.date,
    total: rows.length,
    present: count('PRESENT'),
    late: count('LATE'),
    notIn: count('NOT_IN'),
    onLeave: count('ON_LEAVE'),
    rows,
  };
}

dashboardRouter.get('/me', async (req, res) => {
  const me = currentUser(req);
  if (!me.employeeId) {
    return res.json({ employee: null });
  }
  const local = companyParts();
  const [employee, today, balances, pendingRequests, unread, latestPayslip] = await Promise.all([
    prisma.employee.findUnique({ where: { id: me.employeeId }, select: empSelect }),
    prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: me.employeeId, date: dateOnly(local.date) } } }),
    balancesFor(me.employeeId, local.year),
    prisma.leaveRequest.count({ where: { employeeId: me.employeeId, status: 'PENDING' } }),
    prisma.notification.count({ where: { userId: me.id, readAt: null } }),
    prisma.payslip.findFirst({
      where: { employeeId: me.employeeId, run: { status: { in: ['APPROVED', 'PAID'] } } },
      include: { run: { select: { periodYear: true, periodMonth: true, status: true } } },
      orderBy: [{ run: { periodYear: 'desc' } }, { run: { periodMonth: 'desc' } }],
    }),
  ]);
  res.json({ date: local.date, employee, today, balances, pendingRequests, unreadNotifications: unread, latestPayslip });
});

dashboardRouter.get('/manager', authorize('reports.team', 'reports.all'), async (req, res) => {
  const me = currentUser(req);
  const managerId = me.employeeId ?? '__none__';
  const [team, pendingApprovals] = await Promise.all([
    todayStatus({ managerId }),
    prisma.leaveRequest.findMany({
      where: { status: 'PENDING', employee: { managerId } },
      include: { leaveType: true, employee: { select: empSelect } },
      orderBy: { createdAt: 'asc' },
      take: 20,
    }),
  ]);
  res.json({ team, pendingApprovals });
});

dashboardRouter.get('/hr', authorize('reports.all'), async (_req, res) => {
  const local = companyParts();
  const today = dateOnly(local.date);
  const monthStart = new Date(Date.UTC(local.year, local.month - 1, 1));
  const in30 = new Date(today.getTime() + 30 * 86_400_000);
  const [byStatus, byDept, departments, attendance, pendingLeave, upcomingLeave, newHires, lastRun] = await Promise.all([
    prisma.employee.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.employee.groupBy({ by: ['departmentId'], where: { status: { not: 'TERMINATED' } }, _count: { _all: true } }),
    prisma.department.findMany({ select: { id: true, nameEn: true, nameAr: true } }),
    todayStatus({}),
    prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
    prisma.leaveRequest.findMany({
      where: { status: 'APPROVED', endDate: { gte: today }, startDate: { lte: in30 } },
      include: { leaveType: true, employee: { select: empSelect } },
      orderBy: { startDate: 'asc' },
      take: 10,
    }),
    prisma.employee.findMany({ where: { hireDate: { gte: monthStart } }, select: { ...empSelect, hireDate: true, status: true }, take: 10 }),
    prisma.payrollRun.findFirst({ orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }], include: { _count: { select: { payslips: true } } } }),
  ]);
  const deptName = new Map(departments.map((d) => [d.id, d]));
  const headcount = byStatus.filter((s) => s.status !== 'TERMINATED').reduce((t, s) => t + s._count._all, 0);
  const { rows: _rows, ...attendanceTotals } = attendance;
  res.json({
    date: local.date,
    headcount,
    byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
    byDepartment: byDept.map((d) => ({
      department: d.departmentId ? deptName.get(d.departmentId) ?? null : null,
      count: d._count._all,
    })),
    attendanceToday: attendanceTotals,
    lateToday: attendance.rows.filter((r) => r.state === 'LATE'),
    pendingLeave,
    upcomingLeave,
    newHires,
    lastPayrollRun: lastRun,
  });
});
