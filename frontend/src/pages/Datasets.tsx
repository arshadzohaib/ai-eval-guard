import { Database, Loader2, Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  addTestCases,
  ApiError,
  createDataset,
  getDatasetById,
  type DatasetWithCases,
  type DatasetWithCount,
} from '../api/client';

interface DatasetsProps {
  datasets: readonly DatasetWithCount[];
  onDatasetsChanged: () => Promise<void>;
}

export function Datasets({ datasets, onDatasetsChanged }: DatasetsProps) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [selectedDetail, setSelectedDetail] = useState<DatasetWithCases | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);

  // Create dataset form
  const [dsName, setDsName] = useState<string>('');
  const [dsDescription, setDsDescription] = useState<string>('');
  const [creatingDs, setCreatingDs] = useState<boolean>(false);

  // Add test case form
  const [question, setQuestion] = useState<string>('');
  const [expectedAnswer, setExpectedAnswer] = useState<string>('');
  const [context, setContext] = useState<string>('');
  const [addingCase, setAddingCase] = useState<boolean>(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!selectedId && datasets[0]) {
      setSelectedId(datasets[0].id);
    }
  }, [datasets, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedDetail(null);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    getDatasetById(selectedId)
      .then((detail) => {
        if (!cancelled) {
          setSelectedDetail(detail);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDetail(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  async function handleCreateDataset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingDs(true);
    setFeedback(null);

    try {
      const created = await createDataset({
        name: dsName.trim(),
        description: dsDescription.trim() || undefined,
      });
      setDsName('');
      setDsDescription('');
      await onDatasetsChanged();
      setSelectedId(created.id);
      setFeedback({ type: 'ok', text: `Created dataset "${created.name}".` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to create dataset.',
      });
    } finally {
      setCreatingDs(false);
    }
  }

  async function handleAddTestCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId) {
      return;
    }

    setAddingCase(true);
    setFeedback(null);

    try {
      await addTestCases(selectedId, {
        question: question.trim(),
        expected_answer: expectedAnswer.trim(),
        context: context.trim() || undefined,
      });
      setQuestion('');
      setExpectedAnswer('');
      setContext('');
      await onDatasetsChanged();
      const updated = await getDatasetById(selectedId);
      setSelectedDetail(updated);
      setFeedback({ type: 'ok', text: 'Test case added to dataset.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to add test case.',
      });
    } finally {
      setAddingCase(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#059669]/20 bg-[#ECFDF5] text-[#047857]'
              : 'border-red-200 bg-red-50 text-[#EF4444]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
        {/* Left: Dataset List + New Dataset Form */}
        <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <h2 className="text-sm font-semibold text-slate-900">Benchmark Datasets</h2>
              <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                {datasets.length} Total
              </span>
            </div>

            <div className="space-y-2.5">
              {datasets.map((ds) => {
                const isSelected = ds.id === selectedId;
                return (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => setSelectedId(ds.id)}
                    className={`flex w-full items-start justify-between gap-2 rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-[#059669] bg-[#ECFDF5]/60'
                        : 'border-slate-200/70 bg-[#F4F6F5]/50 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">{ds.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                        {ds.description || 'No description provided'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#047857] shadow-sm">
                      {ds.case_count} cases
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="text-sm font-semibold text-slate-900">Create New Dataset</h3>
            <form onSubmit={(e) => void handleCreateDataset(e)} className="mt-4 space-y-3">
              <input
                type="text"
                value={dsName}
                onChange={(e) => setDsName(e.target.value)}
                placeholder="Dataset name (e.g. RAG Policy QA)"
                required
                minLength={2}
                maxLength={120}
                className="w-full rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
              />
              <textarea
                value={dsDescription}
                onChange={(e) => setDsDescription(e.target.value)}
                placeholder="Optional description"
                rows={2}
                className="w-full rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
              />
              <button
                type="submit"
                disabled={creatingDs}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#059669] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#047857] disabled:opacity-60 sm:w-auto sm:py-2"
              >
                {creatingDs ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Create Dataset
              </button>
            </form>
          </section>
        </div>

        {/* Right: Selected Dataset Cases + Add Case Form */}
        <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-7">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                  <Database className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-slate-900">
                    {selectedDetail?.name ?? 'Select a dataset'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedDetail
                      ? `${selectedDetail.test_cases.length} benchmark test cases`
                      : 'Choose a dataset on the left to inspect or add cases'}
                  </p>
                </div>
              </div>
            </div>

            {loadingDetail ? (
              <div className="py-10 text-center text-xs text-slate-400">Loading test cases…</div>
            ) : selectedDetail ? (
              <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
                {selectedDetail.test_cases.map((tc, idx) => (
                  <div
                    key={tc.id}
                    className="rounded-xl border border-slate-200/70 bg-[#F4F6F5]/60 p-3.5"
                  >
                    <p className="break-words text-xs font-semibold text-slate-900">
                      #{idx + 1} · {tc.question}
                    </p>
                    <p className="mt-1 break-words text-[11px] leading-relaxed text-slate-600">
                      <span className="font-medium text-[#047857]">Expected:</span>{' '}
                      {tc.expected_answer}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}

            {selectedId && (
              <form
                onSubmit={(e) => void handleAddTestCase(e)}
                className="mt-5 space-y-3 border-t border-slate-100 pt-5"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Add Test Case
                </h3>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Customer question / prompt input"
                  required
                  minLength={3}
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
                />
                <textarea
                  value={expectedAnswer}
                  onChange={(e) => setExpectedAnswer(e.target.value)}
                  placeholder="Expected policy-accurate answer"
                  required
                  rows={2}
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
                />
                <textarea
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  placeholder="Optional reference policy context"
                  rows={2}
                  className="w-full rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
                />
                <button
                  type="submit"
                  disabled={addingCase}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#047857] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#059669] disabled:opacity-60 sm:w-auto sm:py-2"
                >
                  {addingCase ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Add Test Case
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
