import { getSignInEmail } from '../emails/sign-in.js';
import { AppError } from './errors.js';
import { logger } from './logger.js';

export async function sendSignInEmail(
  to: string,
  link: string,
  locale?: string,
) {
  const email = getSignInEmail(link, locale);
  if (process.env.NODE_ENV === 'development') {
    logger.info({ to, ...email }, 'Development sign-in email');
    return;
  }

  const deliveryError = new AppError(
    503,
    'email_delivery_failed',
    'Could not send the sign-in email.',
  );
  const { RESEND_API_KEY: apiKey, EMAIL_FROM: from } = process.env;
  if (process.env.NODE_ENV !== 'production' || !apiKey || !from) {
    throw deliveryError;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], ...email }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  }).catch(() => {
    throw deliveryError;
  });

  if (!response.ok) {
    throw deliveryError;
  }
}
