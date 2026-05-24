import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Calendar, Download, Trash2, Eye, User, Users, CheckCircle2, FileText, ChevronLeft, Save, X, Plus, Edit2 } from 'lucide-react';
import { DailyReport, Employee, WorkSession, AdminChecklist, DEFAULT_CHECKLIST, formatDateArabic } from '../types';
import { jsPDF } from 'jspdf';
import { cn, safeHtml2Canvas } from '../utils';
import { format, differenceInMinutes, parseISO } from 'date-fns';
import { MonthlyReport } from '../types';
import { useData } from '../context/DataContext';

interface ArchivePageProps {
  initialSearchTerm?: string;
}

export default function ArchivePage({ initialSearchTerm = '' }: ArchivePageProps) {
  const { reports, sessions, monthlyReports: monthlyArchive, employees, settings: company, deleteReport, deleteSession, addReport, addSession, addMonthlyReport, deleteMonthlyReport } = useData();
  
  const [activeTab, setActiveTab] = useState<'daily' | 'individual' | 'monthly'>('individual');
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  
  useEffect(() => {
    setSearchTerm(initialSearchTerm);
  }, [initialSearchTerm]);
  
  // View Modal State
  const [viewingSession, setViewingSession] = useState<WorkSession | null>(null);
  const [viewingReport, setViewingReport] = useState<DailyReport | null>(null);
  const [viewingMonthly, setViewingMonthly] = useState<MonthlyReport | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<WorkSession | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<{ id: string, type: 'session' | 'report' | 'monthly' } | null>(null);

  // Daily Report Creation State
  const [isCreatingReport, setIsCreatingReport] = useState(false);
  const [reportDate, setReportDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [checklist, setChecklist] = useState<AdminChecklist>(DEFAULT_CHECKLIST);
  const [adminNotes, setAdminNotes] = useState('');

  // Monthly Report Creation State
  const [isCreatingMonthly, setIsCreatingMonthly] = useState(false);
  const [monthlyReportData, setMonthlyReportData] = useState<MonthlyReport | null>(null);

  const filteredSessions = useMemo(() => {
    return sessions.filter(s => {
      const emp = employees.find(e => e.id === s.employeeId);
      return emp?.name.includes(searchTerm) || s.date.includes(searchTerm);
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [sessions, searchTerm, employees]);

  const filteredReports = useMemo(() => {
    return reports.filter(r => r.date.includes(searchTerm)).sort((a, b) => b.date.localeCompare(a.date));
  }, [reports, searchTerm]);

  const monthlyReports = useMemo(() => {
    const months: Record<string, { msgs: number; comments: number; sessions: number; reports: number }> = {};
    
    sessions.forEach(s => {
      if (!s.date) return;
      const month = format(parseISO(s.date), 'yyyy-MM');
      if (!months[month]) months[month] = { msgs: 0, comments: 0, sessions: 0, reports: 0 };
      
      const msgMinutes = s.actualResponseMinutes !== undefined
        ? s.actualResponseMinutes
        : (s.actualResponseEnd && s.actualResponseStart
          ? differenceInMinutes(parseISO(s.actualResponseEnd), parseISO(s.actualResponseStart))
          : 0);
      months[month].msgs += Math.round((s.avgMessagesPerHour * msgMinutes) / 60);
      months[month].comments += (s.commentEntries || []).reduce((sum, c) => sum + c.total, 0);
      months[month].sessions += 1;
    });

    reports.forEach(r => {
      const month = format(parseISO(r.date), 'yyyy-MM');
      if (months[month]) months[month].reports += 1;
    });

    return Object.entries(months).sort((a, b) => b[0].localeCompare(a[0]));
  }, [sessions, reports]);

  const handleDeleteSession = (id: string) => {
    setDeleteConfirmation({ id, type: 'session' });
  };

  const handleDeleteReport = (id: string) => {
    setDeleteConfirmation({ id, type: 'report' });
  };

  const handleDeleteMonthlyReport = (id: string) => {
    setDeleteConfirmation({ id, type: 'monthly' });
  };

  const confirmDelete = async () => {
    if (!deleteConfirmation) return;
    const { id, type } = deleteConfirmation;
    if (type === 'session') await deleteSession(id);
    else if (type === 'report') await deleteReport(id);
    else if (type === 'monthly') await deleteMonthlyReport(id);
    setDeleteConfirmation(null);
  };

  const handleCreateDailyReport = async () => {
    const daySessions = sessions.filter(s => s.date === reportDate);
    if (daySessions.length === 0) {
      return alert('لا توجد جلسات مسجلة لهذا اليوم');
    }

    const newReport: DailyReport = {
      id: Date.now().toString(),
      date: reportDate,
      sessionIds: daySessions.map(s => s.id),
      adminChecklist: checklist,
      adminNotes
    };

    await addReport(newReport);
    setIsCreatingReport(false);
    alert('تم إنشاء التقرير اليومي بنجاح');
  };

  const downloadSessionPDF = async (session: WorkSession) => {
    const container = document.getElementById(`session-template-${session.id}`);
    if (!container) return;
    container.style.display = 'block';
    try {
      const canvas = await safeHtml2Canvas(container);
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
      pdf.save(`session-${session.date}-${employees.find(e => e.id === session.employeeId)?.name}.pdf`);
    } catch (error) {
      alert('فشل إنشاء PDF');
    } finally {
      container.style.display = 'none';
    }
  };

  const downloadMonthlyPDF = async (report: MonthlyReport) => {
    const container = document.getElementById(`monthly-template-${report.id}`);
    if (!container) return;
    container.style.display = 'block';
    try {
      const canvas = await safeHtml2Canvas(container);
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
      pdf.save(`monthly-report-${report.month}.pdf`);
    } catch (error) {
      alert('فشل إنشاء PDF');
    } finally {
      container.style.display = 'none';
    }
  };

  const handleCreateMonthlyReport = async (month: string, data: any) => {
    const newReport: MonthlyReport = {
      id: Date.now().toString(),
      month,
      totalSessions: data.sessions,
      totalMessages: data.msgs,
      totalComments: data.comments,
      reportCount: data.reports,
      notes: ''
    };
    await addMonthlyReport(newReport);
    alert('تم حفظ التقرير الشهري بنجاح');
  };

  const downloadPDF = async (report: DailyReport) => {
    const container = document.getElementById(`report-template-${report.id}`);
    if (!container) return;

    container.style.display = 'block';
    
    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pages = [1, 2, 3];
      
      for (let i = 0; i < pages.length; i++) {
        const pageElement = document.getElementById(`report-page-${pages[i]}-${report.id}`);
        if (!pageElement) continue;

        const canvas = await safeHtml2Canvas(pageElement);
        
        const imgData = canvas.toDataURL('image/png');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      }
      
      pdf.save(`report-${report.date}.pdf`);
    } catch (error) {
      console.error('PDF generation failed', error);
      alert('فشل إنشاء ملف PDF');
    } finally {
      container.style.display = 'none';
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold">الأرشيف الإداري</h2>
          <p className="text-zinc-500 mt-2">إدارة الجلسات والتقارير اليومية والشهرية</p>
        </div>
        <div className="flex gap-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500" size={18} />
            <input 
              type="text" 
              placeholder="بحث..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="input-field pr-10 w-64"
            />
          </div>
          {activeTab === 'daily' && (
            <button onClick={() => setIsCreatingReport(true)} className="btn-primary">
              <Plus size={20} />
              إنشاء تقرير يومي
            </button>
          )}
          {activeTab === 'monthly' && (
            <button onClick={() => setIsCreatingMonthly(true)} className="btn-primary bg-blue-600 hover:bg-blue-700">
              <Plus size={20} />
              إنشاء تقرير شهري
            </button>
          )}
        </div>
      </header>

      <div className="flex gap-2 p-1 bg-zinc-900 rounded-xl w-fit">
        <button 
          onClick={() => setActiveTab('individual')}
          className={cn("px-6 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2", activeTab === 'individual' ? "bg-emerald-600 text-white shadow-lg" : "text-zinc-400 hover:text-zinc-100")}
        >
          <User size={16} />
          جلسات الموظفين
        </button>
        <button 
          onClick={() => setActiveTab('daily')}
          className={cn("px-6 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2", activeTab === 'daily' ? "bg-emerald-600 text-white shadow-lg" : "text-zinc-400 hover:text-zinc-100")}
        >
          <Users size={16} />
          التقارير اليومية
        </button>
        <button 
          onClick={() => setActiveTab('monthly')}
          className={cn("px-6 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2", activeTab === 'monthly' ? "bg-emerald-600 text-white shadow-lg" : "text-zinc-400 hover:text-zinc-100")}
        >
          <Calendar size={16} />
          التقارير الشهرية
        </button>
      </div>

      <div className="dark-card overflow-hidden p-0">
        {activeTab === 'individual' && (
          <table className="w-full text-right">
            <thead>
              <tr className="bg-zinc-950 border-b border-zinc-800">
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الموظف</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">التاريخ</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الرسائل</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الكومنتات</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الفاعلية</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
                {filteredSessions.map((s) => {
                  const emp = employees.find(e => e.id === s.employeeId);
                  const totalComments = s.commentsEnabled ? (s.commentEntries || []).reduce((sum, c) => sum + c.total, 0) : 0;
                  const msgMinutes = s.actualResponseMinutes !== undefined 
                    ? s.actualResponseMinutes 
                    : (s.messagesEnabled !== false && s.actualResponseEnd && s.actualResponseStart
                      ? differenceInMinutes(parseISO(s.actualResponseEnd), parseISO(s.actualResponseStart))
                      : 0);
                  const totalMsgs = s.messagesEnabled !== false ? Math.round((s.avgMessagesPerHour * msgMinutes) / 60) : 0;
                  
                  const shiftMinutes = (s.shiftHours || 8) * 60;
                  const breakMinutes = (s.breaks || []).reduce((sum, b) => {
                    if (!b.startTime || !b.endTime) return sum;
                    const bStart = parseISO(`${s.date}T${b.startTime}`);
                    const bEnd = parseISO(`${s.date}T${b.endTime}`);
                    const diff = differenceInMinutes(bEnd, bStart);
                    return sum + (isNaN(diff) ? 0 : diff);
                  }, 0);
                  
                  const commentWorkMinutes = s.commentWorkMinutes !== undefined 
                    ? s.commentWorkMinutes 
                    : (s.commentsEnabled && s.commentWorkEnd && s.commentWorkStart
                      ? (differenceInMinutes(parseISO(`${s.date}T${s.commentWorkEnd}`), parseISO(`${s.date}T${s.commentWorkStart}`)) || 0)
                      : 0);
                  
                  const netMinutesForMessages = s.actualResponseMinutes !== undefined
                    ? s.actualResponseMinutes
                    : Math.max(0, shiftMinutes - breakMinutes - commentWorkMinutes);
                  
                  const msgSpeed = netMinutesForMessages > 0 ? (totalMsgs / netMinutesForMessages).toFixed(2) : '0';
                  const commentSpeed = commentWorkMinutes > 0 ? (totalComments / commentWorkMinutes).toFixed(2) : '0';

                  // Dynamic Target Logic
                  let totalWorkUnits = 0;
                  let totalTargetUnits = 0;

                  if (s.messagesEnabled !== false) {
                    totalWorkUnits += totalMsgs;
                    const shiftTarget = company.useManualMessageTarget && company.manualMessageTarget
                      ? company.manualMessageTarget
                      : Math.round((netMinutesForMessages / 60) * (company.avgMessagesPerHourTarget || 200));
                    totalTargetUnits += shiftTarget;
                  }

                  if (s.commentsEnabled) {
                    totalWorkUnits += totalComments * (company.commentToMessageFactor || 2);
                    const expectedComments = commentWorkMinutes * (company.commentsPerMinuteTarget || 3);
                    totalTargetUnits += expectedComments * (company.commentToMessageFactor || 2);
                  }

                  const efficiency = totalTargetUnits > 0 ? parseFloat(((totalWorkUnits / totalTargetUnits) * 100).toFixed(2)) : 0;

                  return (
                  <tr key={s.id} className="hover:bg-zinc-900/50 transition-colors">
                    <td className="px-6 py-4 font-bold">{emp?.name}</td>
                    <td className="px-6 py-4 text-zinc-400">{s.date}</td>
                    <td className="px-6 py-4">
                      <span className="text-emerald-500 font-bold">{totalMsgs}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-blue-500 font-bold">{totalComments}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <span className={cn(
                          "font-black",
                          efficiency > 100 ? "text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.5)]" : "text-emerald-500"
                        )}>
                          {efficiency}%
                        </span>
                        {efficiency > 100 && <span>🔥</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button onClick={() => setViewingSession(s)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-blue-500" title="عرض">
                          <Eye size={18} />
                        </button>
                        <button onClick={() => downloadSessionPDF(s)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-emerald-500" title="تحميل PDF">
                          <Download size={18} />
                        </button>
                        <button onClick={() => handleDeleteSession(s.id)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-red-500 transition-colors" title="حذف">
                          <Trash2 size={18} />
                        </button>
                      </div>
                      {/* Hidden Session Template */}
                      <div id={`session-template-${s.id}`} className="fixed -left-[9999px] top-0 bg-white text-black p-10 w-[210mm] min-h-[297mm] font-sans" dir="rtl" style={{ display: 'none' }}>
                        <div className="flex justify-between items-center pb-6 mb-8" style={{ borderBottom: '4px solid #059669' }}>
                          <div>
                            <h1 className="text-4xl font-bold mb-2" style={{ color: '#065f46' }}>{company.name}</h1>
                            <p className="text-xl" style={{ color: '#52525b' }}>مشرف القسم: {company.managerName}</p>
                          </div>
                          {company.logo && <img src={company.logo} alt="Logo" className="h-24 object-contain" />}
                          <div className="text-left">
                            <p className="font-bold text-2xl" style={{ color: '#047857' }}>{s.date}</p>
                            <p style={{ color: '#a1a1aa' }}>تقرير جلسة عمل فردية</p>
                          </div>
                        </div>
                          <div className="space-y-8">
                            <div className="p-6 rounded-2xl" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                              <h3 className="text-xl font-bold mb-4" style={{ color: '#1e293b' }}>بيانات الموظف</h3>
                              <div className="grid grid-cols-2 gap-4">
                                <p><strong>الموظف:</strong> {emp?.name}</p>
                                <p><strong>التاريخ:</strong> {s.date}</p>
                                <p><strong>مدة الشفت:</strong> {s.shiftHours || 8} ساعات</p>
                                <p><strong>وقت الرد الفعلي:</strong> {msgMinutes} دقيقة</p>
                              </div>
                            </div>
                              <div className="grid grid-cols-3 gap-8">
                                <div className="p-6 rounded-2xl" style={{ backgroundColor: '#ecfdf5', border: '1px solid #10b981' }}>
                                  <h3 className="text-lg font-bold mb-3" style={{ color: '#065f46' }}>أداء الرسائل</h3>
                                  <p>إجمالي الرسائل: {totalMsgs}</p>
                                  <p>سرعة الرد: {msgSpeed} رسالة/د</p>
                                  <p>وقت الرسائل الصافي: {(netMinutesForMessages / 60).toFixed(1)} س</p>
                                </div>
                                <div className="p-6 rounded-2xl" style={{ backgroundColor: '#eff6ff', border: '1px solid #3b82f6' }}>
                                  <h3 className="text-lg font-bold mb-3" style={{ color: '#1e40af' }}>أداء الكومنتات</h3>
                                  <p>إجمالي الكومنتات: {totalComments}</p>
                                  <p>سرعة الرد: {commentSpeed} كومنت/د</p>
                                  <p>وقت الكومنتات الفعلي: {(commentWorkMinutes / 60).toFixed(1)} س</p>
                                </div>
                                <div className="p-6 rounded-2xl" style={{ backgroundColor: efficiency > 100 ? '#fefce8' : '#f0fdf4', border: `2px solid ${efficiency > 100 ? '#facc15' : '#10b981'}` }}>
                                  <h3 className="text-lg font-bold mb-3" style={{ color: efficiency > 100 ? '#854d0e' : '#065f46' }}>الفاعلية الإجمالية</h3>
                                  <p className="text-3xl font-black" style={{ color: efficiency > 100 ? '#a16207' : '#059669' }}>
                                    {efficiency}% {efficiency > 100 ? '🔥' : ''}
                                  </p>
                                  <p className="text-xs mt-2" style={{ color: '#71717a' }}>بناءً على التارجت المزدوج المعتمد</p>
                                </div>
                              </div>
                          </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredSessions.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-20 text-center text-zinc-500 italic">لا توجد جلسات مسجلة</td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'daily' && (
          <table className="w-full text-right">
            <thead>
              <tr className="bg-zinc-950 border-b border-zinc-800">
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">التاريخ</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الموظفين</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">المهام</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filteredReports.map((r) => {
                const completed = Object.values(r.adminChecklist).filter(Boolean).length;
                return (
                  <tr key={r.id} className="hover:bg-zinc-900/50 transition-colors">
                    <td className="px-6 py-4 font-bold">{formatDateArabic(r.date)}</td>
                    <td className="px-6 py-4 text-zinc-400">{(r.sessionIds || []).length} موظف</td>
                    <td className="px-6 py-4">
                      <span className="px-3 py-1 bg-emerald-600/10 text-emerald-500 rounded-full text-xs font-bold">
                        {completed} / 11
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button onClick={() => setViewingReport(r)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-blue-500" title="عرض">
                          <Eye size={18} />
                        </button>
                        <button onClick={() => downloadPDF(r)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-emerald-500">
                          <Download size={18} />
                        </button>
                        <button onClick={() => handleDeleteReport(r.id)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-red-500">
                          <Trash2 size={18} />
                        </button>
                      </div>
                      {/* Hidden PDF Template (3 Pages) */}
                      <div 
                        id={`report-template-${r.id}`} 
                        className="fixed -left-[9999px] top-0 bg-white text-black w-[210mm] font-sans" 
                        dir="rtl"
                        style={{ display: 'none' }}
                      >
                        {/* Page 1: Digital Performance */}
                        <div id={`report-page-1-${r.id}`} className="p-10 min-h-[297mm] flex flex-col" style={{ backgroundColor: '#ffffff' }}>
                          <div className="flex justify-between items-center pb-6 mb-8" style={{ borderBottom: '4px solid #059669' }}>
                            <div>
                              <h1 className="text-4xl font-bold mb-2" style={{ color: '#065f46' }}>{company.name}</h1>
                              <p className="text-xl" style={{ color: '#52525b' }}>مشرف القسم: {company.managerName}</p>
                            </div>
                            {company.logo && <img src={company.logo} alt="Logo" className="h-24 object-contain" />}
                            <div className="text-left">
                              <p className="font-bold text-2xl" style={{ color: '#047857' }}>{formatDateArabic(r.date)}</p>
                              <p style={{ color: '#a1a1aa' }}>الصفحة 1: الأداء الرقمي</p>
                            </div>
                          </div>

                          <section className="flex-1">
                            <h2 className="text-2xl font-bold mb-6 p-3" style={{ backgroundColor: '#ecfdf5', borderRight: '8px solid #059669' }}>أولاً: ملخص الأداء الرقمي للفريق</h2>
                            <table className="w-full border-collapse text-center" style={{ border: '2px solid #e4e4e7' }}>
                              <thead>
                                <tr style={{ backgroundColor: '#059669', color: '#ffffff' }}>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>الموظف</th>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>وقت الرسايل</th>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>عدد الرسايل</th>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>سرعة رسايل/د</th>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>وقت الكومنتات</th>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>عدد الكومنتات</th>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>سرعة كومنت/د</th>
                                  <th style={{ border: '1px solid #d4d4d8', padding: '8px', fontSize: '10px' }}>الفاعلية</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(r.sessionIds || []).map((sid, idx) => {
                                  const s = sessions.find(sess => sess.id === sid);
                                  const emp = employees.find(e => e.id === s?.employeeId);
                                  if (!s) return null;
                                  const totalComments = s.commentsEnabled ? (s.commentEntries || []).reduce((sum, c) => sum + c.total, 0) : 0;
                                  const msgMinutes = s.actualResponseMinutes !== undefined 
                                    ? s.actualResponseMinutes 
                                    : (s.messagesEnabled !== false && s.actualResponseEnd && s.actualResponseStart
                                      ? differenceInMinutes(parseISO(s.actualResponseEnd), parseISO(s.actualResponseStart))
                                      : 0);
                                  const totalMsgs = s.messagesEnabled !== false ? Math.round((s.avgMessagesPerHour * msgMinutes) / 60) : 0;
                                  
                                  const shiftMinutes = (s.shiftHours || 8) * 60;
                                  const breakMinutes = (s.breaks || []).reduce((sum, b) => {
                                    if (!b.startTime || !b.endTime) return sum;
                                    const bStart = parseISO(`${s.date}T${b.startTime}`);
                                    const bEnd = parseISO(`${s.date}T${b.endTime}`);
                                    const diff = differenceInMinutes(bEnd, bStart);
                                    return sum + (isNaN(diff) ? 0 : diff);
                                  }, 0);
                                  
                                  const commentWorkMinutes = s.commentWorkMinutes !== undefined 
                                    ? s.commentWorkMinutes 
                                    : (s.commentsEnabled && s.commentWorkEnd && s.commentWorkStart
                                      ? (differenceInMinutes(parseISO(`${s.date}T${s.commentWorkEnd}`), parseISO(`${s.date}T${s.commentWorkStart}`)) || 0)
                                      : 0);
                                  
                                  const netMinutesForMessages = s.actualResponseMinutes !== undefined
                                    ? s.actualResponseMinutes
                                    : Math.max(0, shiftMinutes - breakMinutes - commentWorkMinutes);
                                  
                                  const msgSpeed = netMinutesForMessages > 0 ? (totalMsgs / netMinutesForMessages).toFixed(2) : '0';
                                  const commentSpeed = commentWorkMinutes > 0 ? (totalComments / commentWorkMinutes).toFixed(2) : '0';

                                  // Dynamic Target Logic
                                  let totalWorkUnits = 0;
                                  let totalTargetUnits = 0;

                                  if (s.messagesEnabled !== false) {
                                    totalWorkUnits += totalMsgs;
                                    const shiftTarget = company.useManualMessageTarget && company.manualMessageTarget
                                      ? company.manualMessageTarget
                                      : Math.round((netMinutesForMessages / 60) * (company.avgMessagesPerHourTarget || 200));
                                    totalTargetUnits += shiftTarget;
                                  }

                                  if (s.commentsEnabled) {
                                    totalWorkUnits += totalComments * (company.commentToMessageFactor || 2);
                                    const expectedComments = commentWorkMinutes * (company.commentsPerMinuteTarget || 3);
                                    totalTargetUnits += expectedComments * (company.commentToMessageFactor || 2);
                                  }

                                  const efficiency = totalTargetUnits > 0 ? parseFloat(((totalWorkUnits / totalTargetUnits) * 100).toFixed(2)) : 0;

                                  return (
                                    <tr key={sid} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa', fontSize: '10px' }}>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px' }} className="font-bold">{emp?.name}</td>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px' }}>{(netMinutesForMessages / 60).toFixed(1)} س</td>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px' }} className="font-bold">{totalMsgs}</td>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px', color: parseFloat(msgSpeed) >= (company.expectedMessagesPerMinute || 4) ? '#059669' : '#ef4444' }}>{msgSpeed}</td>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px' }}>{(commentWorkMinutes / 60).toFixed(1)} س</td>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px' }} className="font-bold">{totalComments}</td>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px' }}>{commentSpeed}</td>
                                      <td style={{ border: '1px solid #d4d4d8', padding: '8px', color: efficiency > 100 ? '#a16207' : '#059669', fontWeight: 'bold' }}>
                                        {efficiency}% {efficiency > 100 ? '🔥' : ''}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </section>
                          <div className="mt-auto pt-8 text-center text-sm" style={{ borderTop: '1px solid #e4e4e7', color: '#a1a1aa' }}>
                            تم إنشاء التقرير بواسطة نظام المديريتور لـ {company.name} - {format(new Date(), 'yyyy-MM-dd HH:mm')}
                          </div>
                        </div>

                        {/* Page 2: Task Review */}
                        <div id={`report-page-2-${r.id}`} className="p-10 min-h-[297mm] flex flex-col" style={{ backgroundColor: '#ffffff' }}>
                          <div className="flex justify-between items-center pb-6 mb-8" style={{ borderBottom: '4px solid #2563eb' }}>
                            <h1 className="text-3xl font-bold" style={{ color: '#1e40af' }}>{company.name}</h1>
                            <div className="text-left">
                              <p className="font-bold text-xl">{formatDateArabic(r.date)}</p>
                              <p style={{ color: '#a1a1aa' }}>الصفحة 2: مراجعة المهام</p>
                            </div>
                          </div>

                          <section className="flex-1">
                            <h2 className="text-2xl font-bold mb-6 p-3" style={{ backgroundColor: '#eff6ff', borderRight: '8px solid #2563eb' }}>ثانياً: مراجعة المهام الإدارية</h2>
                            <div className="grid grid-cols-1 gap-y-4">
                              {Object.entries(r.adminChecklist).map(([key, value]) => (
                                <div key={key} className="flex items-center justify-between p-4 rounded-xl" style={{ borderBottom: '2px solid #f4f4f5', backgroundColor: '#fafafa' }}>
                                  <span className="text-xl font-medium">
                                    {key === 'posts' && 'بوستات'}
                                    {key === 'reels' && 'ريلزات'}
                                    {key === 'messages' && 'رسايل'}
                                    {key === 'singles' && 'سناجل'}
                                    {key === 'birthdays' && 'أعياد الميلاد'}
                                    {key === 'filteredProblems' && 'المشاكل متفلترة'}
                                    {key === 'wholesaleSheet' && 'شيت الجملة'}
                                    {key === 'managementAccessSheet' && 'شيت رسايل الوصول للإدارة'}
                                    {key === 'problemsSheet' && 'شيت المشاكل'}
                                    {key === 'otherPagesMessages' && 'رسايل البيدجات الثانية'}
                                    {key === 'otherPagesComments' && 'كومنتات البيدجات الثانية'}
                                  </span>
                                  <span className="font-bold text-2xl" style={{ color: value ? '#059669' : '#ef4444' }}>
                                    {value ? '✅ مكتملة' : '⏳ قيد الانتظار'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </section>
                        </div>

                        {/* Page 3: Notes */}
                        <div id={`report-page-3-${r.id}`} className="p-10 min-h-[297mm] flex flex-col" style={{ backgroundColor: '#ffffff' }}>
                          <div className="flex justify-between items-center pb-6 mb-8" style={{ borderBottom: '4px solid #ea580c' }}>
                            <h1 className="text-3xl font-bold" style={{ color: '#9a3412' }}>{company.name}</h1>
                            <div className="text-left">
                              <p className="font-bold text-xl">{formatDateArabic(r.date)}</p>
                              <p style={{ color: '#a1a1aa' }}>الصفحة 3: الملاحظات</p>
                            </div>
                          </div>

                          <section className="flex-1">
                            <h2 className="text-2xl font-bold mb-6 p-3" style={{ backgroundColor: '#fff7ed', borderRight: '8px solid #ea580c' }}>ثالثاً: ملاحظات الإدارة والتوجيهات</h2>
                            <div className="p-8 rounded-3xl whitespace-pre-wrap text-xl leading-relaxed min-h-[400px]" style={{ backgroundColor: '#fafafa', border: '2px solid #e4e4e7' }}>
                              {r.adminNotes || 'لا توجد ملاحظات إضافية لهذا اليوم.'}
                            </div>
                          </section>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredReports.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-6 py-20 text-center text-zinc-500 italic">لا توجد تقارير يومية مسجلة</td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'monthly' && (
          <table className="w-full text-right">
            <thead>
              <tr className="bg-zinc-950 border-b border-zinc-800">
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">الشهر</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">عدد الجلسات</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">إجمالي الرسائل</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">إجمالي الكومنتات</th>
                <th className="px-6 py-4 text-xs font-medium text-zinc-500 uppercase">التقارير المجمعة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {monthlyArchive.map((report) => (
                <tr key={report.id} className="hover:bg-zinc-900/50 transition-colors">
                  <td className="px-6 py-4 font-bold">{report.month}</td>
                  <td className="px-6 py-4 text-zinc-400">{report.totalSessions} جلسة</td>
                  <td className="px-6 py-4 text-emerald-500 font-bold">{report.totalMessages.toLocaleString()}</td>
                  <td className="px-6 py-4 text-blue-500 font-bold">{report.totalComments.toLocaleString()}</td>
                  <td className="px-6 py-4">
                    <div className="flex gap-2">
                      <button onClick={() => setViewingMonthly(report)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-blue-500" title="عرض">
                        <Eye size={18} />
                      </button>
                      <button onClick={() => downloadMonthlyPDF(report)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-emerald-500" title="تحميل PDF">
                        <Download size={18} />
                      </button>
                      <button onClick={() => handleDeleteMonthlyReport(report.id)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-red-500" title="حذف">
                        <Trash2 size={18} />
                      </button>
                    </div>
                    {/* Hidden Monthly Template */}
                    <div id={`monthly-template-${report.id}`} className="fixed -left-[9999px] top-0 bg-white text-black p-10 w-[210mm] min-h-[297mm] font-sans" dir="rtl" style={{ display: 'none' }}>
                      <div className="flex justify-between items-center pb-6 mb-8" style={{ borderBottom: '4px solid #059669' }}>
                        <div>
                          <h1 className="text-4xl font-bold mb-2" style={{ color: '#065f46' }}>{company.name}</h1>
                          <p className="text-xl" style={{ color: '#52525b' }}>مشرف القسم: {company.managerName}</p>
                        </div>
                        {company.logo && <img src={company.logo} alt="Logo" className="h-24 object-contain" />}
                        <div className="text-left">
                          <p className="font-bold text-2xl" style={{ color: '#047857' }}>{report.month}</p>
                          <p style={{ color: '#a1a1aa' }}>تقرير الأداء الشهري المجمع</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-8 mb-12">
                        <div className="p-8 rounded-3xl text-center" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          <p className="text-sm text-zinc-500 mb-2">إجمالي الجلسات</p>
                          <p className="text-3xl font-bold">{report.totalSessions}</p>
                        </div>
                        <div className="p-8 rounded-3xl text-center" style={{ backgroundColor: '#ecfdf5', border: '1px solid #10b981' }}>
                          <p className="text-sm text-zinc-500 mb-2">إجمالي الرسائل</p>
                          <p className="text-3xl font-bold text-emerald-600">{report.totalMessages.toLocaleString()}</p>
                        </div>
                        <div className="p-8 rounded-3xl text-center" style={{ backgroundColor: '#eff6ff', border: '1px solid #3b82f6' }}>
                          <p className="text-sm text-zinc-500 mb-2">إجمالي الكومنتات</p>
                          <p className="text-3xl font-bold text-blue-600">{report.totalComments.toLocaleString()}</p>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
              {monthlyArchive.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-20 text-center text-zinc-500 italic">لا توجد تقارير شهرية محفوظة</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
        {activeTab === 'monthly' && monthlyArchive.length === 0 && monthlyReports.length > 0 && (
          <div className="p-8 border-t border-zinc-800 bg-zinc-900/50">
            <h4 className="text-lg font-bold mb-4">بيانات شهرية متاحة للحفظ:</h4>
            <div className="flex flex-wrap gap-4">
              {monthlyReports.map(([month, data]) => (
                <button 
                  key={month}
                  onClick={() => handleCreateMonthlyReport(month, data)}
                  className="p-4 bg-zinc-800 hover:bg-zinc-700 rounded-xl border border-zinc-700 transition-all text-right group"
                >
                  <p className="text-zinc-500 text-xs mb-1">شهر</p>
                  <p className="font-bold text-lg group-hover:text-emerald-500">{month}</p>
                  <div className="mt-2 flex gap-3 text-xs text-zinc-400">
                    <span>{data.sessions} جلسة</span>
                    <span>{data.msgs.toLocaleString()} رسالة</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* View Monthly Modal */}
      {viewingMonthly && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-2xl space-y-8">
            <header className="flex justify-between items-center border-b border-zinc-800 pb-4">
              <h3 className="text-2xl font-bold">تقرير شهر {viewingMonthly.month}</h3>
              <button onClick={() => setViewingMonthly(null)} className="p-2 hover:bg-zinc-800 rounded-lg">
                <X size={24} />
              </button>
            </header>
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-zinc-900 rounded-xl border border-zinc-800 text-center">
                <p className="text-xs text-zinc-500 mb-1">الجلسات</p>
                <p className="text-2xl font-bold">{viewingMonthly.totalSessions}</p>
              </div>
              <div className="p-4 bg-zinc-900 rounded-xl border border-zinc-800 text-center">
                <p className="text-xs text-zinc-500 mb-1">الرسائل</p>
                <p className="text-2xl font-bold text-emerald-500">{viewingMonthly.totalMessages.toLocaleString()}</p>
              </div>
              <div className="p-4 bg-zinc-900 rounded-xl border border-zinc-800 text-center">
                <p className="text-xs text-zinc-500 mb-1">الكومنتات</p>
                <p className="text-2xl font-bold text-blue-500">{viewingMonthly.totalComments.toLocaleString()}</p>
              </div>
            </div>
            <button onClick={() => downloadMonthlyPDF(viewingMonthly)} className="btn-primary w-full py-4">
              <Download size={20} />
              تحميل التقرير PDF
            </button>
          </div>
        </div>
      )}

      {/* Create Monthly Modal */}
      {isCreatingMonthly && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-lg space-y-6">
            <header className="flex justify-between items-center">
              <h3 className="text-xl font-bold">إنشاء تقرير شهري جديد</h3>
              <button onClick={() => setIsCreatingMonthly(false)} className="p-2 hover:bg-zinc-800 rounded-lg">
                <X size={20} />
              </button>
            </header>
            <div className="space-y-4">
              <p className="text-zinc-400 text-sm">اختر من البيانات المتاحة لتوليد تقرير رسمي:</p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-2">
                {monthlyReports.map(([month, data]) => (
                  <button 
                    key={month}
                    onClick={() => {
                      handleCreateMonthlyReport(month, data);
                      setIsCreatingMonthly(false);
                    }}
                    className="w-full p-4 bg-zinc-900 hover:bg-zinc-800 rounded-xl border border-zinc-800 text-right flex justify-between items-center group"
                  >
                    <div>
                      <p className="font-bold text-lg group-hover:text-emerald-500">{month}</p>
                      <p className="text-xs text-zinc-500">{data.sessions} جلسة - {data.msgs.toLocaleString()} رسالة</p>
                    </div>
                    <Plus size={20} className="text-zinc-700 group-hover:text-emerald-500" />
                  </button>
                ))}
                {monthlyReports.length === 0 && (
                  <p className="text-center py-8 text-zinc-600 italic">لا توجد بيانات كافية لتوليد تقارير</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {isCreatingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-4xl max-h-[90vh] overflow-y-auto space-y-8">
            <header className="flex justify-between items-center border-b border-zinc-800 pb-4">
              <h3 className="text-2xl font-bold">إنشاء تقرير يومي مجمع</h3>
              <button onClick={() => setIsCreatingReport(false)} className="p-2 hover:bg-zinc-800 rounded-lg">
                <X size={24} />
              </button>
            </header>

            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-400">اختر اليوم</label>
                <input 
                  type="date" 
                  value={reportDate}
                  onChange={e => setReportDate(e.target.value)}
                  className="input-field w-full"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(checklist).map(([key, value]) => (
                  <button 
                    key={key}
                    onClick={() => setChecklist({ ...checklist, [key]: !value })}
                    className={cn(
                      "flex items-center justify-between p-4 rounded-xl border transition-all text-right",
                      value ? "bg-emerald-600/10 border-emerald-500/30 text-emerald-500" : "bg-zinc-950 border-zinc-800 text-zinc-400"
                    )}
                  >
                    <span className="text-sm">
                      {key === 'posts' && 'بوستات'}
                      {key === 'reels' && 'ريلزات'}
                      {key === 'messages' && 'رسايل'}
                      {key === 'singles' && 'سناجل'}
                      {key === 'birthdays' && 'أعياد الميلاد'}
                      {key === 'filteredProblems' && 'المشاكل متفلترة'}
                      {key === 'wholesaleSheet' && 'شيت الجملة'}
                      {key === 'managementAccessSheet' && 'شيت رسايل الوصول للإدارة'}
                      {key === 'problemsSheet' && 'شيت المشاكل'}
                      {key === 'otherPagesMessages' && 'رسايل البيدجات الثانية'}
                      {key === 'otherPagesComments' && 'كومنتات البيدجات الثانية'}
                    </span>
                    {value ? <CheckCircle2 size={18} /> : <div className="w-4 h-4 rounded-full border-2 border-zinc-800" />}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-400">ملاحظات الإدارة</label>
                <textarea 
                  value={adminNotes}
                  onChange={e => setAdminNotes(e.target.value)}
                  className="input-field w-full h-32 resize-none"
                  placeholder="اكتب ملاحظاتك هنا..."
                />
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <button onClick={handleCreateDailyReport} className="btn-primary flex-1 py-3">
                <Save size={20} />
                حفظ التقرير
              </button>
              <button onClick={() => setIsCreatingReport(false)} className="btn-secondary px-8">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* View Report Modal */}
      {viewingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-4xl max-h-[90vh] overflow-y-auto space-y-8">
            <header className="flex justify-between items-center border-b border-zinc-800 pb-4">
              <h3 className="text-2xl font-bold">تقرير يوم {formatDateArabic(viewingReport.date)}</h3>
              <div className="flex gap-2">
                <button onClick={() => downloadPDF(viewingReport)} className="btn-secondary px-4 py-2">
                  <Download size={18} />
                  تحميل PDF
                </button>
                <button onClick={() => setViewingReport(null)} className="p-2 hover:bg-zinc-800 rounded-lg">
                  <X size={24} />
                </button>
              </div>
            </header>

            <div className="space-y-8">
              <section className="space-y-4">
                <h4 className="text-lg font-bold text-emerald-500 border-r-4 border-emerald-500 pr-3">ملخص أداء الموظفين</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(viewingReport.sessionIds || []).map(sid => {
                    const s = sessions.find(sess => sess.id === sid);
                    const emp = employees.find(e => e.id === s?.employeeId);
                    if (!s) return null;
                    const totalComments = (s.commentEntries || []).reduce((sum, c) => sum + c.total, 0);
                    const msgMinutes = s.actualResponseMinutes !== undefined
                      ? s.actualResponseMinutes
                      : (s.actualResponseEnd && s.actualResponseStart
                        ? differenceInMinutes(parseISO(s.actualResponseEnd), parseISO(s.actualResponseStart))
                        : 0);
                    const totalMsgs = Math.round((s.avgMessagesPerHour * msgMinutes) / 60);
                    
                    const shiftMinutes = (s.shiftHours || 8) * 60;
                    const breakMinutes = (s.breaks || []).reduce((sum, b) => {
                      if (!b.startTime || !b.endTime) return sum;
                      const bStart = parseISO(`${s.date}T${b.startTime}`);
                      const bEnd = parseISO(`${s.date}T${b.endTime}`);
                      const diff = differenceInMinutes(bEnd, bStart);
                      return sum + (isNaN(diff) ? 0 : diff);
                    }, 0);
                    const commentMinutes = s.commentWorkMinutes !== undefined
                      ? s.commentWorkMinutes
                      : (s.commentWorkEnd && s.commentWorkStart
                        ? (differenceInMinutes(parseISO(`${s.date}T${s.commentWorkEnd}`), parseISO(`${s.date}T${s.commentWorkStart}`)) || 0)
                        : 0);
                    const netMinutes = Math.max(0, shiftMinutes - breakMinutes - commentMinutes);
                    const speed = netMinutes > 0 ? (totalMsgs / netMinutes).toFixed(2) : '0';

                    return (
                      <div key={sid} className="p-4 bg-zinc-900 rounded-xl border border-zinc-800">
                        <p className="font-bold text-lg mb-2">{emp?.name}</p>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <p className="text-zinc-500">الرسائل: <span className="text-zinc-100">{totalMsgs}</span></p>
                          <p className="text-zinc-500">الكومنتات: <span className="text-zinc-100">{totalComments}</span></p>
                          <p className="text-zinc-500">السرعة: <span className="text-zinc-100">{speed}/د</span></p>
                          <p className="text-zinc-500">الصافي: <span className="text-zinc-100">{(netMinutes / 60).toFixed(1)} س</span></p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-4">
                <h4 className="text-lg font-bold text-blue-500 border-r-4 border-blue-500 pr-3">المهام الإدارية</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(viewingReport.adminChecklist).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between p-3 bg-zinc-900 rounded-lg border border-zinc-800">
                      <span className="text-sm text-zinc-400">
                        {key === 'posts' && 'بوستات'}
                        {key === 'reels' && 'ريلزات'}
                        {key === 'messages' && 'رسايل'}
                        {key === 'singles' && 'سناجل'}
                        {key === 'birthdays' && 'أعياد الميلاد'}
                        {key === 'filteredProblems' && 'المشاكل متفلترة'}
                        {key === 'wholesaleSheet' && 'شيت الجملة'}
                        {key === 'managementAccessSheet' && 'شيت رسايل الوصول للإدارة'}
                        {key === 'problemsSheet' && 'شيت المشاكل'}
                        {key === 'otherPagesMessages' && 'رسايل البيدجات الثانية'}
                        {key === 'otherPagesComments' && 'كومنتات البيدجات الثانية'}
                      </span>
                      {value ? <CheckCircle2 className="text-emerald-500" size={18} /> : <X className="text-red-500" size={18} />}
                    </div>
                  ))}
                </div>
              </section>

              {viewingReport.adminNotes && (
                <section className="space-y-4">
                  <h4 className="text-lg font-bold text-orange-500 border-r-4 border-orange-500 pr-3">ملاحظات الإدارة</h4>
                  <div className="p-4 bg-zinc-900 rounded-xl border border-zinc-800 whitespace-pre-wrap text-zinc-300">
                    {viewingReport.adminNotes}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
      {viewingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-2xl space-y-6">
            <header className="flex justify-between items-center border-b border-zinc-800 pb-4">
              <h3 className="text-2xl font-bold">تفاصيل الجلسة</h3>
              <button onClick={() => setViewingSession(null)} className="p-2 hover:bg-zinc-800 rounded-lg">
                <X size={24} />
              </button>
            </header>
            
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-1">
                <p className="text-xs text-zinc-500">الموظف</p>
                <p className="text-lg font-bold">{employees.find(e => e.id === viewingSession.employeeId)?.name}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-zinc-500">التاريخ</p>
                <p className="text-lg font-bold">{viewingSession.date}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-zinc-500">مدة الشفت</p>
                <p className="font-medium">{viewingSession.shiftHours || 8} ساعات</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-zinc-500">وقت الرد الفعلي (دقائق)</p>
                <p className="font-medium">
                  {viewingSession.actualResponseMinutes !== undefined
                    ? `${viewingSession.actualResponseMinutes} دقيقة`
                    : (viewingSession.actualResponseStart && viewingSession.actualResponseEnd
                      ? `${format(parseISO(viewingSession.actualResponseStart), 'HH:mm')} - ${format(parseISO(viewingSession.actualResponseEnd), 'HH:mm')}`
                      : 'غير محدد')}
                </p>
              </div>
            </div>

            <div className="pt-4 flex gap-4">
              <button 
                onClick={() => {
                  setEditingSession(viewingSession);
                  setViewingSession(null);
                  setIsEditModalOpen(true);
                }}
                className="btn-primary flex-1"
              >
                <Edit2 size={20} />
                تعديل البيانات
              </button>
              <button onClick={() => setViewingSession(null)} className="btn-secondary px-8">إغلاق</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Session Modal */}
      {isEditModalOpen && editingSession && (
        <EditSessionModal 
          session={editingSession} 
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingSession(null);
          }}
          onSave={(updated) => {
            addSession(updated);
            setIsEditModalOpen(false);
            setEditingSession(null);
          }}
        />
      )}

      {/* Confirmation Modal */}
      {deleteConfirmation && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-sm space-y-6 text-center">
            <div className="w-16 h-16 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mx-auto">
              <Trash2 size={32} />
            </div>
            <div>
              <h3 className="text-xl font-bold">تأكيد الحذف</h3>
              <p className="text-zinc-500 mt-2">هل أنت متأكد من حذف هذا العنصر؟ لا يمكن التراجع عن هذا الإجراء.</p>
            </div>
            <div className="flex gap-3">
              <button 
                onClick={confirmDelete}
                className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors"
              >
                حذف نهائي
              </button>
              <button 
                onClick={() => setDeleteConfirmation(null)}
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

function EditSessionModal({ session, onClose, onSave }: { session: WorkSession, onClose: () => void, onSave: (s: WorkSession) => void }) {
  const [data, setData] = useState(session);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
      <div className="dark-card w-full max-w-2xl space-y-8">
        <header className="flex justify-between items-center border-b border-zinc-800 pb-4">
          <h3 className="text-2xl font-bold">تعديل بيانات الجلسة</h3>
          <button onClick={onClose} className="p-2 hover:bg-zinc-800 rounded-lg">
            <X size={24} />
          </button>
        </header>

        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-sm text-zinc-500">مدة الشفت (ساعات)</label>
            <input type="number" min="1" max="24" value={data.shiftHours || 8} onChange={e => setData({...data, shiftHours: parseInt(e.target.value) || 8})} className="input-field w-full" />
          </div>
          <div className="space-y-2">
            <label className="text-sm text-zinc-500">وقت الرد الفعلي (دقائق)</label>
            <input type="number" min="0" value={data.actualResponseMinutes ?? ''} onChange={e => setData({...data, actualResponseMinutes: parseInt(e.target.value) || 0})} className="input-field w-full" />
          </div>
          <div className="space-y-2">
            <label className="text-sm text-zinc-500">وقت الكومنتات (دقائق)</label>
            <input type="number" min="0" value={data.commentWorkMinutes ?? ''} onChange={e => setData({...data, commentWorkMinutes: parseInt(e.target.value) || 0})} className="input-field w-full" />
          </div>
          <div className="space-y-2">
            <label className="text-sm text-zinc-500">متوسط الرسائل/ساعة</label>
            <input type="number" value={data.avgMessagesPerHour || 0} onChange={e => setData({...data, avgMessagesPerHour: parseInt(e.target.value) || 0})} className="input-field w-full" />
          </div>
        </div>

        <div className="flex gap-4 pt-4">
          <button onClick={() => onSave(data)} className="btn-primary flex-1 py-3">حفظ التعديلات</button>
          <button onClick={onClose} className="btn-secondary px-8">إلغاء</button>
        </div>
      </div>
    </div>
  );
}
