/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { ProjectTracker } from './components/ProjectTracker';
import { PerformanceKPI } from './components/PerformanceKPI';
import { SupportDataForm } from './components/SupportDataForm';
import { YearDataModal } from './components/YearDataModal';
import { LoginScreen } from './components/LoginScreen';
import { TeamManagement } from './components/TeamManagement';
import {
  AppView,
  Section,
  WorkSection,
  Project,
  EmployeeSupportData,
  MonthData,
  RestoreMode,
  UserAccount,
  YearlyBackupPayload,
} from './types';
import { ExcelImportMode } from './excelImport';
import {
  buildYearlyBackup,
  calculateOverallSLACompliance,
  filterManualKPIsForEmployees,
  getMasterPICs,
  getSupportMonthKey,
} from './utils';
import {
  canDeactivateUser,
  getAccessibleSections,
  getManagerAccount,
  getUserById,
  getUserPermissions,
  getVisibleKPIEmployees,
  hasAllSectionAccess,
  isUserActive,
} from './auth/users';
import { dataStore } from './services/dataStore';

function resolveInitialUser(users: UserAccount[]): UserAccount | null {
  if (typeof window !== 'undefined' && import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search);
    const paramUser = params.get('user');
    if (paramUser) {
      const matched = getUserById(paramUser, users);
      if (matched && isUserActive(matched)) return matched;
    }
    if (params.get('autostart') === '1') {
      return getManagerAccount(users);
    }
  }
  const stored = getUserById(dataStore.loadCurrentUserId(), users);
  return stored && isUserActive(stored) ? stored : null;
}

