import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSignInEmail } from '../emails/sign-in.js';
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
    vi.useRealTimers();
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
          from: `HackSofia <${sender}>`,
          to: [recipient],
          ...getSignInEmail(link, 'en'),
        }),
      }),
    );
    expect(logInfo).not.toHaveBeenCalled();
  });

  it.each([
    [
      'en',
      'Sign in to HackSofia',
      `Press the button to sign in. The link works once and expires in 15 minutes.\n\n${link}\n\nNot expecting this email? You don’t need to do anything: nobody can sign in without the link.`,
    ],
    [
      'bg',
      'Вход в HackSofia',
      `Натисни бутона, за да влезеш. Линкът работи само веднъж и е валиден 15 минути.\n\n${link}\n\nНе очакваш този имейл? Не прави нищо: без линка никой не може да влезе.`,
    ],
  ] as const)(
    'logs the plain text locally in %s',
    async (locale, subject, text) => {
      vi.stubEnv('NODE_ENV', 'development');
      const logInfo = vi.spyOn(logger, 'info');

      await sendSignInEmail(recipient, link, locale);

      expect(logInfo).toHaveBeenCalledExactlyOnceWith(
        { to: recipient, subject, text },
        'Development sign-in email',
      );
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('sends once more after Resend asks to slow down', async () => {
    vi.useFakeTimers();
    const logWarning = vi.spyOn(logger, 'warn');
    send
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const sending = sendSignInEmail(recipient, link, 'en');
    await vi.advanceTimersByTimeAsync(999);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(9001);
    await sending;

    expect(send).toHaveBeenCalledTimes(2);
    expect(logWarning).not.toHaveBeenCalled();
  });

  it('gives up when Resend refuses the second try too', async () => {
    vi.useFakeTimers();
    const logWarning = vi.spyOn(logger, 'warn');
    send.mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 429 })),
    );

    const sending = expect(
      sendSignInEmail(recipient, link, 'en'),
    ).rejects.toMatchObject({ code: 'email_delivery_failed' });
    await vi.advanceTimersByTimeAsync(60_000);
    await sending;

    expect(send).toHaveBeenCalledTimes(2);
    expect(logWarning).toHaveBeenCalledExactlyOnceWith(
      { status: 429 },
      'Could not send the sign-in email',
    );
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
      const logWarning = vi.spyOn(logger, 'warn');
      const app = express();
      app.post('/send', () => sendSignInEmail(recipient, link, 'en'));
      app.use(handleError);

      const response = await request(app).post('/send');

      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        error: 'email_delivery_failed',
        message: 'Could not send the sign-in email.',
      });
      expect(logInfo).not.toHaveBeenCalled();
      expect(logError).not.toHaveBeenCalled();
      expect(logWarning).toHaveBeenCalledExactlyOnceWith(
        { status: failure === 'provider rejection' ? 422 : undefined },
        'Could not send the sign-in email',
      );
      expect(send).toHaveBeenCalledOnce();
    },
  );

  it.each(['RESEND_API_KEY', 'EMAIL_FROM'])(
    'reports missing production configuration for %s',
    async (setting) => {
      vi.stubEnv(setting, undefined);
      const logInfo = vi.spyOn(logger, 'info');
      const logWarning = vi.spyOn(logger, 'warn');

      await expect(
        sendSignInEmail(recipient, link, 'en'),
      ).rejects.toMatchObject({
        status: 503,
        code: 'email_delivery_failed',
      });
      expect(send).not.toHaveBeenCalled();
      expect(logInfo).not.toHaveBeenCalled();
      expect(logWarning).toHaveBeenCalledOnce();
    },
  );
});
