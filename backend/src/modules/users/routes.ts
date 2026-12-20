import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser } from '../../middleware/auth.js';
import { parseQuery, validateBody } from '../../middleware/validate.js';
import { badRequest } from '../../lib/errors.js';
import { paged, pagination, uuid } from '../../lib/common.js';
import { hashPassword, passwordRule } from '../../lib/password.js';
import { audit } from '../../lib/audit.js';

export const usersRouter = Router();
usersRouter.use(authorize('users.manage'));

const select = {
  id: true,
  email: true,
  role: true,
  isActive: true,
  preferredLocale: true,
  lastLoginAt: true,
  createdAt: true,
  employee: { select: { id: true, employeeNo: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } },
} as const;

const roleEnum = z.enum(['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE']);

usersRouter.get('/', async (req, res) => {
  const q = parseQuery(pagination.extend({ role: roleEnum.optional(), q: z.string().max(100).optional() }), req);
  const where = {
    ...(q.role ? { role: q.role } : {}),
    ...(q.q ? { email: { contains: q.q, mode: 'insensitive' as const } } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({ where, select, orderBy: { email: 'asc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.user.count({ where }),
  ]);
  res.json(paged(items, total, q.page, q.pageSize));
});

const createSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().regex(passwordRule.regex, passwordRule.message),
  role: roleEnum.default('EMPLOYEE'),
  employeeId: uuid.nullable().optional(),
  preferredLocale: z.enum(['ar', 'en']).default('ar'),
});

usersRouter.post('/', validateBody(createSchema), async (req, res) => {
  const { password, ...data } = req.body as z.infer<typeof createSchema>;
  const u = await prisma.user.create({ data: { ...data, passwordHash: await hashPassword(password) }, select });
  await audit(currentUser(req).id, 'user.create', 'User', u.id, { role: u.role });
  res.status(201).json(u);
});

const updateSchema = z.object({
  role: roleEnum.optional(),
  isActive: z.boolean().optional(),
  employeeId: uuid.nullable().optional(),
  /** Admin password reset. */
  password: z.string().regex(passwordRule.regex, passwordRule.message).optional(),
});

usersRouter.patch('/:id', validateBody(updateSchema), async (req, res) => {
  const id = req.params.id as string;
  const me = currentUser(req);
  const { password, ...data } = req.body as z.infer<typeof updateSchema>;
  if (id === me.id && (data.role && data.role !== 'ADMIN' || data.isActive === false)) {
    throw badRequest('You cannot remove your own admin access');
  }
  const revoke = password !== undefined || data.isActive === false || data.role !== undefined;
  const [u] = await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { ...data, ...(password ? { passwordHash: await hashPassword(password) } : {}) },
      select,
    }),
    ...(revoke
      ? [prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })]
      : []),
  ]);
  await audit(me.id, 'user.update', 'User', id, { ...data, passwordReset: !!password });
  res.json(u);
});
