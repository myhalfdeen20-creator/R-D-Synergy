import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  GitBranch,
  UserX,
} from 'lucide-react';
import { Project } from '../../types';
import {
  ActionWatchlistResult,
  WatchlistCategory,
  WatchlistItem,
} from '../../utils/dashboardAnalytics';
import { cn } from '../../utils';

interface ActionWatchlistPanelProps {
  watchlist: ActionWatchlistResult;
  onOpenProject: (project: Project) => void;
  onNavigateFilter: (filter: string) => void;
}

type WatchlistTab = 'all' | WatchlistCategory;

function formatShortDate(iso?: string): string {
  if (!iso) return 'Belum dijadwalkan';
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function getWatchlistRiskMeta(item: WatchlistItem) {
  const { project, daysUntilTarget, shiftDays, extendCount } = item;
  const isOverdue = item.categories.includes('overdue');
  const isDueSoon = item.categories.includes('dueSoon');
  const isExtended = item.categories.includes('extended');
  const isMissing = item.categories.includes('unassignedOrNoTarget');

  let riskText = '';
  let riskTone = 'text-slate-700';
  let RiskIcon = CalendarClock;

  if (isOverdue) {
    if (project.delayDays > 0 || project.status === 'Overdue') {
      riskText =
        project.delayDays > 0
          ? `Overdue · ${project.delayDays} hr delay`
          : 'Status Overdue';
      riskTone = 'text-rose-700';
    } else if (daysUntilTarget !== null && daysUntilTarget < 0) {
      riskText = `Lewat Target · ${Math.abs(daysUntilTarget)} hr`;
      riskTone = 'text-rose-600';
    } else {
      riskText = 'Overdue';
      riskTone = 'text-rose-700';
    }
    RiskIcon = AlertTriangle;
  } else if (isDueSoon && daysUntilTarget !== null) {
    riskText =
      daysUntilTarget === 0
        ? 'Jatuh tempo hari ini'
        : `Due dalam ${daysUntilTarget} hari`;
    riskTone = 'text-amber-700';
    RiskIcon = CalendarClock;
  } else if (isExtended) {
    riskText =
      shiftDays > 0
        ? `Extend ${extendCount}x · +${shiftDays} hr`
        : `Extend ${extendCount}x`;
    riskTone = 'text-amber-700';
    RiskIcon = GitBranch;
  } else if (isMissing) {
    riskText = project.targetNote
      ? `Catatan: ${project.targetNote}`
      : 'PIC / Target belum lengkap';
    riskTone = 'text-slate-600';
    RiskIcon = UserX;
  }

  return { riskText, riskTone, RiskIcon, isOverdue, isExtended };
}

export function ActionWatchlistPanel({
  watchlist,
  onOpenProject,
  onNavigateFilter,
}: ActionWatchlistPanelProps) {
  const [activeTab, setActiveTab] = useState<WatchlistTab>('all');
  const [showAll, setShowAll] = useState(false);

  const visibleItems = useMemo(() => {
    const filtered =
      activeTab === 'all'
        ? watchlist.items
        : watchlist.items.filter((item) => item.categories.includes(activeTab));
    return showAll ? filtered : filtered.slice(0, 5);
  }, [watchlist.items, activeTab, showAll]);

  const totalInTab = useMemo(() => {
    if (activeTab === 'all') return watchlist.items.length;
    return watchlist.items.filter((item) => item.categories.includes(activeTab)).length;
  }, [watchlist.items, activeTab]);

  const tabs: { id: WatchlistTab; label: string; mobileLabel: string; count: number }[] = [
    { id: 'all', label: 'Semua Risiko', mobileLabel: 'Semua', count: watchlist.counts.all },
    { id: 'overdue', label: 'Lewat Jadwal', mobileLabel: 'Terlambat', count: watchlist.counts.overdue },
    { id: 'dueSoon', label: 'Due ≤ 14 Hari', mobileLabel: 'Due ≤14h', count: watchlist.counts.dueSoon },
    { id: 'extended', label: 'Di-Extend', mobileLabel: 'Extend', count: watchlist.counts.extended },
    { id: 'unassignedOrNoTarget', label: 'TBD / Tanpa Target', mobileLabel: 'TBD', count: watchlist.counts.unassignedOrNoTarget },
  ];

  const { scheduleCreep } = watchlist;

  return (
    <section
      aria-label="Perlu Perhatian Manager"
      className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4"
    >
      {/* Header + Schedule Creep Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Perlu Perhatian Manager
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Project aktif yang terlambat, mendekati tenggat 14 hari, pernah di-extend, atau belum memiliki jadwal/PIC
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs text-slate-600 tabular-nums">
          <span>
            Extend:{' '}
            <strong className="font-semibold text-slate-900">
              {scheduleCreep.extendedProjectsCount} proj
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Target Geser:{' '}
            <strong className="font-semibold text-slate-900">
              {scheduleCreep.shiftedProjectsCount}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Rata-rata:{' '}
            <strong className="font-semibold text-amber-700">
              {scheduleCreep.avgShiftDays} hr
            </strong>
          </span>
        </div>
      </div>

      {/* Interactive Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div
          role="tablist"
          aria-label="Filter kategori risiko project"
          className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg overflow-x-auto max-w-full"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setActiveTab(tab.id);
                  setShowAll(false);
                }}
                className={cn(
                  'px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer',
                  isSelected
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <span className="sm:hidden">{tab.mobileLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>{' '}
                <span className={isSelected ? 'text-[#5B52F0]' : 'text-slate-400'}>
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === 'overdue' && watchlist.counts.overdue > 0 && (
          <button
            type="button"
            onClick={() => onNavigateFilter('Critical Delays')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Buka daftar delay di Projects Hub
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
        {activeTab === 'extended' && scheduleCreep.extendedProjectsCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateFilter('Extended')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B52F0] hover:text-[#4338CA] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Lihat semua project di-extend
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Watchlist Content: Mobile Stacked Cards (< md) + Desktop Table (>= md) */}
      {visibleItems.length === 0 ? (
        <div className="py-8 text-center flex flex-col items-center gap-2">
          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          <p className="text-sm font-semibold text-slate-800">
            Tidak ada project berisiko pada filter ini
          </p>
          <p className="text-xs text-slate-500 max-w-md">
            Seluruh project aktif berjalan sesuai jadwal pada cakupan Section, PIC, dan Periode yang dipilih.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100 -mx-4">
            {visibleItems.map((item) => {
              const { project, activeStage, extendCount } = item;
              const { riskText, riskTone, RiskIcon, isOverdue, isExtended } =
                getWatchlistRiskMeta(item);

              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onOpenProject(project)}
                  aria-label={`Buka detail ${project.kodeProject} ${project.namaProject}`}
                  className="w-full px-4 py-3 text-left hover:bg-slate-50/80 active:bg-slate-100/70 transition-colors flex flex-col gap-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
                      {project.kodeProject}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums truncate',
                        riskTone
                      )}
                    >
                      <RiskIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{riskText}</span>
                    </span>
                  </div>

                  <p className="text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2">
                    {project.namaProject}
                  </p>

                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-medium text-slate-700">{project.pic || 'TBD'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.section}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.kategori}</span>
                    {activeStage.stageNumber > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[190px]">
                          <span className="font-mono font-semibold text-slate-600">
                            S{activeStage.stageNumber}
                          </span>{' '}
                          {activeStage.stageName}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] tabular-nums">
                    <span className="text-slate-500 truncate">
                      Target:{' '}
                      <strong className="font-semibold text-slate-700">
                        {formatShortDate(project.targetPenyelesaian)}
                      </strong>
                      {isOverdue && isExtended && (
                        <span className="text-slate-400"> · Extend {extendCount}x</span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#4338CA] shrink-0">
                      {project.progress}%
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 pr-3">Project &amp; PIC</th>
                  <th className="py-2 px-3">Tahap SLA Aktif</th>
                  <th className="py-2 px-3">Target</th>
                  <th className="py-2 px-3">Status Risiko</th>
                  <th className="py-2 pl-3 text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((item) => {
                  const { project, activeStage, extendCount } = item;
                  const { riskText, riskTone, RiskIcon, isOverdue, isExtended } =
                    getWatchlistRiskMeta(item);

                  return (
                    <tr
                      key={project.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      <td className="py-2.5 pr-3 max-w-[300px]">
                        <button
                          type="button"
                          onClick={() => onOpenProject(project)}
                          className="text-left w-full focus:outline-none focus-visible:underline cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 group-hover:text-[#5B52F0] transition-colors">
                            <span className="font-mono text-[11px] text-slate-500 shrink-0">
                              {project.kodeProject}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="truncate">{project.namaProject}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                            <span className="font-medium text-slate-700">{project.pic || 'TBD'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.section}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.kategori}</span>
                          </div>
                        </button>
                      </td>

                      <td className="py-2.5 px-3 text-xs text-slate-700 max-w-[210px]">
                        {activeStage.stageNumber > 0 ? (
                          <div className="truncate" title={`Tahap ${activeStage.stageNumber}: ${activeStage.stageName}`}>
                            <span className="font-mono text-[11px] font-semibold text-slate-500 mr-1">
                              S{activeStage.stageNumber}
                            </span>
                            <span>{activeStage.stageName}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        <div>{formatShortDate(project.targetPenyelesaian)}</div>
                        {project.initialTargetDate &&
                          project.targetPenyelesaian &&
                          project.initialTargetDate !== project.targetPenyelesaian && (
                            <div className="text-[11px] text-slate-400">
                              Awal: {formatShortDate(project.initialTargetDate)}
                            </div>
                          )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className={cn('inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums', riskTone)}>
                          <RiskIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{riskText}</span>
                        </div>
                        {isOverdue && isExtended && (
                          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            Pernah di-extend {extendCount}x
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 pl-3 text-right whitespace-nowrap tabular-nums">
                        <button
                          type="button"
                          onClick={() => onOpenProject(project)}
                          aria-label={`Buka detail ${project.kodeProject}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#5B52F0] cursor-pointer"
                        >
                          <span>{project.progress}%</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#5B52F0]" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {totalInTab > 5 && (
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500 tabular-nums">
            Menampilkan {visibleItems.length} dari {totalInTab} project
          </span>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="font-semibold text-[#5B52F0] hover:text-[#4338CA] cursor-pointer"
          >
            {showAll ? 'Tampilkan lebih ringkas' : `Lihat semua (${totalInTab})`}
          </button>
        </div>
      )}
    </section>
  );
}