export default function App() {
  const [teamUsers, setTeamUsers] = useState<UserAccount[]>(() => dataStore.loadTeamDirectory());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() =>
    resolveInitialUser(dataStore.loadTeamDirectory())
  );

  // Year & user-scoped data (mirrors Firestore where() queries — no full-database reads)
  const [projects, setProjects] = useState<Project[]>([]);
  const [manualKPIs, setManualKPIs] = useState<Record<string, EmployeeSupportData>>({});
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [customYears, setCustomYears] = useState<string[]>(() => dataStore.loadCustomYears());
  const [backupHistory, setBackupHistory] = useState<Record<string, string>>(() =>
    dataStore.loadBackupHistory()
  );

  // Loaded on-demand ONLY when YearDataModal opens, strictly scoped to currentUser
  const [modalScopeData, setModalScopeData] = useState<{
    projects: Project[];
    manualKPIs: Record<string, EmployeeSupportData>;
  } | null>(null);

  // Loaded on-demand ONLY when Manager opens Tim & Akun view (to compute cross-year active/closed counts)
  const [allTeamProjects, setAllTeamProjects] = useState<Project[]>([]);

  const [currentSection, setCurrentSection] = useState<Section>(() => {
    const initial = resolveInitialUser(dataStore.loadTeamDirectory());
    if (!initial || hasAllSectionAccess(initial.role)) return 'All';
    return initial.section;
  });
  const [selectedYear, setSelectedYear] = useState<string>(() => dataStore.loadSelectedYear('2026'));
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isYearModalOpen, setIsYearModalOpen] = useState(false);
  const [dashboardFilter, setDashboardFilter] = useState<string | null>(null);
  const [trackerPicFilter, setTrackerPicFilter] = useState<string>('');
  const [isExporting, setIsExporting] = useState(false);

  // Persist lightweight UI session preferences locally (never writes project/KPI collections)
  useEffect(() => {
    dataStore.persistSelectedYear(selectedYear);
  }, [selectedYear]);

  useEffect(() => {
    dataStore.persistBackupHistory(backupHistory);
  }, [backupHistory]);

  useEffect(() => {
    dataStore.persistCurrentUserId(currentUser ? currentUser.id : null);
  }, [currentUser]);

  // Helper to fetch scoped projects & KPIs for the active user + year
  const loadScopedYearData = useCallback(
    async (user: UserAccount, year: string, usersList: UserAccount[] = teamUsers) => {
      const [scopedProjects, years] = await Promise.all([
        dataStore.listProjects({ year, user }),
        dataStore.listAvailableYears(user),
      ]);

      const employeeKeys =
        hasAllSectionAccess(user.role)
          ? undefined
          : getVisibleKPIEmployees(user, scopedProjects, usersList);

      const scopedKPIs = await dataStore.listKPIs({ year, employeeKeys });

      return { scopedProjects, scopedKPIs, years };
    },
    [teamUsers]
  );

  // Helper to fetch all-years scoped data ONLY for YearDataModal / JSON backup
  const loadAllYearsScopedData = useCallback(
    async (user: UserAccount, usersList: UserAccount[] = teamUsers) => {
      const allScopedProjects = await dataStore.listProjects({ year: 'All', user });
      if (hasAllSectionAccess(user.role)) {
        const allKPIs = await dataStore.listKPIs({ year: 'All' });
        return { projects: allScopedProjects, manualKPIs: allKPIs };
      }
      const allowedEmployees = getVisibleKPIEmployees(user, allScopedProjects, usersList);
      const scopedKPIs = filterManualKPIsForEmployees(
        await dataStore.listKPIs({ year: 'All', employeeKeys: allowedEmployees }),
        allowedEmployees
      );
      return { projects: allScopedProjects, manualKPIs: scopedKPIs };
    },
    [teamUsers]
  );

  // Load scoped active-year data when user or selectedYear changes
  useEffect(() => {
    if (!currentUser) {
      setProjects([]);
      setManualKPIs({});
      setAvailableYears([]);
      setModalScopeData(null);
      return;
    }

    let cancelled = false;
    loadScopedYearData(currentUser, selectedYear).then(
      ({ scopedProjects, scopedKPIs, years }) => {
        if (cancelled) return;
        setProjects(scopedProjects);
        setManualKPIs(scopedKPIs);
        setAvailableYears(years);
        setCustomYears(dataStore.loadCustomYears());
      }
    );

    return () => {
      cancelled = true;
    };
  }, [currentUser, selectedYear, loadScopedYearData]);

  // Keep selectedYear valid whenever availableYears updates
  useEffect(() => {
    if (availableYears.length > 0 && !availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[availableYears.length - 1]);
    }
  }, [availableYears, selectedYear]);

  // On-demand load for YearDataModal (avoids reading all years during regular workflow)
  useEffect(() => {
    if (!isYearModalOpen || !currentUser) return;
    let cancelled = false;
    loadAllYearsScopedData(currentUser).then((scoped) => {
      if (!cancelled) {
        setModalScopeData(scoped);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isYearModalOpen, currentUser, loadAllYearsScopedData]);

  // On-demand load for Team Management view (cross-year active vs closed counts)
  useEffect(() => {
    if (activeView !== 'team' || !currentUser || currentUser.role !== 'Manager R&D') return;
    let cancelled = false;
    dataStore.listProjects({ year: 'All' }).then((all) => {
      if (!cancelled) {
        setAllTeamProjects(all);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeView, currentUser, projects]);

  const masterPICs = useMemo(() => getMasterPICs(projects), [projects]);
  const [selectedKPIEmployee, setSelectedKPIEmployee] = useState<string>('');

  const permissions = useMemo(
    () => (currentUser ? getUserPermissions(currentUser) : null),
    [currentUser]
  );

  const accessibleSections = useMemo(
    () => (currentUser ? getAccessibleSections(currentUser) : (['All'] as Section[])),
    [currentUser]
  );

  // baseProjects is already strictly scoped by selectedYear + currentUser (NEVER mutated by searchTerm)
  const baseProjects = projects;

  const visibleKPIEmployees = useMemo(() => {
    if (!currentUser) return [];
    return getVisibleKPIEmployees(currentUser, baseProjects, teamUsers);
  }, [currentUser, baseProjects, teamUsers]);

  useEffect(() => {
    if (
      visibleKPIEmployees.length > 0 &&
      (!selectedKPIEmployee || !visibleKPIEmployees.includes(selectedKPIEmployee))
    ) {
      setSelectedKPIEmployee(visibleKPIEmployees[0]);
    }
  }, [visibleKPIEmployees, selectedKPIEmployee]);

  // Search term applies ONLY to ProjectTracker & project exports (never distorts Dashboard/KPI/SLA)
  const trackerProjects = useMemo(() => {
    let filtered = baseProjects;

    if (currentSection !== 'All') {
      filtered = filtered.filter((p) => p.section === currentSection);
    }

    if (dashboardFilter && dashboardFilter !== 'All') {
      if (dashboardFilter === 'Active') {
        filtered = filtered.filter(
          (p) => p.status !== 'Completed' && p.status !== 'Hold/Cancel'
        );
      } else if (dashboardFilter === 'Critical Delays') {
        filtered = filtered.filter(
          (p) => p.status !== 'Hold/Cancel' && (p.delayDays > 0 || p.status === 'Overdue')
        );
      } else if (['Heavy', 'Medium', 'Easy'].includes(dashboardFilter)) {
        filtered = filtered.filter((p) => p.kategori === dashboardFilter);
      } else {
        filtered = filtered.filter((p) => p.status === dashboardFilter);
      }
    }

    if (searchTerm.trim()) {
      const lowerSearch = searchTerm.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.kodeProject.toLowerCase().includes(lowerSearch) ||
          p.namaProject.toLowerCase().includes(lowerSearch) ||
          p.pic.toLowerCase().includes(lowerSearch)
      );
    }

    return filtered;
  }, [baseProjects, currentSection, dashboardFilter, searchTerm]);

  const slaCompliance = useMemo(
    () => calculateOverallSLACompliance(baseProjects),
    [baseProjects]
  );

  const delayedProjects = useMemo(
    () =>
      baseProjects.filter(
        (p) => p.status !== 'Hold/Cancel' && (p.delayDays > 0 || p.status === 'Overdue')
      ),
    [baseProjects]
  );

  const handleLogin = (user: UserAccount) => {
    setCurrentUser(user);
    setCurrentSection(hasAllSectionAccess(user.role) ? 'All' : user.section);
    setActiveView('dashboard');
    setDashboardFilter(null);
    setTrackerPicFilter('');
    setSearchTerm('');
    setIsSidebarOpen(false);
    setIsYearModalOpen(false);
    setModalScopeData(null);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setIsSidebarOpen(false);
    setIsYearModalOpen(false);
    setModalScopeData(null);
    setSearchTerm('');
    setDashboardFilter(null);
    setTrackerPicFilter('');
  };

  // Granular 1-write CRUD handlers (Firebase Firestore-ready)
  const handleAddProject = async (newProject: Project) => {
    if (!currentUser) return;
    const saved = await dataStore.createProject(newProject);
    const years = await dataStore.listAvailableYears(currentUser);
    setAvailableYears(years);

    if (saved.year && saved.year !== selectedYear && selectedYear !== 'All') {
      setSelectedYear(saved.year);
    } else {
      setProjects((prev) => [...prev, saved]);
    }
  };

  const handleUpdateProject = async (updatedProject: Project) => {
    if (!currentUser) return;
    const saved = await dataStore.updateProject(updatedProject);
    const years = await dataStore.listAvailableYears(currentUser);
    setAvailableYears(years);

    if (selectedYear === 'All' || !saved.year || saved.year === selectedYear) {
      setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
    } else {
      // Project target year changed — remove from current active year view
      setProjects((prev) => prev.filter((p) => p.id !== saved.id));
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!currentUser) return;
    await dataStore.deleteProject(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    const years = await dataStore.listAvailableYears(currentUser);
    setAvailableYears(years);
  };

  const handleSaveSupportData = async (
    emp: string,
    year: string,
    month: string,
    data: MonthData
  ) => {
    const targetYear = year === 'All' ? String(new Date().getFullYear()) : year;
    await dataStore.saveEmployeeMonthKPI(emp, targetYear, month, data);
    const monthKey = getSupportMonthKey(targetYear, month);
    setManualKPIs((prev) => ({
      ...prev,
      [emp]: {
        ...(prev[emp] || {}),
        [monthKey]: data,
      },
    }));
  };

  const handleAddYear = async (rawYear: string): Promise<{ ok: boolean; error?: string }> => {
    const trimmed = rawYear.trim();
    if (!/^\d{4}$/.test(trimmed)) {
      return { ok: false, error: 'Masukkan tahun valid 4 digit (contoh: 2028).' };
    }
    const yrNum = parseInt(trimmed, 10);
    if (yrNum < 2020 || yrNum > 2100) {
      return { ok: false, error: 'Rentang tahun yang didukung adalah 2020 hingga 2100.' };
    }
    if (availableYears.includes(trimmed)) {
      setSelectedYear(trimmed);
      return { ok: false, error: `Tahun ${trimmed} sudah ada di daftar.` };
    }
    const nextCustom = await dataStore.addCustomYear(trimmed);
    setCustomYears(nextCustom);
    setAvailableYears((prev) => Array.from(new Set([...prev, trimmed])).sort());
    setSelectedYear(trimmed);
    return { ok: true };
  };

  const handleDeleteYear = async (
    yearToRemove: string
  ): Promise<{ removedProjects: number; removedKPIEntries: number }> => {
    if (!currentUser) return { removedProjects: 0, removedKPIEntries: 0 };
    const result = await dataStore.deleteYear(yearToRemove);

    let nextCustom = dataStore.loadCustomYears();
    let nextYears = await dataStore.listAvailableYears(currentUser);

    setBackupHistory((prev) => {
      const next = { ...prev };
      delete next[yearToRemove];
      return next;
    });

    let nextSelectedYear = selectedYear;
    if (selectedYear === yearToRemove) {
      if (nextYears.length > 0) {
        nextSelectedYear = nextYears[nextYears.length - 1];
      } else {
        const fallbackYear = String(new Date().getFullYear());
        nextCustom = await dataStore.addCustomYear(fallbackYear);
        nextYears = [fallbackYear];
        nextSelectedYear = fallbackYear;
      }
      setSelectedYear(nextSelectedYear);
    }

    setCustomYears(nextCustom);
    setAvailableYears(nextYears);

    const [{ scopedProjects, scopedKPIs }, modalData] = await Promise.all([
      loadScopedYearData(currentUser, nextSelectedYear),
      loadAllYearsScopedData(currentUser),
    ]);
    setProjects(scopedProjects);
    setManualKPIs(scopedKPIs);
    setModalScopeData(modalData);

    return result;
  };

  const handleDownloadYearlyJSON = async (year: string): Promise<string> => {
    if (!currentUser) return '';
    const sectionScope: Section =
      hasAllSectionAccess(currentUser.role) ? 'All' : currentUser.section;

    const scopedProjects = await dataStore.listProjects({ year, user: currentUser });
    let scopedKPIs: Record<string, EmployeeSupportData>;
    if (hasAllSectionAccess(currentUser.role)) {
      scopedKPIs = await dataStore.listKPIs({ year });
    } else {
      const allowedEmployees = getVisibleKPIEmployees(currentUser, scopedProjects, teamUsers);
      scopedKPIs = filterManualKPIsForEmployees(
        await dataStore.listKPIs({ year, employeeKeys: allowedEmployees }),
        allowedEmployees
      );
    }

    const payload = buildYearlyBackup(year, scopedProjects, scopedKPIs, sectionScope);
    const filename = dataStore.downloadYearlyBackupJSON(payload);
    const nowIso = new Date().toISOString();
    setBackupHistory((prev) => {
      if (year === 'All') {
        const next = { ...prev, All: nowIso };
        availableYears.forEach((yr) => {
          next[yr] = nowIso;
        });
        return next;
      }
      return { ...prev, [year]: nowIso };
    });
    return filename;
  };

  const handleRestoreYearlyBackup = async (
    payload: YearlyBackupPayload,
    mode: RestoreMode
  ) => {
    if (!currentUser) return;
    await dataStore.restoreYearlyBackup(payload, mode);
    const nextYear =
      payload.year !== 'All' && /^\d{4}$/.test(payload.year)
        ? payload.year
        : selectedYear;

    if (nextYear !== selectedYear) {
      setSelectedYear(nextYear);
    }

    const [{ scopedProjects, scopedKPIs, years }, modalData] = await Promise.all([
      loadScopedYearData(currentUser, nextYear),
      loadAllYearsScopedData(currentUser),
    ]);
    setProjects(scopedProjects);
    setManualKPIs(scopedKPIs);
    setAvailableYears(years);
    setCustomYears(dataStore.loadCustomYears());
    setModalScopeData(modalData);
  };

  const handleImportExcelProjects = async (
    importedProjects: Project[],
    options: { mode: ExcelImportMode; section: WorkSection; year: string }
  ): Promise<{ added: number; updated: number; total: number }> => {
    if (!currentUser) return { added: 0, updated: 0, total: 0 };
    const result = await dataStore.importProjects(importedProjects, options);
    const nextYear =
      options.year && /^\d{4}$/.test(options.year) ? options.year : selectedYear;

    if (nextYear !== selectedYear) {
      setSelectedYear(nextYear);
    }

    const { scopedProjects, scopedKPIs, years } = await loadScopedYearData(
      currentUser,
      nextYear
    );
    setProjects(scopedProjects);
    setManualKPIs(scopedKPIs);
    setAvailableYears(years);
    setCustomYears(dataStore.loadCustomYears());
    return result;
  };

  // Dynamic lazy import keeps exceljs & jspdf out of the initial bundle
  const handleExport = async (format: 'excel' | 'pdf') => {
    if (isExporting || !currentUser) return;
    setIsExporting(true);
    try {
      const exportMod = await import('./exportUtils');
      if (activeView === 'kpi') {
        const emp = selectedKPIEmployee || visibleKPIEmployees[0] || '';
        if (format === 'excel') {
          await exportMod.exportKPIToExcel(baseProjects, manualKPIs, emp, selectedYear);
        } else {
          exportMod.exportKPIToPDF(baseProjects, manualKPIs, emp, selectedYear);
        }
        return;
      }

      if (format === 'excel') {
        await exportMod.exportToExcel(
          trackerProjects,
          currentUser.role,
          selectedYear,
          currentSection
        );
      } else {
        exportMod.exportToPDF(trackerProjects, currentUser.role, selectedYear);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveTeamUsers = async (nextUsers: UserAccount[]) => {
    const saved = await dataStore.saveTeamDirectory(nextUsers);
    setTeamUsers(saved);
    if (currentUser) {
      const updatedCurrent = getUserById(currentUser.id, saved);
      if (!updatedCurrent || !isUserActive(updatedCurrent)) {
        handleLogout();
      } else {
        setCurrentUser(updatedCurrent);
      }
    }
  };

  const handleDeactivateWithHandover = async (params: {
    userId: string;
    targetPicKey?: string;
    reason?: string;
  }): Promise<{ updatedCount: number; skippedClosedCount: number }> => {
    const check = canDeactivateUser(params.userId, teamUsers);
    if (!check.ok) {
      throw new Error(check.error || 'Tidak dapat menonaktifkan akun ini.');
    }

    const targetUser = getUserById(params.userId, teamUsers);
    if (!targetUser) {
      throw new Error('Akun tidak ditemukan.');
    }

    let handoverSummary = { updatedCount: 0, skippedClosedCount: 0 };
    if (params.targetPicKey && params.targetPicKey.trim()) {
      const result = await dataStore.handoverActiveProjects(
        targetUser.picKey,
        params.targetPicKey,
        params.reason
      );
      handoverSummary = {
        updatedCount: result.updatedCount,
        skippedClosedCount: result.skippedClosedCount,
      };
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const nextUsers = teamUsers.map((u) =>
      u.id === params.userId
        ? { ...u, status: 'inactive' as const, resignedAt: todayStr }
        : u
    );
    const savedUsers = await dataStore.saveTeamDirectory(nextUsers);
    setTeamUsers(savedUsers);

    if (currentUser && currentUser.id === params.userId) {
      handleLogout();
      return handoverSummary;
    }

    if (currentUser) {
      const [{ scopedProjects, scopedKPIs, years }, allUpdatedProjects] = await Promise.all([
        loadScopedYearData(currentUser, selectedYear, savedUsers),
        dataStore.listProjects({ year: 'All' }),
      ]);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      setAvailableYears(years);
      setAllTeamProjects(allUpdatedProjects);
    }

    return handoverSummary;
  };

  if (!currentUser || !permissions) {
    return <LoginScreen users={teamUsers} onSelectUser={handleLogin} />;
  }

  const sidebarScopeLabel =
    hasAllSectionAccess(currentUser.role)
      ? 'R&D Sections'
      : currentUser.role === 'Section Head'
      ? 'Akses Section'
      : 'Project Saya';

  const sectionScope: Section =
    hasAllSectionAccess(currentUser.role) ? 'All' : currentUser.section;

  return (
    <div className="flex h-screen w-full bg-[#F7F8FA] font-sans text-slate-800 overflow-hidden">
      <Sidebar
        currentSection={currentSection}
        accessibleSections={accessibleSections}
        scopeLabel={sidebarScopeLabel}
        onSectionChange={(sec) => {
          if (!accessibleSections.includes(sec)) return;
          setCurrentSection(sec);
          setDashboardFilter(null);
          setTrackerPicFilter('');
        }}
        activeView={activeView}
        onViewChange={(view) => {
          setActiveView(view);
          if (view === 'dashboard') {
            setDashboardFilter(null);
            setTrackerPicFilter('');
          }
          setIsSidebarOpen(false);
        }}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        slaCompliance={slaCompliance}
        canManageTeam={permissions.canManageTeam}
      />
      <main className="flex-1 flex flex-col overflow-hidden w-full">
        <Header
          currentUser={currentUser}
          permissions={permissions}
          onLogout={handleLogout}
          onExport={handleExport}
          isExporting={isExporting}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          onSearchSubmit={() => setActiveView('tracker')}
          onMenuClick={() => setIsSidebarOpen(true)}
          selectedYear={selectedYear}
          availableYears={availableYears}
          onYearChange={setSelectedYear}
          activeView={activeView}
          currentSection={currentSection}
          delayedProjects={delayedProjects}
          onNavigateToDelays={() => {
            setCurrentSection(hasAllSectionAccess(currentUser.role) ? 'All' : currentUser.section);
            setTrackerPicFilter('');
            setDashboardFilter('Critical Delays');
            setActiveView('tracker');
          }}
          onOpenYearManager={() => setIsYearModalOpen(true)}
          onExportJSON={() => handleDownloadYearlyJSON(selectedYear)}
        />
        {activeView === 'dashboard' ? (
          <Dashboard
            projects={baseProjects}
            role={currentUser.role}
            selectedYear={selectedYear}
            accessibleSections={accessibleSections}
            currentSection={currentSection}
            onSectionChange={(sec) => {
              if (!accessibleSections.includes(sec)) return;
              setCurrentSection(sec);
            }}
            manualKPIs={manualKPIs}
            onNavigateToProjects={(filter, section, pic) => {
              setDashboardFilter(filter);
              if (section && accessibleSections.includes(section)) {
                setCurrentSection(section);
              }
              setTrackerPicFilter(currentUser.role === 'PIC / Staff' ? '' : pic || '');
              setActiveView('tracker');
            }}
          />
        ) : activeView === 'tracker' ? (
          <ProjectTracker
            projects={trackerProjects}
            allProjects={baseProjects}
            availablePICs={masterPICs}
            onAddProject={handleAddProject}
            onUpdateProject={handleUpdateProject}
            onDeleteProject={handleDeleteProject}
            onImportExcelProjects={handleImportExcelProjects}
            currentUser={currentUser}
            permissions={permissions}
            currentSection={currentSection}
            accessibleSections={accessibleSections}
            selectedYear={selectedYear}
            dashboardFilter={dashboardFilter}
            onClearFilter={() => setDashboardFilter(null)}
            initialPicFilter={trackerPicFilter}
            teamUsers={teamUsers}
          />
        ) : activeView === 'support' ? (
          <SupportDataForm
            projects={baseProjects}
            manualKPIs={manualKPIs}
            selectedYear={selectedYear}
            allowedEmployees={visibleKPIEmployees}
            canEditBehavior={permissions.canEditBehaviorScore}
            onUpdate={handleSaveSupportData}
            teamUsers={teamUsers}
          />
        ) : activeView === 'team' && permissions.canManageTeam ? (
          <TeamManagement
            users={teamUsers}
            allProjects={allTeamProjects}
            currentUserId={currentUser.id}
            onSaveUsers={handleSaveTeamUsers}
            onDeactivateWithHandover={handleDeactivateWithHandover}
          />
        ) : (
          <PerformanceKPI
            projects={baseProjects}
            manualKPIs={manualKPIs}
            selectedYear={selectedYear}
            selectedEmployee={selectedKPIEmployee}
            onSelectEmployee={setSelectedKPIEmployee}
            allowedEmployees={visibleKPIEmployees}
            teamUsers={teamUsers}
          />
        )}
      </main>
      <YearDataModal
        isOpen={isYearModalOpen}
        onClose={() => setIsYearModalOpen(false)}
        currentRole={currentUser.role}
        sectionScope={sectionScope}
        selectedYear={selectedYear}
        availableYears={availableYears}
        customYears={customYears}
        projects={modalScopeData ? modalScopeData.projects : baseProjects}
        manualKPIs={modalScopeData ? modalScopeData.manualKPIs : manualKPIs}
        backupHistory={backupHistory}
        onSelectYear={setSelectedYear}
        onAddYear={handleAddYear}
        onDeleteYear={handleDeleteYear}
        onDownloadYearlyJSON={handleDownloadYearlyJSON}
        onRestoreBackup={handleRestoreYearlyBackup}
      />
    </div>
  );
}
