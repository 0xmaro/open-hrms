import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { eachDay } from '../../lib/time.js';
import { scheduleFor } from '../attendance/service.js';

type Tx = Prisma.TransactionClient;

/** Working days (per the employee's schedule) between two dates, inclusive. */
export async function workingDays(employeeId: string, start: Date, end: Date) {
  const schedule = await scheduleFor(employeeId);
  const workDays = new Set(schedule?.workDays ?? [0, 1, 2, 3, 4]);
  return eachDay(start, end).filter((d) => workDays.has(d.getUTCDay())).length;
}

export async function getOrCreateBalance(tx: Tx, employeeId: string, leaveTypeId: string, year: number) {
  const existing = await tx.leaveBalance.findUnique({
    where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year } },
  });
  if (existing) return existing;
  const type = await tx.leaveType.findUniqueOrThrow({ where: { id: leaveTypeId } });
  return tx.leaveBalance.create({ data: { employeeId, leaveTypeId, year, entitled: type.annualDays } });
}

export async function pendingDays(tx: Tx, employeeId: string, leaveTypeId: string, year: number, excludeId?: string) {
  const agg = await tx.leaveRequest.aggregate({
    _sum: { days: true },
    where: {
      employeeId,
      leaveTypeId,
      status: 'PENDING',
      startDate: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
  return agg._sum.days ?? new Prisma.Decimal(0);
}

/** Balances for one employee and year, creating missing rows from the leave type defaults. */
export async function balancesFor(employeeId: string, year: number) {
  return prisma.$transaction(async (tx) => {
    const types = await tx.leaveType.findMany({ where: { isActive: true }, orderBy: { nameEn: 'asc' } });
    const out = [];
    for (const t of types) {
      const b = await getOrCreateBalance(tx, employeeId, t.id, year);
      const pending = await pendingDays(tx, employeeId, t.id, year);
      out.push({
        leaveType: t,
        year,
        entitled: Number(b.entitled),
        used: Number(b.used),
        pending: Number(pending),
        remaining: Number(b.entitled.minus(b.used).minus(pending)),
      });
    }
    return out;
  });
}
