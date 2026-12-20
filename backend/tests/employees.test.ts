import { beforeAll, describe, expect, it } from 'vitest';
import { api, login } from './helpers.js';

let admin: string, hr: string, manager: string, employee: string;
let employeeId: string, managerId: string, reemId: string;

beforeAll(async () => {
  admin = (await login('admin@mawrid.local')).accessToken;
  hr = (await login('hr@mawrid.local')).accessToken;
  const m = await login('manager@mawrid.local');
  manager = m.accessToken;
  managerId = m.user.employee.id;
  const e = await login('employee@mawrid.local');
  employee = e.accessToken;
  employeeId = e.user.employee.id;
  const list = await api(hr).get('/employees?q=reem');
  reemId = list.body.items[0].id;
});

describe('employee visibility (RBAC scoping)', () => {
  it('HR sees everyone', async () => {
    const res = await api(hr).get('/employees?pageSize=100');
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(7);
  });

  it('manager sees self and direct reports only', async () => {
    const res = await api(manager).get('/employees?pageSize=100');
    const nos = res.body.items.map((e: any) => e.employeeNo).sort();
    expect(nos).toEqual(['E0003', 'E0004', 'E0005']);
    expect((await api(manager).get(`/employees/${employeeId}`)).status).toBe(200);
    expect((await api(manager).get(`/employees/${reemId}`)).status).toBe(403);
  });

  it('employee sees only themselves', async () => {
    const res = await api(employee).get('/employees');
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].id).toBe(employeeId);
    expect((await api(employee).get(`/employees/${managerId}`)).status).toBe(403);
  });

  it('unknown id returns 404', async () => {
    expect((await api(hr).get('/employees/00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });

  it('search and filters work', async () => {
    const res = await api(hr).get('/employees?q=سارة');
    expect(res.body.items.map((e: any) => e.employeeNo)).toEqual(['E0004']);
    const bad = await api(hr).get('/employees?pageSize=1000');
    expect(bad.status).toBe(400);
  });
});

describe('employee administration', () => {
  let newId: string;

  it('employees and managers cannot create employees', async () => {
    const body = { employeeNo: 'X1', firstNameEn: 'A', lastNameEn: 'B', workEmail: 'x1@mawrid.local', hireDate: '2026-01-01' };
    expect((await api(employee).post('/employees', body)).status).toBe(403);
    expect((await api(manager).post('/employees', body)).status).toBe(403);
  });

  it('HR creates an employee with a login account', async () => {
    const res = await api(hr).post('/employees', {
      employeeNo: 'E0100',
      firstNameEn: 'Lama',
      lastNameEn: 'Alharthi',
      firstNameAr: 'لمى',
      lastNameAr: 'الحارثي',
      workEmail: 'Lama@Mawrid.local',
      hireDate: '2026-12-01',
      managerId,
      account: { role: 'EMPLOYEE', password: 'Welcome123' },
    });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('ONBOARDING');
    expect(res.body.workEmail).toBe('lama@mawrid.local');
    expect(res.body.user.role).toBe('EMPLOYEE');
    newId = res.body.id;
    await login('lama@mawrid.local', 'Welcome123');
  });

  it('HR cannot hand out an ADMIN account', async () => {
    const res = await api(hr).post('/employees', {
      employeeNo: 'E0101', firstNameEn: 'X', lastNameEn: 'Y', workEmail: 'x2@mawrid.local', hireDate: '2026-12-01',
      account: { role: 'ADMIN', password: 'Welcome123' },
    });
    expect(res.status).toBe(403);
  });

  it('duplicate employee number → 409', async () => {
    const res = await api(hr).post('/employees', {
      employeeNo: 'E0100', firstNameEn: 'D', lastNameEn: 'D', workEmail: 'dup@mawrid.local', hireDate: '2026-12-01',
    });
    expect(res.status).toBe(409);
  });

  it('invalid date → 400', async () => {
    const res = await api(hr).post('/employees', {
      employeeNo: 'E0102', firstNameEn: 'D', lastNameEn: 'D', workEmail: 'd2@mawrid.local', hireDate: '2026-13-45',
    });
    expect(res.status).toBe(400);
  });

  it('rejects reporting cycles', async () => {
    // Khalid manages Sara; making Sara Khalid's manager is a cycle.
    const res = await api(hr).patch(`/employees/${managerId}`, { managerId: employeeId });
    expect(res.status).toBe(400);
    const self = await api(hr).patch(`/employees/${employeeId}`, { managerId: employeeId });
    expect(self.status).toBe(400);
  });

  it('new hire shows up in the manager team', async () => {
    const res = await api(manager).get(`/employees/${managerId}/team`);
    expect(res.body.map((e: any) => e.id)).toContain(newId);
  });

  it('activating then terminating disables the login', async () => {
    expect((await api(hr).post(`/employees/${newId}/status`, { status: 'ACTIVE' })).body.status).toBe('ACTIVE');
    const t = await api(hr).post(`/employees/${newId}/status`, { status: 'TERMINATED', endDate: '2026-12-31' });
    expect(t.status).toBe(200);
    expect(t.body.endDate).toBe('2026-12-31T00:00:00.000Z');
    expect(t.body.user.isActive).toBe(false);
    await expect(login('lama@mawrid.local', 'Welcome123')).rejects.toThrow();
  });
});

describe('departments, positions, users', () => {
  it('anyone signed in can list departments; only HR/Admin can write', async () => {
    expect((await api(employee).get('/departments')).status).toBe(200);
    expect((await api(employee).post('/departments', { code: 'X', nameEn: 'X', nameAr: 'س' })).status).toBe(403);
    const ok = await api(hr).post('/departments', { code: 'ops', nameEn: 'Operations', nameAr: 'العمليات' });
    expect(ok.status).toBe(201);
    expect(ok.body.code).toBe('OPS');
    const pos = await api(hr).post('/positions', { titleEn: 'Ops Lead', titleAr: 'قائد العمليات', departmentId: ok.body.id });
    expect(pos.status).toBe(201);
    expect((await api(hr).delete(`/positions/${pos.body.id}`)).status).toBe(204);
    expect((await api(hr).delete(`/departments/${ok.body.id}`)).status).toBe(204);
  });

  it('cannot delete a department that has employees', async () => {
    const depts = await api(hr).get('/departments');
    const eng = depts.body.find((d: any) => d.code === 'ENG');
    expect((await api(hr).delete(`/departments/${eng.id}`)).status).toBe(409);
  });

  it('rejects department parent cycles', async () => {
    const a = await api(hr).post('/departments', { code: 'A1', nameEn: 'A', nameAr: 'أ' });
    const b = await api(hr).post('/departments', { code: 'B1', nameEn: 'B', nameAr: 'ب', parentId: a.body.id });
    expect((await api(hr).patch(`/departments/${a.body.id}`, { parentId: b.body.id })).status).toBe(400);
  });

  it('only admins manage users', async () => {
    expect((await api(hr).get('/users')).status).toBe(403);
    const res = await api(admin).get('/users?role=MANAGER');
    expect(res.status).toBe(200);
    expect(res.body.items.map((u: any) => u.email)).toEqual(['manager@mawrid.local']);
  });

  it('admin promotes a user; the old session cannot refresh', async () => {
    const s = await login('reem@mawrid.local');
    const users = await api(admin).get('/users?q=reem');
    const res = await api(admin).patch(`/users/${users.body.items[0].id}`, { role: 'MANAGER' });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('MANAGER');
    const { default: request } = await import('supertest');
    const { app } = await import('./helpers.js');
    expect((await request(app).post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken })).status).toBe(401);
  });

  it('admin cannot demote themselves', async () => {
    const me = await api(admin).get('/auth/me');
    expect((await api(admin).patch(`/users/${me.body.id}`, { role: 'HR' })).status).toBe(400);
  });
});
