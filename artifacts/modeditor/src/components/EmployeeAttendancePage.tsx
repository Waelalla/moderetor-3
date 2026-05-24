import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { AttendanceRecord, Employee } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  LogIn, LogOut, Coffee, CoffeeIcon, Clock, CheckCircle2, XCircle,
  AlertTriangle, Timer, CalendarDays, TrendingUp, Loader2,
  ChevronDown, ChevronUp, Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function fmtMins(m: number) {
  const h = Math.floor(m / 60), min = m % 60;
  if (h === 0) return `${min} د`;
  if (min === 0) return `${h} س`;
  return `${h} س ${min} د`;
}
function timeDiffMins(a: string, b: string) {
  const [ah, am] = a.split(':').map(Number);
  const [bh, bm] = b.split(':').map(Number);
  return (bh * 60 + bm) - (ah * 60 + am);
}
function fmt12(hhmm?: string) {
  if (!hhmm) return undefined;
  const [h, m] = hhmm.split(':').map(Number);
  const period = h < 12 ? 'صباحاً' : 'مساءً';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

const STATUS_MAP: Record<string, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  pending:    { label: 'لم يتم التسجيل', color: 'text-zinc-400',   bg: 'bg-zinc-800/60 border-zinc-700',   icon: <Clock size={16} /> },
  present:    { label: 'حاضر',            color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30', icon: <CheckCircle2 size={16} /> },
  full_day:   { label: 'يوم كامل',        color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30', icon: <CheckCircle2 size={16} /> },
  late:       { label: 'متأخر',           color: 'text-amber-400',   bg: 'bg-amber-500/10 border-amber-500/30',    icon: <AlertTriangle size={16} /> },
  absent:     { label: 'غائب',            color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/30',        icon: <XCircle size={16} /> },
  left_early: { label: 'غادر مبكراً',    color: 'text-orange-400',  bg: 'bg-orange-500/10 border-orange-500/30', icon: <AlertTriangle size={16} /> },
};

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_MAP[status] || STATUS_MAP.pending;
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border', s.color, s.bg)}>
      {s.icon}{s.label}
    </span>
  );
}

function LiveClock() {
  const [time, setTime] = useState(nowHHMM());
  useEffect(() => {
    const t = setInterval(() => setTime(nowHHMM()), 10000);
    return () => clearInterval(t);
  }, []);
  return <span>{time}</span>;
}

export default function EmployeeAttendancePage() {
  useAuth();
  const [today, setToday] = useState<AttendanceRecord | null>(null);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [empProfile, setEmpProfile] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const todayStr = new Date().toISOString().slice(0, 10);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 3000);
  };

  const load = useCallback(async () => {
    try {
      const [rec, hist, profile] = await Promise.all([
        api.getTodayAttendance(),
        api.getMyAttendance(),
        api.getEmployeeProfile(),
      ]);
      setToday(rec);
      setHistory(hist || []);
      setEmpProfile(profile?.employee || null);
    } catch { } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const isClockedIn  = !!today?.clock_in;
  const isClockedOut = !!today?.clock_out;
  const isOnBreak    = !!today?.break_start && !today?.break_end;
  const isAbsent     = today?.status === 'absent';

  const workMins = today?.total_work_minutes || 0;
  const breakMins = today?.break_minutes || 0;

  // Live elapsed since clock-in (if not yet clocked out)
  // Must be declared before any early return to follow Rules of Hooks
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!isClockedIn || isClockedOut) { setElapsed(workMins); return; }
    const calc = () => {
      const diff = timeDiffMins(today!.clock_in!, nowHHMM());
      setElapsed(Math.max(0, diff - breakMins));
    };
    calc();
    const t = setInterval(calc, 30000);
    return () => clearInterval(t);
  }, [today, isClockedIn, isClockedOut, workMins, breakMins]);

  const act = async (fn: () => Promise<AttendanceRecord>, label: string) => {
    setActing(true);
    try {
      const rec = await fn();
      setToday(rec);
      await load();
      showMsg('ok', `تم ${label} بنجاح ✓`);
    } catch (e: any) {
      showMsg('err', e.message || `فشل ${label}`);
    } finally { setActing(false); }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={32} className="animate-spin text-emerald-500" />
      </div>
    );
  }

  const shiftStart = empProfile?.shiftStartTime;
  const shiftEnd   = empProfile?.shiftEndTime;

  const pastDays = history.filter(r => r.date !== todayStr);
  const presentDays = pastDays.filter(r => ['present','full_day','late','left_early'].includes(r.status)).length;
  const absentDays  = pastDays.filter(r => r.status === 'absent').length;
  const totalDays   = pastDays.length;

  return (
    <div className="space-y-5 pb-24" dir="rtl">
      {/* Toast */}
      <AnimatePresence>
        {msg && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className={cn(
              'fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl text-sm font-bold border flex items-center gap-2',
              msg.type === 'ok' ? 'bg-emerald-950 border-emerald-600 text-emerald-300' : 'bg-red-950 border-red-600 text-red-300'
            )}
          >
            {msg.type === 'ok' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
            {msg.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">الحضور والالتزام</h1>
        <p className="text-zinc-500 mt-1">
          {new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* Shift info */}
      {(shiftStart || shiftEnd) && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-3 flex flex-wrap gap-4 text-sm">
          <div className="flex items-center gap-2 text-zinc-400">
            <Info size={14} className="text-blue-400" />
            <span className="text-zinc-500">الشفت:</span>
          </div>
          {shiftStart && (
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500 text-xs">بداية</span>
              <span className="font-bold text-white">{shiftStart}</span>
            </div>
          )}
          {shiftEnd && (
            <div className="flex items-center gap-1.5">
              <span className="text-zinc-500 text-xs">نهاية</span>
              <span className="font-bold text-white">{shiftEnd}</span>
            </div>
          )}
          {empProfile?.baseBreakMinutes > 0 && (
            <div className="flex items-center gap-1.5">
              <CoffeeIcon size={13} className="text-amber-400" />
              <span className="text-zinc-500 text-xs">بريك</span>
              <span className="font-bold text-amber-400">{empProfile.baseBreakMinutes} د</span>
            </div>
          )}
        </div>
      )}

      {/* Today's status card */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold text-lg">اليوم</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-zinc-500 text-sm"><LiveClock /></span>
            <StatusBadge status={today?.status || 'pending'} />
          </div>
        </div>

        {/* Time chips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <TimeChip label="وقت الحضور"   value={fmt12(today?.clock_in)}    color="text-emerald-400" icon={<LogIn size={14} />} />
          <TimeChip label="وقت الانصراف" value={fmt12(today?.clock_out)}   color="text-red-400"     icon={<LogOut size={14} />} />
          <TimeChip label="وقت البريك"    value={fmt12(today?.break_start)} color="text-amber-400"   icon={<Coffee size={14} />} />
          <TimeChip label="ساعات العمل"   value={isClockedIn ? fmtMins(elapsed) : undefined} color="text-blue-400" icon={<Timer size={14} />} />
        </div>

        {/* Break in progress indicator */}
        {isOnBreak && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl px-4 py-3"
          >
            <Coffee size={18} className="text-amber-400 animate-bounce" />
            <div>
              <p className="text-sm font-bold text-amber-400">البريك شغال دلوقتي</p>
              <p className="text-xs text-zinc-500">اضغط "انهاء البريك" لما ترجع</p>
            </div>
          </motion.div>
        )}

        {/* Action buttons */}
        {!isAbsent && (
          <div className="grid grid-cols-2 gap-3">
            {/* Clock In */}
            <ActionButton
              onClick={() => act(api.clockIn, 'تسجيل الحضور')}
              disabled={acting || isClockedIn}
              done={isClockedIn}
              color="emerald"
              icon={<LogIn size={20} />}
              label={isClockedIn ? `حاضر منذ ${fmt12(today?.clock_in)}` : 'تسجيل الحضور'}
              doneLabel={`حضرت ${fmt12(today?.clock_in)}`}
            />

            {/* Clock Out */}
            <ActionButton
              onClick={() => act(api.clockOut, 'تسجيل الانصراف')}
              disabled={acting || !isClockedIn || isClockedOut}
              done={isClockedOut}
              color="red"
              icon={<LogOut size={20} />}
              label={isClockedOut ? `انصرفت ${fmt12(today?.clock_out)}` : 'تسجيل الانصراف'}
              doneLabel={`انصرفت ${fmt12(today?.clock_out)}`}
            />

            {/* Break */}
            {isClockedIn && !isClockedOut && (
              <>
                <ActionButton
                  onClick={() => act(isOnBreak ? api.breakEnd : api.breakStart, isOnBreak ? 'إنهاء البريك' : 'بدء البريك')}
                  disabled={acting}
                  done={false}
                  color={isOnBreak ? 'blue' : 'amber'}
                  icon={<Coffee size={20} />}
                  label={isOnBreak ? 'إنهاء البريك ☕ ارجع شغل' : 'بدء البريك ☕'}
                  doneLabel=""
                  className="col-span-2"
                />
              </>
            )}
          </div>
        )}

        {isAbsent && (
          <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-2xl px-4 py-3">
            <XCircle size={18} className="text-red-400" />
            <p className="text-sm font-semibold text-red-400">تم تسجيلك غائب اليوم{today?.notes ? ` — ${today.notes}` : ''}</p>
          </div>
        )}
      </div>

      {/* Quick stats */}
      {totalDays > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="أيام حاضر" value={presentDays} color="text-emerald-400" />
          <StatCard label="أيام غائب"  value={absentDays}  color="text-red-400" />
          <StatCard label="نسبة الالتزام" value={totalDays > 0 ? `${Math.round((presentDays / totalDays) * 100)}%` : '—'} color="text-blue-400" />
        </div>
      )}

      {/* History toggle */}
      {pastDays.length > 0 && (
        <div className="space-y-3">
          <button
            onClick={() => setShowHistory(p => !p)}
            className="w-full flex items-center justify-between px-4 py-3 bg-zinc-950 border border-zinc-800 rounded-2xl text-sm font-medium text-zinc-300 hover:border-zinc-600 transition-all"
          >
            <div className="flex items-center gap-2">
              <CalendarDays size={16} className="text-blue-400" />
              سجل الحضور السابق ({pastDays.length} يوم)
            </div>
            {showHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          <AnimatePresence>
            {showHistory && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="space-y-2">
                  {pastDays.slice(0, 30).map(rec => (
                    <div key={rec.id} className="bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CalendarDays size={14} className="text-zinc-600" />
                        <span className="text-sm font-medium">{rec.date}</span>
                      </div>
                      <div className="flex items-center gap-3 flex-wrap">
                        {rec.clock_in && <span className="text-xs text-zinc-500">حضور: <span className="text-emerald-400 font-bold">{fmt12(rec.clock_in)}</span></span>}
                        {rec.clock_out && <span className="text-xs text-zinc-500">انصراف: <span className="text-red-400 font-bold">{fmt12(rec.clock_out)}</span></span>}
                        {rec.total_work_minutes > 0 && <span className="text-xs text-zinc-500">عمل: <span className="text-blue-400 font-bold">{fmtMins(rec.total_work_minutes)}</span></span>}
                        <StatusBadge status={rec.status} />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function TimeChip({ label, value, color, icon }: { label: string; value?: string; color: string; icon: React.ReactNode }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl px-3 py-3 text-center">
      <div className={cn("flex items-center justify-center gap-1 mb-1", color)}>{icon}</div>
      <p className="text-[10px] text-zinc-500 mb-1">{label}</p>
      <p className={cn("text-sm font-bold", value ? color : 'text-zinc-700')}>
        {value || '——'}
      </p>
    </div>
  );
}

function ActionButton({
  onClick, disabled, done, color, icon, label, doneLabel, className = ''
}: {
  onClick: () => void;
  disabled: boolean;
  done: boolean;
  color: 'emerald' | 'red' | 'amber' | 'blue';
  icon: React.ReactNode;
  label: string;
  doneLabel: string;
  className?: string;
}) {
  const colors = {
    emerald: { active: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-500/20', done: 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-500', disabled: 'bg-zinc-900 border border-zinc-800 text-zinc-600' },
    red:     { active: 'bg-red-600 hover:bg-red-500 text-white shadow-red-500/20',             done: 'bg-red-500/10 border border-red-500/30 text-red-500',               disabled: 'bg-zinc-900 border border-zinc-800 text-zinc-600' },
    amber:   { active: 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-500/20',       done: 'bg-amber-500/10 border border-amber-500/30 text-amber-500',         disabled: 'bg-zinc-900 border border-zinc-800 text-zinc-600' },
    blue:    { active: 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/20',          done: 'bg-blue-500/10 border border-blue-500/30 text-blue-500',             disabled: 'bg-zinc-900 border border-zinc-800 text-zinc-600' },
  };
  const c = colors[color];
  const cls = done ? c.done : disabled ? c.disabled : c.active;
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex items-center justify-center gap-2 py-4 px-4 rounded-2xl font-bold text-sm transition-all shadow-lg',
        cls, className
      )}
    >
      {icon}
      <span>{done ? doneLabel : label}</span>
    </button>
  );
}

function StatCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 text-center">
      <p className={cn('text-2xl font-black mb-1', color)}>{value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}
