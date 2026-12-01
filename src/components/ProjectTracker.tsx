import React, { useState } from 'react';
import { ChevronDown, ChevronRight, LayoutList, BarChartHorizontal } from 'lucide-react';
import { Project, Role, SLA_STEPS } from '../types';
import { cn } from '../utils';
import { ProjectModal } from './ProjectModal';
import { NewProjectModal } from './NewProjectModal';
import { GanttChart } from './GanttChart';

interface ProjectTrackerProps {
  projects: Project[];
  onAddProject: (project: Project) => void;
  onUpdateProject: (project: Project) => void;
  onDeleteProject?: (projectId: string) => void;
  currentRole: Role;
  dashboardFilter?: string | null;
  onClearFilter?: () => void;
}

export function ProjectTracker({ projects, onAddProject, onUpdateProject, onDeleteProject, currentRole, dashboardFilter, onClearFilter }: ProjectTrackerProps) {
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'gantt'>('list');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    'MACHINE TOOLS - MAIN': true,
    'MACHINE TOOLS - ADDITIONAL': true,
    'PACKAGING - ADDITIONAL': true,
    'NUTRITION FACTS - ADDITIONAL': true,
  });

  const [statusFilter, setStatusFilter] = useState('');
  const [picFilter, setPicFilter] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState('');

  const uniquePics = React.useMemo(() => {
    const pics = new Set<string>();
    projects.forEach(p => {
      if (p.pic) {
        p.pic.split(',').forEach(picName => pics.add(picName.trim()));
      }
    });
    return Array.from(pics).sort();
  }, [projects]);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups(prev => ({ ...prev, [groupName]: !prev[groupName] }));
  };

  const filteredProjects = React.useMemo(() => {
    return projects.filter(p => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (picFilter && (!p.pic || !p.pic.includes(picFilter))) return false;
      if (kategoriFilter && p.kategori !== kategoriFilter) return false;
      return true;
    });
  }, [projects, statusFilter, picFilter, kategoriFilter]);

  const projectGroups = [
    { name: 'MACHINE TOOLS - MAIN', filterFn: (p: Project) => !p.kodeProject.includes('MTADD') && !p.kodeProject.includes('PACKADD') && !p.kodeProject.includes('NUTFACTS') },
    { name: 'MACHINE TOOLS - ADDITIONAL', filterFn: (p: Project) => p.kodeProject.includes('MTADD') },
    { name: 'PACKAGING - ADDITIONAL', filterFn: (p: Project) => p.kodeProject.includes('PACKADD') },
    { name: 'NUTRITION FACTS - ADDITIONAL', filterFn: (p: Project) => p.kodeProject.includes('NUTFACTS') }
  ];

  // Update selectedProject reference if it changes in the main list
  React.useEffect(() => {
    if (selectedProject) {
      const updated = projects.find(p => p.id === selectedProject.id);
      if (updated) {
        setSelectedProject(updated);
      }
    }
  }, [projects]);

  const getStatusColor = (status: Project['status']) => {
    switch(status) {
      case 'Completed': return 'bg-emerald-500';
      case 'On-Going': return 'bg-amber-500';
      case 'Overdue': return 'bg-rose-500';
      case 'Hold/Cancel': return 'bg-slate-400';
      default: return 'bg-slate-200';
    }
  };

  const getCategoryBorderColor = (kategori: Project['kategori']) => {
    switch(kategori) {
      case 'Heavy': return 'border-l-red-500';
      case 'Medium': return 'border-l-blue-500';
      case 'Easy': return 'border-l-pink-500';
      default: return 'border-l-slate-300';
    }
  };

  const getStatusDropdownStyle = (status: Project['status']) => {
    switch(status) {
      case 'Completed': return 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100';
      case 'On-Going': return 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100';
      case 'Overdue': return 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100';
      case 'Hold/Cancel': return 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100';
      default: return 'border-slate-200 bg-slate-50 text-slate-700';
    }
  };

  const formatDateSplit = (dateString: string) => {
    if (!dateString) return null;
    try {
      const date = new Date(dateString);
      if (Number.isNaN(date.getTime())) return <div><div className="font-semibold text-slate-800">{dateString}</div></div>;
      const formatter = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const parts = formatter.format(date).split(', ');
      if (parts.length === 2) {
        return (
          <>
            <span className="block text-slate-500">{parts[0]},</span>
            <span className="block text-slate-500">{parts[1]}</span>
          </>
        );
      }
    } catch(e) { }
    return dateString;
  };

  return (
    <div className="flex-1 p-4 md:p-6 flex flex-col min-h-0 w-full">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col flex-1 h-full shadow-sm w-full relative">
        <div className="p-3 md:p-4 border-b border-slate-100 bg-slate-50/50 flex flex-wrap gap-2 justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <h3 className="text-xs md:text-sm font-bold">Active Workflow Tracking</h3>
            {dashboardFilter && (
              <div className="flex items-center gap-1.5 bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded-full text-xs font-bold border border-indigo-200">
                Filtered by: {dashboardFilter}
                {onClearFilter && (
                  <button onClick={(e) => { e.stopPropagation(); onClearFilter(); }} className="ml-1 hover:text-indigo-900 focus:outline-none">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                )}
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-3">
            <div className="flex bg-slate-200 p-0.5 rounded-md">
              <button
                onClick={() => setViewMode('list')}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold transition-all",
                  viewMode === 'list' ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                <LayoutList className="w-3 h-3" /> List
              </button>
              <button
                onClick={() => setViewMode('gantt')}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold transition-all",
                  viewMode === 'gantt' ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                <BarChartHorizontal className="w-3 h-3" /> Gantt
              </button>
            </div>
            <button 
              onClick={() => setIsNewProjectModalOpen(true)}
              className="px-3 py-1.5 bg-slate-900 text-white text-xs rounded shadow-sm hover:bg-slate-800 transition-colors"
            >
              + Add Project
            </button>
          </div>
        </div>
        
        <div className="p-3 md:p-4 border-b border-slate-100 bg-white flex flex-wrap gap-3 items-center shrink-0">
          <select
            className="px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Status</option>
            <option value="On-Going">On-Going</option>
            <option value="Completed">Completed</option>
            <option value="Hold/Cancel">Hold/Cancel</option>
            <option value="Overdue">Overdue</option>
          </select>
          <select
            className="px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={picFilter}
            onChange={(e) => setPicFilter(e.target.value)}
          >
            <option value="">All PIC</option>
            {uniquePics.map(pic => <option key={pic} value={pic}>{pic}</option>)}
          </select>
          <select
            className="px-3 py-1.5 border border-slate-200 rounded text-xs text-slate-600 bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            value={kategoriFilter}
            onChange={(e) => setKategoriFilter(e.target.value)}
          >
            <option value="">All Kategori</option>
            <option value="Heavy">Heavy</option>
            <option value="Medium">Medium</option>
            <option value="Easy">Easy</option>
          </select>
        </div>

        <div className={cn("flex-1 w-full relative bg-slate-50 p-4 space-y-4", viewMode === 'gantt' ? "flex flex-col min-h-0 overflow-hidden" : "overflow-auto")}>
          {viewMode === 'gantt' ? (
            <GanttChart projects={filteredProjects} />
          ) : (
            <>
              <div className="w-max min-w-full space-y-4">
              {projectGroups.map(group => {
                const groupProjects = filteredProjects.filter(group.filterFn);
                if (groupProjects.length === 0) return null;
            const isExpanded = expandedGroups[group.name];

            return (
              <div key={group.name} className="bg-white border border-slate-200 rounded-lg shadow-sm flex flex-col min-w-full w-max">
                {/* Accordion Header */}
                <div 
                  onClick={() => toggleGroup(group.name)}
                  className="flex items-center gap-3 p-4 cursor-pointer hover:bg-slate-50 transition-colors sticky top-0 left-0 z-20 bg-white w-[calc(100vw-2rem)] md:w-full border-b border-slate-100"
                >
                  {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                  <div className="w-1.5 h-5 rounded-full bg-indigo-600 shrink-0"></div>
                  <h4 className="font-bold text-slate-800 text-xs sm:text-sm uppercase tracking-wider">{group.name}</h4>
                  <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-bold shrink-0">
                    {groupProjects.length} Project
                  </span>
                </div>

                {/* Accordion Body */}
                {isExpanded && (
                  <div className="w-full">
                    <table className="w-full text-xs text-left whitespace-nowrap min-w-max border-collapse">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-100 uppercase text-[10px] tracking-wider sticky top-[53px] z-10 shadow-sm">
                        <tr>
                          <th className="px-3 py-3 font-bold text-center w-10">NO</th>
                          <th className="px-3 py-3 font-bold w-20">KODE</th>
                          <th className="px-3 py-3 font-bold max-w-[150px] sm:max-w-[200px] lg:max-w-[250px]">NAMA PROJECT</th>
                          <th className="px-3 py-3 font-bold">REQUESTED BY</th>
                          <th className="px-3 py-3 font-bold">PIC</th>
                          <th className="px-3 py-3 font-bold">TARGET SELESAI</th>
                          <th className="px-3 py-3 font-bold text-center">PROSES SELESAI</th>
                          <th className="px-3 py-3 font-bold">PROGRESS</th>
                          <th className="px-3 py-3 font-bold pr-4">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {groupProjects.map((project, index) => (
                          <tr key={project.id} className="hover:bg-slate-50 cursor-pointer group bg-white relative" onClick={() => setSelectedProject(project)}>
                            <td className="px-3 py-4 text-center text-slate-500 w-10 relative">
                              <div className={cn("absolute left-0 top-0 bottom-0 w-1", getCategoryBorderColor(project.kategori).replace('border-l-', 'bg-'))} />
                              {index + 1}
                            </td>
                            <td className="px-3 py-4 text-slate-500 whitespace-pre-wrap leading-tight text-[10px] w-20 uppercase">
                              {project.kodeProject.replace('-', '-\n')}
                            </td>
                            <td className="px-3 py-4 max-w-[150px] sm:max-w-[200px] lg:max-w-[250px]">
                              <div className="flex flex-col gap-1.5 whitespace-normal">
                                <span className="font-bold text-slate-800 uppercase leading-snug">{project.namaProject}</span>
                                {(project.namaProject.toLowerCase().includes('extend') || (project.extendedSteps && Object.values(project.extendedSteps).some(v => v))) && (
                                   <span className="bg-orange-50 text-orange-600 text-[9px] font-bold px-1.5 py-0.5 rounded w-fit border border-orange-100">Extend Process</span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-4 text-slate-500 text-[10px] uppercase whitespace-pre-wrap w-20 leading-tight">
                              {project.requestBy || 'INTERNAL'}
                            </td>
                            <td className="px-3 py-4 font-bold text-slate-800 uppercase text-[10px]">
                              {project.pic}
                            </td>
                            <td className="px-3 py-4 text-slate-500 text-[10px] leading-relaxed" onClick={(e) => e.stopPropagation()}>
                              <div className="relative group cursor-pointer hover:bg-slate-50 p-1 -m-1 rounded">
                                {formatDateSplit(project.targetPenyelesaian)}
                                <input 
                                  type="date"
                                  value={project.targetPenyelesaian.split('T')[0]}
                                  onChange={(e) => {
                                    onUpdateProject({ ...project, targetPenyelesaian: e.target.value });
                                  }}
                                  className="absolute inset-0 opacity-0 cursor-pointer w-full"
                                />
                              </div>
                            </td>
                            <td className="px-3 py-4 text-slate-500 text-[10px] text-center leading-relaxed">
                              {project.steps.filter(Boolean).length} / {project.steps.length}<br/>Tahap
                            </td>
                            <td className="px-3 py-4">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${project.progress}%` }} />
                                </div>
                                <span className="text-[10px] font-bold text-slate-700">{project.progress}%</span>
                              </div>
                            </td>
                            <td className="px-3 py-4 pr-4">
                              <div className={cn(
                                "flex items-center justify-between px-2 py-1.5 rounded text-[9px] font-bold w-24 cursor-pointer border transition-colors",
                                getStatusDropdownStyle(project.status)
                              )}>
                                {project.status === 'Completed' ? 'CLOSED' : project.status.toUpperCase()}
                                <ChevronDown className="w-3 h-3 ml-1 opacity-70" />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
          </div>
          
          {filteredProjects.length === 0 && (
            <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
              No projects found for this view.
            </div>
          )}
          </>
          )}
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-[10px] text-slate-400 font-bold uppercase shrink-0">
          <div>Total 14 Stages • R&D Standard Flow v2.1</div>
          <div className="flex gap-4">
            <span>Total Projects: {filteredProjects.length}</span>
          </div>
        </div>
      </div>

      <ProjectModal 
        project={selectedProject} 
        onClose={() => setSelectedProject(null)} 
        onUpdateProject={onUpdateProject}
        onDeleteProject={onDeleteProject}
      />
      
      <NewProjectModal 
        isOpen={isNewProjectModalOpen} 
        onClose={() => setIsNewProjectModalOpen(false)}
        onSave={(newProject) => {
          onAddProject(newProject);
          setIsNewProjectModalOpen(false);
        }}
      />
    </div>
  );
}
