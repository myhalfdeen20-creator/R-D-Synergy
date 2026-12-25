import { Dispatch, MutableRefObject, SetStateAction, useCallback, useEffect, useRef } from 'react';
import {
  getUserById,
  getVisibleKPIEmployees,
  hasAllSectionAccess,
  isUserActive,
} from '../auth/users';
import {
  consumeLatestAuthSyncRevision,
  fetchDatabaseUsers,
  logoutSession,
} from '../services/authClient';
import { apiDataStore as dataStore } from '../services/apiDataStore';
import type { SyncRevisions } from '../services/dataStore';
import {
  EmployeeSupportData,
  PicProjectCounts,
  Project,
  UserAccount,
  YearsMetadataDoc,
} from '../types';
import { filterManualKPIsForEmployees } from '../utils';
import {
  FOCUS_SYNC_COOLDOWN_MS,
  SYNC_BROADCAST_CHANNEL,
  applyLocalMutationRevision,
  computeNextSyncIntervalMs,
  shouldReloadForRevision,
  shouldRunSyncCheck,
} from '../utils/syncScheduler';

export interface YearCacheEntry {
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
}

interface UseWorkspaceSyncParams {
  currentUserScopeKey: string | null;
  selectedYear: string;
  currentUserRef: MutableRefObject<UserAccount | null>;
  teamUsersRef: MutableRefObject<UserAccount[]>;
  projectsRef: MutableRefObject<Project[]>;
  manualKPIsRef: MutableRefObject<Record<string, EmployeeSupportData>>;
  yearDataCacheRef: MutableRefObject<Map<string, YearCacheEntry>>;
  makeCacheKey: (userScopeKey: string, year: string) => string;
  applyYearsMetadata: (
    meta: YearsMetadataDoc,
    options?: { preserveStats?: boolean }
  ) => void;
  setProjects: Dispatch<SetStateAction<Project[]>>;
  setManualKPIs: Dispatch<SetStateAction<Record<string, EmployeeSupportData>>>;
  setTeamUsers: Dispatch<SetStateAction<UserAccount[]>>;
  setCurrentUser: Dispatch<SetStateAction<UserAccount | null>>;
  setPicCountsCache: Dispatch<SetStateAction<Record<string, PicProjectCounts>>>;
}

/**
 * Quota-efficient background workspace sync hook:
 * - Adaptive polling (90s active / 5m idle)
 * - Cross-tab BroadcastChannel notifications
 * - Tab visibility / focus / online re-checks with cooldown
 * - Domain-scoped watermark diffing so only changed slices reload from D1
 */
export function useWorkspaceSync({
  currentUserScopeKey,
  selectedYear,
  currentUserRef,
  teamUsersRef,
  projectsRef,
  manualKPIsRef,
  yearDataCacheRef,
  makeCacheKey,
  applyYearsMetadata,
  setProjects,
  setManualKPIs,
  setTeamUsers,
  setCurrentUser,
  setPicCountsCache,
}: UseWorkspaceSyncParams) {
  const bootstrappedSyncKeyRef = useRef<string | null>(null);
  const lastSyncRevsRef = useRef<SyncRevisions | null>(null);
  const lastSyncCheckAtRef = useRef<number>(0);
  const lastActivityAtRef = useRef<number>(Date.now());
  const syncInFlightRef = useRef<boolean>(false);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

  const setBootstrapSyncBaseline = useCallback(
    (syncRevisions: SyncRevisions, cacheKey: string) => {
      lastSyncRevsRef.current = syncRevisions;
      lastSyncCheckAtRef.current = Date.now();
      bootstrappedSyncKeyRef.current = cacheKey;
    },
    []
  );

  const clearBootstrapSyncKey = useCallback(() => {
    bootstrappedSyncKeyRef.current = null;
  }, []);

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

        // If the mutation happened in another year, invalidate only other-year caches & skip all reloads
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
  }, [
    currentUserScopeKey,
    selectedYear,
    makeCacheKey,
    applyYearsMetadata,
    currentUserRef,
    teamUsersRef,
    projectsRef,
    manualKPIsRef,
    yearDataCacheRef,
    setProjects,
    setManualKPIs,
    setTeamUsers,
    setCurrentUser,
    setPicCountsCache,
  ]);

  return {
    notifyWorkspaceMutated,
    setBootstrapSyncBaseline,
    clearBootstrapSyncKey,
  };
}
