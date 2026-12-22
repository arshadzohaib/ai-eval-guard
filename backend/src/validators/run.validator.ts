import { z } from 'zod';

export const createRunSchema = z.object({
  datasetId: z.string().uuid('datasetId must be a valid UUID'),
  label: z
    .string()
    .trim()
    .min(2, 'label must be at least 2 characters')
    .max(100, 'label must be at most 100 characters'),
  provider: z.enum(['gemini', 'mistral']),
  model: z.string().trim().min(1).optional(),
  systemPrompt: z.string().trim().min(5, 'systemPrompt must be at least 5 characters'),
  judgeModel: z.string().trim().min(1).optional(),
  temperature: z.number().min(0).max(2).optional(),
  bypassCache: z.boolean().optional(),
});

export const judgeOutputSchema = z.object({
  score: z.number().min(0).max(1),
  passed: z.boolean(),
  hallucinated: z.boolean(),
  reason: z.string().trim().min(1),
});

export const compareQuerySchema = z.object({
  runA: z.string().uuid('runA must be a valid UUID'),
  runB: z.string().uuid('runB must be a valid UUID'),
});

export const runIdParamSchema = z.object({
  id: z.string().uuid('Run ID must be a valid UUID'),
});

export const listRunsQuerySchema = z.object({
  datasetId: z.string().uuid('datasetId must be a valid UUID').optional(),
});

export type CreateRunInput = z.infer<typeof createRunSchema>;
export type JudgeOutput = z.infer<typeof judgeOutputSchema>;
export type CompareQuery = z.infer<typeof compareQuerySchema>;
