import type { NotificationType, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

export interface NotificationInput {
  type: NotificationType;
  titleEn: string;
  titleAr: string;
  bodyEn?: string;
  bodyAr?: string;
  data?: Prisma.InputJsonValue;
}

type Db = Prisma.TransactionClient | typeof prisma;

export async function notifyUsers(userIds: (string | null | undefined)[], n: NotificationInput, db: Db = prisma) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  await db.notification.createMany({ data: ids.map((userId) => ({ userId, ...n })) });
}

/** Notifies the login account linked to each employee (if any). */
export async function notifyEmployees(employeeIds: (string | null | undefined)[], n: NotificationInput, db: Db = prisma) {
  const ids = employeeIds.filter((x): x is string => !!x);
  if (!ids.length) return;
  const users = await db.user.findMany({ where: { employeeId: { in: ids }, isActive: true }, select: { id: true } });
  await notifyUsers(users.map((u) => u.id), n, db);
}

export async function hrUserIds(db: Db = prisma) {
  const users = await db.user.findMany({ where: { role: { in: ['HR', 'ADMIN'] }, isActive: true }, select: { id: true } });
  return users.map((u) => u.id);
}
