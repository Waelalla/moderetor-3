import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MessageSquare, MessageCircle, Clock, Plus, Trash2, Save,
  RotateCcw, TrendingUp, TrendingDown, Download, CheckCircle2,
  AlertCircle, X, ChevronDown, ChevronUp, Zap, Target, Info,
  ArrowDownToLine, Eye, EyeOff
} from 'lucide-react';
import { Employee, WorkSession, Break, CommentEntry } from '../types';
import { useData } from '../context/DataContext';
import { api } from '../api';
import { format, differenceInMinutes, parseISO } from 'date-fns';
import { cn } from '../utils';
import { motion, AnimatePresence } from 'motion/react';

// ── Toast ──────────────────────────────────────────────────────────────────
interface Toast { id: string; type: 'success' | 'error' | 'info'; msg: string }
function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((type: Toast['type'], msg: string) => {
    const id = Math.random().toString(36).slice(2);
    setToasts(prev => [...prev, { id, type, msg }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500);
  }, []);
  return { toasts, push };
}

// ── Toggle Switch ─────────────────────────────────────────────────────────
function Toggle({ on, onChange, color = 'bg-emerald-600' }: { on: boolean; onChange: () => void; color?: string }) {
  return (
    <div
      onClick={onChange}
      className={cn("w-11 h-6 rounded-full relative transition-colors cursor-pointer flex-shrink-0", on ? color : "bg-zinc-700")}
    >
      <div className={cn("absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm", on ? "right-1" : "right-6")} />
    </div>
  );
}

// ── Stat Box ──────────────────────────────────────────────────────────────
function Stat({ label, value, sub, color = 'text-white' }: { label: string; value: React.ReactNode; sub?: string; color?: string }) {
  return (
    <div className="text-center">
      <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">{label}</p>
      <p className={cn("text-xl font-black", color)}>{value}</p>
      {sub && <p className="text-[10px] text-zinc-600 mt-0.5">{sub}</p>}
    </div>
  );
}

