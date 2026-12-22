import { GitCompare } from 'lucide-react';
import type { EvalRun } from '../api/client';

interface EvaluationsProps {
  runs: readonly EvalRun[];
  onCompareRun: (runId: string) => void;
}

export function Evaluations({ runs, onCompareRun }: EvaluationsProps) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between pb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Evaluation Runs History</h2>
          <p className="text-xs text-slate-500">
            All persisted benchmark runs stored in PostgreSQL with aggregate accuracy, latency, and
            cost metrics.
          </p>
        </div>
        <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#047857]">
          {runs.length} Runs
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-y border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <th className="py-3 pr-4">Label</th>
              <th className="px-3 py-3">Provider / Model</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Accuracy</th>
              <th className="px-3 py-3">Avg Latency</th>
              <th className="px-3 py-3">Total Cost</th>
              <th className="px-3 py-3">Hallucinations</th>
              <th className="py-3 pl-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {runs.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-xs text-slate-400">
                  No evaluation runs yet. Click &ldquo;+ Run Live Eval&rdquo; to launch your first
                  benchmark.
                </td>
              </tr>
            ) : (
              runs.map((run) => (
                <tr key={run.id} className="hover:bg-[#F4F6F5]/60">
                  <td className="py-3.5 pr-4 font-semibold text-slate-900">{run.label}</td>
                  <td className="px-3 py-3.5 font-mono text-[11px] text-slate-600">
                    {run.provider} / {run.model}
                  </td>
                  <td className="px-3 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        run.status === 'completed'
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : run.status === 'failed'
                            ? 'bg-red-50 text-[#EF4444]'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {run.status}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 font-semibold text-slate-800">
                    {run.avg_accuracy !== null ? `${(run.avg_accuracy * 100).toFixed(1)}%` : '—'}
                  </td>
                  <td className="px-3 py-3.5 text-slate-600">
                    {run.avg_latency_ms !== null ? `${Math.round(run.avg_latency_ms)} ms` : '—'}
                  </td>
                  <td className="px-3 py-3.5 font-mono text-slate-700">
                    ${run.total_cost_usd.toFixed(6)}
                  </td>
                  <td className="px-3 py-3.5">
                    <span
                      className={
                        run.hallucination_count > 0
                          ? 'font-semibold text-[#EF4444]'
                          : 'text-[#059669]'
                      }
                    >
                      {run.hallucination_count}
                    </span>
                  </td>
                  <td className="py-3.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => onCompareRun(run.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-semibold text-[#047857] transition hover:bg-[#059669] hover:text-white"
                    >
                      <GitCompare className="h-3 w-3" />
                      Compare
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
