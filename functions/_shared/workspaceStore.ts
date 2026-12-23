/**
 * Workspace Data Store Barrel
 *
 * Modularized into domain-focused files under `functions/_shared/workspace/`:
 * - `core.ts`         : D1 schema, seeding, atomic batch helpers, row mappers, revisions, auth/scope fetchers
 * - `projects.ts`     : Project CRUD, duplicate code check, PIC workload counts, active handover
 * - `kpis.ts`         : Monthly KPI CRUD, payload sanitization, IPP Excel import & selective Hub sync
 * - `backupImport.ts` : Years metadata, Excel bulk import (merge/sync/replace), JSON backup restore & history
 * - `admin.ts`        : Unified startup bootstrap, sync revision polling, audit activity logs, admin system status
 */

export {
  ensureWorkspaceSchema,
  ensureWorkspaceSeeded,
  type ActivityLogEntry,
  type WorkspaceSyncRevisions,
} from "./workspace/core";

export {
  checkDuplicateWorkspaceProjectCode,
  createWorkspaceProject,
  deleteWorkspaceProject,
  getWorkspacePicProjectCounts,
  handoverWorkspaceActiveProjects,
  listWorkspaceProjects,
  updateWorkspaceProject,
} from "./workspace/projects";

export {
  importWorkspaceIPP,
  listWorkspaceKPIs,
  saveWorkspaceEmployeeMonthKPI,
} from "./workspace/kpis";

export {
  addWorkspaceCustomYear,
  deleteWorkspaceYear,
  getWorkspaceYearsMetadata,
  importWorkspaceProjects,
  recordWorkspaceBackupHistory,
  restoreWorkspaceYearlyBackup,
} from "./workspace/backupImport";

export {
  getAdminSystemStatus,
  getWorkspaceBootstrap,
  getWorkspaceSyncRevision,
  listWorkspaceActivityLogs,
  recordWaReminderAck,
  type AdminSystemStatusData,
  type WorkspaceBootstrapPayload,
} from "./workspace/admin";
