import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { verifyAccessToken } from '../lib/tokens.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { can, type Permission } from '../auth/rbac.js';

export interface AuthUser {
  id: string;
  role: Role;
  employeeId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(unauthorized());
  try {
    const p = verifyAccessToken(header.slice(7));
    req.user = { id: p.sub, role: p.role, employeeId: p.emp };
    next();
  } catch {
    next(unauthorized('Invalid or expired token'));
  }
}

/** Passes if the user has ANY of the listed permissions. */
export const authorize =
  (...perms: Permission[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(unauthorized());
    if (!perms.some((p) => can(req.user!.role, p))) return next(forbidden());
    next();
  };

export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
