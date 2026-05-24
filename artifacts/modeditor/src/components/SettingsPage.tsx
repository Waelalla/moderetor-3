import React, { useState, useRef } from 'react';
import { Trash2, Download, Upload, AlertTriangle, Calendar, RefreshCw, ShieldAlert, FileJson, Building2, Image as ImageIcon, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { format } from 'date-fns';
import { cn } from '../utils';

export default function SettingsPage() {
  const {
    settings, employees, sessions, reports, monthlyReports,
    assignments, taskTemplates, mistakes,
    saveSettings, addEmployee, addSession, addReport, addMonthlyReport,
    addAssignment, addTaskTemplate, addMistake, clearAllData, wipeDateData,
    refresh,
  } = useData();
  const [wipeDate, setWipeDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [resetConfirm, setResetConfirm] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const handleUpdateSettings = async (updates: Partial<typeof settings>) => {
    const newSettings = { ...settings, ...updates };
    await saveSettings(newSettings);
  };

  const handleExport = async () => {
    try {
      const backup = {
        version: '2.0',
        exported_at: new Date().toISOString(),
        data: {
          company_settings: settings,
          employees_list: employees,
          work_sessions_list: sessions,
          daily_reports_archive: reports,
          monthly_reports_archive: monthlyReports,
          task_assignments_list: assignments,
          task_templates: taskTemplates,
          mistakes_list: mistakes,
        },
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Backup_${format(new Date(), 'dd_MM_yyyy')}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      alert('تم تصدير النسخة الاحتياطية بنجاح ✅');
    } catch {
      alert('فشل التصدير');
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirm('سيتم حذف جميع البيانات الحالية واستبدالها بملف النسخة الاحتياطية. هل أنت متأكد؟')) {
      e.target.value = '';
      return;
    }
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      // Support both old format (top-level string keys) and new format (v2.0 with data wrapper)
      let raw: Record<string, unknown>;
      if (parsed.version === '2.0' && parsed.data) {
        raw = parsed.data as Record<string, unknown>;
      } else {
        // Old format: values are JSON strings
        raw = {};
        for (const [k, v] of Object.entries(parsed)) {
          try { raw[k] = typeof v === 'string' ? JSON.parse(v) : v; } catch { raw[k] = v; }
        }
      }

      const parseList = (val: unknown): unknown[] => Array.isArray(val) ? val : [];

      const empList = parseList(raw.employees_list);
      const sessList = parseList(raw.work_sessions_list);
      const reportList = parseList(raw.daily_reports_archive);
      const monthlyList = parseList(raw.monthly_reports_archive);
      const assignList = parseList(raw.task_assignments_list);
      const templateList = parseList(raw.task_templates);
      const mistakeList = parseList(raw.mistakes_list);
      const newSettings = raw.company_settings && typeof raw.company_settings === 'object' ? raw.company_settings as typeof settings : null;

      // Clear all existing data
      await clearAllData();

      // Restore settings
      if (newSettings) await saveSettings({ ...settings, ...newSettings });

      // Restore all collections
      for (const item of empList) await addEmployee(item as any);
      for (const item of sessList) await addSession(item as any);
      for (const item of reportList) await addReport(item as any);
      for (const item of monthlyList) await addMonthlyReport(item as any);
      for (const item of assignList) await addAssignment(item as any);
      for (const item of templateList) await addTaskTemplate(item as any);
      for (const item of mistakeList) await addMistake(item as any);

      await refresh();

      const total = empList.length + sessList.length + reportList.length + monthlyList.length + assignList.length + templateList.length + mistakeList.length;
      alert(`تم الاستيراد بنجاح ✅\nالموظفون: ${empList.length} | الجلسات: ${sessList.length} | التقارير اليومية: ${reportList.length} | التقارير الشهرية: ${monthlyList.length} | المهام: ${assignList.length} | الأخطاء: ${mistakeList.length}\nإجمالي السجلات: ${total}`);
    } catch (err: any) {
      alert('فشل الاستيراد: ' + (err?.message ?? 'خطأ غير معروف'));
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleFactoryReset = async () => {
    if (resetConfirm === 'حذف' || resetConfirm === 'CONFIRM') {
      await clearAllData();
      alert('تم مسح جميع البيانات بنجاح');
      setShowResetModal(false);
    } else {
      alert('يرجى كتابة كلمة التأكيد بشكل صحيح');
    }
  };

  const handleWipeDate = async () => {
    if (confirm(`هل أنت متأكد من حذف جميع سجلات يوم ${wipeDate}؟ لا يمكن التراجع عن هذا الإجراء.`)) {
      await wipeDateData(wipeDate);
      alert('تم حذف سجلات اليوم المختار بنجاح');
    }
  };

  const handleUpdateFactor = async (val: string) => {
    const factor = parseFloat(val) || 1;
    await saveSettings({ ...settings, commentToMessageFactor: factor });
  };

  const handleUpdateCommentTarget = async (val: string) => {
    const target = parseFloat(val) || 3;
    await saveSettings({ ...settings, commentsPerMinuteTarget: target });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      handleUpdateSettings({ logo: base64 });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-8 pb-20">
      <header>
        <h2 className="text-3xl font-bold">إدارة البيانات والنسخ الاحتياطي</h2>
        <p className="text-zinc-500 mt-2">صمام الأمان للنظام: النسخ الاحتياطي، الاستعادة، وتنظيف البيانات</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Company Profile */}
        <div className="lg:col-span-2">
          <div className="dark-card border-blue-500/20 bg-blue-500/5">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-blue-500/10 rounded-lg text-blue-500">
                <Building2 size={24} />
              </div>
              <h3 className="text-xl font-bold">ملف الشركة</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-400">اسم الشركة</label>
                <input 
                  type="text" 
                  value={settings.name || ''}
                  onChange={(e) => handleUpdateSettings({ name: e.target.value })}
                  className="input-field w-full" 
                  placeholder="أدخل اسم الشركة"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-400">اسم المدير المسئول</label>
                <input 
                  type="text" 
                  value={settings.managerName || ''}
                  onChange={(e) => handleUpdateSettings({ managerName: e.target.value })}
                  className="input-field w-full" 
                  placeholder="أدخل اسم المدير"
                />
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="text-sm font-medium text-zinc-400">شعار الشركة (Logo)</label>
                <div className="flex gap-4 items-center">
                  <label className="flex-1 flex items-center justify-center gap-2 p-4 bg-zinc-900/50 border-2 border-dashed border-zinc-800 rounded-2xl cursor-pointer hover:border-blue-500/50 transition-all group">
                    <Upload className="text-zinc-500 group-hover:text-blue-500" size={24} />
                    <div className="text-right">
                      <p className="text-sm font-bold">اضغط لرفع صورة الشعار</p>
                      <p className="text-[10px] text-zinc-500">PNG, JPG (يفضل خلفية شفافة)</p>
                    </div>
                    <input 
                      type="file" 
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden" 
                    />
                  </label>
                  {settings.logo && (
                    <div className="relative group">
                      <div className="w-20 h-20 rounded-2xl bg-white p-2 flex items-center justify-center overflow-hidden border border-zinc-800 shadow-xl">
                        <img src={settings.logo} alt="Preview" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                      </div>
                      <button 
                        onClick={() => handleUpdateSettings({ logo: '' })}
                        className="absolute -top-2 -right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Productivity Settings */}
        <div className="lg:col-span-2">
          <div className="dark-card border-emerald-500/20 bg-emerald-500/5">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-emerald-500/10 rounded-lg text-emerald-500">
                <RefreshCw size={24} />
              </div>
              <h3 className="text-xl font-bold">إعدادات الإنتاجية والعدالة</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <h4 className="font-bold mb-2">مستهدف الرسائل (التارجت المزدوج)</h4>
                <p className="text-sm text-zinc-500 mb-4">
                  يستخدم هذا النظام لتحديد حجم العمل المتوقع وسرعة الأداء المطلوبة.
                </p>
                <div className="space-y-6">
                  <div className="flex items-center justify-between p-4 bg-black/20 rounded-2xl border border-zinc-800">
                    <div>
                      <h5 className="font-bold text-sm">تفعيل التارجت اليدوي</h5>
                      <p className="text-[10px] text-zinc-500">عند التفعيل، سيتم استخدام رقم ثابت كهدف للرسائل بدلاً من الحساب التلقائي بناءً على الساعات.</p>
                    </div>
                    <button 
                      onClick={() => handleUpdateSettings({ useManualMessageTarget: !settings.useManualMessageTarget })}
                      className={cn(
                        "w-12 h-6 rounded-full transition-all relative",
                        settings.useManualMessageTarget ? "bg-emerald-600" : "bg-zinc-700"
                      )}
                    >
                      <div className={cn(
                        "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                        settings.useManualMessageTarget ? "right-1" : "right-7"
                      )} />
                    </button>
                  </div>

                  {settings.useManualMessageTarget ? (
                    <div className="space-y-1">
                      <label className="text-[10px] text-zinc-500 uppercase">التارجت اليدوي الثابت (Total Target)</label>
                      <input 
                        type="number" 
                        value={settings.manualMessageTarget || 1000}
                        onChange={(e) => handleUpdateSettings({ manualMessageTarget: parseInt(e.target.value) || 0 })}
                        className="input-field w-full text-center font-bold text-xl border-emerald-500/30"
                        min="1"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <div className="flex-1 space-y-1">
                        <label className="text-[10px] text-zinc-500 uppercase">متوسط الساعة (Avg/hr)</label>
                        <input 
                          type="number" 
                          value={settings.avgMessagesPerHourTarget || 200}
                          onChange={(e) => handleUpdateSettings({ avgMessagesPerHourTarget: parseInt(e.target.value) || 0 })}
                          className="input-field w-full text-center font-bold"
                          min="1"
                        />
                      </div>
                      <div className="flex-1 space-y-1">
                        <label className="text-[10px] text-zinc-500 uppercase">السرعة المتوقعة (Speed/min)</label>
                        <input 
                          type="number" 
                          value={settings.expectedMessagesPerMinute || 4}
                          onChange={(e) => handleUpdateSettings({ expectedMessagesPerMinute: parseFloat(e.target.value) || 0 })}
                          className="input-field w-full text-center font-bold"
                          step="0.1"
                          min="0.1"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="p-6 bg-black/40 rounded-3xl border border-emerald-500/10">
                <h5 className="text-xs font-bold text-emerald-500 uppercase tracking-widest mb-4">كيفية الحساب</h5>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">التارجت المطلوب</span>
                    <span className="font-bold">
                      {settings.useManualMessageTarget 
                        ? settings.manualMessageTarget 
                        : `ساعات العمل × ${settings.avgMessagesPerHourTarget}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">الفاعلية</span>
                    <span className="font-bold">(المنجز / التارجت) × 100</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">مؤشر الجودة</span>
                    <span className="font-bold text-emerald-500">أخضر إذا كانت السرعة {'>'} {settings.expectedMessagesPerMinute}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-12 pt-12 border-t border-zinc-800/50">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div>
                  <h4 className="font-bold mb-2">معامل تحويل الكومنتات إلى رسائل</h4>
                  <p className="text-sm text-zinc-500 mb-4">
                    هذا المعامل يستخدم لمقارنة مجهود موظف الكومنتات بموظف الرسائل في لوحة المتصدرين.
                  </p>
                  <div className="flex items-center gap-4">
                    <input 
                      type="number" 
                      value={settings.commentToMessageFactor}
                      onChange={(e) => handleUpdateFactor(e.target.value)}
                      className="input-field w-32 text-center text-xl font-bold"
                      step="0.1"
                      min="0.1"
                    />
                    <span className="text-zinc-400">رسالة لكل كومنت</span>
                  </div>
                </div>
                
                <div className="p-6 bg-black/40 rounded-3xl border border-zinc-800">
                  <h5 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-4">مثال توضيحي</h5>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">موظف (أ): 100 رسالة</span>
                      <span className="font-bold">100 وحدة</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">موظف (ب): 50 كومنت × {settings.commentToMessageFactor}</span>
                      <span className="font-bold">{50 * settings.commentToMessageFactor} وحدة</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-12 pt-12 border-t border-zinc-800/50">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div>
                  <h4 className="font-bold mb-2">مستهدف الكومنتات (تارجت الدقيقة)</h4>
                  <p className="text-sm text-zinc-500 mb-4">
                    يستخدم هذا الرقم لحساب "فاعلية" الموظف في قسم الكومنتات.
                    <br />
                    المعادلة: (عدد الكومنتات المنجزة / (وقت العمل بالدقائق × التارجت))
                  </p>
                  <div className="flex items-center gap-4">
                    <input 
                      type="number" 
                      value={settings.commentsPerMinuteTarget}
                      onChange={(e) => handleUpdateCommentTarget(e.target.value)}
                      className="input-field w-32 text-center text-xl font-bold border-blue-500/30"
                      step="1"
                      min="1"
                    />
                    <span className="text-zinc-400">كومنت / دقيقة</span>
                  </div>
                </div>

                <div className="p-6 bg-blue-500/5 rounded-3xl border border-blue-500/10">
                  <h5 className="text-xs font-bold text-blue-500 uppercase tracking-widest mb-4">مثال حساب الفاعلية</h5>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">وقت العمل المسجل</span>
                      <span className="font-bold">60 دقيقة</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">المستهدف ({settings.commentsPerMinuteTarget} × 60)</span>
                      <span className="font-bold">{settings.commentsPerMinuteTarget * 60} كومنت</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">المنجز فعلياً</span>
                      <span className="font-bold">90 كومنت</span>
                    </div>
                    <div className="pt-2 border-t border-zinc-800 flex justify-between text-blue-500 font-bold">
                      <span>نسبة الفاعلية</span>
                      <span>{Math.round((90 / (60 * settings.commentsPerMinuteTarget)) * 100)}%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mistake Deduction Settings */}
        <div className="lg:col-span-2">
          <div className="dark-card border-red-500/20 bg-red-500/5">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-red-500/10 rounded-lg text-red-500">
                <ShieldAlert size={24} />
              </div>
              <h3 className="text-xl font-bold">إعدادات خصومات الأخطاء (QC)</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 bg-black/40 rounded-3xl border border-blue-500/10">
                <h4 className="text-blue-500 font-bold mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 bg-blue-500 rounded-full" />
                  عادي (Normal)
                </h4>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-500 uppercase">نسبة الخصم (%)</label>
                    <input 
                      type="number" 
                      value={settings.normalMistakeDeduction}
                      onChange={(e) => handleUpdateSettings({ normalMistakeDeduction: parseInt(e.target.value) || 0 })}
                      className="input-field w-full text-center font-bold text-xl border-blue-500/30"
                      min="0"
                    />
                  </div>
                  <p className="text-[10px] text-zinc-500 italic">مثال: خطأ إملائي أو نسيان إيموجي</p>
                </div>
              </div>

              <div className="p-6 bg-black/40 rounded-3xl border border-yellow-500/10">
                <h4 className="text-yellow-500 font-bold mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 bg-yellow-500 rounded-full" />
                  متوسط (Average)
                </h4>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-500 uppercase">نسبة الخصم (%)</label>
                    <input 
                      type="number" 
                      value={settings.averageMistakeDeduction}
                      onChange={(e) => handleUpdateSettings({ averageMistakeDeduction: parseInt(e.target.value) || 0 })}
                      className="input-field w-full text-center font-bold text-xl border-yellow-500/30"
                      min="0"
                    />
                  </div>
                  <p className="text-[10px] text-zinc-500 italic">مثال: رد بمعلومة غير دقيقة</p>
                </div>
              </div>

              <div className="p-6 bg-black/40 rounded-3xl border border-red-500/10">
                <h4 className="text-red-500 font-bold mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 bg-red-500 rounded-full" />
                  خطر (Critical)
                </h4>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] text-zinc-500 uppercase">نسبة الخصم (%)</label>
                    <input 
                      type="number" 
                      value={settings.criticalMistakeDeduction}
                      onChange={(e) => handleUpdateSettings({ criticalMistakeDeduction: parseInt(e.target.value) || 0 })}
                      className="input-field w-full text-center font-bold text-xl border-red-500/30"
                      min="0"
                    />
                  </div>
                  <p className="text-[10px] text-zinc-500 italic">مثال: تطاول على عميل أو خسارة أوردر</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Backup Section */}
        <div className="space-y-6">
          <div className="dark-card border-zinc-800/50">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-blue-500/10 rounded-lg text-blue-500">
                <FileJson size={24} />
              </div>
              <h3 className="text-xl font-bold">النسخ الاحتياطي والاستعادة</h3>
            </div>
            
            <div className="space-y-4">
              <div className="p-4 bg-zinc-900/50 rounded-2xl border border-zinc-800">
                <h4 className="font-bold mb-2">تصدير نسخة احتياطية</h4>
                <p className="text-xs text-zinc-500 mb-4">قم بتحميل ملف يحتوي على جميع بيانات الموظفين، الأرشيف، والمهام للحتفاظ بها خارج البرنامج.</p>
                <button onClick={handleExport} className="btn-secondary w-full justify-center gap-2 py-3">
                  <Download size={18} />
                  تصدير ملف JSON
                </button>
              </div>

              <div className="p-4 bg-zinc-900/50 rounded-2xl border border-zinc-800">
                <h4 className="font-bold mb-2">استيراد نسخة احتياطية</h4>
                <p className="text-xs text-zinc-500 mb-4">رفع ملف نسخة احتياطية سابق لاستعادة البيانات على هذا الجهاز.</p>
                <label className="btn-secondary w-full justify-center gap-2 py-3 cursor-pointer">
                  <Upload size={18} />
                  اختيار ملف واستعادة
                  <input type="file" accept=".json" onChange={handleImport} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Danger Zone */}
        <div className="space-y-6">
          <div className="dark-card border-red-500/20 bg-red-500/5">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-red-500/10 rounded-lg text-red-500">
                <ShieldAlert size={24} />
              </div>
              <h3 className="text-xl font-bold text-red-500">منطقة الخطر</h3>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-black/40 rounded-2xl border border-red-500/20">
                <h4 className="font-bold mb-2 text-red-400">حذف سجلات يوم محدد</h4>
                <p className="text-xs text-zinc-500 mb-4">سيتم حذف (الأرشيف، المهام، والجلسات) الخاصة بهذا التاريخ فقط.</p>
                <div className="flex gap-2">
                  <input 
                    type="date" 
                    value={wipeDate}
                    onChange={(e) => setWipeDate(e.target.value)}
                    className="input-field flex-1"
                  />
                  <button onClick={handleWipeDate} className="p-3 bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white rounded-xl transition-all">
                    <Trash2 size={20} />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-black/40 rounded-2xl border border-red-500/20">
                <h4 className="font-bold mb-2 text-red-400">ضبط المصنع (حذف شامل)</h4>
                <p className="text-xs text-zinc-500 mb-4">تحذير: هذا الإجراء سيقوم بمسح كل شيء نهائياً من البرنامج.</p>
                <button onClick={() => setShowResetModal(true)} className="btn-primary bg-red-600 hover:bg-red-700 w-full justify-center gap-2 py-3">
                  <AlertTriangle size={18} />
                  حذف جميع البيانات نهائياً
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Factory Reset Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="dark-card w-full max-w-md space-y-6 text-center border-red-500/50">
            <div className="w-20 h-20 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle size={40} />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-red-500">تأكيد الحذف الشامل</h3>
              <p className="text-zinc-400 mt-2">أنت على وشك مسح جميع بيانات التطبيق. لتأكيد هذا الإجراء الخطير، يرجى كتابة كلمة <span className="text-white font-bold">"حذف"</span> في الحقل أدناه:</p>
            </div>
            <input 
              type="text" 
              value={resetConfirm}
              onChange={(e) => setResetConfirm(e.target.value)}
              placeholder="اكتب كلمة حذف هنا"
              className="input-field w-full text-center text-lg border-red-500/30 focus:border-red-500"
            />
            <div className="flex gap-3">
              <button onClick={handleFactoryReset} className="flex-1 py-4 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-bold transition-all">
                تأكيد الحذف النهائي
              </button>
              <button onClick={() => { setShowResetModal(false); setResetConfirm(''); }} className="flex-1 py-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-2xl font-bold transition-all">
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
