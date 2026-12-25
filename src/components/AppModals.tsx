import React, { Suspense, lazy } from 'react';
import { X } from 'lucide-react';
import { getUserPermissions } from '../auth/users';

type UserPermissions = ReturnType<typeof getUserPermissions>;
import {
  AppView,
  BackupRestoreOptions,
  EmployeeSupportData,
  IPPImportPayload,
  IPPImportResultSummary,
  Project,
  RestoreMode,
  Section,
  UserAccount,
  YearlyBackupPayload,
  YearsMetadataDoc,
} from '../types';
import { writeGuideRecord } from '../utils/guideEngine';

const YearDataModal = lazy(() =>
  import('./YearDataModal').then((m) => ({ default: m.YearDataModal }))
);
const KPIExportModal = lazy(() =>
  import('./KPIExportModal').then((m) => ({ default: m.KPIExportModal }))
);
const ImportIPPModal = lazy(() =>
  import('./ImportIPPModal').then((m) => ({ default: m.ImportIPPModal }))
);
const ChangePasswordModal = lazy(() =>
  import('./ChangePasswordModal').then((m) => ({ default: m.ChangePasswordModal }))
);
const SpotlightTourOverlay = lazy(() =>
  import('./SpotlightTourOverlay').then((m) => ({
    default: m.SpotlightTourOverlay,
  }))
);
const QuickGuideDrawer = lazy(() =>
  import('./QuickGuideDrawer').then((m) => ({
    default: m.QuickGuideDrawer,
  }))
);

export interface AppStatusBannersProps {
  mustChangePassword: boolean;
  isMustChangePasswordDismissed: boolean;
  operationError: string | null;
  onOpenChangePassword: () => void;
  onDismissMustChangePassword: () => void;
  onDismissOperationError: () => void;
}

export const AppStatusBanners: React.FC<AppStatusBannersProps> = ({
  mustChangePassword,
  isMustChangePasswordDismissed,
  operationError,
  onOpenChangePassword,
  onDismissMustChangePassword,
  onDismissOperationError,
}) => (
  <>
    {mustChangePassword && !isMustChangePasswordDismissed && (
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
            onClick={onOpenChangePassword}
            className="px-2.5 py-1 rounded-md bg-[#D9232E] hover:bg-[#B91C26] text-white text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="sm:hidden">Ganti</span>
            <span className="hidden sm:inline">Ganti Kata Sandi</span>
          </button>
          <button
            type="button"
            aria-label="Tunda pengingat ganti kata sandi"
            title="Ingatkan nanti"
            onClick={onDismissMustChangePassword}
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
          onClick={onDismissOperationError}
          className="px-2 py-0.5 rounded text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer shrink-0"
        >
          Tutup
        </button>
      </div>
    )}
  </>
);

