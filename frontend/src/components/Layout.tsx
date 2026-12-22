import {
  Database,
  GitCompare,
  History,
  LayoutDashboard,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { EvalRun } from '../api/client';

export type ActiveTab = 'dashboard' | 'datasets' | 'evaluations';

interface LayoutProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenRunModal: () => void;
  benchmarkTitle: string;
  runs: readonly EvalRun[];
  runAId: string;
  runBId: string;
  onChangeRunA: (id: string) => void;
  onChangeRunB: (id: string) => void;
  children: ReactNode;
}

const SIDEBAR_ITEMS: ReadonlyArray<{
  id: string;
  label: string;
  tab: ActiveTab;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', tab: 'dashboard', icon: LayoutDashboard },
  { id: 'datasets', label: 'Datasets', tab: 'datasets', icon: Database },
  { id: 'runs', label: 'Runs History', tab: 'evaluations', icon: History },
  { id: 'compare', label: 'Compare', tab: 'dashboard', icon: GitCompare },
];

const TOP_TABS: ReadonlyArray<{ key: ActiveTab; label: string }> = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'datasets', label: 'Datasets' },
  { key: 'evaluations', label: 'Evaluations' },
];

function formatRunOption(run: EvalRun): string {
  const acc = run.avg_accuracy !== null ? `${(run.avg_accuracy * 100).toFixed(1)}%` : 'N/A';
  return `${run.label} (${run.model} · ${acc})`;
}

export function Layout({
  activeTab,
  onSelectTab,
  onOpenRunModal,
  benchmarkTitle,
  runs,
  runAId,
  runBId,
  onChangeRunA,
  onChangeRunB,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F4F6F5] text-slate-900">
      <div className="mx-auto flex max-w-[1440px] gap-4 px-3 py-3 sm:gap-5 sm:px-5 sm:py-5 lg:px-6">
        {/* Narrow Left Icon Sidebar (tablet/desktop) */}
        <aside className="sticky top-5 hidden h-[calc(100vh-2.5rem)] w-16 shrink-0 flex-col items-center justify-between rounded-2xl border border-slate-200/80 bg-white py-5 shadow-sm md:flex">
          <div className="flex flex-col items-center gap-6">
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              title="AI Eval Guard"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#059669] text-white shadow-sm transition hover:bg-[#047857]"
            >
              <ShieldCheck className="h-5 w-5" />
            </button>

            <nav className="flex flex-col items-center gap-2.5" aria-label="Sidebar">
              {SIDEBAR_ITEMS.map(({ id, label, tab, icon: Icon }) => {
                const isActive =
                  (id === 'dashboard' && activeTab === 'dashboard') ||
                  (id === 'datasets' && activeTab === 'datasets') ||
                  (id === 'runs' && activeTab === 'evaluations');

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(tab)}
                    title={label}
                    aria-label={label}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                      isActive
                        ? 'bg-[#ECFDF5] text-[#059669] ring-1 ring-[#059669]/20'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </button>
                );
              })}
            </nav>
          </div>

          <div
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ECFDF5] text-[11px] font-semibold text-[#047857]"
            title="AI Eval Guard"
          >
            EG
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
          {/* Responsive Pill-Shaped Top Navigation Bar */}
          <header className="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:px-4 sm:py-2.5 lg:flex-row lg:items-center lg:justify-between lg:rounded-full lg:px-5 lg:py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#059669] text-white md:hidden">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="truncate text-sm font-semibold tracking-tight text-slate-900">
                  AI Eval Guard
                </span>
                <span className="hidden rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-medium text-[#047857] sm:inline-flex">
                  LLM Regression Guard
                </span>
              </div>

              {/* Mobile / Tablet CTA */}
              <button
                type="button"
                onClick={onOpenRunModal}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#047857] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#059669] lg:hidden"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="sm:hidden">Run Eval</span>
                <span className="hidden sm:inline">Run Live Eval</span>
              </button>
            </div>

            <nav
              className="grid w-full grid-cols-3 items-center gap-1 rounded-full bg-[#F4F6F5] p-1 lg:flex lg:w-auto"
              aria-label="Primary navigation"
            >
              {TOP_TABS.map(({ key, label }) => {
                const selected = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectTab(key)}
                    className={`rounded-full px-3 py-1.5 text-center text-xs font-medium transition-all sm:px-4 ${
                      selected
                        ? 'bg-[#059669] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </nav>

            {/* Desktop CTA */}
            <button
              type="button"
              onClick={onOpenRunModal}
              className="hidden shrink-0 items-center gap-1.5 rounded-full bg-[#047857] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#059669] lg:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Run Live Eval
            </button>
          </header>

          {/* Sub-Header (Benchmark Title + Version A / Version B Selectors on Dashboard) */}
          {activeTab === 'dashboard' && (
            <section className="flex flex-col justify-between gap-3.5 rounded-2xl border border-slate-200/75 bg-white p-4 shadow-sm sm:px-5 sm:py-4 xl:flex-row xl:items-center">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#059669]">
                  Active Benchmark
                </p>
                <h1 className="mt-0.5 truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                  {benchmarkTitle}
                </h1>
              </div>

              <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:w-auto xl:min-w-[500px]">
                <label className="flex min-w-0 flex-col gap-1 text-xs">
                  <span className="font-medium text-slate-500">Version A (Baseline)</span>
                  <select
                    value={runAId}
                    onChange={(e) => onChangeRunA(e.target.value)}
                    disabled={runs.length === 0}
                    className="w-full min-w-0 truncate rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-xs font-medium text-slate-800 outline-none transition focus:border-[#059669] focus:bg-white"
                  >
                    {runs.length === 0 ? (
                      <option value="">No runs yet</option>
                    ) : (
                      runs.map((run) => (
                        <option key={run.id} value={run.id}>
                          {formatRunOption(run)}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="flex min-w-0 flex-col gap-1 text-xs">
                  <span className="font-medium text-slate-500">Version B (Candidate)</span>
                  <select
                    value={runBId}
                    onChange={(e) => onChangeRunB(e.target.value)}
                    disabled={runs.length === 0}
                    className="w-full min-w-0 truncate rounded-xl border border-slate-200 bg-[#F4F6F5] px-3 py-2 text-xs font-medium text-slate-800 outline-none transition focus:border-[#059669] focus:bg-white"
                  >
                    {runs.length === 0 ? (
                      <option value="">No runs yet</option>
                    ) : (
                      runs.map((run) => (
                        <option key={run.id} value={run.id}>
                          {formatRunOption(run)}
                        </option>
                      ))
                    )}
                  </select>
                </label>
              </div>
            </section>
          )}

          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </div>
  );
}
