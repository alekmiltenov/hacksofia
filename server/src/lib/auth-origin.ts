import { z } from 'zod';

export const authOrigin = new URL(
  z
    .union([
      z.httpUrl(),
      z.url({ protocol: /^http$/, hostname: /^localhost$/ }),
    ])
    .refine(
      (url) =>
        process.env.NODE_ENV !== 'production' ||
        new URL(url).protocol === 'https:',
      'BETTER_AUTH_URL must use HTTPS in production.',
    )
    .parse(process.env.BETTER_AUTH_URL),
).origin;
