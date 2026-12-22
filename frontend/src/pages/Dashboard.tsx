import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CaseDiffStatus, CompareCaseRow, CompareRunsResponse } from '../api/client';

interface DashboardProps {
  comparison: CompareRunsResponse | null;
  loading: boolean;
  error: string | null;
  onOpenRunModal: () => void;
}

type CaseFilter = 'all' | 'regression' | 'passed' | 'improved';

interface NormalizedMetricDatum {
  metric: string;
  versionA: number;
  versionB: number;
  rawA: string;
  rawB: string;
}

interface CostTrendDatum {
  caseLabel: string;
  costA: number;
  costB: number;
}

function formatPct(value: number | null): string {
  if (value === null) {
    return '0.0%';
  }
  return `${(value * 100).toFixed(1)}%`;
}

function formatUsd(value: number): string {
  return `$${value.toFixed(6)}`;
}

function formatMs(value: number | null): string {
  if (value === null) {
    return '0 ms';
  }
  return `${Math.round(value).toLocaleString()} ms`;
}

function getStatusBadgeMeta(status: CaseDiffStatus): {
  label: string;
  dotClass: string;
  pillClass: string;
} {
  switch (status) {
    case 'passed':
      return {
        label: 'Passed',
        dotClass: 'bg-[#059669]',
        pillClass: 'bg-[#ECFDF5] text-[#047857]',
      };
    case 'improved':
      return {
        label: 'Improved',
        dotClass: 'bg-[#059669]',
        pillClass: 'bg-[#ECFDF5] text-[#047857]',
      };
    case 'regression':
      return {
        label: 'Regression',
        dotClass: 'bg-[#EF4444]',
        pillClass: 'bg-red-50 text-[#EF4444]',
      };
    case 'both_failed':
      return {
        label: 'Failed',
        dotClass: 'bg-[#EF4444]',
        pillClass: 'bg-red-50 text-[#EF4444]',
      };
  }
}

