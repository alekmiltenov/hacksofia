import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { logger } from './logger.js';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const handleError: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof AppError) {
    return res.status(error.status).json({
      error: error.code,
      message: error.message,
      fields: error.fields,
    });
  }

  if (error instanceof ZodError) {
    return res.status(400).json({
      error: 'validation_failed',
      message: 'The request is invalid.',
      fields: getValidationFields(error),
    });
  }

  const type =
    error instanceof Error && 'type' in error ? error.type : undefined;
  if (type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'validation_failed',
      message: 'The JSON body is malformed.',
    });
  }

  if (type === 'charset.unsupported' || type === 'encoding.unsupported') {
    return res.status(400).json({
      error: 'validation_failed',
      message: 'The JSON body uses an unsupported charset or content encoding.',
    });
  }

  if (type === 'entity.too.large') {
    return res.status(413).json({
      error: 'payload_too_large',
      message: 'The JSON body exceeds 100 KB.',
    });
  }

  logger.error({ err: error }, 'Unexpected request error');
  return res.status(500).json({
    error: 'internal_error',
    message: 'An unexpected error occurred.',
  });
};

function getValidationFields(error: ZodError): Record<string, string> {
  const fields = new Map<string, string>();

  for (const issue of error.issues) {
    switch (issue.code) {
      case 'unrecognized_keys':
        for (const key of issue.keys) {
          fields.set([...issue.path, key].join('.'), 'unknown_field');
        }
        break;
      case 'too_small':
        fields.set(issue.path.join('.'), 'too_short');
        break;
      case 'too_big':
        fields.set(issue.path.join('.'), 'too_long');
        break;
      default:
        fields.set(issue.path.join('.'), 'invalid');
    }
  }

  return Object.fromEntries(fields);
}
