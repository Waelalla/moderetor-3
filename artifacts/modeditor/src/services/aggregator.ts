import { WorkSession, Mistake, Employee, CompanySettings, Badge, TaskAssignment } from '../types';
import { differenceInMinutes, parseISO, format, startOfMonth, endOfMonth, isWithinInterval, subMonths, isSameMonth } from 'date-fns';

export interface PerformanceStats {
  totalMessages: number;
  totalComments: number;
  avgEfficiency: number;
  avgSpeed: number;
  mistakesCount: {
    normal: number;
    average: number;
    critical: number;
  };
  totalDeductions: number;
  daysWorked: number;
  dailyEfficiency: { date: string; efficiency: number }[];
  branchDistribution: Record<string, number>;
}

export const calculateEfficiency = (session: WorkSession, settings: CompanySettings) => {
  const msgMinutes = session.actualResponseMinutes || 0;
  const commentMinutes = session.commentWorkMinutes || 0;
  
  const totalMsgs = Math.round((session.avgMessagesPerHour * msgMinutes) / 60);
  const totalComments = (session.commentEntries || []).reduce((sum, c) => sum + c.total, 0);
  
  // Target based on base shift hours (input during session registration)
  const msgTarget = (session.shiftHours || 8) * settings.avgMessagesPerHourTarget;
  
  // Comment target remains based on actual comment work minutes
  const commentTarget = settings.commentsPerMinuteTarget * commentMinutes;
  
  const totalTarget = msgTarget + (commentTarget * settings.commentToMessageFactor);
  const totalActual = totalMsgs + (totalComments * settings.commentToMessageFactor);
  
  if (totalTarget === 0) return 0;
  return Math.round((totalActual / totalTarget) * 100);
};

export const getEmployeeStats = (
  employeeId: string,
  sessions: WorkSession[],
  mistakes: Mistake[],
  assignments: TaskAssignment[],
  settings: CompanySettings,
  startDate: Date,
  endDate: Date
): PerformanceStats => {
  const filteredSessions = sessions.filter(s => 
    s.employeeId === employeeId && 
    isWithinInterval(parseISO(s.date), { start: startDate, end: endDate })
  );

  const filteredMistakes = mistakes.filter(m => 
    m.employeeId === employeeId && 
    isWithinInterval(parseISO(m.date), { start: startDate, end: endDate })
  );

  const filteredAssignments = assignments.filter(a => 
    a.employeeId === employeeId && 
    isWithinInterval(parseISO(a.date), { start: startDate, end: endDate })
  );

  let totalMessages = 0;
  let totalComments = 0;
  let totalEfficiency = 0;
  let totalSpeed = 0;
  const dailyEfficiency: { date: string; efficiency: number }[] = [];
  const branchDistribution: Record<string, number> = {};

  filteredSessions.forEach(s => {
    const eff = calculateEfficiency(s, settings);
    const msgMinutes = s.actualResponseMinutes || 0;
    const msgs = Math.round((s.avgMessagesPerHour * msgMinutes) / 60);
    const comments = (s.commentEntries || []).reduce((sum, c) => sum + c.total, 0);
    
    totalMessages += msgs;
    totalComments += comments;
    totalEfficiency += eff;
    
    // Calculate Speed using the new formula: Messages / (ShiftMinutes - Breaks - CommentTime)
    const totalBreakMinutes = (s.breaks || []).reduce((total, b) => {
      if (!b.startTime || !b.endTime) return total;
      // We don't have the date here easily, but we can assume same day
      const [h1, m1] = b.startTime.split(':').map(Number);
      const [h2, m2] = b.endTime.split(':').map(Number);
      const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
      return total + (isNaN(diff) ? 0 : diff);
    }, 0);
    
    const netMinutesForMessages = Math.max(0, (s.shiftHours * 60) - totalBreakMinutes - (s.commentWorkMinutes || 0));
    const speed = netMinutesForMessages > 0 ? msgs / netMinutesForMessages : 0;
    totalSpeed += speed;
    
    dailyEfficiency.push({ date: s.date, efficiency: eff });
  });

  filteredAssignments.forEach(a => {
    a.branches.forEach(b => {
      const branchHours = b.tasks.reduce((sum, t) => sum + (t.selected ? t.hours : 0), 0);
      if (branchHours > 0) {
        branchDistribution[b.name] = (branchDistribution[b.name] || 0) + branchHours;
      }
    });
  });

  const mistakesCount = {
    normal: filteredMistakes.filter(m => m.severity === 'normal').length,
    average: filteredMistakes.filter(m => m.severity === 'average').length,
    critical: filteredMistakes.filter(m => m.severity === 'critical').length,
  };

  const totalDeductions = filteredMistakes.reduce((sum, m) => sum + m.deduction, 0);

  return {
    totalMessages,
    totalComments,
    avgEfficiency: filteredSessions.length > 0 ? Math.round(totalEfficiency / filteredSessions.length) : 0,
    avgSpeed: filteredSessions.length > 0 ? Number((totalSpeed / filteredSessions.length).toFixed(2)) : 0,
    mistakesCount,
    totalDeductions,
    daysWorked: filteredSessions.length,
    dailyEfficiency: dailyEfficiency.sort((a, b) => a.date.localeCompare(b.date)),
    branchDistribution
  };
};

