import React, { useMemo } from 'react';
import { 
  MessageSquare, 
  MessageCircle, 
  Zap, 
  Users, 
  CheckCircle2, 
  AlertTriangle, 
  Trophy, 
  TrendingUp, 
  TrendingDown,
  Clock,
  ArrowUpRight,
  ListTodo,
  AlertCircle
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { DailyReport, Employee, WorkSession, AdminChecklist, DEFAULT_CHECKLIST, formatDateArabic, TaskAssignment } from '../types';
import { format, differenceInMinutes, parseISO, isToday, subDays } from 'date-fns';
import { cn } from '../utils';
import { useData } from '../context/DataContext';

export default function Dashboard() {
  const { sessions, reports, employees, settings: companySettings, assignments, mistakes } = useData();
  
  const today = format(new Date(), 'yyyy-MM-dd');
  const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

  const todaySessions = useMemo(() => sessions.filter(s => s.date === today), [sessions, today]);
  const yesterdaySessions = useMemo(() => sessions.filter(s => s.date === yesterday), [sessions, yesterday]);
  const todayReport = useMemo(() => reports.find(r => r.date === today), [reports, today]);

  const todayAssignments = useMemo(() => assignments.filter(a => a.date === today), [assignments, today]);

  const stats = useMemo(() => {
    const calculateTotals = (sessList: typeof sessions) => {
      let msgs = 0;
      let comments = 0;
      let totalNetMinutes = 0;
      
      sessList.forEach(s => {
        const isMsgsEnabled = s.messagesEnabled !== false;
        const shiftMinutes = (s.shiftHours || 8) * 60;
        const totalBreakMinutes = (s.breaks || []).reduce((sum, b) => {
          if (!b.startTime || !b.endTime) return sum;
          const [h1, m1] = b.startTime.split(':').map(Number);
          const [h2, m2] = b.endTime.split(':').map(Number);
          return sum + ((h2 * 60 + m2) - (h1 * 60 + m1));
        }, 0);
        
        const commentWorkMinutes = s.commentWorkMinutes || 0;
        const netMinutesForMessages = Math.max(0, shiftMinutes - totalBreakMinutes - commentWorkMinutes);
        
        const actualMinutes = s.actualResponseMinutes || 0;
        const sMsgs = Math.round((s.avgMessagesPerHour * actualMinutes) / 60) || 0;
        msgs += sMsgs;
        comments += s.commentsEnabled ? (s.commentEntries || []).reduce((sum, c) => sum + (c.total || 0), 0) : 0;
        
        if (isMsgsEnabled) {
          totalNetMinutes += netMinutesForMessages;
        }
      });
      
      return { msgs, comments, avgSpeed: totalNetMinutes > 0 ? (msgs / totalNetMinutes).toFixed(2) : '0' };
    };

    const current = calculateTotals(todaySessions);
    const prev = calculateTotals(yesterdaySessions);

    const getTrend = (curr: number, p: number) => {
      if (p === 0) return { val: 0, up: true };
      const diff = ((curr - p) / p) * 100;
      return { val: Math.abs(Math.round(diff)), up: diff >= 0 };
    };

    return {
      msgs: { val: current.msgs, trend: getTrend(current.msgs, prev.msgs) },
      comments: { val: current.comments, trend: getTrend(current.comments, prev.comments) },
      speed: { val: current.avgSpeed, trend: getTrend(parseFloat(current.avgSpeed), parseFloat(prev.avgSpeed)) },
      active: todaySessions.length
    };
  }, [todaySessions, yesterdaySessions]);

  // 2. Admin Checklist Data
  const checklistData = useMemo(() => {
    if (!todayReport) return [{ name: 'Pending', value: 11, color: '#27272a' }];
    const completed = Object.values(todayReport.adminChecklist).filter(Boolean).length;
    return [
      { name: 'Completed', value: completed, color: '#10b981' },
      { name: 'Pending', value: 11 - completed, color: '#27272a' }
    ];
  }, [todayReport]);

  const completionRate = todayReport ? Math.round((Object.values(todayReport.adminChecklist).filter(Boolean).length / 11) * 100) : 0;

  // 3. Employee Efficiency
  const employeeEfficiency = useMemo(() => {
    
    return todaySessions.map(s => {
      const emp = employees.find(e => e.id === s.employeeId);
      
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

      // Dynamic Target Logic
      let totalWorkUnits = 0;
      let totalTargetUnits = 0;

      if (s.messagesEnabled !== false) {
        totalWorkUnits += totalMessages;
        // Target based on base shift hours
        const shiftTarget = (s.shiftHours || 8) * (companySettings.avgMessagesPerHourTarget || 200);
        totalTargetUnits += shiftTarget;
      }

      if (s.commentsEnabled) {
        totalWorkUnits += actualComments * (companySettings.commentToMessageFactor || 2);
        const expectedComments = commentWorkMinutes * (companySettings.commentsPerMinuteTarget || 3);
        totalTargetUnits += expectedComments * (companySettings.commentToMessageFactor || 2);
      }

      const baseEfficiency = totalTargetUnits > 0 ? (totalWorkUnits / totalTargetUnits) * 100 : 0;
      
      // Apply Deductions from Mistakes
      const dayMistakes = mistakes.filter(m => m.employeeId === s.employeeId && m.date === s.date);
      const totalDeduction = dayMistakes.reduce((sum, m) => sum + m.deduction, 0);
      
      const finalEfficiency = Math.max(0, baseEfficiency - totalDeduction);
      const safeEfficiency = isNaN(finalEfficiency) ? 0 : parseFloat(finalEfficiency.toFixed(2));

      // Proportions for Progress Bar
      const messagePercent = totalTargetUnits > 0 ? (totalMessages / totalTargetUnits) * 100 : 0;
      const commentPercent = totalTargetUnits > 0 ? ((actualComments * (companySettings.commentToMessageFactor || 2)) / totalTargetUnits) * 100 : 0;

      // Status Logic
      let status: 'active' | 'break' | 'alert' = 'active';
      const isCurrentlyInBreak = (s.breaks || []).some(b => {
        const now = format(new Date(), 'HH:mm');
        return now >= b.startTime && now <= b.endTime;
      });

      if (isCurrentlyInBreak) status = 'break';
      else if (totalBreakMinutes > 60 || safeEfficiency < 50) status = 'alert';
      
      return {
        name: emp?.name || 'Unknown',
        efficiency: safeEfficiency,
        baseEfficiency: parseFloat(baseEfficiency.toFixed(2)),
        deductions: totalDeduction,
        messagePercent,
        commentPercent,
        status,
        messages: totalMessages,
        comments: actualComments
      };
    }).sort((a, b) => b.efficiency - a.efficiency);
  }, [todaySessions, employees, companySettings]);

  // 4. Leaderboard
  const leaderboard = useMemo(() => {
    if (todaySessions.length === 0) return null;
    
    const getProductivityPoints = (s: WorkSession) => {
      const messageWorkMin = s.actualResponseMinutes || 0;
      const msgs = (s.avgMessagesPerHour * messageWorkMin) / 60;
      const comments = s.commentsEnabled ? (s.commentEntries || []).reduce((sum, c) => sum + (c.total || 0), 0) : 0;
      
      // Total Units = Messages + (Comments * Factor)
      const units = msgs + (comments * (companySettings.commentToMessageFactor || 2));
      return isNaN(units) ? 0 : units;
    };

    const sortedByPoints = [...todaySessions].sort((a, b) => getProductivityPoints(b) - getProductivityPoints(a));
    
    const mostComments = [...todaySessions].sort((a, b) => {
      const aC = (a.commentEntries || []).reduce((sum, c) => sum + c.total, 0);
      const bC = (b.commentEntries || []).reduce((sum, c) => sum + c.total, 0);
      return bC - aC;
    })[0];

    const mostHours = [...todaySessions].sort((a, b) => {
      const aMin = a.actualResponseMinutes || 0;
      const bMin = b.actualResponseMinutes || 0;
      const aCMin = a.commentWorkMinutes || 0;
      const bCMin = b.commentWorkMinutes || 0;
      return (aMin + aCMin) - (bMin + bCMin); // Wait, should be b - a for descending
    });
    
    const topHours = mostHours.reverse()[0];

    return {
      fastest: { name: employees.find(e => e.id === sortedByPoints[0].employeeId)?.name, val: 'الأعلى إنتاجية (نقاط)' },
      comments: { name: employees.find(e => e.id === mostComments.employeeId)?.name, val: 'أكثر كومنتات' },
      hours: { name: employees.find(e => e.id === topHours.employeeId)?.name, val: 'أعلى ساعات عمل فعلي' }
    };
  }, [todaySessions, employees, companySettings]);

  // 5. Alerts
  const alerts = useMemo(() => {
    const list = [];
    if (!todayReport?.adminChecklist.managementAccessSheet) {
      list.push({ type: 'warning', msg: 'لم يتم البدء في رد رسايل الوصول للإدارة حتى الآن' });
    }
    
    todaySessions.forEach(s => {
      const emp = employees.find(e => e.id === s.employeeId);
      const breakMinutes = (s.breaks || []).reduce((sum, b) => sum + differenceInMinutes(parseISO(`${s.date}T${b.endTime}`), parseISO(`${s.date}T${b.startTime}`)), 0);
      if (breakMinutes > 45) {
        list.push({ type: 'danger', msg: `الموظف ${emp?.name} تجاوز وقت البريك المسموح (${breakMinutes} دقيقة)` });
      }
    });

    if (todayReport?.adminChecklist.otherPagesComments) {
      list.push({ type: 'success', msg: 'تم الانتهاء من كافة كومنتات البيدجات الثانية' });
    }

    return list;
  }, [todayReport, todaySessions, employees]);

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          {companySettings.logo && (
            <div className="w-16 h-16 rounded-2xl bg-white p-2 flex items-center justify-center overflow-hidden border border-zinc-800 shadow-xl">
              <img src={companySettings.logo} alt="Logo" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
            </div>
          )}
          <div>
            <h2 className="text-4xl font-black tracking-tighter">{companySettings.name || 'مركز القيادة'}</h2>
            <p className="text-zinc-500 mt-2 font-medium">
              {companySettings.managerName ? `بإشراف: ${companySettings.managerName}` : `نظرة شاملة على أداء الفريق اليوم - ${formatDateArabic(today)}`}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <div className="px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-emerald-500 text-sm font-bold">مباشر الآن</span>
          </div>
        </div>
      </header>

      {/* 1. Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="إجمالي رسائل اليوم" 
          value={stats.msgs.val.toLocaleString()} 
          icon={<MessageSquare className="text-emerald-500" />}
          trend={stats.msgs.trend}
        />
        <StatCard 
          title="إجمالي الكومنتات" 
          value={stats.comments.val.toLocaleString()} 
          icon={<MessageCircle className="text-blue-500" />}
          trend={stats.comments.trend}
        />
        <StatCard 
          title="متوسط سرعة الرد" 
          value={`${stats.speed.val}/د`} 
          icon={<Zap className={cn(
            parseFloat(stats.speed.val) >= (companySettings.expectedMessagesPerMinute || 4) ? "text-emerald-500" : "text-red-500"
          )} />}
          trend={stats.speed.trend}
          isSpeed
          expectedSpeed={companySettings.expectedMessagesPerMinute || 4}
        />
        <StatCard 
          title="الموظفون النشطون" 
          value={stats.active} 
          icon={<Users className="text-purple-500" />}
          trend={{ val: 0, up: true }}
          isNeutral
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* 2. Admin Checklist Chart */}
        <div className="dark-card lg:col-span-1 flex flex-col items-center justify-center p-8">
          <h3 className="text-xl font-bold mb-6 self-start">إنجاز المهام الإدارية</h3>
          <div className="relative w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={checklistData}
                  innerRadius={80}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {checklistData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-4xl font-black">{completionRate}%</span>
              <span className="text-xs text-zinc-500 uppercase tracking-widest">مكتمل</span>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 w-full">
            <div className="p-3 bg-zinc-900 rounded-xl border border-zinc-800 text-center">
              <p className="text-xs text-zinc-500 mb-1">خلصانة</p>
              <p className="text-xl font-bold text-emerald-500">{checklistData[0]?.value || 0}</p>
            </div>
            <div className="p-3 bg-zinc-900 rounded-xl border border-zinc-800 text-center">
              <p className="text-xs text-zinc-500 mb-1">لسة</p>
              <p className="text-xl font-bold text-zinc-400">{checklistData[1]?.value || 0}</p>
            </div>
          </div>
        </div>

        {/* 3. Employee Efficiency */}
        <div className="dark-card lg:col-span-2">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-bold">فاعلية الموظفين</h3>
            <span className="text-xs text-zinc-500">محدث لحظياً</span>
          </div>
          <div className="space-y-6">
            {employeeEfficiency.map((emp, idx) => (
              <div key={idx} className="space-y-2">
                <div className="flex justify-between items-end">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-2 h-2 rounded-full",
                      emp.status === 'active' ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" :
                      emp.status === 'break' ? "bg-yellow-500" : "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
                    )} />
                    <span className="font-bold">{emp.name}</span>
                    <span className="text-[10px] text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800">
                      {emp.messages} رسالة | {emp.comments} كومنت
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-zinc-500 block">إجمالي الفاعلية</span>
                    <div className="flex items-center justify-end gap-1">
                      {emp.efficiency > 100 && <span className="animate-bounce">🔥</span>}
                      <span className={cn(
                        "font-black text-xl transition-all",
                        emp.efficiency > 100 ? "text-yellow-400 drop-shadow-[0_0_10px_rgba(250,204,21,0.6)]" : "text-emerald-500"
                      )}>
                        {emp.efficiency}%
                      </span>
                    </div>
                  </div>
                </div>
                <div className={cn(
                  "h-3 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800 flex relative",
                  emp.efficiency > 100 && "shadow-[0_0_15px_rgba(168,85,247,0.3)] border-purple-500/30"
                )}>
                  {/* Message Work (Blue) */}
                  <div 
                    className="h-full bg-blue-500 transition-all duration-1000 flex-shrink-0"
                    style={{ width: `${Math.min(emp.messagePercent, 100)}%` }}
                    title="وقت الرسائل"
                  />
                  {/* Comment Work (Green) */}
                  <div 
                    className="h-full bg-emerald-500 transition-all duration-1000 flex-shrink-0"
                    style={{ width: `${Math.min(emp.commentPercent, 100 - Math.min(emp.messagePercent, 100))}%` }}
                    title="وقت الكومنتات"
                  />
                  {/* Bonus Work (Purple) */}
                  {emp.efficiency > 100 && (
                    <div 
                      className="h-full bg-purple-500 transition-all duration-1000 flex-shrink-0 animate-pulse"
                      style={{ width: `${Math.min(emp.efficiency - 100, 100)}%` }}
                      title="مجهود إضافي"
                    />
                  )}
                </div>
                <div className="flex gap-4 text-[10px] text-zinc-500">
                  <div className="flex items-center gap-1">
                    <div className="w-2 h-2 bg-blue-500 rounded-full" />
                    <span>وقت الرسائل</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                    <span>وقت الكومنتات</span>
                  </div>
                  {employeeEfficiency.some(e => e.efficiency > 100) && (
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse" />
                      <span className="text-purple-400 font-bold">مجهود استثنائي 🔥</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {employeeEfficiency.length === 0 && (
              <div className="py-20 text-center text-zinc-600 italic">لا توجد جلسات نشطة حالياً</div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* 4. Leaderboard */}
        <div className="dark-card lg:col-span-1">
          <div className="flex items-center gap-3 mb-6">
            <Trophy className="text-yellow-500" />
            <h3 className="text-xl font-bold">قائمة المتصدرين</h3>
          </div>
          <div className="space-y-4">
            {leaderboard ? (
              <>
                <LeaderItem rank={1} name={leaderboard.fastest.name} label={leaderboard.fastest.val} color="bg-yellow-500" />
                <LeaderItem rank={2} name={leaderboard.comments.name} label={leaderboard.comments.val} color="bg-zinc-300" />
                <LeaderItem rank={3} name={leaderboard.hours.name} label={leaderboard.hours.val} color="bg-orange-400" />
              </>
            ) : (
              <p className="text-center py-10 text-zinc-600 italic">في انتظار البيانات...</p>
            )}
          </div>
        </div>

        {/* 5. Smart Alerts */}
        <div className="dark-card lg:col-span-2">
          <div className="flex items-center gap-3 mb-6">
            <AlertTriangle className="text-orange-500" />
            <h3 className="text-xl font-bold">التنبيهات الذكية</h3>
          </div>
          <div className="space-y-3">
            {alerts.map((alert, idx) => (
              <div 
                key={idx} 
                className={cn(
                  "p-4 rounded-xl border flex items-center gap-4 animate-in slide-in-from-right duration-500",
                  alert.type === 'warning' ? "bg-yellow-500/10 border-yellow-500/20 text-yellow-500" :
                  alert.type === 'danger' ? "bg-red-500/10 border-red-500/20 text-red-500" :
                  "bg-emerald-500/10 border-emerald-500/20 text-emerald-500"
                )}
              >
                {alert.type === 'success' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
                <p className="font-medium">{alert.msg}</p>
              </div>
            ))}
            {alerts.length === 0 && (
              <div className="py-10 text-center text-zinc-600 italic">لا توجد تنبيهات حالياً</div>
            )}
          </div>
        </div>
      </div>

      {/* 6. Today's Task Assignments */}
      <div className="dark-card">
        <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
          <ListTodo className="text-blue-500" />
          توزيع المهام اليوم ({todayAssignments.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {todayAssignments.length > 0 ? (
            todayAssignments.map((a) => {
              const emp = employees.find(e => e.id === a.employeeId);
              const totalTasks = a.branches.reduce((sum, b) => sum + b.tasks.length, 0);
              return (
                <div key={a.id} className="flex items-center justify-between p-4 bg-zinc-950 rounded-xl border border-zinc-800 hover:border-blue-500/30 transition-all">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-600/20 flex items-center justify-center text-blue-500 font-bold">
                      {emp?.name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-bold text-sm">{emp?.name}</p>
                      <p className="text-[10px] text-zinc-500">{totalTasks} مهمة موكلة</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end max-w-[120px]">
                    {a.branches.slice(0, 2).map(b => (
                      <span key={b.name} className="text-[8px] px-1.5 py-0.5 bg-zinc-900 rounded text-zinc-400 border border-zinc-800">
                        {b.name}
                      </span>
                    ))}
                    {a.branches.length > 2 && <span className="text-[8px] px-1.5 py-0.5 bg-zinc-900 rounded text-zinc-400">+{a.branches.length - 2}</span>}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="col-span-full text-center py-12 text-zinc-500 bg-zinc-950/50 rounded-2xl border border-dashed border-zinc-800">
              <AlertCircle className="mx-auto mb-2 opacity-20" size={40} />
              <p className="text-sm">لم يتم توزيع مهام اليوم بعد</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, trend, isNeutral = false, isSpeed = false, expectedSpeed = 4 }: any) {
  const isGoodSpeed = isSpeed && parseFloat(value) >= expectedSpeed;
  
  return (
    <div className={cn(
      "dark-card p-6 group transition-all",
      isSpeed ? (isGoodSpeed ? "hover:border-emerald-500/30" : "hover:border-red-500/30") : "hover:border-emerald-500/30"
    )}>
      <div className="flex justify-between items-start mb-4">
        <div className={cn(
          "p-3 bg-zinc-900 rounded-xl border border-zinc-800 group-hover:scale-110 transition-transform",
          isSpeed && (isGoodSpeed ? "border-emerald-500/20" : "border-red-500/20")
        )}>
          {icon}
        </div>
        {!isNeutral && (
          <div className={cn(
            "flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg",
            trend.up ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"
          )}>
            {trend.up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {trend.val}%
          </div>
        )}
      </div>
      <p className="text-zinc-500 text-sm font-medium">{title}</p>
      <div className="flex items-baseline gap-2">
        <p className={cn(
          "text-3xl font-black mt-1",
          isSpeed && (isGoodSpeed ? "text-emerald-500" : "text-red-500")
        )}>{value}</p>
        {isSpeed && (
          <span className="text-[10px] text-zinc-500 font-bold">
            (المستهدف: {expectedSpeed})
          </span>
        )}
      </div>
    </div>
  );
}

function LeaderItem({ rank, name, label, color }: any) {
  return (
    <div className="flex items-center gap-4 p-4 bg-zinc-900/50 rounded-2xl border border-zinc-800/50 hover:bg-zinc-900 transition-colors">
      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center font-black text-black", color)}>
        {rank}
      </div>
      <div className="flex-1">
        <p className="font-bold text-lg">{name}</p>
        <p className="text-xs text-zinc-500 font-medium">{label}</p>
      </div>
      <ArrowUpRight className="text-zinc-700" size={20} />
    </div>
  );
}
