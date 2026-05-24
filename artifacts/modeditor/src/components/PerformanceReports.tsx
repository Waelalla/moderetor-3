import React, { useState, useMemo, useCallback } from 'react';
import {
  Download, Award, FileText, TrendingUp, ShieldAlert,
  CheckCircle2, Star, Loader2, Trophy, Crown,
  Zap, Clock, Target, Shield, BarChart2, Heart, Medal,
  MessageSquare, Activity, ThumbsUp, Gauge, CalendarCheck,
  ChevronDown, ChevronUp, Sparkles, BadgeCheck,
} from 'lucide-react';
import { Employee, WorkSession, Mistake, CompanySettings, TaskAssignment, Badge } from '../types';
import { getEmployeeStats, getBadges, getRanking } from '../services/aggregator';
import { format, parseISO, startOfMonth, endOfMonth, startOfYear, endOfYear, getDaysInMonth } from 'date-fns';
import { jsPDF } from 'jspdf';
import { safeHtml2Canvas, inlineImages, cn } from '../utils';
import { api } from '../api';
import ScoreExplainer from './ScoreExplainer';
import PerformanceHistory from './PerformanceHistory';

interface PerformanceReportsProps {
  employee: Employee;
  sessions: WorkSession[];
  mistakes: Mistake[];
  assignments: TaskAssignment[];
  company: CompanySettings;
}

interface ScoreEntry {
  employeeId: string;
  employeeName: string;
  profilePic: string | null;
  sessionCount: number;
  mistakeCount: number;
  scores: { effectiveness: number; speed: number; quality: number; commitment: number; achievement: number };
  total: number;
  rank: number;
}

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
  '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
  '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
};
function formatMonthAr(month: string) {
  const [year, m] = month.split('-');
  return `${ARABIC_MONTHS[m] || m} ${year}`;
}

const CRITERIA = [
  { key: 'effectiveness', label: 'الفاعلية',  max: 40, icon: Zap,      color: 'text-yellow-400', bar: 'bg-yellow-400', hex: '#facc15' },
  { key: 'speed',         label: 'السرعة',    max: 20, icon: Clock,     color: 'text-blue-400',   bar: 'bg-blue-400',   hex: '#60a5fa' },
  { key: 'quality',       label: 'الجودة',    max: 20, icon: Shield,    color: 'text-emerald-400',bar: 'bg-emerald-400',hex: '#34d399' },
  { key: 'commitment',    label: 'الالتزام',  max: 10, icon: Target,    color: 'text-purple-400', bar: 'bg-purple-400', hex: '#c084fc' },
  { key: 'achievement',   label: 'الإنجاز',   max: 10, icon: BarChart2, color: 'text-orange-400', bar: 'bg-orange-400', hex: '#fb923c' },
] as const;

