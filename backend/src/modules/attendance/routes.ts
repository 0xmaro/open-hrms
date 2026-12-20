import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser } from '../../middleware/auth.js';
import { parseQuery, validateBody } from '../../middleware/validate.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { isoDate, paged, pagination, uuid } from '../../lib/common.js';
import { clock } from '../../lib/clock.js';
import { companyParts, dateOnly } from '../../lib/time.js';
import { audit } from '../../lib/audit.js';
import { notifyEmployees } from '../notifications/service.js';
import { attendanceEmployeeScope, attendanceSummary, lateMinutesFor, scheduleFor } from './service.js';

export const attendanceRouter = Router();

const punchSchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  source: z.enum(['MOBILE', 'WEB']).default('MOBILE'),
});

async function requireActiveEmployee(employeeId: string | null) {
  if (!employeeId) throw badRequest('Your account is not linked to an employee profile');
  const e = await prisma.employee.findUnique({ where: { id: employeeId }, select: { status: true, managerId: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } });
  if (!e) throw notFound('Employee');
  if (e.status === 'TERMINATED' || e.status === 'SUSPENDED') throw forbidden('Your employment status does not allow punching');
  return e;
}

attendanceRouter.get('/today', authorize('attendance.self'), async (req, res) => {
  const me = currentUser(req);
  if (!me.employeeId) throw badRequest('Your account is not linked to an employee profile');
  const local = companyParts();
  const [record, schedule] = await Promise.all([
    prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: me.employeeId, date: dateOnly(local.date) } } }),
    scheduleFor(me.employeeId),
  ]);
  res.json({
    date: local.date,
    isWorkDay: schedule ? schedule.workDays.includes(local.weekday) : true,
    schedule,
    record,
  });
});

attendanceRouter.post('/check-in', authorize('attendance.self'), validateBody(punchSchema), async (req, res) => {
  const me = currentUser(req);
  const emp = await requireActiveEmployee(me.employeeId);
  const body = req.body as z.infer<typeof punchSchema>;
  const now = clock.now();
  const local = companyParts(now);
  const date = dateOnly(local.date);

  const existing = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: me.employeeId!, date } } });
  if (existing?.checkIn) throw conflict('You have already checked in today');

  const schedule = await scheduleFor(me.employeeId!);
  const lateMinutes = lateMinutesFor(schedule, local.minutes, local.weekday);
  const data = {
    checkIn: now,
    lateMinutes,
    status: lateMinutes > 0 ? ('LATE' as const) : ('PRESENT' as const),
    source: body.source,
    checkInLat: body.lat,
    checkInLng: body.lng,
  };
  const record = existing
    ? await prisma.attendanceRecord.update({ where: { id: existing.id }, data })
    : await prisma.attendanceRecord.create({ data: { employeeId: me.employeeId!, date, ...data } });

  if (lateMinutes > 0 && emp.managerId) {
    await notifyEmployees([emp.managerId], {
      type: 'ATTENDANCE_LATE',
      titleEn: 'Late arrival',
      titleAr: 'تأخر في الحضور',
      bodyEn: `${emp.firstNameEn} ${emp.lastNameEn} checked in ${lateMinutes} min late`,
      bodyAr: `${emp.firstNameAr ?? emp.firstNameEn} ${emp.lastNameAr ?? emp.lastNameEn} سجّل حضوره متأخرًا ${lateMinutes} دقيقة`,
      data: { employeeId: me.employeeId, date: local.date, lateMinutes },
    });
  }
  res.status(201).json(record);
});

