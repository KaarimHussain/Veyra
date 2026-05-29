import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { taskRoutes } from './routes/task.js';
import { healthRoutes } from './routes/health.js';
import { modelsRoutes } from './routes/models.js';
import { browserManager } from './browser/index.js';

const app = Fastify({
  logger: { level: process.env.LOG_LEVEL ?? 'info' },
  disableRequestLogging: false,
  bodyLimit: 1_000_000,
});

await app.register(cors, {
  origin: process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()) ?? 'http://localhost:3000',
  credentials: true,
});

await app.register(healthRoutes);
await app.register(modelsRoutes);
await app.register(taskRoutes);

app.get('/', async () => ({ name: 'veyra-agent', version: '0.1.0' }));

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, 'shutting down');
  try {
    await app.close();
    await browserManager.shutdown();
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ port, host });
  app.log.info(`veyra-agent listening on http://${host}:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
