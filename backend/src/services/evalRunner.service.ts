import pLimit from 'p-limit';
import { DEFAULT_MODELS } from '../config/pricing';
import { query } from '../db/pool';
import { AppError } from '../middleware/errorHandler';
import { getDatasetById, type TestCase } from './dataset.service';
import { judgeAnswer } from './judge.service';
import { llmClient } from './llmClient';
import type { CreateRunInput } from '../validators/run.validator';

export type EvalRunStatus = 'pending' | 'running' | 'completed' | 'failed';
export type CaseDiffStatus = 'passed' | 'improved' | 'regression' | 'both_failed';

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
  created_at: Date;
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
  created_at: Date;
}

export interface EvalRunDetail extends EvalRun {
  results: EvalResultWithCase[];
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

interface CaseExecutionOutcome {
  succeeded: boolean;
  score: number;
  hallucinated: boolean;
  latencyMs: number;
  costUsd: number;
}

const EVAL_CONCURRENCY = 3;

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function buildCandidateUserPrompt(testCase: TestCase): string {
  if (testCase.context && testCase.context.trim().length > 0) {
    return `Policy / Reference Context:\n${testCase.context.trim()}\n\nCustomer Question:\n${testCase.question}`;
  }
  return testCase.question;
}

async function executeSingleTestCase(
  runId: string,
  testCase: TestCase,
  input: CreateRunInput,
  resolvedModel: string,
): Promise<CaseExecutionOutcome> {
  try {
    const candidate = await llmClient.generate({
      provider: input.provider,
      model: resolvedModel,
      systemPrompt: input.systemPrompt,
      userPrompt: buildCandidateUserPrompt(testCase),
      temperature: input.temperature,
      bypassCache: input.bypassCache ?? false,
    });

    const judgment = await judgeAnswer({
      provider: input.provider,
      judgeModel: input.judgeModel,
      question: testCase.question,
      expectedAnswer: testCase.expected_answer,
      context: testCase.context,
      actualOutput: candidate.text,
      bypassCache: input.bypassCache ?? false,
    });

    await query(
      `INSERT INTO eval_results (
         run_id,
         test_case_id,
         actual_output,
         score,
         passed,
         hallucinated,
         judge_reason,
         latency_ms,
         input_tokens,
         output_tokens,
         cost_usd
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        runId,
        testCase.id,
        candidate.text,
        judgment.score,
        judgment.passed,
        judgment.hallucinated,
        judgment.reason,
        candidate.latencyMs,
        candidate.inputTokens,
        candidate.outputTokens,
        candidate.costUsd,
      ],
    );

    return {
      succeeded: true,
      score: judgment.score,
      hallucinated: judgment.hallucinated,
      latencyMs: candidate.latencyMs,
      costUsd: candidate.costUsd,
    };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : 'Unexpected error during test case execution';

    await query(
      `INSERT INTO eval_results (
         run_id,
         test_case_id,
         actual_output,
         score,
         passed,
         hallucinated,
         judge_reason,
         latency_ms,
         input_tokens,
         output_tokens,
         cost_usd
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        runId,
        testCase.id,
        '',
        0,
        false,
        false,
        `Evaluation error: ${reason}`,
        0,
        0,
        0,
        0,
      ],
    );

    return {
      succeeded: false,
      score: 0,
      hallucinated: false,
      latencyMs: 0,
      costUsd: 0,
    };
  }
}

export async function createAndExecuteRun(input: CreateRunInput): Promise<EvalRunDetail> {
  const dataset = await getDatasetById(input.datasetId);
  if (!dataset) {
    throw new AppError(404, 'Dataset not found');
  }
  if (dataset.test_cases.length === 0) {
    throw new AppError(400, 'Dataset has no test cases to evaluate');
  }

  const resolvedModel = input.model?.trim() || DEFAULT_MODELS[input.provider];

  const runInsert = await query<EvalRun>(
    `INSERT INTO eval_runs (
       dataset_id,
       label,
       provider,
       model,
       system_prompt,
       status
     )
     VALUES ($1, $2, $3, $4, $5, 'running')
     RETURNING
       id,
       dataset_id,
       label,
       provider,
       model,
       system_prompt,
       status,
       avg_accuracy,
       avg_latency_ms,
       total_cost_usd::float8 AS total_cost_usd,
       hallucination_count,
       created_at`,
    [input.datasetId, input.label, input.provider, resolvedModel, input.systemPrompt],
  );

  const run = runInsert.rows[0];
  if (!run) {
    throw new Error('Failed to create evaluation run');
  }

  const limit = pLimit(EVAL_CONCURRENCY);
  const settled = await Promise.allSettled(
    dataset.test_cases.map((testCase) =>
      limit(() => executeSingleTestCase(run.id, testCase, input, resolvedModel)),
    ),
  );

  let succeededCount = 0;
  let scoreSum = 0;
  let latencySum = 0;
  let totalCostUsd = 0;
  let hallucinationCount = 0;

  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      if (outcome.value.succeeded) {
        succeededCount += 1;
      }
      scoreSum += outcome.value.score;
      latencySum += outcome.value.latencyMs;
      totalCostUsd += outcome.value.costUsd;
      if (outcome.value.hallucinated) {
        hallucinationCount += 1;
      }
    }
  }

  const totalCases = dataset.test_cases.length;
  const avgAccuracy = roundTo(scoreSum / totalCases, 4);
  const avgLatencyMs = roundTo(latencySum / totalCases, 2);
  const roundedTotalCost = roundTo(totalCostUsd, 6);
  const finalStatus: EvalRunStatus = succeededCount === 0 ? 'failed' : 'completed';

  await query(
    `UPDATE eval_runs
     SET
       status = $2,
       avg_accuracy = $3,
       avg_latency_ms = $4,
       total_cost_usd = $5,
       hallucination_count = $6
     WHERE id = $1`,
    [run.id, finalStatus, avgAccuracy, avgLatencyMs, roundedTotalCost, hallucinationCount],
  );

  const completed = await getRunById(run.id);
  if (!completed) {
    throw new Error('Failed to load completed evaluation run');
  }

  return completed;
}

