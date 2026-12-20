import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser } from '../../middleware/auth.js';
import { parseQuery, validateBody } from '../../middleware/validate.js';
import { conflict } from '../../lib/errors.js';
import { uuid } from '../../lib/common.js';
import { audit } from '../../lib/audit.js';

export const positionsRouter = Router();

const base = z.object({
  titleEn: z.string().trim().min(1).max(120),
  titleAr: z.string().trim().min(1).max(120),
  departmentId: uuid.nullable().optional(),
});

positionsRouter.get('/', async (req, res) => {
  const q = parseQuery(z.object({ departmentId: uuid.optional() }), req);
  res.json(
    await prisma.position.findMany({
      where: q.departmentId ? { departmentId: q.departmentId } : undefined,
      include: { department: { select: { id: true, nameEn: true, nameAr: true } } },
      orderBy: { titleEn: 'asc' },
    }),
  );
});

positionsRouter.post('/', authorize('org.manage'), validateBody(base), async (req, res) => {
  const p = await prisma.position.create({ data: req.body });
  await audit(currentUser(req).id, 'position.create', 'Position', p.id);
  res.status(201).json(p);
});

positionsRouter.patch('/:id', authorize('org.manage'), validateBody(base.partial()), async (req, res) => {
  const p = await prisma.position.update({ where: { id: req.params.id as string }, data: req.body });
  await audit(currentUser(req).id, 'position.update', 'Position', p.id, req.body);
  res.json(p);
});

positionsRouter.delete('/:id', authorize('org.manage'), async (req, res) => {
  const id = req.params.id as string;
  if (await prisma.employee.count({ where: { positionId: id } })) {
    throw conflict('This position is assigned to employees');
  }
  await prisma.position.delete({ where: { id } });
  await audit(currentUser(req).id, 'position.delete', 'Position', id);
  res.status(204).end();
});
