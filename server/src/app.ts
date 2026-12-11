import express from 'express';
import { health } from './routes/health.js';

export const app = express();

app.use('/api', health);
