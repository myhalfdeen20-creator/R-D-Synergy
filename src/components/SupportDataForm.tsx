import React, { useState, useMemo } from 'react';
import { Project } from '../types';
import { extractPICs, EmployeeSupportData, MonthData, MONTHS, KaizenEntry, SLAEntry } from '../utils';
import { Plus, Trash } from 'lucide-react';

interface SupportDataFormProps {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  onUpdate: (emp: string, month: string, data: MonthData) => void;
}

export function SupportDataForm({ projects, manualKPIs, onUpdate }: SupportDataFormProps) {
  const employees = useMemo(() => {
    const allPICs = new Set<string>();
    projects.forEach(p => {
      extractPICs(p.pic).forEach(individualPic => allPICs.add(individualPic));
    });
    return Array.from(allPICs).sort();
  }, [projects]);

  const [selectedEmployee, setSelectedEmployee] = useState(employees[0] || '');
  const [selectedMonth, setSelectedMonth] = useState(MONTHS[0]);

  const currentData: MonthData = manualKPIs[selectedEmployee]?.[selectedMonth] || {
    kaizenEntries: [],
    slaEntries: [],
    docScore: 0
  };

  const handleChange = (field: keyof MonthData, value: any) => {
    onUpdate(selectedEmployee, selectedMonth, {
      ...currentData,
      [field]: value
    });
  };

  return (
    <div className="flex-1 p-4 md:p-6 overflow-auto bg-slate-50">
      <div className="max-w-4xl mx-auto space-y-6">
        
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-800">Support Data Input</h2>
              <p className="text-sm text-slate-500 mt-1">Input monthly KPI data outside of project system.</p>
            </div>
            <div className="flex items-center gap-4">
              <select 
                value={selectedEmployee}
                onChange={(e) => setSelectedEmployee(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 bg-slate-50 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              >
                {employees.map(emp => (
                  <option key={emp} value={emp}>{emp}</option>
                ))}
              </select>
              <select 
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 bg-slate-50 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              >
                {MONTHS.map(month => (
                  <option key={month} value={month}>{month}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            
            {/* Kaizen Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-700">Improvement Level (Kaizen)</h3>
                <button 
                  onClick={() => {
                    const newEntries = [...(currentData.kaizenEntries || []), { id: Date.now().toString(), desc: '', impact: '' }];
                    handleChange('kaizenEntries', newEntries);
                  }}
                  className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-1 rounded"
                >
                  <Plus className="w-3 h-3" /> Add Kaizen
                </button>
              </div>
              {(currentData.kaizenEntries || []).length === 0 ? (
                <p className="text-sm text-slate-500 italic">No kaizen recorded for {selectedMonth}.</p>
              ) : (
                <div className="space-y-4">
                  {(currentData.kaizenEntries || []).map((k, i) => (
                    <div key={k.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg relative">
                      <button 
                        onClick={() => handleChange('kaizenEntries', (currentData.kaizenEntries || []).filter(x => x.id !== k.id))}
                        className="absolute top-2 right-2 p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash className="w-4 h-4" />
                      </button>
                      <h4 className="text-xs font-bold text-slate-700 mb-2">Kaizen #{i + 1}</h4>
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">Description</label>
                          <textarea 
                            value={k.desc} 
                            onChange={(e) => {
                              const newEntries = [...(currentData.kaizenEntries || [])];
                              newEntries[i].desc = e.target.value;
                              handleChange('kaizenEntries', newEntries);
                            }}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                            rows={2}
                            placeholder="What was the kaizen..."
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">Impact</label>
                          <textarea 
                            value={k.impact} 
                            onChange={(e) => {
                              const newEntries = [...(currentData.kaizenEntries || [])];
                              newEntries[i].impact = e.target.value;
                              handleChange('kaizenEntries', newEntries);
                            }}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                            rows={2}
                            placeholder="Impact of this kaizen..."
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SLA Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-700">SLA Tasks</h3>
                <button 
                  onClick={() => {
                    const newEntries = [...(currentData.slaEntries || []), { id: Date.now().toString(), desc: '' }];
                    handleChange('slaEntries', newEntries);
                  }}
                  className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-1 rounded"
                >
                  <Plus className="w-3 h-3" /> Add SLA Task
                </button>
              </div>
              {(currentData.slaEntries || []).length === 0 ? (
                <p className="text-sm text-slate-500 italic">No SLA tasks recorded for {selectedMonth}.</p>
              ) : (
                <div className="space-y-3">
                  {(currentData.slaEntries || []).map((sla, i) => (
                    <div key={sla.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-start gap-3">
                      <div className="flex-1">
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Task #{i + 1} Description</label>
                        <textarea 
                          value={sla.desc} 
                          onChange={(e) => {
                            const newEntries = [...(currentData.slaEntries || [])];
                            newEntries[i].desc = e.target.value;
                            handleChange('slaEntries', newEntries);
                          }}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                          rows={2}
                          placeholder="Task details..."
                        />
                      </div>
                      <button 
                        onClick={() => handleChange('slaEntries', (currentData.slaEntries || []).filter(x => x.id !== sla.id))}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded mt-5"
                      >
                        <Trash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Doc & Productivity Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-700">Documentation</h3>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Documentation Audit Score</label>
                <div className="flex items-center gap-2">
                  <input type="number" min="0" max="100" value={currentData.docScore} onChange={(e) => handleChange('docScore', parseInt(e.target.value) || 0)} className="w-24 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500" />
                  <span className="text-sm text-slate-500">/ 100</span>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-700">Productivity</h3>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Completed Projects (System Calculated)</label>
                <div className="flex items-center gap-2">
                  <div className="w-24 px-3 py-2 border border-slate-200 bg-slate-100 rounded-lg text-sm text-slate-700 font-bold flex items-center justify-center">
                    {useMemo(() => {
                      if (!selectedEmployee || !selectedMonth) return 0;
                      const mIdx = MONTHS.indexOf(selectedMonth) + 1;
                      const mStr = mIdx.toString().padStart(2, '0');
                      let empProjects = projects.filter(p => extractPICs(p.pic).includes(selectedEmployee));
                      empProjects = empProjects.filter(p => p.targetPenyelesaian.includes('-') && p.targetPenyelesaian.split('-')[1] === mStr);
                      return empProjects.filter(p => p.status === 'Completed' || p.status === 'Hold/Cancel').length;
                    }, [projects, selectedEmployee, selectedMonth])}
                  </div>
                  <span className="text-sm text-slate-500">(Target: 3)</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">This value is automatically calculated from the project tracker based on "Completed" or "Hold/Cancel" status in {selectedMonth}.</p>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
