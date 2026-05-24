import React, { useState, useEffect, useCallback } from 'react';
import {
  Trophy, Star, Users, ChevronLeft, ChevronRight,
  RefreshCw, CheckCircle2, Trash2, Crown,
  Zap, Clock, Target, TrendingUp, Shield, FileDown, Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { api } from '../api';
import { generateMonthlyReportHTML } from '../utils/generateMonthlyReport';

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
  created_by: string | null;
}

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
  '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
  '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
};

const EN_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthAr(month: string) {
  const [year, m] = month.split('-');
  return `${ARABIC_MONTHS[m] || m} ${year}`;
}

function formatMonthEn(month: string) {
  const [year, m] = month.split('-');
  return `${EN_MONTHS[parseInt(m) - 1]} ${year}`;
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

const CRITERIA = [
  { key: 'effectiveness', label: 'الفاعلية', max: 40, icon: Zap, color: 'text-yellow-400', bar: 'bg-yellow-400' },
  { key: 'speed',         label: 'السرعة',   max: 20, icon: Clock, color: 'text-blue-400',   bar: 'bg-blue-400' },
  { key: 'quality',       label: 'الجودة',   max: 20, icon: Shield, color: 'text-green-400', bar: 'bg-green-400' },
  { key: 'commitment',    label: 'الالتزام', max: 10, icon: Target, color: 'text-purple-400', bar: 'bg-purple-400' },
  { key: 'achievement',   label: 'الإنجاز',  max: 10, icon: TrendingUp, color: 'text-orange-400', bar: 'bg-orange-400' },
] as const;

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
      <span className="text-xs text-zinc-400 w-8 text-left">{value}</span>
    </div>
  );
}

