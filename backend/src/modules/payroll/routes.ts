import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { conflict, forbidden, notFound } from '../../lib/errors.js';
import { uuid } from '../../lib/common.js';
import { can } from '../../auth/rbac.js';
import { audit } from '../../lib/audit.js';
import { notifyEmployees } from '../notifications/service.js';
import { generateRun } from './service.js';

export const payrollRouter = Router();
export const payslipsRouter = Router();

const empSelect = {
  id: true, employeeNo: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, status: true,
  department: { select: { id: true, nameEn: true, nameAr: true } },
  position: { select: { id: true, titleEn: true, titleAr: true } },
} as const;

// ── Salary setup (HR) ──

payrollRouter.get('/salaries', authorize('payroll.manage'), async (_req, res) => {
  const rows = await prisma.employee.findMany({
    where: { status: { not: 'TERMINATED' } },
    select: { ...empSelect, salary: true, salaryComponents: { where: { isActive: true }, orderBy: { type: 'asc' } } },
    orderBy: { firstNameEn: 'asc' },
  });
  res.json(rows);
});

/** Employee's own salary, or any salary for payroll admins. */
payrollRouter.get('/salary/:employeeId', async (req, res) => {
  const me = currentUser(req);
  const employeeId = req.params.employeeId as string;
  if (employeeId !== me.employeeId && !can(me.role, 'payroll.manage')) throw forbidden();
  const e = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { ...empSelect, salary: true, salaryComponents: { where: { isActive: true }, orderBy: { type: 'asc' } } },
  });
  if (!e) throw notFound('Employee');
  res.json(e);
});

const money = z.number().min(0).max(10_000_000).multipleOf(0.01);
const salarySchema = z.object({
  basic: money,
  currency: z.string().length(3).default('SAR'),
  components: z
    .array(
      z.object({
        type: z.enum(['ALLOWANCE', 'DEDUCTION']),
        code: z.string().trim().min(1).max(30).toUpperCase(),
        nameEn: z.string().trim().min(1).max(100),
        nameAr: z.string().trim().min(1).max(100),
        amount: money,
      }),
    )
    .max(30)
    .default([]),
});

payrollRouter.put('/salary/:employeeId', authorize('payroll.manage'), validateBody(salarySchema), async (req, res) => {
  const employeeId = req.params.employeeId as string;
  const b = req.body as z.infer<typeof salarySchema>;
  if (!(await prisma.employee.count({ where: { id: employeeId } }))) throw notFound('Employee');
  await prisma.$transaction([
    prisma.salaryStructure.upsert({
      where: { employeeId },
      update: { basic: b.basic, currency: b.currency },
      create: { employeeId, basic: b.basic, currency: b.currency },
    }),
    prisma.salaryComponent.deleteMany({ where: { employeeId } }),
    prisma.salaryComponent.createMany({ data: b.components.map((c) => ({ ...c, employeeId })) }),
  ]);
  await audit(currentUser(req).id, 'salary.update', 'Employee', employeeId, { basic: b.basic, components: b.components.length });
  const e = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { ...empSelect, salary: true, salaryComponents: { orderBy: { type: 'asc' } } },
  });
  res.json(e);
});

// ── Payroll runs ──

payrollRouter.get('/runs', authorize('payroll.manage'), async (_req, res) => {
  res.json(
    await prisma.payrollRun.findMany({
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }],
      include: { _count: { select: { payslips: true } } },
    }),
  );
});

const runSchema = z.object({ year: z.number().int().min(2000).max(2100), month: z.number().int().min(1).max(12) });

payrollRouter.post('/runs', authorize('payroll.manage'), validateBody(runSchema), async (req, res) => {
  const me = currentUser(req);
  const { year, month } = req.body as z.infer<typeof runSchema>;
  const exists = await prisma.payrollRun.findUnique({ where: { periodYear_periodMonth: { periodYear: year, periodMonth: month } } });
  if (exists) throw conflict('A payroll run already exists for this month');
  const run = await prisma.payrollRun.create({ data: { periodYear: year, periodMonth: month, createdById: me.id } });
  const updated = await generateRun(run.id, year, month);
  await audit(me.id, 'payroll.create', 'PayrollRun', run.id, { year, month });
  res.status(201).json(updated);
});

