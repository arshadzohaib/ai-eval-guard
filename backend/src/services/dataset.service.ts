import { pool, query } from '../db/pool';
import type { CreateDatasetInput, CreateTestCaseInput } from '../validators/dataset.validator';

export interface Dataset {
  id: string;
  name: string;
  description: string;
  created_at: Date;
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
  created_at: Date;
}

export interface DatasetWithCases extends Dataset {
  test_cases: TestCase[];
}

export async function listDatasets(): Promise<DatasetWithCount[]> {
  const result = await query<DatasetWithCount>(
    `SELECT
       d.id,
       d.name,
       d.description,
       d.created_at,
       COUNT(tc.id)::int AS case_count
     FROM datasets d
     LEFT JOIN test_cases tc ON tc.dataset_id = d.id
     GROUP BY d.id
     ORDER BY d.created_at DESC`,
  );

  return result.rows;
}

export async function getDatasetById(id: string): Promise<DatasetWithCases | null> {
  const datasetResult = await query<Dataset>(
    `SELECT id, name, description, created_at
     FROM datasets
     WHERE id = $1`,
    [id],
  );

  const dataset = datasetResult.rows[0];
  if (!dataset) {
    return null;
  }

  const casesResult = await query<TestCase>(
    `SELECT id, dataset_id, question, expected_answer, context, created_at
     FROM test_cases
     WHERE dataset_id = $1
     ORDER BY created_at ASC`,
    [id],
  );

  return {
    ...dataset,
    test_cases: casesResult.rows,
  };
}

export async function createDataset(data: CreateDatasetInput): Promise<Dataset> {
  const result = await query<Dataset>(
    `INSERT INTO datasets (name, description)
     VALUES ($1, $2)
     RETURNING id, name, description, created_at`,
    [data.name, data.description],
  );

  const created = result.rows[0];
  if (!created) {
    throw new Error('Failed to create dataset');
  }

  return created;
}

export async function addTestCases(
  datasetId: string,
  cases: readonly CreateTestCaseInput[],
): Promise<TestCase[] | null> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existsResult = await client.query<{ id: string }>(
      'SELECT id FROM datasets WHERE id = $1',
      [datasetId],
    );

    if (existsResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const inserted: TestCase[] = [];

    for (const testCase of cases) {
      const insertResult = await client.query<TestCase>(
        `INSERT INTO test_cases (dataset_id, question, expected_answer, context)
         VALUES ($1, $2, $3, $4)
         RETURNING id, dataset_id, question, expected_answer, context, created_at`,
        [datasetId, testCase.question, testCase.expected_answer, testCase.context ?? null],
      );

      const row = insertResult.rows[0];
      if (row) {
        inserted.push(row);
      }
    }

    await client.query('COMMIT');
    return inserted;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteDataset(id: string): Promise<boolean> {
  const result = await query<{ id: string }>(
    'DELETE FROM datasets WHERE id = $1 RETURNING id',
    [id],
  );

  return (result.rowCount ?? 0) > 0;
}
