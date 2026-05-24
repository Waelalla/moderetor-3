import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { AttendanceRecord, Employee } from '../types';
import { useData } from '../context/DataContext';
import {
  CalendarDays, Filter, RefreshCw, Loader2, CheckCircle2, XCircle,
  AlertTriangle, Clock, Trash2, UserX, ChevronDown, ChevronUp, Users, TrendingUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';

const STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
  pending:    { label: 'غير مسجّل',     color: 'text-zinc-400',   bg: 'bg-zinc-800 border-zinc-700' },
  present:    { label: 'حاضر',          color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  full_day:   { label: 'يوم كامل',      color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  late:       { label: 'متأخر',         color: 'text-amber-400',   bg: 'bg-amber-500/10 border-amber-500/30' },
  absent:     { label: 'غائب',          color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/30' },
  left_early: { label: 'غادر مبكراً',  color: 'text-orange-400',  bg: 'bg-orange-500/10 border-orange-500/30' },
};

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_MAP[status] || STATUS_MAP.pending;
  return (
    <span className={cn('inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-bold border', s.color, s.bg)}>
      {s.label}
    </span>
  );
}

function fmtMins(m: number) {
  const h = Math.floor(m / 60), min = m % 60;
  if (h === 0) return `${min} د`;
  if (min === 0) return `${h} س`;
  return `${h} س ${min} د`;
}

export default function AttendancePage() {
  const { employees } = useData();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState(new Date().toISOString().slice(0, 10));
  const [filterEmp, setFilterEmp] = useState('');
  const [absentModal, setAbsentModal] = useState<Employee | null>(null);
  const [absentNotes, setAbsentNotes] = useState('');
  const [acting, setActing] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [expandedEmp, setExpandedEmp] = useState<string | null>(null);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 3000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAttendance(filterDate || undefined, filterEmp || undefined);
      setRecords(res || []);
    } catch { } finally { setLoading(false); }
  }, [filterDate, filterEmp]);

  useEffect(() => { load(); }, [load]);

  const handleMarkAbsent = async () => {
    if (!absentModal) return;
    setActing(true);
    try {
      await api.markAbsent({ employee_id: absentModal.id, date: filterDate || new Date().toISOString().slice(0, 10), notes: absentNotes });
      showMsg('ok', `تم تسجيل ${absentModal.name} غائب`);
      setAbsentModal(null);
      setAbsentNotes('');
      await load();
    } catch (e: any) {
      showMsg('err', e.message);
    } finally { setActing(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('حذف سجل الحضور؟')) return;
    try {
      await api.deleteAttendance(id);
      setRecords(prev => prev.filter(r => r.id !== id));
      showMsg('ok', 'تم الحذف');
    } catch (e: any) { showMsg('err', e.message); }
  };

  // Build a merged view: for each employee, find their record (or null)
  const filteredEmployees = employees.filter(e =>
    !filterEmp || e.id === filterEmp
  );

  const recordsByEmp = new Map(records.map(r => [r.employee_id, r]));

  const presentCount  = records.filter(r => ['present', 'full_day', 'late', 'left_early'].includes(r.status)).length;
  const absentCount   = records.filter(r => r.status === 'absent').length;
  const lateCount     = records.filter(r => r.status === 'late').length;
  const noRecordCount = filteredEmployees.filter(e => !recordsByEmp.has(e.id)).length;

  return (
    <div className="space-y-6" dir="rtl">

      {/* Toast */}
      <AnimatePresence>
        {msg && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className={cn(
              'fixed top-8 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl text-sm font-bold border flex items-center gap-2',
              msg.type === 'ok' ? 'bg-emerald-950 border-emerald-600 text-emerald-300' : 'bg-red-950 border-red-600 text-red-300'
            )}
          >
            {msg.type === 'ok' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
            {msg.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold">الحضور والالتزام</h2>
          <p className="text-zinc-500 mt-1">متابعة حضور وانصراف الموظفين يومياً</p>
        </div>
        <button onClick={load} disabled={loading} className="flex items-center gap-2 px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-xl text-sm font-medium text-zinc-300 transition-all disabled:opacity-50">
          <RefreshCw size={15} className={cn(loading && 'animate-spin')} />
          تحديث
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard icon={<CheckCircle2 size={18} />} label="حاضرين" value={presentCount} color="emerald" />
        <StatCard icon={<XCircle size={18} />}      label="غائبين"  value={absentCount}  color="red" />
        <StatCard icon={<AlertTriangle size={18} />} label="متأخرين" value={lateCount}   color="amber" />
        <StatCard icon={<Clock size={18} />}          label="لم يسجّلوا" value={noRecordCount} color="zinc" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-zinc-500" />
          <input
            type="date"
            value={filterDate}
            onChange={e => setFilterDate(e.target.value)}
            className="input-field text-sm py-2"
          />
        </div>
        <select
          value={filterEmp}
          onChange={e => setFilterEmp(e.target.value)}
          className="input-field text-sm py-2 flex-1 min-w-[160px]"
        >
          <option value="">كل الموظفين</option>
          {employees.map(e => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin text-emerald-500" />
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEmployees.map(emp => {
            const rec = recordsByEmp.get(emp.id);
            const isExpanded = expandedEmp === emp.id;
            return (
              <div key={emp.id} className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
                <div
                  className="flex flex-wrap items-center justify-between px-5 py-4 gap-3 cursor-pointer hover:bg-zinc-900/50 transition-all"
                  onClick={() => setExpandedEmp(isExpanded ? null : emp.id)}
                >
                  {/* Employee */}
                  <div className="flex items-center gap-3">
                    {emp.profilePic ? (
                      <img src={emp.profilePic} alt={emp.name} className="w-10 h-10 rounded-xl object-cover border border-zinc-800" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-500 flex items-center justify-center font-bold border border-zinc-800">
                        {emp.name.charAt(0)}
                      </div>
                    )}
                    <div>
                      <p className="font-bold text-sm">{emp.name}</p>
                      {(emp.shiftStartTime || emp.shiftEndTime) && (
                        <p className="text-xs text-zinc-500">
                          {emp.shiftStartTime && `من ${emp.shiftStartTime}`}
                          {emp.shiftEndTime && ` → ${emp.shiftEndTime}`}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Status + times */}
                  <div className="flex items-center gap-3 flex-wrap">
                    {rec?.clock_in  && <span className="text-xs text-zinc-500">حضور: <span className="text-emerald-400 font-bold">{rec.clock_in}</span></span>}
                    {rec?.clock_out && <span className="text-xs text-zinc-500">انصراف: <span className="text-red-400 font-bold">{rec.clock_out}</span></span>}
                    {rec && rec.total_work_minutes > 0 && <span className="text-xs text-zinc-500">عمل: <span className="text-blue-400 font-bold">{fmtMins(rec.total_work_minutes)}</span></span>}
                    <StatusBadge status={rec?.status || 'pending'} />
                    {isExpanded ? <ChevronUp size={14} className="text-zinc-600" /> : <ChevronDown size={14} className="text-zinc-600" />}
                  </div>
                </div>

                {/* Expanded actions */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden border-t border-zinc-800"
                    >
                      <div className="px-5 py-4 flex flex-wrap gap-3 bg-zinc-900/50">
                        {rec?.break_start && (
                          <div className="text-xs text-zinc-500">
                            بريك: <span className="text-amber-400 font-bold">{rec.break_start}</span>
                            {rec.break_end && <> → <span className="text-amber-400 font-bold">{rec.break_end}</span></>}
                            {rec.break_minutes > 0 && <span className="text-zinc-600"> ({rec.break_minutes} د)</span>}
                          </div>
                        )}
                        {rec?.notes && <p className="text-xs text-zinc-400 w-full">ملاحظة: {rec.notes}</p>}

                        <div className="flex gap-2 mr-auto">
                          {!rec || rec.status !== 'absent' ? (
                            <button
                              onClick={() => { setAbsentModal(emp); setAbsentNotes(''); }}
                              className="flex items-center gap-2 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-xl text-xs font-bold text-red-400 transition-all"
                            >
                              <UserX size={14} />
                              تسجيل غائب
                            </button>
                          ) : null}
                          {rec && (
                            <button
                              onClick={() => handleDelete(rec.id)}
                              className="p-2 bg-zinc-800 hover:bg-red-500/10 border border-zinc-700 hover:border-red-500/20 rounded-xl text-zinc-500 hover:text-red-400 transition-all"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}

          {filteredEmployees.length === 0 && (
            <div className="text-center py-16 text-zinc-500">
              <Users size={40} className="mx-auto mb-3 text-zinc-800" />
              لا يوجد موظفين
            </div>
          )}
        </div>
      )}

      {/* Mark Absent Modal */}
      {absentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center">
                <UserX size={18} className="text-red-400" />
              </div>
              <div>
                <h3 className="font-bold">تسجيل غياب</h3>
                <p className="text-xs text-zinc-500">{absentModal.name}</p>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm text-zinc-400">ملاحظة (اختياري)</label>
              <input
                type="text"
                value={absentNotes}
                onChange={e => setAbsentNotes(e.target.value)}
                placeholder="سبب الغياب..."
                className="input-field w-full"
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleMarkAbsent}
                disabled={acting}
                className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {acting ? <Loader2 size={16} className="animate-spin" /> : <UserX size={16} />}
                تأكيد الغياب
              </button>
              <button
                onClick={() => setAbsentModal(null)}
                className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-bold transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    emerald: 'text-emerald-400',
    red: 'text-red-400',
    amber: 'text-amber-400',
    zinc: 'text-zinc-400',
  };
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center gap-3">
      <div className={cn(colors[color] || 'text-zinc-400')}>{icon}</div>
      <div>
        <p className={cn('text-2xl font-black', colors[color] || 'text-zinc-400')}>{value}</p>
        <p className="text-xs text-zinc-500">{label}</p>
      </div>
    </div>
  );
}
