import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { badRequest } from '../lib/errors.js';

/** Parses req.body with the schema and replaces it with the parsed value. */
export const validateBody =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction) => {
    const r = schema.safeParse(req.body ?? {});
    if (!r.success) return next(badRequest('Validation failed', r.error.flatten().fieldErrors));
    req.body = r.data;
    next();
  };

/** Parses query params; use the return value (Express 5 req.query is read-only). */
export function parseQuery<S extends ZodTypeAny>(schema: S, req: Request): z.infer<S> {
  const r = schema.safeParse(req.query);
  if (!r.success) throw badRequest('Invalid query parameters', r.error.flatten().fieldErrors);
  return r.data;
}
