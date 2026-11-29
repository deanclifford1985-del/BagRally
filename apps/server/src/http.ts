import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { RuleError } from '@bagrally/shared';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
  if (err instanceof RuleError) return res.status(422).json({ error: err.code, message: err.message });
  if (err instanceof ZodError) return res.status(400).json({ error: 'invalid_body', message: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
  console.error(err);
  return res.status(500).json({ error: 'server_error', message: 'Something went wrong' });
}
