import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authorize, currentUser } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { uuid } from '../../lib/common.js';
import { audit } from '../../lib/audit.js';

export const departmentsRouter = Router();

const base = z.object({
  code: z.string().trim().min(1).max(20).toUpperCase(),
  nameEn: z.string().trim().min(1).max(120),
  nameAr: z.string().trim().min(1).max(120),
  parentId: uuid.nullable().optional(),
  managerId: uuid.nullable().optional(),
});
const createSchema = base;
const updateSchema = base.partial();

const include = {
  manager: { select: { id: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true } },
  parent: { select: { id: true, nameEn: true, nameAr: true } },
  _count: { select: { employees: true } },
} as const;

// Any signed-in user may read the org structure (needed for forms and profiles).
departmentsRouter.get('/', async (_req, res) => {
  res.json(await prisma.department.findMany({ include, orderBy: { nameEn: 'asc' } }));
});

departmentsRouter.get('/:id', async (req, res) => {
  const d = await prisma.department.findUnique({
    where: { id: req.params.id },
    include: { ...include, children: { select: { id: true, nameEn: true, nameAr: true } } },
  });
  if (!d) throw notFound('Department');
  res.json(d);
});

departmentsRouter.post('/', authorize('org.manage'), validateBody(createSchema), async (req, res) => {
  const d = await prisma.department.create({ data: req.body, include });
  await audit(currentUser(req).id, 'department.create', 'Department', d.id);
  res.status(201).json(d);
});

departmentsRouter.patch('/:id', authorize('org.manage'), validateBody(updateSchema), async (req, res) => {
  const id = req.params.id as string;
  const data = req.body as z.infer<typeof updateSchema>;
  if (data.parentId) {
    // Walk up from the new parent; reaching `id` would create a cycle.
    let cursor: string | null = data.parentId;
    while (cursor) {
      if (cursor === id) throw badRequest('A department cannot be its own ancestor');
      const p: { parentId: string | null } | null = await prisma.department.findUnique({
        where: { id: cursor },
        select: { parentId: true },
      });
      cursor = p?.parentId ?? null;
    }
  }
  const d = await prisma.department.update({ where: { id }, data, include });
  await audit(currentUser(req).id, 'department.update', 'Department', id, data);
  res.json(d);
});

departmentsRouter.delete('/:id', authorize('org.manage'), async (req, res) => {
  const id = req.params.id as string;
  const count = await prisma.employee.count({ where: { departmentId: id } });
  if (count > 0) throw conflict('Move the employees out of this department before deleting it');
  await prisma.department.delete({ where: { id } });
  await audit(currentUser(req).id, 'department.delete', 'Department', id);
  res.status(204).end();
});
