import React, { useState, useMemo, useEffect } from 'react';
import { Project, SLA_STEPS } from '../types';
import { X, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { cn } from '../utils';

interface ProjectModalProps {
  project: Project | null;
  onClose: () => void;
  onUpdateProject?: (project: Project) => void;
  onDeleteProject?: (projectId: string) => void;
}

export function ProjectModal({ project, onClose, onUpdateProject, onDeleteProject }: ProjectModalProps) {
  const [actualDates, setActualDates] = useState<Record<number, string>>({});
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Reset actual dates when project changes
  useEffect(() => {
    if (project && project.actualDates) {
      setActualDates(project.actualDates);
    } else {
      setActualDates({});
    }
  }, [project]);

  // Generate fake target dates based on project target completion
  const targetDates = useMemo(() => {
    if (!project) return [];
    const finalDate = new Date(project.targetPenyelesaian);
    const dates: string[] = [];
    const isValid = !Number.isNaN(finalDate.getTime());
    for (let i = 13; i >= 0; i--) { 
      if (isValid) {
         const d = new Date(finalDate);
         d.setDate(d.getDate() - (13 - i) * 3); // Approx 3 days per step
         dates[i] = d.toISOString().split('T')[0];
      } else {
         dates[i] = '';
      }
    }
    return dates;
  }, [project]);

  const getWorkingDaysDelayed = (targetDateStr: string, actualDateStr: string): number => {
    if (!targetDateStr || !actualDateStr) return 0;
    const target = new Date(targetDateStr);
    const actual = new Date(actualDateStr);
    
    if (actual <= target) return 0;

    let count = 0;
    const cur = new Date(target);
    cur.setDate(cur.getDate() + 1);
    
    cur.setHours(0, 0, 0, 0);
    actual.setHours(0, 0, 0, 0);

    while (cur <= actual) {
      const day = cur.getDay();
      if (day !== 0 && day !== 6) { // 0 = Sunday, 6 = Saturday
        count++;
      }
      cur.setDate(cur.getDate() + 1);
    }
    return count;
  };

  const saveProjectUpdates = (
    newActualDates: Record<number, string>,
    newSteps: boolean[],
    newTargetDates: Record<number, string> = project?.targetDates || {},
    newSkippedSteps: Record<number, boolean> = project?.skippedSteps || {},
    newExtendedSteps: Record<number, boolean> = project?.extendedSteps || {},
    forcedStatus?: 'Hold/Cancel' | 'Recalculate'
  ) => {
    if (!project || !onUpdateProject) return;

    // Filter out skipped steps from progress calculation
    const activeStepsCount = SLA_STEPS.filter((_, i) => !newSkippedSteps[i]).length;
    const completedActiveCount = newSteps.filter((done, i) => done && !newSkippedSteps[i]).length;
    
    const progress = activeStepsCount === 0 ? 0 : Math.round((completedActiveCount / activeStepsCount) * 100);
    
    let totalDelayDays = 0;
    SLA_STEPS.forEach((_, i) => {
       if (newActualDates[i] && !newSkippedSteps[i]) {
          let target = newTargetDates[i];
          if (!target) {
            const finalDate = new Date(project.targetPenyelesaian);
            if (!Number.isNaN(finalDate.getTime())) {
               finalDate.setDate(finalDate.getDate() - (13 - i) * 3);
               target = finalDate.toISOString().split('T')[0];
            } else {
               target = '';
            }
          }
          totalDelayDays += getWorkingDaysDelayed(target, newActualDates[i]);
       }
    });

    let status: Project['status'] = 'On-Going';
    if (forcedStatus === 'Hold/Cancel') {
      status = 'Hold/Cancel';
    } else if (forcedStatus === 'Recalculate') {
      if (progress === 100 && activeStepsCount > 0) status = 'Completed';
      else if (totalDelayDays > 0) status = 'Overdue';
      else if (progress === 0) status = 'On-Going';
    } else if (project.status === 'Hold/Cancel') {
      status = 'Hold/Cancel';
    } else {
      if (progress === 100 && activeStepsCount > 0) status = 'Completed';
      else if (totalDelayDays > 0) status = 'Overdue';
      else if (progress === 0) status = 'On-Going';
    }

    onUpdateProject({
      ...project,
      steps: newSteps,
      actualDates: newActualDates,
      targetDates: newTargetDates,
      skippedSteps: newSkippedSteps,
      extendedSteps: newExtendedSteps,
      progress,
      delayDays: totalDelayDays,
      status
    });
  };

  const handleToggleHoldCancel = () => {
    if (!project) return;
    const isCurrentlyHoldCancel = project.status === 'Hold/Cancel';
    const nextForcedStatus = isCurrentlyHoldCancel ? 'Recalculate' : 'Hold/Cancel';
    saveProjectUpdates(actualDates, project.steps, project.targetDates, project.skippedSteps, project.extendedSteps, nextForcedStatus);
  };

  const handleDateChange = (index: number, val: string) => {
    if (!project) return;
    const newActualDates = { ...actualDates, [index]: val };
    setActualDates(newActualDates);
    
    const newSteps = [...project.steps];
    newSteps[index] = !!val;
    
    saveProjectUpdates(newActualDates, newSteps);
  };

  const handleTargetDateChange = (index: number, val: string) => {
    if (!project) return;
    const newTargetDates = { ...(project.targetDates || {}), [index]: val };
    saveProjectUpdates(actualDates, project.steps, newTargetDates);
  };

  const handleToggleSkip = (index: number) => {
    if (!project) return;
    const newSkippedSteps = { ...(project.skippedSteps || {}) };
    newSkippedSteps[index] = !newSkippedSteps[index];
    saveProjectUpdates(actualDates, project.steps, project.targetDates, newSkippedSteps);
  };

  const handleToggleExtend = (index: number) => {
    if (!project) return;
    const newExtendedSteps = { ...(project.extendedSteps || {}) };
    newExtendedSteps[index] = !newExtendedSteps[index];
    saveProjectUpdates(actualDates, project.steps, project.targetDates, project.skippedSteps, newExtendedSteps);
  };

  const handleStepToggle = (index: number) => {
    if (!project) return;
    
    const newSteps = [...project.steps];
    newSteps[index] = !newSteps[index];
    
    const newActualDates = { ...actualDates };
    if (!newSteps[index]) {
       newActualDates[index] = '';
    } else if (!newActualDates[index]) {
       newActualDates[index] = new Date().toISOString().split('T')[0];
    }
    setActualDates(newActualDates);
    
    saveProjectUpdates(newActualDates, newSteps);
  };

  const handleBenefitChange = (val: string) => {
    if (!project || !onUpdateProject) return;
    onUpdateProject({ ...project, benefitResult: val });
  };

  const handleSensoricChange = (val: string) => {
    if (!project || !onUpdateProject) return;
    onUpdateProject({ ...project, sensoricResult: val });
  };

  const handleDocRevChange = (val: string) => {
    if (!project || !onUpdateProject) return;
    onUpdateProject({ ...project, documentRevisions: parseInt(val) || 0 });
  };

  const timelineAccuracy = useMemo(() => {
    if (!project) return '0%';
    let lastActual = '';
    for (let i = 13; i >= 0; i--) {
       if (project.actualDates?.[i]) {
          lastActual = project.actualDates[i];
          break;
       }
    }
    if (!lastActual) return '0%';
    if (new Date(lastActual) <= new Date(project.targetPenyelesaian)) return '100%';
    return '0%';
  }, [project]);

  const speedScore = project ? (project.delayDays <= 0 ? '100%' : '0%') : '0%';
  
  const systemCompliance = useMemo(() => {
    if (!project) return '0%';
    let complianceSum = 0;
    let complianceCount = 0;
    for (let i = 0; i < 14; i++) {
      if (!project.skippedSteps?.[i] && project.steps[i]) {
        const tDate = project.targetDates?.[i] || targetDates[i];
        const aDate = project.actualDates?.[i];
        if (aDate && tDate) {
          complianceSum += new Date(aDate) <= new Date(tDate) ? 100 : 0;
          complianceCount++;
        }
      }
    }
    if (complianceCount === 0) return '0%';
    return Math.round(complianceSum / complianceCount) + '%';
  }, [project, targetDates]);

  const basicPrinciple = project ? ((project.documentRevisions || 0) < 2 ? '100%' : '0%') : '100%';

  if (!project) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 transition-opacity"
        onClick={onClose}
      />
      
      {/* Drawer */}
      <div className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg bg-white shadow-2xl flex flex-col transform transition-transform duration-300 ease-in-out translate-x-0">
        
        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-slate-100 bg-slate-50/50 shrink-0">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700">
                {project.kodeProject}
              </span>
              <span className={cn(
                "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider",
                project.kategori === 'Heavy' ? "bg-red-100 text-red-700" :
                project.kategori === 'Medium' ? "bg-blue-100 text-blue-700" :
                project.kategori === 'Easy' ? "bg-pink-100 text-pink-700" :
                "bg-slate-100 text-slate-700"
              )}>
                {project.kategori} Priority
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{project.namaProject}</h2>
            <div className="flex items-center gap-4 mt-2 text-sm text-slate-500">
              <span className="flex items-center gap-1"><span className="font-bold text-slate-700">PIC:</span> {project.pic}</span>
              <span className="flex items-center gap-1"><span className="font-bold text-slate-700">Req:</span> {project.requestBy}</span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors bg-white border border-slate-100 shadow-sm">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
          
          {/* Hold/Cancel Toggle Callout */}
          <div className={cn(
            "mb-6 p-4 rounded-xl border flex items-center justify-between shadow-sm transition-all duration-300",
            project.status === 'Hold/Cancel' 
              ? "bg-slate-100 border-slate-300 text-slate-800" 
              : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
          )}>
            <div className="flex items-center gap-3">
              <div className={cn(
                "w-10 h-10 rounded-lg flex items-center justify-center font-bold text-lg",
                project.status === 'Hold/Cancel' ? "bg-slate-200 text-slate-600" : "bg-slate-50 text-slate-400"
              )}>
                ⏸️
              </div>
              <div>
                <h4 className="text-sm font-bold">Hold / Cancel Project</h4>
                <p className="text-xs text-slate-500">
                  {project.status === 'Hold/Cancel' 
                    ? "This project is currently paused or canceled." 
                    : "Pause or cancel this project workflow."}
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                checked={project.status === 'Hold/Cancel'}
                onChange={handleToggleHoldCancel}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-slate-600"></div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-8">
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Target Completion</p>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-500" />
                <input 
                  type="date"
                  value={project.targetPenyelesaian.split('T')[0]}
                  onChange={(e) => {
                     if (onUpdateProject) {
                        onUpdateProject({ ...project, targetPenyelesaian: e.target.value });
                     }
                  }}
                  className="font-bold text-slate-900 text-lg w-full bg-transparent border-none p-0 focus:ring-0 outline-none"
                />
              </div>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Overall Progress</p>
              <div className="flex items-center gap-3">
                <span className={cn(
                  "font-bold text-lg",
                  project.status === 'Hold/Cancel' ? "text-slate-500" : "text-slate-900"
                )}>
                  {project.status === 'Hold/Cancel' ? 100 : project.progress}%
                </span>
                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                   <div 
                     className={cn("h-full transition-all duration-500", 
                       project.status === 'Hold/Cancel' ? "bg-slate-400" : 
                       project.progress === 100 ? "bg-emerald-500" : "bg-indigo-500"
                     )}
                     style={{ width: `${project.status === 'Hold/Cancel' ? 100 : project.progress}%` }}
                   />
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-6">14-Step SLA Timeline</h3>
            <div className="relative pl-4">
              <div className="absolute left-[31px] top-6 bottom-6 w-0.5 bg-slate-200 rounded-full"></div>
              <div className="space-y-6">
                {SLA_STEPS.map((step, index) => {
                  const isSkipped = project.skippedSteps?.[index];
                  const isCompleted = project.steps[index];
                  const isCurrent = !isSkipped && !isCompleted && (index === 0 || project.steps[index - 1] || project.skippedSteps?.[index - 1]);
                  
                  const targetDate = project.targetDates?.[index] || targetDates[index];
                  const actualDate = actualDates[index] || '';
                  
                  let status: 'pending' | 'ontime' | 'delayed' | 'skipped' = 'pending';
                  if (isSkipped) {
                     status = 'skipped';
                  } else if (actualDate) {
                     if (new Date(actualDate) > new Date(targetDate)) {
                        status = 'delayed';
                     } else {
                        status = 'ontime';
                     }
                  } else if (isCompleted) {
                     status = 'ontime';
                  }

                  return (
                    <div key={index} className={cn("relative flex items-start gap-5", isSkipped && "opacity-50 grayscale")}>
                      <div className="flex-shrink-0 relative z-10 mt-3">
                        {status === 'skipped' ? (
                          <div className="w-8 h-8 rounded-full bg-slate-100 border-2 border-slate-300 flex items-center justify-center ring-4 ring-slate-50">
                            <X className="w-4 h-4 text-slate-400" />
                          </div>
                        ) : status === 'ontime' ? (
                          <div className="w-8 h-8 rounded-full bg-emerald-100 border-2 border-emerald-500 flex items-center justify-center ring-4 ring-slate-50">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          </div>
                        ) : status === 'delayed' ? (
                          <div className="w-8 h-8 rounded-full bg-rose-100 border-2 border-rose-500 flex items-center justify-center ring-4 ring-slate-50">
                            <AlertCircle className="w-5 h-5 text-rose-600" />
                          </div>
                        ) : isCurrent ? (
                          <div className="w-8 h-8 rounded-full bg-indigo-50 border-2 border-indigo-500 flex items-center justify-center ring-4 ring-slate-50">
                            <div className="w-3 h-3 rounded-full bg-indigo-600 animate-pulse"></div>
                          </div>
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-white border-2 border-slate-300 flex items-center justify-center ring-4 ring-slate-50">
                          </div>
                        )}
                      </div>
                      
                       <div className="flex-1 bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
                        <div className="flex items-center justify-between mb-3">
                           <div className="flex items-center gap-4">
                             <h4 className={cn("text-sm font-bold flex items-center gap-2", 
                                status === 'delayed' ? "text-rose-700" : 
                                status === 'skipped' ? "text-slate-500 line-through" :
                                "text-slate-800"
                             )}>
                               Stage {String(index + 1).padStart(2, '0')} - {step}
                               {project.extendedSteps?.[index] && (
                                 <span className="bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded text-[9px] uppercase tracking-wider font-bold">
                                   Extended
                                 </span>
                               )}
                             </h4>
                             {!isSkipped && (
                               <label className="flex items-center cursor-pointer">
                                 <input 
                                   type="checkbox"
                                   checked={isCompleted || false}
                                   onChange={() => handleStepToggle(index)}
                                   className="w-4 h-4 rounded border-slate-300 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                                 />
                                 <span className={cn("ml-1.5 text-[10px] font-bold uppercase tracking-wider", isCompleted ? "text-emerald-600" : "text-slate-400")}>
                                   {isCompleted ? 'Done' : 'Mark'}
                                 </span>
                               </label>
                             )}
                           </div>
                           <div className="flex items-center gap-3">
                             <label className="flex items-center gap-2 cursor-pointer group">
                               <input 
                                 type="checkbox" 
                                 checked={isSkipped || false} 
                                 onChange={() => handleToggleSkip(index)}
                                 className="w-4 h-4 rounded border-slate-300 text-slate-600 focus:ring-slate-500 cursor-pointer"
                               />
                               <span className="text-[10px] font-bold uppercase text-slate-400 group-hover:text-slate-600">Skip Stage</span>
                             </label>
                             {!isCompleted && !isSkipped && (
                               <label className="flex items-center gap-2 cursor-pointer group">
                                 <input 
                                   type="checkbox" 
                                   checked={project.extendedSteps?.[index] || false} 
                                   onChange={() => handleToggleExtend(index)}
                                   className="w-4 h-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500 cursor-pointer"
                                 />
                                 <span className="text-[10px] font-bold uppercase text-slate-400 group-hover:text-orange-600">Extend Process</span>
                               </label>
                             )}
                           </div>
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className={cn("p-2.5 rounded-lg border", isSkipped ? "bg-slate-50 border-slate-200" : "bg-slate-50 border-slate-100")}>
                            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Target Date</label>
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <input 
                                type="date"
                                disabled={isSkipped || false}
                                value={targetDate || ''}
                                onChange={(e) => handleTargetDateChange(index, e.target.value)}
                                className="w-full text-sm font-semibold text-slate-700 bg-transparent border-none p-0 focus:ring-0 outline-none disabled:opacity-50 cursor-pointer"
                              />
                            </div>
                          </div>
                          
                          <div className={cn("p-2.5 rounded-lg border", 
                            isSkipped ? "bg-slate-50 border-slate-200" :
                            status === 'delayed' ? "bg-rose-50 border-rose-100" : 
                            status === 'ontime' ? "bg-emerald-50 border-emerald-100" : 
                            "bg-white border-slate-200"
                          )}>
                            <label className={cn("text-[10px] uppercase font-bold block mb-1",
                              isSkipped ? "text-slate-400" :
                              status === 'delayed' ? "text-rose-500" : 
                              status === 'ontime' ? "text-emerald-500" : 
                              "text-indigo-500"
                            )}>Actual Date (Input)</label>
                            <input 
                              type="date" 
                              disabled={isSkipped || false}
                              max={new Date().toISOString().split('T')[0]}
                              value={actualDate || ''}
                              onChange={(e) => handleDateChange(index, e.target.value)}
                              className={cn(
                                "w-full text-sm px-2 py-1 border rounded focus:outline-none focus:ring-2 bg-white transition-colors disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400 cursor-pointer",
                                !isSkipped && status === 'delayed' ? "border-rose-300 text-rose-700 focus:ring-rose-200" : 
                                !isSkipped && status === 'ontime' ? "border-emerald-300 text-emerald-700 focus:ring-emerald-200" : 
                                "border-slate-200 text-slate-700 focus:ring-indigo-200"
                              )}
                            />
                          </div>
                        </div>
                        
                        {!isSkipped && status === 'delayed' && (
                          <div className="mt-3 text-xs font-bold text-rose-700 bg-rose-100 px-3 py-2 rounded-lg inline-flex items-center gap-2 border border-rose-200">
                            <AlertCircle className="w-4 h-4" />
                            Kemunduran (Delay): {getWorkingDaysDelayed(targetDate, actualDate)} Hari Kerja
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {project.notes && (
             <div className="mt-8 bg-amber-50 p-4 rounded-xl border border-amber-100">
               <span className="text-xs font-bold text-amber-700 uppercase tracking-wider block mb-1">Latest Notes</span>
               <span className="text-sm font-medium text-amber-900">{project.notes}</span>
             </div>
          )}

          {/* KPI Tracking */}
          <div className="mt-8 bg-indigo-50/30 p-4 rounded-xl border border-indigo-100">
             <h4 className="text-sm font-bold text-indigo-900 uppercase tracking-wider mb-4 flex items-center gap-2">
               <CheckCircle2 className="w-4 h-4 text-indigo-500" />
               Project KPI Tracking
             </h4>
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
               {/* Timeline Accuracy */}
               <div className="bg-white p-3 rounded-lg border border-slate-200">
                 <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Timeline Accuracy</label>
                 <div className="text-sm font-bold text-slate-800">{timelineAccuracy}</div>
                 <div className="text-[10px] text-slate-500 mt-1">Calculated from overall project completion</div>
               </div>
               
               {/* Speed */}
               <div className="bg-white p-3 rounded-lg border border-slate-200">
                 <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Speed</label>
                 <div className="text-sm font-bold text-slate-800">{speedScore}</div>
                 <div className="text-[10px] text-slate-500 mt-1">Calculated from total delay days</div>
               </div>

               {/* System Compliance */}
               <div className="bg-white p-3 rounded-lg border border-slate-200">
                 <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Sistem Compliance</label>
                 <div className="text-sm font-bold text-slate-800">{systemCompliance}</div>
                 <div className="text-[10px] text-slate-500 mt-1">Calculated from on-time stages</div>
               </div>

               {/* Basic Principle */}
               <div className="bg-white p-3 rounded-lg border border-slate-200">
                 <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Basic Principle (Doc Revisions)</label>
                 <div className="flex items-center gap-2">
                   <input 
                     type="number" 
                     min="0"
                     value={project.documentRevisions || 0}
                     onChange={(e) => handleDocRevChange(e.target.value)}
                     className="w-20 text-sm px-2 py-1 border border-slate-200 rounded focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                   />
                   <span className="text-sm font-bold text-slate-800 ml-auto">{basicPrinciple}</span>
                 </div>
               </div>

               {/* Benefit */}
               <div className="bg-white p-3 rounded-lg border border-slate-200">
                 <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Benefit</label>
                 <div className="flex items-start gap-2">
                   <div className="flex-1">
                     <select
                       value={project.benefitResult?.startsWith('Other:') ? 'Other' : (project.benefitResult || '')}
                       onChange={(e) => {
                         if (e.target.value === 'Other') handleBenefitChange('Other: ');
                         else handleBenefitChange(e.target.value);
                       }}
                       className="w-full text-sm px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-white"
                     >
                       <option value="">Select option...</option>
                       <option value="Accepted">Accepted</option>
                       <option value="Not significant different">Not significant different</option>
                       <option value="Need Improvement">Need Improvement</option>
                       <option value="Other">Other (specify)</option>
                     </select>
                     {project.benefitResult?.startsWith('Other:') && (
                       <input 
                         type="text"
                         value={project.benefitResult.replace('Other: ', '')}
                         onChange={(e) => handleBenefitChange('Other: ' + e.target.value)}
                         placeholder="Specify..."
                         className="w-full text-sm px-2 py-1.5 mt-2 border border-slate-200 rounded focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                       />
                     )}
                   </div>
                   <span className="text-sm font-bold text-slate-800 ml-auto mt-1 whitespace-nowrap">
                     {project.benefitResult ? '100%' : '0%'}
                   </span>
                 </div>
               </div>

               {/* Sensoric */}
               <div className="bg-white p-3 rounded-lg border border-slate-200">
                 <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Sensoric Test Level</label>
                 <div className="flex items-start gap-2">
                   <div className="flex-1">
                     <select
                       value={project.sensoricResult?.startsWith('Other:') ? 'Other' : (project.sensoricResult || '')}
                       onChange={(e) => {
                         if (e.target.value === 'Other') handleSensoricChange('Other: ');
                         else handleSensoricChange(e.target.value);
                       }}
                       className="w-full text-sm px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-white"
                     >
                       <option value="">Select option...</option>
                       <option value="Accepted">Accepted</option>
                       <option value="Not significant different">Not significant different</option>
                       <option value="Need Improvement">Need Improvement</option>
                       <option value="Other">Other (specify)</option>
                     </select>
                     {project.sensoricResult?.startsWith('Other:') && (
                       <input 
                         type="text"
                         value={project.sensoricResult.replace('Other: ', '')}
                         onChange={(e) => handleSensoricChange('Other: ' + e.target.value)}
                         placeholder="Specify..."
                         className="w-full text-sm px-2 py-1.5 mt-2 border border-slate-200 rounded focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                       />
                     )}
                   </div>
                   <span className="text-sm font-bold text-slate-800 ml-auto mt-1 whitespace-nowrap">
                     {project.sensoricResult ? '100%' : '0%'}
                   </span>
                 </div>
               </div>
             </div>
          </div>
        </div>
        
        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-white flex justify-between items-center shrink-0">
           {onDeleteProject ? (
             showDeleteConfirm ? (
               <div className="flex items-center gap-2">
                 <span className="text-xs font-bold text-rose-600 uppercase">Are you sure?</span>
                 <button onClick={() => { onDeleteProject(project!.id); onClose(); }} className="px-3 py-1.5 bg-rose-600 text-white text-xs font-bold rounded-lg shadow hover:bg-rose-700 transition-colors">Yes, Delete</button>
                 <button onClick={() => setShowDeleteConfirm(false)} className="px-3 py-1.5 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200 transition-colors">Cancel</button>
               </div>
             ) : (
               <button onClick={() => setShowDeleteConfirm(true)} className="px-4 py-2 bg-rose-50 text-rose-600 text-sm font-bold rounded-lg hover:bg-rose-100 transition-colors">
                 Delete Project
               </button>
             )
           ) : <div />}
           <button onClick={onClose} className="px-5 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-lg shadow hover:bg-slate-800 transition-colors">
             Close Details
           </button>
        </div>
      </div>
    </>
  );
}