// Simple QR-like verification block for certificates
function CertVerifyBlock({ certId, color = '#1d4ed8' }: { certId: string; color?: string }) {
  const cells = useMemo(() => {
    const hash = certId.split('').reduce((a, c) => ((a << 5) - a) + c.charCodeAt(0), 0);
    const size = 9;
    return Array.from({ length: size * size }, (_, i) => {
      const isCorner = (
        (i < 3 * size && i % size < 3) ||
        (i < 3 * size && i % size >= size - 3) ||
        (i >= (size - 3) * size && i % size < 3)
      );
      if (isCorner) return true;
      const bit = (Math.abs(hash * (i + 1) * 2654435761) >> 16) & 1;
      return bit === 1;
    });
  }, [certId]);
  const size = 9;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${size}, 1fr)`, gap: '1px', width: '72px', height: '72px' }}>
      {cells.map((on, i) => (
        <div key={i} style={{ backgroundColor: on ? color : '#ffffff', borderRadius: '1px' }} />
      ))}
    </div>
  );
}

// Circular progress ring
function CircleRing({ value, max, color, size = 88, stroke = 8 }: { value: number; max: number; color: string; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(1, Math.max(0, value / max));
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#27272a" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)} strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 1s ease' }} />
    </svg>
  );
}

// Animated stat card
function KpiCard({
  icon: Icon,
  label,
  value,
  unit,
  sub,
  color,
  bgColor,
  borderColor,
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  color: string;
  bgColor: string;
  borderColor: string;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl group`}
      style={{ borderColor, background: 'linear-gradient(135deg, #18181b 0%, #09090b 100%)' }}
    >
      <div className="absolute top-0 right-0 w-24 h-24 rounded-full -mr-8 -mt-8 opacity-10 blur-xl" style={{ backgroundColor: color }} />
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 transition-transform group-hover:scale-110`} style={{ backgroundColor: `${color}18` }}>
        <Icon size={20} style={{ color }} />
      </div>
      <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-1">{label}</p>
      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-black text-white">{value}</span>
        {unit && <span className="text-xs text-zinc-500 font-bold">{unit}</span>}
      </div>
      {sub && <p className="text-[10px] text-zinc-600 mt-1">{sub}</p>}
    </div>
  );
}

// Download card component
function DownloadCard({
  icon: Icon,
  title,
  titleEn,
  description,
  color,
  borderColor,
  onClick,
  isLoading,
  children,
}: {
  icon: React.ElementType;
  title: string;
  titleEn: string;
  description: string;
  color: string;
  borderColor: string;
  onClick?: () => void;
  isLoading?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-2xl border transition-all duration-300 hover:shadow-2xl group"
      style={{
        borderColor,
        background: 'linear-gradient(145deg, #18181b 0%, #09090b 100%)',
      }}
    >
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
        style={{ background: `radial-gradient(ellipse at top right, ${color}08 0%, transparent 70%)` }} />
      <div className="p-6">
        <div className="flex items-start gap-4 mb-5">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110 duration-300"
            style={{ backgroundColor: `${color}15`, border: `1px solid ${color}30` }}>
            <Icon size={26} style={{ color }} />
          </div>
          <div>
            <h4 className="text-lg font-black text-white mb-0.5">{title}</h4>
            <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color }}>{titleEn}</p>
            <p className="text-xs text-zinc-500 mt-1">{description}</p>
          </div>
        </div>
        {children}
        {onClick && (
          <button
            onClick={onClick}
            disabled={isLoading}
            className="w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all duration-200 hover:opacity-90 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed mt-4"
            style={{ backgroundColor: color, color: '#000' }}
          >
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            {isLoading ? 'جاري التوليد...' : 'تحميل PDF'}
          </button>
        )}
      </div>
    </div>
  );
}

export default function PerformanceReports({ employee, sessions, mistakes, assignments, company }: PerformanceReportsProps) {
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [isGenerating, setIsGenerating] = useState<string | null>(null);
  const [eomData, setEomData] = useState<{ entry: ScoreEntry; totalInLb: number } | null>(null);
  const [eomLoading, setEomLoading] = useState(false);
  const [eomError, setEomError] = useState<string | null>(null);
  const [eomExpanded, setEomExpanded] = useState(false);

  const monthStats = useMemo(() => {
    const start = startOfMonth(parseISO(`${selectedMonth}-01`));
    const end = endOfMonth(start);
    return getEmployeeStats(employee.id, sessions, mistakes, assignments, company, start, end);
  }, [employee.id, sessions, mistakes, assignments, company, selectedMonth]);

  const annualStats = useMemo(() => {
    const start = startOfYear(new Date());
    const end = endOfYear(new Date());
    return getEmployeeStats(employee.id, sessions, mistakes, assignments, company, start, end);
  }, [employee.id, sessions, mistakes, assignments, company]);

  const badges = useMemo(() => getBadges(employee.id, sessions, mistakes, company), [employee.id, sessions, mistakes, company]);
  const ranking = useMemo(() => getRanking(employee.id, sessions, company, selectedMonth), [employee.id, sessions, company, selectedMonth]);

  // KPI calculations
  const kpis = useMemo(() => {
    const totalMistakesCount = monthStats.mistakesCount.normal + monthStats.mistakesCount.average + monthStats.mistakesCount.critical;
    const errorRate = monthStats.daysWorked > 0
      ? Math.min(100, Math.round((totalMistakesCount / monthStats.daysWorked) * 10) / 10)
      : 0;

    const qualityScore = Math.max(0, 100 - monthStats.totalDeductions);
    const customerSatisfaction = Math.min(100, Math.round(monthStats.avgEfficiency * 0.55 + qualityScore * 0.45));

    const workingDaysInMonth = (() => {
      const [y, m] = selectedMonth.split('-').map(Number);
      const date = new Date(y, m - 1, 1);
      let days = 0;
      while (date.getMonth() === m - 1) {
        const day = date.getDay();
        if (day !== 0 && day !== 6) days++;
        date.setDate(date.getDate() + 1);
      }
      return days;
    })();
    const punctuality = workingDaysInMonth > 0
      ? Math.min(100, Math.round((monthStats.daysWorked / workingDaysInMonth) * 100))
      : 0;

    const overallRating = Math.min(100, Math.round(
      monthStats.avgEfficiency * 0.40 +
      qualityScore * 0.30 +
      punctuality * 0.20 +
      customerSatisfaction * 0.10
    ));

    const getRatingLabel = (v: number) => {
      if (v >= 90) return { label: 'ممتاز', color: '#10b981' };
      if (v >= 75) return { label: 'جيد جداً', color: '#60a5fa' };
      if (v >= 60) return { label: 'جيد', color: '#facc15' };
      return { label: 'يحتاج تحسين', color: '#f87171' };
    };

    return {
      errorRate,
      customerSatisfaction,
      punctuality,
      overallRating,
      qualityScore,
      ratingInfo: getRatingLabel(overallRating),
      totalMistakesCount,
    };
  }, [monthStats, selectedMonth]);

  const calculateEoM = useCallback(async () => {
    setEomLoading(true);
    setEomError(null);
    setEomData(null);
    try {
      const data = await api.getLeaderboard(selectedMonth) as { leaderboard: ScoreEntry[]; month: string };
      const entry = data.leaderboard.find(e => e.employeeId === employee.id);
      if (!entry) {
        setEomError('لا توجد بيانات لهذا الموظف في الشهر المحدد');
        return;
      }
      setEomData({ entry, totalInLb: data.leaderboard.length });
      setEomExpanded(true);
    } catch {
      setEomError('فشل جلب بيانات الترتيب');
    } finally {
      setEomLoading(false);
    }
  }, [employee.id, selectedMonth]);

  const downloadPDF = async (templateId: string, filename: string, landscape = false) => {
    const container = document.getElementById(templateId);
    if (!container) {
      alert('فشل إنشاء ملف PDF. تأكد من وجود بيانات للموظف.');
      return;
    }
    setIsGenerating(templateId);

    // Save original inline styles so we can restore them
    const savedDisplay   = container.style.display;
    const savedPosition  = container.style.position;
    const savedLeft      = container.style.left;
    const savedTop       = container.style.top;
    const savedZIndex    = container.style.zIndex;
    const savedOpacity   = container.style.opacity;

    // Bring the hidden template into view in a way html2canvas can capture:
    // - position: fixed at (0,0) fills the viewport corner
    // - zIndex: 99999 ensures it is NOT behind other elements (zIndex:-9999 was the bug)
    // - opacity: 0 keeps it invisible to the user while html2canvas reads its layout
    container.style.display  = 'block';
    container.style.position = 'fixed';
    container.style.left     = '0';
    container.style.top      = '0';
    container.style.zIndex   = '99999';
    container.style.opacity  = '0';

    try {
      // Allow browser to finish layout
      await new Promise(r => setTimeout(r, 400));
      void container.offsetHeight; // force reflow

      // Inline external images → avoids cross-origin canvas taint / SecurityError
      await inlineImages(container);

      const bgColor = landscape ? '#fffef5' : '#ffffff';
      const canvas = await safeHtml2Canvas(container, {
        scale: 2,
        backgroundColor: bgColor,
        width:  container.scrollWidth,
        height: container.scrollHeight,
      });

      const imgData = canvas.toDataURL('image/png');
      const orientation = landscape ? 'l' : 'p';
      const pdf = new jsPDF(orientation, 'mm', 'a4');
      const pdfWidth  = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgRatio  = canvas.width / canvas.height;
      const pdfRatio  = pdfWidth / pdfHeight;
      let finalWidth  = pdfWidth;
      let finalHeight = pdfHeight;
      if (imgRatio > pdfRatio) {
        finalHeight = pdfWidth / imgRatio;
      } else {
        finalWidth  = pdfHeight * imgRatio;
      }
      const xOffset = (pdfWidth  - finalWidth)  / 2;
      const yOffset = (pdfHeight - finalHeight) / 2;
      pdf.addImage(imgData, 'PNG', xOffset, yOffset, finalWidth, finalHeight);
      pdf.save(filename);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('PDF generation failed:', msg, error);
      alert('فشل إنشاء ملف PDF. تأكد من وجود بيانات للموظف.');
    } finally {
      // Restore original styles
      container.style.display  = savedDisplay;
      container.style.position = savedPosition;
      container.style.left     = savedLeft;
      container.style.top      = savedTop;
      container.style.zIndex   = savedZIndex;
      container.style.opacity  = savedOpacity;
      setIsGenerating(null);
    }
  };

  const isGen = (id: string) => isGenerating === id;
  const certId = `CERT-${employee.id.slice(-8).toUpperCase()}-${Date.now().toString().slice(-6)}`;
  const now = new Date();
  const currentYear = now.getFullYear();

  return (
    <div className="space-y-8" dir="rtl">

      {/* ── Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-black flex items-center gap-3 text-white">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-yellow-500/20 to-orange-500/10 flex items-center justify-center border border-yellow-500/20">
              <Award className="text-yellow-500" size={22} />
            </div>
            الجوائز والتقارير التراكمية
          </h3>
          <p className="text-sm text-zinc-500 mt-1 mr-13">تقارير الأداء الديناميكية · الشهادات المولّدة · الأوسمة المحققة</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2">
            <CalendarCheck size={14} className="text-zinc-500" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => { setSelectedMonth(e.target.value); setEomData(null); setEomError(null); }}
              className="bg-transparent text-white text-sm font-bold outline-none"
            />
          </div>
        </div>
      </div>

      {/* ── Monthly KPI Cards ── */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Activity size={16} className="text-emerald-500" />
          <h4 className="text-sm font-bold text-zinc-400 uppercase tracking-wider">مؤشرات الأداء · {formatMonthAr(selectedMonth)}</h4>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <KpiCard
            icon={CalendarCheck}
            label="عدد الجلسات"
            value={monthStats.daysWorked}
            unit="يوم"
            sub={`من أصل ~${Math.round(getDaysInMonth(parseISO(`${selectedMonth}-01`)) * 5 / 7)} يوم عمل`}
            color="#10b981"
            bgColor="#10b98115"
            borderColor="#10b98120"
          />
          <KpiCard
            icon={MessageSquare}
            label="عدد الرسائل"
            value={monthStats.totalMessages.toLocaleString()}
            sub={`+ ${monthStats.totalComments.toLocaleString()} تعليق`}
            color="#60a5fa"
            bgColor="#60a5fa15"
            borderColor="#60a5fa20"
          />
          <KpiCard
            icon={ShieldAlert}
            label="معدل الأخطاء"
            value={kpis.errorRate}
            unit="خطأ/يوم"
            sub={`${kpis.totalMistakesCount} خطأ إجمالي`}
            color={kpis.errorRate > 2 ? '#f87171' : '#34d399'}
            bgColor={kpis.errorRate > 2 ? '#f8717115' : '#34d39915'}
            borderColor={kpis.errorRate > 2 ? '#f8717120' : '#34d39920'}
          />
          <KpiCard
            icon={ThumbsUp}
            label="رضا العملاء"
            value={kpis.customerSatisfaction}
            unit="%"
            sub={kpis.customerSatisfaction >= 80 ? 'مستوى ممتاز' : kpis.customerSatisfaction >= 60 ? 'مستوى جيد' : 'يحتاج تحسين'}
            color="#a78bfa"
            bgColor="#a78bfa15"
            borderColor="#a78bfa20"
          />
          <KpiCard
            icon={Clock}
            label="الالتزام"
            value={kpis.punctuality}
            unit="%"
            sub={`${monthStats.daysWorked} من ${Math.round(getDaysInMonth(parseISO(`${selectedMonth}-01`)) * 5 / 7)} يوم`}
            color="#fb923c"
            bgColor="#fb923c15"
            borderColor="#fb923c20"
          />
          <div
            className="relative overflow-hidden rounded-2xl border p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl group"
            style={{ borderColor: `${kpis.ratingInfo.color}40`, background: `linear-gradient(135deg, ${kpis.ratingInfo.color}12 0%, #09090b 100%)` }}
          >
            <div className="absolute top-0 right-0 w-24 h-24 rounded-full -mr-8 -mt-8 opacity-20 blur-xl" style={{ backgroundColor: kpis.ratingInfo.color }} />
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ backgroundColor: `${kpis.ratingInfo.color}18` }}>
              <Gauge size={20} style={{ color: kpis.ratingInfo.color }} />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-1">الأداء العام</p>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-black" style={{ color: kpis.ratingInfo.color }}>{kpis.overallRating}</span>
              <span className="text-xs text-zinc-500 font-bold">/100</span>
            </div>
            <div className="mt-2">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ color: kpis.ratingInfo.color, backgroundColor: `${kpis.ratingInfo.color}20` }}>
                {kpis.ratingInfo.label}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── EOM Card ── */}
      <div className="rounded-2xl border border-zinc-800 overflow-hidden" style={{ background: 'linear-gradient(145deg, #18181b 0%, #09090b 100%)' }}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/60">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #ca8a0420, #92400e10)', border: '1px solid #ca8a0430' }}>
              <Trophy size={20} className="text-yellow-500" />
            </div>
            <div>
              <h4 className="font-black text-white text-base">احتساب موظف الشهر</h4>
              <p className="text-xs text-zinc-500">تحليل شامل لأداء {formatMonthAr(selectedMonth)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {eomData && (
              <button onClick={() => setEomExpanded(p => !p)} className="w-8 h-8 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center transition-all">
                {eomExpanded ? <ChevronUp size={16} className="text-zinc-400" /> : <ChevronDown size={16} className="text-zinc-400" />}
              </button>
            )}
            <button
              onClick={calculateEoM}
              disabled={eomLoading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-sm transition-all disabled:opacity-50 hover:shadow-lg"
              style={{ background: 'linear-gradient(135deg, #ca8a04, #d97706)', color: '#000' }}
            >
              {eomLoading ? <Loader2 size={14} className="animate-spin" /> : <Trophy size={14} />}
              {eomLoading ? 'جاري...' : 'احتساب'}
            </button>
          </div>
        </div>

        {eomError && (
          <div className="px-6 py-4 flex items-center gap-3 text-sm text-red-400 border-b border-zinc-800/40">
            <ShieldAlert size={16} />
            {eomError}
          </div>
        )}

        {eomData && eomExpanded && (
          <div className="p-6">
            <div className="flex flex-col md:flex-row gap-6 items-start">
              <div className="flex flex-col items-center gap-3 flex-shrink-0">
                <div className={cn(
                  'w-28 h-28 rounded-3xl flex flex-col items-center justify-center border-2 relative overflow-hidden',
                  eomData.entry.rank === 1 && eomData.entry.sessionCount > 0
                    ? 'border-yellow-500/50'
                    : 'border-zinc-700'
                )} style={{
                  background: eomData.entry.rank === 1 ? 'linear-gradient(135deg, #92400e20, #ca8a0420)' : '#18181b'
                }}>
                  {eomData.entry.rank === 1 && <div className="absolute inset-0 opacity-10" style={{ background: 'radial-gradient(circle at center, #ca8a04, transparent)' }} />}
                  <span className={cn('text-4xl font-black relative z-10', eomData.entry.rank === 1 && eomData.entry.sessionCount > 0 ? 'text-yellow-400' : 'text-white')}>
                    {eomData.entry.total}
                  </span>
                  <span className="text-[10px] text-zinc-500 relative z-10">/100 نقطة</span>
                </div>
                <div className="text-center">
                  <div className="text-3xl mb-1">
                    {eomData.entry.rank === 1 ? '🥇' : eomData.entry.rank === 2 ? '🥈' : eomData.entry.rank === 3 ? '🥉' : `#${eomData.entry.rank}`}
                  </div>
                  <p className="text-xs text-zinc-500">من {eomData.totalInLb} موظف</p>
                </div>
                {eomData.entry.rank === 1 && eomData.entry.sessionCount > 0 && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border" style={{ backgroundColor: '#92400e20', borderColor: '#ca8a0440' }}>
                    <Crown size={12} className="text-yellow-400" />
                    <span className="text-xs font-black text-yellow-400">الأول هذا الشهر</span>
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-3">
                <p className="text-sm font-bold text-zinc-300 mb-4 flex items-center gap-2">
                  <Sparkles size={14} className="text-yellow-500" />
                  تفصيل النقاط — {employee.name}
                </p>
                {CRITERIA.map(c => {
                  const val = eomData.entry.scores[c.key];
                  const pct = Math.round((val / c.max) * 100);
                  return (
                    <div key={c.key} className="flex items-center gap-3">
                      <c.icon size={13} className={cn('flex-shrink-0', c.color)} />
                      <span className="text-xs text-zinc-400 w-16">{c.label}</span>
                      <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
                        <div className={cn('h-full rounded-full transition-all duration-1000', c.bar)} style={{ width: `${pct}%` }} />
                      </div>
                      <span className={cn('text-sm font-black w-14 text-left', c.color)}>
                        {val}<span className="text-zinc-600 font-normal text-xs">/{c.max}</span>
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-3 flex-shrink-0">
                {[
                  { label: 'الجلسات', val: eomData.entry.sessionCount, color: '#60a5fa' },
                  { label: 'الأخطاء', val: eomData.entry.mistakeCount, color: eomData.entry.mistakeCount > 3 ? '#f87171' : '#34d399' },
                ].map(({ label, val, color }) => (
                  <div key={label} className="rounded-2xl px-5 py-3 text-center border border-zinc-800" style={{ backgroundColor: '#18181b' }}>
                    <p className="text-xl font-black" style={{ color }}>{val}</p>
                    <p className="text-[10px] text-zinc-500">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {!eomData && !eomLoading && !eomError && (
          <div className="px-6 py-10 text-center text-zinc-600 text-sm">
            <Trophy size={32} className="mx-auto mb-3 opacity-20" />
            اضغط "احتساب" لعرض نتيجة الموظف في لوحة الترتيب الشهري
          </div>
        )}
      </div>

      {/* ── Score Explainer ── */}
      <ScoreExplainer
        employee={employee}
        sessions={sessions}
        mistakes={mistakes}
        assignments={assignments}
        company={company}
        selectedMonth={selectedMonth}
        eomScores={eomData?.entry.scores ?? null}
      />

      {/* ── Performance History ── */}
      <PerformanceHistory
        employee={employee}
        selectedMonth={selectedMonth}
      />

      {/* ══════════════════════════════════════════
          OFFICIAL DOCUMENT CENTER
      ══════════════════════════════════════════ */}
      <div className="space-y-8">

        {/* ── Center Header ── */}
        <div className="flex items-center justify-between pb-5 border-b border-zinc-800">
          <div className="flex items-center gap-4">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #ca8a0425, #92400e15)', border: '1px solid #ca8a0435' }}
            >
              <FileText size={22} className="text-amber-500" />
            </div>
            <div>
              <h4 className="font-black text-white text-lg leading-tight">مركز الوثائق الرسمية</h4>
              <p className="text-[11px] text-zinc-500 mt-0.5">Official Document Center · تقارير · بورتفوليو · شهادات</p>
            </div>
          </div>
          <div
            className="hidden sm:flex items-center gap-2 text-[11px] font-bold rounded-xl px-3 py-2 border"
            style={{ color: '#ca8a04', background: '#ca8a0408', borderColor: '#ca8a0430' }}
          >
            <BadgeCheck size={13} />
            <span>وثائق رسمية معتمدة</span>
          </div>
        </div>

        {/* ── Periodic Reports ── */}
        <div>
          <p className="text-[9px] font-black uppercase tracking-[3px] text-zinc-600 mb-4">التقارير الدورية · PERIODIC REPORTS</p>
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

            {/* Monthly Performance Report — 3 cols */}
            <div
              className="lg:col-span-3 relative overflow-hidden rounded-2xl border group transition-all duration-300 hover:shadow-2xl hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(145deg, #18181b 0%, #0d1f17 100%)', borderColor: '#10b98125' }}
            >
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                style={{ background: 'radial-gradient(ellipse at top right, #10b98110 0%, transparent 70%)' }} />
              <div className="h-0.5 w-full" style={{ background: 'linear-gradient(90deg, #10b981, transparent)' }} />
              <div className="p-6">
                {/* Card header */}
                <div className="flex items-start justify-between mb-5">
                  <div>
                    <div className="flex items-center gap-2.5 mb-2">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: '#10b98118', border: '1px solid #10b98130' }}>
                        <FileText size={17} className="text-emerald-400" />
                      </div>
                      <div>
                        <p className="font-black text-white text-sm leading-tight">التقرير الشهري</p>
                        <p className="text-[9px] font-bold uppercase tracking-widest text-emerald-600">Monthly Performance Report</p>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-500">{employee.name} · {formatMonthAr(selectedMonth)}</p>
                  </div>
                  {/* Circular ring */}
                  <div className="relative flex-shrink-0">
                    <CircleRing value={kpis.overallRating} max={100} color={kpis.ratingInfo.color} size={76} stroke={7} />
                    <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ transform: 'none' }}>
                      <span className="text-base font-black" style={{ color: kpis.ratingInfo.color }}>{kpis.overallRating}</span>
                      <span className="text-[8px] text-zinc-500">/100</span>
                    </div>
                  </div>
                </div>

                {/* Stats grid */}
                <div className="grid grid-cols-3 gap-3 mb-5">
                  {[
                    { label: 'الجلسات', val: monthStats.daysWorked, unit: 'يوم', color: '#10b981' },
                    { label: 'الرسائل', val: monthStats.totalMessages.toLocaleString(), unit: '', color: '#60a5fa' },
                    { label: 'الأخطاء', val: kpis.totalMistakesCount, unit: '', color: kpis.totalMistakesCount > 5 ? '#f87171' : '#34d399' },
                  ].map(({ label, val, unit, color }) => (
                    <div key={label} className="rounded-xl p-3 text-center border"
                      style={{ background: `${color}08`, borderColor: `${color}20` }}>
                      <p className="text-xl font-black leading-none mb-0.5" style={{ color }}>{val}</p>
                      {unit && <p className="text-[9px] text-zinc-600">{unit}</p>}
                      <p className="text-[9px] text-zinc-500 mt-1">{label}</p>
                    </div>
                  ))}
                </div>

                {/* Progress bars */}
                <div className="space-y-2.5 mb-5">
                  {[
                    { label: 'الالتزام', val: kpis.punctuality, color: '#fb923c' },
                    { label: 'رضا العملاء', val: kpis.customerSatisfaction, color: '#a78bfa' },
                    { label: 'جودة العمل', val: kpis.qualityScore, color: '#34d399' },
                  ].map(({ label, val, color }) => (
                    <div key={label} className="flex items-center gap-3">
                      <span className="text-[10px] text-zinc-500 w-20 flex-shrink-0 text-right">{label}</span>
                      <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${val}%`, backgroundColor: color }} />
                      </div>
                      <span className="text-[10px] font-black w-9 text-left flex-shrink-0" style={{ color }}>{val}%</span>
                    </div>
                  ))}
                </div>

                <button
                  onClick={() => downloadPDF(`monthly-report-${employee.id}`, `Monthly-Report-${employee.name}-${selectedMonth}.pdf`)}
                  disabled={!!isGenerating}
                  className="w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all duration-200 hover:opacity-90 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: 'linear-gradient(135deg, #059669, #10b981)', color: '#000' }}
                >
                  {isGen(`monthly-report-${employee.id}`) ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                  {isGen(`monthly-report-${employee.id}`) ? 'جاري التوليد...' : 'تحميل التقرير · PDF'}
                </button>
              </div>
            </div>

            {/* Annual Professional Portfolio — 2 cols */}
            <div
              className="lg:col-span-2 relative overflow-hidden rounded-2xl border group transition-all duration-300 hover:shadow-2xl hover:-translate-y-0.5"
              style={{ background: 'linear-gradient(145deg, #18181b 0%, #060d1f 100%)', borderColor: '#60a5fa25' }}
            >
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                style={{ background: 'radial-gradient(ellipse at bottom left, #60a5fa10 0%, transparent 70%)' }} />
              <div className="h-0.5 w-full" style={{ background: 'linear-gradient(90deg, #3b82f6, transparent)' }} />
              <div className="p-6 flex flex-col h-full">
                <div className="flex items-start gap-3 mb-5">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: '#60a5fa18', border: '1px solid #60a5fa30' }}>
                    <TrendingUp size={17} className="text-blue-400" />
                  </div>
                  <div>
                    <p className="font-black text-white text-sm leading-tight">البورتفوليو السنوي</p>
                    <p className="text-[9px] font-bold uppercase tracking-widest text-blue-600">Annual Professional Portfolio</p>
                    <p className="text-[11px] text-zinc-500 mt-1">{employee.name} · {currentYear}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  {[
                    { label: 'رسائل السنة', val: annualStats.totalMessages.toLocaleString(), color: '#60a5fa' },
                    { label: 'إجمالي الجلسات', val: annualStats.daysWorked, color: '#34d399' },
                    { label: 'الأوسمة المحققة', val: badges.length, color: '#facc15' },
                    { label: 'متوسط الفاعلية', val: `${annualStats.avgEfficiency}%`, color: '#a78bfa' },
                  ].map(({ label, val, color }) => (
                    <div key={label} className="rounded-xl p-3 text-center border"
                      style={{ background: `${color}08`, borderColor: `${color}20` }}>
                      <p className="text-lg font-black leading-none mb-1" style={{ color }}>{val}</p>
                      <p className="text-[9px] text-zinc-500">{label}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl p-3 mb-4 flex items-center justify-between border" style={{ background: '#60a5fa06', borderColor: '#60a5fa20' }}>
                  <span className="text-[10px] text-zinc-500">التقييم السنوي العام</span>
                  <span className="text-sm font-black" style={{ color: kpis.ratingInfo.color }}>{kpis.ratingInfo.label}</span>
                </div>

                <button
                  onClick={() => downloadPDF(`annual-portfolio-${employee.id}`, `Portfolio-${employee.name}-${currentYear}.pdf`)}
                  disabled={!!isGenerating}
                  className="w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all duration-200 hover:opacity-90 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed mt-auto"
                  style={{ background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)', color: '#fff' }}
                >
                  {isGen(`annual-portfolio-${employee.id}`) ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                  {isGen(`annual-portfolio-${employee.id}`) ? 'جاري التوليد...' : 'تحميل البورتفوليو · PDF'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── Professional Certificates ── */}
        <div>
          <p className="text-[9px] font-black uppercase tracking-[3px] text-zinc-600 mb-4">الشهادات التقديرية · PROFESSIONAL CERTIFICATES</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {([
              {
                id: `cert-month-${employee.id}`,
                file: `Cert-EOM-${employee.name}-${selectedMonth}.pdf`,
                landscape: true,
                Icon: Crown,
                label: 'موظف الشهر',
                labelEn: 'Employee of the Month',
                desc: `أداء متميز في ${formatMonthAr(selectedMonth)} · ترتيب #${ranking.rank}`,
                color: '#d97706',
                bg: 'linear-gradient(145deg, #18181b, #1c1507)',
                emoji: '🏆',
              },
              {
                id: `cert-loyalty-${employee.id}`,
                file: `Cert-Loyalty-${employee.name}.pdf`,
                landscape: true,
                Icon: Heart,
                label: 'جائزة الولاء',
                labelEn: 'Loyalty Award',
                desc: `${annualStats.daysWorked} جلسة عمل متواصلة مع ${company.name}`,
                color: '#059669',
                bg: 'linear-gradient(145deg, #18181b, #071a10)',
                emoji: '💚',
              },
              {
                id: `cert-appreciation-${employee.id}`,
                file: `Cert-Appreciation-${employee.name}.pdf`,
                landscape: true,
                Icon: Medal,
                label: 'شهادة تقدير',
                labelEn: 'Certificate of Appreciation',
                desc: `فاعلية ${annualStats.avgEfficiency}% · إسهامات متميزة`,
                color: '#7c3aed',
                bg: 'linear-gradient(145deg, #18181b, #12071a)',
                emoji: '⭐',
              },
              {
                id: `cert-completion-${employee.id}`,
                file: `Cert-Completion-${employee.name}-${currentYear}.pdf`,
                landscape: true,
                Icon: CheckCircle2,
                label: 'شهادة إتمام',
                labelEn: 'Certificate of Completion',
                desc: `إتمام متطلبات الأداء لعام ${currentYear}`,
                color: '#1d4ed8',
                bg: 'linear-gradient(145deg, #18181b, #060d1a)',
                emoji: '🎓',
              },
            ] as const).map((cert) => (
              <div
                key={cert.id}
                className="relative overflow-hidden rounded-2xl border group transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
                style={{ background: cert.bg, borderColor: `${cert.color}25` }}
              >
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{ background: `radial-gradient(circle at top, ${cert.color}12 0%, transparent 70%)` }} />
                <div className="h-0.5 w-full" style={{ background: `linear-gradient(90deg, ${cert.color}, transparent)` }} />

                <div className="p-5">
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-11 h-11 rounded-2xl flex items-center justify-center"
                      style={{ background: `${cert.color}15`, border: `1px solid ${cert.color}30` }}>
                      <cert.Icon size={20} style={{ color: cert.color }} />
                    </div>
                    <span className="text-2xl leading-none">{cert.emoji}</span>
                  </div>

                  <p className="font-black text-white text-sm leading-tight mb-0.5">{cert.label}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wider mb-2" style={{ color: cert.color }}>{cert.labelEn}</p>
                  <p className="text-[10px] text-zinc-500 mb-4 leading-relaxed min-h-[2.5rem]">{cert.desc}</p>

                  <div className="flex items-center gap-1.5 mb-4 px-2 py-1.5 rounded-lg border w-fit"
                    style={{ background: `${cert.color}08`, borderColor: `${cert.color}20` }}>
                    <BadgeCheck size={10} style={{ color: cert.color }} />
                    <span className="text-[9px] font-bold font-mono" style={{ color: cert.color }}>
                      {cert.id.replace(`-${employee.id}`, '').toUpperCase()}
                    </span>
                  </div>

                  <button
                    onClick={() => downloadPDF(cert.id, cert.file, cert.landscape)}
                    disabled={!!isGenerating}
                    className="w-full py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all hover:opacity-90 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed border"
                    style={{ background: `${cert.color}18`, color: cert.color, borderColor: `${cert.color}30` }}
                  >
                    {isGen(cert.id) ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                    {isGen(cert.id) ? 'جاري التوليد...' : 'تحميل الشهادة · PDF'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ── Badges ── */}
      <div className="rounded-2xl border border-zinc-800 overflow-hidden" style={{ background: 'linear-gradient(145deg, #18181b 0%, #09090b 100%)' }}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #ca8a0420, #92400e10)', border: '1px solid #ca8a0430' }}>
              <Award size={18} className="text-yellow-500" />
            </div>
            <div>
              <h4 className="font-black text-white">الأوسمة المحققة</h4>
              <p className="text-xs text-zinc-500">Earned Badges · {badges.length} وسام</p>
            </div>
          </div>
          {badges.length > 0 && (
            <div className="px-3 py-1 rounded-full text-xs font-bold" style={{ background: '#ca8a0420', color: '#ca8a04', border: '1px solid #ca8a0430' }}>
              {badges.length} / 3 أوسمة
            </div>
          )}
        </div>
        <div className="p-6">
          {badges.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {badges.map(badge => (
                <div
                  key={badge.id}
                  className="relative overflow-hidden rounded-2xl border border-zinc-800 p-5 text-center group hover:border-yellow-500/30 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                  style={{ background: 'linear-gradient(145deg, #18181b, #09090b)' }}
                >
                  <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" style={{ background: 'radial-gradient(circle at center, #ca8a0410, transparent)' }} />
                  <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-4xl mb-3 border border-zinc-800 relative"
                    style={{ background: 'linear-gradient(145deg, #27272a, #18181b)' }}>
                    {badge.icon}
                    <div className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ background: 'radial-gradient(circle, #ca8a0420, transparent)', animation: 'none' }} />
                  </div>
                  <p className="font-black text-sm text-white mb-1">{badge.name}</p>
                  <p className="text-[10px] text-zinc-500">{badge.description}</p>
                  <div className="mt-2 flex items-center justify-center gap-1">
                    <BadgeCheck size={10} className="text-yellow-500" />
                    <span className="text-[9px] text-yellow-600 font-bold">{badge.dateEarned}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center rounded-2xl border border-dashed border-zinc-800">
              <div className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center mb-4 text-3xl" style={{ background: '#18181b' }}>🏅</div>
              <p className="text-zinc-500 text-sm font-bold">لم يتم تحقيق أوسمة بعد</p>
              <p className="text-zinc-600 text-xs mt-1">استمر في الأداء المميز لكسب الأوسمة!</p>
            </div>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════
          HIDDEN PDF TEMPLATES  (luxury redesign)
      ══════════════════════════════════════════ */}

      {/* ── 1. Monthly Report PDF ── */}
      <div
        id={`monthly-report-${employee.id}`}
        style={{ display: 'none', position: 'fixed', left: '-9999px', top: '0', width: '210mm', minHeight: '297mm', backgroundColor: '#fafafa', color: '#09090b', fontFamily: '"Segoe UI", Arial, sans-serif', padding: '0', direction: 'rtl' }}
      >
        {/* Outer decorative frame */}
        <div style={{ position: 'absolute', inset: '6px', border: '1px solid #d97706', pointerEvents: 'none', zIndex: 0 }} />

        {/* Gradient header */}
        <div style={{ background: 'linear-gradient(135deg, #92400e 0%, #b45309 40%, #d97706 100%)', padding: '28px 36px', color: '#fff', position: 'relative', zIndex: 1 }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: 'repeating-linear-gradient(45deg,rgba(255,255,255,0.04) 0,rgba(255,255,255,0.04) 1px,transparent 0,transparent 50%)', backgroundSize: '12px 12px' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
            <div>
              <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '4px', color: '#fde68a', marginBottom: '6px', textTransform: 'uppercase' }}>Monthly Performance Report · تقرير الأداء الشهري</div>
              <div style={{ fontSize: '28px', fontWeight: '900', letterSpacing: '-1px', color: '#fff' }}>{company.name}</div>
              <div style={{ fontSize: '13px', color: '#fcd34d', marginTop: '4px', fontWeight: '600' }}>{formatMonthAr(selectedMonth)} · {employee.name}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
              {company.logo
                ? <img src={company.logo} alt="logo" style={{ height: '52px', objectFit: 'contain', filter: 'brightness(0) invert(1)', opacity: 0.9 }} referrerPolicy="no-referrer" />
                : <div style={{ width: '52px', height: '52px', borderRadius: '12px', background: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>📊</div>
              }
              <div style={{ fontSize: '9px', color: '#fde68a', fontWeight: '700', letterSpacing: '2px' }}>OFFICIAL REPORT</div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '28px 36px', position: 'relative', zIndex: 1 }}>
          {/* Employee info + ranking row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '20px', marginBottom: '24px', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              {employee.profilePic
                ? <img src={employee.profilePic} alt={employee.name} style={{ width: '64px', height: '64px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #d97706' }} referrerPolicy="no-referrer" />
                : <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'linear-gradient(135deg,#b45309,#d97706)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px', fontWeight: '900', color: '#fff', border: '3px solid #d97706' }}>{employee.name.charAt(0)}</div>
              }
              <div>
                <div style={{ fontSize: '22px', fontWeight: '900', color: '#09090b' }}>{employee.name}</div>
                <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '3px' }}>معرف الموظف: {employee.id.slice(-8).toUpperCase()} · الفترة: {selectedMonth}</div>
                <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '2px' }}>تاريخ الانضمام: {employee.joinDate || 'غير محدد'} · {company.name}</div>
              </div>
            </div>
            <div style={{ textAlign: 'center', background: 'linear-gradient(135deg,#fffbeb,#fef3c7)', borderRadius: '16px', padding: '16px 24px', border: '2px solid #d97706' }}>
              <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '3px', color: '#b45309', marginBottom: '4px' }}>RANKING</div>
              <div style={{ fontSize: '44px', fontWeight: '900', color: '#78350f', lineHeight: '1' }}>#{ranking.rank}</div>
              <div style={{ fontSize: '10px', color: '#b45309', fontWeight: '700', marginTop: '4px' }}>من {ranking.total} موظف</div>
            </div>
          </div>

          {/* Divider */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg,#d97706,transparent)' }} />
            <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '3px', color: '#b45309' }}>مؤشرات الأداء الرئيسية</div>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(270deg,#d97706,transparent)' }} />
          </div>

          {/* 6 KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
            {[
              { label: 'عدد الجلسات', val: `${monthStats.daysWorked}`, unit: 'يوم', color: '#059669', bg: '#f0fdf4', border: '#bbf7d0' },
              { label: 'إجمالي الرسائل', val: monthStats.totalMessages.toLocaleString(), unit: '', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' },
              { label: 'إجمالي التعليقات', val: monthStats.totalComments.toLocaleString(), unit: '', color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
              { label: 'معدل الأخطاء', val: `${kpis.errorRate}`, unit: '/يوم', color: kpis.errorRate > 2 ? '#dc2626' : '#059669', bg: kpis.errorRate > 2 ? '#fef2f2' : '#f0fdf4', border: kpis.errorRate > 2 ? '#fecaca' : '#bbf7d0' },
              { label: 'رضا العملاء', val: `${kpis.customerSatisfaction}`, unit: '%', color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
              { label: 'الالتزام', val: `${kpis.punctuality}`, unit: '%', color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
            ].map(({ label, val, unit, color, bg, border }) => (
              <div key={label} style={{ background: bg, borderRadius: '12px', padding: '16px', textAlign: 'center', border: `1px solid ${border}` }}>
                <div style={{ fontSize: '9px', color: '#6b7280', fontWeight: '700', marginBottom: '6px', letterSpacing: '1px' }}>{label}</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color, lineHeight: '1' }}>{val}<span style={{ fontSize: '11px', fontWeight: '600' }}>{unit}</span></div>
              </div>
            ))}
          </div>

          {/* Efficiency + Quality */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
            <div style={{ background: '#f9fafb', borderRadius: '16px', padding: '20px', border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '2px', color: '#6b7280', marginBottom: '14px' }}>تحليل الفاعلية والسرعة</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '11px', color: '#374151' }}>متوسط الفاعلية</span>
                <span style={{ fontSize: '20px', fontWeight: '900', color: '#059669' }}>{monthStats.avgEfficiency}%</span>
              </div>
              <div style={{ height: '8px', background: '#e5e7eb', borderRadius: '99px', overflow: 'hidden', marginBottom: '14px' }}>
                <div style={{ width: `${Math.min(100, monthStats.avgEfficiency)}%`, height: '100%', background: 'linear-gradient(90deg,#059669,#10b981)', borderRadius: '99px' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#374151', marginBottom: '8px' }}>
                <span>متوسط السرعة</span>
                <span style={{ fontWeight: '700', color: '#2563eb' }}>{monthStats.avgSpeed} رسالة/د</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#374151' }}>
                <span>التقييم العام</span>
                <span style={{ fontWeight: '900', color: kpis.ratingInfo.color }}>{kpis.overallRating}/100 — {kpis.ratingInfo.label}</span>
              </div>
            </div>
            <div style={{ background: '#f9fafb', borderRadius: '16px', padding: '20px', border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '2px', color: '#6b7280', marginBottom: '14px' }}>تحليل الجودة والأخطاء</div>
              {[
                { label: 'أخطاء عادية', val: monthStats.mistakesCount.normal, color: '#2563eb' },
                { label: 'أخطاء متوسطة', val: monthStats.mistakesCount.average, color: '#d97706' },
                { label: 'أخطاء خطيرة', val: monthStats.mistakesCount.critical, color: '#dc2626' },
              ].map(({ label, val, color }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', fontSize: '11px' }}>
                  <span style={{ color: '#374151' }}>{label}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '60px', height: '5px', background: '#e5e7eb', borderRadius: '99px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, val * 20)}%`, height: '100%', background: color, borderRadius: '99px' }} />
                    </div>
                    <span style={{ fontWeight: '700', color, minWidth: '16px', textAlign: 'right' }}>{val}</span>
                  </div>
                </div>
              ))}
              <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '10px', marginTop: '4px', display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                <span style={{ fontWeight: '700', color: '#374151' }}>إجمالي الخصومات</span>
                <span style={{ fontWeight: '900', color: '#dc2626' }}>−{monthStats.totalDeductions}%</span>
              </div>
            </div>
          </div>

          {/* Score criteria bars */}
          {eomData && (
            <div style={{ background: '#fffbeb', borderRadius: '16px', padding: '20px', marginBottom: '24px', border: '1px solid #fde68a' }}>
              <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '2px', color: '#b45309', marginBottom: '14px' }}>تفصيل النقاط — لوحة الترتيب</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                {CRITERIA.map(c => {
                  const val = eomData.entry.scores[c.key];
                  const pct = Math.round((val / c.max) * 100);
                  return (
                    <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '10px', color: '#92400e', width: '48px', fontWeight: '700' }}>{c.label}</span>
                      <div style={{ flex: 1, height: '6px', background: '#fef3c7', borderRadius: '99px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: c.hex, borderRadius: '99px' }} />
                      </div>
                      <span style={{ fontSize: '11px', fontWeight: '900', color: c.hex, minWidth: '36px', textAlign: 'right' }}>{val}/{c.max}</span>
                    </div>
                  );
                })}
              </div>
              <div style={{ marginTop: '12px', textAlign: 'center', fontSize: '20px', fontWeight: '900', color: '#92400e' }}>
                المجموع: {eomData.entry.total}/100 · المركز #{eomData.entry.rank}
              </div>
            </div>
          )}

          {/* Signature row */}
          <div style={{ borderTop: '2px solid #e5e7eb', paddingTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div>
              <div style={{ fontSize: '9px', fontWeight: '700', color: '#9ca3af', letterSpacing: '1px' }}>ISSUED ON</div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: '#374151', marginTop: '2px' }}>{format(new Date(), 'yyyy/MM/dd HH:mm')}</div>
              <div style={{ fontSize: '10px', color: '#9ca3af', marginTop: '2px', fontFamily: 'monospace' }}>ID: RPT-{certId.slice(-10)}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '2px', color: '#6b7280', marginBottom: '8px' }}>توقيع المسؤول</div>
              <div style={{ fontSize: '26px', fontFamily: 'Georgia, serif', fontStyle: 'italic', color: '#9ca3af' }}>{company.managerName || 'المدير'}</div>
              <div style={{ width: '160px', height: '2px', background: '#374151', margin: '6px auto 4px' }} />
              <div style={{ fontSize: '11px', fontWeight: '900', color: '#111827' }}>{company.managerName}</div>
              <div style={{ fontSize: '9px', fontWeight: '700', color: '#9ca3af', letterSpacing: '1px' }}>GENERAL MANAGER</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
              <CertVerifyBlock certId={certId} color="#d97706" />
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#9ca3af', letterSpacing: '1px' }}>SCAN TO VERIFY</div>
            </div>
          </div>
        </div>

        {/* Gold footer bar */}
        <div style={{ background: 'linear-gradient(135deg, #92400e, #d97706)', height: '8px' }} />
      </div>

      {/* ── 2. Annual Portfolio PDF ── */}
      <div
        id={`annual-portfolio-${employee.id}`}
        style={{ display: 'none', position: 'fixed', left: '-9999px', top: '0', width: '210mm', minHeight: '297mm', backgroundColor: '#08090a', color: '#ffffff', fontFamily: '"Segoe UI", Arial, sans-serif', padding: '0', direction: 'rtl' }}
      >
        {/* Top accent bars */}
        <div style={{ height: '6px', background: 'linear-gradient(90deg, #10b981, #059669, #047857)' }} />
        <div style={{ height: '2px', background: 'linear-gradient(90deg, #34d399, transparent)' }} />

        {/* Header */}
        <div style={{ padding: '36px 40px 28px', position: 'relative' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: 'radial-gradient(circle at 80% 20%, #10b98112 0%, transparent 60%)', pointerEvents: 'none' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '5px', color: '#10b981', marginBottom: '8px' }}>PROFESSIONAL PORTFOLIO · {currentYear}</div>
              <div style={{ fontSize: '34px', fontWeight: '900', letterSpacing: '-1px', color: '#ffffff', lineHeight: '1.1' }}>{employee.name}</div>
              <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '8px', display: 'flex', gap: '20px' }}>
                <span>📅 {employee.joinDate ? `انضم: ${employee.joinDate}` : 'تاريخ الانضمام غير محدد'}</span>
                <span>🏢 {company.name}</span>
                <span>🆔 {employee.id.slice(-8).toUpperCase()}</span>
              </div>
            </div>
            {company.logo
              ? <img src={company.logo} alt="logo" style={{ height: '60px', objectFit: 'contain', filter: 'brightness(0) invert(1)', opacity: 0.7 }} referrerPolicy="no-referrer" />
              : <div style={{ width: '60px', height: '60px', borderRadius: '12px', background: '#10b98120', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px', border: '1px solid #10b98130' }}>🌿</div>
            }
          </div>
        </div>

        {/* Annual stats row */}
        <div style={{ padding: '0 40px 28px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
            {[
              { label: 'إجمالي الرسائل', val: annualStats.totalMessages.toLocaleString(), color: '#10b981', icon: '💬' },
              { label: 'إجمالي التعليقات', val: annualStats.totalComments.toLocaleString(), color: '#60a5fa', icon: '📝' },
              { label: 'متوسط الفاعلية', val: `${annualStats.avgEfficiency}%`, color: '#a78bfa', icon: '⚡' },
              { label: 'الأوسمة المحققة', val: `${badges.length}`, color: '#fb923c', icon: '🏅' },
            ].map(({ label, val, color, icon }) => (
              <div key={label} style={{ background: '#111213', borderRadius: '14px', padding: '16px', textAlign: 'center', border: `1px solid ${color}25` }}>
                <div style={{ fontSize: '18px', marginBottom: '6px' }}>{icon}</div>
                <div style={{ fontSize: '8px', color: '#6b7280', fontWeight: '700', letterSpacing: '1px', marginBottom: '4px' }}>{label}</div>
                <div style={{ fontSize: '20px', fontWeight: '900', color }}>{val}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div style={{ margin: '0 40px 24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg,#10b981,transparent)' }} />
          <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '3px', color: '#10b981' }}>PERFORMANCE ANALYSIS</div>
          <div style={{ flex: 1, height: '1px', background: 'linear-gradient(270deg,#10b981,transparent)' }} />
        </div>

        {/* Main two-column grid */}
        <div style={{ padding: '0 40px 28px', display: 'grid', gridTemplateColumns: '5fr 7fr', gap: '20px' }}>
          {/* Left column */}
          <div>
            {employee.profilePic && (
              <div style={{ marginBottom: '16px' }}>
                <img src={employee.profilePic} alt={employee.name}
                  style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: '16px', border: '2px solid #10b98130' }}
                  referrerPolicy="no-referrer" />
              </div>
            )}

            {/* Sessions + deductions mini stats */}
            <div style={{ background: '#111213', borderRadius: '14px', padding: '16px', border: '1px solid #1f2937', marginBottom: '14px' }}>
              <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '2px', color: '#10b981', marginBottom: '12px' }}>WORK OVERVIEW</div>
              {[
                { label: 'الجلسات الكلية', val: annualStats.daysWorked, color: '#10b981' },
                { label: 'الرسائل', val: annualStats.totalMessages.toLocaleString(), color: '#60a5fa' },
                { label: 'التعليقات', val: annualStats.totalComments.toLocaleString(), color: '#a78bfa' },
                { label: 'متوسط السرعة', val: `${annualStats.avgSpeed} م/د`, color: '#fb923c' },
                { label: 'إجمالي الخصومات', val: `−${annualStats.totalDeductions}%`, color: '#f87171' },
              ].map(({ label, val, color }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '10px' }}>
                  <span style={{ color: '#9ca3af' }}>{label}</span>
                  <span style={{ fontWeight: '700', color }}>{val}</span>
                </div>
              ))}
            </div>

            {/* Badges */}
            {badges.length > 0 && (
              <div style={{ background: '#111213', borderRadius: '14px', padding: '16px', border: '1px solid #1f2937' }}>
                <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '2px', color: '#fb923c', marginBottom: '12px' }}>EARNED BADGES</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {badges.map(b => (
                    <div key={b.id} style={{ background: '#0a0b0c', borderRadius: '10px', padding: '10px', textAlign: 'center', border: '1px solid #1f2937' }}>
                      <div style={{ fontSize: '22px', marginBottom: '4px' }}>{b.icon}</div>
                      <div style={{ fontSize: '7px', fontWeight: '700', color: '#9ca3af', lineHeight: '1.3' }}>{b.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column */}
          <div>
            {/* Annual summary prose */}
            <div style={{ background: '#111213', borderRadius: '16px', padding: '20px', border: '1px solid #1f2937', marginBottom: '16px' }}>
              <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '2px', color: '#10b981', marginBottom: '12px' }}>ANNUAL SUMMARY</div>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#e5e7eb', lineHeight: '1.8', marginBottom: '12px' }}>
                "{employee.name} أتمّ{' '}
                <span style={{ color: '#10b981' }}>{annualStats.totalMessages.toLocaleString()}</span>{' '}
                رسالة و{' '}
                <span style={{ color: '#60a5fa' }}>{annualStats.totalComments.toLocaleString()}</span>{' '}
                تعليقًا في {currentYear} بمتوسط فاعلية{' '}
                <span style={{ color: '#a78bfa' }}>{annualStats.avgEfficiency}%</span>."
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                <div style={{ flex: 1, background: '#0a0b0c', borderRadius: '10px', padding: '10px', textAlign: 'center', border: '1px solid #1f2937' }}>
                  <div style={{ fontSize: '16px', fontWeight: '900', color: kpis.ratingInfo.color }}>{kpis.ratingInfo.label}</div>
                  <div style={{ fontSize: '7px', color: '#6b7280', fontWeight: '700' }}>التقييم الإجمالي</div>
                </div>
                <div style={{ flex: 1, background: '#0a0b0c', borderRadius: '10px', padding: '10px', textAlign: 'center', border: '1px solid #1f2937' }}>
                  <div style={{ fontSize: '16px', fontWeight: '900', color: '#10b981' }}>{kpis.overallRating}</div>
                  <div style={{ fontSize: '7px', color: '#6b7280', fontWeight: '700' }}>النقاط الكلية / 100</div>
                </div>
              </div>
            </div>

            {/* Performance metric bars */}
            <div style={{ background: '#111213', borderRadius: '16px', padding: '20px', border: '1px solid #1f2937', marginBottom: '16px' }}>
              <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '2px', color: '#10b981', marginBottom: '14px' }}>PERFORMANCE METRICS</div>
              {[
                { label: 'الفاعلية', val: annualStats.avgEfficiency, color: '#10b981' },
                { label: 'جودة العمل', val: Math.max(0, 100 - annualStats.totalDeductions), color: '#60a5fa' },
                { label: 'السرعة (×10)', val: Math.min(100, Math.round(annualStats.avgSpeed * 10)), color: '#a78bfa' },
                { label: 'الالتزام', val: kpis.punctuality, color: '#fb923c' },
                { label: 'رضا العملاء', val: kpis.customerSatisfaction, color: '#f9a8d4' },
              ].map(({ label, val, color }) => (
                <div key={label} style={{ marginBottom: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', marginBottom: '4px' }}>
                    <span style={{ color: '#9ca3af' }}>{label}</span>
                    <span style={{ color, fontWeight: '700' }}>{val}%</span>
                  </div>
                  <div style={{ height: '6px', background: '#1f2937', borderRadius: '99px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(100, val)}%`, height: '100%', background: color, borderRadius: '99px' }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Branch distribution */}
            {Object.keys(annualStats.branchDistribution).length > 0 && (
              <div style={{ background: '#111213', borderRadius: '16px', padding: '20px', border: '1px solid #1f2937' }}>
                <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '2px', color: '#10b981', marginBottom: '12px' }}>BRANCH EXPERTISE</div>
                {Object.entries(annualStats.branchDistribution).slice(0, 4).map(([name, hours]) => (
                  <div key={name} style={{ marginBottom: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', marginBottom: '3px' }}>
                      <span style={{ color: '#9ca3af' }}>{name}</span>
                      <span style={{ color: '#10b981', fontWeight: '700' }}>{hours as number}h</span>
                    </div>
                    <div style={{ height: '4px', background: '#1f2937', borderRadius: '99px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, ((hours as number) / 200) * 100)}%`, height: '100%', background: '#10b981', borderRadius: '99px' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={{ margin: '0 40px', borderTop: '1px solid #1f2937', paddingTop: '20px', paddingBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
            <CertVerifyBlock certId={`PORT-${certId}`} color="#10b981" />
            <div>
              <div style={{ fontSize: '9px', fontWeight: '700', color: '#6b7280', letterSpacing: '1px' }}>VERIFIED PORTFOLIO</div>
              <div style={{ fontSize: '8px', color: '#4b5563', marginTop: '2px', fontFamily: 'monospace' }}>PORT-{employee.id.slice(-12).toUpperCase()}</div>
              <div style={{ fontSize: '8px', color: '#4b5563' }}>Generated: {format(new Date(), 'yyyy/MM/dd')}</div>
            </div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '2px', color: '#6b7280', marginBottom: '8px' }}>توقيع المسؤول</div>
            <div style={{ fontSize: '24px', fontFamily: 'Georgia, serif', fontStyle: 'italic', color: '#4b5563' }}>{company.managerName || 'المدير'}</div>
            <div style={{ width: '160px', height: '1px', background: '#374151', margin: '6px auto 4px' }} />
            <div style={{ fontSize: '11px', fontWeight: '900', color: '#d1d5db' }}>{company.managerName}</div>
            <div style={{ fontSize: '8px', fontWeight: '700', color: '#6b7280', letterSpacing: '1px' }}>GENERAL MANAGER</div>
          </div>
        </div>

        {/* Bottom accent */}
        <div style={{ height: '2px', background: 'linear-gradient(90deg, transparent, #10b981)' }} />
        <div style={{ height: '6px', background: 'linear-gradient(90deg, #047857, #059669, #10b981)' }} />
      </div>

      {/* ══════════════════════════════
          LUXURY CERTIFICATE TEMPLATES  v2
      ══════════════════════════════ */}

      {/* ── 3. Certificate: Employee of the Month (GOLD) ── */}
      <div
        id={`cert-month-${employee.id}`}
        style={{ display: 'none', position: 'fixed', left: '-9999px', top: '0', width: '297mm', height: '210mm', backgroundColor: '#fffef5', fontFamily: '"Segoe UI", Arial, sans-serif', padding: '0', overflow: 'hidden', direction: 'rtl' }}
      >
        {/* ═══ BORDER SYSTEM ═══ */}
        <div style={{ position: 'absolute', inset: '7px',  border: '3px solid #c8973d', zIndex: 2, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', inset: '15px', border: '1px solid #e8c76d', zIndex: 2, pointerEvents: 'none' }} />

        {/* ═══ CORNER L-SHAPES ═══ */}
        <div style={{ position: 'absolute', top: '19px', right: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #9a7030', borderRight: '2.5px solid #9a7030', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', left: '-4px', width: '8px', height: '8px', background: '#c8973d', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', top: '19px', left: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #9a7030', borderLeft: '2.5px solid #9a7030', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', width: '8px', height: '8px', background: '#c8973d', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', right: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #9a7030', borderRight: '2.5px solid #9a7030', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', left: '-4px', width: '8px', height: '8px', background: '#c8973d', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', left: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #9a7030', borderLeft: '2.5px solid #9a7030', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', right: '-4px', width: '8px', height: '8px', background: '#c8973d', transform: 'rotate(45deg)' }} />
        </div>

        {/* ═══ CORNER OUTER DIAMONDS ═══ */}
        <div style={{ position: 'absolute', top:    '9px', right:  '9px', width: '7px', height: '7px', background: '#c8973d', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', top:    '9px', left:   '9px', width: '7px', height: '7px', background: '#c8973d', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', right:  '9px', width: '7px', height: '7px', background: '#c8973d', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', left:   '9px', width: '7px', height: '7px', background: '#c8973d', transform: 'rotate(45deg)', zIndex: 3 }} />

        {/* ═══ BACKGROUND TEXTURE ═══ */}
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(#c8973d0c 1.5px, transparent 1.5px)', backgroundSize: '22px 22px', zIndex: 0 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 70% 60% at 50% 50%, rgba(255,254,245,0) 0%, rgba(200,151,61,0.06) 100%)', zIndex: 0 }} />

        {/* ═══ LUXURY CONTENT LAYOUT ═══ */}
        <div style={{ position: 'relative', zIndex: 5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '26px 46px 24px' }}>

          {/* GROUP 1 — Company header */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {company.logo
                ? <img src={company.logo} alt="logo" style={{ height: '48px', objectFit: 'contain' }} referrerPolicy="no-referrer" />
                : <div style={{ width: '48px', height: '48px', background: 'linear-gradient(135deg,#c8973d,#e8b84b)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>🏆</div>
              }
              <div>
                <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '4px', color: '#c8973d', marginBottom: '2px' }}>MODEDITOR · نظام المديريتور</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color: '#3d2b00', letterSpacing: '-0.5px', lineHeight: '1.1' }}>{company.name}</div>
              </div>
            </div>
            <div style={{ border: '1.5px solid #c8973d', borderRadius: '6px', padding: '5px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#9a7030' }}>OFFICIAL</div>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#9a7030' }}>DOCUMENT</div>
            </div>
          </div>
          {/* Ornamental rule below header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg,transparent,#c8973d,#e8c76d,#c8973d,transparent)' }} />
            <span style={{ color: '#c8973d', fontSize: '12px' }}>◆</span>
            <span style={{ color: '#e8c76d', fontSize: '8px' }}>◆</span>
            <span style={{ color: '#c8973d', fontSize: '12px' }}>◆</span>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(270deg,transparent,#c8973d,#e8c76d,#c8973d,transparent)' }} />
          </div>

          {/* GROUP 2 — Certificate title */}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '5px', color: '#9a7030', marginBottom: '6px' }}>شَهادَةُ تَمَيُّزٍ رَسمِيَّة · CERTIFICATE OF EXCELLENCE</div>
            <div style={{ fontSize: '52px', fontWeight: '900', color: '#c8973d', lineHeight: '1', letterSpacing: '-1px' }}>مُوَظَّف الشَّهر</div>
            <div style={{ fontSize: '14px', fontWeight: '700', letterSpacing: '8px', color: '#3d2b00', marginTop: '4px' }}>EMPLOYEE OF THE MONTH</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center', marginTop: '10px' }}>
              <div style={{ width: '52px', height: '1px', background: '#c8973d' }} />
              <span style={{ color: '#c8973d', fontSize: '8px' }}>◆</span>
              <span style={{ color: '#e8c76d', fontSize: '16px' }}>◆</span>
              <span style={{ color: '#c8973d', fontSize: '8px' }}>◆</span>
              <div style={{ width: '52px', height: '1px', background: '#c8973d' }} />
            </div>
          </div>

          {/* GROUP 3 — Employee name (hero) */}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '11px', color: '#6b5020', fontStyle: 'italic', letterSpacing: '0.5px', marginBottom: '8px' }}>يُسعد إدارة {company.name} تكريم الموظف المتميز</div>
            <div style={{ display: 'inline-block' }}>
              <div style={{ fontSize: '64px', fontWeight: '900', color: '#3d2b00', lineHeight: '1', letterSpacing: '-1px' }}>{employee.name}</div>
              <div style={{ height: '3px', background: 'linear-gradient(90deg,transparent,#c8973d,#f0c060,#c8973d,transparent)', marginTop: '7px', borderRadius: '99px' }} />
            </div>
            <div style={{ fontSize: '12px', color: '#5a4010', lineHeight: '1.8', maxWidth: '500px', margin: '10px auto 0', fontWeight: '500' }}>
              تقديرًا لأدائه المتميز خلال <strong style={{ color: '#c8973d' }}>{formatMonthAr(selectedMonth)}</strong>،
              حيث أنجز <strong style={{ color: '#3d2b00' }}>{monthStats.daysWorked}</strong> جلسة بفاعلية{' '}
              <strong style={{ color: '#c8973d' }}>{monthStats.avgEfficiency}%</strong> وحلّ في المركز{' '}
              <strong style={{ color: '#c8973d' }}>#{ranking.rank}</strong> من {ranking.total} موظف.
            </div>
          </div>

          {/* GROUP 4 — Stats row */}
          <div style={{ display: 'flex', gap: '12px' }}>
            {[
              { label: 'عدد الجلسات',    val: `${monthStats.daysWorked}`,                   unit: 'جلسة' },
              { label: 'إجمالي الرسائل', val: monthStats.totalMessages.toLocaleString(),     unit: 'رسالة' },
              { label: 'معدل الفاعلية',  val: `${monthStats.avgEfficiency}%`,               unit: '' },
              { label: 'الترتيب النهائي', val: `#${ranking.rank}`,                          unit: `/ ${ranking.total}` },
            ].map(({ label, val, unit }) => (
              <div key={label} style={{ flex: 1, textAlign: 'center', padding: '12px 8px', border: '1.5px solid #e8c76d', borderRadius: '12px', background: 'linear-gradient(160deg,#fffef0,#fef9e5)', boxShadow: '0 2px 10px rgba(200,151,61,0.12),inset 0 1px 0 rgba(255,255,255,0.9)' }}>
                <div style={{ fontSize: '30px', fontWeight: '900', color: '#c8973d', lineHeight: '1', marginBottom: '3px' }}>{val}</div>
                <div style={{ fontSize: '8.5px', color: '#9a7030', fontWeight: '600', marginBottom: '2px' }}>{unit}</div>
                <div style={{ fontSize: '8px', color: '#6b5020' }}>{label}</div>
                <div style={{ width: '24px', height: '1px', background: '#e8c76d', margin: '6px auto 0' }} />
              </div>
            ))}
          </div>

          {/* GROUP 5 — Footer: date | seal+sig | QR */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            {/* Date */}
            <div style={{ textAlign: 'center', minWidth: '110px' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2px', color: '#9a7030', marginBottom: '5px' }}>DATE · التاريخ</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: '#3d2b00', lineHeight: '1.2' }}>{format(new Date(), 'yyyy/MM/dd')}</div>
              <div style={{ fontSize: '10px', color: '#6b5020', marginTop: '2px' }}>{format(new Date(), 'MMMM yyyy')}</div>
            </div>
            {/* Seal + Signature */}
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '96px', height: '96px', borderRadius: '50%', border: '3px solid #c8973d', boxShadow: '0 0 0 4px #f8f0d2,0 0 0 7px #c8973d,0 0 0 10px #fffef5,0 4px 18px rgba(200,151,61,0.4)', background: 'linear-gradient(145deg,#e8b84b,#d4a436,#9a7030)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px', color: '#fff' }}>
                <div style={{ fontSize: '26px', lineHeight: '1', marginBottom: '2px' }}>🏆</div>
                <div style={{ fontSize: '6px', fontWeight: '800', letterSpacing: '0.5px', lineHeight: '1.4', textAlign: 'center', maxWidth: '70px' }}>{company.name.slice(0, 14)}</div>
                <div style={{ fontSize: '5px', letterSpacing: '2px', color: 'rgba(255,255,255,0.75)', marginTop: '1px' }}>OFFICIAL</div>
              </div>
              <div style={{ fontSize: '22px', fontFamily: 'Georgia,serif', fontStyle: 'italic', color: '#9a7030', lineHeight: '1.2' }}>{company.managerName || 'المدير'}</div>
              <div style={{ width: '150px', height: '1.5px', background: 'linear-gradient(90deg,transparent,#c8973d,transparent)', margin: '5px auto' }} />
              <div style={{ fontSize: '11px', fontWeight: '900', color: '#3d2b00' }}>{company.managerName}</div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#9a7030', letterSpacing: '1.5px', marginTop: '2px' }}>GENERAL MANAGER</div>
            </div>
            {/* QR + ID */}
            <div style={{ textAlign: 'center', minWidth: '110px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
              <div style={{ border: '1.5px solid #e8c76d', borderRadius: '8px', padding: '5px', background: 'rgba(255,254,245,0.95)', display: 'inline-block' }}>
                <CertVerifyBlock certId={`EOM-${certId}`} color="#c8973d" />
              </div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#9a7030', letterSpacing: '1px' }}>DIGITAL VERIFICATION</div>
              <div style={{ fontFamily: 'monospace', fontSize: '8.5px', color: '#3d2b00', fontWeight: '700', background: '#fef9e5', padding: '3px 8px', borderRadius: '4px', border: '1px solid #e8c76d', letterSpacing: '0.5px' }}>EOM-{certId.slice(-10)}</div>
            </div>
          </div>

        </div>
      </div>

      {/* ── 4. Certificate: Loyalty Award (EMERALD) ── */}
      <div
        id={`cert-loyalty-${employee.id}`}
        style={{ display: 'none', position: 'fixed', left: '-9999px', top: '0', width: '297mm', height: '210mm', backgroundColor: '#f0fdf9', fontFamily: '"Segoe UI", Arial, sans-serif', padding: '0', overflow: 'hidden', direction: 'rtl' }}
      >
        {/* Border */}
        <div style={{ position: 'absolute', inset: '7px',  border: '3px solid #1a7a52', zIndex: 2, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', inset: '15px', border: '1px solid #6ee7b7', zIndex: 2, pointerEvents: 'none' }} />
        {/* Corner L-shapes */}
        <div style={{ position: 'absolute', top: '19px', right: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #0f5c3a', borderRight: '2.5px solid #0f5c3a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', left: '-4px', width: '8px', height: '8px', background: '#1a7a52', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', top: '19px', left: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #0f5c3a', borderLeft: '2.5px solid #0f5c3a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', width: '8px', height: '8px', background: '#1a7a52', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', right: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #0f5c3a', borderRight: '2.5px solid #0f5c3a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', left: '-4px', width: '8px', height: '8px', background: '#1a7a52', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', left: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #0f5c3a', borderLeft: '2.5px solid #0f5c3a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', right: '-4px', width: '8px', height: '8px', background: '#1a7a52', transform: 'rotate(45deg)' }} />
        </div>
        {/* Corner diamonds */}
        <div style={{ position: 'absolute', top:    '9px', right:  '9px', width: '7px', height: '7px', background: '#1a7a52', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', top:    '9px', left:   '9px', width: '7px', height: '7px', background: '#1a7a52', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', right:  '9px', width: '7px', height: '7px', background: '#1a7a52', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', left:   '9px', width: '7px', height: '7px', background: '#1a7a52', transform: 'rotate(45deg)', zIndex: 3 }} />
        {/* Texture */}
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(#1a7a520c 1.5px,transparent 1.5px)', backgroundSize: '22px 22px', zIndex: 0 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 70% 60% at 50% 50%,rgba(240,253,249,0) 0%,rgba(26,122,82,0.05) 100%)', zIndex: 0 }} />
        <div style={{ position: 'absolute', top: 0, right: 0, width: '200px', height: '200px', background: 'linear-gradient(135deg,rgba(209,250,229,0.4),transparent)', zIndex: 0 }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, width: '200px', height: '200px', background: 'linear-gradient(315deg,rgba(209,250,229,0.4),transparent)', zIndex: 0 }} />

        <div style={{ position: 'relative', zIndex: 5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '26px 46px 24px' }}>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {company.logo
                ? <img src={company.logo} alt="logo" style={{ height: '48px', objectFit: 'contain', filter: 'hue-rotate(120deg) saturate(1.1)' }} referrerPolicy="no-referrer" />
                : <div style={{ width: '48px', height: '48px', background: 'linear-gradient(135deg,#1a7a52,#34d399)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>🌿</div>
              }
              <div>
                <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '4px', color: '#1a7a52', marginBottom: '2px' }}>MODEDITOR · نظام المديريتور</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color: '#0a3020', letterSpacing: '-0.5px', lineHeight: '1.1' }}>{company.name}</div>
              </div>
            </div>
            <div style={{ border: '1.5px solid #1a7a52', borderRadius: '6px', padding: '5px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#0f5c3a' }}>OFFICIAL</div>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#0f5c3a' }}>DOCUMENT</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg,transparent,#1a7a52,#6ee7b7,#1a7a52,transparent)' }} />
            <span style={{ color: '#1a7a52', fontSize: '12px' }}>◆</span>
            <span style={{ color: '#6ee7b7', fontSize: '8px' }}>◆</span>
            <span style={{ color: '#1a7a52', fontSize: '12px' }}>◆</span>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(270deg,transparent,#1a7a52,#6ee7b7,#1a7a52,transparent)' }} />
          </div>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '5px', color: '#0f5c3a', marginBottom: '6px' }}>وَفَاءٌ وَعَطَاء · LOYALTY & DEDICATION</div>
            <div style={{ fontSize: '52px', fontWeight: '900', color: '#1a7a52', lineHeight: '1', letterSpacing: '-1px' }}>جَائِزَة الوَفَاء</div>
            <div style={{ fontSize: '14px', fontWeight: '700', letterSpacing: '8px', color: '#0a3020', marginTop: '4px' }}>LOYALTY AWARD CERTIFICATE</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center', marginTop: '10px' }}>
              <div style={{ width: '52px', height: '1px', background: '#1a7a52' }} />
              <span style={{ color: '#1a7a52', fontSize: '8px' }}>◆</span>
              <span style={{ color: '#6ee7b7', fontSize: '16px' }}>◆</span>
              <span style={{ color: '#1a7a52', fontSize: '8px' }}>◆</span>
              <div style={{ width: '52px', height: '1px', background: '#1a7a52' }} />
            </div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '11px', color: '#0f5c3a', fontStyle: 'italic', letterSpacing: '0.5px', marginBottom: '8px' }}>تُكرّم إدارة {company.name} الموظف المخلص</div>
            <div style={{ display: 'inline-block' }}>
              <div style={{ fontSize: '64px', fontWeight: '900', color: '#0a3020', lineHeight: '1', letterSpacing: '-1px' }}>{employee.name}</div>
              <div style={{ height: '3px', background: 'linear-gradient(90deg,transparent,#1a7a52,#34d399,#1a7a52,transparent)', marginTop: '7px', borderRadius: '99px' }} />
            </div>
            <div style={{ fontSize: '12px', color: '#1a4d31', lineHeight: '1.8', maxWidth: '500px', margin: '10px auto 0', fontWeight: '500' }}>
              وفاءً لالتزامه الاستثنائي ومواظبته الدؤوبة خلال {currentYear}،
              إذ أتمّ <strong style={{ color: '#0a3020' }}>{annualStats.daysWorked}</strong> جلسة عمل بفاعلية{' '}
              <strong style={{ color: '#1a7a52' }}>{annualStats.avgEfficiency}%</strong>، مؤكدًا إخلاصه لفريق{' '}
              <strong style={{ color: '#1a7a52' }}>{company.name}</strong>.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            {[
              { label: 'سنوات الخدمة', val: `${currentYear}`,                                  unit: '' },
              { label: 'إجمالي الجلسات', val: `${annualStats.daysWorked}`,                     unit: 'جلسة' },
              { label: 'الرسائل المُنجزة', val: annualStats.totalMessages.toLocaleString(),    unit: 'رسالة' },
              { label: 'معدل الفاعلية',   val: `${annualStats.avgEfficiency}%`,               unit: '' },
            ].map(({ label, val, unit }) => (
              <div key={label} style={{ flex: 1, textAlign: 'center', padding: '12px 8px', border: '1.5px solid #6ee7b7', borderRadius: '12px', background: 'linear-gradient(160deg,#f0fdf8,#dcfce7)', boxShadow: '0 2px 10px rgba(26,122,82,0.1),inset 0 1px 0 rgba(255,255,255,0.9)' }}>
                <div style={{ fontSize: '30px', fontWeight: '900', color: '#1a7a52', lineHeight: '1', marginBottom: '3px' }}>{val}</div>
                <div style={{ fontSize: '8.5px', color: '#0f5c3a', fontWeight: '600', marginBottom: '2px' }}>{unit}</div>
                <div style={{ fontSize: '8px', color: '#166534' }}>{label}</div>
                <div style={{ width: '24px', height: '1px', background: '#6ee7b7', margin: '6px auto 0' }} />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div style={{ textAlign: 'center', minWidth: '110px' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2px', color: '#0f5c3a', marginBottom: '5px' }}>DATE · التاريخ</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: '#0a3020', lineHeight: '1.2' }}>{format(new Date(), 'yyyy/MM/dd')}</div>
              <div style={{ fontSize: '10px', color: '#166534', marginTop: '2px' }}>{format(new Date(), 'MMMM yyyy')}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '96px', height: '96px', borderRadius: '50%', border: '3px solid #1a7a52', boxShadow: '0 0 0 4px #d1fae5,0 0 0 7px #1a7a52,0 0 0 10px #f0fdf9,0 4px 18px rgba(26,122,82,0.4)', background: 'linear-gradient(145deg,#34d399,#1a7a52,#0f5c3a)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px', color: '#fff' }}>
                <div style={{ fontSize: '26px', lineHeight: '1', marginBottom: '2px' }}>🌿</div>
                <div style={{ fontSize: '6px', fontWeight: '800', letterSpacing: '0.5px', lineHeight: '1.4', textAlign: 'center', maxWidth: '70px' }}>{company.name.slice(0, 14)}</div>
                <div style={{ fontSize: '5px', letterSpacing: '2px', color: 'rgba(255,255,255,0.75)', marginTop: '1px' }}>OFFICIAL</div>
              </div>
              <div style={{ fontSize: '22px', fontFamily: 'Georgia,serif', fontStyle: 'italic', color: '#0f5c3a', lineHeight: '1.2' }}>{company.managerName || 'المدير'}</div>
              <div style={{ width: '150px', height: '1.5px', background: 'linear-gradient(90deg,transparent,#1a7a52,transparent)', margin: '5px auto' }} />
              <div style={{ fontSize: '11px', fontWeight: '900', color: '#0a3020' }}>{company.managerName}</div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#0f5c3a', letterSpacing: '1.5px', marginTop: '2px' }}>GENERAL MANAGER</div>
            </div>
            <div style={{ textAlign: 'center', minWidth: '110px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
              <div style={{ border: '1.5px solid #6ee7b7', borderRadius: '8px', padding: '5px', background: 'rgba(240,253,249,0.95)', display: 'inline-block' }}>
                <CertVerifyBlock certId={`LOY-${certId}`} color="#1a7a52" />
              </div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#0f5c3a', letterSpacing: '1px' }}>DIGITAL VERIFICATION</div>
              <div style={{ fontFamily: 'monospace', fontSize: '8.5px', color: '#0a3020', fontWeight: '700', background: '#dcfce7', padding: '3px 8px', borderRadius: '4px', border: '1px solid #6ee7b7', letterSpacing: '0.5px' }}>LOY-{certId.slice(-10)}</div>
            </div>
          </div>

        </div>
      </div>

      {/* ── 5. Certificate: Appreciation (ROYAL PURPLE) ── */}
      <div
        id={`cert-appreciation-${employee.id}`}
        style={{ display: 'none', position: 'fixed', left: '-9999px', top: '0', width: '297mm', height: '210mm', backgroundColor: '#faf5ff', fontFamily: '"Segoe UI", Arial, sans-serif', padding: '0', overflow: 'hidden', direction: 'rtl' }}
      >
        <div style={{ position: 'absolute', inset: '7px',  border: '3px solid #6d28d9', zIndex: 2, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', inset: '15px', border: '1px solid #c4b5fd', zIndex: 2, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', top: '19px', right: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #4c1d95', borderRight: '2.5px solid #4c1d95', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', left: '-4px', width: '8px', height: '8px', background: '#6d28d9', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', top: '19px', left: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #4c1d95', borderLeft: '2.5px solid #4c1d95', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', width: '8px', height: '8px', background: '#6d28d9', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', right: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #4c1d95', borderRight: '2.5px solid #4c1d95', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', left: '-4px', width: '8px', height: '8px', background: '#6d28d9', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', left: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #4c1d95', borderLeft: '2.5px solid #4c1d95', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', right: '-4px', width: '8px', height: '8px', background: '#6d28d9', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', top:    '9px', right:  '9px', width: '7px', height: '7px', background: '#6d28d9', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', top:    '9px', left:   '9px', width: '7px', height: '7px', background: '#6d28d9', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', right:  '9px', width: '7px', height: '7px', background: '#6d28d9', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', left:   '9px', width: '7px', height: '7px', background: '#6d28d9', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(#6d28d90c 1.5px,transparent 1.5px)', backgroundSize: '22px 22px', zIndex: 0 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 70% 60% at 50% 50%,rgba(250,245,255,0) 0%,rgba(109,40,217,0.05) 100%)', zIndex: 0 }} />
        <div style={{ position: 'absolute', top: 0, right: 0, width: '220px', height: '220px', background: 'linear-gradient(135deg,rgba(237,233,254,0.5),transparent)', zIndex: 0 }} />
        <div style={{ position: 'absolute', bottom: 0, left: 0, width: '220px', height: '220px', background: 'linear-gradient(315deg,rgba(237,233,254,0.5),transparent)', zIndex: 0 }} />

        <div style={{ position: 'relative', zIndex: 5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '26px 46px 24px' }}>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {company.logo
                ? <img src={company.logo} alt="logo" style={{ height: '48px', objectFit: 'contain', filter: 'hue-rotate(260deg) saturate(1.3)' }} referrerPolicy="no-referrer" />
                : <div style={{ width: '48px', height: '48px', background: 'linear-gradient(135deg,#6d28d9,#a78bfa)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>⭐</div>
              }
              <div>
                <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '4px', color: '#6d28d9', marginBottom: '2px' }}>MODEDITOR · نظام المديريتور</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color: '#2e0d6b', letterSpacing: '-0.5px', lineHeight: '1.1' }}>{company.name}</div>
              </div>
            </div>
            <div style={{ border: '1.5px solid #6d28d9', borderRadius: '6px', padding: '5px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#4c1d95' }}>OFFICIAL</div>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#4c1d95' }}>DOCUMENT</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg,transparent,#6d28d9,#c4b5fd,#6d28d9,transparent)' }} />
            <span style={{ color: '#6d28d9', fontSize: '12px' }}>◆</span>
            <span style={{ color: '#c4b5fd', fontSize: '8px' }}>◆</span>
            <span style={{ color: '#6d28d9', fontSize: '12px' }}>◆</span>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(270deg,transparent,#6d28d9,#c4b5fd,#6d28d9,transparent)' }} />
          </div>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '5px', color: '#4c1d95', marginBottom: '6px' }}>شَهادَةُ شُكرٍ وَتَقدِير · CERTIFICATE OF APPRECIATION</div>
            <div style={{ fontSize: '52px', fontWeight: '900', color: '#6d28d9', lineHeight: '1', letterSpacing: '-1px' }}>جَائِزَة التَّقدِير</div>
            <div style={{ fontSize: '14px', fontWeight: '700', letterSpacing: '8px', color: '#2e0d6b', marginTop: '4px' }}>APPRECIATION AWARD</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center', marginTop: '10px' }}>
              <div style={{ width: '52px', height: '1px', background: '#6d28d9' }} />
              <span style={{ color: '#6d28d9', fontSize: '8px' }}>◆</span>
              <span style={{ color: '#c4b5fd', fontSize: '16px' }}>◆</span>
              <span style={{ color: '#6d28d9', fontSize: '8px' }}>◆</span>
              <div style={{ width: '52px', height: '1px', background: '#6d28d9' }} />
            </div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '11px', color: '#4c1d95', fontStyle: 'italic', letterSpacing: '0.5px', marginBottom: '8px' }}>تُقدّم إدارة {company.name} جائزة التقدير للموظف المتميز</div>
            <div style={{ display: 'inline-block' }}>
              <div style={{ fontSize: '64px', fontWeight: '900', color: '#2e0d6b', lineHeight: '1', letterSpacing: '-1px' }}>{employee.name}</div>
              <div style={{ height: '3px', background: 'linear-gradient(90deg,transparent,#6d28d9,#a78bfa,#6d28d9,transparent)', marginTop: '7px', borderRadius: '99px' }} />
            </div>
            <div style={{ fontSize: '12px', color: '#3b1578', lineHeight: '1.8', maxWidth: '500px', margin: '10px auto 0', fontWeight: '500' }}>
              تقديرًا لإسهاماته القيّمة وروحه الاحترافية في {currentYear}،
              حيث حافظ على فاعلية <strong style={{ color: '#6d28d9' }}>{annualStats.avgEfficiency}%</strong>{' '}
              خلال <strong style={{ color: '#2e0d6b' }}>{annualStats.daysWorked} جلسة</strong>،
              مؤكدًا تميّزه ضمن فريق <strong style={{ color: '#6d28d9' }}>{company.name}</strong>.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            {[
              { label: 'العام',           val: `${currentYear}`,                               unit: '' },
              { label: 'إجمالي الجلسات', val: `${annualStats.daysWorked}`,                    unit: 'جلسة' },
              { label: 'الرسائل المُنجزة', val: annualStats.totalMessages.toLocaleString(),   unit: 'رسالة' },
              { label: 'معدل الفاعلية',  val: `${annualStats.avgEfficiency}%`,               unit: '' },
            ].map(({ label, val, unit }) => (
              <div key={label} style={{ flex: 1, textAlign: 'center', padding: '12px 8px', border: '1.5px solid #c4b5fd', borderRadius: '12px', background: 'linear-gradient(160deg,#faf5ff,#ede9fe)', boxShadow: '0 2px 10px rgba(109,40,217,0.1),inset 0 1px 0 rgba(255,255,255,0.9)' }}>
                <div style={{ fontSize: '30px', fontWeight: '900', color: '#6d28d9', lineHeight: '1', marginBottom: '3px' }}>{val}</div>
                <div style={{ fontSize: '8.5px', color: '#4c1d95', fontWeight: '600', marginBottom: '2px' }}>{unit}</div>
                <div style={{ fontSize: '8px', color: '#3b1578' }}>{label}</div>
                <div style={{ width: '24px', height: '1px', background: '#c4b5fd', margin: '6px auto 0' }} />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div style={{ textAlign: 'center', minWidth: '110px' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2px', color: '#4c1d95', marginBottom: '5px' }}>DATE · التاريخ</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: '#2e0d6b', lineHeight: '1.2' }}>{format(new Date(), 'yyyy/MM/dd')}</div>
              <div style={{ fontSize: '10px', color: '#4c1d95', marginTop: '2px' }}>{format(new Date(), 'MMMM yyyy')}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '96px', height: '96px', borderRadius: '50%', border: '3px solid #6d28d9', boxShadow: '0 0 0 4px #ede9fe,0 0 0 7px #6d28d9,0 0 0 10px #faf5ff,0 4px 18px rgba(109,40,217,0.4)', background: 'linear-gradient(145deg,#a78bfa,#6d28d9,#4c1d95)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px', color: '#fff' }}>
                <div style={{ fontSize: '26px', lineHeight: '1', marginBottom: '2px' }}>⭐</div>
                <div style={{ fontSize: '6px', fontWeight: '800', letterSpacing: '0.5px', lineHeight: '1.4', textAlign: 'center', maxWidth: '70px' }}>{company.name.slice(0, 14)}</div>
                <div style={{ fontSize: '5px', letterSpacing: '2px', color: 'rgba(255,255,255,0.75)', marginTop: '1px' }}>OFFICIAL</div>
              </div>
              <div style={{ fontSize: '22px', fontFamily: 'Georgia,serif', fontStyle: 'italic', color: '#4c1d95', lineHeight: '1.2' }}>{company.managerName || 'المدير'}</div>
              <div style={{ width: '150px', height: '1.5px', background: 'linear-gradient(90deg,transparent,#6d28d9,transparent)', margin: '5px auto' }} />
              <div style={{ fontSize: '11px', fontWeight: '900', color: '#2e0d6b' }}>{company.managerName}</div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#4c1d95', letterSpacing: '1.5px', marginTop: '2px' }}>GENERAL MANAGER</div>
            </div>
            <div style={{ textAlign: 'center', minWidth: '110px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
              <div style={{ border: '1.5px solid #c4b5fd', borderRadius: '8px', padding: '5px', background: 'rgba(250,245,255,0.95)', display: 'inline-block' }}>
                <CertVerifyBlock certId={`APP-${certId}`} color="#6d28d9" />
              </div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#4c1d95', letterSpacing: '1px' }}>DIGITAL VERIFICATION</div>
              <div style={{ fontFamily: 'monospace', fontSize: '8.5px', color: '#2e0d6b', fontWeight: '700', background: '#ede9fe', padding: '3px 8px', borderRadius: '4px', border: '1px solid #c4b5fd', letterSpacing: '0.5px' }}>APP-{certId.slice(-10)}</div>
            </div>
          </div>

        </div>
      </div>

      {/* ── 6. Certificate: Completion (NAVY BLUE) ── */}
      <div
        id={`cert-completion-${employee.id}`}
        style={{ display: 'none', position: 'fixed', left: '-9999px', top: '0', width: '297mm', height: '210mm', backgroundColor: '#f0f6ff', fontFamily: '"Segoe UI", Arial, sans-serif', padding: '0', overflow: 'hidden', direction: 'rtl' }}
      >
        <div style={{ position: 'absolute', inset: '7px',  border: '3px solid #1a4ebf', zIndex: 2, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', inset: '15px', border: '1px solid #93c5fd', zIndex: 2, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', top: '19px', right: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #1e3a8a', borderRight: '2.5px solid #1e3a8a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', left: '-4px', width: '8px', height: '8px', background: '#1a4ebf', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', top: '19px', left: '19px', width: '68px', height: '68px', borderTop: '2.5px solid #1e3a8a', borderLeft: '2.5px solid #1e3a8a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', width: '8px', height: '8px', background: '#1a4ebf', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', right: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #1e3a8a', borderRight: '2.5px solid #1e3a8a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', left: '-4px', width: '8px', height: '8px', background: '#1a4ebf', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', bottom: '19px', left: '19px', width: '68px', height: '68px', borderBottom: '2.5px solid #1e3a8a', borderLeft: '2.5px solid #1e3a8a', zIndex: 3, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: '-4px', right: '-4px', width: '8px', height: '8px', background: '#1a4ebf', transform: 'rotate(45deg)' }} />
        </div>
        <div style={{ position: 'absolute', top:    '9px', right:  '9px', width: '7px', height: '7px', background: '#1a4ebf', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', top:    '9px', left:   '9px', width: '7px', height: '7px', background: '#1a4ebf', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', right:  '9px', width: '7px', height: '7px', background: '#1a4ebf', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', bottom: '9px', left:   '9px', width: '7px', height: '7px', background: '#1a4ebf', transform: 'rotate(45deg)', zIndex: 3 }} />
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(#1a4ebf0c 1.5px,transparent 1.5px)', backgroundSize: '22px 22px', zIndex: 0 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 70% 60% at 50% 50%,rgba(240,246,255,0) 0%,rgba(26,78,191,0.05) 100%)', zIndex: 0 }} />
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(45deg,rgba(26,78,191,0.025) 0,rgba(26,78,191,0.025) 1px,transparent 0,transparent 50%)', backgroundSize: '18px 18px', zIndex: 0 }} />

        <div style={{ position: 'relative', zIndex: 5, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '26px 46px 24px' }}>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {company.logo
                ? <img src={company.logo} alt="logo" style={{ height: '48px', objectFit: 'contain', filter: 'hue-rotate(200deg) saturate(1.2)' }} referrerPolicy="no-referrer" />
                : <div style={{ width: '48px', height: '48px', background: 'linear-gradient(135deg,#1a4ebf,#60a5fa)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>🎓</div>
              }
              <div>
                <div style={{ fontSize: '8px', fontWeight: '700', letterSpacing: '4px', color: '#1a4ebf', marginBottom: '2px' }}>MODEDITOR · نظام المديريتور</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color: '#0a1f5e', letterSpacing: '-0.5px', lineHeight: '1.1' }}>{company.name}</div>
              </div>
            </div>
            <div style={{ border: '1.5px solid #1a4ebf', borderRadius: '6px', padding: '5px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#1e3a8a' }}>OFFICIAL</div>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2.5px', color: '#1e3a8a' }}>DOCUMENT</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg,transparent,#1a4ebf,#93c5fd,#1a4ebf,transparent)' }} />
            <span style={{ color: '#1a4ebf', fontSize: '12px' }}>◆</span>
            <span style={{ color: '#93c5fd', fontSize: '8px' }}>◆</span>
            <span style={{ color: '#1a4ebf', fontSize: '12px' }}>◆</span>
            <div style={{ flex: 1, height: '1px', background: 'linear-gradient(270deg,transparent,#1a4ebf,#93c5fd,#1a4ebf,transparent)' }} />
          </div>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '9px', fontWeight: '700', letterSpacing: '5px', color: '#1e3a8a', marginBottom: '6px' }}>شَهادَةُ إِتمَام · CERTIFICATE OF COMPLETION</div>
            <div style={{ fontSize: '52px', fontWeight: '900', color: '#1a4ebf', lineHeight: '1', letterSpacing: '-1px' }}>شَهادَة إِتمَام الأَدَاء</div>
            <div style={{ fontSize: '14px', fontWeight: '700', letterSpacing: '8px', color: '#0a1f5e', marginTop: '4px' }}>PERFORMANCE COMPLETION CERTIFICATE</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center', marginTop: '10px' }}>
              <div style={{ flex: 1, maxWidth: '52px', height: '1px', background: '#1a4ebf' }} />
              <span style={{ color: '#1a4ebf', fontSize: '10px', fontWeight: '900' }}>✓</span>
              <span style={{ color: '#93c5fd', fontSize: '18px' }}>✓</span>
              <span style={{ color: '#1a4ebf', fontSize: '10px', fontWeight: '900' }}>✓</span>
              <div style={{ flex: 1, maxWidth: '52px', height: '1px', background: '#1a4ebf' }} />
            </div>
          </div>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '11px', color: '#1e3a8a', fontStyle: 'italic', letterSpacing: '0.5px', marginBottom: '8px' }}>يُشهد بأن الموظف المتميز</div>
            <div style={{ display: 'inline-block' }}>
              <div style={{ fontSize: '64px', fontWeight: '900', color: '#0a1f5e', lineHeight: '1', letterSpacing: '-1px' }}>{employee.name}</div>
              <div style={{ height: '3px', background: 'linear-gradient(90deg,transparent,#1a4ebf,#60a5fa,#1a4ebf,transparent)', marginTop: '7px', borderRadius: '99px' }} />
            </div>
            <div style={{ fontSize: '12px', color: '#1e3a8a', lineHeight: '1.8', maxWidth: '500px', margin: '10px auto 0', fontWeight: '500' }}>
              قد أتمّ بنجاح جميع متطلبات الأداء والأهداف المحددة ضمن فريق{' '}
              <strong style={{ color: '#1a4ebf' }}>{company.name}</strong> للفترة المنتهية في{' '}
              <strong style={{ color: '#1a4ebf' }}>{format(new Date(), 'MMMM dd, yyyy')}</strong>.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            {[
              { label: 'العام',           val: `${currentYear}`,                               unit: '' },
              { label: 'إجمالي الجلسات', val: `${annualStats.daysWorked}`,                    unit: 'جلسة' },
              { label: 'الرسائل المُنجزة', val: annualStats.totalMessages.toLocaleString(),   unit: 'رسالة' },
              { label: 'معدل الفاعلية',  val: `${annualStats.avgEfficiency}%`,               unit: '' },
            ].map(({ label, val, unit }) => (
              <div key={label} style={{ flex: 1, textAlign: 'center', padding: '12px 8px', border: '1.5px solid #93c5fd', borderRadius: '12px', background: 'linear-gradient(160deg,#eff6ff,#dbeafe)', boxShadow: '0 2px 10px rgba(26,78,191,0.1),inset 0 1px 0 rgba(255,255,255,0.9)' }}>
                <div style={{ fontSize: '30px', fontWeight: '900', color: '#1a4ebf', lineHeight: '1', marginBottom: '3px' }}>{val}</div>
                <div style={{ fontSize: '8.5px', color: '#1e3a8a', fontWeight: '600', marginBottom: '2px' }}>{unit}</div>
                <div style={{ fontSize: '8px', color: '#1d4ed8' }}>{label}</div>
                <div style={{ width: '24px', height: '1px', background: '#93c5fd', margin: '6px auto 0' }} />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div style={{ textAlign: 'center', minWidth: '110px' }}>
              <div style={{ fontSize: '7px', fontWeight: '700', letterSpacing: '2px', color: '#1e3a8a', marginBottom: '5px' }}>DATE · التاريخ</div>
              <div style={{ fontSize: '15px', fontWeight: '900', color: '#0a1f5e', lineHeight: '1.2' }}>{format(new Date(), 'yyyy/MM/dd')}</div>
              <div style={{ fontSize: '10px', color: '#1e3a8a', marginTop: '2px' }}>{format(new Date(), 'MMMM yyyy')}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: '96px', height: '96px', borderRadius: '50%', border: '3px solid #1a4ebf', boxShadow: '0 0 0 4px #dbeafe,0 0 0 7px #1a4ebf,0 0 0 10px #f0f6ff,0 4px 18px rgba(26,78,191,0.4)', background: 'linear-gradient(145deg,#60a5fa,#1a4ebf,#1e3a8a)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '0 auto 8px', color: '#fff' }}>
                <div style={{ fontSize: '26px', lineHeight: '1', marginBottom: '2px' }}>🎓</div>
                <div style={{ fontSize: '6px', fontWeight: '800', letterSpacing: '0.5px', lineHeight: '1.4', textAlign: 'center', maxWidth: '70px' }}>{company.name.slice(0, 14)}</div>
                <div style={{ fontSize: '5px', letterSpacing: '2px', color: 'rgba(255,255,255,0.75)', marginTop: '1px' }}>OFFICIAL</div>
              </div>
              <div style={{ fontSize: '22px', fontFamily: 'Georgia,serif', fontStyle: 'italic', color: '#1e3a8a', lineHeight: '1.2' }}>{company.managerName || 'المدير'}</div>
              <div style={{ width: '150px', height: '1.5px', background: 'linear-gradient(90deg,transparent,#1a4ebf,transparent)', margin: '5px auto' }} />
              <div style={{ fontSize: '11px', fontWeight: '900', color: '#0a1f5e' }}>{company.managerName}</div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#1e3a8a', letterSpacing: '1.5px', marginTop: '2px' }}>GENERAL MANAGER</div>
            </div>
            <div style={{ textAlign: 'center', minWidth: '110px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
              <div style={{ border: '1.5px solid #93c5fd', borderRadius: '8px', padding: '5px', background: 'rgba(240,246,255,0.95)', display: 'inline-block' }}>
                <CertVerifyBlock certId={`COMP-${certId}`} color="#1a4ebf" />
              </div>
              <div style={{ fontSize: '7px', fontWeight: '700', color: '#1e3a8a', letterSpacing: '1px' }}>DIGITAL VERIFICATION</div>
              <div style={{ fontFamily: 'monospace', fontSize: '8.5px', color: '#0a1f5e', fontWeight: '700', background: '#dbeafe', padding: '3px 8px', borderRadius: '4px', border: '1px solid #93c5fd', letterSpacing: '0.5px' }}>COMP-{certId.slice(-10)}</div>
            </div>
          </div>

        </div>
      </div>

    </div>
  );
}