export async function listRuns(datasetId?: string): Promise<EvalRun[]> {
  if (datasetId) {
    const result = await query<EvalRun>(
      `SELECT
         id,
         dataset_id,
         label,
         provider,
         model,
         system_prompt,
         status,
         avg_accuracy,
         avg_latency_ms,
         total_cost_usd::float8 AS total_cost_usd,
         hallucination_count,
         created_at
       FROM eval_runs
       WHERE dataset_id = $1
       ORDER BY created_at DESC`,
      [datasetId],
    );
    return result.rows;
  }

  const result = await query<EvalRun>(
    `SELECT
       id,
       dataset_id,
       label,
       provider,
       model,
       system_prompt,
       status,
       avg_accuracy,
       avg_latency_ms,
       total_cost_usd::float8 AS total_cost_usd,
       hallucination_count,
       created_at
     FROM eval_runs
     ORDER BY created_at DESC`,
  );
  return result.rows;
}

export async function getRunById(id: string): Promise<EvalRunDetail | null> {
  const runResult = await query<EvalRun>(
    `SELECT
       id,
       dataset_id,
       label,
       provider,
       model,
       system_prompt,
       status,
       avg_accuracy,
       avg_latency_ms,
       total_cost_usd::float8 AS total_cost_usd,
       hallucination_count,
       created_at
     FROM eval_runs
     WHERE id = $1`,
    [id],
  );

  const run = runResult.rows[0];
  if (!run) {
    return null;
  }

  const resultsQuery = await query<EvalResultWithCase>(
    `SELECT
       er.id,
       er.run_id,
       er.test_case_id,
       tc.question,
       tc.expected_answer,
       tc.context,
       er.actual_output,
       COALESCE(er.score, 0)::float8 AS score,
       er.passed,
       er.hallucinated,
       er.judge_reason,
       er.latency_ms,
       er.input_tokens,
       er.output_tokens,
       er.cost_usd::float8 AS cost_usd,
       er.created_at
     FROM eval_results er
     INNER JOIN test_cases tc ON tc.id = er.test_case_id
     WHERE er.run_id = $1
     ORDER BY tc.created_at ASC`,
    [id],
  );

  return {
    ...run,
    results: resultsQuery.rows,
  };
}

function classifyCaseDiff(a: EvalResultWithCase, b: EvalResultWithCase): CaseDiffStatus {
  if ((a.passed && !b.passed) || (!a.hallucinated && b.hallucinated)) {
    return 'regression';
  }
  if (!a.passed && b.passed) {
    return 'improved';
  }
  if (a.passed && b.passed) {
    return 'passed';
  }
  return 'both_failed';
}

