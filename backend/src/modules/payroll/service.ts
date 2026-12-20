import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { monthRange } from '../../lib/time.js';
import { workingDays } from '../leave/service.js';

const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);
const round2 = (d: Prisma.Decimal) => d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export interface PayslipLine {
  type: 'EARNING' | 'ALLOWANCE' | 'DEDUCTION';
  code: string;
  nameEn: string;
  nameAr: string;
  amount: string; // decimal as string
}

/**
 * Builds payslips for everyone employed during the month who has a salary.
 * - Pay is prorated by calendar days employed in the month.
 * - Unpaid leave is deducted at (basic + allowances) / 30 per working day taken.
 */
export async function computePayslips(year: number, month: number) {
  const { from, to } = monthRange(year, month);
  const daysInMonth = to.getUTCDate();
  const employees = await prisma.employee.findMany({
    where: {
      salary: { isNot: null },
      hireDate: { lte: to },
      OR: [{ endDate: null }, { endDate: { gte: from } }],
      status: { notIn: ['SUSPENDED'] },
    },
    include: {
      salary: true,
      salaryComponents: { where: { isActive: true } },
      leaveRequests: {
        where: { status: 'APPROVED', leaveType: { isPaid: false }, startDate: { lte: to }, endDate: { gte: from } },
        include: { leaveType: true },
      },
    },
  });

  const slips = [];
  for (const e of employees) {
    const start = e.hireDate > from ? e.hireDate : from;
    const end = e.endDate && e.endDate < to ? e.endDate : to;
    const employedDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
    if (employedDays <= 0) continue;
    const factor = D(Math.min(employedDays, daysInMonth)).div(daysInMonth);
    const prorated = employedDays < daysInMonth;

    const lines: PayslipLine[] = [];
    const basic = round2(D(e.salary!.basic).mul(factor));
    lines.push({ type: 'EARNING', code: 'BASIC', nameEn: 'Basic salary', nameAr: 'الراتب الأساسي', amount: basic.toFixed(2) });

    let allowances = D(0);
    let deductions = D(0);
    let fullAllowances = D(0);
    for (const c of e.salaryComponents) {
      if (c.type === 'ALLOWANCE') {
        const amt = round2(D(c.amount).mul(factor));
        fullAllowances = fullAllowances.plus(c.amount);
        allowances = allowances.plus(amt);
        lines.push({ type: 'ALLOWANCE', code: c.code, nameEn: c.nameEn, nameAr: c.nameAr, amount: amt.toFixed(2) });
      } else {
        const amt = round2(D(c.amount));
        deductions = deductions.plus(amt);
        lines.push({ type: 'DEDUCTION', code: c.code, nameEn: c.nameEn, nameAr: c.nameAr, amount: amt.toFixed(2) });
      }
    }

    let unpaidDays = 0;
    for (const l of e.leaveRequests) {
      const s = l.startDate > from ? l.startDate : from;
      const en = l.endDate < to ? l.endDate : to;
      unpaidDays += await workingDays(e.id, s, en);
    }
    if (unpaidDays > 0) {
      const daily = D(e.salary!.basic).plus(fullAllowances).div(30);
      const amt = round2(daily.mul(unpaidDays));
      deductions = deductions.plus(amt);
      lines.push({
        type: 'DEDUCTION', code: 'UNPAID_LEAVE',
        nameEn: `Unpaid leave (${unpaidDays} day(s))`, nameAr: `إجازة بدون راتب (${unpaidDays} يوم)`,
        amount: amt.toFixed(2),
      });
    }

    const gross = basic.plus(allowances);
    const net = Prisma.Decimal.max(D(0), gross.minus(deductions));
    slips.push({
      employeeId: e.id,
      basic,
      totalAllowances: allowances,
      totalDeductions: deductions,
      net: round2(net),
      lines: lines as unknown as Prisma.InputJsonValue,
      prorated,
    });
  }
  return slips;
}

/** Deletes and regenerates all payslips of a DRAFT run. */
export async function generateRun(runId: string, year: number, month: number) {
  const slips = await computePayslips(year, month);
  return prisma.$transaction(async (tx) => {
    await tx.payslip.deleteMany({ where: { runId } });
    if (slips.length) {
      await tx.payslip.createMany({ data: slips.map(({ prorated: _p, ...s }) => ({ ...s, runId })) });
    }
    const totalNet = slips.reduce((t, s) => t.plus(s.net), D(0));
    return tx.payrollRun.update({ where: { id: runId }, data: { totalNet } });
  });
}
