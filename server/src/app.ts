import express from 'express';
import helmet from 'helmet';
import { AppError, handleError } from './lib/errors.js';
import { health } from './routes/health.js';

export const app = express();

app.use(helmet());
app.use(express.json({ limit: '100kb' }));
app.use('/api', health);
app.use('/api', () => {
  throw new AppError(404, 'not_found', 'This API route does not exist.');
});
app.use(handleError);
