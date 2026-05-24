import React, { useState, useMemo } from 'react';
import { ShieldAlert, Plus, Trash2, Download, X, User, AlertTriangle, CheckCircle2, ImageIcon, BarChart2, ChevronDown, ChevronUp } from 'lucide-react';
import { Employee, Mistake, formatDateArabic } from '../types';
import { useData } from '../context/DataContext';
import { format } from 'date-fns';
import { cn, safeHtml2Canvas } from '../utils';
import { jsPDF } from 'jspdf';

// ── Analytics panel ────────────────────────────────────────────────────────
interface EmpStats {
  emp: Employee;
  normal: number;
  average: number;
  critical: number;
  totalPts: number;  // quality points lost (out of 20)
  qualityScore: number; // remaining quality score
  lastDate: string;
}

function AnalyticsPanel({ employees, mistakes, company }: {
  employees: Employee[];
  mistakes: Mistake[];
  company: any;
}) {
  const [open, setOpen] = useState(true);
  const [filterMonth, setFilterMonth] = useState(format(new Date(), 'yyyy-MM'));

  const filtered = useMemo(
    () => mistakes.filter(m => m.date.startsWith(filterMonth)),
    [mistakes, filterMonth]
  );

  const empStats: EmpStats[] = useMemo(() => {
    return employees.map(emp => {
      const em = filtered.filter(m => m.employeeId === emp.id);
      const normal = em.filter(m => m.severity === 'normal').length;
      const average = em.filter(m => m.severity === 'average').length;
      const critical = em.filter(m => m.severity === 'critical').length;
      const totalPts = em.reduce((s, m) => {
        const d = typeof m.deduction === 'number' && m.deduction > 0 ? m.deduction :
          m.severity === 'critical' ? company.criticalMistakeDeduction :
          m.severity === 'average' ? company.averageMistakeDeduction :
          company.normalMistakeDeduction;
        return s + d;
      }, 0);
      const qualityScore = Math.max(0, 20 - totalPts);
      const dates = em.map(m => m.date).sort();
      return { emp, normal, average, critical, totalPts, qualityScore, lastDate: dates[dates.length - 1] || '' };
    }).filter(s => s.normal + s.average + s.critical > 0)
      .sort((a, b) => b.totalPts - a.totalPts);
  }, [employees, filtered, company]);

  const totalNormal = filtered.filter(m => m.severity === 'normal').length;
  const totalAverage = filtered.filter(m => m.severity === 'average').length;
  const totalCritical = filtered.filter(m => m.severity === 'critical').length;
  const totalMistakes = filtered.length;

  return (
    <div className="dark-card border border-zinc-800">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex justify-between items-center"
      >
        <div className="flex items-center gap-3">
          <BarChart2 size={18} className="text-violet-400" />
          <span className="font-bold text-sm">تحليل الأخطاء وتأثيرها على درجة الجودة</span>
          <span className="text-xs text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">{totalMistakes} خطأ</span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={filterMonth}
            onChange={e => { e.stopPropagation(); setFilterMonth(e.target.value); }}
            onClick={e => e.stopPropagation()}
            className="input-field text-xs py-1 px-2 w-36"
          />
          {open ? <ChevronUp size={16} className="text-zinc-500" /> : <ChevronDown size={16} className="text-zinc-500" />}
        </div>
      </button>

      {open && (
        <div className="mt-5 space-y-5">
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-center">
              <p className="text-2xl font-black text-white">{totalMistakes}</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">إجمالي الأخطاء</p>
            </div>
            <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/20 text-center">
              <p className="text-2xl font-black text-blue-400">{totalNormal}</p>
              <p className="text-[10px] text-blue-400/70 mt-0.5">عادي — خصم {company.normalMistakeDeduction} نقطة</p>
            </div>
            <div className="p-3 rounded-xl bg-yellow-500/5 border border-yellow-500/20 text-center">
              <p className="text-2xl font-black text-yellow-400">{totalAverage}</p>
              <p className="text-[10px] text-yellow-400/70 mt-0.5">متوسط — خصم {company.averageMistakeDeduction} نقطة</p>
            </div>
            <div className="p-3 rounded-xl bg-red-500/5 border border-red-500/20 text-center">
              <p className="text-2xl font-black text-red-400">{totalCritical}</p>
              <p className="text-[10px] text-red-400/70 mt-0.5">خطر — خصم {company.criticalMistakeDeduction} نقطة</p>
            </div>
          </div>

          {/* Per-employee impact table */}
          {empStats.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-zinc-800">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-500 text-[11px] uppercase">
                    <th className="py-2 px-4 font-bold">الموظف</th>
                    <th className="py-2 px-3 font-bold text-blue-400">عادي</th>
                    <th className="py-2 px-3 font-bold text-yellow-400">متوسط</th>
                    <th className="py-2 px-3 font-bold text-red-400">خطر</th>
                    <th className="py-2 px-3 font-bold text-red-500">نقاط مخصومة</th>
                    <th className="py-2 px-4 font-bold text-emerald-400">درجة الجودة / 20</th>
                  </tr>
                </thead>
                <tbody>
                  {empStats.map(s => {
                    const pct = (s.qualityScore / 20) * 100;
                    const barColor = pct >= 75 ? 'bg-emerald-500' : pct >= 40 ? 'bg-yellow-500' : 'bg-red-500';
                    return (
                      <tr key={s.emp.id} className="border-b border-zinc-900 hover:bg-zinc-900/50">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center">
                              {s.emp.profilePic
                                ? <img src={s.emp.profilePic} className="w-6 h-6 rounded-full object-cover" />
                                : <User size={12} className="text-zinc-500" />}
                            </div>
                            <span className="font-medium text-xs">{s.emp.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {s.normal > 0 ? <span className="text-blue-400 font-bold">{s.normal}</span> : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {s.average > 0 ? <span className="text-yellow-400 font-bold">{s.average}</span> : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {s.critical > 0 ? <span className="text-red-400 font-bold">{s.critical}</span> : <span className="text-zinc-700">—</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="text-red-400 font-black text-sm">-{s.totalPts}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-zinc-800 rounded-full h-2 overflow-hidden">
                              <div className={cn('h-2 rounded-full transition-all', barColor)} style={{ width: `${Math.min(100, pct)}%` }} />
                            </div>
                            <span className={cn('font-black text-xs w-8 text-left', pct >= 75 ? 'text-emerald-400' : pct >= 40 ? 'text-yellow-400' : 'text-red-400')}>
                              {s.qualityScore}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center text-zinc-600 text-sm">لا توجد أخطاء في هذا الشهر</div>
          )}

          {/* Scoring formula explanation */}
          <div className="p-3 rounded-xl bg-zinc-900/50 border border-zinc-800/50 text-[11px] text-zinc-500 leading-relaxed">
            <span className="text-zinc-400 font-bold">منطق الحساب: </span>
            درجة الجودة تبدأ من 20 نقطة. كل خطأ عادي يخصم {company.normalMistakeDeduction} نقاط، متوسط يخصم {company.averageMistakeDeduction} نقاط، خطر يخصم {company.criticalMistakeDeduction} نقطة.
            الحد الأدنى صفر. درجة الجودة تدخل في اللیدربورد ضمن إجمالي 100 نقطة.
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
export default function MistakesPage() {
  const { employees, mistakes, addMistake, deleteMistake, settings: company } = useData();
  
  const SEVERITY_LEVELS = [
    { id: 'normal', name: 'عادي (Normal)', color: 'text-blue-500', bg: 'bg-blue-500/10', border: 'border-blue-500/20', deduction: company.normalMistakeDeduction, desc: 'خطأ إملائي أو نسيان إيموجي' },
    { id: 'average', name: 'متوسط (Average)', color: 'text-yellow-500', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', deduction: company.averageMistakeDeduction, desc: 'رد بمعلومة غير دقيقة' },
    { id: 'critical', name: 'خطر (Critical)', color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/20', deduction: company.criticalMistakeDeduction, desc: 'تطاول على عميل أو خسارة أوردر' },
  ];

  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [formData, setFormData] = useState<Omit<Mistake, 'id'>>({
    employeeId: employees[0]?.id || '',
    date: format(new Date(), 'yyyy-MM-dd'),
    screenshot: '',
    description: '',
    correction: '',
    severity: 'normal',
    deduction: company.normalMistakeDeduction
  });

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, screenshot: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSeverityChange = (severity: any) => {
    setFormData(prev => ({ 
      ...prev, 
      severity: severity.id, 
      deduction: severity.deduction 
    }));
  };

  const handleSave = async () => {
    if (!formData.employeeId) return alert('يرجى اختيار الموظف');
    if (!formData.screenshot) return alert('يرجى رفع صورة الخطأ');
    if (!formData.description) return alert('يرجى إدخال وصف الخطأ');
    if (!formData.correction) return alert('يرجى إدخال التصحيح');

    const newMistake: Mistake = { ...formData, id: Date.now().toString() };
    await addMistake(newMistake);
    setIsModalOpen(false);
    setFormData({
      employeeId: employees[0]?.id || '',
      date: format(new Date(), 'yyyy-MM-dd'),
      screenshot: '',
      description: '',
      correction: '',
      severity: 'normal',
      deduction: company.normalMistakeDeduction
    });
  };

  const handleDelete = async (id: string) => {
    if (confirm('هل أنت متأكد من حذف هذا السجل؟')) {
      await deleteMistake(id);
    }
  };

  const downloadFeedbackSheet = async (mistake: Mistake) => {
    const emp = employees.find(e => e.id === mistake.employeeId);
    const container = document.getElementById(`mistake-feedback-${mistake.id}`);
    if (!container) return;

    container.style.display = 'block';
    
    try {
      const canvas = await safeHtml2Canvas(container);
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`mistake-feedback-${emp?.name}-${mistake.date}.pdf`);
    } catch (error) {
      console.error('PDF generation failed', error);
      alert('فشل إنشاء ملف PDF');
    } finally {
      container.style.display = 'none';
    }
  };

  return (
    <div className="space-y-6 pb-20">
      <header className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold flex items-center gap-3">
            <ShieldAlert className="text-red-500" size={32} />
            خزنة الأخطاء (QC)
          </h2>
          <p className="text-zinc-500 mt-2">توثيق الأخطاء وتحويلها لفرص تعلم وتطوير</p>
        </div>
        <button onClick={() => setIsModalOpen(true)} className="btn-primary bg-red-600 hover:bg-red-700">
          <Plus size={20} />
          إضافة خطأ جديد
        </button>
      </header>

      <AnalyticsPanel employees={employees} mistakes={mistakes} company={company} />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {mistakes.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((m) => {
          const emp = employees.find(e => e.id === m.employeeId);
          const severity = SEVERITY_LEVELS.find(s => s.id === m.severity);
          
          return (
            <div key={m.id} className="dark-card group hover:border-red-500/30 transition-all flex flex-col">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-zinc-900 flex items-center justify-center border border-zinc-800">
                    <User size={20} className="text-zinc-500" />
                  </div>
                  <div>
                    <p className="font-bold text-sm">{emp?.name}</p>
                    <p className="text-[10px] text-zinc-500">{m.date}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => downloadFeedbackSheet(m)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-blue-500">
                    <Download size={16} />
                  </button>
                  <button onClick={() => handleDelete(m.id)} className="p-2 hover:bg-red-500/10 rounded-lg text-zinc-400 hover:text-red-500">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div className="relative aspect-video rounded-xl overflow-hidden border border-zinc-800 mb-4 bg-zinc-950">
                <img src={m.screenshot} alt="Mistake" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                <div className={cn(
                  "absolute top-2 right-2 px-2 py-1 rounded text-[10px] font-bold border",
                  severity?.bg, severity?.color, severity?.border
                )}>
                  {severity?.name}
                </div>
              </div>

              <div className="space-y-3 flex-1">
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase font-bold mb-1">وصف الخطأ</p>
                  <p className="text-sm text-zinc-300 line-clamp-2">{m.description}</p>
                </div>
                <div className="p-3 bg-emerald-500/5 border border-emerald-500/10 rounded-lg">
                  <p className="text-[10px] text-emerald-500 uppercase font-bold mb-1">التصحيح المعتمد</p>
                  <p className="text-sm text-emerald-200 line-clamp-2">{m.correction}</p>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-zinc-800 flex justify-between items-center">
                <span className="text-xs text-zinc-500">خصم الفاعلية:</span>
                <span className="text-sm font-black text-red-500">-{m.deduction}%</span>
              </div>

              {/* Hidden PDF Template */}
              <div id={`mistake-feedback-${m.id}`} className="fixed -left-[9999px] top-0 bg-white p-12 w-[210mm] min-h-[297mm] font-sans shadow-none" dir="rtl" style={{ display: 'none', backgroundColor: '#ffffff', color: '#000000' }}>
                <div className="border-[8px] p-10 h-full flex flex-col relative overflow-hidden" style={{ borderColor: '#1e293b' }}>
                  {/* Header */}
                  <div className="flex justify-between items-center border-b-4 pb-8 mb-10" style={{ borderColor: '#1e293b' }}>
                    <div className="space-y-2">
                      <h1 className="text-5xl font-black tracking-tighter" style={{ color: '#1e293b' }}>{company.name}</h1>
                      <div className="flex items-center gap-3">
                        <span className="px-3 py-1 text-white text-sm font-bold rounded-lg" style={{ backgroundColor: '#dc2626' }}>QC REPORT</span>
                        <p className="text-xl font-bold text-zinc-600">تقرير مراجعة الجودة والأداء</p>
                      </div>
                    </div>
                    {company.logo && <img src={company.logo} alt="Logo" className="h-28 object-contain" referrerPolicy="no-referrer" />}
                  </div>

                  <div className="grid grid-cols-3 gap-6 mb-12">
                    <div className="p-6 rounded-3xl border" style={{ backgroundColor: '#f9fafb', borderColor: '#f3f4f6' }}>
                      <p className="text-zinc-400 text-xs font-bold mb-1 uppercase tracking-widest">اسم الموظف</p>
                      <p className="text-xl font-black text-zinc-800">{emp?.name}</p>
                    </div>
                    <div className="p-6 rounded-3xl border" style={{ backgroundColor: '#f9fafb', borderColor: '#f3f4f6' }}>
                      <p className="text-zinc-400 text-xs font-bold mb-1 uppercase tracking-widest">تاريخ المخالفة</p>
                      <p className="text-xl font-black text-zinc-800">{m.date}</p>
                    </div>
                    <div className="p-6 rounded-3xl border" style={{ backgroundColor: '#f9fafb', borderColor: '#f3f4f6' }}>
                      <p className="text-zinc-400 text-xs font-bold mb-1 uppercase tracking-widest">رقم السجل</p>
                      <p className="text-xl font-black text-zinc-800">#{m.id.slice(-6)}</p>
                    </div>
                  </div>

                  <div className="space-y-12 flex-grow">
                    <div className="grid grid-cols-1 gap-10">
                      <div className="space-y-4">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xl" style={{ backgroundColor: '#dc2626' }}>!</div>
                          <h3 className="text-2xl font-black" style={{ color: '#7f1d1d' }}>تفاصيل الخطأ المرصود</h3>
                        </div>
                        <div className="grid grid-cols-2 gap-8">
                          <div className="aspect-video rounded-3xl overflow-hidden border-4 border-dashed shadow-inner" style={{ backgroundColor: '#f9fafb', borderColor: '#fef2f2' }}>
                            <img src={m.screenshot} alt="Mistake" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                          </div>
                          <div className="p-8 rounded-3xl border-2 flex items-center" style={{ backgroundColor: 'rgba(254, 242, 242, 0.3)', borderColor: '#fee2e2' }}>
                            <p className="text-xl font-medium leading-relaxed italic" style={{ color: '#450a0a' }}>"{m.description}"</p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xl" style={{ backgroundColor: '#059669' }}>✓</div>
                          <h3 className="text-2xl font-black" style={{ color: '#064e3b' }}>التوجيه الصحيح (المعتمد)</h3>
                        </div>
                        <div className="p-10 rounded-3xl border-4 shadow-sm relative overflow-hidden" style={{ backgroundColor: '#ecfdf5', borderColor: '#d1fae5' }}>
                          <div className="absolute top-0 right-0 w-24 h-24 rounded-full -mr-12 -mt-12" style={{ backgroundColor: 'rgba(209, 250, 229, 0.5)' }} />
                          <p className="text-3xl font-black leading-relaxed text-center relative z-10" style={{ color: '#022c22' }}>{m.correction}</p>
                        </div>
                      </div>
                    </div>

                    <div className="p-10 rounded-[40px] border-4 relative overflow-hidden" style={{ backgroundColor: 'rgba(249, 250, 251, 0.3)', borderColor: '#f3f4f6' }}>
                      <div className="grid grid-cols-3 gap-12 text-center relative z-10">
                        <div className="space-y-2">
                          <p className="text-zinc-400 font-bold text-sm uppercase">مستوى الخطورة</p>
                          <div className="inline-block px-6 py-2 rounded-2xl font-black text-xl text-white" style={{ backgroundColor: m.severity === 'critical' ? '#dc2626' : m.severity === 'average' ? '#eab308' : '#2563eb' }}>
                            {severity?.name.split(' ')[0]}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <p className="text-zinc-400 font-bold text-sm uppercase">الجزاء الإداري</p>
                          <p className="text-5xl font-black" style={{ color: '#dc2626' }}>-{m.deduction}%</p>
                          <p className="text-xs font-bold" style={{ color: '#f87171' }}>من فاعلية اليوم</p>
                        </div>
                        <div className="space-y-2">
                          <p className="text-zinc-400 font-bold text-sm uppercase">حالة الاعتماد</p>
                          <div className="flex flex-col items-center gap-1">
                            <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ backgroundColor: '#d1fae5', color: '#059669' }}>
                              <CheckCircle2 size={32} />
                            </div>
                            <p className="font-bold" style={{ color: '#047857' }}>تم الخصم</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-24 pt-12 border-t-4" style={{ borderColor: '#f3f4f6' }}>
                      <div className="flex justify-between items-center">
                        <div className="space-y-6">
                          <p className="font-black text-zinc-300 uppercase tracking-[0.3em] text-sm">Employee Signature</p>
                          <div className="w-80 h-24 border-2 border-dashed rounded-3xl flex items-center justify-center italic text-zinc-300 text-xl" style={{ borderColor: '#e5e7eb' }}>
                            إقرار بالعلم والالتزام بالتصحيح
                          </div>
                        </div>
                        <div className="text-left space-y-3">
                          <div className="w-48 h-24 flex items-center justify-center">
                             <div className="text-4xl font-serif italic text-zinc-400 opacity-30 select-none">وائل قدوس</div>
                          </div>
                          <p className="font-black text-2xl text-zinc-800">{company.managerName}</p>
                          <p className="text-zinc-400 font-bold uppercase tracking-widest text-xs">Section Supervisor</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {mistakes.length === 0 && (
          <div className="col-span-full py-20 text-center dark-card border-dashed">
            <CheckCircle2 size={48} className="mx-auto text-emerald-500/20 mb-4" />
            <p className="text-zinc-500">لا توجد أخطاء مسجلة. أداء ممتاز!</p>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-2xl space-y-6 overflow-y-auto max-h-[90vh]">
            <div className="flex justify-between items-center">
              <h3 className="text-2xl font-bold flex items-center gap-2">
                <ShieldAlert className="text-red-500" />
                تسجيل خطأ جديد
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-zinc-800 rounded-full text-zinc-500">
                <X size={24} />
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">الموظف المسؤول</label>
                  <select 
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    className="input-field w-full"
                  >
                    <option value="">اختر موظف...</option>
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">تاريخ الخطأ</label>
                  <input 
                    type="date" 
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="input-field w-full" 
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">درجة الخطورة</label>
                  <div className="grid grid-cols-1 gap-2">
                    {SEVERITY_LEVELS.map(s => (
                      <button
                        key={s.id}
                        onClick={() => handleSeverityChange(s)}
                        className={cn(
                          "flex flex-col p-3 rounded-xl border text-right transition-all",
                          formData.severity === s.id 
                            ? `${s.bg} ${s.border} ${s.color}` 
                            : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700"
                        )}
                      >
                        <span className="font-bold text-sm">{s.name}</span>
                        <span className="text-[10px] opacity-70">{s.desc} (خصم {s.deduction}%)</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">صورة الخطأ (Screenshot)</label>
                  <div className="relative aspect-video rounded-xl border-2 border-dashed border-zinc-800 bg-zinc-900/50 flex flex-col items-center justify-center overflow-hidden group hover:border-red-500/50 transition-all">
                    {formData.screenshot ? (
                      <img src={formData.screenshot} alt="Preview" className="w-full h-full object-contain" />
                    ) : (
                      <>
                        <ImageIcon size={32} className="text-zinc-700 mb-2" />
                        <p className="text-[10px] text-zinc-600">اضغط لرفع الصورة</p>
                      </>
                    )}
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleImageUpload}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">وصف الخطأ</label>
                  <textarea 
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="input-field w-full min-h-[80px] text-sm" 
                    placeholder="ماذا فعل الموظف خطأ؟"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">التصحيح (الصح بتاعها)</label>
                  <textarea 
                    value={formData.correction}
                    onChange={(e) => setFormData({ ...formData, correction: e.target.value })}
                    className="input-field w-full min-h-[80px] text-sm border-emerald-500/20 focus:border-emerald-500" 
                    placeholder="ماذا كان يجب أن يفعل؟"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <button onClick={handleSave} className="btn-primary bg-red-600 hover:bg-red-700 flex-1 py-3">حفظ الخطأ وخصم الفاعلية</button>
              <button onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1 py-3">إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
