import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { hashPassword, passwordRule, verifyPassword } from '../../lib/password.js';
import { hashToken, newRefreshToken, signAccessToken } from '../../lib/tokens.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { authenticate, currentUser } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { permissionsFor } from '../../auth/rbac.js';
import { audit } from '../../lib/audit.js';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many login attempts, try again later' } },
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

async function issueTokens(user: { id: string; role: import('@prisma/client').Role; employeeId: string | null }, userAgent?: string) {
  const refreshToken = newRefreshToken();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 3600 * 1000);
  const row = await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: hashToken(refreshToken), expiresAt, userAgent: userAgent?.slice(0, 255) },
  });
  const accessToken = signAccessToken({ sub: user.id, role: user.role, emp: user.employeeId });
  return { accessToken, refreshToken, refreshTokenId: row.id, refreshExpiresAt: expiresAt };
}

const profileSelect = {
  id: true,
  email: true,
  role: true,
  preferredLocale: true,
  employee: {
    select: {
      id: true,
      employeeNo: true,
      firstNameEn: true,
      lastNameEn: true,
      firstNameAr: true,
      lastNameAr: true,
      status: true,
      department: { select: { id: true, nameEn: true, nameAr: true } },
      position: { select: { id: true, titleEn: true, titleAr: true } },
    },
  },
} as const;

authRouter.post('/login', loginLimiter, validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const user = await prisma.user.findUnique({ where: { email } });
  // Same error for unknown email, wrong password and inactive account.
  if (!user || !(await verifyPassword(password, user.passwordHash)) || !user.isActive) {
    throw unauthorized('Invalid email or password');
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const tokens = await issueTokens(user, req.get('user-agent'));
  const profile = await prisma.user.findUnique({ where: { id: user.id }, select: profileSelect });
  res.json({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    user: { ...profile, permissions: permissionsFor(user.role) },
  });
});

const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });

authRouter.post('/refresh', validateBody(refreshSchema), async (req, res) => {
  const { refreshToken } = req.body as z.infer<typeof refreshSchema>;
  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(refreshToken) },
    include: { user: true },
  });
  if (!row) throw unauthorized('Invalid refresh token');
  if (row.revokedAt) {
    // Reuse of a rotated token: possible theft → revoke every session of this user.
    await prisma.refreshToken.updateMany({
      where: { userId: row.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw unauthorized('Refresh token reused; please sign in again');
  }
  if (row.expiresAt < new Date() || !row.user.isActive) throw unauthorized('Refresh token expired');

  const tokens = await issueTokens(row.user, req.get('user-agent'));
  await prisma.refreshToken.update({
    where: { id: row.id },
    data: { revokedAt: new Date(), replacedBy: tokens.refreshTokenId },
  });
  res.json({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
});

authRouter.post('/logout', validateBody(refreshSchema), async (req, res) => {
  const { refreshToken } = req.body as z.infer<typeof refreshSchema>;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
  res.status(204).end();
});

authRouter.get('/me', authenticate, async (req, res) => {
  const me = currentUser(req);
  const profile = await prisma.user.findUnique({ where: { id: me.id }, select: profileSelect });
  if (!profile) throw unauthorized();
  res.json({ ...profile, permissions: permissionsFor(profile.role) });
});

const localeSchema = z.object({ preferredLocale: z.enum(['ar', 'en']) });

authRouter.patch('/me', authenticate, validateBody(localeSchema), async (req, res) => {
  const me = currentUser(req);
  const { preferredLocale } = req.body as z.infer<typeof localeSchema>;
  await prisma.user.update({ where: { id: me.id }, data: { preferredLocale } });
  res.json({ preferredLocale });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().regex(passwordRule.regex, passwordRule.message),
});

authRouter.post('/change-password', authenticate, validateBody(changePasswordSchema), async (req, res) => {
  const me = currentUser(req);
  const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
  const user = await prisma.user.findUnique({ where: { id: me.id } });
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
    throw badRequest('Current password is incorrect');
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(newPassword) } }),
    // Sign out every other session.
    prisma.refreshToken.updateMany({ where: { userId: me.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  await audit(me.id, 'user.change_password', 'User', me.id);
  res.status(204).end();
});