payrollRouter.get('/runs/:id', authorize('payroll.manage'), async (req, res) => {
  const run = await prisma.payrollRun.findUnique({
    where: { id: req.params.id as string },
    include: { payslips: { include: { employee: { select: empSelect } }, orderBy: { employee: { firstNameEn: 'asc' } } } },
  });
  if (!run) throw notFound('Payroll run');
  res.json(run);
});

async function draftRun(id: string) {
  const run = await prisma.payrollRun.findUnique({ where: { id } });
  if (!run) throw notFound('Payroll run');
  if (run.status !== 'DRAFT') throw conflict('Only draft payroll runs can be changed');
  return run;
}

payrollRouter.post('/runs/:id/regenerate', authorize('payroll.manage'), async (req, res) => {
  const run = await draftRun(req.params.id as string);
  res.json(await generateRun(run.id, run.periodYear, run.periodMonth));
});

payrollRouter.post('/runs/:id/approve', authorize('payroll.manage'), async (req, res) => {
  const me = currentUser(req);
  const run = await draftRun(req.params.id as string);
  const updated = await prisma.payrollRun.update({
    where: { id: run.id },
    data: { status: 'APPROVED', approvedById: me.id, approvedAt: new Date() },
  });
  const slips = await prisma.payslip.findMany({ where: { runId: run.id }, select: { employeeId: true } });
  const period = `${run.periodYear}-${String(run.periodMonth).padStart(2, '0')}`;
  await notifyEmployees(slips.map((s) => s.employeeId), {
    type: 'PAYSLIP_AVAILABLE',
    titleEn: 'Payslip available',
    titleAr: 'قسيمة الراتب متاحة',
    bodyEn: `Your payslip for ${period} is ready`,
    bodyAr: `قسيمة راتبك لشهر ${period} جاهزة`,
    data: { runId: run.id },
  });
  await audit(me.id, 'payroll.approve', 'PayrollRun', run.id);
  res.json(updated);
});

payrollRouter.post('/runs/:id/mark-paid', authorize('payroll.manage'), async (req, res) => {
  const id = req.params.id as string;
  const run = await prisma.payrollRun.findUnique({ where: { id } });
  if (!run) throw notFound('Payroll run');
  if (run.status !== 'APPROVED') throw conflict('Approve the payroll run before marking it paid');
  const updated = await prisma.payrollRun.update({ where: { id }, data: { status: 'PAID' } });
  await audit(currentUser(req).id, 'payroll.paid', 'PayrollRun', id);
  res.json(updated);
});

payrollRouter.delete('/runs/:id', authorize('payroll.manage'), async (req, res) => {
  const run = await draftRun(req.params.id as string);
  await prisma.payrollRun.delete({ where: { id: run.id } });
  await audit(currentUser(req).id, 'payroll.delete', 'PayrollRun', run.id);
  res.status(204).end();
});

// ── Payslips (self-service) ──

const slipInclude = {
  run: { select: { id: true, periodYear: true, periodMonth: true, status: true } },
  employee: { select: empSelect },
} as const;

payslipsRouter.get('/me', authorize('payslips.self'), async (req, res) => {
  const me = currentUser(req);
  res.json(
    await prisma.payslip.findMany({
      where: { employeeId: me.employeeId ?? '__none__', run: { status: { in: ['APPROVED', 'PAID'] } } },
      include: slipInclude,
      orderBy: [{ run: { periodYear: 'desc' } }, { run: { periodMonth: 'desc' } }],
    }),
  );
});

payslipsRouter.get('/:id', async (req, res) => {
  const me = currentUser(req);
  const id = uuid.safeParse(req.params.id);
  if (!id.success) throw notFound('Payslip');
  const slip = await prisma.payslip.findUnique({ where: { id: id.data }, include: slipInclude });
  if (!slip) throw notFound('Payslip');
  const isAdmin = can(me.role, 'payroll.manage');
  const isOwnReleased = slip.employeeId === me.employeeId && slip.run.status !== 'DRAFT';
  if (!isAdmin && !isOwnReleased) throw forbidden();
  res.json(slip);
});
