import type { Prisma, WorkSchedule } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { can } from '../../auth/rbac.js';
import type { AuthUser } from '../../middleware/auth.js';
import { companyParts, dateOnly, eachDay, hhmmToMinutes, toISODate } from '../../lib/time.js';

export async function scheduleFor(employeeId: string): Promise<WorkSchedule | null> {
  const e = await prisma.employee.findUnique({ where: { id: employeeId }, include: { schedule: true } });
  return e?.schedule ?? (await prisma.workSchedule.findFirst({ where: { isDefault: true } }));
}

/** Minutes late beyond the grace period, measured from the shift start. */
export function lateMinutesFor(schedule: WorkSchedule | null, localMinutes: number, weekday: number) {
  if (!schedule || !schedule.workDays.includes(weekday)) return 0;
  const late = localMinutes - hhmmToMinutes(schedule.startTime);
  return late > schedule.graceMinutes ? late : 0;
}

/** Which employees' attendance the user may see. */
export function attendanceEmployeeScope(user: AuthUser): Prisma.EmployeeWhereInput {
  if (can(user.role, 'attendance.read.all')) return {};
  const me = user.employeeId ?? '__none__';
  if (can(user.role, 'attendance.read.team')) return { OR: [{ id: me }, { managerId: me }] };
  return { id: me };
}

export interface AttendanceSummary {
  employeeId: string;
  workDays: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  leaveDays: number;
  incompleteDays: number;
  workedMinutes: number;
  lateMinutes: number;
}

/**
 * Per-employee summary for a date range. A past working day with no punch and
 * no approved leave counts as an absence. Today and future days are never absences.
 */
export async function attendanceSummary(employeeIds: string[], from: Date, to: Date): Promise<AttendanceSummary[]> {
  const today = dateOnly(companyParts().date);
  const [employees, records, leaves, defaultSchedule] = await Promise.all([
    prisma.employee.findMany({ where: { id: { in: employeeIds } }, include: { schedule: true } }),
    prisma.attendanceRecord.findMany({ where: { employeeId: { in: employeeIds }, date: { gte: from, lte: to } } }),
    prisma.leaveRequest.findMany({
      where: { employeeId: { in: employeeIds }, status: 'APPROVED', startDate: { lte: to }, endDate: { gte: from } },
    }),
    prisma.workSchedule.findFirst({ where: { isDefault: true } }),
  ]);
  const days = eachDay(from, to);

  return employees.map((e) => {
    const schedule = e.schedule ?? defaultSchedule;
    const workDaysSet = new Set(schedule?.workDays ?? [0, 1, 2, 3, 4]);
    const recByDate = new Map(records.filter((r) => r.employeeId === e.id).map((r) => [toISODate(r.date), r]));
    const myLeaves = leaves.filter((l) => l.employeeId === e.id);
    const s: AttendanceSummary = {
      employeeId: e.id, workDays: 0, presentDays: 0, lateDays: 0, absentDays: 0,
      leaveDays: 0, incompleteDays: 0, workedMinutes: 0, lateMinutes: 0,
    };
    for (const day of days) {
      if (day < e.hireDate || (e.endDate && day > e.endDate)) continue;
      const isWorkDay = workDaysSet.has(day.getUTCDay());
      const rec = recByDate.get(toISODate(day));
      if (isWorkDay) s.workDays++;
      if (rec) {
        s.workedMinutes += rec.workedMinutes;
        s.lateMinutes += rec.lateMinutes;
        if (rec.status === 'LATE') s.lateDays++;
        if (rec.status === 'INCOMPLETE' || (!rec.checkOut && day < today)) s.incompleteDays++;
        if (rec.status === 'ON_LEAVE') s.leaveDays++;
        else if (rec.status === 'ABSENT') s.absentDays++;
        else s.presentDays++;
        continue;
      }
      if (!isWorkDay) continue;
      if (myLeaves.some((l) => l.startDate <= day && l.endDate >= day)) s.leaveDays++;
      else if (day < today) s.absentDays++;
    }
    return s;
  });
}
