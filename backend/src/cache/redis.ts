import Redis from 'ioredis';
import { env } from '../config/env';

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 2,
  connectTimeout: 3000,
  retryStrategy: (times: number) => Math.min(times * 200, 2000),
});

redis.on('error', (error: Error) => {
  console.error('[redis] Connection error:', error.message);
});

const REDIS_HEALTH_TIMEOUT_MS = 2000;

export async function checkRedisHealth(): Promise<boolean> {
  let timeoutId: NodeJS.Timeout | undefined;

  try {
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('Redis health check timed out'));
      }, REDIS_HEALTH_TIMEOUT_MS);
    });

    const pong = await Promise.race([redis.ping(), timeoutPromise]);
    return pong === 'PONG';
  } catch {
    return false;
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export async function closeRedis(): Promise<void> {
  try {
    await redis.quit();
  } catch {
    redis.disconnect();
  }
}
