import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  LineChart, Line, ReferenceLine, Legend,
} from 'recharts';
import {
  TrendingUp, TrendingDown, Minus, BarChart2, Activity,
  Loader2, RefreshCw, ChevronUp, ChevronDown, Zap, Clock,
  Shield, Target, AlertTriangle,
} from 'lucide-react';
import { Employee } from '../types';
import { api } from '../api';
import { cn } from '../utils';
import { subMonths, format, parseISO } from 'date-fns';

interface ScoreEntry {
  employeeId: string;
  scores: { effectiveness: number; speed: number; quality: number; commitment: number; achievement: number };
  total: number;
  rank: number;
  sessionCount: number;
}

interface MonthData {
  month: string;
  label: string;
  labelShort: string;
  effectiveness: number;
  speed: number;
  quality: number;
  commitment: number;
  achievement: number;
  total: number;
  rank: number;
  sessionCount: number;
  hasData: boolean;
}

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
  '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
  '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
};
const ARABIC_MONTHS_SHORT: Record<string, string> = {
  '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
  '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
  '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
};

function formatMonthAr(m: string) {
  const [yr, mo] = m.split('-');
  return `${ARABIC_MONTHS[mo] || mo} ${yr}`;
}
function formatMonthShort(m: string) {
  const [yr, mo] = m.split('-');
  return `${ARABIC_MONTHS_SHORT[mo] || mo}\n${yr}`;
}

const CRITERIA = [
  { key: 'effectiveness', label: 'الفاعلية',  max: 40, icon: Zap,      color: '#facc15', fill: '#facc1520' },
  { key: 'speed',         label: 'السرعة',    max: 20, icon: Clock,     color: '#60a5fa', fill: '#60a5fa20' },
  { key: 'quality',       label: 'الجودة',    max: 20, icon: Shield,    color: '#34d399', fill: '#34d39920' },
  { key: 'commitment',    label: 'الالتزام',  max: 10, icon: Target,    color: '#c084fc', fill: '#c084fc20' },
  { key: 'achievement',   label: 'الإنجاز',   max: 10, icon: AlertTriangle, color: '#fb923c', fill: '#fb923c20' },
] as const;

type ChartType = 'bar' | 'radar' | 'line';

function getTrendIcon(current: number, previous: number | undefined) {
  if (previous === undefined) return null;
  const diff = current - previous;
  if (diff > 2) return <TrendingUp size={12} className="text-emerald-400" />;
  if (diff < -2) return <TrendingDown size={12} className="text-red-400" />;
  return <Minus size={12} className="text-zinc-500" />;
}
function getTrendColor(current: number, previous: number | undefined) {
  if (previous === undefined) return '#71717a';
  const diff = current - previous;
  if (diff > 2) return '#34d399';
  if (diff < -2) return '#f87171';
  return '#71717a';
}

function ScoreBadge({ score }: { score: number }) {
  const color = score >= 85 ? '#10b981' : score >= 70 ? '#60a5fa' : score >= 50 ? '#facc15' : '#f87171';
  const label = score >= 85 ? 'ممتاز' : score >= 70 ? 'جيد جداً' : score >= 50 ? 'جيد' : 'ضعيف';
  return (
    <span
      className="text-[9px] font-black px-1.5 py-0.5 rounded-full"
      style={{ color, backgroundColor: `${color}20` }}
    >
      {label}
    </span>
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string; dataKey: string }>;
  label?: string;
}

function CustomBarTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  const total = payload.find(p => p.dataKey === 'total');
  const criteria = payload.filter(p => p.dataKey !== 'total');
  return (
    <div
      className="rounded-2xl border p-4 text-right shadow-2xl"
      style={{ background: '#18181b', borderColor: '#3f3f46', minWidth: 200, direction: 'rtl' }}
    >
      <p className="text-xs font-black text-white mb-3 border-b border-zinc-800 pb-2">{label}</p>
      {criteria.map(p => {
        const c = CRITERIA.find(cr => cr.key === p.dataKey);
        return (
          <div key={p.dataKey} className="flex items-center justify-between gap-4 mb-1.5">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
              <span className="text-[11px] text-zinc-400">{c?.label}</span>
            </div>
            <span className="text-[11px] font-black" style={{ color: p.color }}>
              {p.value}<span className="text-zinc-600 font-normal">/{c?.max}</span>
            </span>
          </div>
        );
      })}
      {total && (
        <div className="flex items-center justify-between gap-4 mt-2 pt-2 border-t border-zinc-800">
          <span className="text-[11px] font-black text-white">الإجمالي</span>
          <span className="text-sm font-black text-white">{total.value}<span className="text-zinc-500 font-normal text-[10px]">/100</span></span>
        </div>
      )}
    </div>
  );
}

function CustomRadarTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border p-3 shadow-2xl" style={{ background: '#18181b', borderColor: '#3f3f46', direction: 'rtl' }}>
      <p className="text-xs font-black text-white mb-2">{label}</p>
      {payload.map(p => (
        <div key={p.dataKey} className="flex items-center justify-between gap-3 mb-1">
          <span className="text-[11px] text-zinc-400">{p.name}</span>
          <span className="text-[11px] font-black" style={{ color: p.color }}>{p.value}%</span>
        </div>
      ))}
    </div>
  );
}

interface PerformanceHistoryProps {
  employee: Employee;
  selectedMonth: string;
}

