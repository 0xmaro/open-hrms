import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { currentUser } from '../../middleware/auth.js';
import { parseQuery } from '../../middleware/validate.js';
import { notFound } from '../../lib/errors.js';
import { paged, pagination } from '../../lib/common.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', async (req, res) => {
  const me = currentUser(req);
  const q = parseQuery(pagination.extend({ unreadOnly: z.enum(['true', 'false']).optional() }), req);
  const where = { userId: me.id, ...(q.unreadOnly === 'true' ? { readAt: null } : {}) };
  const [items, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: me.id, readAt: null } }),
  ]);
  res.json({ ...paged(items, total, q.page, q.pageSize), unreadCount });
});

notificationsRouter.post('/read-all', async (req, res) => {
  const me = currentUser(req);
  const r = await prisma.notification.updateMany({ where: { userId: me.id, readAt: null }, data: { readAt: new Date() } });
  res.json({ updated: r.count });
});

notificationsRouter.post('/:id/read', async (req, res) => {
  const me = currentUser(req);
  const r = await prisma.notification.updateMany({
    where: { id: req.params.id as string, userId: me.id },
    data: { readAt: new Date() },
  });
  if (!r.count) throw notFound('Notification');
  res.status(204).end();
});
