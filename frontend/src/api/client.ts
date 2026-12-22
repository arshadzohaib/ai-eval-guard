const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

export type LlmProvider = 'gemini' | 'mistral';
export type EvalRunStatus = 'pending' | 'running' | 'completed' | 'failed';
export type CaseDiffStatus = 'passed' | 'improved' | 'regression' | 'both_failed';

export interface Dataset {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface DatasetWithCount extends Dataset {
  case_count: number;
}

export interface TestCase {
  id: string;
  dataset_id: string;
  question: string;
  expected_answer: string;
  context: string | null;
  created_at: string;
}

export interface DatasetWithCases extends Dataset {
  test_cases: TestCase[];
}

export interface CreateDatasetPayload {
  name: string;
  description?: string;
}

export interface CreateTestCasePayload {
  question: string;
  expected_answer: string;
  context?: string;
}

export interface AddTestCasesResponse {
  dataset_id: string;
  inserted_count: number;
  cases: TestCase[];
}

export interface EvalRun {
  id: string;
  dataset_id: string;
  label: string;
  provider: string;
  model: string;
  system_prompt: string;
  status: EvalRunStatus;
  avg_accuracy: number | null;
  avg_latency_ms: number | null;
  total_cost_usd: number;
  hallucination_count: number;
  created_at: string;
}

export interface EvalResultWithCase {
  id: string;
  run_id: string;
  test_case_id: string;
  question: string;
  expected_answer: string;
  context: string | null;
  actual_output: string;
  score: number;
  passed: boolean;
  hallucinated: boolean;
  judge_reason: string | null;
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  created_at: string;
}

export interface EvalRunDetail extends EvalRun {
  results: EvalResultWithCase[];
}

export interface CreateRunPayload {
  datasetId: string;
  label: string;
  provider: LlmProvider;
  model?: string;
  systemPrompt: string;
  judgeModel?: string;
  temperature?: number;
  bypassCache?: boolean;
}

export interface CompareCaseSide {
  actual_output: string;
  score: number;
  passed: boolean;
  hallucinated: boolean;
  judge_reason: string | null;
  latency_ms: number;
  cost_usd: number;
}

export interface CompareCaseRow {
  test_case_id: string;
  question: string;
  expected_answer: string;
  context: string | null;
  status: CaseDiffStatus;
  runA: CompareCaseSide;
  runB: CompareCaseSide;
}

export interface CompareRunsResponse {
  runA: EvalRun;
  runB: EvalRun;
  deltas: {
    accuracyDelta: number;
    latencyDeltaMs: number;
    costDeltaUsd: number;
    costDeltaPct: number;
    hallucinationDelta: number;
  };
  regressionDetected: boolean;
  summary: string;
  cases: CompareCaseRow[];
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    let errorDetails: unknown;
    try {
      const payload = (await response.json()) as { error?: string; details?: unknown };
      if (typeof payload.error === 'string') {
        errorMessage = payload.error;
      }
      errorDetails = payload.details;
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(response.status, errorMessage, errorDetails);
  }

  return (await response.json()) as T;
}

export function getDatasets(): Promise<DatasetWithCount[]> {
  return request<DatasetWithCount[]>('/api/datasets');
}

export function getDatasetById(id: string): Promise<DatasetWithCases> {
  return request<DatasetWithCases>(`/api/datasets/${encodeURIComponent(id)}`);
}

export function createDataset(data: CreateDatasetPayload): Promise<Dataset> {
  return request<Dataset>('/api/datasets', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function addTestCases(
  id: string,
  cases: CreateTestCasePayload | readonly CreateTestCasePayload[],
): Promise<AddTestCasesResponse> {
  const body = Array.isArray(cases) ? { cases } : cases;
  return request<AddTestCasesResponse>(`/api/datasets/${encodeURIComponent(id)}/cases`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getRuns(datasetId?: string): Promise<EvalRun[]> {
  const query = datasetId ? `?datasetId=${encodeURIComponent(datasetId)}` : '';
  return request<EvalRun[]>(`/api/runs${query}`);
}

export function getRunById(id: string): Promise<EvalRunDetail> {
  return request<EvalRunDetail>(`/api/runs/${encodeURIComponent(id)}`);
}

export function createRun(payload: CreateRunPayload): Promise<EvalRunDetail> {
  return request<EvalRunDetail>('/api/runs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function compareRuns(runAId: string, runBId: string): Promise<CompareRunsResponse> {
  const params = new URLSearchParams({ runA: runAId, runB: runBId });
  return request<CompareRunsResponse>(`/api/compare?${params.toString()}`);
}