export default function PerformanceHistory({ employee, selectedMonth }: PerformanceHistoryProps) {
  const [data, setData] = useState<MonthData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [monthsCount, setMonthsCount] = useState(6);
  const [expanded, setExpanded] = useState(true);
  const [fetched, setFetched] = useState(false);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const months: string[] = [];
      const base = parseISO(`${selectedMonth}-01`);
      for (let i = monthsCount - 1; i >= 0; i--) {
        months.push(format(subMonths(base, i), 'yyyy-MM'));
      }

      const results = await Promise.allSettled(
        months.map(m => api.getLeaderboard(m) as Promise<{ leaderboard: ScoreEntry[]; month: string }>)
      );

      const chartData: MonthData[] = months.map((m, i) => {
        const res = results[i];
        const [, mo] = m.split('-');
        const label = formatMonthAr(m);
        const labelShort = `${ARABIC_MONTHS_SHORT[mo]}\n${m.split('-')[0]}`;

        if (res.status === 'fulfilled') {
          const entry = res.value.leaderboard.find(e => e.employeeId === employee.id);
          if (entry) {
            return {
              month: m, label, labelShort,
              effectiveness: entry.scores.effectiveness,
              speed: entry.scores.speed,
              quality: entry.scores.quality,
              commitment: entry.scores.commitment,
              achievement: entry.scores.achievement,
              total: entry.total,
              rank: entry.rank,
              sessionCount: entry.sessionCount,
              hasData: entry.sessionCount > 0,
            };
          }
        }
        return { month: m, label, labelShort, effectiveness: 0, speed: 0, quality: 0, commitment: 0, achievement: 0, total: 0, rank: 0, sessionCount: 0, hasData: false };
      });

      setData(chartData);
      setFetched(true);
    } catch {
      setError('فشل في جلب البيانات');
    } finally {
      setLoading(false);
    }
  }, [employee.id, selectedMonth, monthsCount]);

  useEffect(() => {
    setFetched(false);
    setData([]);
    fetchHistory();
  }, [employee.id, selectedMonth, monthsCount]);

  const activeMonths = data.filter(d => d.hasData);
  const latestActive = activeMonths[activeMonths.length - 1];
  const prevActive = activeMonths[activeMonths.length - 2];

  const radarData = CRITERIA.map(c => {
    const row: Record<string, number | string> = { criterion: c.label };
    data.forEach(d => {
      if (d.hasData) {
        row[d.label] = Math.round((d[c.key as keyof MonthData] as number / c.max) * 100);
      }
    });
    return row;
  });

  const radarColors = ['#60a5fa', '#34d399', '#facc15', '#c084fc', '#fb923c', '#f87171'];

  const avgTotal = activeMonths.length > 0
    ? Math.round(activeMonths.reduce((s, d) => s + d.total, 0) / activeMonths.length)
    : 0;
  const maxTotal = activeMonths.length > 0 ? Math.max(...activeMonths.map(d => d.total)) : 0;
  const minTotal = activeMonths.length > 0 ? Math.min(...activeMonths.map(d => d.total)) : 0;

  return (
    <div
      className="rounded-2xl border border-zinc-800 overflow-hidden"
      style={{ background: 'linear-gradient(145deg, #18181b 0%, #09090b 100%)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/60">
        <div className="flex items-center gap-4">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #60a5fa20, #3b82f610)', border: '1px solid #60a5fa30' }}
          >
            <TrendingUp size={20} className="text-blue-400" />
          </div>
          <div>
            <h4 className="font-black text-white text-base flex items-center gap-2">
              سجل الأداء التاريخي
              {latestActive && prevActive && (
                <span className="flex items-center gap-1">
                  {getTrendIcon(latestActive.total, prevActive.total)}
                </span>
              )}
            </h4>
            <p className="text-xs text-zinc-500">
              مقارنة {monthsCount} أشهر · {activeMonths.length} شهر بيانات
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Months selector */}
          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1">
            {[3, 6, 12].map(n => (
              <button
                key={n}
                onClick={() => setMonthsCount(n)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-black transition-all',
                  monthsCount === n
                    ? 'bg-blue-500 text-black'
                    : 'text-zinc-500 hover:text-white'
                )}
              >
                {n}ش
              </button>
            ))}
          </div>

          {/* Chart type toggle */}
          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1">
            {([
              { type: 'bar' as ChartType, icon: BarChart2, label: 'أعمدة' },
              { type: 'line' as ChartType, icon: Activity, label: 'خطوط' },
              { type: 'radar' as ChartType, icon: TrendingUp, label: 'رادار' },
            ] as const).map(({ type, icon: Icon, label }) => (
              <button
                key={type}
                onClick={() => setChartType(type)}
                title={label}
                className={cn(
                  'w-8 h-8 rounded-lg flex items-center justify-center transition-all',
                  chartType === type
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-600 hover:text-zinc-300'
                )}
              >
                <Icon size={14} />
              </button>
            ))}
          </div>

          {/* Fetch / refresh */}
          <button
            onClick={fetchHistory}
            disabled={loading}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl font-black text-xs transition-all hover:shadow-lg disabled:opacity-50',
              fetched
                ? 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                : 'text-black'
            )}
            style={!fetched ? { background: 'linear-gradient(135deg, #3b82f6, #60a5fa)' } : {}}
          >
            {loading
              ? <Loader2 size={13} className="animate-spin" />
              : <RefreshCw size={13} className={fetched ? 'text-zinc-400' : ''} />}
            {loading ? 'جاري...' : fetched ? 'تحديث' : 'عرض السجل'}
          </button>

          <button
            onClick={() => setExpanded(p => !p)}
            className="w-8 h-8 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center transition-all"
          >
            {expanded ? <ChevronUp size={16} className="text-zinc-400" /> : <ChevronDown size={16} className="text-zinc-400" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-6">
          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 text-red-400 text-sm py-4">
              <AlertTriangle size={16} />
              {error}
            </div>
          )}

          {/* Empty / not fetched */}
          {!fetched && !loading && !error && (
            <div className="py-16 text-center">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
                style={{ background: '#60a5fa10', border: '1px solid #60a5fa20' }}
              >
                <TrendingUp size={28} className="text-blue-400/40" />
              </div>
              <p className="text-zinc-500 text-sm font-bold mb-1">سجل الأداء التاريخي</p>
              <p className="text-zinc-600 text-xs">اضغط "عرض السجل" لتحميل بيانات آخر {monthsCount} أشهر</p>
            </div>
          )}

          {/* Loading skeleton */}
          {loading && (
            <div className="space-y-3 py-4">
              <div className="h-4 bg-zinc-800 rounded-full w-1/3 animate-pulse" />
              <div className="h-48 bg-zinc-800/50 rounded-2xl animate-pulse" />
              <div className="grid grid-cols-6 gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-16 bg-zinc-800/50 rounded-xl animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
                ))}
              </div>
            </div>
          )}

          {/* Chart */}
          {fetched && !loading && data.length > 0 && (
            <div className="space-y-6">

              {/* Summary strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'آخر نقاط', val: latestActive?.total ?? '—', sub: latestActive ? <ScoreBadge score={latestActive.total} /> : null, color: '#60a5fa' },
                  { label: 'متوسط النقاط', val: activeMonths.length > 0 ? avgTotal : '—', sub: <span className="text-[9px] text-zinc-600">عبر {activeMonths.length} شهر</span>, color: '#34d399' },
                  { label: 'أعلى نقاط', val: activeMonths.length > 0 ? maxTotal : '—', sub: <span className="text-[9px] text-zinc-600">{activeMonths.find(d => d.total === maxTotal)?.label?.split(' ')[0] ?? ''}</span>, color: '#facc15' },
                  { label: 'التغيير',
                    val: latestActive && prevActive ? `${latestActive.total - prevActive.total > 0 ? '+' : ''}${latestActive.total - prevActive.total}` : '—',
                    sub: latestActive && prevActive ? (
                      <span className="text-[9px]" style={{ color: getTrendColor(latestActive.total, prevActive.total) }}>
                        مقارنة بـ {prevActive.label.split(' ')[0]}
                      </span>
                    ) : null,
                    color: latestActive && prevActive ? getTrendColor(latestActive.total, prevActive.total) : '#71717a',
                  },
                ].map(({ label, val, sub, color }) => (
                  <div
                    key={label}
                    className="rounded-xl border p-3 text-center"
                    style={{ background: `${color}08`, borderColor: `${color}20` }}
                  >
                    <p className="text-[10px] text-zinc-500 mb-1">{label}</p>
                    <p className="text-xl font-black" style={{ color }}>{val}</p>
                    <div className="mt-0.5">{sub}</div>
                  </div>
                ))}
              </div>

              {/* ── Bar Chart ── */}
              {chartType === 'bar' && (
                <div>
                  <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest mb-3">
                    توزيع النقاط حسب المعيار · Bar Chart
                  </p>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                      data={data}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      barCategoryGap="25%"
                      barGap={2}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#71717a', fontSize: 10, fontFamily: 'inherit' }}
                        tickFormatter={(v: string) => v.split(' ')[0]}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: '#52525b', fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                        ticks={[0, 20, 40, 60, 80, 100]}
                      />
                      <Tooltip content={<CustomBarTooltip />} cursor={{ fill: '#27272a60' }} />
                      {CRITERIA.map(c => (
                        <Bar
                          key={c.key}
                          dataKey={c.key}
                          fill={c.color}
                          radius={[3, 3, 0, 0]}
                          maxBarSize={12}
                          opacity={0.85}
                        />
                      ))}
                      <ReferenceLine y={avgTotal} stroke="#3f3f46" strokeDasharray="4 4" />
                    </BarChart>
                  </ResponsiveContainer>
                  {/* Legend */}
                  <div className="flex flex-wrap gap-3 mt-3 justify-center">
                    {CRITERIA.map(c => (
                      <div key={c.key} className="flex items-center gap-1.5">
                        <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: c.color }} />
                        <span className="text-[10px] text-zinc-500">{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Line Chart ── */}
              {chartType === 'line' && (
                <div>
                  <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest mb-3">
                    منحنى الأداء الإجمالي · Trend Line
                  </p>
                  <ResponsiveContainer width="100%" height={280}>
                    <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#71717a', fontSize: 10 }}
                        tickFormatter={(v: string) => v.split(' ')[0]}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tick={{ fill: '#52525b', fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                        ticks={[0, 20, 40, 60, 80, 100]}
                      />
                      <Tooltip content={<CustomBarTooltip />} cursor={{ stroke: '#3f3f46' }} />
                      <ReferenceLine y={avgTotal} stroke="#3f3f46" strokeDasharray="4 4"
                        label={{ value: `متوسط: ${avgTotal}`, position: 'insideTopRight', fill: '#52525b', fontSize: 9 }} />
                      <Line
                        type="monotone"
                        dataKey="total"
                        stroke="#60a5fa"
                        strokeWidth={2.5}
                        dot={{ fill: '#60a5fa', r: 4, strokeWidth: 0 }}
                        activeDot={{ r: 6, fill: '#93c5fd' }}
                        connectNulls
                      />
                      {CRITERIA.map(c => (
                        <Line
                          key={c.key}
                          type="monotone"
                          dataKey={c.key}
                          stroke={c.color}
                          strokeWidth={1.5}
                          strokeDasharray="4 4"
                          dot={false}
                          opacity={0.6}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                  <div className="flex flex-wrap gap-3 mt-3 justify-center">
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-0.5 rounded-full bg-blue-400" />
                      <span className="text-[10px] text-zinc-400 font-bold">الإجمالي</span>
                    </div>
                    {CRITERIA.map(c => (
                      <div key={c.key} className="flex items-center gap-1.5">
                        <div className="w-3 h-px" style={{ backgroundColor: c.color, borderTop: `1.5px dashed ${c.color}` }} />
                        <span className="text-[10px] text-zinc-600">{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Radar Chart ── */}
              {chartType === 'radar' && (
                <div>
                  <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest mb-3">
                    مقارنة الأشهر · Radar Overlay ({activeMonths.length} أشهر)
                  </p>
                  <ResponsiveContainer width="100%" height={300}>
                    <RadarChart data={radarData} margin={{ top: 10, right: 30, left: 30, bottom: 10 }}>
                      <PolarGrid stroke="#27272a" />
                      <PolarAngleAxis
                        dataKey="criterion"
                        tick={{ fill: '#71717a', fontSize: 11, fontFamily: 'inherit' }}
                      />
                      <PolarRadiusAxis
                        domain={[0, 100]}
                        tick={{ fill: '#3f3f46', fontSize: 8 }}
                        axisLine={false}
                        tickCount={4}
                      />
                      {activeMonths.map((d, i) => (
                        <Radar
                          key={d.month}
                          name={d.label}
                          dataKey={d.label}
                          stroke={radarColors[i % radarColors.length]}
                          fill={radarColors[i % radarColors.length]}
                          fillOpacity={0.08}
                          strokeWidth={1.5}
                        />
                      ))}
                      <Tooltip content={<CustomRadarTooltip />} />
                      <Legend
                        formatter={(value: string) => (
                          <span style={{ color: '#71717a', fontSize: 10 }}>{value.split(' ')[0]}</span>
                        )}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* Month-by-month breakdown table */}
              <div>
                <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest mb-3">
                  تفصيل شهر بشهر · Monthly Breakdown
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs" style={{ direction: 'rtl' }}>
                    <thead>
                      <tr className="border-b border-zinc-800">
                        <th className="text-right pb-2 text-zinc-500 font-bold pr-2">الشهر</th>
                        {CRITERIA.map(c => (
                          <th key={c.key} className="text-center pb-2 font-bold px-1" style={{ color: c.color }}>
                            {c.label}
                          </th>
                        ))}
                        <th className="text-center pb-2 text-white font-black px-1">الكل</th>
                        <th className="text-center pb-2 text-zinc-500 font-bold px-1">التغيير</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.map((d, i) => {
                        const prev = i > 0 ? data[i - 1] : undefined;
                        const prevActiveEntry = data.slice(0, i).reverse().find(x => x.hasData);
                        return (
                          <tr
                            key={d.month}
                            className={cn(
                              'border-b border-zinc-800/40 transition-colors hover:bg-zinc-800/30',
                              !d.hasData && 'opacity-30'
                            )}
                          >
                            <td className="py-2 pr-2">
                              <div>
                                <p className="font-bold text-white text-[11px]">{d.label.split(' ')[0]}</p>
                                <p className="text-zinc-600 text-[9px]">{d.label.split(' ')[1]}</p>
                              </div>
                            </td>
                            {CRITERIA.map(c => (
                              <td key={c.key} className="text-center py-2 px-1">
                                {d.hasData ? (
                                  <span className="font-black text-[11px]" style={{ color: c.color }}>
                                    {d[c.key as keyof MonthData] as number}
                                  </span>
                                ) : (
                                  <span className="text-zinc-700">—</span>
                                )}
                              </td>
                            ))}
                            <td className="text-center py-2 px-1">
                              {d.hasData ? (
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <span className="font-black text-white text-sm">{d.total}</span>
                                  <ScoreBadge score={d.total} />
                                </div>
                              ) : (
                                <span className="text-zinc-700 text-[11px]">لا بيانات</span>
                              )}
                            </td>
                            <td className="text-center py-2 px-1">
                              {d.hasData && prevActiveEntry ? (
                                <div className="flex items-center justify-center gap-1">
                                  {getTrendIcon(d.total, prevActiveEntry.total)}
                                  <span
                                    className="text-[10px] font-bold"
                                    style={{ color: getTrendColor(d.total, prevActiveEntry.total) }}
                                  >
                                    {d.total - prevActiveEntry.total > 0 ? '+' : ''}{d.total - prevActiveEntry.total}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-zinc-700">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Criteria breakdown per criterion (mini progress bars for latest month) */}
              {latestActive && (
                <div
                  className="rounded-xl border p-4"
                  style={{ background: '#18181b', borderColor: '#27272a' }}
                >
                  <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-3">
                    أداء آخر شهر بيانات · {latestActive.label}
                  </p>
                  <div className="space-y-2.5">
                    {CRITERIA.map(c => {
                      const val = latestActive[c.key as keyof MonthData] as number;
                      const pct = Math.round((val / c.max) * 100);
                      const avg = activeMonths.length > 1
                        ? Math.round(activeMonths.reduce((s, d) => s + (d[c.key as keyof MonthData] as number), 0) / activeMonths.length)
                        : val;
                      const avgPct = Math.round((avg / c.max) * 100);
                      return (
                        <div key={c.key} className="flex items-center gap-3">
                          <c.icon size={12} style={{ color: c.color }} className="flex-shrink-0" />
                          <span className="text-[10px] text-zinc-500 w-14 text-right">{c.label}</span>
                          <div className="flex-1 relative h-2 bg-zinc-800 rounded-full overflow-visible">
                            <div
                              className="h-full rounded-full transition-all duration-700"
                              style={{ width: `${pct}%`, backgroundColor: c.color }}
                            />
                            {/* Average marker */}
                            <div
                              className="absolute top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-full opacity-50"
                              style={{ left: `${avgPct}%`, backgroundColor: c.color }}
                            />
                          </div>
                          <span className="text-[11px] font-black w-10 text-left" style={{ color: c.color }}>
                            {val}<span className="text-zinc-700 font-normal">/{c.max}</span>
                          </span>
                          <span className="text-[9px] text-zinc-600 w-8 text-left">
                            ∅{avg}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[9px] text-zinc-700 mt-3">الخط الرأسي = متوسط الأشهر · ∅ = متوسط</p>
                </div>
              )}

            </div>
          )}
        </div>
      )}
    </div>
  );
}
