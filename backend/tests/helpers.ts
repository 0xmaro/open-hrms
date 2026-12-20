import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();
export const PASSWORD = process.env.SEED_DEFAULT_PASSWORD!;

export async function login(email: string, password = PASSWORD) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { accessToken: string; refreshToken: string; user: { employee: { id: string } } };
}

export const api = (token: string) => ({
  get: (url: string) => request(app).get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`),
  post: (url: string, body?: object) => request(app).post(`/api/v1${url}`).set('Authorization', `Bearer ${token}`).send(body ?? {}),
  patch: (url: string, body: object) => request(app).patch(`/api/v1${url}`).set('Authorization', `Bearer ${token}`).send(body),
  put: (url: string, body: object) => request(app).put(`/api/v1${url}`).set('Authorization', `Bearer ${token}`).send(body),
  delete: (url: string) => request(app).delete(`/api/v1${url}`).set('Authorization', `Bearer ${token}`),
});
