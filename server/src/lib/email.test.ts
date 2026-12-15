import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendSignInEmail } from './email.js';
import { handleError } from './errors.js';
import { logger } from './logger.js';

const recipient = 'participant@example.com';
const link = 'https://example.com/verify?token=example-token';
const sender = 'notifications@example.com';
const apiKey = 'test-key';
const send = vi.fn<typeof fetch>();

describe('sendSignInEmail', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', apiKey);
    vi.stubEnv('EMAIL_FROM', sender);
    vi.stubGlobal('fetch', send.mockReset());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('sends an English email through Resend without logging it', async () => {
    const logInfo = vi.spyOn(logger, 'info');
    send.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await sendSignInEmail(recipient, link, 'en');

    expect(send).toHaveBeenCalledExactlyOnceWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: sender,
          to: [recipient],
          subject: 'Sign in to HackSofia',
          text: `Use this link to sign in to HackSofia:\n\n${link}\n\nThis one-time link expires in 15 minutes. If you did not request it, you can ignore this email.`,
        }),
      }),
    );
    expect(logInfo).not.toHaveBeenCalled();
  });

  it.each([
    [
      'bg',
      'Вход в HackSofia',
      `Използвай този линк, за да влезеш в HackSofia:\n\n${link}\n\nЛинкът е за еднократна употреба и е валиден 15 минути. Ако не си поискал линка, можеш да пренебрегнеш този имейл.`,
    ],
    [
      undefined,
      'Sign in to HackSofia / Вход в HackSofia',
      `Use this link to sign in to HackSofia:\n\n${link}\n\nThis one-time link expires in 15 minutes. If you did not request it, you can ignore this email.\n\n---\n\nИзползвай този линк, за да влезеш в HackSofia:\n\n${link}\n\nЛинкът е за еднократна употреба и е валиден 15 минути. Ако не си поискал линка, можеш да пренебрегнеш този имейл.`,
    ],
  ])('logs the email locally for locale %s', async (locale, subject, text) => {
    vi.stubEnv('NODE_ENV', 'development');
    const logInfo = vi.spyOn(logger, 'info');

    await sendSignInEmail(recipient, link, locale);

    expect(logInfo).toHaveBeenCalledExactlyOnceWith(
      { to: recipient, subject, text },
      'Development sign-in email',
    );
    expect(send).not.toHaveBeenCalled();
  });

  it.each(['provider rejection', 'network failure'])(
    'reports a safe API error after %s',
    async (failure) => {
      const privateDetails = `Provider details with verification link ${link}`;
      if (failure === 'provider rejection') {
        send.mockResolvedValueOnce(
          new Response(privateDetails, { status: 422 }),
        );
      } else {
        send.mockRejectedValueOnce(new Error(privateDetails));
      }

      const logInfo = vi.spyOn(logger, 'info');
      const logError = vi.spyOn(logger, 'error');
      const app = express();
      app.post('/send', () => sendSignInEmail(recipient, link));
      app.use(handleError);

      const response = await request(app).post('/send');

      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        error: 'email_delivery_failed',
        message: 'Could not send the sign-in email.',
      });
      expect(logInfo).not.toHaveBeenCalled();
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it.each(['RESEND_API_KEY', 'EMAIL_FROM'])(
    'reports missing production configuration for %s',
    async (setting) => {
      vi.stubEnv(setting, undefined);
      const logInfo = vi.spyOn(logger, 'info');

      await expect(sendSignInEmail(recipient, link)).rejects.toMatchObject({
        status: 503,
        code: 'email_delivery_failed',
      });
      expect(send).not.toHaveBeenCalled();
      expect(logInfo).not.toHaveBeenCalled();
    },
  );
});
