import { z } from 'zod';
import { authOrigin } from './auth.js';
import { AppError } from './errors.js';

const expectedHostname = new URL(authOrigin).hostname.toLowerCase();
const verification = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  'error-codes': z.array(z.string()).optional(),
  // Only the test keys send result_with_testing_key; real keys send metadata without it
  metadata: z
    .object({ result_with_testing_key: z.boolean().optional() })
    .optional(),
});
const serviceErrors = [
  'missing-input-secret',
  'invalid-input-secret',
  'internal-error',
];

export async function verifyTurnstile(token: string) {
  const unavailable = new AppError(
    503,
    'turnstile_unavailable',
    'Could not verify the Turnstile challenge.',
  );
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) throw unavailable;

  const response = await fetch(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    },
  ).catch(() => {
    throw unavailable;
  });
  if (!response.ok) throw unavailable;

  const result = verification.safeParse(
    await response.json().catch(() => undefined),
  );
  if (
    !result.success ||
    result.data['error-codes']?.some((code) => serviceErrors.includes(code))
  ) {
    throw unavailable;
  }
  // Cloudflare's test keys, used in development, always answer with the hostname example.com
  const isDevelopmentTest =
    process.env.NODE_ENV !== 'production' &&
    result.data.metadata?.result_with_testing_key === true;
  if (
    !result.data.success ||
    (result.data.hostname?.toLowerCase() !== expectedHostname &&
      !isDevelopmentTest)
  ) {
    throw new AppError(
      403,
      'turnstile_failed',
      'The Turnstile challenge failed.',
    );
  }
}
