/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { ProjectTracker } from './components/ProjectTracker';
import { PerformanceKPI } from './components/PerformanceKPI';
import { SupportDataForm } from './components/SupportDataForm';
import { YearDataModal } from './components/YearDataModal';
import { LoginScreen } from './components/LoginScreen';
import { TeamManagement } from './components/TeamManagement';
import { MobileBottomNav } from './components/MobileBottomNav';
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
  filterProjectsByYear,
  getEffectiveProjectStatus,
  getMasterPICs,
  getSupportMonthKey,
} from './utils';
import {
  buildActiveBellAlerts,
  classifySheetGroup,
  getCurrentActiveStage,
  isProjectExtended,
} from './utils/dashboardAnalytics';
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

function filterManualKPIsByYear(
  manualKPIs: Record<string, EmployeeSupportData>,
  year: string
): Record<string, EmployeeSupportData> {
  if (!year || year === 'All') return manualKPIs;
  const scoped: Record<string, EmployeeSupportData> = {};
  Object.entries(manualKPIs || {}).forEach(([emp, empData]) => {
    const matched: EmployeeSupportData = {};
    Object.entries(empData || {}).forEach(([monthKey, mData]) => {
      if (monthKey.startsWith(`${year}-`)) {
        matched[monthKey] = mData;
      }
    });
    if (Object.keys(matched).length > 0) {
      scoped[emp] = matched;
    }
  });
  return scoped;
}

