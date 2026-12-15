import { getInvitationAnsweredEmail } from '../emails/invitation-answered.js';
import { getInvitationReceivedEmail } from '../emails/invitation-received.js';
import { getJoinRequestEmail } from '../emails/join-request.js';
import { getSignInEmail } from '../emails/sign-in.js';
import { getTeamRemovalEmail } from '../emails/team-removal.js';
import type { Locale } from '../generated/prisma/client.js';
import { AppError } from './errors.js';
import { logger } from './logger.js';

export function sendSignInEmail(to: string, link: string, locale?: Locale) {
  return sendEmail(to, getSignInEmail(link, locale), 'sign-in');
}

export function sendTeamRemovalEmail(
  to: string,
  teamName: string,
  locale: Locale,
) {
  return sendEmail(to, getTeamRemovalEmail(teamName, locale), 'team removal');
}

export function sendInvitationReceivedEmail(
  to: string,
  teamName: string,
  locale: Locale,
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
  team: { id: string; name: string },
  isAccepted: boolean,
  locale: Locale,
) {
  return sendEmail(
    to,
    getInvitationAnsweredEmail(name, team, isAccepted, locale),
    'invitation answer',
  );
}

export function sendJoinRequestEmail(
  to: string,
  locale: Locale,
  team: { id: string; name: string },
  status: 'pending' | 'accepted' | 'declined',
) {
  return sendEmail(
    to,
    getJoinRequestEmail(team, locale, status),
    'join request',
  );
}

async function sendEmail(
  to: string,
  { subject, text, html }: { subject: string; text: string; html: string },
  kind:
    | 'sign-in'
    | 'team removal'
    | 'invitation'
    | 'invitation answer'
    | 'join request',
) {
  if (process.env.NODE_ENV === 'development') {
    logger.info({ to, subject, text }, `Development ${kind} email`);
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
    body: JSON.stringify({
      from: `HackSofia <${from}>`,
      to: [to],
      subject,
      text,
      html,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  }).catch(() => {
    throw deliveryError;
  });

  if (!response.ok) {
    throw deliveryError;
  }
}