attendanceRouter.post('/check-out', authorize('attendance.self'), validateBody(punchSchema), async (req, res) => {
  const me = currentUser(req);
  await requireActiveEmployee(me.employeeId);
  const body = req.body as z.infer<typeof punchSchema>;
  const now = clock.now();
  const date = dateOnly(companyParts(now).date);
  const rec = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: me.employeeId!, date } } });
  if (!rec?.checkIn) throw badRequest('You have not checked in today');
  if (rec.checkOut) throw conflict('You have already checked out today');
  const workedMinutes = Math.max(0, Math.round((now.getTime() - rec.checkIn.getTime()) / 60000));
  const record = await prisma.attendanceRecord.update({
    where: { id: rec.id },
    data: { checkOut: now, workedMinutes, checkOutLat: body.lat, checkOutLng: body.lng },
  });
  res.json(record);
});

const rangeQuery = z
  .object({ from: isoDate.optional(), to: isoDate.optional() })
  .transform((q) => {
    const today = dateOnly(companyParts().date);
    const to = q.to ?? today;
    const from = q.from ?? new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
    return { from, to };
  })
  .refine((q) => q.from <= q.to, 'from must be before to')
  .refine((q) => q.to.getTime() - q.from.getTime() <= 366 * 86_400_000, 'Range cannot exceed one year');

attendanceRouter.get('/me', authorize('attendance.self'), async (req, res) => {
  const me = currentUser(req);
  if (!me.employeeId) throw badRequest('Your account is not linked to an employee profile');
  const { from, to } = parseQuery(rangeQuery, req);
  const [records, [summary]] = await Promise.all([
    prisma.attendanceRecord.findMany({ where: { employeeId: me.employeeId, date: { gte: from, lte: to } }, orderBy: { date: 'desc' } }),
    attendanceSummary([me.employeeId], from, to),
  ]);
  res.json({ from, to, records, summary });
});

const empSelect = {
  id: true, employeeNo: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true,
  department: { select: { id: true, nameEn: true, nameAr: true } },
} as const;

