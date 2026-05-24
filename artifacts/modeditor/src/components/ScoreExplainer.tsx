import React, { useState, useMemo } from 'react';
import {
  Zap, Clock, Shield, Target, BarChart2,
  ChevronDown, ChevronUp, Info, CheckCircle2,
  MessageSquare, AlertTriangle, CalendarCheck,
  TrendingUp, BookOpen, HelpCircle, Hash,
} from 'lucide-react';
import { Employee, WorkSession, Mistake, CompanySettings, TaskAssignment } from '../types';
import { getDaysInMonth, parseISO } from 'date-fns';
import { cn } from '../utils';

interface ScoreExplainerProps {
  employee: Employee;
  sessions: WorkSession[];
  mistakes: Mistake[];
  assignments: TaskAssignment[];
  company: CompanySettings;
  selectedMonth: string;
  eomScores?: { effectiveness: number; speed: number; quality: number; commitment: number; achievement: number } | null;
}

interface CriterionDetail {
  key: string;
  label: string;
  labelEn: string;
  max: number;
  icon: React.ElementType;
  color: string;
  borderColor: string;
  bgClass: string;
}

const CRITERIA_META: CriterionDetail[] = [
  { key: 'effectiveness', label: 'الفاعلية',  labelEn: 'Effectiveness', max: 40, icon: Zap,      color: '#facc15', borderColor: '#ca8a0430', bgClass: '#ca8a0412' },
  { key: 'speed',         label: 'السرعة',    labelEn: 'Speed',          max: 20, icon: Clock,     color: '#60a5fa', borderColor: '#3b82f630', bgClass: '#3b82f612' },
  { key: 'quality',       label: 'الجودة',    labelEn: 'Quality',        max: 20, icon: Shield,    color: '#34d399', borderColor: '#10b98130', bgClass: '#10b98112' },
  { key: 'commitment',    label: 'الالتزام',  labelEn: 'Commitment',     max: 10, icon: Target,    color: '#c084fc', borderColor: '#a855f730', bgClass: '#a855f712' },
  { key: 'achievement',   label: 'الإنجاز',   labelEn: 'Achievement',    max: 10, icon: BarChart2,  color: '#fb923c', borderColor: '#f9731630', bgClass: '#f9731612' },
];

// Animated bar component
function ScoreBar({ value, max, color, animated = true }: { value: number; max: number; color: string; animated?: boolean }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="relative h-3 bg-zinc-800 rounded-full overflow-hidden">
      <div
        className="absolute top-0 right-0 h-full rounded-full transition-all duration-1000 ease-out"
        style={{ width: `${pct}%`, backgroundColor: color, boxShadow: `0 0 8px ${color}60` }}
      />
      <div className="absolute inset-0 flex items-center justify-end pr-2">
        <span className="text-[8px] font-bold text-white/70 mix-blend-overlay">{pct}%</span>
      </div>
    </div>
  );
}

// Formula display box
function FormulaBox({ formula, result, color }: { formula: string; result: string; color: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl p-3 border" style={{ backgroundColor: '#09090b', borderColor: '#27272a' }}>
      <div className="flex-1 font-mono text-xs text-zinc-400 leading-relaxed">{formula}</div>
      <div className="text-xs font-black px-2 py-1 rounded-lg" style={{ color, backgroundColor: `${color}15` }}>= {result}</div>
    </div>
  );
}

// Sub-criterion row
function SubRow({ label, value, note, status }: { label: string; value: string; note?: string; status?: 'good' | 'warn' | 'bad' | 'neutral' }) {
  const statusColors = { good: '#34d399', warn: '#facc15', bad: '#f87171', neutral: '#71717a' };
  const color = statusColors[status || 'neutral'];
  return (
    <div className="flex items-start justify-between py-2 border-b border-zinc-800/40 last:border-0">
      <div className="flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 mt-1.5" style={{ backgroundColor: color }} />
        <div>
          <span className="text-xs text-zinc-400">{label}</span>
          {note && <p className="text-[10px] text-zinc-600 mt-0.5">{note}</p>}
        </div>
      </div>
      <span className="text-xs font-bold flex-shrink-0" style={{ color }}>{value}</span>
    </div>
  );
}

