import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { api } from '../api';
import { useData } from '../context/DataContext';
import {
  Activity, RefreshCw, ChevronDown, ChevronUp, CheckCircle2,
  Clock, Wifi, WifiOff, Bell, BellOff, User, MessageCircle,
  TrendingUp, TrendingDown, AlertCircle, Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { ar } from 'date-fns/locale';

// ── Types ─────────────────────────────────────────────────────────────────
interface Post {
  id: string;
  beforeCount: number;
  afterCount: number;
}
interface MsgLog {
  id: string;
  startTime: string;
  endTime: string;
  note?: string;
}
interface TaskTemplate {
  id: string;
  name: string;
}
interface CommentSession {
  id: string;
  date: string;
  posts: Post[];
  finalized: boolean;
  createdAt: string;
  updatedAt?: string;
  displayName?: string;
  userId?: number;
  msgLogs?: MsgLog[];
  completedTasks?: string[];
}
interface EmployeeMonitor {
  userId: number;
  username: string;
  displayName: string;
  employeeId: string;
  activeSession: CommentSession | null;
  finalizedSessions: CommentSession[];
  lastUpdated: string | null;
}
interface LiveData {
  date: string;
  employees: EmployeeMonitor[];
  fetchedAt: string;
}
interface ActivityEvent {
  id: string;
  time: string;
  displayName: string;
  type: 'post_added' | 'post_updated' | 'finalized' | 'session_started';
  detail: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────
function relativeTime(ts: string | null) {
  if (!ts) return '—';
  try { return formatDistanceToNow(parseISO(ts), { addSuffix: true, locale: ar }); }
  catch { return '—'; }
}

function sessionNet(session: CommentSession | null) {
  if (!session) return 0;
  return session.posts.reduce((s, p) => s + (p.afterCount - p.beforeCount), 0);
}

function totalComments(session: CommentSession | null) {
  if (!session) return 0;
  return session.posts.reduce((s, p) => s + p.afterCount, 0);
}

function calcMsgMinutes(msgLogs: MsgLog[] | undefined): number {
  if (!msgLogs || msgLogs.length === 0) return 0;
  return msgLogs.reduce((total, log) => {
    if (!log.startTime || !log.endTime) return total;
    const [sh, sm] = log.startTime.split(':').map(Number);
    const [eh, em] = log.endTime.split(':').map(Number);
    const diff = (eh * 60 + em) - (sh * 60 + sm);
    return total + (diff > 0 ? diff : 0);
  }, 0);
}

function fmtMinutes(mins: number): string {
  if (mins === 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}د`;
  if (m === 0) return `${h}س`;
  return `${h}س ${m}د`;
}

// ── Employee Card ─────────────────────────────────────────────────────────
function EmployeeCard({
  emp, isNew, hasUpdate, taskTemplates
}: {
  emp: EmployeeMonitor;
  isNew: boolean;
  hasUpdate: boolean;
  taskTemplates: TaskTemplate[];
}) {
  const [expanded, setExpanded] = useState(false);
  const active = emp.activeSession;
  const displaySession = active ?? emp.finalizedSessions[0] ?? null;
  const net = sessionNet(active);
  const total = totalComments(active);
  const status = !active && emp.finalizedSessions.length === 0 ? 'idle'
    : emp.finalizedSessions.length > 0 && !active ? 'done'
    : active ? 'working' : 'idle';

  const msgMins = calcMsgMinutes(displaySession?.msgLogs);
  const completedIds = new Set(displaySession?.completedTasks ?? []);
  const completedCount = completedIds.size;
  const totalTaskCount = taskTemplates.length;

  const statusConfig = {
    working: { dot: 'bg-emerald-500 animate-pulse', badge: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', label: 'يشتغل الآن' },
    done: { dot: 'bg-blue-500', badge: 'text-blue-400 bg-blue-500/10 border-blue-500/20', label: 'خلّص' },
    idle: { dot: 'bg-zinc-700', badge: 'text-zinc-500 bg-zinc-800 border-zinc-700', label: 'لا يوجد نشاط' },
  }[status];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "bg-zinc-950 border rounded-2xl overflow-hidden transition-all duration-300",
        hasUpdate ? "border-yellow-500/50 shadow-[0_0_16px_rgba(234,179,8,0.12)]" : "border-zinc-800",
        isNew && "border-emerald-500/40"
      )}
    >
      {/* Flash banner on update */}
      <AnimatePresence>
        {hasUpdate && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-yellow-500/10 border-b border-yellow-500/20 px-4 py-1.5 flex items-center gap-2"
          >
            <Bell size={12} className="text-yellow-400" />
            <span className="text-xs text-yellow-400 font-medium">تم التحديث للتو</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="p-5">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="relative">
            <div className="w-11 h-11 rounded-xl bg-zinc-800 flex items-center justify-center font-bold text-zinc-300 text-lg">
              {emp.displayName.charAt(0)}
            </div>
            <span className={cn("absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-zinc-950", statusConfig.dot)} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-zinc-100 truncate">{emp.displayName}</p>
            <p className="text-xs text-zinc-500">@{emp.username}</p>
          </div>
          <span className={cn("text-xs font-medium px-2.5 py-1 rounded-full border", statusConfig.badge)}>
            {statusConfig.label}
          </span>
        </div>

        {/* Stats row — comments */}
        {status !== 'idle' && (
          <div className="grid grid-cols-3 gap-2 mb-3">
            <div className="bg-zinc-900 rounded-xl p-3 text-center">
              <p className="text-[10px] text-zinc-500 mb-1">البوستات</p>
              <p className="text-lg font-black">{displaySession?.posts.length ?? 0}</p>
            </div>
            <div className="bg-zinc-900 rounded-xl p-3 text-center">
              <p className="text-[10px] text-zinc-500 mb-1">إجمالي</p>
              <p className="text-lg font-black text-blue-400">{active ? total : totalComments(emp.finalizedSessions[0])}</p>
            </div>
            <div className="bg-zinc-900 rounded-xl p-3 text-center">
              <p className="text-[10px] text-zinc-500 mb-1">الصافي</p>
              <p className={cn("text-lg font-black", net > 0 ? 'text-emerald-400' : net < 0 ? 'text-red-400' : 'text-zinc-400')}>
                {net >= 0 ? '+' : ''}{active ? net : sessionNet(emp.finalizedSessions[0])}
              </p>
            </div>
          </div>
        )}

        {/* Stats row — messages + tasks */}
        {status !== 'idle' && (msgMins > 0 || completedCount > 0) && (
          <div className="grid grid-cols-2 gap-2 mb-3">
            {/* Message time */}
            <div className="bg-zinc-900/70 border border-zinc-800/60 rounded-xl p-3 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-violet-500/10 flex items-center justify-center flex-shrink-0">
                <MessageCircle size={14} className="text-violet-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-zinc-500">وقت الرسائل</p>
                <p className="text-sm font-bold text-violet-400 leading-tight">
                  {msgMins > 0 ? fmtMinutes(msgMins) : '—'}
                </p>
                {(displaySession?.msgLogs?.length ?? 0) > 0 && (
                  <p className="text-[10px] text-zinc-600">{displaySession!.msgLogs!.length} فترة</p>
                )}
              </div>
            </div>

            {/* Completed tasks */}
            <div className="bg-zinc-900/70 border border-zinc-800/60 rounded-xl p-3 flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
                <CheckCircle2 size={14} className="text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-zinc-500">المهام</p>
                <p className="text-sm font-bold leading-tight">
                  <span className="text-emerald-400">{completedCount}</span>
                  {totalTaskCount > 0 && <span className="text-zinc-600"> / {totalTaskCount}</span>}
                </p>
                {totalTaskCount > 0 && (
                  <div className="mt-1 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${totalTaskCount > 0 ? (completedCount / totalTaskCount) * 100 : 0}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Last updated */}
        {emp.lastUpdated && (
          <p className="text-[10px] text-zinc-600 mb-3 flex items-center gap-1">
            <Clock size={10} />
            آخر تحديث: {relativeTime(emp.lastUpdated)}
          </p>
        )}

        {/* Expand details */}
        {status !== 'idle' && ((displaySession?.posts.length ?? 0) > 0 || (displaySession?.msgLogs?.length ?? 0) > 0 || completedCount > 0) && (
          <>
            <button
              onClick={() => setExpanded(p => !p)}
              className="w-full flex items-center justify-between text-xs text-zinc-500 hover:text-zinc-300 transition-colors py-1"
            >
              <span>عرض التفاصيل الكاملة</span>
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            <AnimatePresence>
              {expanded && displaySession && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 space-y-4">

                    {/* Posts table */}
                    {displaySession.posts.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                          <Zap size={10} />
                          البوستات
                        </p>
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-zinc-600">
                              <th className="text-right pb-1.5 font-medium">البوست</th>
                              <th className="text-center pb-1.5 font-medium">قبل</th>
                              <th className="text-center pb-1.5 font-medium">بعد</th>
                              <th className="text-center pb-1.5 font-medium">صافي</th>
                            </tr>
                          </thead>
                          <tbody>
                            {displaySession.posts.map((p, i) => {
                              const pNet = p.afterCount - p.beforeCount;
                              return (
                                <tr key={p.id} className="border-t border-zinc-900">
                                  <td className="py-1.5 text-zinc-400">بوست {i + 1}</td>
                                  <td className="py-1.5 text-center text-zinc-400">{p.beforeCount}</td>
                                  <td className="py-1.5 text-center text-zinc-300 font-medium">{p.afterCount}</td>
                                  <td className={cn("py-1.5 text-center font-bold", pNet > 0 ? 'text-emerald-400' : pNet < 0 ? 'text-red-400' : 'text-zinc-500')}>
                                    {pNet >= 0 ? '+' : ''}{pNet}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Message logs */}
                    {(displaySession.msgLogs?.length ?? 0) > 0 && (
                      <div>
                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                          <MessageCircle size={10} />
                          فترات الرسائل — إجمالي {fmtMinutes(msgMins)}
                        </p>
                        <div className="space-y-1">
                          {displaySession.msgLogs!.map((log, i) => {
                            const [sh, sm] = log.startTime.split(':').map(Number);
                            const [eh, em] = log.endTime.split(':').map(Number);
                            const dur = Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
                            return (
                              <div key={log.id} className="flex items-center justify-between bg-zinc-900 rounded-lg px-3 py-1.5 text-xs">
                                <span className="text-zinc-500">فترة {i + 1}</span>
                                <span className="text-zinc-300 font-medium tabular-nums">{log.startTime} — {log.endTime}</span>
                                <span className="text-violet-400 font-bold">{fmtMinutes(dur)}</span>
                              </div>
                            );
                          })}
                          {displaySession.msgLogs!.some(l => l.note) && (
                            <div className="pt-1 space-y-1">
                              {displaySession.msgLogs!.filter(l => l.note).map(l => (
                                <p key={l.id} className="text-[10px] text-zinc-600 px-1">• {l.note}</p>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Task list */}
                    {taskTemplates.length > 0 && (
                      <div>
                        <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                          <CheckCircle2 size={10} />
                          المهام ({completedCount}/{totalTaskCount})
                        </p>
                        <div className="space-y-1">
                          {taskTemplates.map(t => {
                            const done = completedIds.has(t.id);
                            return (
                              <div key={t.id} className={cn(
                                "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs",
                                done ? "bg-emerald-500/5 border border-emerald-500/10" : "bg-zinc-900"
                              )}>
                                <span className={cn("w-3.5 h-3.5 rounded-full border flex-shrink-0 flex items-center justify-center",
                                  done ? "bg-emerald-500 border-emerald-500" : "border-zinc-700"
                                )}>
                                  {done && <svg width="8" height="8" viewBox="0 0 10 10" fill="none"><path d="M2 5l2.5 2.5L8 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                </span>
                                <span className={cn("flex-1", done ? "text-emerald-300" : "text-zinc-500 line-through")}>{t.name}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        {status === 'idle' && (
          <div className="text-center py-3 text-zinc-700 text-xs italic">
            لم يبدأ الموظف جلسة اليوم بعد
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ── Activity Feed Item ────────────────────────────────────────────────────
function ActivityItem({ ev }: { ev: ActivityEvent }) {
  const icons = {
    post_added: <Plus size={13} className="text-emerald-400" />,
    post_updated: <RefreshCw size={13} className="text-blue-400" />,
    finalized: <CheckCircle2 size={13} className="text-yellow-400" />,
    session_started: <Activity size={13} className="text-purple-400" />,
  };
  const colors = {
    post_added: 'border-emerald-500/30 bg-emerald-500/5',
    post_updated: 'border-blue-500/30 bg-blue-500/5',
    finalized: 'border-yellow-500/30 bg-yellow-500/5',
    session_started: 'border-purple-500/30 bg-purple-500/5',
  };
  return (
    <motion.div
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      className={cn("flex items-start gap-3 p-3 rounded-xl border", colors[ev.type])}
    >
      <div className="mt-0.5 flex-shrink-0">{icons[ev.type]}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-zinc-300 truncate">{ev.displayName}</p>
        <p className="text-xs text-zinc-500 mt-0.5">{ev.detail}</p>
      </div>
      <span className="text-[10px] text-zinc-600 flex-shrink-0">{ev.time}</span>
    </motion.div>
  );
}

// need Plus icon
function Plus({ size, className }: { size: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className}><path d="M12 5v14M5 12h14" /></svg>;
}

// ── Main Page ─────────────────────────────────────────────────────────────
const POLL_INTERVAL = 10_000; // 10 seconds

export default function LiveMonitorPage() {
  const { employees: localEmployees } = useData();
  const [data, setData] = useState<LiveData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastPoll, setLastPoll] = useState<Date | null>(null);
  const [connected, setConnected] = useState(true);
  const [notificationsOn, setNotificationsOn] = useState(true);
  const [taskTemplates, setTaskTemplates] = useState<TaskTemplate[]>([]);

  // Track which employees have new updates
  const [updatedIds, setUpdatedIds] = useState<Set<number>>(new Set());
  const [newIds, setNewIds] = useState<Set<number>>(new Set());
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const prevDataRef = useRef<LiveData | null>(null);

  const buildActivity = useCallback((prev: LiveData | null, next: LiveData): ActivityEvent[] => {
    if (!prev) return [];
    const events: ActivityEvent[] = [];
    const now = format(new Date(), 'HH:mm');

    next.employees.forEach(emp => {
      const prevEmp = prev.employees.find(e => e.userId === emp.userId);

      // Session started
      if (!prevEmp?.activeSession && emp.activeSession) {
        events.push({ id: `${emp.userId}-start-${Date.now()}`, time: now, displayName: emp.displayName, type: 'session_started', detail: 'بدأ جلسة جديدة' });
      }

      // Post added
      const prevPosts = prevEmp?.activeSession?.posts.length ?? 0;
      const newPosts = emp.activeSession?.posts.length ?? 0;
      if (newPosts > prevPosts) {
        events.push({ id: `${emp.userId}-post-${Date.now()}`, time: now, displayName: emp.displayName, type: 'post_added', detail: `أضاف ${newPosts - prevPosts} بوست (إجمالي: ${newPosts})` });
      }

      // Post updated (same count but different data)
      if (newPosts === prevPosts && newPosts > 0 && emp.lastUpdated !== prevEmp?.lastUpdated) {
        events.push({ id: `${emp.userId}-upd-${Date.now()}`, time: now, displayName: emp.displayName, type: 'post_updated', detail: 'حدّث بياناته' });
      }

      // Finalized
      const prevFin = prevEmp?.finalizedSessions.length ?? 0;
      const newFin = emp.finalizedSessions.length;
      if (newFin > prevFin) {
        events.push({ id: `${emp.userId}-fin-${Date.now()}`, time: now, displayName: emp.displayName, type: 'finalized', detail: 'أنهى يومه ✓' });
      }
    });

    return events;
  }, []);

  const detectUpdated = useCallback((prev: LiveData | null, next: LiveData): { updated: number[]; isNew: number[] } => {
    if (!prev) return { updated: [], isNew: [] };
    const updated: number[] = [];
    const isNew: number[] = [];
    next.employees.forEach(emp => {
      const prevEmp = prev.employees.find(e => e.userId === emp.userId);
      if (!prevEmp) { isNew.push(emp.userId); return; }
      if (emp.lastUpdated !== prevEmp.lastUpdated ||
          (emp.activeSession?.posts.length ?? 0) !== (prevEmp.activeSession?.posts.length ?? 0) ||
          (emp.finalizedSessions.length !== prevEmp.finalizedSessions.length)) {
        updated.push(emp.userId);
      }
    });
    return { updated, isNew };
  }, []);

  const poll = useCallback(async () => {
    try {
      const next: LiveData = await api.getLiveMonitor();
      const prev = prevDataRef.current;
      const { updated, isNew } = detectUpdated(prev, next);
      const newEvents = buildActivity(prev, next);

      if (updated.length > 0 || isNew.length > 0) {
        setUpdatedIds(new Set(updated));
        setNewIds(new Set(isNew));
        // Clear flash after 4 seconds
        setTimeout(() => { setUpdatedIds(new Set()); setNewIds(new Set()); }, 4000);
      }

      if (newEvents.length > 0) {
        setActivity(prev => [
          ...newEvents,
          ...prev,
        ].slice(0, 50));

        // Browser notification for each event
        if (notificationsOn && Notification.permission === 'granted' && prev !== null) {
          newEvents.forEach(ev => {
            new Notification(`Dagga · ${ev.displayName}`, { body: ev.detail, icon: '/logo.png' });
          });
        }
      }

      prevDataRef.current = next;
      setData(next);
      setLastPoll(new Date());
      setConnected(true);
      setError(null);
    } catch (e: any) {
      setConnected(false);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [detectUpdated, buildActivity, notificationsOn]);

  // Fetch task templates once on mount
  useEffect(() => {
    api.getTaskTemplates()
      .then((t: TaskTemplate[]) => setTaskTemplates(t))
      .catch(() => {});
  }, []);

  // Initial + polling
  useEffect(() => {
    poll();
    const id = setInterval(poll, POLL_INTERVAL);
    return () => clearInterval(id);
  }, [poll]);

  // Request notification permission
  const requestNotifs = async () => {
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    setNotificationsOn(p => !p);
  };

  const working = data?.employees.filter(e => e.activeSession) ?? [];
  const done = data?.employees.filter(e => !e.activeSession && e.finalizedSessions.length > 0) ?? [];
  const idle = data?.employees.filter(e => !e.activeSession && e.finalizedSessions.length === 0) ?? [];

  // ── Team aggregate computations ─────────────────────────────────────────
  const teamStats = useMemo(() => {
    const allEmps = data?.employees ?? [];
    let totalMsgMins = 0;
    let totalNetGain = 0;
    let totalPosts = 0;
    let fullyCompletedCount = 0;

    allEmps.forEach(emp => {
      const sessions: CommentSession[] = [
        ...(emp.activeSession ? [emp.activeSession] : []),
        ...emp.finalizedSessions,
      ];
      sessions.forEach(s => {
        totalMsgMins += calcMsgMinutes(s.msgLogs);
        totalPosts += s.posts.length;
        totalNetGain += s.posts.reduce((sum, p) => sum + (p.afterCount - p.beforeCount), 0);
      });

      // "Fully completed" = has at least one session AND all task templates checked
      const latestSession = emp.activeSession ?? emp.finalizedSessions[0] ?? null;
      if (
        latestSession &&
        taskTemplates.length > 0 &&
        (latestSession.completedTasks ?? []).length >= taskTemplates.length
      ) {
        fullyCompletedCount++;
      }
    });

    return { totalMsgMins, totalNetGain, totalPosts, fullyCompletedCount };
  }, [data, taskTemplates]);

  return (
    <div className="space-y-6 pb-24" dir="rtl">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-bold">المراقبة المباشرة</h2>
            <span className={cn(
              "flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border",
              connected ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" : "text-red-400 bg-red-500/10 border-red-500/20"
            )}>
              {connected ? <Wifi size={11} /> : <WifiOff size={11} />}
              {connected ? 'متصل' : 'انقطع الاتصال'}
            </span>
          </div>
          <p className="text-zinc-500 mt-1 text-sm">
            بيانات اليوم — تتحدث كل {POLL_INTERVAL / 1000} ثواني
            {lastPoll && <span className="mr-2 text-zinc-600">· آخر تحديث: {format(lastPoll, 'HH:mm:ss')}</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={requestNotifs} className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-all",
            notificationsOn ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-400" : "bg-zinc-900 border-zinc-800 text-zinc-500"
          )}>
            {notificationsOn ? <Bell size={16} /> : <BellOff size={16} />}
            الإشعارات
          </button>
          <button onClick={poll} className="flex items-center gap-2 px-4 py-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 rounded-xl text-sm transition-all text-zinc-300">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            تحديث
          </button>
        </div>
      </div>

      {/* ── Summary strip ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'يشتغل الآن', count: working.length, color: 'text-emerald-400', dot: 'bg-emerald-500 animate-pulse', bg: 'bg-emerald-500/5 border-emerald-500/20' },
          { label: 'خلّص', count: done.length, color: 'text-blue-400', dot: 'bg-blue-500', bg: 'bg-blue-500/5 border-blue-500/20' },
          { label: 'لا يوجد نشاط', count: idle.length, color: 'text-zinc-500', dot: 'bg-zinc-700', bg: 'bg-zinc-950 border-zinc-800' },
        ].map(s => (
          <div key={s.label} className={cn("border rounded-2xl p-4 flex items-center gap-4", s.bg)}>
            <div className="flex items-center gap-2">
              <span className={cn("w-2.5 h-2.5 rounded-full flex-shrink-0", s.dot)} />
              <span className="text-sm text-zinc-400">{s.label}</span>
            </div>
            <span className={cn("text-3xl font-black mr-auto", s.color)}>{s.count}</span>
          </div>
        ))}
      </div>

      {/* ── Team Summary Panel ──────────────────────────────────────────── */}
      {data && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Zap size={15} className="text-yellow-400" />
            <span className="text-sm font-bold text-zinc-300">ملخص الفريق اليوم</span>
            <span className="text-xs text-zinc-600 mr-auto">{data.date}</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Total message hours */}
            <div className="bg-zinc-900 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <Clock size={14} className="text-violet-400" />
                <span className="text-[11px] text-zinc-500">إجمالي وقت الرسائل</span>
              </div>
              <p className="text-2xl font-black text-violet-400">
                {teamStats.totalMsgMins > 0 ? fmtMinutes(teamStats.totalMsgMins) : '—'}
              </p>
              <p className="text-[10px] text-zinc-600 mt-1">
                {teamStats.totalMsgMins > 0 ? `${teamStats.totalMsgMins} دقيقة` : 'لا سجلات بعد'}
              </p>
            </div>

            {/* Fully completed task sets */}
            <div className="bg-zinc-900 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 size={14} className="text-emerald-400" />
                <span className="text-[11px] text-zinc-500">أكملوا كل المهام</span>
              </div>
              <p className="text-2xl font-black text-emerald-400">
                {teamStats.fullyCompletedCount}
                {taskTemplates.length > 0 && (
                  <span className="text-base font-medium text-zinc-600"> / {(data?.employees ?? []).filter(e => e.activeSession || e.finalizedSessions.length > 0).length}</span>
                )}
              </p>
              <p className="text-[10px] text-zinc-600 mt-1">
                {taskTemplates.length > 0 ? `${taskTemplates.length} مهمة مطلوبة` : 'لا قوالب مهام'}
              </p>
            </div>

            {/* Total posts covered */}
            <div className="bg-zinc-900 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <Activity size={14} className="text-orange-400" />
                <span className="text-[11px] text-zinc-500">بوستات متابَعة</span>
              </div>
              <p className="text-2xl font-black text-orange-400">{teamStats.totalPosts}</p>
              <p className="text-[10px] text-zinc-600 mt-1">عبر كل الجلسات اليوم</p>
            </div>

            {/* Total net comment gain */}
            <div className="bg-zinc-900 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp size={14} className="text-sky-400" />
                <span className="text-[11px] text-zinc-500">صافي الكومنتات</span>
              </div>
              <p className={cn(
                "text-2xl font-black",
                teamStats.totalNetGain > 0 ? "text-sky-400" : teamStats.totalNetGain < 0 ? "text-red-400" : "text-zinc-600"
              )}>
                {teamStats.totalNetGain >= 0 ? '+' : ''}{teamStats.totalNetGain.toLocaleString()}
              </p>
              <p className="text-[10px] text-zinc-600 mt-1">مجموع صافي الإضافات</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Main content: cards + feed ──────────────────────────────────── */}
      <div className="flex flex-col xl:flex-row gap-6">
        {/* Employee cards */}
        <div className="flex-1 space-y-6">
          {loading && !data && (
            <div className="flex items-center justify-center h-48 text-zinc-600">
              <RefreshCw size={28} className="animate-spin" />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400 text-sm">
              <AlertCircle size={18} />
              {error}
            </div>
          )}

          {data && data.employees.length === 0 && (
            <div className="text-center py-20 text-zinc-600">
              <User size={48} className="mx-auto mb-4 opacity-30" />
              <p className="text-lg font-medium">لا يوجد موظفون مربوطون بحسابات بعد</p>
              <p className="text-sm mt-2">اربط حسابات الموظفين ببروفايلاتهم من صفحة إدارة المستخدمين</p>
            </div>
          )}

          {/* Working now */}
          {working.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-emerald-500 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                يشتغل الآن ({working.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {working.map(emp => (
                  <EmployeeCard key={emp.userId} emp={emp} isNew={newIds.has(emp.userId)} hasUpdate={updatedIds.has(emp.userId)} taskTemplates={taskTemplates} />
                ))}
              </div>
            </div>
          )}

          {/* Done */}
          {done.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-blue-400 flex items-center gap-2">
                <CheckCircle2 size={14} />
                خلّص ({done.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {done.map(emp => (
                  <EmployeeCard key={emp.userId} emp={emp} isNew={newIds.has(emp.userId)} hasUpdate={updatedIds.has(emp.userId)} taskTemplates={taskTemplates} />
                ))}
              </div>
            </div>
          )}

          {/* Idle */}
          {idle.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-zinc-600 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-zinc-700" />
                لا يوجد نشاط ({idle.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {idle.map(emp => (
                  <EmployeeCard key={emp.userId} emp={emp} isNew={false} hasUpdate={false} taskTemplates={taskTemplates} />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Activity feed */}
        <div className="xl:w-80 flex-shrink-0">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 sticky top-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Activity size={16} className="text-zinc-500" />
                <h3 className="text-sm font-bold text-zinc-300">سجل النشاط</h3>
              </div>
              {activity.length > 0 && (
                <button onClick={() => setActivity([])} className="text-[10px] text-zinc-600 hover:text-zinc-400 transition-colors">
                  مسح
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-[600px] overflow-y-auto scrollbar-thin scrollbar-track-zinc-950 scrollbar-thumb-zinc-800">
              <AnimatePresence>
                {activity.map(ev => <ActivityItem key={ev.id} ev={ev} />)}
              </AnimatePresence>
              {activity.length === 0 && (
                <div className="text-center py-10 text-zinc-700 text-xs">
                  <Bell size={28} className="mx-auto mb-3 opacity-30" />
                  <p>في انتظار التحديثات...</p>
                  <p className="mt-1 text-zinc-800">يتحدث تلقائياً كل {POLL_INTERVAL / 1000}ث</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
