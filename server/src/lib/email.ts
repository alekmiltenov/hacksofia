import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getInvitationAnsweredEmail } from '../emails/invitation-answered.js';
import { getInvitationReceivedEmail } from '../emails/invitation-received.js';
import { getJoinRequestEmail } from '../emails/join-request.js';
import { getRegistrationOpenEmail } from '../emails/registration-open.js';
import { getSignInEmail } from '../emails/sign-in.js';
import { getTeamRemovalEmail } from '../emails/team-removal.js';
import type { Locale, WaitingEmail } from '../generated/prisma/client.js';
import { AppError } from './errors.js';
import { logger } from './logger.js';

type EmailKind =
  | 'sign-in'
  | 'team removal'
  | 'invitation'
  | 'invitation answer'
  | 'join request'
  | 'registration open';

type EmailContent = { subject: string; text: string; html: string };

const batchResponse = z.object({
  errors: z.array(z.unknown()).nullish(),
});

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

/** Emails up to 100 people at once. Returns how many addresses Resend refused. */
export async function sendRegistrationOpenEmails(people: WaitingEmail[]) {
  const kind = 'registration open';
  if (process.env.NODE_ENV === 'development') {
    for (const { email, locale } of people) {
      await sendEmail(email, getRegistrationOpenEmail(locale), kind);
    }
    return 0;
  }
  const messages = people.map(({ email, locale }) =>
    toMessage(email, getRegistrationOpenEmail(locale)),
  );
  const response = await postToResend('emails/batch', messages, kind, {
    // One bad address must not stop the other 99.
    'x-batch-validation': 'permissive',
    // Sending the same batch again within 24 hours emails nobody twice. Someone
    // who left and came back to the list has a new createdAt, so a new key.
    'Idempotency-Key': createHash('sha256')
      .update(JSON.stringify(people))
      .digest('hex'),
  });
  const { errors } = batchResponse.parse(await response.json());
  return errors?.length ?? 0;
}

// The change it tells about is already saved, so a notification that can't be
// sent must not answer that change with an error. sendEmail has logged it.
async function sendNotification(
  to: string,
  content: EmailContent,
  kind: Exclude<EmailKind, 'sign-in'>,
) {
  await sendEmail(to, content, kind).catch(() => undefined);
}

async function sendEmail(to: string, content: EmailContent, kind: EmailKind) {
  if (process.env.NODE_ENV === 'development') {
    const { subject, text } = content;
    logger.info({ to, subject, text }, `Development ${kind} email`);
    return;
  }
  await postToResend('emails', toMessage(to, content), kind);
}

function toMessage(to: string, { subject, text, html }: EmailContent) {
  return {
    from: `HackSofia <${process.env.EMAIL_FROM}>`,
    to: [to],
    subject,
    text,
    html,
  };
}

async function postToResend(
  path: 'emails' | 'emails/batch',
  body: object,
  kind: EmailKind,
  headers?: Record<string, string>,
) {
  const fail = (status?: number) => {
    logger.warn({ status }, `Could not send the ${kind} email`);
    return new AppError(
      503,
      'email_delivery_failed',
      `Could not send the ${kind} email.`,
    );
  };
  const { RESEND_API_KEY: apiKey, EMAIL_FROM: from } = process.env;
  if (process.env.NODE_ENV !== 'production' || !apiKey || !from) {
    throw fail();
  }

  const post = () =>
    fetch(`https://api.resend.com/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(path === 'emails' ? 5000 : 30_000),
    }).catch(() => undefined);

  let response = await post();
  // Resend takes about 10 emails a second, so a crowd that signed in together
  // comes back spread over 9 seconds.
  if (response?.status === 429) {
    await new Promise((resolve) => {
      setTimeout(resolve, 1000 + Math.random() * 9000);
    });
    response = await post();
  }
  if (!response?.ok) {
    throw fail(response?.status);
  }
  return response;
}
