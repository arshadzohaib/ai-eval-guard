import cors from 'cors';
import express, { type Request, type Response } from 'express';
import { checkRedisHealth, closeRedis } from './cache/redis';
import { env } from './config/env';
import { runMigrations } from './db/migrate';
import { checkPostgresHealth, closePool } from './db/pool';
import { seedDatabase } from './db/seed';
import { AppError, errorHandler, notFoundHandler } from './middleware/errorHandler';
import { compareRouter } from './routes/compare.routes';
import { datasetsRouter } from './routes/datasets.routes';
import { llmRouter } from './routes/llm.routes';
import { runsRouter } from './routes/runs.routes';

export function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, `Origin ${origin} is not allowed by CORS`));
      },
      credentials: true,
    }),
  );

  app.use(express.json());

  app.get('/health', async (_req: Request, res: Response) => {
    const [pgResult, redisResult] = await Promise.allSettled([
      checkPostgresHealth(),
      checkRedisHealth(),
    ]);

    const postgresConnected = pgResult.status === 'fulfilled' && pgResult.value;
    const redisConnected = redisResult.status === 'fulfilled' && redisResult.value;
    const allHealthy = postgresConnected && redisConnected;

    res.status(allHealthy ? 200 : 503).json({
      status: allHealthy ? 'ok' : 'degraded',
      postgres: postgresConnected ? 'connected' : 'disconnected',
      redis: redisConnected ? 'connected' : 'disconnected',
    });
  });

  app.use('/api/datasets', datasetsRouter);
  app.use('/api/llm', llmRouter);
  app.use('/api/runs', runsRouter);
  app.use('/api/compare', compareRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function startServer(): Promise<void> {
  await runMigrations();
  await seedDatabase();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[backend] AI Eval Guard API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[backend] Received ${signal}, shutting down gracefully...`);

    server.close(async () => {
      await Promise.allSettled([closePool(), closeRedis()]);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

startServer().catch(async (error: unknown) => {
  console.error('[backend] Failed to start server:', error);
  await Promise.allSettled([closePool(), closeRedis()]);
  process.exit(1);
});
