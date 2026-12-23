/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useFeedback } from './components/FeedbackProvider';
import {
  AppView,
  BackupRestoreOptions,
  Section,
  WorkSection,
  Project,
  EmployeeSupportData,
  ImportedSlaEntry,
  IPPImportPayload,
  IPPImportResultSummary,
  MonthData,
  PicProjectCounts,
  RestoreMode,
  SLAEntry,
  UserAccount,
  YearlyBackupPayload,
  YearsMetadataDoc,
} from './types';
import { ExcelImportMode } from './excelImport';
import {
  MONTHS,
  buildYearlyBackup,
  calculateOverallSLACompliance,
  filterManualKPIsForEmployees,
  getEffectiveProjectStatus,
  getMasterPICs,
  getMonthSupportData,
  getSupportMonthKey,
  getWibTodayISO,
} from './utils';
import { stripKPISnapshotFromMonths } from './ippReconcile';
import {
  buildActiveBellAlerts,
  classifySheetGroup,
  getCurrentActiveStage,
  isProjectExtended,
} from './utils/dashboardAnalytics';
import {
  canDeactivateUser,
  getAccessibleSections,
  getUserById,
  getUserPermissions,
  getVisibleKPIEmployees,
  hasAllSectionAccess,
  isUserActive,
} from './auth/users';
import { apiDataStore as dataStore } from './services/apiDataStore';
import type { SyncRevisions } from './services/dataStore';
import {
  consumeLatestAuthSyncRevision,
  fetchAuthenticatedUser,
  fetchDatabaseUsers,
  logoutSession,
  resetMemberPassword,
  syncDatabaseUsers,
} from './services/authClient';
import {
  FOCUS_SYNC_COOLDOWN_MS,
  SYNC_BROADCAST_CHANNEL,
  applyLocalMutationRevision,
  computeNextSyncIntervalMs,
  getRelatedYearsToInvalidate,
  shouldReloadForRevision,
  shouldRunSyncCheck,
} from './utils/syncScheduler';
import { selectDefaultEmployeeWithData } from './utils/kpiViewHelpers';
import {
  SIDEBAR_AUTO_COLLAPSE_MAX_WIDTH,
  shouldAutoCollapseSidebar,
} from './utils/layoutHelpers';
import {
  isProjectConflictError,
  mergeYearsMetadataState,
  normalizeYearsMetadata,
} from './utils/apiResponseGuard';
import {
  hasSkipTourQueryParam,
  readGuideRecord,
  shouldAutoLaunchTour,
  writeGuideRecord,
} from './utils/guideEngine';

