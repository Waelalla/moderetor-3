import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronLeft, MessageSquare, TrendingUp, Users, FileText, Search, Calendar, Eye } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, parseISO, differenceInMinutes, startOfDay, subDays } from 'date-fns';
import { cn } from '../utils';
import { useData } from '../context/DataContext';
import { WorkSession, Employee, CommentEntry } from '../types';

type DateRange = 'today' | 'week' | 'month' | 'custom';

interface SessionRow {
  session: WorkSession;
  employee: Employee | undefined;
  totalPosts: number;
  totalNetGain: number;
  totalMessages: number;
  msgMinutes: number;
}

interface DayGroup {
  date: string;
  rows: SessionRow[];
  totalPosts: number;
  totalNetGain: number;
  totalMessages: number;
  employeeCount: number;
}

function computeMsgMinutes(s: WorkSession): number {
  if (s.actualResponseMinutes !== undefined) return s.actualResponseMinutes;
  if (s.actualResponseEnd && s.actualResponseStart) {
    const diff = differenceInMinutes(parseISO(s.actualResponseEnd), parseISO(s.actualResponseStart));
    return isNaN(diff) ? 0 : Math.max(0, diff);
  }
  return 0;
}

export default function PostSessionsMonitorPage() {
  const { sessions, employees } = useData();

  const [range, setRange] = useState<DateRange>('week');
  const [customFrom, setCustomFrom] = useState(format(subDays(new Date(), 7), 'yyyy-MM-dd'));
  const [customTo, setCustomTo] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [empSearch, setEmpSearch] = useState('');
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());
  const [expandedSessions, setExpandedSessions] = useState<Set<string>>(new Set());

  const today = format(new Date(), 'yyyy-MM-dd');

  const fromDate = useMemo(() => {
    if (range === 'today') return today;
    if (range === 'week') return format(subDays(new Date(), 6), 'yyyy-MM-dd');
    if (range === 'month') return format(subDays(new Date(), 29), 'yyyy-MM-dd');
    return customFrom;
  }, [range, customFrom, today]);

  const toDate = range === 'custom' ? customTo : today;

  const filteredSessions = useMemo(() => {
    return sessions.filter(s => {
      if (s.date < fromDate || s.date > toDate) return false;
      if (empSearch) {
        const emp = employees.find(e => e.id === s.employeeId);
        if (!emp?.name.includes(empSearch)) return false;
      }
      return true;
    });
  }, [sessions, fromDate, toDate, empSearch, employees]);

  const dayGroups = useMemo((): DayGroup[] => {
    const byDate: Record<string, SessionRow[]> = {};
    filteredSessions.forEach(s => {
      const emp = employees.find(e => e.id === s.employeeId);
      const msgMinutes = computeMsgMinutes(s);
      const totalMessages = s.messagesEnabled !== false
        ? Math.round((s.avgMessagesPerHour * msgMinutes) / 60)
        : 0;
      const entries = s.commentEntries || [];
      const totalNetGain = entries.reduce((sum, c) => sum + (c.total || 0), 0);
      const row: SessionRow = {
        session: s,
        employee: emp,
        totalPosts: entries.length,
        totalNetGain,
        totalMessages,
        msgMinutes,
      };
      if (!byDate[s.date]) byDate[s.date] = [];
      byDate[s.date].push(row);
    });
    return Object.entries(byDate)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, rows]) => ({
        date,
        rows,
        totalPosts: rows.reduce((sum, r) => sum + r.totalPosts, 0),
        totalNetGain: rows.reduce((sum, r) => sum + r.totalNetGain, 0),
        totalMessages: rows.reduce((sum, r) => sum + r.totalMessages, 0),
        employeeCount: rows.length,
      }));
  }, [filteredSessions, employees]);

  const grandTotals = useMemo(() => ({
    sessions: filteredSessions.length,
    posts: dayGroups.reduce((sum, d) => sum + d.totalPosts, 0),
    netGain: dayGroups.reduce((sum, d) => sum + d.totalNetGain, 0),
    messages: dayGroups.reduce((sum, d) => sum + d.totalMessages, 0),
    days: dayGroups.length,
  }), [dayGroups, filteredSessions]);

  const toggleDate = (date: string) => {
    setExpandedDates(prev => {
      const next = new Set(prev);
      next.has(date) ? next.delete(date) : next.add(date);
      return next;
    });
  };

  const toggleSession = (id: string) => {
    setExpandedSessions(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const formatDateAr = (dateStr: string) => {
    try {
      return format(parseISO(dateStr), 'yyyy/MM/dd');
    } catch { return dateStr; }
  };

  const RangeButton = ({ id, label }: { id: DateRange; label: string }) => (
    <button
      onClick={() => setRange(id)}
      className={cn(
        'px-4 py-2 rounded-lg text-sm font-medium transition-all',
        range === id
          ? 'bg-emerald-600 text-white'
          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100'
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-zinc-100">متابعة جلسات البوستات</h1>
        <p className="text-zinc-500 text-sm mt-1">عرض إجمالي الكومنتات وصافي الإضافات لكل موظف بالتفصيل</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'أيام', value: grandTotals.days, color: 'text-blue-400', bg: 'bg-blue-600/10', Icon: Calendar },
          { label: 'جلسات', value: grandTotals.sessions, color: 'text-violet-400', bg: 'bg-violet-600/10', Icon: FileText },
          { label: 'بوستات متابَعة', value: grandTotals.posts, color: 'text-orange-400', bg: 'bg-orange-600/10', Icon: Eye },
          { label: 'صافي كومنتات', value: grandTotals.netGain.toLocaleString(), color: 'text-emerald-400', bg: 'bg-emerald-600/10', Icon: TrendingUp },
          { label: 'رسائل', value: grandTotals.messages.toLocaleString(), color: 'text-sky-400', bg: 'bg-sky-600/10', Icon: MessageSquare },
        ].map(({ label, value, color, bg, Icon }) => (
          <div key={label} className={cn('rounded-xl p-4 border border-zinc-800', bg)}>
            <div className="flex items-center gap-2 mb-2">
              <Icon size={16} className={color} />
              <span className="text-xs text-zinc-500">{label}</span>
            </div>
            <p className={cn('text-2xl font-bold', color)}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-sm text-zinc-500 ml-2">الفترة:</span>
          <RangeButton id="today" label="اليوم" />
          <RangeButton id="week" label="آخر 7 أيام" />
          <RangeButton id="month" label="آخر 30 يوم" />
          <RangeButton id="custom" label="مخصص" />

          {range === 'custom' && (
            <div className="flex gap-2 items-center mr-2">
              <input
                type="date"
                value={customFrom}
                onChange={e => setCustomFrom(e.target.value)}
                className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100"
              />
              <span className="text-zinc-500">—</span>
              <input
                type="date"
                value={customTo}
                onChange={e => setCustomTo(e.target.value)}
                className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100"
              />
            </div>
          )}
        </div>

        <div className="relative max-w-xs">
          <Search size={16} className="absolute top-1/2 -translate-y-1/2 right-3 text-zinc-500" />
          <input
            type="text"
            placeholder="بحث باسم الموظف..."
            value={empSearch}
            onChange={e => setEmpSearch(e.target.value)}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg pr-9 pl-4 py-2 text-sm text-zinc-100 placeholder-zinc-600"
          />
        </div>
      </div>

      {/* Day Groups */}
      {dayGroups.length === 0 ? (
        <div className="text-center py-20 text-zinc-600 text-lg">لا توجد جلسات في الفترة المحددة</div>
      ) : (
        <div className="space-y-4">
          {dayGroups.map(day => {
            const isExpanded = expandedDates.has(day.date);
            return (
              <div key={day.date} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
                {/* Day Header */}
                <button
                  onClick={() => toggleDate(day.date)}
                  className="w-full flex items-center gap-4 px-6 py-4 hover:bg-zinc-800/50 transition-colors text-right"
                >
                  <ChevronDown
                    size={18}
                    className={cn('text-zinc-500 transition-transform', isExpanded ? 'rotate-0' : '-rotate-90')}
                  />
                  <span className="font-bold text-zinc-100 text-base w-28">{formatDateAr(day.date)}</span>

                  <div className="flex gap-6 flex-wrap mr-4">
                    <span className="text-sm text-zinc-400">
                      <span className="text-violet-400 font-bold">{day.employeeCount}</span> موظف
                    </span>
                    <span className="text-sm text-zinc-400">
                      <span className="text-orange-400 font-bold">{day.totalPosts}</span> بوست
                    </span>
                    <span className="text-sm text-zinc-400">
                      صافي: <span className="text-emerald-400 font-bold">+{day.totalNetGain.toLocaleString()}</span>
                    </span>
                    <span className="text-sm text-zinc-400">
                      رسائل: <span className="text-sky-400 font-bold">{day.totalMessages.toLocaleString()}</span>
                    </span>
                  </div>
                </button>

                {/* Employee Rows */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-zinc-800">
                        {/* Table Header */}
                        <div className="grid grid-cols-6 gap-4 px-6 py-2 bg-zinc-950 text-xs text-zinc-500 font-medium">
                          <span className="col-span-2">الموظف</span>
                          <span className="text-center">بوستات</span>
                          <span className="text-center">صافي كومنتات</span>
                          <span className="text-center">رسائل</span>
                          <span className="text-center">تفاصيل</span>
                        </div>

                        {day.rows.map(row => {
                          const isSessionExpanded = expandedSessions.has(row.session.id);
                          return (
                            <div key={row.session.id} className="border-t border-zinc-800/60">
                              {/* Row */}
                              <div className="grid grid-cols-6 gap-4 px-6 py-3 items-center hover:bg-zinc-800/30 transition-colors">
                                {/* Employee */}
                                <div className="col-span-2 flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full bg-emerald-600/20 flex items-center justify-center text-emerald-400 font-bold text-sm">
                                    {row.employee?.name?.charAt(0) || '?'}
                                  </div>
                                  <span className="font-medium text-zinc-100 text-sm">{row.employee?.name || 'غير معروف'}</span>
                                </div>

                                {/* Posts count */}
                                <div className="text-center">
                                  {row.totalPosts > 0 ? (
                                    <span className="px-2 py-1 bg-orange-600/15 text-orange-400 rounded-full text-xs font-bold">
                                      {row.totalPosts}
                                    </span>
                                  ) : (
                                    <span className="text-zinc-700 text-xs">—</span>
                                  )}
                                </div>

                                {/* Net gain */}
                                <div className="text-center">
                                  {row.totalNetGain > 0 ? (
                                    <span className="font-bold text-emerald-400 text-sm">+{row.totalNetGain.toLocaleString()}</span>
                                  ) : (
                                    <span className="text-zinc-700 text-xs">—</span>
                                  )}
                                </div>

                                {/* Messages */}
                                <div className="text-center">
                                  {row.totalMessages > 0 ? (
                                    <span className="font-bold text-sky-400 text-sm">{row.totalMessages.toLocaleString()}</span>
                                  ) : (
                                    <span className="text-zinc-700 text-xs">—</span>
                                  )}
                                </div>

                                {/* Expand button */}
                                <div className="text-center">
                                  {row.totalPosts > 0 ? (
                                    <button
                                      onClick={() => toggleSession(row.session.id)}
                                      className={cn(
                                        'inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium transition-all',
                                        isSessionExpanded
                                          ? 'bg-emerald-600/20 text-emerald-400'
                                          : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                                      )}
                                    >
                                      <ChevronLeft size={12} className={cn('transition-transform', isSessionExpanded ? '-rotate-90' : '')} />
                                      {isSessionExpanded ? 'إخفاء' : 'تفاصيل'}
                                    </button>
                                  ) : (
                                    <span className="text-zinc-700 text-xs">لا بوستات</span>
                                  )}
                                </div>
                              </div>

                              {/* Post Details */}
                              <AnimatePresence>
                                {isSessionExpanded && row.session.commentEntries?.length > 0 && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.15 }}
                                    className="overflow-hidden"
                                  >
                                    <div className="mx-6 mb-3 rounded-xl overflow-hidden border border-zinc-800">
                                      {/* Posts table header */}
                                      <div className="grid grid-cols-4 gap-4 px-4 py-2 bg-zinc-950 text-xs text-zinc-600 font-medium">
                                        <span className="col-span-1">اسم البوست</span>
                                        <span className="text-center">قبل</span>
                                        <span className="text-center">بعد</span>
                                        <span className="text-center">صافي</span>
                                      </div>
                                      {row.session.commentEntries.map((entry: CommentEntry, idx: number) => (
                                        <div
                                          key={idx}
                                          className={cn(
                                            'grid grid-cols-4 gap-4 px-4 py-2.5 text-sm border-t border-zinc-800/50',
                                            idx % 2 === 0 ? 'bg-zinc-900' : 'bg-zinc-900/50'
                                          )}
                                        >
                                          <span className="text-zinc-300 truncate" title={entry.postName}>{entry.postName || '—'}</span>
                                          <span className="text-center text-zinc-500">{entry.startCount?.toLocaleString() ?? '—'}</span>
                                          <span className="text-center text-zinc-400">{entry.endCount?.toLocaleString() ?? '—'}</span>
                                          <span className={cn(
                                            'text-center font-bold',
                                            (entry.total || 0) > 0 ? 'text-emerald-400' : 'text-red-400'
                                          )}>
                                            {(entry.total || 0) > 0 ? '+' : ''}{entry.total?.toLocaleString() ?? '0'}
                                          </span>
                                        </div>
                                      ))}
                                      {/* Subtotal row */}
                                      <div className="grid grid-cols-4 gap-4 px-4 py-2 bg-zinc-950 border-t border-zinc-700 text-xs font-bold">
                                        <span className="text-zinc-500">الإجمالي</span>
                                        <span className="text-center text-zinc-500">—</span>
                                        <span className="text-center text-zinc-500">—</span>
                                        <span className="text-center text-emerald-400">+{row.totalNetGain.toLocaleString()}</span>
                                      </div>
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}

                        {/* Day Summary Row */}
                        <div className="grid grid-cols-6 gap-4 px-6 py-3 bg-zinc-950/60 border-t border-zinc-800 text-xs font-bold">
                          <span className="col-span-2 text-zinc-500">إجمالي اليوم</span>
                          <span className="text-center text-orange-400">{day.totalPosts}</span>
                          <span className="text-center text-emerald-400">+{day.totalNetGain.toLocaleString()}</span>
                          <span className="text-center text-sky-400">{day.totalMessages.toLocaleString()}</span>
                          <span />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
