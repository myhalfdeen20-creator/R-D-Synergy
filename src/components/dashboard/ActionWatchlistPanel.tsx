import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Project } from '../../types';
import {
  ActionWatchlistResult,
  WatchlistCategory,
  WatchlistItem,
} from '../../utils/dashboardAnalytics';
import { cn } from '../../utils';
import { useIsDesktop } from '../../hooks/useIsDesktop';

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
    timeZone: 'UTC',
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

  if (isOverdue) {
    if (project.delayDays > 0 || project.status === 'Overdue') {
      riskText =
        project.delayDays > 0
          ? `Overdue · ${project.delayDays} hr delay`
          : 'Status Overdue';
      riskTone = 'text-rose-600';
    } else if (daysUntilTarget !== null && daysUntilTarget < 0) {
      riskText = `Lewat target · ${Math.abs(daysUntilTarget)} hr`;
      riskTone = 'text-rose-600';
    } else {
      riskText = 'Overdue';
      riskTone = 'text-rose-600';
    }
  } else if (isDueSoon && daysUntilTarget !== null) {
    riskText =
      daysUntilTarget === 0
        ? 'Jatuh tempo hari ini'
        : `Due dalam ${daysUntilTarget} hr`;
    riskTone = 'text-amber-700';
  } else if (isExtended) {
    riskText =
      shiftDays > 0
        ? `Extend ${extendCount}x · +${shiftDays} hr`
        : `Extend ${extendCount}x`;
    riskTone = 'text-amber-700';
  } else if (isMissing) {
    riskText = project.targetNote
      ? `Catatan: ${project.targetNote}`
      : 'PIC / Target belum lengkap';
    riskTone = 'text-slate-600';
  }

  return { riskText, riskTone, isOverdue, isExtended };
}

