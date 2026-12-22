import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ApiError,
  compareRuns,
  getDatasets,
  getRuns,
  type CompareRunsResponse,
  type DatasetWithCount,
  type EvalRun,
  type EvalRunDetail,
} from './api/client';
import { Layout, type ActiveTab } from './components/Layout';
import { RunEvalModal } from './components/RunEvalModal';
import { Dashboard } from './pages/Dashboard';
import { Datasets } from './pages/Datasets';
import { Evaluations } from './pages/Evaluations';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [datasets, setDatasets] = useState<DatasetWithCount[]>([]);
  const [runs, setRuns] = useState<EvalRun[]>([]);
  const [runAId, setRunAId] = useState<string>('');
  const [runBId, setRunBId] = useState<string>('');
  const [comparison, setComparison] = useState<CompareRunsResponse | null>(null);
  const [loadingComparison, setLoadingComparison] = useState<boolean>(true);
  const [comparisonError, setComparisonError] = useState<string | null>(null);
  const [isRunModalOpen, setIsRunModalOpen] = useState<boolean>(false);

  const loadBootstrapData = useCallback(async () => {
    try {
      const [fetchedDatasets, fetchedRuns] = await Promise.all([getDatasets(), getRuns()]);
      setDatasets(fetchedDatasets);
      setRuns(fetchedRuns);

      const completed = fetchedRuns.filter((r) => r.status === 'completed');
      const pool = completed.length >= 2 ? completed : fetchedRuns;

      // Runs are ordered newest-first; set older baseline as Version A and newest candidate as Version B
      if (pool.length >= 2 && pool[1] && pool[0]) {
        setRunAId((prev) => prev || pool[1]!.id);
        setRunBId((prev) => prev || pool[0]!.id);
      } else if (pool.length === 1 && pool[0]) {
        setRunAId((prev) => prev || pool[0]!.id);
        setRunBId((prev) => prev || pool[0]!.id);
      } else {
        setLoadingComparison(false);
      }
    } catch (err) {
      setComparisonError(
        err instanceof ApiError ? err.message : 'Failed to load datasets and evaluation runs.',
      );
      setLoadingComparison(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrapData();
  }, [loadBootstrapData]);

  useEffect(() => {
    if (!runAId || !runBId) {
      return;
    }

    let cancelled = false;
    setLoadingComparison(true);
    setComparisonError(null);

    compareRuns(runAId, runBId)
      .then((result) => {
        if (!cancelled) {
          setComparison(result);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setComparison(null);
          setComparisonError(
            err instanceof ApiError ? err.message : 'Failed to compare selected runs.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingComparison(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [runAId, runBId]);

  const activeBenchmarkTitle = useMemo(() => {
    const activeDatasetId = comparison?.runA.dataset_id ?? runs[0]?.dataset_id;
    const match = datasets.find((d) => d.id === activeDatasetId);
    return match?.name ?? datasets[0]?.name ?? 'AI Eval Guard Benchmark';
  }, [comparison, runs, datasets]);

  async function handleRunCompleted(newRun: EvalRunDetail) {
    const updatedRuns = await getRuns();
    setRuns(updatedRuns);
    const baseline =
      updatedRuns.find((r) => r.id !== newRun.id && r.dataset_id === newRun.dataset_id) ??
      updatedRuns.find((r) => r.id !== newRun.id);

    if (baseline) {
      setRunAId(baseline.id);
    }
    setRunBId(newRun.id);
    setActiveTab('dashboard');
  }

  function handleCompareFromHistory(selectedRunId: string) {
    setRunBId(selectedRunId);
    if (!runAId || runAId === selectedRunId) {
      const other = runs.find((r) => r.id !== selectedRunId);
      if (other) {
        setRunAId(other.id);
      }
    }
    setActiveTab('dashboard');
  }

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onOpenRunModal={() => setIsRunModalOpen(true)}
      benchmarkTitle={activeBenchmarkTitle}
      runs={runs}
      runAId={runAId}
      runBId={runBId}
      onChangeRunA={setRunAId}
      onChangeRunB={setRunBId}
    >
      {activeTab === 'dashboard' && (
        <Dashboard
          comparison={comparison}
          loading={loadingComparison}
          error={comparisonError}
          onOpenRunModal={() => setIsRunModalOpen(true)}
        />
      )}

      {activeTab === 'datasets' && (
        <Datasets datasets={datasets} onDatasetsChanged={loadBootstrapData} />
      )}

      {activeTab === 'evaluations' && (
        <Evaluations runs={runs} onCompareRun={handleCompareFromHistory} />
      )}

      <RunEvalModal
        isOpen={isRunModalOpen}
        datasets={datasets}
        onClose={() => setIsRunModalOpen(false)}
        onRunCompleted={(run) => void handleRunCompleted(run)}
      />
    </Layout>
  );
}
