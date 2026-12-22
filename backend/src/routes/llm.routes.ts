import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { createRateLimiter } from '../middleware/rateLimit';
import { llmClient } from '../services/llmClient';

const llmTestSchema = z.object({
  provider: z.enum(['gemini', 'mistral']),
  model: z.string().trim().min(1).optional(),
  systemPrompt: z.string().trim().min(1, 'systemPrompt is required'),
  userPrompt: z.string().trim().min(1, 'userPrompt is required'),
  temperature: z.number().min(0).max(2).optional(),
  bypassCache: z.boolean().optional(),
});

export const llmRouter = Router();

const llmTestRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'llm-test',
});

llmRouter.post(
  '/test',
  llmTestRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = llmTestSchema.parse(req.body);
      const result = await llmClient.generate(payload);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
);
