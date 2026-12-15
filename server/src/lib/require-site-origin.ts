import type { Request } from 'express';
import { authOrigin } from './auth-origin.js';
import { AppError } from './errors.js';

export function requireSiteOrigin(req: Request, message: string) {
  if (req.get('Origin') !== authOrigin) {
    throw new AppError(403, 'forbidden', message);
  }
}
