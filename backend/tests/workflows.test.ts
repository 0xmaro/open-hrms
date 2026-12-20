import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { api, login } from './helpers.js';
import { clock } from '../src/lib/clock.js';

let admin: string, hr: string, manager: string, sara: string;
let saraId: string, types: Record<string, string>;

beforeAll(async () => {
  admin = (await login('admin@mawrid.local')).accessToken;
  hr = (await login('hr@mawrid.local')).accessToken;
  manager = (await login('manager@mawrid.local')).accessToken;
  const s = await login('employee@mawrid.local');
  sara = s.accessToken;
  saraId = s.user.employee.id;
  const t = await api(hr).get('/leave/types');
  types = Object.fromEntries(t.body.map((x: any) => [x.code, x.id]));
});

afterEach(() => clock.set(null));

describe('attendance', () => {
  it('check-in on time, double punch rejected, check-out computes hours', async () => {
    clock.set(new Date('2027-01-03T05:05:00Z')); // Sunday 08:05 Riyadh, inside grace
    expect((await api(sara).post('/attendance/check-out')).status).toBe(400);
    const r = await api(sara).post('/attendance/check-in', { lat: 24.7, lng: 46.7 });
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('PRESENT');
    expect(r.body.lateMinutes).toBe(0);
    expect((await api(sara).post('/attendance/check-in')).status).toBe(409);

    clock.set(new Date('2027-01-03T14:05:00Z')); // 17:05
    const out = await api(sara).post('/attendance/check-out');
    expect(out.status).toBe(200);
    expect(out.body.workedMinutes).toBe(540);
    expect((await api(sara).post('/attendance/check-out')).status).toBe(409);
  });

  it('late check-in is flagged and the manager is notified', async () => {
    clock.set(new Date('2027-01-04T05:40:00Z')); // Monday 08:40 → 40 min late
    const r = await api(sara).post('/attendance/check-in');
    expect(r.body.status).toBe('LATE');
    expect(r.body.lateMinutes).toBe(40);
    const n = await api(manager).get('/notifications?unreadOnly=true');
    expect(n.body.items.some((x: any) => x.type === 'ATTENDANCE_LATE')).toBe(true);
  });

  it('today endpoint reflects the punch', async () => {
    clock.set(new Date('2027-01-04T09:00:00Z'));
    const t = await api(sara).get('/attendance/today');
    expect(t.body.date).toBe('2027-01-04');
    expect(t.body.isWorkDay).toBe(true);
    expect(t.body.record.status).toBe('LATE');
  });

  it('report counts present, late and absent days for the team', async () => {
    clock.set(new Date('2027-01-06T06:00:00Z')); // Wednesday
    const r = await api(manager).get('/attendance/report?from=2027-01-03&to=2027-01-05');
    expect(r.status).toBe(200);
    const row = r.body.rows.find((x: any) => x.employee.id === saraId);
    expect(row).toMatchObject({ workDays: 3, presentDays: 2, lateDays: 1, absentDays: 1, workedMinutes: 540, lateMinutes: 40 });
    // Monday has no checkout, so it is incomplete.
    expect(row.incompleteDays).toBe(1);
    // Manager sees only self + direct reports.
    expect(r.body.rows.map((x: any) => x.employee.employeeNo).sort()).toEqual(['E0003', 'E0004', 'E0005']);
  });

  it('employees cannot read other attendance; HR can correct records', async () => {
    expect((await api(sara).get('/attendance')).status).toBe(403);
    const put = await api(hr).put('/attendance/records', { employeeId: saraId, date: '2027-01-05', checkIn: '2027-01-05T05:00:00Z', checkOut: '2027-01-05T14:00:00Z', note: 'Forgot to punch' });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ status: 'PRESENT', workedMinutes: 540, source: 'MANUAL' });
  });

  it('HR lists all records for a day', async () => {
    const r = await api(hr).get('/attendance?from=2027-01-03&to=2027-01-05');
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(3);
  });
});