export function ActionWatchlistPanel({
  watchlist,
  onOpenProject,
  onNavigateFilter,
}: ActionWatchlistPanelProps) {
  const isDesktop = useIsDesktop();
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
    { id: 'overdue', label: 'Lewat Jadwal', mobileLabel: 'Telat', count: watchlist.counts.overdue },
    { id: 'dueSoon', label: 'Due ≤ 14 Hari', mobileLabel: 'Due ≤14h', count: watchlist.counts.dueSoon },
    { id: 'extended', label: 'Di-Extend', mobileLabel: 'Extend', count: watchlist.counts.extended },
    { id: 'unassignedOrNoTarget', label: 'Tanpa Target', mobileLabel: 'TBD', count: watchlist.counts.unassignedOrNoTarget },
  ];

  const { scheduleCreep } = watchlist;

  return (
    <section
      aria-label="Perlu Perhatian Manager"
      className="bg-white border border-slate-200/80 rounded-xl p-5 sm:p-6 flex flex-col gap-4"
    >
      {/* Clean Header + Quiet Historical Schedule Note */}
      <div className="flex flex-col lg:flex-row lg:items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-900">
            Perlu Perhatian Manager
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Project aktif yang terlambat, jatuh tempo ≤ 14 hari, atau pernah di-extend
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 tabular-nums">
          <span>
            Histori extend:{' '}
            <strong className="font-medium text-slate-600">
              {scheduleCreep.extendedProjectsCount} proj
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Rata-rata geser:{' '}
            <strong className="font-medium text-slate-600">
              +{scheduleCreep.avgShiftDays} hr
            </strong>
          </span>
        </div>
      </div>

      {/* Compact Segmented Filter Controls (avoids nested underline tabs) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative min-w-0 max-w-full">
          <div
            role="tablist"
            aria-label="Filter kategori risiko proyek"
            className="inline-flex items-center gap-0.5 bg-slate-100/90 p-0.5 pr-7 sm:pr-0.5 rounded-lg overflow-x-auto max-w-full"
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
                    'px-2.5 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer',
                    isSelected
                      ? 'bg-white font-semibold text-slate-900 shadow-2xs'
                      : 'font-medium text-slate-500 hover:text-slate-800'
                  )}
                >
                  <span className="sm:hidden">{tab.mobileLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>{' '}
                  <span
                    className={cn(
                      'ml-0.5',
                      isSelected ? 'text-[#D9232E]' : 'text-slate-400'
                    )}
                  >
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-slate-100 via-slate-100/85 to-transparent rounded-r-lg"
          />
        </div>

        {activeTab === 'overdue' && watchlist.counts.overdue > 0 && (
          <button
            type="button"
            onClick={() => onNavigateFilter('Critical Delays')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#D9232E] hover:text-[#B91C26] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Buka daftar delay
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
        {activeTab === 'extended' && scheduleCreep.extendedProjectsCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateFilter('Extended')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#D9232E] hover:text-[#B91C26] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Lihat semua proyek di-extend
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Watchlist Content */}
      {visibleItems.length === 0 ? (
        <div className="py-10 text-center flex flex-col items-center gap-2">
          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          <p className="text-sm font-semibold text-slate-800">
            Tidak ada project berisiko pada filter ini
          </p>
          <p className="text-xs text-slate-500 max-w-md">
            Seluruh project aktif berjalan sesuai jadwal pada cakupan Section, PIC, dan Periode yang dipilih.
          </p>
        </div>
      ) : !isDesktop ? (
        /* Mobile Card List (< md) */
        <div className="divide-y divide-slate-100 -mx-5">
            {visibleItems.map((item) => {
              const { project, activeStage, extendCount } = item;
              const { riskText, riskTone, isOverdue, isExtended } =
                getWatchlistRiskMeta(item);

              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onOpenProject(project)}
                  aria-label={`Buka detail ${project.kodeProject} ${project.namaProject}`}
                  className="w-full px-5 py-3.5 text-left hover:bg-[#F8F9FC] active:bg-slate-100/70 transition-colors flex flex-col gap-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-slate-400 shrink-0">
                      {project.kodeProject}
                    </span>
                    <span
                      className={cn(
                        'text-[11px] font-semibold tabular-nums truncate',
                        riskTone
                      )}
                    >
                      {riskText}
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
                      <strong className="font-medium text-slate-700">
                        {formatShortDate(project.targetPenyelesaian)}
                      </strong>
                      {isOverdue && isExtended && (
                        <span className="text-slate-400"> · Extend {extendCount}x</span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#D9232E] shrink-0">
                      {project.progress}%
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
        </div>
      ) : (
        /* Desktop Table (>= md): Scannable 2-line Rows + Slim Progress Bars */
        <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium text-slate-400">
                  <th className="py-2 pr-3 font-medium">Project</th>
                  <th className="py-2 px-2.5 font-medium">Tahap Aktif</th>
                  <th className="py-2 px-2.5 font-medium">Target</th>
                  <th className="py-2 px-2.5 font-medium">Status Risiko</th>
                  <th className="py-2 pl-2.5 text-right font-medium whitespace-nowrap">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/90">
                {visibleItems.map((item) => {
                  const { project, activeStage, extendCount } = item;
                  const { riskText, riskTone, isOverdue, isExtended } =
                    getWatchlistRiskMeta(item);

                  return (
                    <tr
                      key={project.id}
                      onClick={() => onOpenProject(project)}
                      className="hover:bg-[#F8F9FC] transition-colors group cursor-pointer"
                    >
                      <td className="py-3.5 pr-3 max-w-[240px] xl:max-w-[360px]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenProject(project);
                          }}
                          className="text-left w-full focus:outline-none focus-visible:underline cursor-pointer"
                        >
                          <div className="text-[13px] font-medium text-slate-900 group-hover:text-[#D9232E] transition-colors truncate">
                            {project.namaProject}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5 truncate">
                            <span className="font-mono text-slate-500 shrink-0">
                              {project.kodeProject}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-600 shrink-0">
                              {project.pic || 'TBD'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{project.section}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.kategori}</span>
                          </div>
                        </button>
                      </td>

                      <td className="py-3.5 px-2.5 text-xs text-slate-600 max-w-[155px] xl:max-w-[210px]">
                        {activeStage.stageNumber > 0 ? (
                          <div
                            className="truncate"
                            title={`Tahap ${activeStage.stageNumber}: ${activeStage.stageName}`}
                          >
                            <span className="font-mono text-[11px] font-medium text-slate-400 mr-1.5">
                              S{activeStage.stageNumber}
                            </span>
                            <span>{activeStage.stageName}</span>
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-2.5 text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        <div>{formatShortDate(project.targetPenyelesaian)}</div>
                        {project.initialTargetDate &&
                          project.targetPenyelesaian &&
                          project.initialTargetDate !== project.targetPenyelesaian && (
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              Awal: {formatShortDate(project.initialTargetDate)}
                            </div>
                          )}
                      </td>

                      <td className="py-3.5 px-2.5 whitespace-nowrap">
                        <div className={cn('text-xs font-semibold tabular-nums', riskTone)}>
                          {riskText}
                        </div>
                        {isOverdue && isExtended && (
                          <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                            Pernah di-extend {extendCount}x
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 pl-2.5 text-right whitespace-nowrap tabular-nums">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenProject(project);
                          }}
                          aria-label={`Buka detail ${project.kodeProject}`}
                          className="inline-flex items-center justify-end gap-1.5 xl:gap-2.5 text-xs font-semibold text-slate-700 group-hover:text-[#D9232E] cursor-pointer"
                        >
                          <span className="hidden xl:block w-14 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <span
                              className={cn(
                                'block h-full rounded-full',
                                isOverdue ? 'bg-[#D9232E]' : 'bg-[#F59E0B]'
                              )}
                              style={{ width: `${Math.min(100, Math.max(4, project.progress))}%` }}
                            />
                          </span>
                          <span className="w-8 text-right">{project.progress}%</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#D9232E] transition-colors" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
      )}

      {totalInTab > 5 && (
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-400 tabular-nums">
            Menampilkan {visibleItems.length} dari {totalInTab} project
          </span>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="font-semibold text-[#D9232E] hover:text-[#B91C26] cursor-pointer"
          >
            {showAll ? 'Tampilkan lebih ringkas' : `Lihat semua (${totalInTab})`}
          </button>
        </div>
      )}
    </section>
  );
}