attendanceRouter.get('/', authorize('attendance.read.all', 'attendance.read.team'), async (req, res) => {
  const me = currentUser(req);
  const q = parseQuery(
    pagination.extend({
      from: isoDate.optional(),
      to: isoDate.optional(),
      employeeId: uuid.optional(),
      departmentId: uuid.optional(),
      status: z.enum(['PRESENT', 'LATE', 'ABSENT', 'INCOMPLETE', 'ON_LEAVE', 'HOLIDAY']).optional(),
    }),
    req,
  );
  const today = dateOnly(companyParts().date);
  const where = {
    date: { gte: q.from ?? today, lte: q.to ?? today },
    ...(q.status ? { status: q.status } : {}),
    employee: {
      AND: [
        attendanceEmployeeScope(me),
        q.employeeId ? { id: q.employeeId } : {},
        q.departmentId ? { departmentId: q.departmentId } : {},
      ],
    },
  };
  const [items, total] = await prisma.$transaction([
    prisma.attendanceRecord.findMany({
      where,
      include: { employee: { select: empSelect } },
      orderBy: [{ date: 'desc' }, { checkIn: 'asc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.attendanceRecord.count({ where }),
  ]);
  res.json(paged(items, total, q.page, q.pageSize));
});

attendanceRouter.get('/report', authorize('attendance.read.all', 'attendance.read.team'), async (req, res) => {
  const me = currentUser(req);
  const { from, to } = parseQuery(rangeQuery, req);
  const q = parseQuery(z.object({ departmentId: uuid.optional() }).passthrough(), req);
  const employees = await prisma.employee.findMany({
    where: {
      AND: [attendanceEmployeeScope(me), q.departmentId ? { departmentId: q.departmentId } : {}],
      status: { notIn: ['TERMINATED'] },
    },
    select: empSelect,
    orderBy: { firstNameEn: 'asc' },
  });
  const summaries = await attendanceSummary(employees.map((e) => e.id), from, to);
  const byId = new Map(summaries.map((s) => [s.employeeId, s]));
  const rows = employees.map((e) => ({ employee: e, ...byId.get(e.id)! }));
  const totals = rows.reduce(
    (t, r) => ({
      presentDays: t.presentDays + r.presentDays,
      lateDays: t.lateDays + r.lateDays,
      absentDays: t.absentDays + r.absentDays,
      leaveDays: t.leaveDays + r.leaveDays,
      workedMinutes: t.workedMinutes + r.workedMinutes,
    }),
    { presentDays: 0, lateDays: 0, absentDays: 0, leaveDays: 0, workedMinutes: 0 },
  );
  res.json({ from, to, rows, totals });
});

// ── HR corrections and configuration ──

const correctionSchema = z.object({
  employeeId: uuid,
  date: isoDate,
  checkIn: z.string().datetime({ offset: true }).nullable().optional(),
  checkOut: z.string().datetime({ offset: true }).nullable().optional(),
  status: z.enum(['PRESENT', 'LATE', 'ABSENT', 'INCOMPLETE', 'ON_LEAVE', 'HOLIDAY']).optional(),
  note: z.string().max(500).optional(),
});

/** Create or overwrite a day's record (manual correction by HR). */
attendanceRouter.put('/records', authorize('attendance.configure'), validateBody(correctionSchema), async (req, res) => {
  const b = req.body as z.infer<typeof correctionSchema>;
  const checkIn = b.checkIn ? new Date(b.checkIn) : null;
  const checkOut = b.checkOut ? new Date(b.checkOut) : null;
  if (checkIn && checkOut && checkOut < checkIn) throw badRequest('Check-out must be after check-in');
  let lateMinutes = 0;
  if (checkIn) {
    const local = companyParts(checkIn);
    lateMinutes = lateMinutesFor(await scheduleFor(b.employeeId), local.minutes, local.weekday);
  }
  const workedMinutes = checkIn && checkOut ? Math.round((checkOut.getTime() - checkIn.getTime()) / 60000) : 0;
  const status = b.status ?? (!checkIn ? 'ABSENT' : !checkOut ? 'INCOMPLETE' : lateMinutes ? 'LATE' : 'PRESENT');
  const data = { checkIn, checkOut, lateMinutes, workedMinutes, status, note: b.note, source: 'MANUAL' as const };
  const rec = await prisma.attendanceRecord.upsert({
    where: { employeeId_date: { employeeId: b.employeeId, date: b.date } },
    update: data,
    create: { employeeId: b.employeeId, date: b.date, ...data },
  });
  await audit(currentUser(req).id, 'attendance.correct', 'AttendanceRecord', rec.id, { status });
  res.json(rec);
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');
const scheduleSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    startTime: hhmm,
    endTime: hhmm,
    graceMinutes: z.number().int().min(0).max(240).default(15),
    workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    isDefault: z.boolean().default(false),
  });

attendanceRouter.get('/schedules', async (_req, res) => {
  res.json(await prisma.workSchedule.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { employees: true } } } }));
});

async function saveSchedule(id: string | null, data: Partial<z.infer<typeof scheduleSchema>>) {
  return prisma.$transaction(async (tx) => {
    if (data.isDefault) await tx.workSchedule.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
    if (data.workDays) data.workDays = [...new Set(data.workDays)].sort();
    return id ? tx.workSchedule.update({ where: { id }, data }) : tx.workSchedule.create({ data: data as z.infer<typeof scheduleSchema> });
  });
}

attendanceRouter.post('/schedules', authorize('attendance.configure'), validateBody(scheduleSchema), async (req, res) => {
  const s = await saveSchedule(null, req.body);
  await audit(currentUser(req).id, 'schedule.create', 'WorkSchedule', s.id);
  res.status(201).json(s);
});

attendanceRouter.patch('/schedules/:id', authorize('attendance.configure'), validateBody(scheduleSchema.partial()), async (req, res) => {
  const s = await saveSchedule(req.params.id as string, req.body);
  await audit(currentUser(req).id, 'schedule.update', 'WorkSchedule', s.id, req.body);
  res.json(s);
});