export interface AppModalsProps {
  currentUser: UserAccount;
  permissions: UserPermissions;
  activeView: AppView;
  sectionScope: Section;
  selectedYear: string;
  availableYears: string[];
  customYears: string[];
  yearsMetadata: YearsMetadataDoc | null;
  baseProjects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  backupHistory: Record<string, string>;
  visibleKPIEmployees: string[];
  selectedKPIEmployee: string;
  teamUsers: UserAccount[];
  isChangePasswordOpen: boolean;
  isYearModalOpen: boolean;
  isKPIExportModalOpen: boolean;
  isImportIPPModalOpen: boolean;
  isQuickGuideOpen: boolean;
  spotlightTourState: { open: boolean; mode: 'welcome' | 'steps' };
  onCloseChangePassword: () => void;
  onPasswordUpdated: (updatedUser: UserAccount) => void;
  onCloseYearModal: () => void;
  onOpenYearModal: () => void;
  onSelectYear: (year: string) => void;
  onAddYear: (rawYear: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteYear: (
    year: string
  ) => Promise<{ ok: boolean; removedProjects: number; removedKPIEntries: number; error?: string }>;
  onDownloadYearlyJSON: (year: string) => Promise<string>;
  onRestoreBackup: (
    payload: YearlyBackupPayload,
    mode: RestoreMode,
    options?: BackupRestoreOptions
  ) => Promise<void>;
  onCloseKPIExportModal: () => void;
  onCloseImportIPPModal: () => void;
  onConfirmImportIPP: (payload: IPPImportPayload) => Promise<IPPImportResultSummary>;
  onCloseQuickGuide: () => void;
  onOpenQuickGuide: () => void;
  onStartSpotlightTour: () => void;
  onCloseSpotlightTour: () => void;
  onNavigateView: (view: AppView) => void;
}

export const AppModals: React.FC<AppModalsProps> = ({
  currentUser,
  permissions,
  activeView,
  sectionScope,
  selectedYear,
  availableYears,
  customYears,
  yearsMetadata,
  baseProjects,
  manualKPIs,
  backupHistory,
  visibleKPIEmployees,
  selectedKPIEmployee,
  teamUsers,
  isChangePasswordOpen,
  isYearModalOpen,
  isKPIExportModalOpen,
  isImportIPPModalOpen,
  isQuickGuideOpen,
  spotlightTourState,
  onCloseChangePassword,
  onPasswordUpdated,
  onCloseYearModal,
  onOpenYearModal,
  onSelectYear,
  onAddYear,
  onDeleteYear,
  onDownloadYearlyJSON,
  onRestoreBackup,
  onCloseKPIExportModal,
  onCloseImportIPPModal,
  onConfirmImportIPP,
  onCloseQuickGuide,
  onOpenQuickGuide,
  onStartSpotlightTour,
  onCloseSpotlightTour,
  onNavigateView,
}) => (
  <Suspense fallback={null}>
    {isChangePasswordOpen && (
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        currentUser={currentUser}
        onClose={onCloseChangePassword}
        onPasswordUpdated={onPasswordUpdated}
      />
    )}
    {isYearModalOpen && (
      <YearDataModal
        isOpen={isYearModalOpen}
        onClose={onCloseYearModal}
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
        onSelectYear={onSelectYear}
        onAddYear={onAddYear}
        onDeleteYear={onDeleteYear}
        onDownloadYearlyJSON={onDownloadYearlyJSON}
        onRestoreBackup={onRestoreBackup}
      />
    )}
    {isKPIExportModalOpen && (
      <KPIExportModal
        isOpen={isKPIExportModalOpen}
        onClose={onCloseKPIExportModal}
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
        onClose={onCloseImportIPPModal}
        existingProjects={baseProjects}
        existingManualKPIs={manualKPIs}
        selectedYear={selectedYear}
        allowedEmployees={visibleKPIEmployees}
        initialEmployee={selectedKPIEmployee || visibleKPIEmployees[0] || ''}
        currentUser={currentUser}
        canEditBehavior={permissions.canEditBehaviorScore}
        teamUsers={teamUsers}
        onConfirmImport={onConfirmImportIPP}
      />
    )}
    {isQuickGuideOpen && (
      <QuickGuideDrawer
        isOpen={isQuickGuideOpen}
        currentUser={currentUser}
        permissions={permissions}
        onClose={onCloseQuickGuide}
        onStartSpotlightTour={onStartSpotlightTour}
        onNavigateView={onNavigateView}
        onOpenYearManager={onOpenYearModal}
      />
    )}
    {spotlightTourState.open && (
      <SpotlightTourOverlay
        isOpen={spotlightTourState.open}
        initialMode={spotlightTourState.mode}
        currentUser={currentUser}
        permissions={permissions}
        activeView={activeView}
        onNavigateView={onNavigateView}
        onComplete={() => {
          writeGuideRecord(currentUser.id, 'completed');
          onCloseSpotlightTour();
        }}
        onSkip={() => {
          writeGuideRecord(currentUser.id, 'skipped');
          onCloseSpotlightTour();
        }}
        onOpenQuickGuide={onOpenQuickGuide}
      />
    )}
  </Suspense>
);
