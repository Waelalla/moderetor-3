import React, { useState, useMemo, useEffect } from 'react';
import { UserPlus, Calendar, CheckCircle2, Trash2, Download, Save, X, Plus, CheckSquare, Square, Clock, ListPlus, Settings2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Employee, TaskAssignment, formatDateArabic, TaskTemplate } from '../types';
import { useData } from '../context/DataContext';
import { format } from 'date-fns';
import { cn, safeHtml2Canvas } from '../utils';
import { jsPDF } from 'jspdf';

const BRANCHES = [
  'البيدج الأساسية',
  'فيصل',
  'دكرنس',
  'بنها',
  'ميت غمر',
  'المنصورة',
  'الزقازيق'
];

export default function TaskAssignmentPage() {
  const { employees, settings: company, taskTemplates, addTaskTemplate, deleteTaskTemplate, addAssignment } = useData();
  
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(employees[0]?.id || '');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [notes, setNotes] = useState('');
  const [showTaskEditor, setShowTaskEditor] = useState(false);
  const [newTaskName, setNewTaskName] = useState('');
  
  const [branchAssignments, setBranchAssignments] = useState(() => 
    BRANCHES.map(branch => ({
      name: branch,
      tasks: taskTemplates.map(task => ({ ...task, selected: false, hours: 0 }))
    }))
  );

  useEffect(() => {
    setBranchAssignments(prev => 
      BRANCHES.map(branch => {
        const existingBranch = prev.find(p => p.name === branch);
        return {
          name: branch,
          tasks: taskTemplates.map(template => {
            const existingTask = existingBranch?.tasks.find(t => t.id === template.id);
            return existingTask || { ...template, selected: false, hours: 0 };
          })
        };
      })
    );
  }, [taskTemplates]);

  const handleAddTaskType = async () => {
    if (!newTaskName.trim()) return;
    await addTaskTemplate(newTaskName.trim());
    setNewTaskName('');
  };

  const handleDeleteTaskType = async (id: string) => {
    if (confirm('هل أنت متأكد من حذف هذا النوع من المهام؟ سيتم حذفه من جميع الفروع.')) {
      await deleteTaskTemplate(id);
    }
  };

  const handleToggleTask = (branchIdx: number, taskIdx: number) => {
    const newAssignments = [...branchAssignments];
    newAssignments[branchIdx].tasks[taskIdx].selected = !newAssignments[branchIdx].tasks[taskIdx].selected;
    if (newAssignments[branchIdx].tasks[taskIdx].selected && newAssignments[branchIdx].tasks[taskIdx].hours === 0) {
      newAssignments[branchIdx].tasks[taskIdx].hours = 1;
    }
    setBranchAssignments(newAssignments);
  };

  const handleUpdateHours = (branchIdx: number, taskIdx: number, hours: number) => {
    const newAssignments = [...branchAssignments];
    newAssignments[branchIdx].tasks[taskIdx].hours = Math.max(0, hours);
    if (hours > 0) {
      newAssignments[branchIdx].tasks[taskIdx].selected = true;
    }
    setBranchAssignments(newAssignments);
  };

  const handleSelectAll = (branchIdx: number) => {
    const newAssignments = [...branchAssignments];
    const allSelected = newAssignments[branchIdx].tasks.every(t => t.selected);
    newAssignments[branchIdx].tasks.forEach(t => {
      t.selected = !allSelected;
      if (t.selected && t.hours === 0) t.hours = 1;
    });
    setBranchAssignments(newAssignments);
  };

  const handleClear = () => {
    if (confirm('هل أنت متأكد من مسح جميع الاختيارات؟')) {
      setBranchAssignments(BRANCHES.map(branch => ({
        name: branch,
        tasks: taskTemplates.map(task => ({ ...task, selected: false, hours: 0 }))
      })));
      setNotes('');
    }
  };

  const handleSave = async () => {
    if (!selectedEmployeeId) return alert('يرجى اختيار موظف');
    
    const selectedTasks = branchAssignments.some(b => b.tasks.some(t => t.selected));
    if (!selectedTasks) return alert('يرجى اختيار مهمة واحدة على الأقل');

    const newAssignment: TaskAssignment = {
      id: Date.now().toString(),
      employeeId: selectedEmployeeId,
      date,
      branches: branchAssignments.map(b => ({
        ...b,
        tasks: b.tasks.filter(t => t.selected)
      })).filter(b => b.tasks.length > 0),
      createdAt: new Date().toISOString(),
      notes: notes.trim() || undefined
    };

    await addAssignment(newAssignment);
    
    // Export PDF
    await downloadPDF(newAssignment);
    
    alert('تم اعتماد وتوزيع المهام بنجاح');
  };

  const downloadPDF = async (assignment: TaskAssignment) => {
    const emp = employees.find(e => e.id === assignment.employeeId);
    const container = document.getElementById(`assignment-pdf-template`);
    if (!container) return;

    container.style.display = 'block';
    
    try {
      const canvas = await safeHtml2Canvas(container);
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`tasks-${assignment.date}-${emp?.name}.pdf`);
    } catch (error) {
      console.error('PDF generation failed', error);
      alert('فشل إنشاء ملف PDF');
    } finally {
      container.style.display = 'none';
    }
  };

  const selectedEmployee = employees.find(e => e.id === selectedEmployeeId);

  return (
    <div className="space-y-8 pb-20">
      <header className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold">توزيع المهام اليومية</h2>
          <p className="text-zinc-500 mt-2">تنظيم وتوثيق مسؤوليات فريق العمل</p>
        </div>
        <div className="flex gap-4 items-end">
          <button 
            onClick={() => setShowTaskEditor(!showTaskEditor)}
            className={cn(
              "btn-secondary h-[42px]",
              showTaskEditor && "bg-emerald-500/10 border-emerald-500/50 text-emerald-500"
            )}
          >
            <Settings2 size={18} />
            إدارة أنواع المهام
          </button>
          <div className="space-y-1">
            <label className="text-[10px] text-zinc-500 uppercase mr-1">التاريخ</label>
            <input 
              type="date" 
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] text-zinc-500 uppercase mr-1">الموظف المسؤول</label>
            <select 
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="input-field min-w-[200px]"
            >
              <option value="">اختر موظف...</option>
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>{emp.name}</option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {showTaskEditor && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="dark-card border-emerald-500/20 bg-emerald-500/5 mb-8">
              <div className="flex items-center gap-3 mb-6">
                <ListPlus size={20} className="text-emerald-500" />
                <h3 className="text-lg font-bold">إضافة أنواع مهام جديدة</h3>
              </div>
              
              <div className="flex flex-wrap gap-3 mb-6">
                {taskTemplates.map(template => (
                  <div key={template.id} className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-sm">
                    <span>{template.name}</span>
                    {template.isCustom && (
                      <button 
                        onClick={() => handleDeleteTaskType(template.id)}
                        className="text-zinc-600 hover:text-red-500 transition-colors"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex gap-3 max-w-md">
                <input 
                  type="text" 
                  value={newTaskName}
                  onChange={(e) => setNewTaskName(e.target.value)}
                  placeholder="اسم المهمة الجديدة (مثلاً: جرد المخزن)"
                  className="input-field flex-1"
                  onKeyDown={(e) => e.key === 'Enter' && handleAddTaskType()}
                />
                <button onClick={handleAddTaskType} className="btn-primary py-2 px-6">
                  <Plus size={18} />
                  إضافة
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {branchAssignments.map((branch, bIdx) => (
          <div key={branch.name} className="dark-card border-zinc-800/50 hover:border-emerald-500/30 transition-all flex flex-col h-full">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold text-emerald-500">{branch.name}</h3>
              <button 
                onClick={() => handleSelectAll(bIdx)}
                className="text-[10px] font-bold text-zinc-500 hover:text-emerald-500 uppercase tracking-wider transition-colors"
              >
                {branch.tasks.every(t => t.selected) ? 'إلغاء الكل' : 'اختيار الكل'}
              </button>
            </div>

            <div className="space-y-4 flex-1">
              {branch.tasks.map((task, tIdx) => (
                <div key={task.id} className="space-y-2">
                  <button 
                    onClick={() => handleToggleTask(bIdx, tIdx)}
                    className={cn(
                      "w-full flex items-center justify-between p-3 rounded-xl border transition-all text-right",
                      task.selected ? "bg-emerald-600/10 border-emerald-500/30 text-emerald-500" : "bg-zinc-950 border-zinc-800 text-zinc-500"
                    )}
                  >
                    <span className="text-sm font-medium">{task.name}</span>
                    {task.selected ? <CheckSquare size={18} /> : <Square size={18} className="text-zinc-800" />}
                  </button>
                  
                  {task.selected && (
                    <div className="flex items-center gap-2 px-2 animate-in fade-in slide-in-from-top-1 duration-200">
                      <Clock size={14} className="text-zinc-600" />
                      <input 
                        type="number" 
                        value={task.hours}
                        onChange={(e) => handleUpdateHours(bIdx, tIdx, parseFloat(e.target.value) || 0)}
                        className="bg-transparent border-b border-zinc-800 text-xs w-12 text-center focus:border-emerald-500 outline-none"
                        step="0.5"
                      />
                      <span className="text-[10px] text-zinc-600">ساعة عمل</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="dark-card border-zinc-800/50">
        <div className="flex items-center gap-3 mb-4">
          <Save size={20} className="text-emerald-500" />
          <h3 className="text-lg font-bold">ملاحظات إضافية</h3>
        </div>
        <textarea 
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="أدخل أي ملاحظات أو تعليمات إضافية للموظف هنا..."
          className="input-field w-full min-h-[120px] resize-none py-4"
        />
      </div>

      <div className="flex justify-between items-center pt-8 border-t border-zinc-900">
        <button onClick={handleClear} className="btn-secondary text-red-500 hover:bg-red-500/10 border-red-500/20">
          <Trash2 size={20} />
          مسح الاختيارات
        </button>
        <button onClick={handleSave} className="btn-primary px-12 py-4 text-lg shadow-[0_0_20px_rgba(16,185,129,0.2)]">
          <Save size={24} />
          اعتماد وتصدير PDF
        </button>
      </div>

      {/* Hidden PDF Template */}
      <div id="assignment-pdf-template" className="fixed -left-[9999px] top-0 bg-white text-black p-10 w-[210mm] min-h-[297mm] font-sans" dir="rtl" style={{ display: 'none' }}>
        <div className="flex justify-between items-center pb-6 mb-8" style={{ borderBottom: '4px solid #059669' }}>
          <div>
            <h1 className="text-4xl font-bold mb-2" style={{ color: '#065f46' }}>{company.name}</h1>
            <p className="text-xl" style={{ color: '#52525b' }}>الموظف: {selectedEmployee?.name}</p>
          </div>
          {company.logo && <img src={company.logo} alt="Logo" className="h-24 object-contain" />}
          <div className="text-left">
            <p className="font-bold text-2xl" style={{ color: '#047857' }}>{formatDateArabic(date)}</p>
            <p style={{ color: '#a1a1aa' }}>توزيع المهام</p>
          </div>
        </div>

        <div className="space-y-8">
          <div className="p-6 rounded-2xl" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: '#1e293b' }}>المهام الموكلة إليك اليوم:</h3>
            
            <table className="w-full border-collapse text-right" style={{ border: '2px solid #e2e8f0' }}>
              <thead>
                <tr style={{ backgroundColor: '#059669', color: 'white' }}>
                  <th style={{ padding: '15px', border: '1px solid #e2e8f0' }}>الفرع / القسم</th>
                  <th style={{ padding: '15px', border: '1px solid #e2e8f0' }}>المهام المحددة</th>
                  <th style={{ padding: '15px', border: '1px solid #e2e8f0', textAlign: 'center' }}>الوقت المقدر</th>
                </tr>
              </thead>
              <tbody>
                {branchAssignments.map(branch => {
                  const selectedTasks = branch.tasks.filter(t => t.selected);
                  if (selectedTasks.length === 0) return null;
                  return (
                    <tr key={branch.name}>
                      <td style={{ padding: '15px', border: '1px solid #e2e8f0', fontWeight: 'bold' }}>{branch.name}</td>
                      <td style={{ padding: '15px', border: '1px solid #e2e8f0' }}>
                        {selectedTasks.map(t => t.name).join(' - ')}
                      </td>
                      <td style={{ padding: '15px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
                        {selectedTasks.reduce((sum, t) => sum + t.hours, 0)} ساعة
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {notes && (
            <div className="p-6 rounded-2xl" style={{ backgroundColor: '#fff7ed', border: '1px solid #ffedd5' }}>
              <h3 className="text-xl font-bold mb-4" style={{ color: '#9a3412' }}>ملاحظات وتوجيهات إضافية:</h3>
              <p className="text-lg leading-relaxed whitespace-pre-wrap" style={{ color: '#7c2d12' }}>{notes}</p>
            </div>
          )}

          <div className="p-8 rounded-3xl text-center mt-20" style={{ backgroundColor: '#ecfdf5', border: '2px dashed #10b981' }}>
            <p className="text-2xl font-bold mb-2" style={{ color: '#065f46' }}>بالتوفيق في العمل</p>
            <p className="text-lg" style={{ color: '#047857' }}>({company.managerName})</p>
          </div>
        </div>
      </div>
    </div>
  );
}