// ── Post Card (comment entry) ─────────────────────────────────────────────
function PostCard({
  entry, index, onChange, onRemove, onSave
}: {
  entry: CommentEntry & { _id: string; saved?: boolean };
  index: number;
  onChange: (field: keyof CommentEntry | 'saved', val: string | number | boolean) => void;
  onRemove: () => void;
  onSave: () => void;
}) {
  const net = entry.endCount - entry.startCount;
  const isSaved = !!entry.saved;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className={cn(
        "border rounded-2xl p-4 transition-all duration-300",
        isSaved
          ? "bg-emerald-950/30 border-emerald-700/50 shadow-[0_0_12px_0_rgba(16,185,129,0.08)]"
          : "bg-zinc-950 border-zinc-800"
      )}
    >
      {/* Header row */}
      <div className="flex items-center gap-3 mb-4">
        {/* Post index badge */}
        <span className={cn(
          "w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-white flex-shrink-0 transition-colors",
          isSaved ? "bg-emerald-600" : "bg-blue-600"
        )}>
          {isSaved ? <CheckCircle2 size={14} /> : index + 1}
        </span>

        <input
          value={entry.postName}
          onChange={e => { onChange('postName', e.target.value); if (isSaved) onChange('saved', false); }}
          className={cn(
            "flex-1 bg-zinc-900 border rounded-xl px-3 py-1.5 text-sm text-zinc-100 focus:outline-none transition-colors",
            isSaved ? "border-emerald-700/40 focus:border-emerald-500/50" : "border-zinc-700 focus:border-blue-500/50"
          )}
          placeholder="اسم البوست..."
        />

        {/* Net badge */}
        <span className={cn(
          "text-sm font-bold px-2 py-1 rounded-lg min-w-[56px] text-center",
          net > 0 ? 'text-emerald-400 bg-emerald-500/10' : net < 0 ? 'text-red-400 bg-red-500/10' : 'text-zinc-500 bg-zinc-800'
        )}>
          {net > 0 ? '+' : ''}{net}
        </span>

        {/* Delete */}
        <button onClick={onRemove} className="p-1.5 text-zinc-600 hover:text-red-400 transition-colors">
          <Trash2 size={15} />
        </button>
      </div>

      {/* Count inputs */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div className="space-y-1">
          <label className="text-[10px] text-zinc-500">قبل الشغل</label>
          <input
            type="number" min={0}
            value={entry.startCount}
            onChange={e => {
              const v = parseInt(e.target.value) || 0;
              onChange('startCount', v);
              onChange('total', entry.endCount - v);
              if (isSaved) onChange('saved', false);
            }}
            className={cn(
              "w-full bg-zinc-900 border rounded-xl px-3 py-2.5 text-zinc-100 text-center text-lg font-bold focus:outline-none transition-colors",
              isSaved ? "border-emerald-700/40 focus:border-emerald-500/50" : "border-zinc-700 focus:border-blue-500/50"
            )}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] text-zinc-500">بعد الشغل</label>
          <input
            type="number" min={0}
            value={entry.endCount}
            onChange={e => {
              const v = parseInt(e.target.value) || 0;
              onChange('endCount', v);
              onChange('total', v - entry.startCount);
              if (isSaved) onChange('saved', false);
            }}
            className={cn(
              "w-full bg-zinc-900 border rounded-xl px-3 py-2.5 text-zinc-100 text-center text-lg font-bold focus:outline-none transition-colors",
              isSaved ? "border-emerald-700/40 focus:border-emerald-500/50" : "border-zinc-700 focus:border-blue-500/50"
            )}
          />
        </div>
      </div>

      {/* Save button */}
      <AnimatePresence mode="wait">
        {isSaved ? (
          <motion.div
            key="saved-state"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex items-center justify-between"
          >
            <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-medium">
              <CheckCircle2 size={14} />
              <span>تم حفظ البوست</span>
            </div>
            <button
              onClick={() => onChange('saved', false)}
              className="text-[10px] text-zinc-600 hover:text-zinc-400 transition-colors"
            >
              تعديل
            </button>
          </motion.div>
        ) : (
          <motion.button
            key="save-btn"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={onSave}
            className="w-full flex items-center justify-center gap-2 py-2 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-600/30 hover:border-emerald-500/50 text-emerald-400 rounded-xl text-sm font-medium transition-all"
          >
            <Save size={14} />
            حفظ البوست
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────
type CommentEntryWithId = CommentEntry & { _id: string; saved?: boolean };

export default function SessionPage() {
  const { employees, sessions, settings: cfg, addSession } = useData();
  const { toasts, push } = useToast();

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(employees[0]?.id || '');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  // Messages
  const [shiftHours, setShiftHours] = useState(8);
  const [responseMinutes, setResponseMinutes] = useState(480);
  const [avgMessages, setAvgMessages] = useState(200);
  const [messagesEnabled, setMessagesEnabled] = useState(true);

  // Comments
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [commentMinutes, setCommentMinutes] = useState(120);
  const [commentEntries, setCommentEntries] = useState<CommentEntryWithId[]>([]);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Breaks
  const [breaks, setBreaks] = useState<Break[]>([]);

  // UI state
  const [saving, setSaving] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [importedSessionId, setImportedSessionId] = useState<string | null>(null);

  // Check for existing session
  const existingSession = useMemo(() =>
    sessions.find(s => s.employeeId === selectedEmployeeId && s.date === date),
    [sessions, selectedEmployeeId, date]
  );

  // Selected employee
  const selectedEmployee = useMemo(() =>
    employees.find(e => e.id === selectedEmployeeId),
    [employees, selectedEmployeeId]
  );

  // Auto-fill when employee/date changes
  useEffect(() => {
    const emp = employees.find(e => e.id === selectedEmployeeId);
    if (!emp) return;
    setShiftHours(emp.baseShiftHours || 8);
    if (emp.baseBreakStart && emp.baseBreakEnd) {
      setBreaks([{ id: 'default', startTime: emp.baseBreakStart, endTime: emp.baseBreakEnd, type: 'راحة معتادة' }]);
    } else {
      setBreaks([]);
    }
    setImportedSessionId(null);
  }, [selectedEmployeeId]);

  // Calculations
  const totalBreakMinutes = useMemo(() =>
    breaks.reduce((total, b) => {
      if (!b.startTime || !b.endTime) return total;
      const [h1, m1] = b.startTime.split(':').map(Number);
      const [h2, m2] = b.endTime.split(':').map(Number);
      const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
      return total + (isNaN(diff) || diff < 0 ? 0 : diff);
    }, 0), [breaks]
  );

  const totalMessages = useMemo(() => {
    if (!messagesEnabled) return 0;
    return Math.round((avgMessages * responseMinutes) / 60);
  }, [avgMessages, responseMinutes, messagesEnabled]);

  const shiftTarget = useMemo(() => {
    if (!messagesEnabled) return 0;
    if (cfg.useManualMessageTarget && cfg.manualMessageTarget) return cfg.manualMessageTarget;
    return Math.round((responseMinutes / 60) * (cfg.avgMessagesPerHourTarget || 200));
  }, [responseMinutes, messagesEnabled, cfg]);

  const netCommentMinutes = useMemo(() => commentsEnabled ? commentMinutes : 0, [commentsEnabled, commentMinutes]);

  const totalComments = useMemo(() =>
    commentEntries.reduce((s, c) => s + Math.max(0, c.total), 0),
    [commentEntries]
  );

  const responseSpeed = useMemo(() => {
    if (!messagesEnabled) return 0;
    const net = Math.max(0, shiftHours * 60 - totalBreakMinutes - netCommentMinutes);
    return net > 0 ? parseFloat((totalMessages / net).toFixed(2)) : 0;
  }, [totalMessages, shiftHours, totalBreakMinutes, netCommentMinutes, messagesEnabled]);

  const commentSpeed = useMemo(() => {
    if (!commentsEnabled || netCommentMinutes === 0) return 0;
    return parseFloat((totalComments / netCommentMinutes).toFixed(2));
  }, [totalComments, netCommentMinutes, commentsEnabled]);

  const liveEfficiency = useMemo(() => {
    let work = 0, target = 0;
    if (messagesEnabled) {
      work += totalMessages;
      target += shiftHours * (cfg.avgMessagesPerHourTarget || 200);
    }
    if (commentsEnabled) {
      work += totalComments * (cfg.commentToMessageFactor || 2);
      target += netCommentMinutes * (cfg.commentsPerMinuteTarget || 3) * (cfg.commentToMessageFactor || 2);
    }
    return target === 0 ? 0 : parseFloat(((work / target) * 100).toFixed(1));
  }, [totalMessages, totalComments, netCommentMinutes, messagesEnabled, commentsEnabled, cfg, shiftHours]);

  const speedTarget = cfg.expectedMessagesPerMinute || 4;
  const isSpeedGood = responseSpeed >= speedTarget;
  const effPct = Math.min(liveEfficiency, 100);
  const overflowPct = Math.max(0, liveEfficiency - 100);

  // ── Handlers ────────────────────────────────────────────────────────────
  const addPost = () => {
    setCommentEntries(prev => [...prev, { _id: Math.random().toString(36).slice(2), postName: `بوست ${prev.length + 1}`, startCount: 0, endCount: 0, total: 0 }]);
  };

  const updateEntry = (id: string, field: keyof CommentEntry | 'saved', val: string | number | boolean) => {
    setCommentEntries(prev => prev.map(e => {
      if (e._id !== id) return e;
      const updated = { ...e, [field]: val };
      if (field !== 'saved') updated.total = updated.endCount - updated.startCount;
      return updated;
    }));
  };

  const saveEntry = (id: string) => {
    setCommentEntries(prev => prev.map(e =>
      e._id === id ? { ...e, saved: true } : e
    ));
    push('success', 'تم حفظ البوست ✓');
  };

  const removeEntry = (id: string) => {
    setCommentEntries(prev => prev.filter(e => e._id !== id));
  };

  const parseBulk = () => {
    const lines = bulkText.split('\n').filter(l => l.trim());
    const entries: CommentEntryWithId[] = [];
    lines.forEach(line => {
      const parts = line.split(':');
      let name = 'بوست غير مسمى', numbersPart = line;
      if (parts.length > 1) { name = parts[0].trim(); numbersPart = parts[1].trim(); }
      const nums = numbersPart.match(/\d+/g);
      if (nums && nums.length >= 2) {
        const s = parseInt(nums[0]), e = parseInt(nums[1]);
        entries.push({ _id: Math.random().toString(36).slice(2), postName: name, startCount: s, endCount: e, total: e - s });
      }
    });
    if (entries.length > 0) {
      setCommentEntries(prev => [...prev, ...entries]);
      setBulkText('');
      setBulkMode(false);
      push('success', `تم إضافة ${entries.length} بوست من الإدخال المجمع`);
    } else {
      push('error', 'لم يتم التعرف على أي صف — تأكد من الصيغة: اسم البوست: 40 60');
    }
  };

  const importFromEmployee = async () => {
    if (!selectedEmployeeId) return;
    setImportLoading(true);
    try {
      const sessions = await api.getCommentSessionsByEmployee(selectedEmployeeId, date);
      if (!sessions || sessions.length === 0) {
        push('info', 'لا توجد بيانات كومنتات مسجلة من الموظف لهذا اليوم');
        return;
      }
      // Use the most recent finalized session
      const best = sessions.find((s: any) => s.finalized) || sessions[0];
      const posts = (best.posts || []) as { id: string; beforeCount: number; afterCount: number }[];
      if (posts.length === 0) {
        push('info', 'الجلسة المسجلة فارغة — لا توجد بوستات');
        return;
      }
      const entries: CommentEntryWithId[] = posts.map((p: any, i: number) => ({
        _id: p.id || Math.random().toString(36).slice(2),
        postName: `بوست ${i + 1}`,
        startCount: p.beforeCount || 0,
        endCount: p.afterCount || 0,
        total: (p.afterCount || 0) - (p.beforeCount || 0),
      }));
      setCommentEntries(entries);
      setCommentsEnabled(true);
      setImportedSessionId(best.id);
      push('success', `تم استيراد ${entries.length} بوست من بوابة الموظف`);
    } catch (e) {
      push('error', 'فشل الاستيراد — تأكد من ربط حساب الموظف ببروفايله');
    } finally {
      setImportLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!selectedEmployeeId) { push('error', 'يرجى اختيار موظف'); return; }
    setSaving(true);
    try {
      const session: WorkSession = {
        id: existingSession?.id || Date.now().toString(),
        employeeId: selectedEmployeeId,
        date,
        shiftHours,
        actualResponseStart: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        actualResponseEnd: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
        actualResponseMinutes: responseMinutes,
        avgMessagesPerHour: avgMessages,
        messagesEnabled,
        commentsEnabled,
        commentWorkStart: '00:00',
        commentWorkEnd: '00:00',
        commentWorkMinutes: commentMinutes,
        commentEntries: commentsEnabled ? commentEntries.map(({ _id: _, ...rest }) => rest) : [],
        breaks,
      };
      await addSession(session);
      push('success', existingSession ? 'تم تحديث الجلسة بنجاح' : 'تم تسجيل الجلسة بنجاح ✓');
      setShowSummary(false);
    } catch (e) {
      push('error', 'فشل تسجيل الجلسة — حاول مجدداً');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-24" dir="rtl">
      {/* ── Toasts ─────────────────────────────────────────────────────── */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 space-y-2 w-full max-w-sm pointer-events-none">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.95 }}
              className={cn(
                "pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl text-sm font-medium border",
                t.type === 'success' && "bg-emerald-950 border-emerald-700 text-emerald-300",
                t.type === 'error' && "bg-red-950 border-red-700 text-red-300",
                t.type === 'info' && "bg-zinc-900 border-zinc-700 text-zinc-300",
              )}
            >
              {t.type === 'success' && <CheckCircle2 size={16} className="flex-shrink-0" />}
              {t.type === 'error' && <AlertCircle size={16} className="flex-shrink-0" />}
              {t.type === 'info' && <Info size={16} className="flex-shrink-0" />}
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold">تسجيل جلسة عمل</h2>
          <p className="text-zinc-500 mt-1">إدخال بيانات الأداء اليومي للموظف</p>
        </div>
      </header>

      {/* ── Employee + Date Picker ──────────────────────────────────────── */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 flex flex-wrap gap-4 items-end">
        <div className="flex-1 min-w-[180px] space-y-1">
          <label className="text-xs text-zinc-500">الموظف</label>
          <select
            value={selectedEmployeeId}
            onChange={e => setSelectedEmployeeId(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2.5 text-zinc-100 focus:outline-none focus:border-emerald-500/40 transition-colors"
          >
            <option value="">اختر موظف...</option>
            {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
          </select>
        </div>

        <div className="w-44 space-y-1">
          <label className="text-xs text-zinc-500">التاريخ</label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-2.5 text-zinc-100 focus:outline-none focus:border-emerald-500/40 transition-colors"
          />
        </div>

        {/* Existing session badge */}
        {existingSession && (
          <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 text-xs font-medium">
            <AlertCircle size={14} />
            جلسة موجودة — ستُحدَّث
          </div>
        )}
      </div>

      {/* ── Efficiency Bar (always visible) ──────────────────────────────── */}
      {(messagesEnabled || commentsEnabled) && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Zap size={16} className="text-yellow-400" />
              <span className="text-sm font-bold text-zinc-300">الفاعلية الآنية</span>
            </div>
            <div className="flex items-center gap-2">
              {liveEfficiency > 100 && <span className="animate-bounce text-base">🔥</span>}
              <span className={cn(
                "text-2xl font-black",
                liveEfficiency > 100 ? "text-yellow-400 drop-shadow-[0_0_10px_rgba(250,204,21,0.4)]" :
                  liveEfficiency >= 80 ? "text-emerald-400" :
                  liveEfficiency >= 60 ? "text-orange-400" : "text-red-400"
              )}>
                {liveEfficiency}%
              </span>
            </div>
          </div>
          <div className="h-2.5 bg-zinc-900 rounded-full overflow-hidden flex">
            <div className="h-full bg-emerald-500 transition-all duration-500 rounded-full" style={{ width: `${effPct}%` }} />
            {overflowPct > 0 && (
              <div className="h-full bg-purple-500 animate-pulse" style={{ width: `${Math.min(overflowPct, 100)}%` }} />
            )}
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-[10px] text-zinc-600">0%</span>
            <span className="text-[10px] text-zinc-600">تارجت 100%</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── Messages Section ─────────────────────────────────────────── */}
        <div className={cn("bg-zinc-950 border rounded-2xl p-6 space-y-5 transition-all",
          messagesEnabled ? "border-zinc-800" : "border-zinc-900 opacity-60 grayscale"
        )}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-emerald-500">
              <MessageSquare size={22} />
              <h3 className="text-lg font-bold">قسم الرسائل</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-500">{messagesEnabled ? 'مفعل' : 'معطل'}</span>
              <Toggle on={messagesEnabled} onChange={() => setMessagesEnabled(p => !p)} />
            </div>
          </div>

          {messagesEnabled && (
            <>
              {/* Shift hours + response minutes */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs text-zinc-500">ساعات الشفت</label>
                  <input type="number" value={shiftHours}
                    onChange={e => setShiftHours(parseFloat(e.target.value) || 0)}
                    className="input-field w-full text-center font-bold text-lg" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-zinc-500">متوسط رسائل/ساعة</label>
                  <input type="number" value={avgMessages}
                    onChange={e => setAvgMessages(parseInt(e.target.value) || 0)}
                    className="input-field w-full text-center font-bold text-lg" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-500">وقت الرد الصافي (بالدقائق)</label>
                <div className="flex gap-2">
                  <input type="number" value={responseMinutes}
                    onChange={e => setResponseMinutes(parseInt(e.target.value) || 0)}
                    className="input-field flex-1 text-center text-xl font-bold" />
                  <div className="flex flex-col gap-1">
                    <button onClick={() => setResponseMinutes(p => p + 60)} className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-[10px] transition-colors">+ساعة</button>
                    <button onClick={() => setResponseMinutes(p => Math.max(0, p - 60))} className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-[10px] transition-colors">-ساعة</button>
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500 text-center">{(responseMinutes / 60).toFixed(1)} ساعة فعلية</p>
              </div>

              {/* Stats */}
              <div className="bg-black/40 border border-zinc-900 rounded-xl p-4 grid grid-cols-4 gap-3 divide-x divide-zinc-800 rtl:divide-x-reverse">
                <Stat label="إجمالي الرسائل" value={totalMessages} color="text-emerald-400" />
                <Stat label="التارجت" value={shiftTarget} color="text-blue-400" />
                <Stat label="سرعة/دقيقة" color={isSpeedGood ? 'text-emerald-400' : responseSpeed >= speedTarget * 0.8 ? 'text-amber-400' : 'text-red-400'}
                  value={<span className="flex items-center justify-center gap-1">{responseSpeed}{isSpeedGood && <span className="animate-pulse">⚡</span>}</span>} />
                <Stat label="وقت الرسائل" value={`${(responseMinutes / 60).toFixed(1)}س`} />
              </div>

              {/* Speed indicator */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-500">سرعة الرد</span>
                <div className="flex items-center gap-1">
                  {isSpeedGood
                    ? <><TrendingUp size={13} className="text-emerald-500" /><span className="text-emerald-400 font-bold">فوق الهدف</span></>
                    : <><TrendingDown size={13} className="text-red-500" /><span className="text-red-400 font-bold">تحت الهدف ({speedTarget} رسالة/د)</span></>
                  }
                </div>
              </div>
            </>
          )}
        </div>

        {/* ── Comments Section ──────────────────────────────────────────── */}
        <div className={cn("bg-zinc-950 border rounded-2xl p-6 space-y-5 transition-all",
          commentsEnabled ? "border-zinc-800" : "border-zinc-900 opacity-60 grayscale"
        )}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-blue-500">
              <MessageCircle size={22} />
              <h3 className="text-lg font-bold">قسم الكومنتات</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-500">{commentsEnabled ? 'مفعل' : 'معطل'}</span>
              <Toggle on={commentsEnabled} onChange={() => setCommentsEnabled(p => !p)} color="bg-blue-600" />
            </div>
          </div>

          {commentsEnabled ? (
            <>
              {/* Comment work minutes */}
              <div className="space-y-1">
                <label className="text-xs text-zinc-500">وقت العمل على الكومنتات (بالدقائق)</label>
                <div className="flex gap-2">
                  <input type="number" value={commentMinutes}
                    onChange={e => setCommentMinutes(parseInt(e.target.value) || 0)}
                    className="input-field flex-1 text-center text-xl font-bold border-blue-500/20" />
                  <div className="flex flex-col gap-1">
                    <button onClick={() => setCommentMinutes(p => p + 30)} className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-[10px] transition-colors">+30د</button>
                    <button onClick={() => setCommentMinutes(p => Math.max(0, p - 30))} className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-[10px] transition-colors">-30د</button>
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500 text-center">{(commentMinutes / 60).toFixed(1)} ساعة</p>
              </div>

              {/* Import from employee + Add + Bulk */}
              <div className="flex flex-wrap gap-2">
                {selectedEmployeeId && (
                  <button
                    onClick={importFromEmployee}
                    disabled={importLoading}
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all border",
                      importedSessionId
                        ? "bg-emerald-600/20 border-emerald-600/40 text-emerald-400"
                        : "bg-blue-600/10 border-blue-600/30 text-blue-400 hover:bg-blue-600/20"
                    )}
                  >
                    {importLoading
                      ? <div className="w-3 h-3 border border-blue-400/30 border-t-blue-400 rounded-full animate-spin" />
                      : <ArrowDownToLine size={13} />
                    }
                    {importedSessionId ? 'تم الاستيراد ✓' : 'استيراد من بوابة الموظف'}
                  </button>
                )}
                <button
                  onClick={addPost}
                  className="flex items-center gap-2 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-xs font-medium transition-all"
                >
                  <Plus size={13} />
                  إضافة بوست
                </button>
                <button
                  onClick={() => setBulkMode(p => !p)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-xs font-medium transition-all"
                >
                  {bulkMode ? <EyeOff size={13} /> : <Eye size={13} />}
                  {bulkMode ? 'إخفاء الإدخال المجمع' : 'إدخال مجمع'}
                </button>
              </div>

              {/* Bulk input */}
              <AnimatePresence>
                {bulkMode && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2 pb-1">
                      <label className="text-xs text-zinc-500">الإدخال المجمع (اسم: قبل بعد — سطر لكل بوست)</label>
                      <textarea
                        value={bulkText}
                        onChange={e => setBulkText(e.target.value)}
                        placeholder={"بوست الصورة: 40 68\nبوست الفيديو: 120 185\nبوست القصة: 5 22"}
                        className="input-field w-full h-28 resize-none font-mono text-sm"
                      />
                      <button onClick={parseBulk} className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition-all">
                        تحليل وإضافة
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Post cards */}
              <div className="space-y-3 max-h-[420px] overflow-y-auto scrollbar-thin scrollbar-track-zinc-950 scrollbar-thumb-zinc-800 pl-1">
                <AnimatePresence>
                  {commentEntries.map((entry, i) => (
                    <PostCard
                      key={entry._id}
                      entry={entry}
                      index={i}
                      onChange={(field, val) => updateEntry(entry._id, field as keyof CommentEntry | 'saved', val)}
                      onRemove={() => removeEntry(entry._id)}
                      onSave={() => saveEntry(entry._id)}
                    />
                  ))}
                </AnimatePresence>
                {commentEntries.length === 0 && (
                  <div className="py-10 border-2 border-dashed border-zinc-800 rounded-2xl text-center text-zinc-600 text-sm">
                    أضف بوستات لتسجيل الكومنتات
                  </div>
                )}
              </div>

              {/* Comment stats */}
              {commentEntries.length > 0 && (
                <div className="bg-black/40 border border-zinc-900 rounded-xl p-4 grid grid-cols-3 gap-3 divide-x divide-zinc-800 rtl:divide-x-reverse">
                  <Stat label="عدد البوستات" value={commentEntries.length} />
                  <Stat label="إجمالي الكومنتات" value={totalComments} color="text-blue-400" />
                  <Stat label="سرعة/دقيقة" value={commentSpeed} color={commentSpeed >= (cfg.commentsPerMinuteTarget || 3) ? 'text-emerald-400' : 'text-amber-400'} />
                </div>
              )}
            </>
          ) : (
            <div className="py-16 text-center text-zinc-600 border-2 border-dashed border-zinc-800 rounded-2xl">
              قسم الكومنتات معطل لهذه الجلسة
            </div>
          )}
        </div>

        {/* ── Breaks Section ────────────────────────────────────────────── */}
        <div className="lg:col-span-2 bg-zinc-950 border border-zinc-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-orange-400">
              <Clock size={22} />
              <h3 className="text-lg font-bold">البريك اليومي</h3>
              {totalBreakMinutes > 0 && (
                <span className="text-xs text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">{totalBreakMinutes} دقيقة</span>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  const emp = employees.find(e => e.id === selectedEmployeeId);
                  if (emp?.baseBreakStart && emp.baseBreakEnd) {
                    setBreaks([{ id: Date.now().toString(), startTime: emp.baseBreakStart, endTime: emp.baseBreakEnd, type: 'راحة معتادة' }]);
                  }
                }}
                className="flex items-center gap-2 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-xs font-medium transition-all"
              >
                <RotateCcw size={13} />
                البريك المعتاد
              </button>
              <button
                onClick={() => setBreaks(prev => [...prev, { id: Date.now().toString(), startTime: '12:00', endTime: '12:30', type: 'راحة' }])}
                className="flex items-center gap-2 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-xs font-medium transition-all"
              >
                <Plus size={13} />
                إضافة بريك
              </button>
            </div>
          </div>

          {breaks.length === 0 ? (
            <p className="text-center py-4 text-zinc-600 text-sm italic">لا يوجد بريك مسجل — البريك المعتاد للموظف يُضاف تلقائياً</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {breaks.map(b => {
                const [h1, m1] = (b.startTime || '00:00').split(':').map(Number);
                const [h2, m2] = (b.endTime || '00:00').split(':').map(Number);
                const dur = (h2 * 60 + m2) - (h1 * 60 + m1);
                return (
                  <div key={b.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex gap-3 items-end">
                    <div className="flex-1 space-y-2">
                      <div className="space-y-1">
                        <label className="text-[10px] text-zinc-500">نوع البريك</label>
                        <input type="text" value={b.type || ''}
                          onChange={e => setBreaks(prev => prev.map(x => x.id === b.id ? { ...x, type: e.target.value } : x))}
                          className="input-field w-full py-1.5 text-sm" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[10px] text-zinc-500">من</label>
                          <input type="time" value={b.startTime || ''}
                            onChange={e => setBreaks(prev => prev.map(x => x.id === b.id ? { ...x, startTime: e.target.value } : x))}
                            className="input-field w-full py-1.5 text-sm" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-zinc-500">إلى</label>
                          <input type="time" value={b.endTime || ''}
                            onChange={e => setBreaks(prev => prev.map(x => x.id === b.id ? { ...x, endTime: e.target.value } : x))}
                            className="input-field w-full py-1.5 text-sm" />
                        </div>
                      </div>
                    </div>
                    <div className="text-center pb-1">
                      {dur > 0 && <p className="text-[10px] text-orange-400 font-bold mb-1">{dur}د</p>}
                      <button onClick={() => setBreaks(prev => prev.filter(x => x.id !== b.id))}
                        className="p-1.5 text-zinc-600 hover:text-red-400 transition-colors">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Summary + Submit ──────────────────────────────────────────── */}
        <div className="lg:col-span-2">
          {/* Quick summary */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 mb-4">
            <button
              onClick={() => setShowSummary(p => !p)}
              className="w-full flex items-center justify-between text-sm font-bold text-zinc-300"
            >
              <span className="flex items-center gap-2"><Target size={16} className="text-zinc-500" /> ملخص الجلسة</span>
              {showSummary ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            <AnimatePresence>
              {showSummary && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="pt-4 mt-4 border-t border-zinc-800 grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">الموظف</p>
                      <p className="font-bold">{selectedEmployee?.name || '—'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">التاريخ</p>
                      <p className="font-bold">{date}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">إجمالي الرسائل</p>
                      <p className="font-bold text-emerald-400">{messagesEnabled ? totalMessages : '—'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">إجمالي الكومنتات</p>
                      <p className="font-bold text-blue-400">{commentsEnabled ? totalComments : '—'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">سرعة الرسائل</p>
                      <p className={cn("font-bold", isSpeedGood ? 'text-emerald-400' : 'text-red-400')}>{messagesEnabled ? `${responseSpeed} رسالة/د` : '—'}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">البريك</p>
                      <p className="font-bold">{totalBreakMinutes} دقيقة</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">الفاعلية</p>
                      <p className={cn("font-bold", liveEfficiency >= 100 ? 'text-yellow-400' : liveEfficiency >= 80 ? 'text-emerald-400' : 'text-amber-400')}>{liveEfficiency}%</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-zinc-500">البوستات</p>
                      <p className="font-bold">{commentsEnabled ? `${commentEntries.length} بوست` : '—'}</p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleRegister}
              disabled={saving || !selectedEmployeeId}
              className="flex items-center gap-3 px-10 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-lg rounded-2xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving
                ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <Save size={20} />
              }
              {existingSession ? 'تحديث الجلسة' : 'تسجيل الجلسة'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
