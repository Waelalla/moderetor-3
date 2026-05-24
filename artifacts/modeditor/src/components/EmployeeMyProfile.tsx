import React, { useEffect, useState, useMemo } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  User, Calendar, Clock, AlertTriangle, CheckCircle2, TrendingUp, TrendingDown,
  Loader2, MessageCircle, ChevronDown, ChevronUp, Star, ShieldAlert,
  Flame, BarChart2, Activity, Zap, Award, Image as ImageIcon, Eye, EyeOff,
  Minus
} from 'lucide-react';
import { formatDateArabic } from '../types';
import { cn } from '../utils';
import { motion, AnimatePresence } from 'motion/react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid, Cell
} from 'recharts';

// ── Types ─────────────────────────────────────────────────────────────────
interface Employee {
  id: string; name: string; joinDate: string; profilePic?: string; baseShiftHours: number;
}
interface WorkSession {
  id: string; date: string; messagesEnabled: boolean; commentsEnabled: boolean;
  avgMessagesPerHour: number;
  commentEntries: { postName: string; startCount: number; endCount: number; total: number }[];
}
interface PostEntry {
  id: string; beforeImage: string; beforeCount: number; afterImage: string; afterCount: number;
}
interface CommentSession {
  id: string; date: string; posts: PostEntry[]; finalized: boolean; createdAt: string; displayName: string; updatedAt?: string;
}
interface Mistake {
  id: string; date: string; description: string; severity: 'normal' | 'average' | 'critical'; deduction: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────
const SEV = {
  critical: { label: 'خطير', cls: 'text-red-400 bg-red-500/10 border-red-500/30', icon: <Flame size={11}/> },
  average:  { label: 'متوسط', cls: 'text-amber-400 bg-amber-500/10 border-amber-500/30', icon: <AlertTriangle size={11}/> },
  normal:   { label: 'عادي',  cls: 'text-zinc-400 bg-white/5 border-white/10', icon: <ShieldAlert size={11}/> },
};

function StatChip({ value, label, color }: { value: number|string; label: string; color: string }) {
  return (
    <div className="flex flex-col items-center bg-white/5 border border-white/8 rounded-2xl px-5 py-3.5 min-w-[90px]">
      <span className={cn('text-3xl font-black tabular-nums', color)}>{value}</span>
      <span className="text-[11px] text-zinc-500 mt-0.5">{label}</span>
    </div>
  );
}

// ── Tab definitions ───────────────────────────────────────────────────────
const TABS = [
  { id: 'overview',  label: 'نظرة عامة',     icon: <User size={15}/> },
  { id: 'comments',  label: 'الكومنتات',      icon: <MessageCircle size={15}/> },
  { id: 'work',      label: 'سجل العمل',      icon: <Clock size={15}/> },
  { id: 'mistakes',  label: 'الأخطاء',        icon: <AlertTriangle size={15}/> },
  { id: 'perf',      label: 'الأداء',         icon: <BarChart2 size={15}/> },
];

// ── Custom tooltip for chart ───────────────────────────────────────────────
function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-zinc-900 border border-white/10 rounded-xl p-3 shadow-2xl text-xs">
      <p className="text-zinc-400 mb-1">{label}</p>
      <p className="font-bold text-emerald-400">{payload[0].value} كومنت</p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
export default function EmployeeMyProfile() {
  const { user } = useAuth();
  const [loading, setLoading]           = useState(true);
  const [employee, setEmployee]         = useState<Employee | null>(null);
  const [workSessions, setWorkSessions] = useState<WorkSession[]>([]);
  const [commentSessions, setCommentSessions] = useState<CommentSession[]>([]);
  const [mistakes, setMistakes]         = useState<Mistake[]>([]);
  const [tab, setTab]                   = useState('overview');
  const [expandedCs, setExpandedCs]     = useState<string | null>(null);
  const [expandedWs, setExpandedWs]     = useState<string | null>(null);
  const [showImages, setShowImages]     = useState<Record<string,boolean>>({});

  useEffect(() => {
    (async () => {
      try {
        const [profile, cs] = await Promise.all([
          api.getEmployeeProfile(),
          api.getCommentSessions(),
        ]);
        setEmployee(profile.employee);
        setWorkSessions(profile.sessions || []);
        setMistakes(profile.mistakes || []);
        setCommentSessions(cs || []);
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    })();
  }, []);

  // ── Derived stats ───────────────────────────────────────────────────────
  const csFinalized = useMemo(() => commentSessions.filter(s => s.finalized), [commentSessions]);
  const csActive    = useMemo(() => commentSessions.filter(s => !s.finalized), [commentSessions]);

  const totalComments = useMemo(() =>
    commentSessions.reduce((sum, s) =>
      sum + s.posts.reduce((ps, p) => ps + p.afterCount, 0), 0), [commentSessions]);

  const totalNet = useMemo(() =>
    commentSessions.reduce((sum, s) =>
      sum + s.posts.reduce((ps, p) => ps + (p.afterCount - p.beforeCount), 0), 0), [commentSessions]);

  const totalDeduction = useMemo(() =>
    mistakes.reduce((sum, m) => sum + (m.deduction || 0), 0), [mistakes]);

  const bestSession = useMemo(() => {
    if (!commentSessions.length) return null;
    return commentSessions.reduce((best, s) => {
      const net = s.posts.reduce((n, p) => n + (p.afterCount - p.beforeCount), 0);
      const bNet = best.posts.reduce((n, p) => n + (p.afterCount - p.beforeCount), 0);
      return net > bNet ? s : best;
    });
  }, [commentSessions]);

  // Streak — consecutive finalized session days
  const streak = useMemo(() => {
    const dates = [...new Set(csFinalized.map(s => s.date))].sort().reverse();
    let count = 0;
    let prev: Date | null = null;
    for (const d of dates) {
      const cur = new Date(d);
      if (!prev) { count = 1; prev = cur; continue; }
      const diff = (prev.getTime() - cur.getTime()) / 86400000;
      if (diff === 1) { count++; prev = cur; }
      else break;
    }
    return count;
  }, [csFinalized]);

  // Chart data — one bar per finalized session (legacy, kept for fallback)
  const chartData = useMemo(() => csFinalized.slice().reverse().map(s => ({
    date: s.date.slice(5),
    net: s.posts.reduce((n, p) => n + (p.afterCount - p.beforeCount), 0),
    total: s.posts.reduce((n, p) => n + p.afterCount, 0),
  })), [csFinalized]);

  // Monthly aggregation — one entry per calendar month
  const ARABIC_MONTHS: Record<string, string> = {
    '01':'يناير','02':'فبراير','03':'مارس','04':'أبريل','05':'مايو','06':'يونيو',
    '07':'يوليو','08':'أغسطس','09':'سبتمبر','10':'أكتوبر','11':'نوفمبر','12':'ديسمبر',
  };
  const monthlyData = useMemo(() => {
    const map: Record<string, {
      month: string; label: string; sessions: number;
      posts: number; net: number; totalAfter: number;
    }> = {};
    for (const s of csFinalized) {
      const mo = s.date.slice(0, 7);
      if (!map[mo]) {
        const [yr, mm] = mo.split('-');
        map[mo] = { month: mo, label: `${ARABIC_MONTHS[mm] || mm} ${yr}`, sessions: 0, posts: 0, net: 0, totalAfter: 0 };
      }
      map[mo].sessions++;
      for (const p of s.posts) {
        map[mo].posts++;
        map[mo].net += (p.afterCount - p.beforeCount);
        map[mo].totalAfter += p.afterCount;
      }
    }
    return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
  }, [csFinalized]);

  const allTimeStats = useMemo(() => {
    if (!monthlyData.length) return null;
    const bestMonth = monthlyData.reduce((a, b) => b.net > a.net ? b : a);
    const avgNetPerMonth = Math.round(monthlyData.reduce((s, m) => s + m.net, 0) / monthlyData.length);
    const totalPostsAll = commentSessions.reduce((s, cs) => s + cs.posts.length, 0);
    // Trend: last 3 months vs previous 3 months
    const recent = monthlyData.slice(-3);
    const prev3  = monthlyData.slice(-6, -3);
    const recentAvg = recent.length ? Math.round(recent.reduce((s, m) => s + m.net, 0) / recent.length) : 0;
    const prev3Avg  = prev3.length  ? Math.round(prev3.reduce((s, m) => s + m.net, 0) / prev3.length)   : 0;
    const trendDiff = recentAvg - prev3Avg;
    return { bestMonth, avgNetPerMonth, totalPostsAll, trendDiff, recentAvg, prev3Avg };
  }, [monthlyData, commentSessions]);

  // ── Loading ─────────────────────────────────────────────────────────────
  if (loading) return (
    <div className="flex flex-col items-center justify-center h-64 gap-4">
      <Loader2 size={32} className="animate-spin text-emerald-500" />
      <p className="text-zinc-600 text-sm">جاري تحميل بياناتك...</p>
    </div>
  );

  const initials = (employee?.name || user?.display_name || '?')
    .split(' ').slice(0, 2).map((w: string) => w[0]).join('');

  // ═══════════════════════════════════════════════════════════════════════
  return (
    <div className="space-y-6 pb-28" dir="rtl">

      {/* ── Profile Hero ──────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl border border-white/5 bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950">
        <div className="absolute -top-12 -right-12 w-72 h-72 bg-emerald-500/8 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-8 -left-8 w-48 h-48 bg-teal-500/6 rounded-full blur-3xl pointer-events-none" />

        <div className="relative p-6 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {/* Avatar */}
          <div className="relative flex-shrink-0">
            <div className="w-24 h-24 rounded-3xl overflow-hidden ring-2 ring-white/10 shadow-2xl shadow-emerald-900/30">
              {employee?.profilePic
                ? <img src={employee.profilePic} alt="" className="w-full h-full object-cover" />
                : <div className="w-full h-full bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-3xl font-black text-black">{initials}</div>
              }
            </div>
            <span className="absolute -bottom-1.5 -left-1.5">
              <span className="relative flex h-4 w-4">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50 animate-ping" />
                <span className="relative w-4 h-4 rounded-full bg-emerald-500 border-2 border-[#0a0a0a]" />
              </span>
            </span>
          </div>

          {/* Info */}
          <div className="flex-1 text-center sm:text-right">
            <h2 className="text-2xl sm:text-3xl font-black text-white">{employee?.name || user?.display_name}</h2>
            <p className="text-zinc-500 mt-1 text-sm">@{user?.username}</p>
            {employee?.joinDate && (
              <span className="inline-flex items-center gap-1.5 mt-3 text-xs text-zinc-500 bg-white/5 rounded-full px-3 py-1.5">
                <Calendar size={11}/> انضم في {formatDateArabic(employee.joinDate)}
              </span>
            )}
            {!employee && (
              <p className="mt-3 inline-flex items-center gap-2 text-amber-400 text-sm bg-amber-500/10 border border-amber-500/20 rounded-2xl px-4 py-2">
                <AlertTriangle size={13}/> لم يتم ربط حسابك ببروفايل موظف — تواصل مع المدير
              </p>
            )}
          </div>

          {/* Stats chips */}
          <div className="flex gap-2 flex-wrap justify-center">
            <StatChip value={commentSessions.length} label="جلسة" color="text-emerald-400" />
            <StatChip value={totalComments}           label="كومنت" color="text-blue-400" />
            <StatChip value={mistakes.length}         label="خطأ"   color="text-red-400" />
            <StatChip value={streak}                  label="أيام متتالية" color="text-yellow-400" />
          </div>
        </div>
      </div>

      {/* ── Tab bar ──────────────────────────────────────────────────────── */}
      <div className="overflow-x-auto pb-1">
        <div className="flex gap-1 p-1 bg-white/5 rounded-2xl w-max min-w-full sm:min-w-0">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all duration-200",
                tab === t.id ? "text-black" : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              {tab === t.id && (
                <motion.span layoutId="profile-tab" className="absolute inset-0 bg-emerald-400 rounded-xl"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
              )}
              <span className="relative z-10">{t.icon}</span>
              <span className="relative z-10">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab content ──────────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16 }}
        >

          {/* ════════════════════ OVERVIEW ════════════════════ */}
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* Summary row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { icon: <Activity size={18}/>, label: 'إجمالي الكومنتات', value: totalComments, color: 'text-emerald-400', bg: 'bg-emerald-500/8' },
                  { icon: <TrendingUp size={18}/>, label: 'الصافي الكلي', value: `${totalNet >= 0 ? '+' : ''}${totalNet}`, color: 'text-blue-400', bg: 'bg-blue-500/8' },
                  { icon: <Award size={18}/>, label: 'أيام متتالية', value: streak, color: 'text-yellow-400', bg: 'bg-yellow-500/8' },
                  { icon: <ShieldAlert size={18}/>, label: 'إجمالي الخصومات', value: `${totalDeduction}%`, color: 'text-red-400', bg: 'bg-red-500/8' },
                ].map(m => (
                  <div key={m.label} className="bg-zinc-900/70 border border-white/5 rounded-2xl p-4 flex items-start gap-3">
                    <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0", m.bg)}>
                      <span className={m.color}>{m.icon}</span>
                    </div>
                    <div>
                      <p className="text-xs text-zinc-600">{m.label}</p>
                      <p className={cn("text-2xl font-black mt-0.5", m.color)}>{m.value}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Recent comment sessions */}
              <div>
                <h3 className="text-sm font-bold text-zinc-400 mb-3 flex items-center gap-2">
                  <MessageCircle size={14}/> أحدث الجلسات
                </h3>
                {commentSessions.length === 0
                  ? <EmptyState icon={<Clock size={36}/>} text="لا توجد جلسات بعد" />
                  : commentSessions.slice(0, 4).map((s, i) => {
                    const net = s.posts.reduce((n,p)=>n+(p.afterCount-p.beforeCount),0);
                    return (
                      <div key={s.id} className={cn("flex items-center gap-4 p-4 rounded-2xl border mb-2 transition-all",
                        i === 0 ? "border-emerald-500/25 bg-emerald-500/5" : "border-white/5 bg-zinc-900/50")}>
                        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0",
                          s.finalized ? "bg-emerald-500/15" : "bg-yellow-500/10")}>
                          {s.finalized
                            ? <CheckCircle2 size={18} className="text-emerald-400" />
                            : <Zap size={18} className="text-yellow-400" />}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-semibold">{formatDateArabic(s.date)}</p>
                          <p className="text-xs text-zinc-500 mt-0.5">{s.posts.length} بوست</p>
                        </div>
                        <div className="text-left flex items-center gap-2">
                          <span className={cn("text-sm font-black", net >= 0 ? "text-emerald-400" : "text-red-400")}>
                            {net >= 0 ? '+' : ''}{net}
                          </span>
                          {!s.finalized && <span className="text-[10px] text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-full px-2 py-0.5">نشط</span>}
                        </div>
                      </div>
                    );
                  })
                }
              </div>

              {/* Recent mistakes */}
              {mistakes.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-zinc-400 mb-3 flex items-center gap-2">
                    <AlertTriangle size={14}/> أحدث الأخطاء
                  </h3>
                  {mistakes.slice(0, 3).map(m => {
                    const cfg = SEV[m.severity] || SEV.normal;
                    return (
                      <div key={m.id} className="flex items-center gap-3 p-4 rounded-2xl border border-white/5 bg-zinc-900/50 mb-2">
                        <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center flex-shrink-0">
                          <AlertTriangle size={16} className="text-red-400"/>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{m.description || 'خطأ'}</p>
                          <p className="text-xs text-zinc-600">{formatDateArabic(m.date)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={cn("flex items-center gap-1 text-[11px] border px-2 py-0.5 rounded-full", cfg.cls)}>{cfg.icon}{cfg.label}</span>
                          <span className="text-sm font-black text-red-400">−{m.deduction}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ════════════════════ COMMENT SESSIONS ════════════════════ */}
          {tab === 'comments' && (
            <div className="space-y-4">
              {/* Summary row */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'جلسة مكتملة', value: csFinalized.length, color: 'text-emerald-400' },
                  { label: 'جلسة نشطة', value: csActive.length, color: 'text-yellow-400' },
                  { label: 'إجمالي البوستات', value: commentSessions.reduce((s,c)=>s+c.posts.length,0), color: 'text-blue-400' },
                ].map(s => (
                  <div key={s.label} className="bg-zinc-900/60 border border-white/5 rounded-2xl p-4 text-center">
                    <p className={cn("text-2xl font-black", s.color)}>{s.value}</p>
                    <p className="text-[11px] text-zinc-600 mt-1">{s.label}</p>
                  </div>
                ))}
              </div>

              {/* Sessions list */}
              {commentSessions.length === 0
                ? <EmptyState icon={<MessageCircle size={40}/>} text="لا توجد جلسات كومنتات بعد" sub="ابدأ من تبويب متابعة المهام" />
                : commentSessions.map((s, idx) => {
                  const net = s.posts.reduce((n,p)=>n+(p.afterCount-p.beforeCount),0);
                  const totalAfter = s.posts.reduce((n,p)=>n+p.afterCount,0);
                  const isOpen = expandedCs === s.id;

                  return (
                    <motion.div layout key={s.id}
                      className={cn("border rounded-2xl overflow-hidden",
                        idx === 0 && !s.finalized ? "border-yellow-500/25" : s.finalized ? "border-emerald-500/15" : "border-white/5")}>

                      {/* Header row */}
                      <div
                        className="flex items-center gap-4 p-4 cursor-pointer hover:bg-white/3 transition-all"
                        onClick={() => setExpandedCs(isOpen ? null : s.id)}
                      >
                        <div className={cn("w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0",
                          s.finalized ? "bg-emerald-500/12" : "bg-yellow-500/10")}>
                          {s.finalized
                            ? <CheckCircle2 size={20} className="text-emerald-400"/>
                            : <Zap size={20} className="text-yellow-400"/>}
                        </div>

                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm">{formatDateArabic(s.date)}</p>
                            {!s.finalized && <span className="text-[10px] text-yellow-400 bg-yellow-500/10 border border-yellow-500/20 rounded-full px-2 py-0.5">نشط</span>}
                            {idx === 0 && s.finalized && <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2 py-0.5">الأحدث</span>}
                          </div>
                          <p className="text-xs text-zinc-600 mt-0.5">{s.posts.length} بوست · {totalAfter} كومنت إجمالي</p>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className={cn("text-xl font-black tabular-nums", net >= 0 ? "text-emerald-400" : "text-red-400")}>
                            {net >= 0 ? '+' : ''}{net}
                          </span>
                          {isOpen ? <ChevronUp size={16} className="text-zinc-600"/> : <ChevronDown size={16} className="text-zinc-600"/>}
                        </div>
                      </div>

                      {/* Expanded post details */}
                      <AnimatePresence>
                        {isOpen && s.posts.length > 0 && (
                          <motion.div initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} className="overflow-hidden">
                            <div className="border-t border-white/5 p-4 space-y-3">
                              {/* Show/hide images toggle */}
                              <div className="flex items-center justify-between mb-2">
                                <p className="text-xs text-zinc-500 font-medium">تفاصيل البوستات</p>
                                <button
                                  onClick={() => setShowImages(p => ({...p, [s.id]: !p[s.id]}))}
                                  className="flex items-center gap-1.5 text-xs text-zinc-600 hover:text-zinc-300 transition-all"
                                >
                                  {showImages[s.id] ? <EyeOff size={13}/> : <Eye size={13}/>}
                                  {showImages[s.id] ? 'إخفاء الصور' : 'عرض الصور'}
                                </button>
                              </div>

                              {s.posts.map((p, pi) => {
                                const pNet = p.afterCount - p.beforeCount;
                                return (
                                  <div key={p.id} className="bg-white/3 rounded-2xl overflow-hidden">
                                    {/* Image row */}
                                    {showImages[s.id] && (
                                      <div className="grid grid-cols-2 gap-2 p-3 pb-0">
                                        {[
                                          { img: p.beforeImage, label: 'قبل', count: p.beforeCount, color: 'text-blue-400' },
                                          { img: p.afterImage, label: 'بعد', count: p.afterCount, color: 'text-emerald-400' },
                                        ].map(side => (
                                          <div key={side.label} className="space-y-1.5">
                                            <div className="w-full h-28 rounded-xl overflow-hidden bg-zinc-800 border border-white/5">
                                              {side.img
                                                ? <img src={side.img} alt="" className="w-full h-full object-cover"/>
                                                : <div className="w-full h-full flex items-center justify-center"><ImageIcon size={20} className="text-zinc-700"/></div>}
                                            </div>
                                            <div className="flex items-center justify-between px-1">
                                              <span className="text-[10px] text-zinc-600">{side.label}</span>
                                              <span className={cn("text-sm font-bold", side.color)}>{side.count}</span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {/* Data row */}
                                    <div className="flex items-center justify-between px-4 py-3">
                                      <span className="text-xs font-semibold text-zinc-400">بوست {pi + 1}</span>
                                      <div className="flex items-center gap-4 text-sm">
                                        <span className="text-blue-400">{p.beforeCount} <span className="text-zinc-700 text-xs">قبل</span></span>
                                        <span className="text-zinc-700">→</span>
                                        <span className="text-emerald-400">{p.afterCount} <span className="text-zinc-700 text-xs">بعد</span></span>
                                        <span className={cn("font-black", pNet >= 0 ? "text-emerald-300" : "text-red-400")}>
                                          {pNet >= 0 ? '+' : ''}{pNet}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })
              }
            </div>
          )}

          {/* ════════════════════ WORK SESSIONS ════════════════════ */}
          {tab === 'work' && (
            <div className="space-y-3">
              {workSessions.length === 0
                ? <EmptyState icon={<Clock size={40}/>} text="لا توجد جلسات عمل مسجلة" sub="سيتم تسجيلها من قِبل المدير" />
                : workSessions.map((s, i) => {
                  const totalC = (s.commentEntries||[]).reduce((cs,e)=>cs+(e.total||0),0);
                  const isOpen = expandedWs === s.id;
                  return (
                    <motion.div layout key={s.id} className="border border-white/5 rounded-2xl overflow-hidden bg-zinc-900/50">
                      <div className="flex items-center gap-4 p-4 cursor-pointer hover:bg-white/3 transition-all"
                        onClick={() => setExpandedWs(isOpen ? null : s.id)}>
                        <div className={cn("w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0",
                          i === 0 ? "bg-emerald-500/15" : "bg-white/5")}>
                          <CheckCircle2 size={20} className={i === 0 ? "text-emerald-400" : "text-zinc-600"}/>
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm">{formatDateArabic(s.date)}</p>
                            {i === 0 && <span className="text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2 py-0.5">الأخيرة</span>}
                          </div>
                          <div className="flex items-center gap-3 mt-0.5 text-xs text-zinc-600">
                            {s.messagesEnabled && <span>{s.avgMessagesPerHour} رسالة/ساعة</span>}
                            {s.commentsEnabled && totalC > 0 && <span>{totalC} كومنت</span>}
                            {(s.commentEntries||[]).length > 0 && <span>{s.commentEntries.length} بوست</span>}
                          </div>
                        </div>
                        {isOpen ? <ChevronUp size={16} className="text-zinc-600"/> : <ChevronDown size={16} className="text-zinc-600"/>}
                      </div>

                      <AnimatePresence>
                        {isOpen && (s.commentEntries||[]).length > 0 && (
                          <motion.div initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} className="overflow-hidden">
                            <div className="border-t border-white/5 p-4">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="text-zinc-600">
                                    <th className="text-right pb-2 font-medium">البوست</th>
                                    <th className="text-center pb-2 font-medium">قبل</th>
                                    <th className="text-center pb-2 font-medium">بعد</th>
                                    <th className="text-center pb-2 font-medium">الصافي</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {s.commentEntries.map((e,j) => (
                                    <tr key={j} className="border-t border-white/5">
                                      <td className="py-2 text-zinc-400">{e.postName||`بوست ${j+1}`}</td>
                                      <td className="py-2 text-center text-blue-400">{e.startCount}</td>
                                      <td className="py-2 text-center text-emerald-400">{e.endCount}</td>
                                      <td className={cn("py-2 text-center font-bold", e.total >= 0 ? "text-emerald-400" : "text-red-400")}>
                                        {e.total >= 0 ? '+' : ''}{e.total}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  );
                })
              }
            </div>
          )}

          {/* ════════════════════ MISTAKES ════════════════════ */}
          {tab === 'mistakes' && (
            <div className="space-y-4">
              {/* Severity breakdown */}
              {mistakes.length > 0 && (
                <div className="grid grid-cols-3 gap-3">
                  {(["critical","average","normal"] as const).map(sev => {
                    const cfg = SEV[sev];
                    const count = mistakes.filter(m => m.severity === sev).length;
                    return (
                      <div key={sev} className={cn("border rounded-2xl p-4 text-center", cfg.cls)}>
                        <p className="text-2xl font-black">{count}</p>
                        <div className="flex items-center justify-center gap-1 mt-1 text-xs">{cfg.icon}{cfg.label}</div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Deduction total */}
              {mistakes.length > 0 && (
                <div className="bg-red-500/8 border border-red-500/20 rounded-2xl p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-500/15 flex items-center justify-center">
                      <ShieldAlert size={18} className="text-red-400"/>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-zinc-300">إجمالي نسبة الخصم</p>
                      <p className="text-xs text-zinc-600">مجموع كل الأخطاء المسجلة</p>
                    </div>
                  </div>
                  <span className="text-3xl font-black text-red-400">−{totalDeduction}%</span>
                </div>
              )}

              {/* Mistakes list */}
              {mistakes.length === 0
                ? (
                  <div className="text-center py-20">
                    <div className="w-20 h-20 rounded-3xl bg-emerald-500/10 flex items-center justify-center mx-auto mb-5">
                      <CheckCircle2 size={36} className="text-emerald-500"/>
                    </div>
                    <p className="text-xl font-bold text-zinc-300">سجل نظيف تماماً 🎉</p>
                    <p className="text-sm text-zinc-600 mt-2">لا توجد أخطاء مسجلة — استمر هكذا!</p>
                  </div>
                )
                : mistakes.map(m => {
                  const cfg = SEV[m.severity] || SEV.normal;
                  return (
                    <div key={m.id} className="bg-zinc-900/60 border border-white/5 rounded-2xl p-4 flex items-center gap-4">
                      <div className="w-11 h-11 rounded-2xl bg-red-500/10 flex items-center justify-center flex-shrink-0">
                        <AlertTriangle size={20} className="text-red-400"/>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm leading-snug">{m.description||'خطأ غير محدد'}</p>
                        <p className="text-xs text-zinc-600 mt-0.5">{formatDateArabic(m.date)}</p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={cn("flex items-center gap-1 text-[11px] border px-2.5 py-1 rounded-full font-medium", cfg.cls)}>
                          {cfg.icon}{cfg.label}
                        </span>
                        <span className="text-lg font-black text-red-400">−{m.deduction}%</span>
                      </div>
                    </div>
                  );
                })
              }
            </div>
          )}

          {/* ════════════════════ PERFORMANCE (full history) ════════════════════ */}
          {tab === 'perf' && (
            <div className="space-y-6">
              {monthlyData.length === 0
                ? <EmptyState icon={<BarChart2 size={40}/>} text="لا توجد بيانات أداء بعد" sub="أنهِ جلسات لترى رسوم الأداء" />
                : (
                  <>
                    {/* ── All-time summary cards ── */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { icon: <Activity size={17}/>, label: 'إجمالي الجلسات', value: csFinalized.length, color: 'text-emerald-400', bg: 'bg-emerald-500/8' },
                        { icon: <MessageCircle size={17}/>, label: 'إجمالي البوستات', value: allTimeStats?.totalPostsAll ?? 0, color: 'text-blue-400', bg: 'bg-blue-500/8' },
                        { icon: <TrendingUp size={17}/>, label: 'الصافي الكلي', value: `${totalNet >= 0 ? '+' : ''}${totalNet}`, color: totalNet >= 0 ? 'text-emerald-400' : 'text-red-400', bg: 'bg-emerald-500/8' },
                        { icon: <Calendar size={17}/>, label: 'أشهر نشاط', value: monthlyData.length, color: 'text-purple-400', bg: 'bg-purple-500/8' },
                      ].map(m => (
                        <div key={m.label} className="bg-zinc-900/70 border border-white/5 rounded-2xl p-4 flex items-start gap-3">
                          <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0", m.bg)}>
                            <span className={m.color}>{m.icon}</span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] text-zinc-600">{m.label}</p>
                            <p className={cn("text-2xl font-black mt-0.5 tabular-nums", m.color)}>{m.value}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* ── Trend indicator (last 3 months vs previous 3) ── */}
                    {allTimeStats && monthlyData.length >= 2 && (
                      <div className={cn(
                        "flex items-center gap-4 p-4 rounded-2xl border",
                        allTimeStats.trendDiff > 0
                          ? "bg-emerald-500/6 border-emerald-500/20"
                          : allTimeStats.trendDiff < 0
                          ? "bg-red-500/6 border-red-500/20"
                          : "bg-white/3 border-white/8"
                      )}>
                        <div className={cn(
                          "w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0",
                          allTimeStats.trendDiff > 0 ? "bg-emerald-500/15" : allTimeStats.trendDiff < 0 ? "bg-red-500/15" : "bg-white/8"
                        )}>
                          {allTimeStats.trendDiff > 0
                            ? <TrendingUp size={18} className="text-emerald-400"/>
                            : allTimeStats.trendDiff < 0
                            ? <TrendingDown size={18} className="text-red-400"/>
                            : <Minus size={18} className="text-zinc-500"/>}
                        </div>
                        <div className="flex-1">
                          <p className={cn("font-bold text-sm",
                            allTimeStats.trendDiff > 0 ? "text-emerald-300" :
                            allTimeStats.trendDiff < 0 ? "text-red-300" : "text-zinc-400")}>
                            {allTimeStats.trendDiff > 0 ? 'أداؤك في تحسّن 🚀' : allTimeStats.trendDiff < 0 ? 'الأداء انخفض مقارنةً بالسابق' : 'الأداء ثابت'}
                          </p>
                          <p className="text-xs text-zinc-600 mt-0.5">
                            متوسط آخر 3 أشهر: <span className="font-bold text-zinc-400">{allTimeStats.recentAvg >= 0 ? '+' : ''}{allTimeStats.recentAvg}</span>
                            {monthlyData.length >= 6 && (
                              <> · قبلها: <span className="font-bold text-zinc-400">{allTimeStats.prev3Avg >= 0 ? '+' : ''}{allTimeStats.prev3Avg}</span></>
                            )}
                          </p>
                        </div>
                        <div className="text-left flex-shrink-0">
                          <p className={cn("text-2xl font-black tabular-nums",
                            allTimeStats.trendDiff > 0 ? "text-emerald-400" : allTimeStats.trendDiff < 0 ? "text-red-400" : "text-zinc-500")}>
                            {allTimeStats.trendDiff > 0 ? '+' : ''}{allTimeStats.trendDiff}
                          </p>
                          <p className="text-[10px] text-zinc-600">فرق المتوسط</p>
                        </div>
                      </div>
                    )}

                    {/* ── Monthly net comments chart ── */}
                    <div className="bg-zinc-900/70 border border-white/5 rounded-2xl p-5">
                      <h3 className="text-sm font-bold text-zinc-400 mb-1 flex items-center gap-2">
                        <BarChart2 size={14} className="text-emerald-400"/>
                        صافي الكومنتات الشهري — كامل المسيرة
                      </h3>
                      <p className="text-[11px] text-zinc-600 mb-4">{monthlyData.length} شهر · {csFinalized.length} جلسة مكتملة</p>
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={monthlyData} margin={{top:4,right:4,left:-20,bottom:40}}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false}/>
                          <XAxis
                            dataKey="label"
                            tick={{fill:'#52525b',fontSize:9}}
                            axisLine={false} tickLine={false}
                            angle={-40} textAnchor="end" interval={0}
                          />
                          <YAxis tick={{fill:'#52525b',fontSize:10}} axisLine={false} tickLine={false}/>
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const d = payload[0].payload;
                              return (
                                <div className="bg-zinc-900 border border-white/10 rounded-xl p-3 text-xs shadow-2xl" dir="rtl">
                                  <p className="font-bold text-white mb-1">{d.label}</p>
                                  <p className="text-zinc-400">{d.sessions} جلسة · {d.posts} بوست</p>
                                  <p className={cn("font-black mt-1", d.net >= 0 ? "text-emerald-400" : "text-red-400")}>
                                    صافي: {d.net >= 0 ? '+' : ''}{d.net}
                                  </p>
                                  <p className="text-blue-400">إجمالي بعد: {d.totalAfter}</p>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="net" radius={[6,6,0,0]} maxBarSize={40}>
                            {monthlyData.map((d, i) => (
                              <Cell key={i} fill={d.net >= 0 ? '#34d399' : '#f87171'} fillOpacity={0.85}/>
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {/* ── Total posts per month trend ── */}
                    <div className="bg-zinc-900/70 border border-white/5 rounded-2xl p-5">
                      <h3 className="text-sm font-bold text-zinc-400 mb-4 flex items-center gap-2">
                        <Activity size={14} className="text-blue-400"/>
                        إجمالي البوستات الشهرية
                      </h3>
                      <ResponsiveContainer width="100%" height={170}>
                        <LineChart data={monthlyData} margin={{top:4,right:4,left:-20,bottom:0}}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false}/>
                          <XAxis dataKey="label" tick={{fill:'#52525b',fontSize:9}} axisLine={false} tickLine={false} interval="preserveStartEnd"/>
                          <YAxis tick={{fill:'#52525b',fontSize:10}} axisLine={false} tickLine={false}/>
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const d = payload[0].payload;
                              return (
                                <div className="bg-zinc-900 border border-white/10 rounded-xl p-3 text-xs shadow-2xl" dir="rtl">
                                  <p className="font-bold text-white mb-1">{d.label}</p>
                                  <p className="text-blue-400 font-bold">{d.posts} بوست</p>
                                  <p className="text-zinc-400">{d.sessions} جلسة</p>
                                </div>
                              );
                            }}
                          />
                          <Line type="monotone" dataKey="posts" stroke="#60a5fa" strokeWidth={2.5}
                            dot={{fill:'#60a5fa',r:3,strokeWidth:0}} activeDot={{r:5}}/>
                        </LineChart>
                      </ResponsiveContainer>
                    </div>

                    {/* ── Monthly breakdown table ── */}
                    <div className="bg-zinc-900/70 border border-white/5 rounded-2xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-white/5 flex items-center gap-2">
                        <Star size={14} className="text-yellow-400"/>
                        <h3 className="text-sm font-bold text-zinc-300">تفصيل الأداء شهراً بشهر</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-right min-w-[400px]">
                          <thead>
                            <tr className="border-b border-white/5 text-zinc-600 text-[11px] uppercase">
                              <th className="py-2 px-4 font-bold">الشهر</th>
                              <th className="py-2 px-3 font-bold text-center">جلسات</th>
                              <th className="py-2 px-3 font-bold text-center">بوستات</th>
                              <th className="py-2 px-3 font-bold text-center">كومنتات</th>
                              <th className="py-2 px-4 font-bold text-center">الصافي</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[...monthlyData].reverse().map((m, i) => {
                              const isBest = allTimeStats?.bestMonth.month === m.month;
                              return (
                                <tr key={m.month} className={cn(
                                  "border-b border-white/5 transition-all",
                                  i === 0 ? "bg-white/3" : "hover:bg-white/2",
                                  isBest && "bg-yellow-500/4"
                                )}>
                                  <td className="py-3 px-4">
                                    <div className="flex items-center gap-2">
                                      {isBest && <Star size={11} className="text-yellow-400 fill-yellow-400 flex-shrink-0"/>}
                                      <span className="font-medium text-xs text-zinc-300">{m.label}</span>
                                      {i === 0 && <span className="text-[9px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-1.5 py-0.5">الأخير</span>}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-center text-zinc-400 font-bold text-xs">{m.sessions}</td>
                                  <td className="py-3 px-3 text-center text-blue-400 font-bold text-xs">{m.posts}</td>
                                  <td className="py-3 px-3 text-center text-zinc-400 font-bold text-xs">{m.totalAfter}</td>
                                  <td className="py-3 px-4 text-center">
                                    <span className={cn(
                                      "font-black text-sm tabular-nums",
                                      m.net > 0 ? "text-emerald-400" : m.net < 0 ? "text-red-400" : "text-zinc-600"
                                    )}>
                                      {m.net > 0 ? '+' : ''}{m.net}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-white/10 bg-white/3 font-black">
                              <td className="py-3 px-4 text-xs text-zinc-400">الإجمالي</td>
                              <td className="py-3 px-3 text-center text-xs text-emerald-400">{csFinalized.length}</td>
                              <td className="py-3 px-3 text-center text-xs text-blue-400">{allTimeStats?.totalPostsAll ?? 0}</td>
                              <td className="py-3 px-3 text-center text-xs text-zinc-400">{totalComments}</td>
                              <td className="py-3 px-4 text-center text-sm">
                                <span className={cn("font-black", totalNet >= 0 ? "text-emerald-400" : "text-red-400")}>
                                  {totalNet >= 0 ? '+' : ''}{totalNet}
                                </span>
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    {/* ── Best month highlight ── */}
                    {allTimeStats && (
                      <div className="bg-gradient-to-l from-yellow-500/6 to-transparent border border-yellow-500/20 rounded-2xl p-5">
                        <div className="flex items-center gap-3 mb-3">
                          <Star size={18} className="text-yellow-400 fill-yellow-400"/>
                          <h3 className="font-bold text-zinc-300">أفضل شهر</h3>
                          <span className="text-xs text-zinc-500">{allTimeStats.bestMonth.label}</span>
                        </div>
                        <div className="grid grid-cols-4 gap-3 text-center">
                          {[
                            { label: 'جلسات', value: allTimeStats.bestMonth.sessions, color: 'text-emerald-400' },
                            { label: 'بوستات', value: allTimeStats.bestMonth.posts, color: 'text-blue-400' },
                            { label: 'كومنتات', value: allTimeStats.bestMonth.totalAfter, color: 'text-zinc-300' },
                            { label: 'الصافي', value: `${allTimeStats.bestMonth.net >= 0 ? '+' : ''}${allTimeStats.bestMonth.net}`, color: 'text-yellow-400' },
                          ].map(m => (
                            <div key={m.label}>
                              <p className={cn("text-2xl font-black tabular-nums", m.color)}>{m.value}</p>
                              <p className="text-[10px] text-zinc-600 mt-0.5">{m.label}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )
              }
            </div>
          )}

        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── Empty state helper ────────────────────────────────────────────────────
function EmptyState({ icon, text, sub }: { icon: React.ReactNode; text: string; sub?: string }) {
  return (
    <div className="text-center py-20 text-zinc-700">
      <div className="opacity-25 flex justify-center mb-4">{icon}</div>
      <p className="font-semibold text-zinc-600">{text}</p>
      {sub && <p className="text-sm mt-1 text-zinc-700">{sub}</p>}
    </div>
  );
}
