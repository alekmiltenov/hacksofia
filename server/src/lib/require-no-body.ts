import type { RequestHandler } from 'express';
import { AppError } from './errors.js';

export const requireNoBody: RequestHandler = (req, _res, next) => {
  if (
    req.body !== undefined ||
    Number(req.get('Content-Length')) > 0 ||
    req.get('Transfer-Encoding')
  ) {
    throw new AppError(400, 'validation_failed', 'Send no request body.');
  }
  next();
};
