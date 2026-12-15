import { expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { serializeError } from './logger.js';

it('logs a refused row without its values', () => {
  // Shaped like the error Prisma throws for a database check constraint.
  const refused = new Prisma.PrismaClientKnownRequestError(
    'Database error. Code: `23514`.',
    {
      code: 'P2039',
      clientVersion: 'test',
      meta: {
        driverAdapterError: {
          cause: {
            detail: 'Failing row contains (Secret Person, 0888123456).',
          },
        },
      },
    },
  );

  const logged = serializeError(refused);
  const line = JSON.stringify(logged);

  expect(logged.type).toBe('PrismaClientKnownRequestError');
  expect(logged).toHaveProperty('code', 'P2039');
  expect(logged.message).toContain('23514');
  expect(logged.stack).toContain('PrismaClientKnownRequestError');
  expect(line).not.toContain('Secret Person');
  expect(line).not.toContain('0888123456');
});
