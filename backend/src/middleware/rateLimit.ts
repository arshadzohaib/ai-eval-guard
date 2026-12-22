import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { redis } from '../cache/redis';

export interface RateLimitOptions {
  windowMs?: number;
  maxRequests?: number;
  keyPrefix?: string;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 30;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function createRateLimiter(options: RateLimitOptions = {}): RequestHandler {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS;
  const keyPrefix = options.keyPrefix ?? 'api';
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const clientIp = getClientIp(req);
    const redisKey = `ratelimit:${keyPrefix}:${clientIp}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    const member = `${now}:${crypto.randomUUID()}`;

    try {
      const pipeline = redis
        .multi()
        .zremrangebyscore(redisKey, 0, windowStart)
        .zadd(redisKey, now, member)
        .zcard(redisKey)
        .expire(redisKey, windowSeconds);

      const results = await pipeline.exec();
      const countResult = results?.[2];

      if (!countResult || countResult[0] !== null) {
        throw countResult?.[0] ?? new Error('Unexpected Redis pipeline response');
      }

      const currentCount = Number(countResult[1]);

      if (currentCount > maxRequests) {
        await redis.zrem(redisKey, member);
        res.setHeader('X-RateLimit-Limit', String(maxRequests));
        res.setHeader('X-RateLimit-Remaining', '0');
        res.status(429).json({
          error: 'Rate limit exceeded. Please try again shortly.',
        });
        return;
      }

      const remaining = Math.max(0, maxRequests - currentCount);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      next();
    } catch (error) {
      console.warn('[rateLimit] Redis unavailable; failing open for request:', error);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(maxRequests));
      next();
    }
  };
}
