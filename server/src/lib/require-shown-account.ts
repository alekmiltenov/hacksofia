import type { Request } from 'express';
import { AppError } from './errors.js';

// A tab keeps showing one account after another one signed in in a second tab.
// The site sends the account it shows, so that tab can't change the other one.
// The header proves nothing about the caller: it can only refuse a request.
export function requireShownAccount(req: Request, userId: string) {
  const shownId = req.get('X-Account-Id');
  if (shownId !== undefined && shownId !== userId) {
    throw new AppError(
      409,
      'account_changed',
      'Another account is signed in now.',
    );
  }
}