describe('leave workflow', () => {
  let reqId: string;

  it('employee sees balances', async () => {
    const b = await api(sara).get('/leave/balances/me?year=2027');
    expect(b.status).toBe(200);
    const annual = b.body.find((x: any) => x.leaveType.code === 'ANNUAL');
    expect(annual).toMatchObject({ entitled: 21, used: 0, pending: 0, remaining: 21 });
  });

  it('validates requests', async () => {
    // Fri–Sat only: no working days.
    expect((await api(sara).post('/leave/requests', { leaveTypeId: types.ANNUAL, startDate: '2027-02-12', endDate: '2027-02-13' })).status).toBe(400);
    // More than the balance.
    expect((await api(sara).post('/leave/requests', { leaveTypeId: types.ANNUAL, startDate: '2027-03-01', endDate: '2027-04-30' })).status).toBe(400);
    // End before start.
    expect((await api(sara).post('/leave/requests', { leaveTypeId: types.ANNUAL, startDate: '2027-03-05', endDate: '2027-03-01' })).status).toBe(400);
  });

  it('employee submits; manager is notified; pending reduces remaining', async () => {
    const r = await api(sara).post('/leave/requests', { leaveTypeId: types.ANNUAL, startDate: '2027-02-07', endDate: '2027-02-13', reason: 'Family trip' });
    expect(r.status).toBe(201);
    expect(Number(r.body.days)).toBe(5); // Sun–Thu
    expect(r.body.status).toBe('PENDING');
    reqId = r.body.id;
    const overlap = await api(sara).post('/leave/requests', { leaveTypeId: types.ANNUAL, startDate: '2027-02-10', endDate: '2027-02-10' });
    expect(overlap.status).toBe(409);
    const n = await api(manager).get('/notifications');
    expect(n.body.items.some((x: any) => x.type === 'LEAVE_REQUESTED' && x.data.leaveRequestId === reqId)).toBe(true);
    const b = await api(sara).get('/leave/balances/me?year=2027');
    expect(b.body.find((x: any) => x.leaveType.code === 'ANNUAL')).toMatchObject({ pending: 5, remaining: 16 });
  });

  it('only the right people can decide', async () => {
    expect((await api(sara).post(`/leave/requests/${reqId}/approve`)).status).toBe(403);
    const inbox = await api(manager).get('/leave/requests?scope=approvals&status=PENDING');
    expect(inbox.body.items.map((x: any) => x.id)).toContain(reqId);
    expect((await api(sara).get('/leave/requests?scope=all')).status).toBe(403);
  });

  it('manager approves; balance is used; employee is notified', async () => {
    const r = await api(manager).post(`/leave/requests/${reqId}/approve`, { note: 'Enjoy' });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('APPROVED');
    expect(r.body.approver.firstNameEn).toBe('Khalid');
    expect((await api(manager).post(`/leave/requests/${reqId}/approve`)).status).toBe(409);
    const b = await api(sara).get('/leave/balances/me?year=2027');
    expect(b.body.find((x: any) => x.leaveType.code === 'ANNUAL')).toMatchObject({ used: 5, pending: 0, remaining: 16 });
    const n = await api(sara).get('/notifications?unreadOnly=true');
    expect(n.body.items.some((x: any) => x.type === 'LEAVE_APPROVED')).toBe(true);
    expect(n.body.unreadCount).toBeGreaterThan(0);
  });

  it('employee cancels a future approved leave and gets the days back', async () => {
    const r = await api(sara).post(`/leave/requests/${reqId}/cancel`);
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('CANCELLED');
    const b = await api(sara).get('/leave/balances/me?year=2027');
    expect(b.body.find((x: any) => x.leaveType.code === 'ANNUAL')).toMatchObject({ used: 0, remaining: 21 });
  });

  it('manager rejects; manager cannot decide outside the team; nobody approves themselves', async () => {
    const r = await api(sara).post('/leave/requests', { leaveTypeId: types.SICK, startDate: '2027-03-07', endDate: '2027-03-07' });
    const rej = await api(manager).post(`/leave/requests/${r.body.id}/reject`, { note: 'Need a medical report' });
    expect(rej.body.status).toBe('REJECTED');

    const own = await api(hr).post('/leave/requests', { leaveTypeId: types.ANNUAL, startDate: '2027-03-14', endDate: '2027-03-15' });
    expect(own.status).toBe(201);
    expect((await api(hr).post(`/leave/requests/${own.body.id}/approve`)).status).toBe(403);
    expect((await api(manager).post(`/leave/requests/${own.body.id}/approve`)).status).toBe(403);
    expect((await api(admin).post(`/leave/requests/${own.body.id}/approve`)).status).toBe(200);
  });

  it('notifications can be marked read', async () => {
    const before = await api(sara).get('/notifications');
    expect((await api(sara).post(`/notifications/${before.body.items[0].id}/read`)).status).toBe(204);
    await api(sara).post('/notifications/read-all');
    expect((await api(sara).get('/notifications')).body.unreadCount).toBe(0);
    expect((await api(manager).post(`/notifications/${before.body.items[0].id}/read`)).status).toBe(404);
  });
});

