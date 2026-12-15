import { getInvitationAnsweredEmail } from '../emails/invitation-answered.js';
import { getInvitationReceivedEmail } from '../emails/invitation-received.js';
import { getJoinRequestEmail } from '../emails/join-request.js';
import { getSignInEmail } from '../emails/sign-in.js';
import { getTeamRemovalEmail } from '../emails/team-removal.js';
import type { Locale } from '../generated/prisma/client.js';
import { AppError } from './errors.js';
import { logger } from './logger.js';

type EmailKind =
  | 'sign-in'
  | 'team removal'
  | 'invitation'
  | 'invitation answer'
  | 'join request';

export function sendSignInEmail(to: string, link: string, locale: Locale) {
  return sendEmail(to, getSignInEmail(link, locale), 'sign-in');
}

export function sendTeamRemovalEmail(
  to: string,
  teamName: string,
  locale: Locale,
) {
  return sendNotification(
    to,
    getTeamRemovalEmail(teamName, locale),
    'team removal',
  );
}

export function sendInvitationReceivedEmail(
  to: string,
  teamName: string,
  locale: Locale,
) {
  return sendNotification(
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
  return sendNotification(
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
  return sendNotification(
    to,
    getJoinRequestEmail(team, locale, status),
    'join request',
  );
}

// The change it tells about is already saved, so a notification that can't be
// sent must not answer that change with an error. sendEmail has logged it.
async function sendNotification(
  to: string,
  content: { subject: string; text: string; html: string },
  kind: Exclude<EmailKind, 'sign-in'>,
) {
  await sendEmail(to, content, kind).catch(() => undefined);
}

async function sendEmail(
  to: string,
  { subject, text, html }: { subject: string; text: string; html: string },
  kind: EmailKind,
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

  const post = () =>
    fetch('https://api.resend.com/emails', {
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
    }).catch(() => undefined);

  let response = await post();
  // Resend takes about 10 emails a second. The random part keeps a crowd that
  // signed in together from coming back together.
  if (response?.status === 429) {
    await new Promise((resolve) => {
      setTimeout(resolve, 1000 + Math.random() * 3000);
    });
    response = await post();
  }
  if (!response?.ok) {
    logger.warn(
      { status: response?.status },
      `Could not send the ${kind} email`,
    );
    throw deliveryError;
  }
}
