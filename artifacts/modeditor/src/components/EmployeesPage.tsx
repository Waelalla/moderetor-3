import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, UserPlus, Clock, Coffee, ListTodo, Calendar, Download, FileText, X } from 'lucide-react';
import { Employee, TaskAssignment } from '../types';
import { useData } from '../context/DataContext';

interface EmployeesPageProps {
  onNavigateToArchive?: (term: string) => void;
  onNavigateToProfile?: (empId: string) => void;
}

export default function EmployeesPage({ onNavigateToArchive, onNavigateToProfile }: EmployeesPageProps) {
  const { employees, assignments, addEmployee, updateEmployee, deleteEmployee, deleteAssignment } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<string | null>(null);
  const [viewingHistory, setViewingHistory] = useState<Employee | null>(null);

  const [formData, setFormData] = useState<Omit<Employee, 'id'>>({
    name: '',
    joinDate: new Date().toISOString().split('T')[0],
    profilePic: '',
    baseShiftHours: 8,
    baseBreakMinutes: 60,
    baseBreakStart: '12:00',
    baseBreakEnd: '13:00',
    shiftStartTime: '09:00',
    shiftEndTime: '17:00',
  });

  const handleOpenModal = (emp?: Employee) => {
    if (emp) {
      setEditingEmployee(emp);
      setFormData({
        name: emp.name,
        joinDate: emp.joinDate || new Date().toISOString().split('T')[0],
        profilePic: emp.profilePic || '',
        baseShiftHours: emp.baseShiftHours || 8,
        baseBreakMinutes: emp.baseBreakMinutes,
        baseBreakStart: emp.baseBreakStart || '12:00',
        baseBreakEnd: emp.baseBreakEnd || '13:00',
        shiftStartTime: emp.shiftStartTime || '09:00',
        shiftEndTime: emp.shiftEndTime || '17:00',
      });
    } else {
      setEditingEmployee(null);
      setFormData({
        name: '',
        joinDate: new Date().toISOString().split('T')[0],
        profilePic: '',
        baseShiftHours: 8,
        baseBreakMinutes: 60,
        baseBreakStart: '12:00',
        baseBreakEnd: '13:00',
        shiftStartTime: '09:00',
        shiftEndTime: '17:00',
      });
    }
    setIsModalOpen(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, profilePic: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async () => {
    if (!formData.name) return alert('يرجى إدخال اسم الموظف');
    if (editingEmployee) {
      await updateEmployee({ ...formData, id: editingEmployee.id });
    } else {
      await addEmployee({ ...formData, id: Date.now().toString() });
    }
    setIsModalOpen(false);
  };

  const handleDelete = (id: string) => {
    setDeleteConfirmation(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmation) return;
    await deleteEmployee(deleteConfirmation);
    setDeleteConfirmation(null);
  };

  return (
    <div className="space-y-8">
      <header className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-bold">إدارة الموظفين</h2>
          <p className="text-zinc-500 mt-2">إضافة وتعديل بيانات فريق العمل</p>
        </div>
        <button onClick={() => handleOpenModal()} className="btn-primary">
          <UserPlus size={20} />
          إضافة موظف جديد
        </button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {employees.map((emp) => (
          <div key={emp.id} className="dark-card group hover:border-emerald-500/50 transition-all">
            <div className="flex justify-between items-start mb-6">
              {emp.profilePic ? (
                <img 
                  src={emp.profilePic} 
                  alt={emp.name} 
                  className="w-16 h-16 rounded-2xl object-cover border border-zinc-800"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-emerald-600/10 text-emerald-500 flex items-center justify-center font-bold text-2xl border border-zinc-800">
                  {emp.name.charAt(0)}
                </div>
              )}
              <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => handleOpenModal(emp)} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-zinc-100">
                  <Edit2 size={16} />
                </button>
                <button onClick={() => handleDelete(emp.id)} className="p-2 hover:bg-red-500/10 rounded-lg text-zinc-400 hover:text-red-500">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            
            <h3 className="text-xl font-bold mb-4">{emp.name}</h3>
            
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sm text-zinc-400">
                  <Clock size={16} className="text-zinc-600" />
                  <span>الشفت الأساسي: {emp.baseShiftHours || 8} ساعات</span>
                </div>
                <div className="flex items-center gap-3 text-sm text-zinc-400">
                  <Coffee size={16} className="text-zinc-600" />
                  <span>البريك: {emp.baseBreakStart || '12:00'} - {emp.baseBreakEnd || '13:00'} ({emp.baseBreakMinutes} د)</span>
                </div>
                <div className="flex items-center gap-3 text-sm text-zinc-400">
                  <Calendar size={16} className="text-zinc-600" />
                  <span>تاريخ الانضمام: {emp.joinDate || 'غير محدد'}</span>
                </div>
              </div>

            <div className="mt-6 pt-6 border-t border-zinc-800 flex flex-col gap-3">
              <button 
                onClick={() => onNavigateToProfile?.(emp.id)}
                className="w-full flex items-center justify-center gap-2 py-2 bg-emerald-600/10 hover:bg-emerald-600/20 rounded-xl text-sm font-bold text-emerald-500 transition-all border border-emerald-500/20"
              >
                <FileText size={16} />
                عرض البروفايل الكامل
              </button>
              <button 
                onClick={() => setViewingHistory(emp)}
                className="w-full flex items-center justify-center gap-2 py-2 bg-zinc-900 hover:bg-zinc-800 rounded-xl text-sm font-medium text-zinc-300 transition-all border border-zinc-800"
              >
                <ListTodo size={16} className="text-blue-500" />
                سجل توزيع المهام
              </button>
              <button 
                onClick={() => onNavigateToArchive?.(emp.name)}
                className="text-sm font-medium text-zinc-500 hover:text-emerald-500 transition-colors text-center"
              >
                عرض سجل الجلسات ←
              </button>
            </div>
          </div>
        ))}

        {employees.length === 0 && (
          <div className="col-span-full py-20 text-center dark-card border-dashed">
            <UserPlus size={48} className="mx-auto text-zinc-800 mb-4" />
            <p className="text-zinc-500">لا يوجد موظفين مسجلين حالياً</p>
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="dark-card w-full max-w-md space-y-6">
            <h3 className="text-2xl font-bold">{editingEmployee ? 'تعديل موظف' : 'إضافة موظف جديد'}</h3>
            
            <div className="space-y-4">
              <div className="flex justify-center mb-6">
                <div className="relative group">
                  {formData.profilePic ? (
                    <img 
                      src={formData.profilePic} 
                      alt="Profile" 
                      className="w-24 h-24 rounded-3xl object-cover border-2 border-emerald-500/50"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-3xl bg-zinc-900 border-2 border-dashed border-zinc-800 flex flex-col items-center justify-center text-zinc-500 group-hover:border-emerald-500/50 transition-all">
                      <UserPlus size={24} />
                      <span className="text-[10px] mt-1">صورة</span>
                    </div>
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
                <label className="text-sm font-medium text-zinc-400">اسم الموظف</label>
                <input 
                  type="text" 
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="input-field w-full" 
                  placeholder="أدخل الاسم بالكامل"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-400">تاريخ الانضمام</label>
                <input 
                  type="date" 
                  value={formData.joinDate}
                  onChange={(e) => setFormData({ ...formData, joinDate: e.target.value })}
                  className="input-field w-full" 
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-400">عدد ساعات الشفت الأساسي</label>
                <input 
                  type="number" 
                  value={formData.baseShiftHours}
                  onChange={(e) => setFormData({ ...formData, baseShiftHours: parseFloat(e.target.value) || 0 })}
                  className="input-field w-full" 
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">بداية البريك المعتاد</label>
                  <input 
                    type="time" 
                    value={formData.baseBreakStart}
                    onChange={(e) => setFormData({ ...formData, baseBreakStart: e.target.value })}
                    className="input-field w-full" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-zinc-400">نهاية البريك المعتاد</label>
                  <input 
                    type="time" 
                    value={formData.baseBreakEnd}
                    onChange={(e) => setFormData({ ...formData, baseBreakEnd: e.target.value })}
                    className="input-field w-full" 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-zinc-400">مدة البريك (بالدقائق)</label>
                <input 
                  type="number" 
                  value={formData.baseBreakMinutes}
                  onChange={(e) => setFormData({ ...formData, baseBreakMinutes: parseInt(e.target.value) || 0 })}
                  className="input-field w-full" 
                />
              </div>

              <div className="pt-2">
                <p className="text-xs font-semibold text-zinc-500 uppercase tracking-widest mb-3">توقيت الشفت (للحضور والانصراف)</p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-zinc-400">وقت بدء الشفت</label>
                    <input 
                      type="time" 
                      value={formData.shiftStartTime || '09:00'}
                      onChange={(e) => setFormData({ ...formData, shiftStartTime: e.target.value })}
                      className="input-field w-full" 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-zinc-400">وقت نهاية الشفت</label>
                    <input 
                      type="time" 
                      value={formData.shiftEndTime || '17:00'}
                      onChange={(e) => setFormData({ ...formData, shiftEndTime: e.target.value })}
                      className="input-field w-full" 
                    />
                  </div>
                </div>
                <p className="text-xs text-zinc-600 mt-2">التأخير أكثر من 15 دقيقة بعد وقت البدء = "متأخر". المغادرة قبل 10 دقائق من نهاية الشفت = "غادر مبكراً"</p>
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <button onClick={handleSave} className="btn-primary flex-1">حفظ</button>
              <button onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* Task History Modal */}
      {viewingHistory && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
          <div className="dark-card w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white">
                  {viewingHistory.name.charAt(0)}
                </div>
                <div>
                  <h3 className="text-xl font-bold">{viewingHistory.name}</h3>
                  <p className="text-xs text-zinc-500 uppercase tracking-widest">سجل توزيع المهام</p>
                </div>
              </div>
              <button onClick={() => setViewingHistory(null)} className="p-2 hover:bg-zinc-800 rounded-full text-zinc-500 transition-colors">
                <X size={24} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
              {assignments.filter(a => a.employeeId === viewingHistory.id).length > 0 ? (
                assignments
                  .filter(a => a.employeeId === viewingHistory.id)
                  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                  .map((a) => (
                    <div key={a.id} className="p-4 bg-zinc-950 rounded-2xl border border-zinc-800 hover:border-blue-500/30 transition-all group">
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex items-center gap-3">
                          <Calendar size={18} className="text-blue-500" />
                          <span className="font-bold text-zinc-100">{a.date}</span>
                        </div>
                        <div className="flex gap-2">
                          <button 
                            onClick={() => {
                              // Logic to re-download PDF could be added here if needed
                              alert('سيتم فتح ملف الـ PDF الخاص بهذا اليوم');
                            }}
                            className="p-2 bg-zinc-900 hover:bg-blue-500/10 rounded-lg text-zinc-500 hover:text-blue-500 transition-all"
                          >
                            <Download size={16} />
                          </button>
                          <button 
                            onClick={() => {
                              if (confirm('هل أنت متأكد من حذف هذا السجل؟')) {
                                deleteAssignment(a.id);
                              }
                            }}
                            className="p-2 bg-zinc-900 hover:bg-red-500/10 rounded-lg text-zinc-500 hover:text-red-500 transition-all"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {a.branches.map(b => (
                          <div key={b.name} className="px-3 py-1.5 bg-zinc-900 rounded-lg border border-zinc-800">
                            <p className="text-[10px] font-bold text-blue-500 mb-1">{b.name}</p>
                            <p className="text-[10px] text-zinc-400">{b.tasks.map(t => t.name).join(' - ')}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
              ) : (
                <div className="text-center py-20 bg-zinc-950/50 rounded-3xl border border-dashed border-zinc-800">
                  <FileText size={48} className="mx-auto text-zinc-800 mb-4" />
                  <p className="text-zinc-500">لا يوجد سجل مهام لهذا الموظف</p>
                </div>
              )}
            </div>
          </div>
        </div>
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
              <p className="text-zinc-500 mt-2">هل أنت متأكد من حذف هذا الموظف؟ لا يمكن التراجع عن هذا الإجراء.</p>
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