const Dashboard = lazy(() =>
  import('./components/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const ProjectTracker = lazy(() =>
  import('./components/ProjectTracker').then((m) => ({ default: m.ProjectTracker }))
);
const PerformanceKPI = lazy(() =>
  import('./components/PerformanceKPI').then((m) => ({ default: m.PerformanceKPI }))
);
const SupportDataForm = lazy(() =>
  import('./components/SupportDataForm').then((m) => ({ default: m.SupportDataForm }))
);
const TeamManagement = lazy(() =>
  import('./components/TeamManagement').then((m) => ({ default: m.TeamManagement }))
);
const YearDataModal = lazy(() =>
  import('./components/YearDataModal').then((m) => ({ default: m.YearDataModal }))
);
const KPIExportModal = lazy(() =>
  import('./components/KPIExportModal').then((m) => ({ default: m.KPIExportModal }))
);
const ImportIPPModal = lazy(() =>
  import('./components/ImportIPPModal').then((m) => ({ default: m.ImportIPPModal }))
);
const ChangePasswordModal = lazy(() =>
  import('./components/ChangePasswordModal').then((m) => ({ default: m.ChangePasswordModal }))
);
const AdminSystemPanel = lazy(() =>
  import('./components/AdminSystemPanel').then((m) => ({ default: m.AdminSystemPanel }))
);
const SpotlightTourOverlay = lazy(() =>
  import('./components/SpotlightTourOverlay').then((m) => ({
    default: m.SpotlightTourOverlay,
  }))
);
const QuickGuideDrawer = lazy(() =>
  import('./components/QuickGuideDrawer').then((m) => ({
    default: m.QuickGuideDrawer,
  }))
);

interface YearCacheEntry {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
}

export default function App() {
  const initialUsersRef = useRef<UserAccount[] | null>(null);
  if (!initialUsersRef.current) {
    initialUsersRef.current = dataStore.loadTeamDirectory();
  }

  const [teamUsers, setTeamUsers] = useState<UserAccount[]>(() => initialUsersRef.current!);
  const teamUsersRef = useRef<UserAccount[]>(teamUsers);
  teamUsersRef.current = teamUsers;

  const { showToast } = useFeedback();
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const currentUserRef = useRef<UserAccount | null>(currentUser);
  currentUserRef.current = currentUser;
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [isYearSwitching, setIsYearSwitching] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [defaultPasswordConfigured, setDefaultPasswordConfigured] = useState<boolean | null>(null);

  // Year & user-scoped data + client-side year cache (0 extra reads when switching back to a loaded year)
  const yearDataCacheRef = useRef<Map<string, YearCacheEntry>>(new Map());
  const bootstrappedSyncKeyRef = useRef<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [manualKPIs, setManualKPIs] = useState<Record<string, EmployeeSupportData>>({});
  const projectsRef = useRef<Project[]>(projects);
  projectsRef.current = projects;
  const manualKPIsRef = useRef<Record<string, EmployeeSupportData>>(manualKPIs);
  manualKPIsRef.current = manualKPIs;
  const [yearsMetadata, setYearsMetadata] = useState<YearsMetadataDoc | null>(null);
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [customYears, setCustomYears] = useState<string[]>(() => dataStore.loadCustomYears());
  const [backupHistory, setBackupHistory] = useState<Record<string, string>>(() =>
    dataStore.loadBackupHistory()
  );
  // Quota-safe on-demand PIC count cache (fetched ONLY when Handover/Edit modal opens for a specific member)
  const [picCountsCache, setPicCountsCache] = useState<Record<string, PicProjectCounts>>({});
  // Global async error banner so failed saves NEVER silently masquerade as success
  const [operationError, setOperationError] = useState<string | null>(null);
  // Synced ref of ProjectTracker's currently visible filtered rows so Header Export matches screen 1:1
  const trackerVisibleProjectsRef = useRef<Project[] | null>(null);
  // Quota-saving auto-sync watermark refs (year & domain-scoped D1 check via GET /api/sync?year=...)
  const lastSyncRevsRef = useRef<SyncRevisions | null>(null);
  const lastSyncCheckAtRef = useRef<number>(0);
  const lastActivityAtRef = useRef<number>(Date.now());
  const syncInFlightRef = useRef<boolean>(false);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

  const [currentSection, setCurrentSection] = useState<Section>('All');
  const [selectedYear, setSelectedYear] = useState<string>(() => dataStore.loadSelectedYear('2026'));
  const initialSelectedYearRef = useRef<string>(selectedYear);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? shouldAutoCollapseSidebar(window.innerWidth) : false
  );
  const [isYearModalOpen, setIsYearModalOpen] = useState(false);
  const [isKPIExportModalOpen, setIsKPIExportModalOpen] = useState(false);
  const [isImportIPPModalOpen, setIsImportIPPModalOpen] = useState(false);
  const [dashboardFilter, setDashboardFilter] = useState<string | null>(null);
  const [trackerPicFilter, setTrackerPicFilter] = useState<string>('');
  const [initialProjectIdToOpen, setInitialProjectIdToOpen] = useState<string | null>(null);
  const [supportTarget, setSupportTarget] = useState<{ emp: string; month: string } | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isMustChangePasswordDismissed, setIsMustChangePasswordDismissed] = useState(false);
  const [isProdSecretBannerDismissed, setIsProdSecretBannerDismissed] = useState(false);
  const [isQuickGuideOpen, setIsQuickGuideOpen] = useState(false);
  const [spotlightTourState, setSpotlightTourState] = useState<{
    open: boolean;
    mode: 'welcome' | 'steps';
  }>({ open: false, mode: 'welcome' });
  const autoTriggeredTourUserRef = useRef<string | null>(null);

  // Auto-launch Interactive Spotlight Tour once on first login per user (0 server/D1 calls)
  useEffect(() => {
    if (!currentUser) {
      autoTriggeredTourUserRef.current = null;
      setIsQuickGuideOpen(false);
      setSpotlightTourState({ open: false, mode: 'welcome' });
      return;
    }
    if (isRestoringSession || isYearSwitching) return;
    if (autoTriggeredTourUserRef.current === currentUser.id) return;

    const hasBlockingModal =
      isChangePasswordOpen ||
      isYearModalOpen ||
      isKPIExportModalOpen ||
      isImportIPPModalOpen ||
      isQuickGuideOpen ||
      spotlightTourState.open;

    const skipAutostartParam =
      typeof window !== 'undefined' ? hasSkipTourQueryParam(window.location.search) : false;

    const canAutoStart = shouldAutoLaunchTour({
      user: currentUser,
      record: readGuideRecord(currentUser.id),
      hasBlockingModal,
      skipAutostartParam,
    });

    if (!canAutoStart) return;

    const timer = window.setTimeout(() => {
      autoTriggeredTourUserRef.current = currentUser.id;
      setSpotlightTourState({ open: true, mode: 'welcome' });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    currentUser,
    isRestoringSession,
    isYearSwitching,
    isChangePasswordOpen,
    isYearModalOpen,
    isKPIExportModalOpen,
    isImportIPPModalOpen,
    isQuickGuideOpen,
    spotlightTourState.open,
  ]);

  // Auto-collapse sidebar when viewport enters laptop/narrow desktop range (< 1280px, e.g. 1024px)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(max-width: ${SIDEBAR_AUTO_COLLAPSE_MAX_WIDTH}px)`);
    const handleViewportChange = (event: MediaQueryListEvent) => {
      setIsSidebarCollapsed(event.matches);
    };
    setIsSidebarCollapsed(mq.matches);
    mq.addEventListener('change', handleViewportChange);
    return () => mq.removeEventListener('change', handleViewportChange);
  }, []);

  // Persist lightweight UI preferences locally (session auth stays in HttpOnly cookie + memory)
  useEffect(() => {
    dataStore.persistSelectedYear(selectedYear);
  }, [selectedYear]);

  useEffect(() => {
    dataStore.persistBackupHistory(backupHistory);
  }, [backupHistory]);

  const currentUserScopeKey = currentUser
    ? `${currentUser.id}|${currentUser.role}|${currentUser.section}|${currentUser.picKey}`
    : '';

  const makeCacheKey = useCallback(
    (scopeKey: string, year: string) => `${scopeKey}::${year}`,
    []
  );

  const applyYearsMetadata = useCallback(
    (
      rawMeta: YearsMetadataDoc | null | undefined,
      options: { preserveStats?: boolean } = {}
    ): YearsMetadataDoc | null => {
      const normalized = normalizeYearsMetadata(rawMeta);
      if (!normalized) return null;
      setYearsMetadata((prev) => mergeYearsMetadataState(prev, normalized, options));
      setAvailableYears(normalized.years);
      setCustomYears(normalized.customYears);
      if (normalized.backupHistory && Object.keys(normalized.backupHistory).length > 0) {
        setBackupHistory(normalized.backupHistory);
      }
      return normalized;
    },
    []
  );

  const applyBootstrapPayload = useCallback(
    (boot: Awaited<ReturnType<NonNullable<typeof dataStore.bootstrapWorkspace>>>) => {
      if (!boot.authenticated || !boot.user) return false;
      const bootUser = boot.user;
      const resolvedYear = boot.resolvedYear || initialSelectedYearRef.current;
      const scopeKey = `${bootUser.id}|${bootUser.role}|${bootUser.section}|${bootUser.picKey}`;
      const cacheKey = makeCacheKey(scopeKey, resolvedYear);
      const bootProjects = boot.projects || [];
      const bootKPIs = boot.manualKPIs || {};

      yearDataCacheRef.current.set(cacheKey, {
        projects: bootProjects,
        manualKPIs: bootKPIs,
      });

      if (boot.syncRevisions) {
        lastSyncRevsRef.current = boot.syncRevisions;
        lastSyncCheckAtRef.current = Date.now();
        bootstrappedSyncKeyRef.current = cacheKey;
      }

      if (boot.users && boot.users.length > 0) {
        setTeamUsers(boot.users);
        void dataStore.saveTeamDirectory(boot.users);
      }

      setProjects(bootProjects);
      setManualKPIs(bootKPIs);
      applyYearsMetadata(boot.yearsMetadata);
      setSelectedYear(resolvedYear);
      setCurrentSection(hasAllSectionAccess(bootUser.role) ? 'All' : bootUser.section);
      setDefaultPasswordConfigured(
        typeof boot.defaultPasswordConfigured === 'boolean' ? boot.defaultPasswordConfigured : null
      );
      setCurrentUser(bootUser);
      return true;
    },
    [applyYearsMetadata, makeCacheKey]
  );

  // Automatically restore authenticated session + initial workspace in 1 single /api/bootstrap request
  useEffect(() => {
    let cancelled = false;
    const runInitialBootstrap = async () => {
      if (dataStore.bootstrapWorkspace) {
        try {
          const boot = await dataStore.bootstrapWorkspace({
            year: initialSelectedYearRef.current,
            optional: true,
          });
          if (cancelled) return;
          if (boot.authenticated && boot.user) {
            applyBootstrapPayload(boot);
          }
          return;
        } catch {
          // Fall back cleanly to legacy auth check if bootstrap is temporarily unavailable
        }
      }

      const restoredUser = await fetchAuthenticatedUser();
      if (cancelled || !restoredUser) return;
      setCurrentUser(restoredUser);
      setCurrentSection(hasAllSectionAccess(restoredUser.role) ? 'All' : restoredUser.section);
      void fetchDatabaseUsers()
        .then(async (dbUsers) => {
          if (cancelled || dbUsers.length === 0) return;
          setTeamUsers(dbUsers);
          await dataStore.saveTeamDirectory(dbUsers);
          const refreshed = getUserById(restoredUser.id, dbUsers);
          if (!cancelled && refreshed && isUserActive(refreshed)) {
            setCurrentUser(refreshed);
          }
        })
        .catch(() => {
          // Keep cached team directory if unavailable
        });
    };

    void runInitialBootstrap().finally(() => {
      if (!cancelled) {
        setIsRestoringSession(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applyBootstrapPayload]);

  // Helper to fetch scoped projects & KPIs for the active user + year (quota-efficient & parallelized)
  const loadScopedYearData = useCallback(
    async (user: UserAccount, year: string, usersList: UserAccount[] = teamUsersRef.current) => {
      if (hasAllSectionAccess(user.role)) {
        const [scopedProjects, rawKPIs, yearsMeta] = await Promise.all([
          dataStore.listProjects({ year, user }),
          dataStore.listKPIs({ year }),
          dataStore.getYearsMetadata({ light: true }),
        ]);
        return {
          scopedProjects,
          scopedKPIs: rawKPIs,
          yearsMeta,
        };
      }

      const [scopedProjects, yearsMeta] = await Promise.all([
        dataStore.listProjects({ year, user }),
        dataStore.getYearsMetadata({ light: true }),
      ]);

      // For Section Head, include collaborating/transferred PICs who worked on this section's projects
      const visibleEmployees = getVisibleKPIEmployees(user, scopedProjects, usersList);

      const kpiFilter =
        user.role === 'Section Head' && user.section !== 'All'
          ? visibleEmployees.length > 0 && visibleEmployees.length <= 30
            ? { year, employeeKeys: visibleEmployees }
            : { year, section: user.section }
          : { year, employeeKeys: [user.picKey] };

      const rawKPIs = await dataStore.listKPIs(kpiFilter);
      const scopedKPIs = filterManualKPIsForEmployees(rawKPIs, visibleEmployees);

      return {
        scopedProjects,
        scopedKPIs,
        yearsMeta,
      };
    },
    []
  );

  // Load scoped active-year data (served immediately from yearDataCacheRef if already loaded)
  useEffect(() => {
    if (!currentUser) {
      setProjects([]);
      setManualKPIs({});
      setAvailableYears([]);
      setYearsMetadata(null);
      setPicCountsCache({});
      setIsYearSwitching(false);
      yearDataCacheRef.current.clear();
      return;
    }

    const cacheKey = makeCacheKey(currentUserScopeKey, selectedYear);
    const cached = yearDataCacheRef.current.get(cacheKey);
    if (cached) {
      setProjects(cached.projects);
      setManualKPIs(cached.manualKPIs);
      setIsYearSwitching(false);
      return;
    }

    let cancelled = false;
    setIsYearSwitching(true);
    loadScopedYearData(currentUser, selectedYear)
      .then(({ scopedProjects, scopedKPIs, yearsMeta }) => {
        if (cancelled) return;
        yearDataCacheRef.current.set(cacheKey, {
          projects: scopedProjects,
          manualKPIs: scopedKPIs,
        });
        setProjects(scopedProjects);
        setManualKPIs(scopedKPIs);
        applyYearsMetadata(yearsMeta);
      })
      .catch(() => {
        if (!cancelled) {
          setOperationError('Gagal memuat data proyek dan KPI. Silakan muat ulang halaman.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsYearSwitching(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUserScopeKey, selectedYear, loadScopedYearData, makeCacheKey, applyYearsMetadata]);

  const notifyWorkspaceMutated = useCallback(
    (
      scopes: Array<'projects' | 'kpis' | 'years' | 'users'> = ['projects'],
      options: { yearScope?: 'year' | 'all' | 'both' } = {}
    ) => {
      const piggybackedRev =
        dataStore.consumeLatestMutationRevision?.() || consumeLatestAuthSyncRevision();
      if (piggybackedRev) {
        const prev = lastSyncRevsRef.current;
        if (prev) {
          lastSyncRevsRef.current = applyLocalMutationRevision(
            prev,
            piggybackedRev,
            scopes,
            selectedYear,
            options
          );
        }
        lastSyncCheckAtRef.current = Date.now();
      } else if (dataStore.getSyncRevisions) {
        dataStore
          .getSyncRevisions(selectedYear)
          .then((revs) => {
            if (revs) lastSyncRevsRef.current = revs;
          })
          .catch(() => {});
      }
      try {
        syncChannelRef.current?.postMessage({ type: 'mutated', at: Date.now() });
      } catch {
        // BroadcastChannel may be unavailable in restricted contexts
      }
    },
    [selectedYear]
  );

  // Quota-efficient background auto-sync with adaptive active/idle polling:
  // Active session: 90s | Idle (>= 3m without input): 5m | Tab focus/online: 10s cooldown.
  // Checks year & domain-scoped watermarks (`GET /api/sync?year=...`) and reloads ONLY changed slices.
  useEffect(() => {
    if (!currentUserScopeKey || !dataStore.getSyncRevisions) {
      lastSyncRevsRef.current = null;
      lastSyncCheckAtRef.current = 0;
      return;
    }

    let cancelled = false;
    let pollTimerId: number | null = null;
    const getRevs = dataStore.getSyncRevisions;
    const activeCacheKey = makeCacheKey(currentUserScopeKey, selectedYear);

    // Reuse sync watermark piggybacked from /api/bootstrap (0 extra requests on startup/login)
    if (bootstrappedSyncKeyRef.current === activeCacheKey && lastSyncRevsRef.current) {
      bootstrappedSyncKeyRef.current = null;
    } else {
      // Reset baseline for the newly active year without triggering a full reload
      lastSyncRevsRef.current = null;
      getRevs(selectedYear)
        .then((revs) => {
          if (!cancelled && revs) {
            lastSyncRevsRef.current = revs;
            lastSyncCheckAtRef.current = Date.now();
          }
        })
        .catch(() => {});
    }

    const runSyncCheck = async (bypassCooldown = false) => {
      const activeUser = currentUserRef.current;
      const now = Date.now();
      const canRun = shouldRunSyncCheck({
        isAuthenticated: Boolean(activeUser),
        isVisible: typeof document === 'undefined' ? true : document.visibilityState === 'visible',
        isOnline: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
        isInFlight: syncInFlightRef.current,
        nowMs: now,
        lastCheckedAtMs: lastSyncCheckAtRef.current,
        minCooldownMs: bypassCooldown ? 0 : FOCUS_SYNC_COOLDOWN_MS,
      });
      if (!canRun || !activeUser) return;

      syncInFlightRef.current = true;
      lastSyncCheckAtRef.current = now;
      try {
        const incoming = await getRevs(selectedYear);
        if (cancelled) return;
        const prev = lastSyncRevsRef.current;
        if (prev === null) {
          lastSyncRevsRef.current = incoming;
          return;
        }
        if (!shouldReloadForRevision(prev.revision, incoming.revision)) {
          return;
        }

        const projectsChanged = shouldReloadForRevision(prev.projectsRev, incoming.projectsRev);
        const kpisChanged = shouldReloadForRevision(prev.kpisRev, incoming.kpisRev);
        const yearsChanged = shouldReloadForRevision(prev.yearsRev, incoming.yearsRev);
        const usersChanged = shouldReloadForRevision(prev.usersRev, incoming.usersRev);
        lastSyncRevsRef.current = incoming;

        // If the mutation happened in another year, invalidate only other-year caches & skip all reloads!
        const activeCacheKey = makeCacheKey(currentUserScopeKey, selectedYear);
        for (const key of Array.from(yearDataCacheRef.current.keys())) {
          if (key !== activeCacheKey) {
            yearDataCacheRef.current.delete(key);
          }
        }
        if (!projectsChanged && !kpisChanged && !yearsChanged && !usersChanged) {
          return;
        }

        if (projectsChanged) {
          setPicCountsCache({});
        }

        const [nextProjects, nextYearsMeta, dbUsers] = await Promise.all([
          projectsChanged
            ? dataStore.listProjects({ year: selectedYear, user: activeUser })
            : Promise.resolve(null),
          yearsChanged
            ? dataStore.getYearsMetadata({ light: true })
            : Promise.resolve(null),
          usersChanged
            ? fetchDatabaseUsers().catch(() => null)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;

        let effectiveUsers = teamUsersRef.current;
        let effectiveUser = activeUser;
        if (dbUsers && dbUsers.length > 0) {
          effectiveUsers = dbUsers;
          setTeamUsers(dbUsers);
          void dataStore.saveTeamDirectory(dbUsers);
          const refreshedUser = getUserById(activeUser.id, dbUsers);
          if (!refreshedUser || !isUserActive(refreshedUser)) {
            void logoutSession();
            setCurrentUser(null);
            return;
          }
          effectiveUser = refreshedUser;
          if (
            refreshedUser.role !== activeUser.role ||
            refreshedUser.section !== activeUser.section ||
            refreshedUser.picKey !== activeUser.picKey ||
            refreshedUser.fullName !== activeUser.fullName ||
            refreshedUser.mustChangePassword !== activeUser.mustChangePassword
          ) {
            setCurrentUser(refreshedUser);
          }
        }

        const resolvedProjects = nextProjects ?? projectsRef.current;
        let resolvedKPIs = manualKPIsRef.current;

        if (kpisChanged) {
          if (hasAllSectionAccess(effectiveUser.role)) {
            resolvedKPIs = await dataStore.listKPIs({ year: selectedYear });
          } else {
            const visibleEmployees = getVisibleKPIEmployees(
              effectiveUser,
              resolvedProjects,
              effectiveUsers
            );
            const kpiFilter =
              effectiveUser.role === 'Section Head' && effectiveUser.section !== 'All'
                ? visibleEmployees.length > 0 && visibleEmployees.length <= 30
                  ? { year: selectedYear, employeeKeys: visibleEmployees }
                  : { year: selectedYear, section: effectiveUser.section }
                : { year: selectedYear, employeeKeys: [effectiveUser.picKey] };
            const rawKPIs = await dataStore.listKPIs(kpiFilter);
            resolvedKPIs = filterManualKPIsForEmployees(rawKPIs, visibleEmployees);
          }
          if (cancelled) return;
        }

        if (projectsChanged || kpisChanged) {
          yearDataCacheRef.current.set(activeCacheKey, {
            projects: resolvedProjects,
            manualKPIs: resolvedKPIs,
          });
        }
        if (projectsChanged) {
          setProjects(resolvedProjects);
        }
        if (kpisChanged) {
          setManualKPIs(resolvedKPIs);
        }
        if (nextYearsMeta) {
          applyYearsMetadata(nextYearsMeta, { preserveStats: true });
        }
      } catch {
        // Silently ignore transient offline/network blips during background sync
      } finally {
        syncInFlightRef.current = false;
      }
    };

    const scheduleNextPoll = () => {
      if (cancelled) return;
      if (pollTimerId !== null) {
        window.clearTimeout(pollTimerId);
      }
      const nextDelay = computeNextSyncIntervalMs({
        nowMs: Date.now(),
        lastActivityAtMs: lastActivityAtRef.current,
      });
      pollTimerId = window.setTimeout(() => {
        void runSyncCheck(false).finally(() => {
          scheduleNextPoll();
        });
      }, nextDelay);
    };

    const markUserActivity = () => {
      lastActivityAtRef.current = Date.now();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        markUserActivity();
        void runSyncCheck(false);
        scheduleNextPoll();
      }
    };
    const handleFocusOrOnline = () => {
      markUserActivity();
      void runSyncCheck(false);
    };

    scheduleNextPoll();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocusOrOnline);
    window.addEventListener('online', handleFocusOrOnline);
    window.addEventListener('pointerdown', markUserActivity, { passive: true });
    window.addEventListener('keydown', markUserActivity, { passive: true });

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(SYNC_BROADCAST_CHANNEL);
        syncChannelRef.current = channel;
        channel.onmessage = () => {
          void runSyncCheck(true);
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      cancelled = true;
      if (pollTimerId !== null) {
        window.clearTimeout(pollTimerId);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocusOrOnline);
      window.removeEventListener('online', handleFocusOrOnline);
      window.removeEventListener('pointerdown', markUserActivity);
      window.removeEventListener('keydown', markUserActivity);
      if (channel) {
        channel.close();
        if (syncChannelRef.current === channel) {
          syncChannelRef.current = null;
        }
      }
    };
  }, [currentUserScopeKey, selectedYear, loadScopedYearData, makeCacheKey, applyYearsMetadata]);

  // Keep selectedYear valid whenever availableYears updates (never override explicit 'All' view)
  useEffect(() => {
    if (selectedYear !== 'All' && availableYears.length > 0 && !availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[availableYears.length - 1]);
    }
  }, [availableYears, selectedYear]);

  // Refresh lightweight `meta/years` (1 single read, zero project/KPI scans) when YearDataModal opens
  useEffect(() => {
    if (!isYearModalOpen || !currentUser) return;
    let cancelled = false;
    dataStore
      .getYearsMetadata()
      .then((meta) => {
        if (cancelled) return;
        applyYearsMetadata(meta);
      })
      .catch(() => {
        if (!cancelled) {
          setOperationError('Gagal membaca ringkasan arsip tahun.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isYearModalOpen, currentUserScopeKey, applyYearsMetadata]);

  // Quota-safe on-demand PIC count loader (ONLY called when user clicks Handover/Edit on a specific member)
  const handleFetchPicCounts = useCallback(
    async (picKey: string): Promise<PicProjectCounts> => {
      const norm = picKey.trim().toUpperCase();
      if (!norm) return { active: 0, closed: 0 };
      if (picCountsCache[norm]) return picCountsCache[norm];
      const counts = await dataStore.getPicProjectCounts(norm);
      setPicCountsCache((prev) => ({ ...prev, [norm]: counts }));
      return counts;
    },
    [picCountsCache]
  );

  const masterPICs = useMemo(
    () =>
      getMasterPICs(
        projects,
        teamUsers.filter(isUserActive).map((u) => u.picKey)
      ),
    [projects, teamUsers]
  );
  const [selectedKPIEmployee, setSelectedKPIEmployee] = useState<string>('');
  const hasManualKPIEmployeeRef = useRef(false);

  const handleManualSelectKPIEmployee = useCallback((emp: string) => {
    hasManualKPIEmployeeRef.current = true;
    setSelectedKPIEmployee(emp);
  }, []);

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

  // Smart default: pick first visible PIC that actually has projects or manual KPI data in the active year/section
  const defaultKPIEmployee = useMemo(
    () =>
      selectDefaultEmployeeWithData({
        employees: visibleKPIEmployees,
        projects: baseProjects,
        manualKPIs,
        selectedYear,
        currentSection,
      }),
    [visibleKPIEmployees, baseProjects, manualKPIs, selectedYear, currentSection]
  );

  useEffect(() => {
    hasManualKPIEmployeeRef.current = false;
  }, [selectedYear, currentUserScopeKey]);

  useEffect(() => {
    if (visibleKPIEmployees.length === 0) return;
    if (
      !selectedKPIEmployee ||
      !visibleKPIEmployees.includes(selectedKPIEmployee) ||
      (!hasManualKPIEmployeeRef.current && selectedKPIEmployee !== defaultKPIEmployee)
    ) {
      setSelectedKPIEmployee(defaultKPIEmployee);
    }
  }, [visibleKPIEmployees, selectedKPIEmployee, defaultKPIEmployee]);

  // Search term applies ONLY to ProjectTracker (never distorts Dashboard/KPI/SLA)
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
        filtered = filtered.filter((p) => {
          const eff = getEffectiveProjectStatus(p);
          return eff !== 'Hold/Cancel' && (p.delayDays > 0 || eff === 'Overdue');
        });
      } else if (dashboardFilter === 'Extended') {
        filtered = filtered.filter((p) => isProjectExtended(p));
      } else if (dashboardFilter === 'Missing Review') {
        filtered = filtered.filter(
          (p) =>
            getEffectiveProjectStatus(p) === 'Completed' &&
            (!p.benefitResult?.trim() || !p.sensoricResult?.trim())
        );
      } else if (
        dashboardFilter === 'MAIN' ||
        dashboardFilter === 'ADDITIONAL' ||
        dashboardFilter === 'ADDITIONAL_PANEL_MI'
      ) {
        filtered = filtered.filter((p) => classifySheetGroup(p) === dashboardFilter);
      } else if (dashboardFilter.startsWith('Stage:')) {
        const stageIdx = parseInt(dashboardFilter.slice('Stage:'.length), 10);
        if (!Number.isNaN(stageIdx)) {
          filtered = filtered.filter((p) => {
            const eff = getEffectiveProjectStatus(p);
            return (
              eff !== 'Completed' &&
              eff !== 'Hold/Cancel' &&
              getCurrentActiveStage(p).stageIndex === stageIdx
            );
          });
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

  const syncYearCache = useCallback(
    (year: string, nextProjects: Project[], nextKPIs: Record<string, EmployeeSupportData>) => {
      if (!currentUserScopeKey) return;
      yearDataCacheRef.current.set(makeCacheKey(currentUserScopeKey, year), {
        projects: nextProjects,
        manualKPIs: nextKPIs,
      });
    },
    [currentUserScopeKey, makeCacheKey]
  );

  const invalidateYearCacheEntry = useCallback(
    (year?: string) => {
      if (!year) {
        yearDataCacheRef.current.clear();
        return;
      }
      if (!currentUserScopeKey) return;
      yearDataCacheRef.current.delete(makeCacheKey(currentUserScopeKey, year));
    },
    [currentUserScopeKey, makeCacheKey]
  );

  const invalidateRelatedYearCaches = useCallback(
    (mutatedYears: Array<string | undefined | null> = [], includeAdjacent = false) => {
      if (!currentUserScopeKey) return;
      const toClear = getRelatedYearsToInvalidate({
        selectedYear,
        mutatedYears,
        includeAdjacent,
      });
      for (const yr of toClear) {
        yearDataCacheRef.current.delete(makeCacheKey(currentUserScopeKey, yr));
      }
    },
    [currentUserScopeKey, makeCacheKey, selectedYear]
  );

  const refreshYearsMetaQuietly = useCallback(async () => {
    const meta = await dataStore.getYearsMetadata({ light: true });
    applyYearsMetadata(meta, { preserveStats: true });
  }, [applyYearsMetadata]);

  const handleLogin = (user: UserAccount) => {
    yearDataCacheRef.current.clear();
    bootstrappedSyncKeyRef.current = null;
    hasManualKPIEmployeeRef.current = false;
    setSelectedKPIEmployee('');
    setPicCountsCache({});
    setOperationError(null);
    setIsChangePasswordOpen(false);
    setDefaultPasswordConfigured(null);
    setActiveView('dashboard');
    setDashboardFilter(null);
    setTrackerPicFilter('');
    setSearchTerm('');
    setIsYearModalOpen(false);

    // Load team directory + scoped projects + KPIs + years + syncRevisions in 1 single /api/bootstrap request
    if (dataStore.bootstrapWorkspace) {
      setIsRestoringSession(true);
      void dataStore
        .bootstrapWorkspace({ year: selectedYear })
        .then((boot) => {
          if (boot.authenticated && boot.user) {
            applyBootstrapPayload(boot);
          } else {
            setCurrentSection(hasAllSectionAccess(user.role) ? 'All' : user.section);
            setCurrentUser(user);
          }
        })
        .catch(() => {
          setCurrentSection(hasAllSectionAccess(user.role) ? 'All' : user.section);
          setCurrentUser(user);
        })
        .finally(() => {
          setIsRestoringSession(false);
        });
      return;
    }

    setCurrentUser(user);
    setCurrentSection(hasAllSectionAccess(user.role) ? 'All' : user.section);

    // Fallback: sync latest team directory from the database right after authenticated login
    void fetchDatabaseUsers()
      .then(async (dbUsers) => {
        if (dbUsers.length === 0) return;
        setTeamUsers(dbUsers);
        await dataStore.saveTeamDirectory(dbUsers);
        const refreshed = getUserById(user.id, dbUsers);
        if (refreshed && isUserActive(refreshed)) {
          setCurrentUser(refreshed);
        }
      })
      .catch(() => {
        // Keep local directory cache if offline
      });
  };

  const handleLogout = () => {
    void logoutSession();
    void dataStore.saveTeamDirectory([]);
    setTeamUsers([]);
    yearDataCacheRef.current.clear();
    bootstrappedSyncKeyRef.current = null;
    hasManualKPIEmployeeRef.current = false;
    setSelectedKPIEmployee('');
    setPicCountsCache({});
    setOperationError(null);
    setIsMustChangePasswordDismissed(false);
    setIsProdSecretBannerDismissed(false);
    setIsChangePasswordOpen(false);
    setDefaultPasswordConfigured(null);
    setCurrentUser(null);
    setIsYearModalOpen(false);
    setSearchTerm('');
    setDashboardFilter(null);
    setTrackerPicFilter('');
  };

  // Granular 1-write CRUD handlers with async error surfacing & ZERO meta/years re-scans on same-year edits
  const handleAddProject = async (newProject: Project) => {
    if (!currentUser) return;
    try {
      setOperationError(null);
      const saved = await dataStore.createProject(newProject);
      setPicCountsCache({});
      invalidateRelatedYearCaches([saved.year]);

      if (saved.year && saved.year !== selectedYear && selectedYear !== 'All') {
        invalidateYearCacheEntry(saved.year);
        if (!availableYears.includes(saved.year)) {
          await refreshYearsMetaQuietly();
        }
        setSelectedYear(saved.year);
      } else {
        setProjects((prev) => {
          const next = [...prev, saved];
          syncYearCache(selectedYear, next, manualKPIsRef.current);
          return next;
        });
        if (saved.year && !availableYears.includes(saved.year)) {
          await refreshYearsMetaQuietly();
        }
      }
      notifyWorkspaceMutated(['projects', 'years']);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan proyek baru. Silakan coba lagi.';
      setOperationError(msg);
      throw err;
    }
  };

  const handleUpdateProject = async (
    updatedProject: Project,
    options?: { expectedUpdatedAt?: string; forceOverwrite?: boolean }
  ) => {
    if (!currentUser) return;
    try {
      setOperationError(null);
      const prevProject = projectsRef.current.find((p) => p.id === updatedProject.id);
      const saved = await dataStore.updateProject(updatedProject, options);
      setPicCountsCache({});
      invalidateRelatedYearCaches([prevProject?.year, saved.year]);

      if (selectedYear === 'All' || !saved.year || saved.year === selectedYear) {
        setProjects((prev) => {
          const next = prev.map((p) => (p.id === saved.id ? saved : p));
          syncYearCache(selectedYear, next, manualKPIsRef.current);
          return next;
        });
      } else {
        // Project target year changed — remove from active year & invalidate destination year cache
        invalidateYearCacheEntry(saved.year);
        setProjects((prev) => {
          const next = prev.filter((p) => p.id !== saved.id);
          syncYearCache(selectedYear, next, manualKPIsRef.current);
          return next;
        });
        await refreshYearsMetaQuietly();
      }
      notifyWorkspaceMutated(['projects']);
    } catch (err) {
      if (isProjectConflictError(err)) {
        if (err.serverProject) {
          const latest = err.serverProject;
          setProjects((prev) => {
            const next = prev.map((p) => (p.id === latest.id ? latest : p));
            syncYearCache(selectedYear, next, manualKPIsRef.current);
            return next;
          });
        }
        throw err;
      }
      const msg =
        err instanceof Error ? err.message : 'Gagal memperbarui data proyek. Perubahan tidak tersimpan.';
      setOperationError(msg);
      throw err;
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!currentUser) return;
    try {
      setOperationError(null);
      const targetProject = projectsRef.current.find((p) => p.id === projectId);
      await dataStore.deleteProject(projectId);
      setPicCountsCache({});
      invalidateRelatedYearCaches([targetProject?.year]);
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== projectId);
        syncYearCache(selectedYear, next, manualKPIsRef.current);
        return next;
      });
      notifyWorkspaceMutated(['projects']);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus proyek. Silakan coba lagi.';
      setOperationError(msg);
      throw err;
    }
  };

  const handleSaveSupportData = async (
    emp: string,
    year: string,
    month: string,
    data: MonthData
  ) => {
    try {
      setOperationError(null);
      const targetYear = year === 'All' ? getWibTodayISO().slice(0, 4) : year;
      const matchedEmp = teamUsersRef.current.find(
        (u) => u.picKey.trim().toUpperCase() === emp.trim().toUpperCase()
      );
      await dataStore.saveEmployeeMonthKPI(emp, targetYear, month, data, matchedEmp?.section);
      const monthKey = getSupportMonthKey(targetYear, month);
      invalidateRelatedYearCaches([targetYear]);
      setManualKPIs((prev) => {
        const next = {
          ...prev,
          [emp]: {
            ...(prev[emp] || {}),
            [monthKey]: data,
          },
        };
        if (targetYear === selectedYear || selectedYear === 'All') {
          syncYearCache(selectedYear, projectsRef.current, next);
        } else {
          invalidateYearCacheEntry(targetYear);
        }
        return next;
      });
      if (!availableYears.includes(targetYear)) {
        await refreshYearsMetaQuietly();
      }
      notifyWorkspaceMutated(['kpis']);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan Support Data KPI. Silakan coba lagi.';
      setOperationError(msg);
      throw err;
    }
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
    try {
      setOperationError(null);
      await dataStore.addCustomYear(trimmed);
      await refreshYearsMetaQuietly();
      setSelectedYear(trimmed);
      notifyWorkspaceMutated(['years']);
      return { ok: true };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menambahkan tahun baru. Silakan coba lagi.';
      setOperationError(msg);
      return { ok: false, error: msg };
    }
  };

  const handleDeleteYear = async (
    yearToRemove: string
  ): Promise<{ removedProjects: number; removedKPIEntries: number }> => {
    if (!currentUser) return { removedProjects: 0, removedKPIEntries: 0 };
    try {
      setOperationError(null);
      const result = await dataStore.deleteYear(yearToRemove);
      invalidateYearCacheEntry(yearToRemove);
      invalidateRelatedYearCaches([yearToRemove]);
      setPicCountsCache({});

      let meta = normalizeYearsMetadata(await dataStore.getYearsMetadata());
      let nextYears = meta?.years || [];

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
          const fallbackYear = getWibTodayISO().slice(0, 4);
          await dataStore.addCustomYear(fallbackYear);
          meta = normalizeYearsMetadata(await dataStore.getYearsMetadata());
          nextYears = meta?.years || [fallbackYear];
          nextSelectedYear = fallbackYear;
        }
        setSelectedYear(nextSelectedYear);
      }

      if (meta) {
        applyYearsMetadata(meta);
      } else {
        setAvailableYears(nextYears);
      }

      // Load ONLY the active year (never scans all remaining years)
      const { scopedProjects, scopedKPIs } = await loadScopedYearData(currentUser, nextSelectedYear);
      syncYearCache(nextSelectedYear, scopedProjects, scopedKPIs);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      notifyWorkspaceMutated(['projects', 'kpis', 'years'], { yearScope: 'all' });

      return result;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : `Gagal menghapus data tahun ${yearToRemove}.`;
      setOperationError(msg);
      throw err;
    }
  };

  const handleDownloadYearlyJSON = async (year: string): Promise<string> => {
    if (!currentUser) return '';
    try {
      setOperationError(null);
      const sectionScope: Section =
        hasAllSectionAccess(currentUser.role) ? 'All' : currentUser.section;

      let scopedProjects: Project[];
      let scopedKPIs: Record<string, EmployeeSupportData>;

      const cachedEntry = yearDataCacheRef.current.get(makeCacheKey(currentUserScopeKey, year));
      if (year === selectedYear) {
        // Reuse active-year data already in memory (0 extra reads)
        scopedProjects = baseProjects;
        scopedKPIs = manualKPIs;
      } else if (cachedEntry) {
        // Reuse cached year in memory (0 extra reads)
        scopedProjects = cachedEntry.projects;
        scopedKPIs = cachedEntry.manualKPIs;
      } else {
        // Fetch ONLY the requested year on demand, matching loadScopedYearData for Section Head collaborators
        const fetchedProjects = await dataStore.listProjects({ year, user: currentUser });
        const visibleEmployees = hasAllSectionAccess(currentUser.role)
          ? []
          : getVisibleKPIEmployees(currentUser, fetchedProjects, teamUsersRef.current);

        const kpiFilter = hasAllSectionAccess(currentUser.role)
          ? { year }
          : currentUser.role === 'Section Head' && currentUser.section !== 'All'
          ? visibleEmployees.length > 0 && visibleEmployees.length <= 30
            ? { year, employeeKeys: visibleEmployees }
            : { year, section: currentUser.section }
          : { year, employeeKeys: [currentUser.picKey] };

        const rawKPIs = await dataStore.listKPIs(kpiFilter);
        scopedProjects = fetchedProjects;
        scopedKPIs = hasAllSectionAccess(currentUser.role)
          ? rawKPIs
          : filterManualKPIsForEmployees(rawKPIs, visibleEmployees);
        if (year !== 'All') {
          syncYearCache(year, scopedProjects, scopedKPIs);
        }
      }

      const payload = buildYearlyBackup(year, scopedProjects, scopedKPIs, sectionScope);
      const filename = dataStore.downloadYearlyBackupJSON(payload);
      if (dataStore.recordBackupHistory) {
        try {
          const syncedHistory = await dataStore.recordBackupHistory(year, availableYears);
          if (syncedHistory && Object.keys(syncedHistory).length > 0) {
            setBackupHistory(syncedHistory);
            notifyWorkspaceMutated(['years']);
            return filename;
          }
        } catch {
          // Fall back to local timestamp if offline/transient error
        }
      }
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
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : `Gagal mengunduh backup JSON tahun ${year}.`;
      setOperationError(msg);
      throw err;
    }
  };

  const handleRestoreYearlyBackup = async (
    payload: YearlyBackupPayload,
    mode: RestoreMode,
    options?: BackupRestoreOptions
  ) => {
    if (!currentUser) return;
    try {
      setOperationError(null);
      await dataStore.restoreYearlyBackup(payload, mode, options);
      yearDataCacheRef.current.clear();
      setPicCountsCache({});

      const nextYear =
        payload.year !== 'All' && /^\d{4}$/.test(payload.year)
          ? payload.year
          : selectedYear;

      if (nextYear !== selectedYear) {
        setSelectedYear(nextYear);
      }

      // Load ONLY the restored active year + 1 metadata doc
      const { scopedProjects, scopedKPIs, yearsMeta } = await loadScopedYearData(
        currentUser,
        nextYear
      );
      syncYearCache(nextYear, scopedProjects, scopedKPIs);
      applyYearsMetadata(yearsMeta);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      notifyWorkspaceMutated(['projects', 'kpis', 'years'], { yearScope: 'both' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memulihkan data backup JSON. Silakan coba lagi.';
      setOperationError(msg);
      throw err;
    }
  };

  const handleImportExcelProjects = async (
    importedProjects: Project[],
    options: {
      mode: ExcelImportMode;
      section: WorkSection;
      year: string;
      linkToExistingMap?: Record<string, string>;
      deleteExistingIds?: string[];
      slaEntries?: ImportedSlaEntry[];
    }
  ): Promise<{
    added: number;
    updated: number;
    total: number;
    removedGhostCount?: number;
    removedCount?: number;
    slaSyncedCount?: number;
  }> => {
    if (!currentUser) {
      return {
        added: 0,
        updated: 0,
        total: 0,
        removedGhostCount: 0,
        removedCount: 0,
        slaSyncedCount: 0,
      };
    }
    try {
      setOperationError(null);
      const result = await dataStore.importProjects(importedProjects, options);
      const nextYear =
        options.year && /^\d{4}$/.test(options.year) ? options.year : selectedYear;

      // Auto-sync parsed SLA tab entries into Support Data KPI per PIC (with deduplication & role scope)
      let slaSyncedCount = 0;
      if (options.slaEntries && options.slaEntries.length > 0 && /^\d{4}$/.test(nextYear)) {
        const users = teamUsersRef.current;
        const grouped = new Map<
          string,
          { picKey: string; section: WorkSection; month: string; entries: ImportedSlaEntry[] }
        >();

        for (const item of options.slaEntries) {
          const rawPic = (item.pic || '').trim().toUpperCase();
          if (!rawPic || !item.activity?.trim() || !MONTHS.includes(item.month)) continue;

          const matchedUser =
            users.find((u) => u.picKey.trim().toUpperCase() === rawPic) ||
            users.find(
              (u) =>
                u.fullName.trim().split(/\s+/)[0]?.toUpperCase() === rawPic &&
                (u.section === options.section || u.section !== 'All')
            );
          const canonicalPic = matchedUser ? matchedUser.picKey.trim().toUpperCase() : rawPic;
          const resolvedSection: WorkSection =
            matchedUser && matchedUser.section !== 'All'
              ? (matchedUser.section as WorkSection)
              : options.section;

          // Respect role isolation when importing SLA tab
          if (
            currentUser.role === 'PIC / Staff' &&
            canonicalPic !== currentUser.picKey.trim().toUpperCase()
          ) {
            continue;
          }
          if (
            currentUser.role === 'Section Head' &&
            currentUser.section !== 'All' &&
            resolvedSection !== currentUser.section
          ) {
            continue;
          }

          const gKey = `${canonicalPic}::${item.month}`;
          const existingGroup = grouped.get(gKey);
          if (existingGroup) {
            existingGroup.entries.push(item);
          } else {
            grouped.set(gKey, {
              picKey: canonicalPic,
              section: resolvedSection,
              month: item.month,
              entries: [item],
            });
          }
        }

        for (const group of grouped.values()) {
          const existingMonth: MonthData = getMonthSupportData(
            manualKPIsRef.current,
            group.picKey,
            nextYear,
            group.month
          ) || {
            kaizenEntries: [],
            slaEntries: [],
            docScore: 0,
          };

          const existingSla = Array.isArray(existingMonth.slaEntries)
            ? [...existingMonth.slaEntries]
            : [];
          const existingKeys = new Set(
            existingSla.map(
              (s) => `${(s.desc || '').trim().toLowerCase()}|${(s.date || '').trim()}`
            )
          );

          const newlyAdded: SLAEntry[] = [];
          group.entries.forEach((entry, idx) => {
            const normDesc = entry.activity.trim();
            const normDate = (entry.date || '').trim();
            const dedupKey = `${normDesc.toLowerCase()}|${normDate}`;
            if (existingKeys.has(dedupKey)) return;
            existingKeys.add(dedupKey);
            newlyAdded.push({
              id: `sla-xlsx-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
              desc: normDesc,
              ...(normDate ? { date: normDate } : {}),
            });
          });

          if (newlyAdded.length === 0) continue;

          // Keep RTL staff slaActivities in sync if already initialized
          let nextRtlStaff = existingMonth.rtlStaff;
          if (group.section === 'RTL' && existingMonth.rtlStaff?.slaActivities) {
            const existingRtlKeys = new Set(
              existingMonth.rtlStaff.slaActivities.map((a) =>
                (a.activity || '').trim().toLowerCase()
              )
            );
            const rtlAdditions = newlyAdded
              .filter((s) => !existingRtlKeys.has(s.desc.toLowerCase()))
              .map((s) => ({
                id: s.id,
                activity: s.desc,
                date: s.date || '',
                pic: group.picKey,
                standard: 1,
                actual: 1,
              }));
            if (rtlAdditions.length > 0) {
              nextRtlStaff = {
                ...existingMonth.rtlStaff,
                slaActivities: [...existingMonth.rtlStaff.slaActivities, ...rtlAdditions],
              };
            }
          }

          const mergedMonth: MonthData = {
            ...existingMonth,
            slaEntries: [...existingSla, ...newlyAdded],
            ...(nextRtlStaff ? { rtlStaff: nextRtlStaff } : {}),
          };

          await dataStore.saveEmployeeMonthKPI(
            group.picKey,
            nextYear,
            group.month,
            mergedMonth,
            group.section
          );
          slaSyncedCount += newlyAdded.length;
        }
      }

      invalidateYearCacheEntry(nextYear);
      invalidateRelatedYearCaches([nextYear], true);
      setPicCountsCache({});

      if (nextYear !== selectedYear) {
        setSelectedYear(nextYear);
      }

      const { scopedProjects, scopedKPIs, yearsMeta } = await loadScopedYearData(
        currentUser,
        nextYear
      );
      syncYearCache(nextYear, scopedProjects, scopedKPIs);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      applyYearsMetadata(yearsMeta);
      notifyWorkspaceMutated(
        slaSyncedCount > 0 ? ['projects', 'kpis', 'years'] : ['projects', 'years']
      );
      return { ...result, slaSyncedCount };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengimpor data proyek dari Excel.';
      setOperationError(msg);
      throw err;
    }
  };

  const handleImportIPP = async (
    payload: IPPImportPayload
  ): Promise<IPPImportResultSummary> => {
    if (!currentUser) {
      throw new Error('Sesi pengguna tidak aktif.');
    }
    try {
      setOperationError(null);
      const summary = await dataStore.importIPPData(payload);
      const nextYear = /^\d{4}$/.test(payload.year) ? payload.year : selectedYear;
      invalidateYearCacheEntry(nextYear);
      invalidateRelatedYearCaches([nextYear]);
      setPicCountsCache({});

      if (nextYear !== selectedYear) {
        setSelectedYear(nextYear);
      }

      const { scopedProjects, scopedKPIs, yearsMeta } = await loadScopedYearData(
        currentUser,
        nextYear
      );
      syncYearCache(nextYear, scopedProjects, scopedKPIs);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      applyYearsMetadata(yearsMeta);

      if (summary.picKey) {
        handleManualSelectKPIEmployee(summary.picKey);
      }
      notifyWorkspaceMutated(['projects', 'kpis', 'years'], {
        yearScope: payload.projectSyncMode === 'sync-selected' ? 'both' : 'year',
      });
      showToast({
        tone: 'success',
        title: 'Import IPP Excel berhasil disimpan',
        description: `${summary.picKey} (${summary.year}) · ${summary.monthsUpdated} bulan KPI diperbarui`,
      });
      return summary;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengimpor data IPP Excel ke database.';
      setOperationError(msg);
      throw err;
    }
  };

  const handleClearKPISnapshot = async (picKey: string, year: string) => {
    if (!currentUser || !picKey || !/^\d{4}$/.test(year)) return;
    try {
      setOperationError(null);
      const cleanPic = picKey.trim().toUpperCase();
      const matchedUser = teamUsers.find((u) => u.picKey.trim().toUpperCase() === cleanPic);
      const section: WorkSection =
        matchedUser && matchedUser.section !== 'All'
          ? (matchedUser.section as WorkSection)
          : currentUser.section !== 'All'
          ? (currentUser.section as WorkSection)
          : 'MTPP';
      const existingMonths: Record<string, MonthData> = {};
      MONTHS.forEach((m) => {
        const cur = getMonthSupportData(manualKPIs, cleanPic, year, m);
        existingMonths[m] = cur || { kaizenEntries: [], slaEntries: [], docScore: 0 };
      });
      const strippedMonths = stripKPISnapshotFromMonths(existingMonths);
      await dataStore.importIPPData({
        picKey: cleanPic,
        year,
        section,
        importScope:
          matchedUser?.role === 'Section Head' && section === 'RTL'
            ? 'rtl-section-head'
            : matchedUser?.role === 'Section Head'
            ? 'section-head'
            : section === 'RTL'
            ? 'rtl-staff'
            : section === 'IMP'
            ? 'imp-staff'
            : section === 'NPL'
            ? 'npl-staff'
            : 'staff',
        projectSyncMode: 'kpi-only',
        projects: [],
        months: strippedMonths,
        preserveExistingBehavior: true,
      });
      invalidateYearCacheEntry(year);
      invalidateRelatedYearCaches([year]);
      const { scopedProjects, scopedKPIs, yearsMeta } = await loadScopedYearData(
        currentUser,
        year
      );
      syncYearCache(year, scopedProjects, scopedKPIs);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      applyYearsMetadata(yearsMeta);
      notifyWorkspaceMutated(['kpis']);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengembalikan sumber data KPI ke Project Hub.';
      setOperationError(msg);
    }
  };

  // Dynamic lazy import keeps exceljs & jspdf out of the initial bundle
  const handleExport = async (format: 'excel' | 'pdf') => {
    if (!currentUser) return;
    if ((activeView === 'kpi' || activeView === 'support') && format === 'excel') {
      setIsKPIExportModalOpen(true);
      return;
    }
    if (isExporting) return;
    setIsExporting(true);
    try {
      if (activeView === 'kpi' || activeView === 'support') {
        const emp = selectedKPIEmployee || visibleKPIEmployees[0] || '';
        const pdfMod = await import('./exportPdf');
        pdfMod.exportKPIToPDF(baseProjects, manualKPIs, emp, selectedYear, teamUsers);
        showToast({
          tone: 'success',
          title: 'Export KPI PDF berhasil diunduh',
          description: `${emp || 'Karyawan'} · Tahun ${selectedYear}`,
        });
        return;
      }

      // On Projects Hub export the EXACT visible filtered rows (including Status/PIC/Kategori dropdowns)
      const exportSet =
        activeView === 'tracker'
          ? trackerVisibleProjectsRef.current ?? trackerProjects
          : sectionScopedProjects;

      if (format === 'excel') {
        const excelMod = await import('./exportUtils');
        await excelMod.exportToExcel(
          exportSet,
          currentUser.role,
          selectedYear,
          currentSection,
          {
            manualKPIs,
            teamUsers,
            currentUser,
          }
        );
        showToast({
          tone: 'success',
          title: 'Export Excel Timeline berhasil diunduh',
          description: `${exportSet.length} proyek · Section ${currentSection} (${selectedYear})`,
        });
      } else {
        const pdfMod = await import('./exportPdf');
        pdfMod.exportToPDF(exportSet, currentUser.role, selectedYear);
        showToast({
          tone: 'success',
          title: 'Export PDF Timeline berhasil diunduh',
          description: `${exportSet.length} proyek · Tahun ${selectedYear}`,
        });
      }
    } catch {
      setOperationError('Gagal mengekspor dokumen. Silakan coba lagi.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveTeamUsers = async (nextUsers: UserAccount[]) => {
    try {
      setOperationError(null);
      const prevById = new Map<string, UserAccount>(
        teamUsersRef.current.map((u) => [u.id, u])
      );
      const dbSaved = await syncDatabaseUsers(nextUsers);
      const saved = await dataStore.saveTeamDirectory(dbSaved);
      const scopeImpacted =
        saved.length !== prevById.size ||
        saved.some((u) => {
          const prev = prevById.get(u.id);
          return (
            !prev ||
            prev.section !== u.section ||
            prev.role !== u.role ||
            prev.status !== u.status ||
            prev.picKey !== u.picKey
          );
        });
      const sectionTransferred = saved.some((u) => {
        const prev = prevById.get(u.id);
        return Boolean(prev && prev.section !== u.section && u.section !== 'All');
      });
      setTeamUsers(saved);
      if (scopeImpacted) {
        yearDataCacheRef.current.clear();
      }
      if (currentUser) {
        const updatedCurrent = getUserById(currentUser.id, saved);
        if (!updatedCurrent || !isUserActive(updatedCurrent)) {
          handleLogout();
        } else {
          setCurrentUser(updatedCurrent);
        }
      }
      notifyWorkspaceMutated(sectionTransferred ? ['users', 'kpis'] : ['users'], {
        yearScope: sectionTransferred ? 'all' : undefined,
      });
      showToast({
        tone: 'success',
        title: 'Perubahan direktori tim berhasil disimpan',
        description: `${saved.length} akun tersinkronisasi.`,
      });
    } catch (err) {
      setOperationError(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan direktori tim.'
      );
      throw err;
    }
  };

  const handleResetUserPassword = async (
    targetUser: UserAccount
  ): Promise<{ username: string }> => {
    const result = await resetMemberPassword(targetUser.id);
    setTeamUsers((prev) =>
      prev.map((u) => (u.id === targetUser.id ? { ...u, mustChangePassword: true } : u))
    );
    showToast({
      tone: 'success',
      title: 'Kata sandi akun berhasil direset',
      description: `${targetUser.fullName} (@${result.username})`,
    });
    return { username: result.username };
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

    const todayStr = getWibTodayISO();
    const nextUsers = teamUsers.map((u) =>
      u.id === params.userId
        ? { ...u, status: 'inactive' as const, resignedAt: todayStr }
        : u
    );
    const dbUsers = await syncDatabaseUsers(nextUsers);
    const savedUsers = await dataStore.saveTeamDirectory(dbUsers);
    setTeamUsers(savedUsers);
    yearDataCacheRef.current.clear();

    if (currentUser && currentUser.id === params.userId) {
      handleLogout();
      return handoverSummary;
    }

    if (currentUser) {
      const { scopedProjects, scopedKPIs, yearsMeta } = await loadScopedYearData(
        currentUser,
        selectedYear,
        savedUsers
      );
      syncYearCache(selectedYear, scopedProjects, scopedKPIs);
      setProjects(scopedProjects);
      setManualKPIs(scopedKPIs);
      applyYearsMetadata(yearsMeta);
      setPicCountsCache({});
    }

    notifyWorkspaceMutated(['projects', 'users'], { yearScope: 'all' });
    showToast({
      tone: 'success',
      title: `${targetUser.fullName} berhasil dinonaktifkan`,
      description:
        handoverSummary.updatedCount > 0
          ? `${handoverSummary.updatedCount} proyek aktif berhasil dialihkan (handover).`
          : 'Status akun telah diubah menjadi non-aktif.',
    });
    return handoverSummary;
  };

  if (isRestoringSession) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F8FA] text-slate-600 gap-3 px-4">
        <div className="w-8 h-8 rounded-full border-2 border-[#D9232E]/25 border-t-[#D9232E] animate-spin" />
        <p className="text-xs font-medium text-slate-500">Memeriksa sesi login...</p>
      </div>
    );
  }

  if (!currentUser || !permissions) {
    return <LoginScreen onLoginSuccess={handleLogin} />;
  }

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
  };

  return (
    <div className="flex h-dvh w-full bg-[#F7F8FA] font-sans text-slate-800 overflow-hidden">
      <Sidebar
        activeView={activeView}
        onViewChange={handleViewChange}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        slaCompliance={slaCompliance}
        canManageTeam={permissions.canManageTeam}
        canManageSystem={permissions.canManageSystem}
        canOpenYearManager={permissions.canExportBackupJSON}
        onOpenYearManager={() => setIsYearModalOpen(true)}
      />
      <main className="flex-1 flex flex-col overflow-hidden w-full min-w-0 pb-[calc(3.75rem+env(safe-area-inset-bottom))] md:pb-0">
        <Header
          currentUser={currentUser}
          permissions={permissions}
          onLogout={handleLogout}
          onOpenChangePassword={() => setIsChangePasswordOpen(true)}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          onSearchSubmit={() => setActiveView('tracker')}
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
            // Preserve currentSection so Bell badge count matches Projects Hub list 1:1
            setTrackerPicFilter('');
            setDashboardFilter('Needs Attention');
            setActiveView('tracker');
          }}
          onOpenYearManager={() => setIsYearModalOpen(true)}
          onOpenGuide={() => setIsQuickGuideOpen(true)}
        />
        {currentUser.mustChangePassword && !isMustChangePasswordDismissed && (
          <div
            role="status"
            data-testid="must-change-password-banner"
            className="px-3 sm:px-4 py-1.5 bg-[#FFFBEB] border-b border-[#FDE68A] text-[#92400E] text-xs flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
              />
              <span className="truncate sm:hidden font-medium">Masih pakai sandi awal</span>
              <span className="hidden sm:inline truncate">
                Anda masih menggunakan kata sandi awal. Segera ganti demi keamanan akun Anda.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsChangePasswordOpen(true)}
                className="px-2.5 py-1 rounded-md bg-[#D9232E] hover:bg-[#B91C26] text-white text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="sm:hidden">Ganti</span>
                <span className="hidden sm:inline">Ganti Kata Sandi</span>
              </button>
              <button
                type="button"
                aria-label="Tunda pengingat ganti kata sandi"
                title="Ingatkan nanti"
                onClick={() => setIsMustChangePasswordDismissed(true)}
                className="p-1 rounded-md text-amber-800/80 hover:text-amber-950 hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        {operationError && (
          <div
            role="alert"
            data-testid="global-operation-error"
            className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-3 shrink-0"
          >
            <span>{operationError}</span>
            <button
              type="button"
              onClick={() => setOperationError(null)}
              className="px-2 py-0.5 rounded text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        )}
        <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
          {isYearSwitching && (
            <div
              role="status"
              aria-live="polite"
              data-testid="year-loading-indicator"
              className="absolute inset-0 z-30 bg-[#F7F8FA]/80 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2.5 px-4"
            >
              <div className="w-7 h-7 rounded-full border-2 border-[#D9232E]/25 border-t-[#D9232E] animate-spin" />
              <p className="text-xs font-semibold text-slate-700">
                Memuat data {selectedYear === 'All' ? 'semua tahun' : `tahun ${selectedYear}`}...
              </p>
            </div>
          )}
          <Suspense
            fallback={
              <div className="flex-1 flex flex-col items-center justify-center bg-[#F7F8FA] text-slate-500 gap-2.5 p-6">
                <div className="w-7 h-7 rounded-full border-2 border-[#D9232E]/25 border-t-[#D9232E] animate-spin" />
                <p className="text-xs font-medium">Memuat tampilan...</p>
              </div>
            }
          >
          {activeView === 'dashboard' ? (
            <Dashboard
              projects={baseProjects}
              currentUser={currentUser}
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
              onExport={handleExport}
              isExporting={isExporting}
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
              onValidateDuplicateCode={(kode, section, year, excludeId) =>
                dataStore.hasDuplicateProjectCode(kode, section, year, excludeId)
              }
              onFilteredProjectsChange={(visibleList) => {
                trackerVisibleProjectsRef.current = visibleList;
              }}
              onExport={handleExport}
              isExporting={isExporting}
              currentUser={currentUser}
              permissions={permissions}
              currentSection={currentSection}
              accessibleSections={accessibleSections}
              onSectionChange={(sec) => {
                if (!accessibleSections.includes(sec)) return;
                setCurrentSection(sec);
                setDashboardFilter(null);
                setTrackerPicFilter('');
              }}
              selectedYear={selectedYear}
              dashboardFilter={dashboardFilter}
              onClearFilter={() => setDashboardFilter(null)}
              searchTerm={searchTerm}
              onClearSearch={() => setSearchTerm('')}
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
              defaultEmployee={selectedKPIEmployee || defaultKPIEmployee}
              canEditBehavior={permissions.canEditBehaviorScore}
              currentUserRole={currentUser.role}
              onUpdate={handleSaveSupportData}
              initialEmployee={supportTarget?.emp}
              initialMonth={supportTarget?.month}
              onConsumeInitialTarget={() => setSupportTarget(null)}
              onActiveEmployeeChange={handleManualSelectKPIEmployee}
              teamUsers={teamUsers}
              onOpenIPPImport={() => setIsImportIPPModalOpen(true)}
              onExport={handleExport}
              isExporting={isExporting}
            />
          ) : activeView === 'team' && permissions.canManageTeam ? (
            <TeamManagement
              users={teamUsers}
              allProjects={baseProjects}
              allYearsPicCounts={picCountsCache}
              onFetchPicCounts={handleFetchPicCounts}
              onFetchActivityLogs={(limit) =>
                dataStore.listActivityLogs ? dataStore.listActivityLogs(limit) : Promise.resolve([])
              }
              selectedYear={selectedYear}
              currentUserId={currentUser.id}
              onSaveUsers={handleSaveTeamUsers}
              onResetUserPassword={handleResetUserPassword}
              onDeactivateWithHandover={handleDeactivateWithHandover}
              showDefaultPasswordSecretWarning={false}
              onDismissDefaultPasswordSecretWarning={() => setIsProdSecretBannerDismissed(true)}
            />
          ) : activeView === 'system' && permissions.canManageSystem ? (
            <AdminSystemPanel
              currentUser={currentUser}
              projects={baseProjects}
              teamUsers={teamUsers}
              selectedYear={selectedYear}
              availableYears={availableYears}
              backupHistory={backupHistory}
              yearsMetadata={yearsMetadata}
              onFetchSystemStatus={async () => {
                if (!dataStore.getSystemStatus) {
                  throw new Error('Status sistem tidak tersedia.');
                }
                const status = await dataStore.getSystemStatus();
                setDefaultPasswordConfigured(status.defaultPasswordConfigured);
                return status;
              }}
              onRecordWaReminderAck={async (weekKey, note) => {
                if (!dataStore.recordWaReminderAck) {
                  throw new Error('Fitur pencatatan pengingat WA tidak tersedia.');
                }
                return dataStore.recordWaReminderAck(weekKey, note);
              }}
              onFetchActivityLogs={(limit) =>
                dataStore.listActivityLogs ? dataStore.listActivityLogs(limit) : Promise.resolve([])
              }
              onRunSyncPing={async () => {
                if (dataStore.getSyncRevisions) {
                  await dataStore.getSyncRevisions(selectedYear);
                }
              }}
              onOpenYearManager={() => setIsYearModalOpen(true)}
            />
          ) : (
            <PerformanceKPI
              projects={baseProjects}
              manualKPIs={manualKPIs}
              selectedYear={selectedYear}
              selectedEmployee={selectedKPIEmployee}
              onSelectEmployee={handleManualSelectKPIEmployee}
              allowedEmployees={visibleKPIEmployees}
              teamUsers={teamUsers}
              onOpenIPPExport={() => setIsKPIExportModalOpen(true)}
              onOpenIPPImport={() => setIsImportIPPModalOpen(true)}
              onClearKPISnapshot={handleClearKPISnapshot}
              onExport={handleExport}
              isExporting={isExporting}
            />
          )}
          </Suspense>
        </div>
      </main>
      <MobileBottomNav
        activeView={activeView}
        canManageTeam={permissions.canManageTeam}
        canManageSystem={permissions.canManageSystem}
        onViewChange={handleViewChange}
      />
      <OfflineIndicator />
      <Suspense fallback={null}>
        {isChangePasswordOpen && (
          <ChangePasswordModal
            isOpen={isChangePasswordOpen}
            currentUser={currentUser}
            onClose={() => setIsChangePasswordOpen(false)}
            onPasswordUpdated={(updatedUser) => {
              setCurrentUser(updatedUser);
              setTeamUsers((prev) =>
                prev.map((u) =>
                  u.id === updatedUser.id ? { ...u, mustChangePassword: false } : u
                )
              );
            }}
          />
        )}
        {isYearModalOpen && (
          <YearDataModal
            isOpen={isYearModalOpen}
            onClose={() => setIsYearModalOpen(false)}
            currentRole={currentUser.role}
            sectionScope={sectionScope}
            selectedYear={selectedYear}
            availableYears={availableYears}
            customYears={customYears}
            yearStats={yearsMetadata?.yearStats}
            databaseBytes={yearsMetadata?.databaseBytes}
            storageLimitBytes={yearsMetadata?.storageLimitBytes}
            activeYearProjects={baseProjects}
            activeYearKPIs={manualKPIs}
            backupHistory={backupHistory}
            onSelectYear={setSelectedYear}
            onAddYear={handleAddYear}
            onDeleteYear={handleDeleteYear}
            onDownloadYearlyJSON={handleDownloadYearlyJSON}
            onRestoreBackup={handleRestoreYearlyBackup}
          />
        )}
        {isKPIExportModalOpen && (
          <KPIExportModal
            isOpen={isKPIExportModalOpen}
            onClose={() => setIsKPIExportModalOpen(false)}
            projects={baseProjects}
            manualKPIs={manualKPIs}
            selectedYear={selectedYear}
            allowedEmployees={visibleKPIEmployees}
            initialEmployee={selectedKPIEmployee || visibleKPIEmployees[0] || ''}
            teamUsers={teamUsers}
          />
        )}
        {isImportIPPModalOpen && (
          <ImportIPPModal
            isOpen={isImportIPPModalOpen}
            onClose={() => setIsImportIPPModalOpen(false)}
            existingProjects={baseProjects}
            existingManualKPIs={manualKPIs}
            selectedYear={selectedYear}
            allowedEmployees={visibleKPIEmployees}
            initialEmployee={selectedKPIEmployee || visibleKPIEmployees[0] || ''}
            currentUser={currentUser}
            canEditBehavior={permissions.canEditBehaviorScore}
            teamUsers={teamUsers}
            onConfirmImport={handleImportIPP}
          />
        )}
        {isQuickGuideOpen && (
          <QuickGuideDrawer
            isOpen={isQuickGuideOpen}
            currentUser={currentUser}
            permissions={permissions}
            onClose={() => setIsQuickGuideOpen(false)}
            onStartSpotlightTour={() =>
              setSpotlightTourState({ open: true, mode: 'steps' })
            }
            onNavigateView={handleViewChange}
            onOpenYearManager={() => setIsYearModalOpen(true)}
          />
        )}
        {spotlightTourState.open && (
          <SpotlightTourOverlay
            isOpen={spotlightTourState.open}
            initialMode={spotlightTourState.mode}
            currentUser={currentUser}
            permissions={permissions}
            activeView={activeView}
            onNavigateView={handleViewChange}
            onComplete={() => {
              writeGuideRecord(currentUser.id, 'completed');
              setSpotlightTourState((prev) => ({ ...prev, open: false }));
            }}
            onSkip={() => {
              writeGuideRecord(currentUser.id, 'skipped');
              setSpotlightTourState((prev) => ({ ...prev, open: false }));
            }}
            onOpenQuickGuide={() => setIsQuickGuideOpen(true)}
          />
        )}
      </Suspense>
    </div>
  );
}
