import { z } from 'zod';

export const datasetIdParamSchema = z.object({
  id: z.string().uuid('Dataset ID must be a valid UUID'),
});

export const createDatasetSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Dataset name must be at least 2 characters')
    .max(120, 'Dataset name must be at most 120 characters'),
  description: z.string().trim().max(1000).optional().default(''),
});

export const createTestCaseSchema = z.object({
  question: z.string().trim().min(3, 'Question must be at least 3 characters'),
  expected_answer: z.string().trim().min(1, 'Expected answer is required'),
  context: z.string().trim().optional(),
});

export const bulkCreateTestCasesSchema = z.object({
  cases: z
    .array(createTestCaseSchema)
    .min(1, 'At least 1 test case is required')
    .max(100, 'At most 100 test cases can be added per request'),
});

export type DatasetIdParam = z.infer<typeof datasetIdParamSchema>;
export type CreateDatasetInput = z.infer<typeof createDatasetSchema>;
export type CreateTestCaseInput = z.infer<typeof createTestCaseSchema>;
export type BulkCreateTestCasesInput = z.infer<typeof bulkCreateTestCasesSchema>;

export function parseTestCasesPayload(body: unknown): CreateTestCaseInput[] {
  if (typeof body === 'object' && body !== null && 'cases' in body) {
    return bulkCreateTestCasesSchema.parse(body).cases;
  }
  return [createTestCaseSchema.parse(body)];
}
