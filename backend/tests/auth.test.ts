import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { api, app, login, PASSWORD } from './helpers.js';

describe('auth', () => {
  it('health is public', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('logs in and returns profile with permissions', async () => {
    const s = await login('hr@mawrid.local');
    expect(s.accessToken).toBeTruthy();
    expect(s.refreshToken).toBeTruthy();
    expect((s.user as any).role).toBe('HR');
    expect((s.user as any).permissions).toContain('employees.write');
    expect((s.user as any).passwordHash).toBeUndefined();
  });

  it('rejects a wrong password with a generic message', async () => {
    const bad = await request(app).post('/api/v1/auth/login').send({ email: 'hr@mawrid.local', password: 'nope12345' });
    const unknown = await request(app).post('/api/v1/auth/login').send({ email: 'ghost@mawrid.local', password: 'nope12345' });
    expect(bad.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(bad.body.error.message).toBe(unknown.body.error.message);
  });

  it('validates the login body', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
  });

  it('requires a token for protected routes', async () => {
    expect((await request(app).get('/api/v1/employees')).status).toBe(401);
    const res = await request(app).get('/api/v1/employees').set('Authorization', 'Bearer garbage');
    expect(res.status).toBe(401);
  });

  it('rotates refresh tokens and detects reuse', async () => {
    const s = await login('employee@mawrid.local');
    const r1 = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken });
    expect(r1.status).toBe(200);
    expect(r1.body.refreshToken).not.toBe(s.refreshToken);

    // Reusing the old token revokes the whole family.
    const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken });
    expect(reuse.status).toBe(401);
    const r2 = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: r1.body.refreshToken });
    expect(r2.status).toBe(401);
  });

  it('logout revokes the refresh token', async () => {
    const s = await login('employee@mawrid.local');
    expect((await request(app).post('/api/v1/auth/logout').send({ refreshToken: s.refreshToken })).status).toBe(204);
    expect((await request(app).post('/api/v1/auth/refresh').send({ refreshToken: s.refreshToken })).status).toBe(401);
  });

  it('GET /auth/me returns the current user', async () => {
    const s = await login('manager@mawrid.local');
    const res = await api(s.accessToken).get('/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.email).toBe('manager@mawrid.local');
    expect(res.body.employee.firstNameEn).toBe('Khalid');
  });

  it('changes password, then old password stops working', async () => {
    const s = await login('omar@mawrid.local');
    const weak = await api(s.accessToken).post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'short' });
    expect(weak.status).toBe(400);
    const ok = await api(s.accessToken).post('/auth/change-password', { currentPassword: PASSWORD, newPassword: 'NewPass123' });
    expect(ok.status).toBe(204);
    await expect(login('omar@mawrid.local')).rejects.toThrow();
    await login('omar@mawrid.local', 'NewPass123');
  });
});
