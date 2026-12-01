/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { ProjectTracker } from './components/ProjectTracker';
import { exportToExcel, exportToPDF } from "./exportUtils";
import { PerformanceKPI } from './components/PerformanceKPI';
import { SupportDataForm } from './components/SupportDataForm';
import { mockProjects } from './data';
import { Role, Section, Project } from './types';
import { EmployeeSupportData, MonthData } from './utils';

export default function App() {
  const [projects, setProjects] = useState<Project[]>(mockProjects);
  const [currentRole, setCurrentRole] = useState<Role>('Manager R&D');
  const [currentSection, setCurrentSection] = useState<Section>('All');
  const [activeView, setActiveView] = useState<'dashboard' | 'tracker' | 'kpi' | 'support'>('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [dashboardFilter, setDashboardFilter] = useState<string | null>(null);

  // State for manual KPI data per employee
  const [manualKPIs, setManualKPIs] = useState<Record<string, EmployeeSupportData>>({});

  // Base filtering for role and search (used by Dashboard so it can have its own Section/PIC filters)
  const baseProjects = useMemo(() => {
    let filtered = projects;
    
    // Role based filtering
    if (currentRole === 'Sr. Staff R&D') {
      filtered = filtered.filter(p => p.pic.toLowerCase().includes('yudi') || p.section === 'MTPP');
    }

    // Search filtering
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      filtered = filtered.filter(p => 
        p.kodeProject.toLowerCase().includes(lowerSearch) || 
        p.namaProject.toLowerCase().includes(lowerSearch)
      );
    }
    
    return filtered;
  }, [projects, currentRole, searchTerm]);

  // Full filtering including section and dashboard click filters (used by tracker)
  const filteredProjects = useMemo(() => {
    let filtered = baseProjects;
    
    // Section filtering
    if (currentSection !== 'All') {
      filtered = filtered.filter(p => p.section === currentSection);
    }
    
    if (dashboardFilter) {
      if (dashboardFilter === 'Active') {
        filtered = filtered.filter(p => p.status !== 'Completed' && p.status !== 'Hold/Cancel');
      } else if (dashboardFilter === 'Critical Delays') {
        filtered = filtered.filter(p => p.delayDays > 0);
      } else if (['Heavy', 'Medium', 'Easy'].includes(dashboardFilter)) {
        filtered = filtered.filter(p => p.kategori === dashboardFilter);
      } else {
        filtered = filtered.filter(p => p.status === dashboardFilter);
      }
    }
    
    return filtered;
  }, [baseProjects, currentSection, dashboardFilter]);

  const handleAddProject = (newProject: Project) => {
    setProjects(prev => [...prev, newProject]);
  };

  const handleUpdateProject = (updatedProject: Project) => {
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
  };

  return (
    <div className="flex h-screen w-full bg-slate-50 font-sans text-slate-800 overflow-hidden">
      <Sidebar 
        currentSection={currentSection} 
        onSectionChange={setCurrentSection}
        activeView={activeView}
        onViewChange={(view) => {
          setActiveView(view);
          if (view === 'dashboard') {
            setDashboardFilter(null);
          }
          setIsSidebarOpen(false);
        }}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />
      <main className="flex-1 flex flex-col overflow-hidden w-full">
        <Header 
          onExport={(format) => {
            if (format === "excel") exportToExcel(filteredProjects, currentRole);
            else exportToPDF(filteredProjects, currentRole);
          }}
          currentRole={currentRole} 
          onRoleChange={setCurrentRole} 
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          onMenuClick={() => setIsSidebarOpen(true)}
        />
        {activeView === 'dashboard' ? (
           <Dashboard 
             projects={baseProjects} 
             role={currentRole} 
             onNavigateToProjects={(filter) => {
                setDashboardFilter(filter);
                setActiveView('tracker');
             }}
           />
        ) : activeView === 'tracker' ? (
           <ProjectTracker 
             projects={filteredProjects} 
             onAddProject={handleAddProject} 
             onUpdateProject={handleUpdateProject}
             onDeleteProject={handleDeleteProject}
             currentRole={currentRole} 
             dashboardFilter={dashboardFilter}
             onClearFilter={() => setDashboardFilter(null)}
           />
        ) : activeView === 'support' ? (
           <SupportDataForm 
             projects={projects} 
             manualKPIs={manualKPIs} 
             onUpdate={(emp, month, data) => setManualKPIs(prev => ({
               ...prev,
               [emp]: {
                 ...(prev[emp] || {}),
                 [month]: data
               }
             }))} 
           />
        ) : (
           <PerformanceKPI projects={projects} manualKPIs={manualKPIs} />
        )}
      </main>
    </div>
  );
}