function buildComparisonSummary(
  labelB: string,
  deltas: CompareRunsResponse['deltas'],
  regressionDetected: boolean,
): string {
  const costAbsPct = Math.abs(deltas.costDeltaPct).toFixed(1);
  const costPhrase =
    deltas.costDeltaPct < 0
      ? `reduced cost by ${costAbsPct}%`
      : deltas.costDeltaPct > 0
        ? `increased cost by ${costAbsPct}%`
        : 'kept cost unchanged';

  const accuracyPctPoints = Math.abs(deltas.accuracyDelta * 100).toFixed(1);

  if (regressionDetected) {
    const issues: string[] = [];
    if (deltas.accuracyDelta < 0) {
      issues.push(`regressed accuracy by ${accuracyPctPoints}%`);
    }
    if (deltas.hallucinationDelta > 0) {
      issues.push(`added ${deltas.hallucinationDelta} hallucination(s)`);
    }
    return `${labelB} ${costPhrase}, but ${issues.join(' and ')}.`;
  }

  if (deltas.accuracyDelta > 0) {
    return `${labelB} ${costPhrase} and improved accuracy by ${accuracyPctPoints}% with no regressions.`;
  }

  return `${labelB} ${costPhrase} and matched baseline accuracy with no regressions.`;
}

export async function compareRuns(
  runAId: string,
  runBId: string,
): Promise<CompareRunsResponse> {
  const [runADetail, runBDetail] = await Promise.all([
    getRunById(runAId),
    getRunById(runBId),
  ]);

  if (!runADetail) {
    throw new AppError(404, `Run A (${runAId}) not found`);
  }
  if (!runBDetail) {
    throw new AppError(404, `Run B (${runBId}) not found`);
  }

  const runBByCase = new Map<string, EvalResultWithCase>();
  for (const row of runBDetail.results) {
    runBByCase.set(row.test_case_id, row);
  }

  const cases: CompareCaseRow[] = [];
  for (const rowA of runADetail.results) {
    const rowB = runBByCase.get(rowA.test_case_id);
    if (!rowB) {
      continue;
    }

    cases.push({
      test_case_id: rowA.test_case_id,
      question: rowA.question,
      expected_answer: rowA.expected_answer,
      context: rowA.context,
      status: classifyCaseDiff(rowA, rowB),
      runA: {
        actual_output: rowA.actual_output,
        score: rowA.score,
        passed: rowA.passed,
        hallucinated: rowA.hallucinated,
        judge_reason: rowA.judge_reason,
        latency_ms: rowA.latency_ms,
        cost_usd: rowA.cost_usd,
      },
      runB: {
        actual_output: rowB.actual_output,
        score: rowB.score,
        passed: rowB.passed,
        hallucinated: rowB.hallucinated,
        judge_reason: rowB.judge_reason,
        latency_ms: rowB.latency_ms,
        cost_usd: rowB.cost_usd,
      },
    });
  }

  const accA = runADetail.avg_accuracy ?? 0;
  const accB = runBDetail.avg_accuracy ?? 0;
  const latA = runADetail.avg_latency_ms ?? 0;
  const latB = runBDetail.avg_latency_ms ?? 0;
  const costA = runADetail.total_cost_usd;
  const costB = runBDetail.total_cost_usd;

  const accuracyDelta = roundTo(accB - accA, 4);
  const latencyDeltaMs = Math.round(latB - latA);
  const costDeltaUsd = roundTo(costB - costA, 6);
  const costDeltaPct = costA > 0 ? roundTo(((costB - costA) / costA) * 100, 2) : 0;
  const hallucinationDelta = runBDetail.hallucination_count - runADetail.hallucination_count;

  const regressionDetected = accuracyDelta < 0 || hallucinationDelta > 0;
  const deltas = {
    accuracyDelta,
    latencyDeltaMs,
    costDeltaUsd,
    costDeltaPct,
    hallucinationDelta,
  };

  const { results: _resultsA, ...runAMeta } = runADetail;
  const { results: _resultsB, ...runBMeta } = runBDetail;

  return {
    runA: runAMeta,
    runB: runBMeta,
    deltas,
    regressionDetected,
    summary: buildComparisonSummary(runBMeta.label, deltas, regressionDetected),
    cases,
  };
}