function CaseDiffDetails({
  row,
  labelA,
  labelB,
}: {
  row: CompareCaseRow;
  labelA: string;
  labelB: string;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-3.5 sm:p-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Expected Answer
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-700">{row.expected_answer}</p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-[#059669]/20 bg-[#ECFDF5]/40 p-3">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-[#047857]">
              Version A ({labelA})
            </span>
            <span className="text-[11px] font-medium text-[#047857]">
              Score: {(row.runA.score * 100).toFixed(0)}%
            </span>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-800">
            {row.runA.actual_output || '(No output)'}
          </p>
        </div>

        <div
          className={`min-w-0 rounded-xl border p-3 ${
            row.status === 'regression' || row.runB.hallucinated
              ? 'border-red-200 bg-red-50/40'
              : 'border-slate-200 bg-slate-50/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-800">
              Version B ({labelB})
            </span>
            <span
              className={`text-[11px] font-medium ${
                row.runB.hallucinated ? 'text-[#EF4444]' : 'text-slate-600'
              }`}
            >
              Score: {(row.runB.score * 100).toFixed(0)}%
              {row.runB.hallucinated ? ' · Hallucinated' : ''}
            </span>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-800">
            {row.runB.actual_output || '(No output)'}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-[#F4F6F5] p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          LLM-as-a-Judge Reason (Version B)
        </p>
        <p className="mt-1 break-words text-xs leading-relaxed text-slate-700">
          {row.runB.judge_reason ?? 'No judge reason recorded.'}
        </p>
      </div>
    </div>
  );
}

export function Dashboard({ comparison, loading, error, onOpenRunModal }: DashboardProps) {
  const [filter, setFilter] = useState<CaseFilter>('all');
  const [expandedCaseId, setExpandedCaseId] = useState<string | null>(null);

  const barChartData: NormalizedMetricDatum[] = useMemo(() => {
    if (!comparison) {
      return [];
    }
    const accA = (comparison.runA.avg_accuracy ?? 0) * 100;
    const accB = (comparison.runB.avg_accuracy ?? 0) * 100;
    const latA = comparison.runA.avg_latency_ms ?? 0;
    const latB = comparison.runB.avg_latency_ms ?? 0;
    const costA = comparison.runA.total_cost_usd;
    const costB = comparison.runB.total_cost_usd;

    const maxLat = Math.max(latA, latB, 1);
    const maxCost = Math.max(costA, costB, 0.000001);

    return [
      {
        metric: 'Accuracy',
        versionA: Number(accA.toFixed(1)),
        versionB: Number(accB.toFixed(1)),
        rawA: `${accA.toFixed(1)}%`,
        rawB: `${accB.toFixed(1)}%`,
      },
      {
        metric: 'Latency',
        versionA: Number(((latA / maxLat) * 100).toFixed(1)),
        versionB: Number(((latB / maxLat) * 100).toFixed(1)),
        rawA: formatMs(latA),
        rawB: formatMs(latB),
      },
      {
        metric: 'Cost',
        versionA: Number(((costA / maxCost) * 100).toFixed(1)),
        versionB: Number(((costB / maxCost) * 100).toFixed(1)),
        rawA: formatUsd(costA),
        rawB: formatUsd(costB),
      },
    ];
  }, [comparison]);

  const costTrendData: CostTrendDatum[] = useMemo(() => {
    if (!comparison) {
      return [];
    }
    return comparison.cases.map((item, idx) => ({
      caseLabel: `#${idx + 1}`,
      costA: Number((item.runA.cost_usd * 1000).toFixed(4)),
      costB: Number((item.runB.cost_usd * 1000).toFixed(4)),
    }));
  }, [comparison]);

  const filterCounts = useMemo(() => {
    if (!comparison) {
      return { all: 0, regression: 0, passed: 0, improved: 0 };
    }
    let regression = 0;
    let passed = 0;
    let improved = 0;
    for (const c of comparison.cases) {
      if (c.status === 'regression') regression += 1;
      else if (c.status === 'passed') passed += 1;
      else if (c.status === 'improved') improved += 1;
    }
    return { all: comparison.cases.length, regression, passed, improved };
  }, [comparison]);

  const filteredCases: CompareCaseRow[] = useMemo(() => {
    if (!comparison) {
      return [];
    }
    if (filter === 'all') {
      return comparison.cases;
    }
    return comparison.cases.filter((c) => c.status === filter);
  }, [comparison, filter]);

  if (loading) {
    return (
      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-56 animate-pulse rounded-2xl border border-slate-200/75 bg-white p-5 shadow-sm"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#EF4444]">
          <AlertTriangle className="h-4 w-4" />
          Unable to load comparison
        </div>
        <p className="mt-1.5 text-xs text-slate-600">{error}</p>
      </div>
    );
  }

  if (!comparison) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-5 py-14 text-center shadow-sm sm:px-6 sm:py-16">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900">
          Select two evaluation runs to compare
        </h2>
        <p className="mt-1 max-w-md text-xs text-slate-500">
          Run at least two prompt or model versions against a benchmark dataset to detect accuracy
          regressions, hallucinations, and cost tradeoffs.
        </p>
        <button
          type="button"
          onClick={onOpenRunModal}
          className="mt-5 rounded-full bg-[#059669] px-5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#047857]"
        >
          + Run Live Eval
        </button>
      </div>
    );
  }

  const accDeltaPct = comparison.deltas.accuracyDelta * 100;
  const costDeltaPct = comparison.deltas.costDeltaPct;
  const totalCases = comparison.cases.length;
  const hallB = comparison.runB.hallucination_count;
  const hallA = comparison.runA.hallucination_count;
  const hallRateB = totalCases > 0 ? (hallB / totalCases) * 100 : 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Row: 3 Rounded Cards (1 col mobile, 2 cols tablet with full-width Hero, 3 cols desktop) */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* Card 1: Emerald Hero Card — Accuracy Score */}
        <article className="flex min-w-0 flex-col justify-between rounded-2xl bg-gradient-to-br from-[#059669] to-[#047857] p-5 text-white shadow-sm sm:p-6 md:col-span-2 xl:col-span-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#ECFDF5]/85">Accuracy Score</p>
              <p className="mt-0.5 text-[11px] text-[#ECFDF5]/70">Version A vs. Version B</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
              {costDeltaPct <= 0
                ? `${Math.abs(costDeltaPct).toFixed(1)}% Cost Saved`
                : `+${costDeltaPct.toFixed(1)}% Cost`}
            </span>
          </div>

          <div className="my-4 sm:my-5">
            <div className="flex flex-wrap items-baseline gap-2 sm:gap-2.5">
              <span className="text-2xl font-bold tracking-tight sm:text-3xl">
                {formatPct(comparison.runA.avg_accuracy)}
              </span>
              <span className="text-xs font-medium text-[#ECFDF5]/75 sm:text-sm">vs</span>
              <span className="text-2xl font-bold tracking-tight sm:text-3xl">
                {formatPct(comparison.runB.avg_accuracy)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  accDeltaPct < 0 ? 'bg-[#EF4444] text-white' : 'bg-[#ECFDF5] text-[#047857]'
                }`}
              >
                {accDeltaPct < 0 ? (
                  <TrendingDown className="h-3.5 w-3.5" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5" />
                )}
                {accDeltaPct >= 0 ? '+' : ''}
                {accDeltaPct.toFixed(1)}% pts
              </span>

              <span className="text-xs text-[#ECFDF5]/85">
                {comparison.regressionDetected ? 'Regression flagged' : 'No regressions'}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1 border-t border-white/15 pt-3 text-[11px] text-[#ECFDF5]/85 sm:flex-row sm:items-center sm:justify-between">
            <span className="truncate">A: {comparison.runA.label}</span>
            <span className="truncate sm:text-right">B: {comparison.runB.label}</span>
          </div>
        </article>

        {/* Card 2: Evaluation Metrics Card (Recharts BarChart) */}
        <article className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Evaluation Metrics</h2>
              <p className="text-[11px] text-slate-500">Relative comparison (A vs. B)</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                Ver A
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#A7F3D0]" />
                Ver B
              </span>
            </div>
          </div>

          <div className="mt-3 h-40 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barChartData}
                barGap={6}
                margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="#F1F5F9" />
                <XAxis
                  dataKey="metric"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <YAxis
                  domain={[0, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: '#94A3B8' }}
                />
                <Tooltip
                  cursor={{ fill: '#F4F6F5' }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) {
                      return null;
                    }
                    const datum = payload[0]?.payload as NormalizedMetricDatum | undefined;
                    if (!datum) {
                      return null;
                    }
                    return (
                      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                        <p className="font-semibold text-slate-900">{label}</p>
                        <p className="mt-1 text-[#047857]">Version A: {datum.rawA}</p>
                        <p className="text-slate-600">Version B: {datum.rawB}</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="versionA" fill="#059669" radius={[8, 8, 8, 8]} barSize={20} />
                <Bar dataKey="versionB" fill="#A7F3D0" radius={[8, 8, 8, 8]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-[11px]">
            <div className="min-w-0">
              <p className="text-slate-400">Avg Latency</p>
              <p className="truncate font-semibold text-slate-800">
                {Math.round(comparison.runA.avg_latency_ms ?? 0)} /{' '}
                {Math.round(comparison.runB.avg_latency_ms ?? 0)}ms
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-slate-400">Accuracy</p>
              <p className="truncate font-semibold text-slate-800">
                {formatPct(comparison.runA.avg_accuracy)} /{' '}
                {formatPct(comparison.runB.avg_accuracy)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-slate-400">Delta Lat.</p>
              <p className="truncate font-semibold text-slate-800">
                {comparison.deltas.latencyDeltaMs >= 0 ? '+' : ''}
                {comparison.deltas.latencyDeltaMs}ms
              </p>
            </div>
          </div>
        </article>

        {/* Card 3: Token & Cost Trend Card (Recharts AreaChart) */}
        <article className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Token &amp; Cost Trend</h2>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {formatUsd(comparison.runB.total_cost_usd)}
                </span>
                <span className="text-[11px] text-slate-400">Ver B total</span>
              </div>
            </div>

            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                costDeltaPct <= 0 ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-red-50 text-[#EF4444]'
              }`}
            >
              {costDeltaPct <= 0
                ? `${Math.abs(costDeltaPct).toFixed(1)}% cheaper`
                : `+${costDeltaPct.toFixed(1)}% pricier`}
            </span>
          </div>

          <div className="mt-3 h-36 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={costTrendData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="emeraldSpark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#ECFDF5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#F1F5F9" />
                <XAxis
                  dataKey="caseLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: '#94A3B8' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: '#94A3B8' }}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) {
                      return null;
                    }
                    const d = payload[0]?.payload as CostTrendDatum | undefined;
                    if (!d) {
                      return null;
                    }
                    return (
                      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                        <p className="font-semibold text-slate-900">Case {label}</p>
                        <p className="mt-1 text-[#047857]">Ver A: ${(d.costA / 1000).toFixed(6)}</p>
                        <p className="text-slate-600">Ver B: ${(d.costB / 1000).toFixed(6)}</p>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="costA"
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="costB"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#emeraldSpark)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            <span>Baseline (Ver A): {formatUsd(comparison.runA.total_cost_usd)}</span>
            <span className="font-medium text-slate-700">
              Delta: {comparison.deltas.costDeltaUsd >= 0 ? '+' : ''}
              {formatUsd(comparison.deltas.costDeltaUsd)}
            </span>
          </div>
        </article>
      </div>

      {/* Bottom Row: Wide Breakdown Table (8 cols) + Hallucination Rate Card (4 cols) */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12">
        {/* Test Cases Breakdown */}
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6 lg:col-span-8">
          <div className="flex flex-col justify-between gap-3 pb-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Test Cases Breakdown</h2>
              <p className="text-xs text-slate-500">
                Tap any test case to inspect Expected Answer, Version A vs. B outputs, and Judge
                reasoning.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: `All (${filterCounts.all})` },
                  { key: 'regression', label: `Regression (${filterCounts.regression})` },
                  { key: 'passed', label: `Passed (${filterCounts.passed})` },
                  { key: 'improved', label: `Improved (${filterCounts.improved})` },
                ] as const
              ).map(({ key, label }) => {
                const active = filter === key;
                const isRegFilter = key === 'regression';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? isRegFilter
                          ? 'bg-[#EF4444] text-white'
                          : 'bg-[#059669] text-white'
                        : 'bg-[#F4F6F5] text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Stacked Card List (<md) — zero horizontal scrolling */}
          <div className="space-y-3 md:hidden">
            {filteredCases.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No test cases match the selected filter.
              </div>
            ) : (
              filteredCases.map((row) => {
                const isExpanded = expandedCaseId === row.test_case_id;
                const badge = getStatusBadgeMeta(row.status);
                return (
                  <div
                    key={row.test_case_id}
                    className="overflow-hidden rounded-xl border border-slate-200/80 bg-[#F4F6F5]/40"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedCaseId(isExpanded ? null : row.test_case_id)}
                      className="flex w-full flex-col gap-2.5 p-3.5 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold leading-snug text-slate-800">
                          {row.question}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${badge.pillClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                          {badge.label}
                        </span>

                        <span className="font-semibold text-slate-800">
                          {(row.runA.score * 100).toFixed(0)}% →{' '}
                          <span
                            className={
                              row.runB.score < row.runA.score
                                ? 'text-[#EF4444]'
                                : 'text-[#059669]'
                            }
                          >
                            {(row.runB.score * 100).toFixed(0)}%
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate font-mono">{comparison.runB.model}</span>
                        <span className="shrink-0">{row.runB.latency_ms} ms</span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-slate-200/70 p-3">
                        <CaseDiffDetails
                          row={row}
                          labelA={comparison.runA.label}
                          labelB={comparison.runB.label}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Tablet & Desktop Table (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-4">Test Case / Question</th>
                  <th className="px-3 py-3">Model</th>
                  <th className="px-3 py-3">Latency</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="py-3 pl-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCases.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-400">
                      No test cases match the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredCases.map((row) => {
                    const isExpanded = expandedCaseId === row.test_case_id;
                    const badge = getStatusBadgeMeta(row.status);
                    return (
                      <Fragment key={row.test_case_id}>
                        <tr
                          onClick={() =>
                            setExpandedCaseId(isExpanded ? null : row.test_case_id)
                          }
                          className={`cursor-pointer transition-colors hover:bg-[#F4F6F5]/70 ${
                            isExpanded ? 'bg-[#F4F6F5]/60' : ''
                          }`}
                        >
                          <td className="max-w-xs py-3.5 pr-4 font-medium text-slate-800">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              )}
                              <span className="line-clamp-2">{row.question}</span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5 font-mono text-[11px] text-slate-500">
                            {comparison.runB.model}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5 text-slate-600">
                            {row.runB.latency_ms} ms
                          </td>
                          <td className="whitespace-nowrap px-3 py-3.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${badge.pillClass}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                              {badge.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap py-3.5 pl-3 text-right font-semibold text-slate-800">
                            {(row.runA.score * 100).toFixed(0)}% →{' '}
                            <span
                              className={
                                row.runB.score < row.runA.score
                                  ? 'text-[#EF4444]'
                                  : 'text-[#059669]'
                              }
                            >
                              {(row.runB.score * 100).toFixed(0)}%
                            </span>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-[#F4F6F5]/50">
                            <td colSpan={5} className="p-4">
                              <CaseDiffDetails
                                row={row}
                                labelA={comparison.runA.label}
                                labelB={comparison.runB.label}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right Side Card: Hallucination Rate & Regression Verdict */}
        <aside className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Hallucination Rate</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  hallB > 0 ? 'bg-red-50 text-[#EF4444]' : 'bg-[#ECFDF5] text-[#047857]'
                }`}
              >
                {hallB > 0 ? 'Elevated' : 'Clean'}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-2.5 sm:mt-5">
              <span
                className={`text-3xl font-bold tracking-tight sm:text-4xl ${
                  hallB > 0 ? 'text-[#EF4444]' : 'text-[#059669]'
                }`}
              >
                {hallRateB.toFixed(0)}%
              </span>
              <span className="text-xs font-medium text-slate-500">
                {hallB} / {totalCases} Cases
              </span>
            </div>

            {/* Visual progress bar */}
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#F4F6F5]">
              <div
                className={`h-full rounded-full transition-all ${
                  hallB > 0 ? 'bg-[#EF4444]' : 'bg-[#059669]'
                }`}
                style={{ width: `${Math.min(100, Math.max(hallRateB, hallB > 0 ? 6 : 0))}%` }}
              />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[#F4F6F5] px-3.5 py-2.5 text-xs">
              <span className="text-slate-500">Version A Baseline</span>
              <span className="font-semibold text-slate-800">
                {hallA} / {totalCases} Hallucinations
              </span>
            </div>
          </div>

          {/* Regression Verdict Banner */}
          <div
            className={`mt-5 rounded-2xl border p-4 sm:mt-6 ${
              comparison.regressionDetected
                ? 'border-red-200 bg-red-50/70'
                : 'border-[#059669]/20 bg-[#ECFDF5]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {comparison.regressionDetected ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
              )}
              <div className="min-w-0">
                <p
                  className={`text-xs font-semibold ${
                    comparison.regressionDetected ? 'text-[#EF4444]' : 'text-[#047857]'
                  }`}
                >
                  {comparison.regressionDetected
                    ? 'Regression Detected — Do Not Ship'
                    : 'Safe to Ship — Passed Guardrails'}
                </p>
                <p className="mt-1 break-words text-xs leading-relaxed text-slate-700">
                  {comparison.summary}
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
