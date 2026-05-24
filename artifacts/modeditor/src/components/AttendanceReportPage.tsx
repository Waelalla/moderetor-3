import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LabelList
} from 'recharts';
import {
  FileText, Download, RefreshCw, Loader2, Users, CheckCircle2, Clock,
  AlertTriangle, TrendingUp, User, CalendarDays, XCircle, MessageSquare, ListChecks
} from 'lucide-react';
import { api } from '../api';
import { cn, safeHtml2Canvas } from '../utils';
import { useData } from '../context/DataContext';
import { jsPDF } from 'jspdf';
import { format } from 'date-fns';

interface EmpStat {
  employeeId: string;
  employeeName: string;
  profilePic: string | null;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  leftEarlyDays: number;
  totalWorkMins: number;
  avgWorkMins: number;
  commitmentRate: number;
  lateTimes: string[];
  dailyMinutes: { date: string; minutes: number }[];
  totalPosts: number;
  totalNetComments: number;
  completedTasksCount: number;
}

interface ReportData {
  month: string;
  workDays: number;
  stats: EmpStat[];
  uniqueDates: string[];
}

function fmtMins(m: number) {
  const h = Math.floor(m / 60), min = m % 60;
  if (h === 0) return `${min} د`;
  if (min === 0) return `${h} س`;
  return `${h}س ${min}د`;
}

function commitColor(rate: number) {
  if (rate >= 90) return '#10b981';
  if (rate >= 70) return '#f59e0b';
  return '#ef4444';
}

function CustomTooltipCommit({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs shadow-lg">
      <p className="font-bold text-white mb-1">{d.name}</p>
      <p className="text-emerald-400">الالتزام: {d.rate}%</p>
      <p className="text-zinc-400">حضور: {d.present} يوم</p>
    </div>
  );
}

function CustomTooltipHours({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs shadow-lg">
      <p className="font-bold text-white mb-1">{d.name}</p>
      <p className="text-blue-400">متوسط: {fmtMins(d.avgMins)}</p>
      <p className="text-zinc-400">إجمالي: {fmtMins(d.totalMins)}</p>
    </div>
  );
}

function MiniSparkline({ data }: { data: { date: string; minutes: number }[] }) {
  if (!data.length) return <span className="text-zinc-700 text-xs">—</span>;
  const max = Math.max(...data.map(d => d.minutes), 1);
  return (
    <div className="flex items-end gap-[2px] h-6">
      {data.slice(-14).map((d, i) => (
        <div
          key={i}
          className="w-1.5 rounded-sm bg-blue-500/60"
          style={{ height: `${Math.max(10, (d.minutes / max) * 100)}%` }}
          title={`${d.date}: ${fmtMins(d.minutes)}`}
        />
      ))}
    </div>
  );
}

