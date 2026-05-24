import React, { useMemo, useState } from 'react';
import { User, Calendar, TrendingUp, ShieldAlert, MessageSquare, Zap, ArrowLeft, Award, AlertCircle, Clock, CheckCircle2, FileText } from 'lucide-react';
import { Employee, Mistake, WorkSession, formatDateArabic } from '../types';
import { useData } from '../context/DataContext';
import { format, subMonths, startOfMonth, endOfMonth, isWithinInterval, parseISO, differenceInMinutes } from 'date-fns';
import { cn } from '../utils';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area } from 'recharts';
import PerformanceReports from './PerformanceReports';

interface EmployeeProfilePageProps {
  employeeId: string;
  onBack: () => void;
}

export default function EmployeeProfilePage({ employeeId, onBack }: EmployeeProfilePageProps) {
  const { employees, mistakes: allMistakes, sessions: allSessions, assignments: allAssignments, settings: company } = useData();
  const employee = employees.find(e => e.id === employeeId);
  const mistakes = allMistakes.filter(m => m.employeeId === employeeId);
  const sessions = allSessions.filter(s => s.employeeId === employeeId);
  const assignments = allAssignments.filter(a => a.employeeId === employeeId);
  
  const [activeTab, setActiveTab] = useState<'overview' | 'reports'>('overview');

  if (!employee) return <div>الموظف غير موجود</div>;

  // 1. Cumulative Stats
  const stats = useMemo(() => {
    const totalMsgs = sessions.reduce((sum, s) => {
      const msgMinutes = s.actualResponseMinutes || 0;
      return sum + Math.round((s.avgMessagesPerHour * msgMinutes) / 60);
    }, 0);

    const totalEff = sessions.reduce((sum, s) => {
      const shiftMinutes = (s.shiftHours || 8) * 60;
      const totalBreakMinutes = (s.breaks || []).reduce((sum, b) => {
        if (!b.startTime || !b.endTime) return sum;
        const [h1, m1] = b.startTime.split(':').map(Number);
        const [h2, m2] = b.endTime.split(':').map(Number);
        return sum + ((h2 * 60 + m2) - (h1 * 60 + m1));
      }, 0);
      
      const commentWorkMinutes = s.commentWorkMinutes || 0;
      const netMinutesForMessages = Math.max(0, shiftMinutes - totalBreakMinutes - commentWorkMinutes);
      
      const actualResponseMinutes = s.actualResponseMinutes || 0;
      const totalMessages = Math.round((s.avgMessagesPerHour * actualResponseMinutes) / 60);
      const actualComments = (s.commentEntries || []).reduce((sum, c) => sum + (c.total || 0), 0);

      let totalWorkUnits = 0;
      let totalTargetUnits = 0;

      if (s.messagesEnabled !== false) {
        totalWorkUnits += totalMessages;
        // Target based on base shift hours
        const shiftTarget = (s.shiftHours || 8) * (company.avgMessagesPerHourTarget || 200);
        totalTargetUnits += shiftTarget;
      }

      if (s.commentsEnabled) {
        totalWorkUnits += actualComments * (company.commentToMessageFactor || 2);
        const expectedComments = commentWorkMinutes * (company.commentsPerMinuteTarget || 3);
        totalTargetUnits += expectedComments * (company.commentToMessageFactor || 2);
      }

      const baseEff = totalTargetUnits > 0 ? (totalWorkUnits / totalTargetUnits) * 100 : 0;
      const dayMistakes = mistakes.filter(m => m.date === s.date);
      const deductions = dayMistakes.reduce((sum, m) => sum + m.deduction, 0);
      
      return sum + Math.max(0, baseEff - deductions);
    }, 0);

    const avgEff = sessions.length > 0 ? (totalEff / sessions.length).toFixed(1) : '0';
    
    const totalNetMinutes = sessions.reduce((sum, s) => {
      if (s.messagesEnabled === false) return sum;
      const shiftMinutes = (s.shiftHours || 8) * 60;
      const totalBreakMinutes = (s.breaks || []).reduce((sum, b) => {
        if (!b.startTime || !b.endTime) return sum;
        const [h1, m1] = b.startTime.split(':').map(Number);
        const [h2, m2] = b.endTime.split(':').map(Number);
        return sum + ((h2 * 60 + m2) - (h1 * 60 + m1));
      }, 0);
      const commentWorkMinutes = s.commentWorkMinutes || 0;
      
      const netMinutesForMessages = Math.max(0, shiftMinutes - totalBreakMinutes - commentWorkMinutes);
      return sum + netMinutesForMessages;
    }, 0);

    const avgSpeed = totalNetMinutes > 0 ? (totalMsgs / totalNetMinutes).toFixed(2) : '0';

    return { totalMsgs, avgEff, avgSpeed, totalSessions: sessions.length, totalMistakes: mistakes.length };
  }, [sessions, mistakes, company]);

  // 2. Chart Data (Last 30 days)
  const chartData = useMemo(() => {
    const last30Days = Array.from({ length: 15 }).map((_, i) => {
      const d = format(subMonths(new Date(), 0), 'yyyy-MM-dd'); // This is simplified
      // Let's just use the actual session dates
      return null;
    });

    return sessions
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(-10)
      .map(s => {
        const shiftMinutes = (s.shiftHours || 8) * 60;
        const totalBreakMinutes = (s.breaks || []).reduce((sum, b) => {
          if (!b.startTime || !b.endTime) return sum;
          const [h1, m1] = b.startTime.split(':').map(Number);
          const [h2, m2] = b.endTime.split(':').map(Number);
          return sum + ((h2 * 60 + m2) - (h1 * 60 + m1));
        }, 0);
        
        const commentWorkMinutes = s.commentWorkMinutes || 0;
        const netMinutesForMessages = Math.max(0, shiftMinutes - totalBreakMinutes - commentWorkMinutes);
        
        const actualResponseMinutes = s.actualResponseMinutes || 0;
        
        const totalMessages = s.messagesEnabled !== false ? Math.round((s.avgMessagesPerHour * actualResponseMinutes) / 60) : 0;
        const actualComments = s.commentsEnabled ? (s.commentEntries || []).reduce((sum, c) => sum + (c.total || 0), 0) : 0;

        let totalWorkUnits = 0;
        let totalTargetUnits = 0;

        if (s.messagesEnabled !== false) {
          totalWorkUnits += totalMessages;
          const shiftTarget = (s.shiftHours || 8) * (company.avgMessagesPerHourTarget || 200);
          totalTargetUnits += shiftTarget;
        }

        if (s.commentsEnabled) {
          totalWorkUnits += actualComments * (company.commentToMessageFactor || 2);
          const expectedComments = commentWorkMinutes * (company.commentsPerMinuteTarget || 3);
          totalTargetUnits += expectedComments * (company.commentToMessageFactor || 2);
        }

        const baseEff = totalTargetUnits > 0 ? (totalWorkUnits / totalTargetUnits) * 100 : 0;
        const dayMistakes = mistakes.filter(m => m.date === s.date);
        const deductions = dayMistakes.reduce((sum, m) => sum + m.deduction, 0);
        
        return {
          date: s.date.split('-').slice(1).join('/'),
          efficiency: Math.max(0, baseEff - deductions),
          mistakes: dayMistakes.length
        };
      });
  }, [sessions, mistakes, company]);

  return (
    <div className="space-y-8 pb-20">
      <header className="flex items-center gap-6">
        <button onClick={onBack} className="p-3 bg-zinc-900 hover:bg-zinc-800 rounded-2xl text-zinc-400 hover:text-zinc-100 transition-all border border-zinc-800">
          <ArrowLeft size={24} />
        </button>
        <div>
          <h2 className="text-3xl font-bold">بروفايل الموظف</h2>
          <p className="text-zinc-500 mt-1">تحليل شامل للأداء والجودة</p>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-zinc-900 rounded-2xl w-fit border border-zinc-800">
        <button 
          onClick={() => setActiveTab('overview')}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
            activeTab === 'overview' ? "bg-emerald-600 text-white shadow-lg" : "text-zinc-500 hover:text-zinc-300"
          )}
        >
          <TrendingUp size={18} />
          نظرة عامة
        </button>
        <button 
          onClick={() => setActiveTab('reports')}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
            activeTab === 'reports' ? "bg-emerald-600 text-white shadow-lg" : "text-zinc-500 hover:text-zinc-300"
          )}
        >
          <Award size={18} />
          الجوائز والتقارير
        </button>
      </div>

      {activeTab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Profile Card */}
        <div className="lg:col-span-1 space-y-6">
          <div className="dark-card p-8 text-center relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2 bg-emerald-500" />
            
            <div className="relative inline-block mb-6">
              {employee.profilePic ? (
                <img 
                  src={employee.profilePic} 
                  alt={employee.name} 
                  className="w-32 h-32 rounded-3xl object-cover border-4 border-zinc-800 shadow-2xl"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-32 h-32 rounded-3xl bg-emerald-600/10 text-emerald-500 flex items-center justify-center font-bold text-5xl border-4 border-zinc-800 shadow-2xl">
                  {employee.name.charAt(0)}
                </div>
              )}
              <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-black p-2 rounded-xl shadow-lg">
                <Award size={20} />
              </div>
            </div>

            <h3 className="text-2xl font-black mb-2">{employee.name}</h3>
            <div className="flex items-center justify-center gap-2 text-zinc-500 text-sm mb-6">
              <Calendar size={14} />
              <span>انضم في: {employee.joinDate || 'غير محدد'}</span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-zinc-900 rounded-2xl border border-zinc-800">
                <p className="text-[10px] text-zinc-500 uppercase font-bold mb-1">متوسط الفاعلية</p>
                <p className="text-2xl font-black text-emerald-500">{stats.avgEff}%</p>
              </div>
              <div className="p-4 bg-zinc-900 rounded-2xl border border-zinc-800">
                <p className="text-[10px] text-zinc-500 uppercase font-bold mb-1">إجمالي الرسائل</p>
                <p className="text-2xl font-black text-blue-500">{stats.totalMsgs}</p>
              </div>
            </div>
          </div>

          <div className="dark-card p-6">
            <h4 className="text-lg font-bold mb-6 flex items-center gap-2">
              <Zap className="text-yellow-500" size={20} />
              إحصائيات سريعة
            </h4>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-3 bg-zinc-900/50 rounded-xl">
                <span className="text-sm text-zinc-400">متوسط السرعة (ر/د)</span>
                <div className="flex items-center gap-1">
                  <span className={cn(
                    "font-bold",
                    parseFloat(stats.avgSpeed) >= (company.expectedMessagesPerMinute || 4) ? "text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.4)]" : "text-zinc-100"
                  )}>
                    {stats.avgSpeed}
                  </span>
                  {parseFloat(stats.avgSpeed) >= (company.expectedMessagesPerMinute || 4) && (
                    <span className="animate-pulse text-xs">⚡</span>
                  )}
                </div>
              </div>
              <div className="flex justify-between items-center p-3 bg-zinc-900/50 rounded-xl">
                <span className="text-sm text-zinc-400">إجمالي الجلسات</span>
                <span className="font-bold">{stats.totalSessions} جلسة</span>
              </div>
              <div className="flex justify-between items-center p-3 bg-zinc-900/50 rounded-xl">
                <span className="text-sm text-zinc-400">إجمالي الأخطاء (QC)</span>
                <span className={cn("font-bold", stats.totalMistakes > 5 ? "text-red-500" : "text-emerald-500")}>
                  {stats.totalMistakes} خطأ
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Charts & History */}
        <div className="lg:col-span-2 space-y-8">
          {/* Progress Chart */}
          <div className="dark-card p-8">
            <h4 className="text-xl font-bold mb-8 flex items-center gap-2">
              <TrendingUp className="text-emerald-500" size={24} />
              مؤشر تطور الأداء (آخر 10 جلسات)
            </h4>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorEff" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="date" stroke="#71717a" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#71717a" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '12px' }}
                    itemStyle={{ color: '#10b981' }}
                  />
                  <Area type="monotone" dataKey="efficiency" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEff)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Mistake History */}
          <div className="dark-card p-8">
            <h4 className="text-xl font-bold mb-8 flex items-center gap-2">
              <ShieldAlert className="text-red-500" size={24} />
              سجل الأخطاء والتوجيهات
            </h4>
            <div className="space-y-4">
              {mistakes.length > 0 ? (
                mistakes.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((m) => (
                  <div key={m.id} className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800 flex gap-4 items-start group hover:border-red-500/30 transition-all">
                    <div className="w-20 h-20 rounded-xl overflow-hidden border border-zinc-800 flex-shrink-0">
                      <img src={m.screenshot} alt="Mistake" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex justify-between items-start">
                        <span className="text-xs text-zinc-500 font-bold">{m.date}</span>
                        <span className={cn(
                          "text-[10px] px-2 py-0.5 rounded font-bold",
                          m.severity === 'critical' ? "bg-red-500/10 text-red-500" : 
                          m.severity === 'average' ? "bg-yellow-500/10 text-yellow-500" : "bg-blue-500/10 text-blue-500"
                        )}>
                          {m.severity === 'critical' ? 'خطر' : m.severity === 'average' ? 'متوسط' : 'عادي'}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-zinc-300">{m.description}</p>
                      <div className="flex items-center gap-2 text-[10px] text-emerald-500 font-bold">
                        <CheckCircle2 size={12} />
                        <span>التصحيح: {m.correction}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-black text-red-500">-{m.deduction}%</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-12 bg-zinc-950/50 rounded-3xl border border-dashed border-zinc-800">
                  <CheckCircle2 size={40} className="mx-auto text-emerald-500/20 mb-2" />
                  <p className="text-sm text-zinc-500">لا توجد أخطاء مسجلة لهذا الموظف</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      ) : (
        <PerformanceReports 
          employee={employee}
          sessions={sessions}
          mistakes={mistakes}
          assignments={assignments}
          company={company}
        />
      )}
    </div>
  );
}
