import { getInvitationAnsweredEmail } from '../emails/invitation-answered.js';
import { getInvitationReceivedEmail } from '../emails/invitation-received.js';
import { getJoinRequestEmail } from '../emails/join-request.js';
import { getSignInEmail } from '../emails/sign-in.js';
import { getTeamRemovalEmail } from '../emails/team-removal.js';
import { AppError } from './errors.js';
import { logger } from './logger.js';

export function sendSignInEmail(to: string, link: string, locale?: string) {
  return sendEmail(to, getSignInEmail(link, locale), 'sign-in');
}

export function sendTeamRemovalEmail(
  to: string,
  teamName: string,
  locale: string,
) {
  return sendEmail(to, getTeamRemovalEmail(teamName, locale), 'team removal');
}

export function sendInvitationReceivedEmail(
  to: string,
  teamName: string,
  locale: string,
) {
  return sendEmail(
    to,
    getInvitationReceivedEmail(teamName, locale),
    'invitation',
  );
}

export function sendInvitationAnsweredEmail(
  to: string,
  name: string,
  teamName: string,
  isAccepted: boolean,
  locale: string,
) {
  return sendEmail(
    to,
    getInvitationAnsweredEmail(name, teamName, isAccepted, locale),
    'invitation answer',
  );
}

export function sendJoinRequestEmail(
  to: string,
  locale: string,
  teamName: string,
  status: 'pending' | 'accepted' | 'declined',
) {
  return sendEmail(
    to,
    getJoinRequestEmail(teamName, locale, status),
    'join request',
  );
}

async function sendEmail(
  to: string,
  email: { subject: string; text: string },
  kind:
    | 'sign-in'
    | 'team removal'
    | 'invitation'
    | 'invitation answer'
    | 'join request',
) {
  if (process.env.NODE_ENV === 'development') {
    logger.info({ to, ...email }, `Development ${kind} email`);
    return;
  }

  const deliveryError = new AppError(
    503,
    'email_delivery_failed',
    `Could not send the ${kind} email.`,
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