export default function ScoreExplainer({ employee, sessions, mistakes, assignments, company, selectedMonth, eomScores }: ScoreExplainerProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showPanel, setShowPanel] = useState(false);

  const toggle = (key: string) => setExpanded(prev => prev === key ? null : key);

  // ── Compute local breakdown from real data ──────────────────────────
  const monthData = useMemo(() => {
    const empSessions = sessions.filter(s =>
      s.employeeId === employee.id && s.date.startsWith(selectedMonth)
    );
    const empMistakes = mistakes.filter(m =>
      m.employeeId === employee.id && m.date.startsWith(selectedMonth)
    );
    const empAssignments = assignments.filter(a =>
      a.employeeId === employee.id && a.date.startsWith(selectedMonth)
    );

    // 1. Effectiveness ──────────────
    const msgSessions = empSessions.filter(s => s.messagesEnabled && (s.avgMessagesPerHour || 0) > 0);
    const avgMph = msgSessions.length > 0
      ? msgSessions.reduce((s, sess) => s + (sess.avgMessagesPerHour || 0), 0) / msgSessions.length
      : 0;
    const effTarget = company.avgMessagesPerHourTarget || 200;
    const effectivenessEst = Math.min(40, Math.round((avgMph / effTarget) * 40));
    const effPct = Math.min(100, Math.round((avgMph / effTarget) * 100));

    // 2. Speed ──────────────────────
    const cSessions = empSessions.filter(s => s.commentsEnabled && (s.commentWorkMinutes || 0) > 0);
    const totalComments = cSessions.reduce((sum, s) =>
      sum + (s.commentEntries || []).reduce((cs, e) => cs + (e.total || 0), 0), 0);
    const totalCommentMinutes = cSessions.reduce((sum, s) => sum + (s.commentWorkMinutes || 0), 0);
    const cpm = totalCommentMinutes > 0 ? totalComments / totalCommentMinutes : 0;
    const cpmTarget = company.commentsPerMinuteTarget || 3;
    const speedEst = Math.min(20, Math.round((cpm / cpmTarget) * 20));
    const speedPct = Math.min(100, Math.round((cpm / cpmTarget) * 100));

    // 3. Quality ────────────────────
    const critCount = empMistakes.filter(m => m.severity === 'critical').length;
    const avgCount = empMistakes.filter(m => m.severity === 'average').length;
    const normCount = empMistakes.filter(m => m.severity === 'normal').length;
    const qualDed = critCount * 8 + avgCount * 4 + normCount * 2;
    const qualityEst = Math.max(0, 20 - qualDed);

    // 4. Commitment ─────────────────
    const workingDaysApprox = Math.round(getDaysInMonth(parseISO(`${selectedMonth}-01`)) * 5 / 7);
    const commitmentPct = workingDaysApprox > 0
      ? Math.min(100, Math.round((empSessions.length / workingDaysApprox) * 100))
      : 0;
    // We can't compute exact without maxSessions across all employees,
    // but we can estimate relative to working days
    const commitmentEst = Math.min(10, Math.round((empSessions.length / Math.max(workingDaysApprox, 1)) * 10));

    // 5. Achievement ────────────────
    let totalTasks = 0, completedTasks = 0;
    for (const a of empAssignments) {
      for (const branch of a.branches || []) {
        for (const task of branch.tasks || []) {
          totalTasks++;
          if (task.selected) completedTasks++;
        }
      }
    }
    const achievePct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : (empSessions.length > 0 ? 50 : 0);
    const achieveEst = empAssignments.length > 0
      ? (totalTasks > 0 ? Math.min(10, Math.round((completedTasks / totalTasks) * 10)) : 5)
      : (empSessions.length > 0 ? 5 : 0);

    const estimatedTotal = effectivenessEst + speedEst + qualityEst + commitmentEst + achieveEst;

    return {
      // Raw numbers
      avgMph: Math.round(avgMph * 10) / 10,
      effTarget,
      effPct,
      msgSessionCount: msgSessions.length,
      cpm: Math.round(cpm * 100) / 100,
      cpmTarget,
      speedPct,
      cSessionCount: cSessions.length,
      totalComments,
      totalCommentMinutes,
      critCount, avgCount, normCount, qualDed,
      sessionCount: empSessions.length,
      workingDaysApprox,
      commitmentPct,
      totalTasks, completedTasks, achievePct,
      assignmentCount: empAssignments.length,
      // Estimated scores
      effectivenessEst, speedEst, qualityEst, commitmentEst, achieveEst,
      estimatedTotal,
    };
  }, [employee.id, sessions, mistakes, assignments, company, selectedMonth]);

  // Use API scores if available, otherwise estimates
  const scores = eomScores || {
    effectiveness: monthData.effectivenessEst,
    speed: monthData.speedEst,
    quality: monthData.qualityEst,
    commitment: monthData.commitmentEst,
    achievement: monthData.achieveEst,
  };
  const totalScore = scores.effectiveness + scores.speed + scores.quality + scores.commitment + scores.achievement;
  const isFromApi = !!eomScores;

  const getScoreStatus = (score: number, max: number): 'good' | 'warn' | 'bad' => {
    const pct = score / max;
    if (pct >= 0.75) return 'good';
    if (pct >= 0.40) return 'warn';
    return 'bad';
  };

  return (
    <div className="rounded-2xl border border-zinc-800 overflow-hidden" style={{ background: 'linear-gradient(145deg, #18181b 0%, #09090b 100%)' }}>
      {/* Header toggle */}
      <button
        onClick={() => setShowPanel(p => !p)}
        className="w-full flex items-center justify-between px-6 py-4 border-b border-zinc-800/60 hover:bg-zinc-800/20 transition-colors"
      >
        <div className="flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: '#3b82f612', border: '1px solid #3b82f630' }}>
            <BookOpen size={20} className="text-blue-400" />
          </div>
          <div className="text-right">
            <h4 className="font-black text-white text-base">كيف تُحسب النقاط؟</h4>
            <p className="text-xs text-zinc-500">شرح تفصيلي ديناميكي لمعادلات التقييم · {selectedMonth}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* Score summary pill */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border" style={{ backgroundColor: '#18181b', borderColor: '#27272a' }}>
            {CRITERIA_META.map(c => (
              <div key={c.key} className="flex items-center gap-1">
                <c.icon size={10} style={{ color: c.color }} />
                <span className="text-[10px] font-black" style={{ color: c.color }}>{scores[c.key as keyof typeof scores]}</span>
              </div>
            ))}
            <div className="w-px h-3 bg-zinc-700 mx-1" />
            <span className="text-xs font-black text-white">{totalScore}<span className="text-zinc-500 font-normal">/100</span></span>
          </div>
          {!isFromApi && (
            <div className="px-2 py-1 rounded-lg text-[10px] font-bold" style={{ backgroundColor: '#f59e0b18', color: '#f59e0b', border: '1px solid #f59e0b30' }}>
              تقدير
            </div>
          )}
          {showPanel
            ? <ChevronUp size={18} className="text-zinc-400" />
            : <ChevronDown size={18} className="text-zinc-400" />}
        </div>
      </button>

      {showPanel && (
        <div className="p-6 space-y-4">

          {/* Estimation notice */}
          {!isFromApi && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl border" style={{ backgroundColor: '#f59e0b0a', borderColor: '#f59e0b30' }}>
              <Info size={14} className="text-yellow-500 flex-shrink-0" />
              <p className="text-xs text-yellow-600">
                الأرقام الظاهرة هي <strong>تقديرات محلية</strong> محسوبة من بيانات هذا الشهر. 
                لاحتساب النقاط الرسمية المقارنة بباقي الفريق، اضغط <strong>"احتساب"</strong> في بطاقة موظف الشهر.
              </p>
            </div>
          )}
          {isFromApi && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl border" style={{ backgroundColor: '#10b9810a', borderColor: '#10b98130' }}>
              <CheckCircle2 size={14} className="text-emerald-500 flex-shrink-0" />
              <p className="text-xs text-emerald-600">
                هذه النقاط <strong>محسوبة رسمياً</strong> من الخادم بمقارنة أداء الموظف بباقي أعضاء الفريق.
              </p>
            </div>
          )}

          {/* Final score bar */}
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: '#0d0d0f', borderColor: '#27272a' }}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">المجموع النهائي</span>
              <span className="text-2xl font-black text-white">{totalScore} <span className="text-zinc-500 text-sm font-normal">/ 100 نقطة</span></span>
            </div>
            <div className="relative h-4 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="absolute top-0 right-0 h-full rounded-full transition-all duration-1000"
                style={{
                  width: `${totalScore}%`,
                  background: 'linear-gradient(90deg, #f59e0b, #10b981, #60a5fa)',
                  boxShadow: '0 0 12px rgba(16,185,129,0.4)',
                }}
              />
            </div>
            {/* Stacked segments */}
            <div className="flex gap-1 mt-2">
              {CRITERIA_META.map(c => {
                const w = scores[c.key as keyof typeof scores] as number;
                return (
                  <div key={c.key} className="flex-1 text-center" style={{ flexBasis: `${c.max}%` }}>
                    <div className="h-1 rounded-full mb-1" style={{ backgroundColor: c.color, opacity: w > 0 ? 1 : 0.2 }} />
                    <span className="text-[8px] font-black" style={{ color: c.color }}>{w}/{c.max}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* معادلة الحساب النهائي */}
          <div className="px-4 py-3 rounded-xl border" style={{ backgroundColor: '#09090b', borderColor: '#27272a' }}>
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-2">المعادلة النهائية</p>
            <p className="text-xs font-mono text-zinc-300 leading-loose">
              <span style={{ color: '#facc15' }}>فاعلية({scores.effectiveness})</span>
              {' + '}
              <span style={{ color: '#60a5fa' }}>سرعة({scores.speed})</span>
              {' + '}
              <span style={{ color: '#34d399' }}>جودة({scores.quality})</span>
              {' + '}
              <span style={{ color: '#c084fc' }}>التزام({scores.commitment})</span>
              {' + '}
              <span style={{ color: '#fb923c' }}>إنجاز({scores.achievement})</span>
              {' = '}
              <span className="text-white font-black text-sm">{totalScore} / 100</span>
            </p>
          </div>

          {/* ── Criterion Accordions ── */}
          {CRITERIA_META.map((c) => {
            const score = scores[c.key as keyof typeof scores] as number;
            const isOpen = expanded === c.key;
            const status = getScoreStatus(score, c.max);

            return (
              <div key={c.key} className="rounded-2xl border overflow-hidden transition-all duration-200" style={{ borderColor: isOpen ? c.borderColor : '#27272a', backgroundColor: isOpen ? c.bgClass : 'transparent' }}>
                <button
                  onClick={() => toggle(c.key)}
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/5 transition-colors"
                >
                  {/* Icon */}
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${c.color}18`, border: `1px solid ${c.color}30` }}>
                    <c.icon size={18} style={{ color: c.color }} />
                  </div>

                  {/* Label */}
                  <div className="flex-1 text-right">
                    <div className="flex items-center gap-2 justify-end mb-1.5">
                      <span className="text-[10px] text-zinc-500 font-bold">{c.labelEn}</span>
                      <span className="text-sm font-black text-white">{c.label}</span>
                    </div>
                    <ScoreBar value={score} max={c.max} color={c.color} />
                  </div>

                  {/* Score */}
                  <div className="text-center flex-shrink-0 w-14">
                    <div className="text-xl font-black" style={{ color: c.color }}>{score}</div>
                    <div className="text-[10px] text-zinc-600">/{c.max} نقطة</div>
                  </div>

                  {/* Toggle */}
                  {isOpen
                    ? <ChevronUp size={16} className="text-zinc-500 flex-shrink-0" />
                    : <ChevronDown size={16} className="text-zinc-500 flex-shrink-0" />}
                </button>

                {/* ── Expanded Detail ── */}
                {isOpen && (
                  <div className="px-5 pb-5 space-y-4 border-t border-zinc-800/40">

                    {/* ── 1. EFFECTIVENESS ── */}
                    {c.key === 'effectiveness' && (
                      <>
                        <div className="mt-4 p-4 rounded-xl" style={{ backgroundColor: '#09090b', border: '1px solid #27272a' }}>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Info size={10} /> ماذا تقيس؟</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            تقيس مدى إنتاجية الموظف في معالجة الرسائل مقارنةً بالهدف الشهري المحدد. 
                            كلما ارتفع متوسط الرسائل في الساعة وقترب من الهدف، كلما ارتفعت النقطة.
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Hash size={10} /> المعادلة المستخدمة</p>
                          <FormulaBox
                            formula={`min(40, round( متوسط_رسائل_ساعة ÷ الهدف × 40 ))\n= min(40, round( ${monthData.avgMph} ÷ ${monthData.effTarget} × 40 ))`}
                            result={`${score} نقطة`}
                            color={c.color}
                          />
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><BarChart2 size={10} /> المدخلات الفعلية</p>
                          <div className="space-y-0.5 rounded-xl overflow-hidden" style={{ border: '1px solid #27272a' }}>
                            <SubRow
                              label="جلسات رسائل فعّالة"
                              value={`${monthData.msgSessionCount} جلسة`}
                              note="فقط الجلسات التي فيها رسائل مفعّلة وبيانات فعلية"
                              status={monthData.msgSessionCount > 0 ? 'good' : 'bad'}
                            />
                            <SubRow
                              label="متوسط الرسائل/ساعة (الفعلي)"
                              value={`${monthData.avgMph} ر/س`}
                              note={`مجموع avgMessagesPerHour ÷ عدد الجلسات`}
                              status={monthData.avgMph >= monthData.effTarget ? 'good' : monthData.avgMph >= monthData.effTarget * 0.6 ? 'warn' : 'bad'}
                            />
                            <SubRow
                              label="الهدف المطلوب"
                              value={`${monthData.effTarget} ر/س`}
                              note="مضبوط من إعدادات الشركة"
                              status="neutral"
                            />
                            <SubRow
                              label="نسبة التحقق من الهدف"
                              value={`${monthData.effPct}%`}
                              status={monthData.effPct >= 100 ? 'good' : monthData.effPct >= 60 ? 'warn' : 'bad'}
                            />
                          </div>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><TrendingUp size={10} /> مؤشر التقدم</p>
                          <div className="flex items-center gap-3">
                            <div className="flex-1">
                              <div className="flex justify-between text-[10px] text-zinc-500 mb-1">
                                <span>0</span>
                                <span className="font-bold" style={{ color: c.color }}>الهدف: {monthData.effTarget} ر/س</span>
                                <span>{monthData.effTarget * 1.5} ر/س+</span>
                              </div>
                              <div className="h-4 bg-zinc-800 rounded-full overflow-hidden relative">
                                <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${Math.min(100, monthData.effPct)}%`, backgroundColor: c.color }} />
                                <div className="absolute top-1/2 -translate-y-1/2 h-6 w-0.5 bg-white/30" style={{ left: '66.6%' }} />
                              </div>
                            </div>
                            <div className="text-center w-16">
                              <div className="text-xl font-black" style={{ color: c.color }}>{score}</div>
                              <div className="text-[9px] text-zinc-500">من 40</div>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div className="text-center p-3 rounded-xl" style={{ backgroundColor: '#facc1510', border: '1px solid #facc1520' }}>
                            <div className="text-xs text-zinc-500 mb-1">أداء 60%</div>
                            <div className="text-lg font-black" style={{ color: c.color }}>24</div>
                            <div className="text-[9px] text-zinc-600">نقطة</div>
                          </div>
                          <div className="text-center p-3 rounded-xl" style={{ backgroundColor: '#facc1518', border: '1px solid #facc1530' }}>
                            <div className="text-xs text-zinc-500 mb-1">أداء 80%</div>
                            <div className="text-lg font-black" style={{ color: c.color }}>32</div>
                            <div className="text-[9px] text-zinc-600">نقطة</div>
                          </div>
                          <div className="text-center p-3 rounded-xl" style={{ backgroundColor: '#facc1522', border: '1px solid #facc1540' }}>
                            <div className="text-xs text-zinc-500 mb-1">أداء 100%+</div>
                            <div className="text-lg font-black" style={{ color: c.color }}>40</div>
                            <div className="text-[9px] text-zinc-600">نقطة</div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* ── 2. SPEED ── */}
                    {c.key === 'speed' && (
                      <>
                        <div className="mt-4 p-4 rounded-xl" style={{ backgroundColor: '#09090b', border: '1px solid #27272a' }}>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Info size={10} /> ماذا تقيس؟</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            تقيس سرعة معالجة التعليقات (كومنتات) مقارنةً بالهدف المطلوب من تعليق/دقيقة. 
                            كلما كانت التعليقات أسرع وأكثر في وقت أقل، كلما ارتفعت النقطة.
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Hash size={10} /> المعادلة المستخدمة</p>
                          <FormulaBox
                            formula={`min(20, round( (مجموع_تعليقات ÷ دقائق_عمل_كومنتات) ÷ الهدف × 20 ))\n= min(20, round( (${monthData.totalComments} ÷ ${monthData.totalCommentMinutes}) ÷ ${monthData.cpmTarget} × 20 ))`}
                            result={`${score} نقطة`}
                            color={c.color}
                          />
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><MessageSquare size={10} /> المدخلات الفعلية</p>
                          <div className="space-y-0.5 rounded-xl overflow-hidden" style={{ border: '1px solid #27272a' }}>
                            <SubRow
                              label="جلسات كومنتات فعّالة"
                              value={`${monthData.cSessionCount} جلسة`}
                              note="جلسات بها commentsEnabled=true ودقائق كومنتات > 0"
                              status={monthData.cSessionCount > 0 ? 'good' : 'bad'}
                            />
                            <SubRow
                              label="إجمالي التعليقات المُنجزة"
                              value={`${monthData.totalComments} تعليق`}
                              note="مجموع endCount - startCount في كل entry"
                              status={monthData.totalComments > 0 ? 'good' : 'bad'}
                            />
                            <SubRow
                              label="إجمالي دقائق عمل الكومنتات"
                              value={`${monthData.totalCommentMinutes} دقيقة`}
                              status={monthData.totalCommentMinutes > 0 ? 'good' : 'bad'}
                            />
                            <SubRow
                              label="السرعة الفعلية"
                              value={`${monthData.cpm} تعليق/دقيقة`}
                              status={monthData.cpm >= monthData.cpmTarget ? 'good' : monthData.cpm >= monthData.cpmTarget * 0.6 ? 'warn' : 'bad'}
                            />
                            <SubRow
                              label="الهدف المطلوب"
                              value={`${monthData.cpmTarget} تعليق/دقيقة`}
                              note="مضبوط من إعدادات الشركة"
                              status="neutral"
                            />
                            <SubRow
                              label="نسبة التحقق"
                              value={`${monthData.speedPct}%`}
                              status={monthData.speedPct >= 100 ? 'good' : monthData.speedPct >= 60 ? 'warn' : 'bad'}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { label: `< ${monthData.cpmTarget} ت/د`, pts: '0–11', note: 'تحت الهدف' },
                            { label: `${monthData.cpmTarget} ت/د`, pts: '20', note: 'الهدف المطلوب' },
                            { label: `> ${monthData.cpmTarget * 1.5} ت/د`, pts: '20', note: 'أفضل من الهدف' },
                          ].map(item => (
                            <div key={item.label} className="text-center p-3 rounded-xl" style={{ backgroundColor: '#60a5fa12', border: '1px solid #60a5fa20' }}>
                              <div className="text-[10px] text-zinc-500 mb-1">{item.label}</div>
                              <div className="text-lg font-black" style={{ color: c.color }}>{item.pts}</div>
                              <div className="text-[9px] text-zinc-600">{item.note}</div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {/* ── 3. QUALITY ── */}
                    {c.key === 'quality' && (
                      <>
                        <div className="mt-4 p-4 rounded-xl" style={{ backgroundColor: '#09090b', border: '1px solid #27272a' }}>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Info size={10} /> ماذا تقيس؟</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            تبدأ من 20 وتُخصم نقاط بناءً على شدة كل خطأ مُسجّل. الخطأ الخطير يخصم أكثر 
                            من الخطأ المتوسط أو العادي. الموظف النظيف من الأخطاء يحصل على كامل النقاط.
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Hash size={10} /> المعادلة المستخدمة</p>
                          <FormulaBox
                            formula={`max(0, 20 − (خطيرة×8 + متوسطة×4 + عادية×2))\n= max(0, 20 − (${monthData.critCount}×8 + ${monthData.avgCount}×4 + ${monthData.normCount}×2))\n= max(0, 20 − ${monthData.qualDed})`}
                            result={`${score} نقطة`}
                            color={c.color}
                          />
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><AlertTriangle size={10} /> جدول الخصومات</p>
                          <div className="space-y-0.5 rounded-xl overflow-hidden" style={{ border: '1px solid #27272a' }}>
                            <SubRow
                              label="أخطاء خطيرة (Critical)"
                              value={`${monthData.critCount} × 8 = −${monthData.critCount * 8} نقطة`}
                              note="خطأ خطير يؤثر مباشرة على العملاء أو يضر بالعلامة التجارية"
                              status={monthData.critCount === 0 ? 'good' : 'bad'}
                            />
                            <SubRow
                              label="أخطاء متوسطة (Average)"
                              value={`${monthData.avgCount} × 4 = −${monthData.avgCount * 4} نقطة`}
                              note="خطأ يحتاج تصحيح ومتابعة من المشرف"
                              status={monthData.avgCount === 0 ? 'good' : monthData.avgCount <= 2 ? 'warn' : 'bad'}
                            />
                            <SubRow
                              label="أخطاء عادية (Normal)"
                              value={`${monthData.normCount} × 2 = −${monthData.normCount * 2} نقطة`}
                              note="أخطاء بسيطة قابلة للتعلم والتحسين"
                              status={monthData.normCount === 0 ? 'good' : monthData.normCount <= 3 ? 'warn' : 'bad'}
                            />
                            <SubRow
                              label="إجمالي الخصومات"
                              value={`−${monthData.qualDed} نقطة`}
                              status={monthData.qualDed === 0 ? 'good' : monthData.qualDed <= 8 ? 'warn' : 'bad'}
                            />
                            <SubRow
                              label="النقاط المتبقية"
                              value={`${score} / 20`}
                              status={getScoreStatus(score, 20)}
                            />
                          </div>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">جدول مرجعي للخصومات</p>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { type: 'خطير', ded: '8 نقطة', color: '#f87171', note: 'لكل خطأ' },
                              { type: 'متوسط', ded: '4 نقاط', color: '#fb923c', note: 'لكل خطأ' },
                              { type: 'عادي', ded: '2 نقطة', color: '#60a5fa', note: 'لكل خطأ' },
                            ].map(item => (
                              <div key={item.type} className="text-center p-3 rounded-xl" style={{ backgroundColor: `${item.color}10`, border: `1px solid ${item.color}25` }}>
                                <div className="text-[10px] font-bold mb-1" style={{ color: item.color }}>{item.type}</div>
                                <div className="text-lg font-black" style={{ color: item.color }}>{item.ded}</div>
                                <div className="text-[9px] text-zinc-600">{item.note}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    {/* ── 4. COMMITMENT ── */}
                    {c.key === 'commitment' && (
                      <>
                        <div className="mt-4 p-4 rounded-xl" style={{ backgroundColor: '#09090b', border: '1px solid #27272a' }}>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Info size={10} /> ماذا تقيس؟</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            تقيس الالتزام بحضور الجلسات مقارنةً بأكثر موظف حضوراً هذا الشهر (ليس بعدد ثابت).
                            إذا كان الموظف الأكثر حضوراً عمل 20 جلسة وعمل هذا الموظف 15 جلسة، فنقطته = 15÷20×10 = 7.5.
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Hash size={10} /> المعادلة المستخدمة</p>
                          <FormulaBox
                            formula={`min(10, round( جلساتك ÷ أكثر_موظف_جلسات × 10 ))\n= min(10, round( ${monthData.sessionCount} ÷ N × 10 ))\n(N = أكثر موظف جلسات هذا الشهر، يُحسب من الخادم)`}
                            result={`${score} نقطة`}
                            color={c.color}
                          />
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><CalendarCheck size={10} /> المدخلات الفعلية</p>
                          <div className="space-y-0.5 rounded-xl overflow-hidden" style={{ border: '1px solid #27272a' }}>
                            <SubRow
                              label="جلسات الموظف هذا الشهر"
                              value={`${monthData.sessionCount} جلسة`}
                              status={monthData.sessionCount > 0 ? 'good' : 'bad'}
                            />
                            <SubRow
                              label="أيام العمل التقريبية في الشهر"
                              value={`~${monthData.workingDaysApprox} يوم`}
                              note="تقدير: 5 أيام عمل × أسابيع الشهر"
                              status="neutral"
                            />
                            <SubRow
                              label="نسبة الحضور التقديرية"
                              value={`${monthData.commitmentPct}%`}
                              note="مقارنة بأيام العمل (تقدير محلي)"
                              status={monthData.commitmentPct >= 80 ? 'good' : monthData.commitmentPct >= 50 ? 'warn' : 'bad'}
                            />
                          </div>
                        </div>

                        <div className="p-3 rounded-xl border" style={{ backgroundColor: '#a855f708', borderColor: '#a855f725' }}>
                          <p className="text-[10px] text-zinc-500 font-bold mb-2 flex items-center gap-1"><HelpCircle size={10} /> ملاحظة مهمة</p>
                          <p className="text-[10px] text-zinc-500 leading-relaxed">
                            النقطة الحقيقية للالتزام تعتمد على <strong className="text-zinc-400">المقارنة بأكثر موظف حضوراً</strong> وليس بعدد ثابت.
                            للحصول على النقطة الدقيقة، استخدم زر "احتساب" لجلب بيانات كل الفريق من الخادم.
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-3 rounded-xl text-center" style={{ backgroundColor: '#a855f712', border: '1px solid #a855f730' }}>
                            <div className="text-2xl font-black" style={{ color: c.color }}>{monthData.sessionCount}</div>
                            <div className="text-[10px] text-zinc-500">جلسة هذا الشهر</div>
                          </div>
                          <div className="p-3 rounded-xl text-center" style={{ backgroundColor: '#a855f712', border: '1px solid #a855f730' }}>
                            <div className="text-2xl font-black" style={{ color: c.color }}>{score} / 10</div>
                            <div className="text-[10px] text-zinc-500">النقطة {isFromApi ? 'الرسمية' : 'التقديرية'}</div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* ── 5. ACHIEVEMENT ── */}
                    {c.key === 'achievement' && (
                      <>
                        <div className="mt-4 p-4 rounded-xl" style={{ backgroundColor: '#09090b', border: '1px solid #27272a' }}>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Info size={10} /> ماذا تقيس؟</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            تقيس نسبة إتمام المهام المطلوبة هذا الشهر. كل مهمة تم تحديدها كـ "selected" في جدول المهام اليومي 
                            تُحسب كمهمة مكتملة. الموظف الذي ليس لديه مهام لكن لديه جلسات يحصل على 5 نقاط افتراضية.
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><Hash size={10} /> المعادلة المستخدمة</p>
                          <FormulaBox
                            formula={`إذا كانت هناك مهام:\n  min(10, round( مكتملة ÷ إجمالي × 10 ))\nإذا لم تكن هناك مهام ولكن هناك جلسات: 5 نقاط\nإذا لم تكن هناك جلسات: 0 نقاط\n= min(10, round( ${monthData.completedTasks} ÷ ${monthData.totalTasks || 1} × 10 ))`}
                            result={`${score} نقطة`}
                            color={c.color}
                          />
                        </div>

                        <div>
                          <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center gap-1"><CheckCircle2 size={10} /> المدخلات الفعلية</p>
                          <div className="space-y-0.5 rounded-xl overflow-hidden" style={{ border: '1px solid #27272a' }}>
                            <SubRow
                              label="سجلات المهام هذا الشهر"
                              value={`${monthData.assignmentCount} سجل`}
                              status={monthData.assignmentCount > 0 ? 'good' : 'warn'}
                            />
                            <SubRow
                              label="إجمالي المهام المُسندة"
                              value={`${monthData.totalTasks} مهمة`}
                              status={monthData.totalTasks > 0 ? 'good' : 'warn'}
                            />
                            <SubRow
                              label="المهام المُكتملة"
                              value={`${monthData.completedTasks} مهمة`}
                              status={monthData.completedTasks === monthData.totalTasks && monthData.totalTasks > 0 ? 'good' : monthData.completedTasks > monthData.totalTasks / 2 ? 'warn' : 'bad'}
                            />
                            <SubRow
                              label="نسبة الإنجاز"
                              value={`${monthData.achievePct}%`}
                              status={monthData.achievePct >= 80 ? 'good' : monthData.achievePct >= 50 ? 'warn' : 'bad'}
                            />
                          </div>
                        </div>

                        {monthData.totalTasks > 0 && (
                          <div>
                            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">مؤشر إنجاز المهام</p>
                            <div className="flex items-center gap-3">
                              <div className="flex-1">
                                <div className="flex justify-between text-[10px] text-zinc-500 mb-1">
                                  <span>0 مهمة</span>
                                  <span>{monthData.completedTasks}/{monthData.totalTasks} مكتملة</span>
                                  <span>{monthData.totalTasks} مهمة</span>
                                </div>
                                <div className="h-3 bg-zinc-800 rounded-full overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{ width: `${monthData.achievePct}%`, backgroundColor: c.color }}
                                  />
                                </div>
                              </div>
                              <div className="text-center w-12">
                                <div className="text-xl font-black" style={{ color: c.color }}>{score}</div>
                                <div className="text-[9px] text-zinc-500">/10</div>
                              </div>
                            </div>
                          </div>
                        )}

                        {monthData.assignmentCount === 0 && monthData.sessionCount > 0 && (
                          <div className="p-3 rounded-xl border" style={{ backgroundColor: '#fb923c08', borderColor: '#fb923c25' }}>
                            <p className="text-[10px] text-zinc-500 leading-relaxed">
                              <strong className="text-orange-400">نقاط افتراضية:</strong> لا توجد مهام مُسجّلة هذا الشهر، 
                              لكن لأن الموظف لديه جلسات عمل، يحصل على 5 نقاط افتراضية تلقائياً.
                            </p>
                          </div>
                        )}
                      </>
                    )}

                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
