import { Loader2, Play, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  createRun,
  type DatasetWithCount,
  type EvalRunDetail,
  type LlmProvider,
} from '../api/client';

interface RunEvalModalProps {
  isOpen: boolean;
  datasets: readonly DatasetWithCount[];
  onClose: () => void;
  onRunCompleted: (run: EvalRunDetail) => void;
}

const DEFAULT_PROMPT =
  'You are a strict, accurate customer support triage agent. Follow the provided Policy / Reference Context verbatim. Never invent phone numbers, warranties, refund exceptions, or unsupported payment methods.';

export function RunEvalModal({
  isOpen,
  datasets,
  onClose,
  onRunCompleted,
}: RunEvalModalProps) {
  const [datasetId, setDatasetId] = useState<string>('');
  const [label, setLabel] = useState<string>('');
  const [provider, setProvider] = useState<LlmProvider>('gemini');
  const [model, setModel] = useState<string>('gemini-3.5-flash-lite');
  const [systemPrompt, setSystemPrompt] = useState<string>(DEFAULT_PROMPT);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && !datasetId && datasets[0]) {
      setDatasetId(datasets[0].id);
    }
  }, [isOpen, datasetId, datasets]);

  if (!isOpen) {
    return null;
  }

  function handleProviderChange(nextProvider: LlmProvider) {
    setProvider(nextProvider);
    setModel(nextProvider === 'gemini' ? 'gemini-3.5-flash-lite' : 'mistral-small-latest');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!datasetId) {
      setError('Please select a dataset.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const completed = await createRun({
        datasetId,
        label: label.trim(),
        provider,
        model: model.trim() || undefined,
        judgeModel: model.trim() || undefined,
        systemPrompt: systemPrompt.trim(),
      });
      setLabel('');
      onRunCompleted(completed);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to execute evaluation run.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="run-eval-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <h2 id="run-eval-modal-title" className="text-base font-semibold text-slate-900">
              Run Live Evaluation
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Executes all test cases in parallel with LLM-as-a-Judge scoring and Redis caching.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1.5 text-xs">
              <span className="font-medium text-slate-700">Benchmark Dataset</span>
              <select
                value={datasetId}
                onChange={(e) => setDatasetId(e.target.value)}
                required
                disabled={submitting}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
              >
                {datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name} ({ds.case_count} cases)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-1.5 text-xs">
              <span className="font-medium text-slate-700">Run Label</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Version C - Concise Policy"
                required
                minLength={2}
                maxLength={100}
                disabled={submitting}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1.5 text-xs">
              <span className="font-medium text-slate-700">LLM Provider</span>
              <select
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as LlmProvider)}
                disabled={submitting}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
              >
                <option value="gemini">Google Gemini (@google/genai)</option>
                <option value="mistral">Mistral AI (@mistralai/mistralai)</option>
              </select>
            </label>

            <label className="flex min-w-0 flex-col gap-1.5 text-xs">
              <span className="font-medium text-slate-700">Model ID</span>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gemini-3.8-flash"
                disabled={submitting}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5 text-xs">
            <span className="font-medium text-slate-700">System Prompt</span>
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={4}
              required
              minLength={5}
              disabled={submitting}
              className="w-full rounded-xl border border-slate-200 bg-[#F4F6F5] p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-[#059669] focus:bg-white sm:text-xs"
            />
          </label>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#EF4444]">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse items-stretch justify-end gap-2 pt-2 sm:flex-row sm:items-center sm:gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-full border border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 sm:py-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#059669] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#047857] disabled:opacity-60 sm:py-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Evaluating Cases…
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Run Evaluation
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
