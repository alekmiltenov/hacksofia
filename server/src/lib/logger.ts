import { pino } from 'pino';

export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
  serializers: { err: serializeError },
});

export function serializeError(error: Error) {
  const serialized = pino.stdSerializers.err(error);
  // When the database refuses a row, Prisma puts the row's values in `meta`.
  delete serialized.meta;
  return serialized;
}
