import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Trophy, Star, Crown, Medal, Flame, Zap, Shield, Clock, Target, TrendingUp,
  ChevronLeft, ChevronRight, Loader2, Calendar, Award, Users, CheckCircle2,
  Sparkles, BarChart2, Activity,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  BarChart, Bar, Cell, ResponsiveContainer, Tooltip, RadarChart,
  PolarGrid, PolarAngleAxis, Radar,
} from 'recharts';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ScoreEntry {
  employeeId: string;
  employeeName: string;
  profilePic: string | null;
  sessionCount: number;
  mistakeCount: number;
  scores: {
    effectiveness: number;
    speed: number;
    quality: number;
    commitment: number;
    achievement: number;
  };
  total: number;
  rank: number;
}

interface LeaderboardData {
  leaderboard: ScoreEntry[];
  suggested: ScoreEntry | null;
  month: string;
}

interface EmployeeOfMonth {
  id: string;
  employee_id: string;
  month: string;
  notes: string | null;
  image: string | null;
  created_at: string;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
  '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
  '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
};

const CRITERIA = [
  { key: 'effectiveness', label: 'الفاعلية',  max: 40, icon: Zap,        color: 'text-yellow-400', bar: 'bg-yellow-400', radar: '#facc15' },
  { key: 'speed',         label: 'السرعة',    max: 20, icon: Clock,       color: 'text-blue-400',   bar: 'bg-blue-400',   radar: '#60a5fa' },
  { key: 'quality',       label: 'الجودة',    max: 20, icon: Shield,      color: 'text-green-400',  bar: 'bg-green-400',  radar: '#4ade80' },
  { key: 'commitment',    label: 'الالتزام',  max: 10, icon: Target,      color: 'text-purple-400', bar: 'bg-purple-400', radar: '#c084fc' },
  { key: 'achievement',   label: 'الإنجاز',   max: 10, icon: TrendingUp,  color: 'text-orange-400', bar: 'bg-orange-400', radar: '#fb923c' },
] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthAr(month: string) {
  const [year, m] = month.split('-');
  return `${ARABIC_MONTHS[m] || m} ${year}`;
}

function prevMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 2);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function nextMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// ─── Small shared components ──────────────────────────────────────────────────

function Avatar({ name, pic, size = 'md' }: { name: string; pic?: string | null; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const sz =
    size === 'xl' ? 'w-20 h-20 text-2xl' :
    size === 'lg' ? 'w-14 h-14 text-xl' :
    size === 'sm' ? 'w-8 h-8 text-xs' :
    'w-10 h-10 text-sm';
  if (pic) return <img src={pic} alt={name} className={cn(sz, 'rounded-full object-cover ring-2 ring-white/10')} />;
  return (
    <div className={cn(sz, 'rounded-full bg-zinc-700 flex items-center justify-center font-bold text-zinc-300 ring-2 ring-white/10')}>
      {name.charAt(0)}
    </div>
  );
}

function RankMedal({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-2xl leading-none">🥇</span>;
  if (rank === 2) return <span className="text-2xl leading-none">🥈</span>;
  if (rank === 3) return <span className="text-2xl leading-none">🥉</span>;
  return (
    <span className="text-zinc-500 font-black text-base w-8 text-center">
      {rank}
    </span>
  );
}

function ScoreBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className={cn('h-full rounded-full', color)}
        />
      </div>
      <span className="text-xs text-zinc-400 w-7 text-left tabular-nums">{value}</span>
    </div>
  );
}

function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const isCurrentMonth = month === getCurrentMonth();
  return (
    <div className="flex items-center gap-2 bg-white/5 border border-white/8 rounded-2xl px-3 py-2">
      <button
        onClick={() => onChange(prevMonth(month))}
        className="p-1 rounded-lg hover:bg-white/10 transition-all text-zinc-400 hover:text-white"
      >
        <ChevronRight size={16} />
      </button>
      <span className="text-sm font-bold text-zinc-200 min-w-[120px] text-center">
        {formatMonthAr(month)}
      </span>
      <button
        onClick={() => onChange(nextMonth(month))}
        disabled={isCurrentMonth}
        className="p-1 rounded-lg hover:bg-white/10 transition-all text-zinc-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
      >
        <ChevronLeft size={16} />
      </button>
    </div>
  );
}