describe('payroll', () => {
  let runId: string;

  it('unpaid leave in the month is deducted', async () => {
    const r = await api(sara).post('/leave/requests', { leaveTypeId: types.UNPAID, startDate: '2027-01-17', endDate: '2027-01-18' });
    expect((await api(manager).post(`/leave/requests/${r.body.id}/approve`)).status).toBe(200);
  });

  it('only payroll admins create runs', async () => {
    expect((await api(manager).post('/payroll/runs', { year: 2027, month: 1 })).status).toBe(403);
    const r = await api(hr).post('/payroll/runs', { year: 2027, month: 1 });
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('DRAFT');
    runId = r.body.id;
    expect((await api(hr).post('/payroll/runs', { year: 2027, month: 1 })).status).toBe(409);
  });

  it('computes Sara’s payslip correctly', async () => {
    const run = await api(hr).get(`/payroll/runs/${runId}`);
    const slip = run.body.payslips.find((p: any) => p.employeeId === saraId);
    // 14000 basic + 3500 housing + 800 transport = 18300; unpaid 2 days = 18300/30*2 = 1220
    expect(slip.basic).toBe('14000');
    expect(slip.totalAllowances).toBe('4300');
    expect(slip.totalDeductions).toBe('1220');
    expect(slip.net).toBe('17080');
    expect(slip.lines.find((l: any) => l.code === 'UNPAID_LEAVE').amount).toBe('1220.00');
  });

  it('draft payslips are hidden from employees', async () => {
    expect((await api(sara).get('/payslips/me')).body).toHaveLength(0);
  });

  it('salary changes apply on regenerate', async () => {
    const res = await api(hr).put(`/payroll/salary/${saraId}`, {
        basic: 15000,
        components: [
          { type: 'ALLOWANCE', code: 'HOUSING', nameEn: 'Housing allowance', nameAr: 'بدل سكن', amount: 3750 },
          { type: 'ALLOWANCE', code: 'TRANSPORT', nameEn: 'Transport allowance', nameAr: 'بدل نقل', amount: 750 },
          { type: 'DEDUCTION', code: 'LOAN', nameEn: 'Loan repayment', nameAr: 'سداد سلفة', amount: 500 },
        ],
    });
    expect(res.status).toBe(200);
    await api(hr).post(`/payroll/runs/${runId}/regenerate`);
    const run = await api(hr).get(`/payroll/runs/${runId}`);
    const slip = run.body.payslips.find((p: any) => p.employeeId === saraId);
    // 19500 gross; deductions 500 + 19500/30*2 = 1300 → 1800; net 17700
    expect(slip.net).toBe('17700');
  });

  it('approval releases payslips and notifies employees', async () => {
    expect((await api(hr).post(`/payroll/runs/${runId}/mark-paid`)).status).toBe(409);
    expect((await api(hr).post(`/payroll/runs/${runId}/approve`)).body.status).toBe('APPROVED');
    expect((await api(hr).post(`/payroll/runs/${runId}/regenerate`)).status).toBe(409);
    const mine = await api(sara).get('/payslips/me');
    expect(mine.body).toHaveLength(1);
    expect((await api(sara).get(`/payslips/${mine.body[0].id}`)).status).toBe(200);
    expect((await api(manager).get(`/payslips/${mine.body[0].id}`)).status).toBe(403);
    const n = await api(sara).get('/notifications?unreadOnly=true');
    expect(n.body.items.some((x: any) => x.type === 'PAYSLIP_AVAILABLE')).toBe(true);
    expect((await api(hr).post(`/payroll/runs/${runId}/mark-paid`)).body.status).toBe('PAID');
  });

  it('employees read only their own salary', async () => {
    expect((await api(sara).get(`/payroll/salary/${saraId}`)).status).toBe(200);
    const other = (await api(hr).get('/employees?q=khalid')).body.items[0].id;
    expect((await api(sara).get(`/payroll/salary/${other}`)).status).toBe(403);
  });
});

describe('dashboards', () => {
  it('employee dashboard', async () => {
    const r = await api(sara).get('/dashboard/me');
    expect(r.status).toBe(200);
    expect(r.body.employee.id).toBe(saraId);
    expect(r.body.latestPayslip.run.periodMonth).toBe(1);
    expect(Array.isArray(r.body.balances)).toBe(true);
  });

  it('manager dashboard is team-only and forbidden to employees', async () => {
    expect((await api(sara).get('/dashboard/manager')).status).toBe(403);
    const r = await api(manager).get('/dashboard/manager');
    expect(r.status).toBe(200);
    expect(r.body.team.total).toBe(2);
  });

  it('HR dashboard', async () => {
    expect((await api(manager).get('/dashboard/hr')).status).toBe(403);
    const r = await api(hr).get('/dashboard/hr');
    expect(r.status).toBe(200);
    expect(r.body.headcount).toBeGreaterThanOrEqual(7);
    expect(r.body.lastPayrollRun.periodMonth).toBe(1);
  });
});
