import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './modules/auth/routes.js';
import { departmentsRouter } from './modules/departments/routes.js';
import { positionsRouter } from './modules/positions/routes.js';
import { employeesRouter } from './modules/employees/routes.js';
import { usersRouter } from './modules/users/routes.js';
import { attendanceRouter } from './modules/attendance/routes.js';
import { leaveRouter } from './modules/leave/routes.js';
import { notificationsRouter } from './modules/notifications/routes.js';
import { payrollRouter, payslipsRouter } from './modules/payroll/routes.js';
import { dashboardRouter } from './modules/dashboard/routes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      // Mobile apps send no Origin header; browsers must be on the allow-list.
      origin: (origin, cb) => cb(null, !origin || env.corsOrigins.includes(origin)),
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();
  api.get('/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });
  api.use('/auth', authRouter);
  // Everything below requires a valid access token.
  api.use(authenticate);
  api.use('/departments', departmentsRouter);
  api.use('/positions', positionsRouter);
  api.use('/employees', employeesRouter);
  api.use('/users', usersRouter);
  api.use('/attendance', attendanceRouter);
  api.use('/leave', leaveRouter);
  api.use('/notifications', notificationsRouter);
  api.use('/payroll', payrollRouter);
  api.use('/payslips', payslipsRouter);
  api.use('/dashboard', dashboardRouter);

  app.use('/api/v1', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