export const getBadges = (
  employeeId: string,
  sessions: WorkSession[],
  mistakes: Mistake[],
  settings: CompanySettings
): Badge[] => {
  const badges: Badge[] = [];
  const empSessions = sessions.filter(s => s.employeeId === employeeId).sort((a, b) => a.date.localeCompare(b.date));
  const empMistakes = mistakes.filter(m => m.employeeId === employeeId);

  // 1. Super Speed Badge: Speed > 4 msgs/min for 3 consecutive months
  // Simplified: Check if avg speed in last 3 months > 4
  const now = new Date();
  let highSpeedMonths = 0;
  for (let i = 0; i < 3; i++) {
    const monthStart = startOfMonth(subMonths(now, i));
    const monthEnd = endOfMonth(subMonths(now, i));
    const monthSessions = empSessions.filter(s => isWithinInterval(parseISO(s.date), { start: monthStart, end: monthEnd }));
    if (monthSessions.length > 0) {
      const totalMonthSpeed = monthSessions.reduce((sum, s) => {
        const totalBreakMinutes = (s.breaks || []).reduce((total, b) => {
          if (!b.startTime || !b.endTime) return total;
          const [h1, m1] = b.startTime.split(':').map(Number);
          const [h2, m2] = b.endTime.split(':').map(Number);
          return total + ((h2 * 60 + m2) - (h1 * 60 + m1));
        }, 0);
        const netMinutesForMessages = Math.max(0, (s.shiftHours * 60) - totalBreakMinutes - (s.commentWorkMinutes || 0));
        const msgs = Math.round((s.avgMessagesPerHour * (s.actualResponseMinutes || 0)) / 60);
        const speed = netMinutesForMessages > 0 ? msgs / netMinutesForMessages : 0;
        return sum + speed;
      }, 0);
      const avgSpeed = totalMonthSpeed / monthSessions.length;
      if (avgSpeed >= 4) highSpeedMonths++;
    }
  }
  if (highSpeedMonths >= 3) {
    badges.push({
      id: 'super-speed',
      name: 'وسام السرعة الخارقة',
      description: 'الحفاظ على سرعة أعلى من 4 رسائل/د لمدة 3 أشهر متصلة',
      icon: '⚡',
      color: 'text-yellow-500',
      dateEarned: format(now, 'yyyy-MM-dd')
    });
  }

  // 2. Perfect Accuracy: 1 full month without critical mistake
  const lastMonthStart = startOfMonth(subMonths(now, 1));
  const lastMonthEnd = endOfMonth(subMonths(now, 1));
  const lastMonthMistakes = empMistakes.filter(m => 
    m.severity === 'critical' && 
    isWithinInterval(parseISO(m.date), { start: lastMonthStart, end: lastMonthEnd })
  );
  const lastMonthSessions = empSessions.filter(s => 
    isWithinInterval(parseISO(s.date), { start: lastMonthStart, end: lastMonthEnd })
  );
  if (lastMonthSessions.length > 0 && lastMonthMistakes.length === 0) {
    badges.push({
      id: 'perfect-accuracy',
      name: 'وسام الدقة المثالية',
      description: 'مرور شهر كامل بدون أي خطأ خطير',
      icon: '🎯',
      color: 'text-emerald-500',
      dateEarned: format(now, 'yyyy-MM-dd')
    });
  }

  // 3. Steel Employee: Efficiency > 100% for 50+ days in a year
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const highEffDays = empSessions.filter(s => 
    parseISO(s.date) >= yearStart && 
    calculateEfficiency(s, settings) >= 100
  ).length;
  if (highEffDays >= 50) {
    badges.push({
      id: 'steel-employee',
      name: 'وسام الموظف الفولاذي',
      description: 'تخطي فاعلية 100% لأكثر من 50 يومًا في السنة',
      icon: '🦾',
      color: 'text-blue-500',
      dateEarned: format(now, 'yyyy-MM-dd')
    });
  }

  return badges;
};

export const getRanking = (
  employeeId: string,
  sessions: WorkSession[],
  settings: CompanySettings,
  month: string // YYYY-MM
) => {
  const monthStart = startOfMonth(parseISO(`${month}-01`));
  const monthEnd = endOfMonth(monthStart);
  
  const employees = Array.from(new Set(sessions.map(s => s.employeeId)));
  const rankings = employees.map(id => {
    const empSessions = sessions.filter(s => 
      s.employeeId === id && 
      isWithinInterval(parseISO(s.date), { start: monthStart, end: monthEnd })
    );
    const avgEff = empSessions.length > 0 
      ? empSessions.reduce((sum, s) => sum + calculateEfficiency(s, settings), 0) / empSessions.length 
      : 0;
    return { id, avgEff };
  }).sort((a, b) => b.avgEff - a.avgEff);

  const rank = rankings.findIndex(r => r.id === employeeId) + 1;
  return { rank, total: rankings.length };
};