// ─── Sub-page: Leaderboard ────────────────────────────────────────────────────

function LeaderboardTab({ employeeId }: { employeeId: string }) {
  const [month, setMonth] = useState(getCurrentMonth());
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async (m: string) => {
    setLoading(true);
    setExpanded(null);
    try {
      setData(await api.getLeaderboard(m) as LeaderboardData);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(month); }, [month]);

  const myEntry = data?.leaderboard.find(e => e.employeeId === employeeId);
  const list = data?.leaderboard || [];
  const hasData = list.some(e => e.sessionCount > 0);

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-lg font-black text-white flex items-center gap-2">
            <Users size={18} className="text-emerald-400" />
            لوحة الترتيب
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">تصنيف الموظفين بناءً على الأداء الشهري</p>
        </div>
        <MonthNav month={month} onChange={setMonth} />
      </div>

      {/* My rank highlight */}
      {myEntry && myEntry.sessionCount > 0 && (
        <div className={cn(
          "rounded-2xl border p-4 flex items-center gap-4",
          myEntry.rank === 1
            ? "bg-yellow-500/8 border-yellow-500/25"
            : myEntry.rank <= 3
            ? "bg-emerald-500/8 border-emerald-500/25"
            : "bg-blue-500/6 border-blue-500/20"
        )}>
          <div className="text-3xl"><RankMedal rank={myEntry.rank} /></div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-zinc-500 mb-0.5">مركزك هذا الشهر</p>
            <p className={cn(
              "text-2xl font-black",
              myEntry.rank === 1 ? "text-yellow-400" :
              myEntry.rank <= 3 ? "text-emerald-400" : "text-blue-400"
            )}>
              المركز {myEntry.rank} من {list.filter(e => e.sessionCount > 0).length}
            </p>
          </div>
          <div className="text-center flex-shrink-0">
            <p className="text-3xl font-black text-white tabular-nums">{myEntry.total}</p>
            <p className="text-[10px] text-zinc-500">نقطة / 100</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="flex justify-center py-12">
          <Loader2 size={28} className="animate-spin text-emerald-400" />
        </div>
      )}

      {!loading && !hasData && (
        <div className="text-center py-16">
          <BarChart2 size={40} className="text-zinc-700 mx-auto mb-3" />
          <p className="text-zinc-500 font-medium">لا توجد بيانات لهذا الشهر</p>
          <p className="text-zinc-600 text-sm mt-1">جلسات العمل ستظهر هنا عند تسجيلها</p>
        </div>
      )}

      {!loading && hasData && (
        <div className="space-y-2">
          {list.filter(e => e.sessionCount > 0).map((entry, i) => {
            const isMe = entry.employeeId === employeeId;
            const isExpanded = expanded === entry.employeeId;
            const radarData = CRITERIA.map(c => ({
              subject: c.label,
              value: Math.round((entry.scores[c.key] / c.max) * 100),
              fullMark: 100,
            }));

            return (
              <div
                key={entry.employeeId}
                className={cn(
                  "rounded-2xl border overflow-hidden transition-all duration-200",
                  isMe
                    ? "border-emerald-500/40 bg-emerald-500/6 shadow-lg shadow-emerald-500/5"
                    : "border-white/6 bg-zinc-900/60 hover:bg-zinc-900/80"
                )}
              >
                {/* Row */}
                <button
                  onClick={() => setExpanded(isExpanded ? null : entry.employeeId)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-right"
                >
                  <div className="w-8 flex justify-center flex-shrink-0">
                    <RankMedal rank={entry.rank} />
                  </div>
                  <Avatar name={entry.employeeName} pic={entry.profilePic} size="sm" />
                  <div className="flex-1 min-w-0 text-right">
                    <p className={cn("font-bold text-sm truncate", isMe ? "text-emerald-300" : "text-zinc-200")}>
                      {entry.employeeName}
                      {isMe && <span className="text-[10px] text-emerald-500 mr-2 font-medium">(أنت)</span>}
                    </p>
                    <p className="text-xs text-zinc-600 mt-0.5">{entry.sessionCount} جلسة</p>
                  </div>

                  {/* Mini score bars */}
                  <div className="hidden sm:flex items-center gap-1.5 w-28">
                    {CRITERIA.map(c => {
                      const pct = Math.min(100, Math.round((entry.scores[c.key] / c.max) * 100));
                      return (
                        <div key={c.key} className="flex-1 flex flex-col items-center gap-0.5">
                          <div className="w-full h-8 bg-zinc-800 rounded-md overflow-hidden flex items-end">
                            <div
                              className={cn("w-full rounded-md transition-all", c.bar)}
                              style={{ height: `${Math.max(8, pct)}%`, opacity: 0.85 }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="text-left flex-shrink-0 ml-2">
                    <span className={cn(
                      "text-xl font-black tabular-nums",
                      entry.total >= 80 ? "text-yellow-400" :
                      entry.total >= 60 ? "text-emerald-400" :
                      entry.total >= 40 ? "text-blue-400" : "text-zinc-500"
                    )}>
                      {entry.total}
                    </span>
                    <span className="text-[10px] text-zinc-600 block text-center">نقطة</span>
                  </div>
                </button>

                {/* Expanded details */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-white/6 px-4 py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Score breakdown */}
                        <div className="space-y-2.5">
                          <p className="text-xs font-bold text-zinc-500 mb-3">تفصيل النقاط</p>
                          {CRITERIA.map(c => (
                            <div key={c.key} className="flex items-center gap-3">
                              <c.icon size={13} className={c.color} />
                              <span className="text-xs text-zinc-400 w-16">{c.label}</span>
                              <div className="flex-1">
                                <ScoreBar value={entry.scores[c.key]} max={c.max} color={c.bar} />
                              </div>
                              <span className="text-[10px] text-zinc-600">/{c.max}</span>
                            </div>
                          ))}
                          <div className="flex items-center gap-3 pt-1 border-t border-white/5">
                            <span className="text-xs text-zinc-400 mr-auto">الأخطاء</span>
                            <span className={cn("text-sm font-bold", entry.mistakeCount === 0 ? "text-emerald-400" : "text-red-400")}>
                              {entry.mistakeCount === 0 ? '✓ لا أخطاء' : `${entry.mistakeCount} خطأ`}
                            </span>
                          </div>
                        </div>

                        {/* Radar chart */}
                        <div className="flex justify-center items-center">
                          <ResponsiveContainer width={160} height={140}>
                            <RadarChart data={radarData} margin={{ top: 0, right: 10, bottom: 0, left: 10 }}>
                              <PolarGrid stroke="#27272a" />
                              <PolarAngleAxis dataKey="subject" tick={{ fill: '#52525b', fontSize: 9 }} />
                              <Radar name="score" dataKey="value" stroke="#34d399" fill="#34d399" fillOpacity={0.2} strokeWidth={1.5} />
                            </RadarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}

          {/* Employees with no sessions */}
          {list.filter(e => e.sessionCount === 0).length > 0 && (
            <div className="mt-2 pt-2 border-t border-white/5">
              <p className="text-xs text-zinc-600 mb-2 px-1">بدون جلسات مسجّلة</p>
              {list.filter(e => e.sessionCount === 0).map(entry => (
                <div key={entry.employeeId} className="flex items-center gap-3 px-4 py-2 opacity-40">
                  <Avatar name={entry.employeeName} pic={entry.profilePic} size="sm" />
                  <span className="text-sm text-zinc-500">{entry.employeeName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Sub-page: Hall of Fame ───────────────────────────────────────────────────

function HallOfFameTab({ employeeId }: { employeeId: string }) {
  const { employees } = useData();
  const [hallOfFame, setHallOfFame] = useState<EmployeeOfMonth[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getEmployeeOfMonth()
      .then(d => setHallOfFame((d as EmployeeOfMonth[]) || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const myWins = hallOfFame.filter(r => r.employee_id === employeeId);
  const totalWins = myWins.length;

  function getEmpName(empId: string) {
    const emp = employees.find(e => e.id === empId);
    return emp?.name || 'موظف';
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 size={28} className="animate-spin text-yellow-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-black text-white flex items-center gap-2">
          <Trophy size={18} className="text-yellow-400" />
          قاعة المشاهير
        </h3>
        <p className="text-xs text-zinc-500 mt-0.5">موظفو الشهر المكرّمون عبر التاريخ</p>
      </div>

      {/* My wins banner */}
      {totalWins > 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative overflow-hidden bg-gradient-to-l from-yellow-500/12 via-orange-500/6 to-transparent border border-yellow-500/30 rounded-2xl p-5"
        >
          <div className="absolute top-0 left-0 w-32 h-32 bg-yellow-400/5 rounded-full -translate-x-8 -translate-y-8 blur-2xl" />
          <div className="relative flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-yellow-500/15 border border-yellow-500/30 flex items-center justify-center flex-shrink-0">
              <Crown size={26} className="text-yellow-400" />
            </div>
            <div>
              <p className="text-xs text-yellow-600 font-medium">إنجازك</p>
              <p className="text-xl font-black text-yellow-300">
                فزتَ بلقب موظف الشهر {totalWins} {totalWins === 1 ? 'مرة' : 'مرات'} 🏆
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                {myWins.map(w => formatMonthAr(w.month)).join(' · ')}
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {hallOfFame.length === 0 ? (
        <div className="text-center py-16">
          <Trophy size={40} className="text-zinc-700 mx-auto mb-3" />
          <p className="text-zinc-500">لم يُكرَّم أحد بعد</p>
          <p className="text-zinc-600 text-sm mt-1">سيظهر الموظفون المتميزون هنا بعد تكريمهم من قِبل المدير</p>
        </div>
      ) : (
        <div className="space-y-3">
          {hallOfFame.map((record, i) => {
            const isMe = record.employee_id === employeeId;
            return (
              <motion.div
                key={record.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className={cn(
                  "flex items-center gap-4 p-4 rounded-2xl border transition-all",
                  isMe
                    ? "bg-yellow-500/8 border-yellow-500/30 shadow-lg shadow-yellow-500/5"
                    : "bg-zinc-900/60 border-white/6"
                )}
              >
                {/* Rank / position */}
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-lg font-black",
                  i === 0 ? "bg-yellow-500/15 text-yellow-400" :
                  i === 1 ? "bg-zinc-600/20 text-zinc-400" :
                  i === 2 ? "bg-orange-700/15 text-orange-400" :
                  "bg-white/5 text-zinc-500"
                )}>
                  {i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}
                </div>

                {/* Photo or initial */}
                {record.image
                  ? <img src={record.image} alt="" className="w-12 h-12 rounded-xl object-cover ring-2 ring-white/10 flex-shrink-0" />
                  : (
                    <div className="w-12 h-12 rounded-xl bg-zinc-800 flex items-center justify-center font-black text-lg text-zinc-400 flex-shrink-0">
                      {getEmpName(record.employee_id).charAt(0)}
                    </div>
                  )
                }

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={cn("font-bold text-sm", isMe ? "text-yellow-300" : "text-zinc-200")}>
                      {getEmpName(record.employee_id)}
                    </span>
                    {isMe && (
                      <span className="text-[10px] font-bold text-yellow-500 bg-yellow-500/10 border border-yellow-500/20 rounded-full px-2 py-0.5">
                        أنت ⭐
                      </span>
                    )}
                  </div>
                  {record.notes && (
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">{record.notes}</p>
                  )}
                </div>

                {/* Month badge */}
                <div className="flex-shrink-0 text-left">
                  <span className={cn(
                    "text-xs font-bold px-3 py-1.5 rounded-xl",
                    isMe ? "bg-yellow-500/15 text-yellow-400 border border-yellow-500/20" : "bg-white/6 text-zinc-400 border border-white/8"
                  )}>
                    {formatMonthAr(record.month)}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Sub-page: My Achievements ────────────────────────────────────────────────

interface BadgeDef {
  id: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
  unlocked: boolean;
  color: string;
  glow: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
}

function AchievementsTab({ employeeId }: { employeeId: string }) {
  const [currentLb, setCurrentLb] = useState<LeaderboardData | null>(null);
  const [hallOfFame, setHallOfFame] = useState<EmployeeOfMonth[]>([]);
  const [prevLb, setPrevLb] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cm = getCurrentMonth();
    const pm = prevMonth(cm);
    Promise.all([
      api.getLeaderboard(cm),
      api.getLeaderboard(pm),
      api.getEmployeeOfMonth(),
    ]).then(([c, p, hof]) => {
      setCurrentLb(c as LeaderboardData);
      setPrevLb(p as LeaderboardData);
      setHallOfFame((hof as EmployeeOfMonth[]) || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const myCurrentEntry = currentLb?.leaderboard.find(e => e.employeeId === employeeId);
  const myPrevEntry = prevLb?.leaderboard.find(e => e.employeeId === employeeId);
  const myEomWins = hallOfFame.filter(r => r.employee_id === employeeId);

  const badges = useMemo<BadgeDef[]>(() => {
    const e = myCurrentEntry;
    const pe = myPrevEntry;

    return [
      {
        id: 'eom',
        icon: <Crown size={26} />,
        title: 'موظف الشهر',
        desc: myEomWins.length > 0
          ? `حصلت عليها ${myEomWins.length} ${myEomWins.length === 1 ? 'مرة' : 'مرات'}`
          : 'احتل المركز الأول ويُكرّمك المدير',
        unlocked: myEomWins.length > 0,
        color: 'text-yellow-400',
        glow: 'shadow-yellow-500/30',
        rarity: 'legendary',
      },
      {
        id: 'top1',
        icon: <Trophy size={26} />,
        title: 'المتصدر 🏆',
        desc: e && e.rank === 1 && e.sessionCount > 0 ? 'أنت الأول هذا الشهر!' : 'احتل المركز الأول في أي شهر',
        unlocked: (e?.rank === 1 && (e?.sessionCount ?? 0) > 0) || myEomWins.length > 0,
        color: 'text-yellow-400',
        glow: 'shadow-yellow-500/25',
        rarity: 'epic',
      },
      {
        id: 'podium',
        icon: <Medal size={26} />,
        title: 'منصة التتويج',
        desc: e && e.rank <= 3 && e.sessionCount > 0 ? `أنت في المركز ${e.rank} هذا الشهر` : 'احتل مركزاً بين الأوائل الثلاثة',
        unlocked: (e?.rank ?? 999) <= 3 && (e?.sessionCount ?? 0) > 0,
        color: 'text-emerald-400',
        glow: 'shadow-emerald-500/25',
        rarity: 'epic',
      },
      {
        id: 'perfect_quality',
        icon: <Shield size={26} />,
        title: 'جودة مثالية',
        desc: e && e.scores.quality >= 20 ? 'لا أخطاء هذا الشهر — رائع!' : 'أتمم الشهر بدون أي أخطاء (جودة 20/20)',
        unlocked: (e?.scores.quality ?? 0) >= 20 && (e?.sessionCount ?? 0) > 0,
        color: 'text-green-400',
        glow: 'shadow-green-500/25',
        rarity: 'rare',
      },
      {
        id: 'high_score',
        icon: <Star size={26} />,
        title: 'نجم الأداء',
        desc: e && e.total >= 80 ? `درجتك ${e.total}/100 هذا الشهر` : 'حقق نقاطاً ≥ 80/100 في أي شهر',
        unlocked: (e?.total ?? 0) >= 80,
        color: 'text-yellow-400',
        glow: 'shadow-yellow-500/20',
        rarity: 'rare',
      },
      {
        id: 'committed',
        icon: <Target size={26} />,
        title: 'ملتزم',
        desc: e && e.scores.commitment >= 8 ? `التزام ${e.scores.commitment}/10 هذا الشهر` : 'سجّل نقاط التزام ≥ 8/10',
        unlocked: (e?.scores.commitment ?? 0) >= 8,
        color: 'text-purple-400',
        glow: 'shadow-purple-500/20',
        rarity: 'common',
      },
      {
        id: 'speed_demon',
        icon: <Zap size={26} />,
        title: 'الصاروخ ⚡',
        desc: e && e.scores.speed >= 18 ? `سرعة ${e.scores.speed}/20 هذا الشهر` : 'حقق نقاط سرعة ≥ 18/20',
        unlocked: (e?.scores.speed ?? 0) >= 18,
        color: 'text-blue-400',
        glow: 'shadow-blue-500/20',
        rarity: 'rare',
      },
      {
        id: 'improved',
        icon: <TrendingUp size={26} />,
        title: 'في تصاعد',
        desc: pe && e && e.total > pe.total && pe.sessionCount > 0
          ? `تحسّنت من ${pe.total} إلى ${e.total} نقطة`
          : 'تفوّق على نقاطك في الشهر الماضي',
        unlocked: !!(pe && e && e.total > pe.total && pe.sessionCount > 0 && e.sessionCount > 0),
        color: 'text-teal-400',
        glow: 'shadow-teal-500/20',
        rarity: 'common',
      },
      {
        id: 'multi_eom',
        icon: <Sparkles size={26} />,
        title: 'الأسطورة ✨',
        desc: myEomWins.length >= 3 ? `موظف الشهر ${myEomWins.length} مرات!` : 'اكسب لقب موظف الشهر 3 مرات أو أكثر',
        unlocked: myEomWins.length >= 3,
        color: 'text-pink-400',
        glow: 'shadow-pink-500/30',
        rarity: 'legendary',
      },
    ];
  }, [myCurrentEntry, myPrevEntry, myEomWins]);

  const unlockedCount = badges.filter(b => b.unlocked).length;

  const rarityOrder = { legendary: 0, epic: 1, rare: 2, common: 3 };
  const sortedBadges = [...badges].sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    return rarityOrder[a.rarity] - rarityOrder[b.rarity];
  });

  const rarityLabel: Record<BadgeDef['rarity'], string> = {
    legendary: 'أسطوري',
    epic: 'نادر جداً',
    rare: 'نادر',
    common: 'عادي',
  };
  const rarityColor: Record<BadgeDef['rarity'], string> = {
    legendary: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
    epic: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
    rare: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    common: 'text-zinc-500 bg-white/5 border-white/8',
  };

  // Radar for current month scores
  const radarData = myCurrentEntry
    ? CRITERIA.map(c => ({
        subject: c.label,
        value: Math.round((myCurrentEntry.scores[c.key] / c.max) * 100),
        fullMark: 100,
      }))
    : null;

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 size={28} className="animate-spin text-purple-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-black text-white flex items-center gap-2">
            <Award size={18} className="text-purple-400" />
            إنجازاتي
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">وساماتك وإنجازاتك الشخصية</p>
        </div>
        <div className="bg-purple-500/10 border border-purple-500/20 rounded-2xl px-4 py-2 text-center">
          <p className="text-2xl font-black text-purple-400 tabular-nums">{unlockedCount}/{badges.length}</p>
          <p className="text-[10px] text-zinc-600">وسام مفتوح</p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="bg-zinc-900/70 border border-white/5 rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-zinc-500">تقدمك في الإنجازات</span>
          <span className="text-xs font-bold text-purple-400">{Math.round((unlockedCount / badges.length) * 100)}%</span>
        </div>
        <div className="h-2.5 bg-zinc-800 rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${(unlockedCount / badges.length) * 100}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full"
          />
        </div>
        <div className="flex justify-between mt-1.5">
          {[0, 25, 50, 75, 100].map(n => (
            <span key={n} className="text-[9px] text-zinc-700">{n}%</span>
          ))}
        </div>
      </div>

      {/* Current month radar + score */}
      {myCurrentEntry && myCurrentEntry.sessionCount > 0 && radarData && (
        <div className="bg-zinc-900/70 border border-white/5 rounded-2xl p-5">
          <p className="text-xs font-bold text-zinc-500 mb-4 flex items-center gap-2">
            <Activity size={13} className="text-emerald-400" />
            أداؤك الشهر الحالي — {myCurrentEntry.total}/100 نقطة
          </p>
          <div className="flex items-center gap-4 flex-wrap">
            <ResponsiveContainer width={160} height={140}>
              <RadarChart data={radarData} margin={{ top: 0, right: 10, bottom: 0, left: 10 }}>
                <PolarGrid stroke="#27272a" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#52525b', fontSize: 9 }} />
                <Radar name="score" dataKey="value" stroke="#a855f7" fill="#a855f7" fillOpacity={0.2} strokeWidth={2} />
              </RadarChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2 min-w-[140px]">
              {CRITERIA.map(c => (
                <div key={c.key} className="flex items-center gap-2">
                  <c.icon size={12} className={c.color} />
                  <span className="text-xs text-zinc-500 w-14">{c.label}</span>
                  <ScoreBar value={myCurrentEntry.scores[c.key]} max={c.max} color={c.bar} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Badges grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {sortedBadges.map((badge, i) => (
          <motion.div
            key={badge.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className={cn(
              "relative rounded-2xl border p-4 flex items-start gap-3 overflow-hidden transition-all",
              badge.unlocked
                ? `bg-zinc-900/80 border-white/10 shadow-lg ${badge.glow}`
                : "bg-zinc-900/40 border-white/4 opacity-50 grayscale"
            )}
          >
            {/* Glow blob for unlocked */}
            {badge.unlocked && (
              <div className={cn("absolute top-0 right-0 w-20 h-20 rounded-full blur-2xl opacity-20", badge.glow.replace('shadow-', 'bg-'))} />
            )}

            {/* Icon */}
            <div className={cn(
              "relative w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0",
              badge.unlocked ? "bg-white/6 border border-white/10" : "bg-white/3 border border-white/5"
            )}>
              <span className={badge.unlocked ? badge.color : 'text-zinc-700'}>
                {badge.icon}
              </span>
              {badge.unlocked && (
                <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-zinc-900 flex items-center justify-center">
                  <CheckCircle2 size={9} className="text-black" strokeWidth={3} />
                </span>
              )}
            </div>

            {/* Text */}
            <div className="flex-1 min-w-0 relative">
              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                <p className={cn("font-bold text-sm", badge.unlocked ? "text-zinc-100" : "text-zinc-600")}>
                  {badge.title}
                </p>
                <span className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded-full border", rarityColor[badge.rarity])}>
                  {rarityLabel[badge.rarity]}
                </span>
              </div>
              <p className={cn("text-xs leading-snug", badge.unlocked ? "text-zinc-400" : "text-zinc-700")}>
                {badge.desc}
              </p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* EOM wins timeline */}
      {myEomWins.length > 0 && (
        <div className="bg-gradient-to-l from-yellow-500/8 to-transparent border border-yellow-500/20 rounded-2xl p-5">
          <h4 className="text-sm font-bold text-yellow-400 mb-3 flex items-center gap-2">
            <Crown size={14} />
            تاريخ تكريماتك
          </h4>
          <div className="flex flex-wrap gap-2">
            {myEomWins.map(w => (
              <span key={w.id} className="text-xs font-bold bg-yellow-500/12 border border-yellow-500/20 text-yellow-300 rounded-xl px-3 py-1.5">
                🏆 {formatMonthAr(w.month)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

type SubTab = 'leaderboard' | 'hall-of-fame' | 'achievements';

export default function EmployeeExcellencePage() {
  const { user } = useAuth();
  const [sub, setSub] = useState<SubTab>('leaderboard');

  const employeeId = user?.employee_id || '';

  const subTabs: { id: SubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'leaderboard',   label: 'لوحة الترتيب',   icon: <BarChart2 size={15} /> },
    { id: 'hall-of-fame',  label: 'موظف الشهر',      icon: <Trophy size={15} /> },
    { id: 'achievements',  label: 'إنجازاتي',         icon: <Award size={15} /> },
  ];

  return (
    <div className="space-y-6" dir="rtl">
      {/* Page header */}
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-yellow-500/12 border border-yellow-500/20 flex items-center justify-center flex-shrink-0">
          <Flame size={22} className="text-yellow-400" />
        </div>
        <div>
          <h2 className="text-xl font-black text-white">التميز والإنجازات</h2>
          <p className="text-xs text-zinc-500">ترتيبك، تكريماتك، ووساماتك الشخصية</p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex bg-white/5 border border-white/6 rounded-2xl p-1 gap-1">
        {subTabs.map(t => (
          <button
            key={t.id}
            onClick={() => setSub(t.id)}
            className={cn(
              "relative flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
              sub === t.id ? "text-black" : "text-zinc-400 hover:text-zinc-200"
            )}
          >
            {sub === t.id && (
              <motion.span
                layoutId="excellence-pill"
                className="absolute inset-0 bg-yellow-400 rounded-xl"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10">{t.icon}</span>
            <span className="relative z-10 hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={sub}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
        >
          {sub === 'leaderboard'  && <LeaderboardTab employeeId={employeeId} />}
          {sub === 'hall-of-fame' && <HallOfFameTab employeeId={employeeId} />}
          {sub === 'achievements' && <AchievementsTab employeeId={employeeId} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
