import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppError, handleError } from './errors.js';
import { logger } from './logger.js';

describe('handleError', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports each invalid field with a stable code', async () => {
    const app = express();
    const member = z.strictObject({
      name: z.string().min(2),
      bio: z.string().max(3),
      isLeader: z.boolean(),
    });
    const body = z.strictObject({ members: z.array(member) });

    app.use(express.json());
    app.post('/validate', (req, res) => {
      body.parse(req.body);
      res.sendStatus(204);
    });
    app.use(handleError);

    const response = await request(app)
      .post('/validate')
      .send({
        members: [
          { name: 'A', bio: 'abcd', isLeader: 'yes', extra: 1, another: 2 },
        ],
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'validation_failed',
      message: 'The request is invalid.',
      fields: {
        'members.0.name': 'too_short',
        'members.0.bio': 'too_long',
        'members.0.isLeader': 'invalid',
        'members.0.extra': 'unknown_field',
        'members.0.another': 'unknown_field',
      },
    });
  });

  it('names numbers outside their limits too_low and too_high', async () => {
    const app = express();
    const body = z.strictObject({
      low: z.int32().min(1),
      high: z.number().max(5),
      tiny: z.int32(),
      huge: z.int32(),
      name: z.string().min(2),
    });

    app.use(express.json());
    app.post('/validate', (req, res) => {
      body.parse(req.body);
      res.sendStatus(204);
    });
    app.use(handleError);

    const response = await request(app)
      .post('/validate')
      .send({ low: 0, high: 6, tiny: -1e20, huge: 1e20, name: 'A' });

    expect(response.body).toMatchObject({
      fields: {
        low: 'too_low',
        high: 'too_high',
        tiny: 'too_low',
        huge: 'too_high',
        name: 'too_short',
      },
    });
  });

  it('preserves the status, code, message and fields from AppError', async () => {
    const app = express();
    app.get('/failure', () => {
      throw new AppError(400, 'validation_failed', 'The name is too short.', {
        name: 'too_short',
      });
    });
    app.use(handleError);

    const response = await request(app).get('/failure');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'validation_failed',
      message: 'The name is too short.',
      fields: { name: 'too_short' },
    });
  });

  it('returns a validation error when Express cannot decode a path parameter', async () => {
    const app = express();
    app.get('/items/:id', (_req, res) => res.sendStatus(204));
    app.use(handleError);

    const response = await request(app).get('/items/%ZZ').expect(400);

    expect(response.body).toEqual({
      error: 'validation_failed',
      message: 'A path parameter cannot be decoded.',
    });
  });

  it('logs a rejected route error and sends a generic 500 response', async () => {
    const app = express();
    const error = new Error('Private error details');
    const logError = vi.spyOn(logger, 'error');
    app.get('/failure', () => Promise.reject(error));
    app.use(handleError);

    const response = await request(app).get('/failure');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: 'internal_error',
      message: 'An unexpected error occurred.',
    });
    expect(logError).toHaveBeenCalledWith(
      { err: error },
      'Unexpected request error',
    );
  });
});