export default function App() {
  const [teamUsers, setTeamUsers] = useState<UserAccount[]>(() => dataStore.loadTeamDirectory());
  const teamUsersRef = useRef<UserAccount[]>(teamUsers);
  teamUsersRef.current = teamUsers;

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() =>
    resolveInitialUser(dataStore.loadTeamDirectory())
  );

  // Hydrate team directory via async contract on mount (ready for async Firestore `meta/teamDirectory`)
  useEffect(() => {
    let cancelled = false;
    dataStore.loadTeamDirectoryAsync().then((loadedUsers) => {
      if (cancelled) return;
      setTeamUsers(loadedUsers);
      setCurrentUser((prev) => {
        if (!prev) return resolveInitialUser(loadedUsers);
        const refreshed = getUserById(prev.id, loadedUsers);
        return refreshed && isUserActive(refreshed) ? refreshed : null;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
  const [initialProjectIdToOpen, setInitialProjectIdToOpen] = useState<string | null>(null);
  const [supportTarget, setSupportTarget] = useState<{ emp: string; month: string } | null>(null);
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

  // Helper to fetch scoped projects & KPIs for the active user + year (quota-efficient)
  const loadScopedYearData = useCallback(
    async (user: UserAccount, year: string, usersList: UserAccount[] = teamUsersRef.current) => {
      // Section Head uses indexed `section` query (never hits Firestore 30-item `in` limit);
      // PIC / Staff queries only their own 1 KPI doc; Manager/Admin queries the active year.
      const kpiFilter = hasAllSectionAccess(user.role)
        ? { year }
        : user.role === 'Section Head' && user.section !== 'All'
        ? { year, section: user.section }
        : { year, employeeKeys: [user.picKey] };

      const [scopedProjects, yearsMeta, rawKPIs] = await Promise.all([
        dataStore.listProjects({ year, user }),
        dataStore.getYearsMetadata(),
        dataStore.listKPIs(kpiFilter),
      ]);

      const scopedKPIs = hasAllSectionAccess(user.role)
        ? rawKPIs
        : filterManualKPIsForEmployees(
            rawKPIs,
            getVisibleKPIEmployees(user, scopedProjects, usersList)
          );

      return {
        scopedProjects,
        scopedKPIs,
        years: yearsMeta.years,
        customYears: yearsMeta.customYears,
      };
    },
    []
  );

  // Helper to fetch all-years scoped data ONLY for YearDataModal / JSON backup
  const loadAllYearsScopedData = useCallback(
    async (user: UserAccount, usersList: UserAccount[] = teamUsersRef.current) => {
      const kpiFilter = hasAllSectionAccess(user.role)
        ? { year: 'All' }
        : user.role === 'Section Head' && user.section !== 'All'
        ? { year: 'All', section: user.section }
        : { year: 'All', employeeKeys: [user.picKey] };

      const [allScopedProjects, rawKPIs] = await Promise.all([
        dataStore.listProjects({ year: 'All', user }),
        dataStore.listKPIs(kpiFilter),
      ]);

      if (hasAllSectionAccess(user.role)) {
        return { projects: allScopedProjects, manualKPIs: rawKPIs };
      }
      const allowedEmployees = getVisibleKPIEmployees(user, allScopedProjects, usersList);
      const scopedKPIs = filterManualKPIsForEmployees(rawKPIs, allowedEmployees);
      return { projects: allScopedProjects, manualKPIs: scopedKPIs };
    },
    []
  );

  // Load scoped active-year data when user identity/role/section or selectedYear changes
  const currentUserScopeKey = currentUser
    ? `${currentUser.id}|${currentUser.role}|${currentUser.section}|${currentUser.picKey}`
    : '';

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
      ({ scopedProjects, scopedKPIs, years, customYears: metaCustomYears }) => {
        if (cancelled) return;
        setProjects(scopedProjects);
        setManualKPIs(scopedKPIs);
        setAvailableYears(years);
        setCustomYears(metaCustomYears);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [currentUserScopeKey, selectedYear, loadScopedYearData]);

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
  }, [isYearModalOpen, currentUserScopeKey, loadAllYearsScopedData]);

  const masterPICs = useMemo(
    () =>
      getMasterPICs(
        projects,
        teamUsers.filter(isUserActive).map((u) => u.picKey)
      ),
    [projects, teamUsers]
  );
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
        filtered = filtered.filter((p) => {
          const eff = getEffectiveProjectStatus(p);
          return eff !== 'Completed' && eff !== 'Hold/Cancel';
        });
      } else if (dashboardFilter === 'Needs Attention') {
        const alertIds = new Set(
          buildActiveBellAlerts(filtered).map((item) => item.project.id)
        );
        filtered = filtered.filter((p) => alertIds.has(p.id));
      } else if (dashboardFilter === 'Critical Delays') {
        filtered = filtered.filter(
          (p) =>
            p.status !== 'Hold/Cancel' &&
            (p.delayDays > 0 || getEffectiveProjectStatus(p) === 'Overdue')
        );
      } else if (dashboardFilter === 'Extended') {
        filtered = filtered.filter((p) => isProjectExtended(p));
      } else if (dashboardFilter === 'Missing Review') {
        filtered = filtered.filter(
          (p) =>
            p.status === 'Completed' &&
            (!p.benefitResult?.trim() || !p.sensoricResult?.trim())
        );
      } else if (dashboardFilter === 'MAIN' || dashboardFilter === 'ADDITIONAL') {
        filtered = filtered.filter((p) => classifySheetGroup(p) === dashboardFilter);
      } else if (dashboardFilter.startsWith('Stage:')) {
        const stageIdx = parseInt(dashboardFilter.slice('Stage:'.length), 10);
        if (!Number.isNaN(stageIdx)) {
          filtered = filtered.filter(
            (p) =>
              p.status !== 'Completed' &&
              p.status !== 'Hold/Cancel' &&
              getCurrentActiveStage(p).stageIndex === stageIdx
          );
        }
      } else if (['Heavy', 'Medium', 'Easy'].includes(dashboardFilter)) {
        filtered = filtered.filter((p) => p.kategori === dashboardFilter);
      } else {
        filtered = filtered.filter((p) => getEffectiveProjectStatus(p) === dashboardFilter);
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

  const sectionScopedProjects = useMemo(
    () =>
      currentSection === 'All'
        ? baseProjects
        : baseProjects.filter((p) => p.section === currentSection),
    [baseProjects, currentSection]
  );

  const slaCompliance = useMemo(
    () => calculateOverallSLACompliance(sectionScopedProjects),
    [sectionScopedProjects]
  );

  const activeBellAlerts = useMemo(
    () => buildActiveBellAlerts(sectionScopedProjects),
    [sectionScopedProjects]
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

  // Granular 1-write CRUD handlers (Firebase Firestore-ready — ZERO full-DB scans on edits)
  const handleAddProject = async (newProject: Project) => {
    if (!currentUser) return;
    const saved = await dataStore.createProject(newProject);
    setModalScopeData(null);

    if (saved.year && /^\d{4}$/.test(saved.year)) {
      setAvailableYears((prev) =>
        prev.includes(saved.year!) ? prev : [...prev, saved.year!].sort()
      );
    }

    if (saved.year && saved.year !== selectedYear && selectedYear !== 'All') {
      setSelectedYear(saved.year);
    } else {
      setProjects((prev) => [...prev, saved]);
    }
  };

  const handleUpdateProject = async (updatedProject: Project) => {
    if (!currentUser) return;
    const saved = await dataStore.updateProject(updatedProject);
    setModalScopeData(null);

    if (saved.year && /^\d{4}$/.test(saved.year)) {
      setAvailableYears((prev) =>
        prev.includes(saved.year!) ? prev : [...prev, saved.year!].sort()
      );
    }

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
    setModalScopeData(null);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
  };

  const handleSaveSupportData = async (
    emp: string,
    year: string,
    month: string,
    data: MonthData
  ) => {
    const targetYear = year === 'All' ? String(new Date().getFullYear()) : year;
    const matchedEmp = teamUsersRef.current.find(
      (u) => u.picKey.trim().toUpperCase() === emp.trim().toUpperCase()
    );
    await dataStore.saveEmployeeMonthKPI(emp, targetYear, month, data, matchedEmp?.section);
    setModalScopeData(null);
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

    let meta = await dataStore.getYearsMetadata();
    let nextCustom = meta.customYears;
    let nextYears = meta.years;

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

    // Fetch ONCE for YearDataModal and derive active-year state in memory (zero double-fetch)
    const modalData = await loadAllYearsScopedData(currentUser);
    setModalScopeData(modalData);
    setProjects(filterProjectsByYear(modalData.projects, nextSelectedYear));
    setManualKPIs(filterManualKPIsByYear(modalData.manualKPIs, nextSelectedYear));

    return result;
  };

  const handleDownloadYearlyJSON = async (year: string): Promise<string> => {
    if (!currentUser) return '';
    const sectionScope: Section =
      hasAllSectionAccess(currentUser.role) ? 'All' : currentUser.section;

    let scopedProjects: Project[];
    let scopedKPIs: Record<string, EmployeeSupportData>;

    if (year === selectedYear) {
      // Reuse active-year data already in memory (0 extra reads)
      scopedProjects = baseProjects;
      scopedKPIs = manualKPIs;
    } else if (modalScopeData) {
      // Reuse already-fetched YearDataModal data in memory (0 extra reads)
      scopedProjects = filterProjectsByYear(modalScopeData.projects, year);
      scopedKPIs = filterManualKPIsByYear(modalScopeData.manualKPIs, year);
    } else {
      const kpiFilter = hasAllSectionAccess(currentUser.role)
        ? { year }
        : currentUser.role === 'Section Head' && currentUser.section !== 'All'
        ? { year, section: currentUser.section }
        : { year, employeeKeys: [currentUser.picKey] };

      const [fetchedProjects, rawKPIs] = await Promise.all([
        dataStore.listProjects({ year, user: currentUser }),
        dataStore.listKPIs(kpiFilter),
      ]);
      scopedProjects = fetchedProjects;
      scopedKPIs = hasAllSectionAccess(currentUser.role)
        ? rawKPIs
        : filterManualKPIsForEmployees(
            rawKPIs,
            getVisibleKPIEmployees(currentUser, fetchedProjects, teamUsersRef.current)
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

    // Fetch ONCE for YearDataModal + meta/years and derive active-year state in memory (zero double-fetch)
    const [meta, modalData] = await Promise.all([
      dataStore.getYearsMetadata(),
      loadAllYearsScopedData(currentUser),
    ]);
    setAvailableYears(meta.years);
    setCustomYears(meta.customYears);
    setModalScopeData(modalData);
    setProjects(filterProjectsByYear(modalData.projects, nextYear));
    setManualKPIs(filterManualKPIsByYear(modalData.manualKPIs, nextYear));
  };

  const handleImportExcelProjects = async (
    importedProjects: Project[],
    options: { mode: ExcelImportMode; section: WorkSection; year: string }
  ): Promise<{ added: number; updated: number; total: number }> => {
    if (!currentUser) return { added: 0, updated: 0, total: 0 };
    const result = await dataStore.importProjects(importedProjects, options);
    setModalScopeData(null);
    const nextYear =
      options.year && /^\d{4}$/.test(options.year) ? options.year : selectedYear;

    if (nextYear !== selectedYear) {
      setSelectedYear(nextYear);
    }

    const { scopedProjects, scopedKPIs, years, customYears: metaCustomYears } =
      await loadScopedYearData(currentUser, nextYear);
    setProjects(scopedProjects);
    setManualKPIs(scopedKPIs);
    setAvailableYears(years);
    setCustomYears(metaCustomYears);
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
      setModalScopeData(null);
      const { scopedProjects, scopedKPIs, years, customYears: metaCustomYears } =
        await loadScopedYearData(currentUser, selectedYear, savedUsers);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      setAvailableYears(years);
      setCustomYears(metaCustomYears);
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

  const handleViewChange = (view: AppView) => {
    setActiveView(view);
    if (view === 'dashboard') {
      setDashboardFilter(null);
      setTrackerPicFilter('');
    }
    if (view !== 'support') {
      setSupportTarget(null);
    }
    setIsSidebarOpen(false);
  };

  return (
    <div className="flex h-screen h-dvh w-full bg-[#F7F8FA] font-sans text-slate-800 overflow-hidden">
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
        onViewChange={handleViewChange}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        slaCompliance={slaCompliance}
        canManageTeam={permissions.canManageTeam}
      />
      <main className="flex-1 flex flex-col overflow-hidden w-full min-w-0">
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
          activeAlerts={activeBellAlerts}
          onOpenAlertProject={(project) => {
            setDashboardFilter(null);
            if (accessibleSections.includes(project.section)) {
              setCurrentSection(project.section);
            }
            setTrackerPicFilter('');
            setInitialProjectIdToOpen(project.id);
            setActiveView('tracker');
          }}
          onNavigateToDelays={() => {
            setCurrentSection(hasAllSectionAccess(currentUser.role) ? 'All' : currentUser.section);
            setTrackerPicFilter('');
            setDashboardFilter('Needs Attention');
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
            teamUsers={teamUsers}
            onNavigateToProjects={(filter, section, pic) => {
              setDashboardFilter(filter);
              if (section && accessibleSections.includes(section)) {
                setCurrentSection(section);
              }
              setTrackerPicFilter(currentUser.role === 'PIC / Staff' ? '' : pic || '');
              setActiveView('tracker');
            }}
            onOpenProject={(project) => {
              setDashboardFilter(null);
              if (accessibleSections.includes(project.section)) {
                setCurrentSection(project.section);
              }
              setTrackerPicFilter('');
              setInitialProjectIdToOpen(project.id);
              setActiveView('tracker');
            }}
            onNavigateToSupport={(picKey, month) => {
              setSupportTarget({ emp: picKey, month });
              setActiveView('support');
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
            initialSelectedProjectId={initialProjectIdToOpen}
            onConsumeInitialProject={() => setInitialProjectIdToOpen(null)}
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
            initialEmployee={supportTarget?.emp}
            initialMonth={supportTarget?.month}
            onConsumeInitialTarget={() => setSupportTarget(null)}
            teamUsers={teamUsers}
          />
        ) : activeView === 'team' && permissions.canManageTeam ? (
          <TeamManagement
            users={teamUsers}
            allProjects={baseProjects}
            selectedYear={selectedYear}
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
        <MobileBottomNav
          activeView={activeView}
          canManageTeam={permissions.canManageTeam}
          onViewChange={handleViewChange}
        />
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