export default function AttendanceReportPage() {
  const { settings: company } = useData();
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAttendanceMonthlyReport(month);
      setData(res);
    } catch { } finally { setLoading(false); }
  }, [month]);

  useEffect(() => { load(); }, [load]);

  const handleExport = async () => {
    if (!reportRef.current || !data) return;
    setExporting(true);
    try {
      const canvas = await safeHtml2Canvas(reportRef.current);
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = (canvas.height * pdfW) / canvas.width;
      const pageH = pdf.internal.pageSize.getHeight();
      let y = 0;
      while (y < pdfH) {
        if (y > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, -y, pdfW, pdfH);
        y += pageH;
      }
      pdf.save(`attendance-report-${month}.pdf`);
    } catch { alert('فشل تصدير PDF'); } finally { setExporting(false); }
  };

  const activeStats = data?.stats.filter(s => s.presentDays + s.absentDays + s.lateDays + s.leftEarlyDays > 0) ?? [];
  const allStats = data?.stats ?? [];

  const teamAvgCommit = allStats.length
    ? Math.round(allStats.reduce((s, e) => s + e.commitmentRate, 0) / allStats.length)
    : 0;
  const teamAvgHours = allStats.filter(e => e.avgWorkMins > 0).length
    ? Math.round(allStats.filter(e => e.avgWorkMins > 0).reduce((s, e) => s + e.avgWorkMins, 0) / allStats.filter(e => e.avgWorkMins > 0).length)
    : 0;
  const totalAbsent = allStats.reduce((s, e) => s + e.absentDays, 0);
  const totalLate = allStats.reduce((s, e) => s + e.lateDays, 0);
  const bestEmp = allStats.length ? allStats.reduce((a, b) => a.commitmentRate >= b.commitmentRate ? a : b) : null;

  const commitChartData = allStats.map(e => ({
    name: e.employeeName.length > 8 ? e.employeeName.slice(0, 8) + '…' : e.employeeName,
    fullName: e.employeeName,
    rate: e.commitmentRate,
    present: e.presentDays,
    fill: commitColor(e.commitmentRate),
  }));

  const hoursChartData = allStats
    .filter(e => e.avgWorkMins > 0)
    .map(e => ({
      name: e.employeeName.length > 8 ? e.employeeName.slice(0, 8) + '…' : e.employeeName,
      avgMins: e.avgWorkMins,
      totalMins: e.totalWorkMins,
      fill: '#3b82f6',
    }));

  return (
    <div className="space-y-6 pb-20" dir="rtl">
      {/* Header */}
      <header className="flex justify-between items-end flex-wrap gap-4">
        <div>
          <h2 className="text-3xl font-bold flex items-center gap-3">
            <CalendarDays className="text-blue-400" size={32} />
            تقرير الحضور الشهري
          </h2>
          <p className="text-zinc-500 mt-1">تحليل معدلات الالتزام وساعات العمل لكل موظف</p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={month}
            onChange={e => setMonth(e.target.value)}
            className="input-field text-sm py-2 px-3"
          />
          <button onClick={load} disabled={loading} className="btn-secondary flex items-center gap-2 py-2 px-4">
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            تحديث
          </button>
          <button
            onClick={handleExport}
            disabled={exporting || !data}
            className="btn-primary bg-blue-600 hover:bg-blue-700 flex items-center gap-2 py-2 px-4"
          >
            {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            تصدير PDF
          </button>
        </div>
      </header>

      {loading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 size={32} className="animate-spin text-zinc-600" />
        </div>
      )}

      {!loading && data && (
        <>
          {/* Printable report area */}
          <div ref={reportRef} className="space-y-6">
            {/* Summary cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="dark-card flex flex-col gap-1">
                <div className="flex items-center gap-2 text-zinc-500 text-xs font-bold uppercase mb-1">
                  <Users size={14} />أجمالي الموظفين
                </div>
                <p className="text-3xl font-black text-white">{allStats.length}</p>
                <p className="text-xs text-zinc-600">{data.workDays} يوم عمل مسجّل</p>
              </div>
              <div className="dark-card flex flex-col gap-1">
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase mb-1">
                  <TrendingUp size={14} />متوسط الالتزام
                </div>
                <p className="text-3xl font-black" style={{ color: commitColor(teamAvgCommit) }}>{teamAvgCommit}%</p>
                {bestEmp && <p className="text-xs text-zinc-500">الأفضل: {bestEmp.employeeName} ({bestEmp.commitmentRate}%)</p>}
              </div>
              <div className="dark-card flex flex-col gap-1">
                <div className="flex items-center gap-2 text-blue-400 text-xs font-bold uppercase mb-1">
                  <Clock size={14} />متوسط ساعات العمل
                </div>
                <p className="text-3xl font-black text-blue-300">{fmtMins(teamAvgHours)}</p>
                <p className="text-xs text-zinc-600">في اليوم الواحد</p>
              </div>
              <div className="dark-card flex flex-col gap-1">
                <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase mb-1">
                  <AlertTriangle size={14} />الغياب والتأخير
                </div>
                <div className="flex items-center gap-3">
                  <div>
                    <p className="text-2xl font-black text-red-400">{totalAbsent}</p>
                    <p className="text-[10px] text-zinc-600">غياب</p>
                  </div>
                  <div className="w-px h-8 bg-zinc-800" />
                  <div>
                    <p className="text-2xl font-black text-amber-400">{totalLate}</p>
                    <p className="text-[10px] text-zinc-600">تأخير</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Charts row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Commitment rate bar chart */}
              <div className="dark-card">
                <h3 className="text-sm font-bold text-zinc-300 mb-4 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-400" />
                  نسبة الالتزام لكل موظف (%)
                </h3>
                {commitChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={commitChartData} barCategoryGap="30%" layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: '#71717a', fontSize: 10 }} tickFormatter={v => `${v}%`} />
                      <YAxis type="category" dataKey="name" tick={{ fill: '#a1a1aa', fontSize: 11 }} width={70} />
                      <Tooltip content={<CustomTooltipCommit />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                      <Bar dataKey="rate" radius={[0, 6, 6, 0]} maxBarSize={24}>
                        {commitChartData.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                        <LabelList dataKey="rate" position="right" formatter={(v: number) => `${v}%`} style={{ fill: '#a1a1aa', fontSize: 10 }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="py-12 text-center text-zinc-600 text-sm">لا توجد بيانات</div>
                )}
              </div>

              {/* Average work hours bar chart */}
              <div className="dark-card">
                <h3 className="text-sm font-bold text-zinc-300 mb-4 flex items-center gap-2">
                  <Clock size={16} className="text-blue-400" />
                  متوسط ساعات العمل اليومية
                </h3>
                {hoursChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={hoursChartData} barCategoryGap="30%" layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                      <XAxis type="number" tick={{ fill: '#71717a', fontSize: 10 }} tickFormatter={v => fmtMins(v)} />
                      <YAxis type="category" dataKey="name" tick={{ fill: '#a1a1aa', fontSize: 11 }} width={70} />
                      <Tooltip content={<CustomTooltipHours />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                      <Bar dataKey="avgMins" fill="#3b82f6" radius={[0, 6, 6, 0]} maxBarSize={24}>
                        <LabelList dataKey="avgMins" position="right" formatter={fmtMins} style={{ fill: '#93c5fd', fontSize: 10 }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="py-12 text-center text-zinc-600 text-sm">لا توجد بيانات وقت عمل مسجّلة</div>
                )}
              </div>
            </div>

            {/* Detailed table */}
            <div className="dark-card overflow-x-auto">
              <h3 className="text-sm font-bold text-zinc-300 mb-4 flex items-center gap-2">
                <FileText size={16} className="text-violet-400" />
                تفاصيل الحضور لكل موظف — {month}
              </h3>
              <table className="w-full text-sm text-right min-w-[720px]">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-500 text-[11px] uppercase">
                    <th className="py-2 px-4 font-bold">#</th>
                    <th className="py-2 px-4 font-bold">الموظف</th>
                    <th className="py-2 px-3 font-bold text-emerald-400">حضر</th>
                    <th className="py-2 px-3 font-bold text-red-400">غاب</th>
                    <th className="py-2 px-3 font-bold text-amber-400">تأخير</th>
                    <th className="py-2 px-3 font-bold text-orange-400">غادر مبكراً</th>
                    <th className="py-2 px-3 font-bold text-blue-400">متوسط العمل</th>
                    <th className="py-2 px-3 font-bold text-blue-300">آخر 14 يوم</th>
                    <th className="py-2 px-3 font-bold text-purple-400">
                      <div className="flex items-center gap-1"><MessageSquare size={11}/>البوستات</div>
                    </th>
                    <th className="py-2 px-3 font-bold text-teal-400">
                      <div className="flex items-center gap-1"><ListChecks size={11}/>المهمات</div>
                    </th>
                    <th className="py-2 px-4 font-bold text-white">الالتزام</th>
                  </tr>
                </thead>
                <tbody>
                  {allStats.map((s, i) => {
                    const rate = s.commitmentRate;
                    const pct = Math.min(100, rate);
                    const barColor = commitColor(rate);
                    return (
                      <tr key={s.employeeId} className="border-b border-zinc-900 hover:bg-zinc-900/40">
                        <td className="py-3 px-4 text-zinc-600 font-bold text-xs">{i + 1}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-zinc-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                              {s.profilePic
                                ? <img src={s.profilePic} className="w-7 h-7 object-cover" />
                                : <User size={13} className="text-zinc-500" />}
                            </div>
                            <span className="font-medium text-xs">{s.employeeName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="text-emerald-400 font-bold">{s.presentDays}</span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {s.absentDays > 0
                            ? <span className="text-red-400 font-bold">{s.absentDays}</span>
                            : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {s.lateDays > 0
                            ? <span className="text-amber-400 font-bold">{s.lateDays}</span>
                            : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {s.leftEarlyDays > 0
                            ? <span className="text-orange-400 font-bold">{s.leftEarlyDays}</span>
                            : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {s.avgWorkMins > 0
                            ? <span className="text-blue-300 font-bold text-xs">{fmtMins(s.avgWorkMins)}</span>
                            : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="py-3 px-3">
                          <MiniSparkline data={s.dailyMinutes} />
                        </td>

                        {/* Posts */}
                        <td className="py-3 px-3 text-center">
                          {s.totalPosts > 0 ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="text-purple-300 font-bold text-sm">{s.totalPosts}</span>
                              <span className={cn(
                                "text-[10px] font-bold",
                                s.totalNetComments > 0 ? "text-emerald-400" : s.totalNetComments < 0 ? "text-red-400" : "text-zinc-600"
                              )}>
                                {s.totalNetComments > 0 ? '+' : ''}{s.totalNetComments}
                              </span>
                            </div>
                          ) : (
                            <span className="text-zinc-700">—</span>
                          )}
                        </td>

                        {/* Completed tasks */}
                        <td className="py-3 px-3 text-center">
                          {s.completedTasksCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-teal-400 font-bold text-sm">
                              <CheckCircle2 size={11} />
                              {s.completedTasksCount}
                            </span>
                          ) : (
                            <span className="text-zinc-700">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2 min-w-[90px]">
                            <div className="flex-1 bg-zinc-800 rounded-full h-2 overflow-hidden">
                              <div
                                className="h-2 rounded-full transition-all"
                                style={{ width: `${pct}%`, backgroundColor: barColor }}
                              />
                            </div>
                            <span className="font-black text-xs w-10 text-left" style={{ color: barColor }}>
                              {rate}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {allStats.length === 0 && (
                <div className="py-16 text-center text-zinc-600 text-sm">
                  لا توجد بيانات حضور لهذا الشهر
                </div>
              )}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap gap-4 text-[11px] text-zinc-500">
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />ممتاز ≥90%</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />متوسط 70–89%</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-red-500 inline-block" />ضعيف &lt;70%</span>
              <span className="mr-auto">عدد أيام العمل المسجّلة هذا الشهر: <span className="text-zinc-300 font-bold">{data.workDays}</span></span>
            </div>
          </div>
        </>
      )}

      {!loading && !data && (
        <div className="py-24 text-center text-zinc-600">
          اختر شهراً لتحميل التقرير
        </div>
      )}
    </div>
  );
}