function Avatar({ name, pic, size = 'md' }: { name: string; pic?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'lg' ? 'w-20 h-20 text-2xl' : size === 'sm' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm';
  if (pic) return <img src={pic} alt={name} className={cn(sz, 'rounded-full object-cover')} />;
  return (
    <div className={cn(sz, 'rounded-full bg-zinc-700 flex items-center justify-center font-bold text-zinc-300')}>
      {name.charAt(0)}
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-lg">🥇</span>;
  if (rank === 2) return <span className="text-lg">🥈</span>;
  if (rank === 3) return <span className="text-lg">🥉</span>;
  return <span className="text-zinc-500 text-sm font-bold">{rank}</span>;
}

export default function EmployeeOfMonthPage() {
  const { isAdmin, user } = useAuth();
  const { employees, settings } = useData();

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [lbData, setLbData] = useState<LeaderboardData | null>(null);
  const [loadingLb, setLoadingLb] = useState(false);
  const [hallOfFame, setHallOfFame] = useState<EmployeeOfMonth[]>([]);
  const [showHallOfFame, setShowHallOfFame] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadLeaderboard = useCallback(async (month: string) => {
    setLoadingLb(true);
    try {
      const data = await api.getLeaderboard(month) as LeaderboardData;
      setLbData(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingLb(false);
    }
  }, []);

  const loadHallOfFame = useCallback(async () => {
    try {
      const data = await api.getEmployeeOfMonth() as EmployeeOfMonth[];
      setHallOfFame(data || []);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard(selectedMonth);
    loadHallOfFame();
  }, []);

  useEffect(() => {
    loadLeaderboard(selectedMonth);
  }, [selectedMonth]);

  const handleMonthChange = (dir: 'prev' | 'next') => {
    setSelectedMonth(dir === 'prev' ? prevMonth(selectedMonth) : nextMonth(selectedMonth));
  };

  const confirmedThisMonth = hallOfFame.find(r => r.month === selectedMonth);

  const handleConfirm = async () => {
    if (!lbData?.suggested || !isAdmin) return;
    const emp = lbData.suggested;
    if (!confirm(`تأكيد تكريم ${emp.employeeName} كموظف شهر ${formatMonthAr(selectedMonth)}؟`)) return;
    setConfirming(true);
    try {
      await api.saveEmployeeOfMonth({
        id: `eom-${selectedMonth}-${Date.now()}`,
        employee_id: emp.employeeId,
        month: selectedMonth,
        notes: `المركز الأول بـ ${emp.total} نقطة من 100`,
        image: emp.profilePic || null,
      });
      await loadHallOfFame();
    } catch (e) {
      console.error(e);
    } finally {
      setConfirming(false);
    }
  };

  const handleExportPDF = async () => {
    if (!lbData || lbData.leaderboard.length === 0) return;
    setExporting(true);
    try {
      const html = generateMonthlyReportHTML({
        month: selectedMonth,
        leaderboard: lbData.leaderboard,
        confirmedWinnerId: confirmedThisMonth?.employee_id || null,
        companyName: settings.name || 'نظام المديريتور',
        managerName: settings.managerName || '',
        logoBase64: settings.logo || '',
        generatedBy: user?.username || 'المدير',
      });
      const win = window.open('', '_blank', 'width=900,height=700');
      if (win) {
        win.document.write(html);
        win.document.close();
      }
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmedThisMonth || !isAdmin) return;
    if (!confirm('إلغاء تكريم هذا الشهر؟')) return;
    try {
      await api.deleteEmployeeOfMonth(confirmedThisMonth.id);
      await loadHallOfFame();
    } catch (e) {
      console.error(e);
    }
  };

  const suggested = lbData?.suggested;
  const leaderboard = lbData?.leaderboard || [];
  const hasData = leaderboard.some(e => e.sessionCount > 0);

  return (
    <div className="space-y-6" dir="rtl">

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <Trophy className="text-yellow-400" size={28} />
            نظام موظف الشهر
            <span className="text-zinc-500 font-normal text-base">(Employee of the Month)</span>
          </h2>
          <p className="text-zinc-500 mt-1 text-sm">تحليل تلقائي للأداء واختيار المتميزين</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            disabled={exporting || !lbData || lbData.leaderboard.length === 0}
            title="تصدير تقرير PDF لهذا الشهر"
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-700/50 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 hover:border-emerald-500/60 text-sm font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {exporting ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
            تصدير PDF
          </button>
          <button
            onClick={() => setShowHallOfFame(!showHallOfFame)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium transition-all',
              showHallOfFame
                ? 'bg-yellow-500/20 border-yellow-500/50 text-yellow-400'
                : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-yellow-500/40'
            )}
          >
            <Crown size={16} />
            قاعة المشاهير
          </button>
        </div>
      </div>

      {/* Month Navigator */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => handleMonthChange('prev')}
          className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white transition-all"
        >
          <ChevronRight size={16} />
        </button>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-5 py-2 text-sm font-semibold text-white min-w-[140px] text-center">
          {formatMonthEn(selectedMonth)}
        </div>
        <button
          onClick={() => handleMonthChange('next')}
          disabled={selectedMonth >= getCurrentMonth()}
          className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white transition-all disabled:opacity-40"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          onClick={() => loadLeaderboard(selectedMonth)}
          disabled={loadingLb}
          className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-zinc-400 hover:text-white transition-all"
        >
          <RefreshCw size={15} className={cn(loadingLb && 'animate-spin')} />
        </button>
      </div>

      {/* Hall of Fame Panel */}
      <AnimatePresence>
        {showHallOfFame && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-zinc-900/80 border border-yellow-500/20 rounded-2xl p-5">
              <h3 className="text-base font-bold text-yellow-400 flex items-center gap-2 mb-4">
                <Crown size={16} />
                قاعة المشاهير — الفائزون السابقون
              </h3>
              {hallOfFame.length === 0 ? (
                <p className="text-zinc-600 text-sm text-center py-4">لا يوجد فائزون مسجلون بعد</p>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {hallOfFame.map(record => {
                    const emp = employees.find(e => e.id === record.employee_id);
                    return (
                      <div
                        key={record.id}
                        className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-3 flex items-center gap-3"
                      >
                        <Avatar name={emp?.name || '؟'} pic={emp?.profilePic} size="sm" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{emp?.name || record.employee_id}</p>
                          <p className="text-xs text-zinc-500">{formatMonthAr(record.month)}</p>
                        </div>
                        {isAdmin && (
                          <button
                            onClick={() => api.deleteEmployeeOfMonth(record.id).then(loadHallOfFame)}
                            className="text-zinc-700 hover:text-red-400 transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content: Suggested + Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Left: Suggested Employee of the Month */}
        <div className="lg:col-span-1">
          <div className={cn(
            'rounded-2xl border p-5 h-full flex flex-col',
            confirmedThisMonth
              ? 'bg-gradient-to-b from-yellow-500/10 to-zinc-900 border-yellow-500/30'
              : 'bg-zinc-900 border-zinc-800'
          )}>
            <div className="flex items-center gap-2 mb-4">
              <Star size={16} className="text-yellow-400" fill="currentColor" />
              <span className="text-sm font-bold text-zinc-200">
                {confirmedThisMonth ? 'موظف الشهر الرسمي' : 'موظف الشهر المقترح'}
              </span>
            </div>

            {loadingLb ? (
              <div className="flex-1 flex items-center justify-center">
                <RefreshCw size={24} className="text-zinc-600 animate-spin" />
              </div>
            ) : !hasData ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 py-8">
                <div className="w-20 h-20 rounded-full bg-zinc-800 border-2 border-zinc-700 flex items-center justify-center">
                  <Users size={32} className="text-zinc-600" />
                </div>
                <p className="text-zinc-500 text-sm text-center">لا توجد بيانات كافية لهذا الشهر</p>
              </div>
            ) : (() => {
              const winner = confirmedThisMonth
                ? { ...suggested, employeeName: employees.find(e => e.id === confirmedThisMonth.employee_id)?.name || '' }
                : suggested;
              const emp = employees.find(e => e.id === (confirmedThisMonth?.employee_id || suggested?.employeeId));

              return (
                <div className="flex-1 flex flex-col items-center gap-4 py-2">
                  <div className="relative">
                    <Avatar name={emp?.name || winner?.employeeName || '؟'} pic={emp?.profilePic} size="lg" />
                    <div className="absolute -bottom-1 -right-1 bg-yellow-500 rounded-full p-1">
                      <Star size={12} fill="black" className="text-black" />
                    </div>
                    {confirmedThisMonth && (
                      <div className="absolute -top-2 -left-2 bg-yellow-500/20 border border-yellow-500/50 rounded-full p-1">
                        <Crown size={12} className="text-yellow-400" />
                      </div>
                    )}
                  </div>

                  <div className="text-center">
                    <h3 className="text-xl font-bold text-white">
                      {emp?.name || winner?.employeeName}
                    </h3>
                    <p className="text-zinc-500 text-xs mt-0.5">{formatMonthAr(selectedMonth)}</p>
                    {suggested && (
                      <div className="mt-3 bg-zinc-800/60 rounded-xl px-4 py-2.5">
                        <p className="text-3xl font-bold text-yellow-400">{suggested.total}</p>
                        <p className="text-zinc-500 text-xs">/ 100 نقطة</p>
                      </div>
                    )}
                  </div>

                  {suggested && (
                    <div className="w-full space-y-2 mt-1">
                      {CRITERIA.map(c => (
                        <div key={c.key} className="flex items-center gap-2">
                          <c.icon size={12} className={cn('flex-shrink-0', c.color)} />
                          <span className="text-xs text-zinc-500 w-14">{c.label}</span>
                          <ScoreBar
                            value={suggested.scores[c.key]}
                            max={c.max}
                            color={c.bar}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {isAdmin && !confirmedThisMonth && suggested && (
                    <button
                      onClick={handleConfirm}
                      disabled={confirming}
                      className="w-full mt-2 flex items-center justify-center gap-2 bg-yellow-500 hover:bg-yellow-400 text-black font-bold py-2.5 rounded-xl text-sm transition-all disabled:opacity-50"
                    >
                      {confirming ? (
                        <RefreshCw size={14} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={14} />
                      )}
                      تأكيد التكريم
                    </button>
                  )}

                  {isAdmin && confirmedThisMonth && (
                    <button
                      onClick={handleDeleteConfirmed}
                      className="w-full mt-2 flex items-center justify-center gap-2 text-xs text-red-400 hover:bg-red-400/10 border border-red-400/20 py-2 rounded-xl transition-all"
                    >
                      <Trash2 size={12} />
                      إلغاء التكريم
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Right: Leaderboard Table */}
        <div className="lg:col-span-2">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-zinc-400" />
                <span className="font-bold text-white text-sm">
                  لوحة الترتيب لشهر {formatMonthAr(selectedMonth)}
                </span>
              </div>
              <span className="text-xs text-zinc-600">بناء على 5 معايير أداء</span>
            </div>

            {loadingLb ? (
              <div className="py-16 flex items-center justify-center">
                <RefreshCw size={24} className="text-zinc-600 animate-spin" />
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="py-16 text-center text-zinc-600 text-sm">
                لا يوجد موظفون مسجلون
              </div>
            ) : (
              <>
                {/* Table Header */}
                <div className="grid grid-cols-[40px_1fr_repeat(5,52px)_52px] gap-1 px-4 py-2 border-b border-zinc-800/60 text-xs text-zinc-600 text-center">
                  <span>الترتيب</span>
                  <span className="text-right">الموظف</span>
                  {CRITERIA.map(c => (
                    <span key={c.key} className={c.color}>{c.label} ({c.max})</span>
                  ))}
                  <span className="text-zinc-400 font-semibold">النقاط</span>
                </div>

                {/* Table Rows */}
                <div className="divide-y divide-zinc-800/40">
                  {leaderboard.map((entry, idx) => {
                    const isTop = entry.rank === 1 && entry.sessionCount > 0;
                    const isConfirmedWinner = confirmedThisMonth?.employee_id === entry.employeeId;
                    return (
                      <motion.div
                        key={entry.employeeId}
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        className={cn(
                          'grid grid-cols-[40px_1fr_repeat(5,52px)_52px] gap-1 px-4 py-3 items-center text-center transition-colors',
                          isTop && entry.sessionCount > 0 && 'bg-yellow-500/5',
                          isConfirmedWinner && 'bg-yellow-500/10',
                          'hover:bg-zinc-800/30'
                        )}
                      >
                        <div className="flex justify-center">
                          <RankBadge rank={entry.rank} />
                        </div>

                        <div className="flex items-center gap-2.5 text-right">
                          <Avatar name={entry.employeeName} pic={entry.profilePic} size="sm" />
                          <div>
                            <p className={cn('text-sm font-semibold', isConfirmedWinner ? 'text-yellow-300' : 'text-white')}>
                              {entry.employeeName}
                              {isConfirmedWinner && <Crown size={11} className="inline mr-1 text-yellow-400" />}
                            </p>
                            <p className="text-xs text-zinc-600">
                              {entry.sessionCount} جلسة · {entry.mistakeCount} خطأ
                            </p>
                          </div>
                        </div>

                        {CRITERIA.map(c => {
                          const val = entry.scores[c.key];
                          const pct = val / c.max;
                          return (
                            <div key={c.key} className="flex flex-col items-center gap-0.5">
                              <span className={cn(
                                'text-sm font-bold',
                                pct >= 0.8 ? c.color : pct >= 0.5 ? 'text-zinc-300' : 'text-zinc-600'
                              )}>
                                {val}
                              </span>
                              <div className="w-8 h-0.5 bg-zinc-800 rounded-full overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${Math.min(100, (val / c.max) * 100)}%` }}
                                  transition={{ duration: 0.5, delay: idx * 0.04 }}
                                  className={cn('h-full rounded-full', c.bar)}
                                />
                              </div>
                            </div>
                          );
                        })}

                        <div className={cn(
                          'font-bold text-base',
                          entry.sessionCount === 0 ? 'text-zinc-700' :
                          entry.rank === 1 ? 'text-yellow-400' :
                          entry.rank === 2 ? 'text-zinc-300' :
                          entry.rank === 3 ? 'text-orange-400' : 'text-zinc-400'
                        )}>
                          {entry.total}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Legend */}
                <div className="px-5 py-3 border-t border-zinc-800/60 flex flex-wrap gap-3">
                  {CRITERIA.map(c => (
                    <div key={c.key} className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <c.icon size={11} className={c.color} />
                      <span>{c.label} ({c.max} نقطة)</span>
                    </div>
                  ))}
                  <span className="text-xs text-zinc-700 mr-auto">المجموع الكلي: 100 نقطة</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Info cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {CRITERIA.map(c => (
          <div key={c.key} className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3.5 flex items-start gap-3">
            <div className={cn('p-2 rounded-lg bg-zinc-800')}>
              <c.icon size={14} className={c.color} />
            </div>
            <div>
              <p className="text-xs font-bold text-white">{c.label}</p>
              <p className="text-xs text-zinc-600 mt-0.5">حتى {c.max} نقطة</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
