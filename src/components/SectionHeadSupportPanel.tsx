import React, { useMemo } from 'react';
import {
  BehaviorScores,
  EmployeeSupportData,
  MonthData,
  Project,
  SectionHeadAlignmentEntry,
  SectionHeadDisciplinaryEntry,
  SectionHeadMonthData,
  SectionHeadProjectCostItem,
  SectionHeadReportingSkillEntry,
  UserAccount,
  WorkSection,
} from '../types';
import {
  DEFAULT_BEHAVIOR,
  MONTHS,
  cn,
  getMonthSupportData,
} from '../utils';
import {
  buildSectionHeadMonthlyKPI,
  evaluateAbsenteeismRowIndex,
  evaluateAlignmentEntryStatus,
  evaluateDisciplinaryRowIndex,
  evaluateReportingSkillEntryPct,
  getSectionHeadcountConfig,
  getSemesterForMonth,
} from '../sectionHeadKpi';
import { Lock, Plus, Trash2, Users } from 'lucide-react';

interface SectionHeadSupportPanelProps {
  activeUser: UserAccount;
  section: WorkSection;
  selectedYear: string;
  selectedMonth: string;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  teamUsers: UserAccount[];
  draftData: MonthData;
  canEditBehavior: boolean;
  onChangeDraft: <K extends keyof MonthData>(field: K, value: MonthData[K]) => void;
  onBehaviorChange: (key: keyof BehaviorScores, rawValue: string) => void;
}

const BEHAVIOR_FIELDS: { key: keyof BehaviorScores; label: string }[] = [
  { key: 'resp', label: 'Responsiveness' },
  { key: 'pos', label: 'Positivity' },
  { key: 'exc', label: 'Excellence' },
  { key: 'compas', label: 'Compassion' },
  { key: 'team', label: 'Teamwork' },
];

const DEFAULT_ALIGNMENT_LABELS = [
  { label: 'IPP Sr.Staff', targetDay: 5 },
  { label: 'IPP SH', targetDay: 5 },
  { label: 'Report to Manager', targetDay: 10 },
];

function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export const SectionHeadSupportPanel: React.FC<SectionHeadSupportPanelProps> = ({
  activeUser,
  section,
  selectedYear,
  selectedMonth,
  projects,
  manualKPIs,
  teamUsers,
  draftData,
  canEditBehavior,
  onChangeDraft,
  onBehaviorChange,
}) => {
  const sh: SectionHeadMonthData = draftData.sectionHead || {};
  const disciplinaryEntries = sh.disciplinaryEntries || [];
  const projectCostItems = sh.projectCostItems || [];
  const reportingSkillEntries = sh.reportingSkillEntries || [];
  const alignmentEntries = sh.alignmentEntries || [];

  const semester = getSemesterForMonth(selectedMonth);
  const semesterLabel =
    semester === 'H1' ? 'Semester 1 (Jan–Jun)' : 'Semester 2 (Jul–Des · Reset Juli)';

  const sectionMembers = useMemo(
    () =>
      teamUsers.filter(
        (u) =>
          u.section === section &&
          u.status !== 'inactive' &&
          (u.role === 'Section Head' || u.role === 'PIC / Staff')
      ),
    [teamUsers, section]
  );

  const headcountConfig = useMemo(
    () =>
      getSectionHeadcountConfig(activeUser, teamUsers, {
        headcountWeight: sh.headcountWeightOverride,
        stdProductivity: sh.stdProductivityOverride,
      }),
    [activeUser, teamUsers, sh.headcountWeightOverride, sh.stdProductivityOverride]
  );

  // Live preview of SH KPI for this month using draftData merged into manualKPIs
  const liveMonthPreview = useMemo(() => {
    const picKey = activeUser.picKey.trim().toUpperCase();
    const resolvedYear =
      selectedYear && selectedYear !== 'All' ? selectedYear : String(new Date().getFullYear());
    const projectedManualKPIs: Record<string, EmployeeSupportData> = {
      ...manualKPIs,
      [picKey]: {
        ...(manualKPIs[picKey] || {}),
        [`${resolvedYear}-${selectedMonth}`]: draftData,
      },
    };
    const result = buildSectionHeadMonthlyKPI(
      projects,
      activeUser,
      projectedManualKPIs,
      resolvedYear,
      teamUsers,
      MONTHS
    );
    return result[selectedMonth];
  }, [projects, manualKPIs, activeUser, teamUsers, selectedYear, selectedMonth, draftData]);

  // Staff Cost Trial items in this month so SH can quickly pull them into Project Cost vs Budget
  const teamCostTrialSuggestions = useMemo(() => {
    const resolvedYear =
      selectedYear && selectedYear !== 'All' ? selectedYear : String(new Date().getFullYear());
    const list: { key: string; pic: string; projectName: string; actualCost: number }[] = [];
    sectionMembers.forEach((member) => {
      const mData = getMonthSupportData(manualKPIs, member.picKey, resolvedYear, selectedMonth);
      (mData?.costTrials || []).forEach((ct, idx) => {
        if (!ct.projectName.trim()) return;
        const total = (ct.materials || []).reduce(
          (sum, mat) => sum + (Number.isFinite(Number(mat.totalPrice)) ? Number(mat.totalPrice) : 0),
          0
        );
        list.push({
          key: `${member.picKey}-${ct.id || idx}`,
          pic: member.picKey,
          projectName: ct.projectName.trim(),
          actualCost: Math.round(total),
        });
      });
    });
    return list;
  }, [sectionMembers, manualKPIs, selectedYear, selectedMonth]);

  const updateSH = (patch: Partial<SectionHeadMonthData>) => {
    const next: SectionHeadMonthData = {
      ...sh,
      ...patch,
    };
    onChangeDraft('sectionHead', next);
  };

  const handleInitSectionMembersDisciplinary = () => {
    const existingKeys = new Set(disciplinaryEntries.map((e) => e.picKey.trim().toUpperCase()));
    const additions: SectionHeadDisciplinaryEntry[] = sectionMembers
      .filter((m) => !existingKeys.has(m.picKey.trim().toUpperCase()))
      .map((m) => ({
        picKey: m.picKey.trim().toUpperCase(),
        lateCount: null,
        absentCount: 0,
      }));
    if (additions.length === 0) return;
    updateSH({ disciplinaryEntries: [...disciplinaryEntries, ...additions] });
  };

  const handleAddDisciplinaryRow = () => {
    const next: SectionHeadDisciplinaryEntry = {
      picKey: '',
      lateCount: null,
      absentCount: 0,
    };
    updateSH({ disciplinaryEntries: [...disciplinaryEntries, next] });
  };

  const handleUpdateDisciplinary = (
    idx: number,
    patch: Partial<SectionHeadDisciplinaryEntry>
  ) => {
    updateSH({
      disciplinaryEntries: disciplinaryEntries.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    });
  };

  const handleAddProjectCost = (preset?: {
    pic: string;
    projectName: string;
    actualCost: number;
  }) => {
    const next: SectionHeadProjectCostItem = {
      id: `sh-cost-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      pic: preset?.pic || activeUser.picKey,
      projectName: preset?.projectName || '',
      budget: preset?.actualCost || 0,
      actualCost: preset?.actualCost || 0,
      note: '',
    };
    updateSH({ projectCostItems: [...projectCostItems, next] });
  };

  const handleUpdateProjectCost = (
    id: string,
    patch: Partial<SectionHeadProjectCostItem>
  ) => {
    updateSH({
      projectCostItems: projectCostItems.map((row) =>
        row.id === id ? { ...row, ...patch } : row
      ),
    });
  };

  const handleAddReportingSkill = () => {
    const next: SectionHeadReportingSkillEntry = {
      id: `sh-rep-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: `Executive Summary ${selectedMonth}`,
      pic: activeUser.picKey,
      periodLabel: selectedMonth,
      revisions: 0,
      sistematikaOk: true,
    };
    updateSH({ reportingSkillEntries: [...reportingSkillEntries, next] });
  };

  const handleUpdateReportingSkill = (
    id: string,
    patch: Partial<SectionHeadReportingSkillEntry>
  ) => {
    updateSH({
      reportingSkillEntries: reportingSkillEntries.map((row) =>
        row.id === id ? { ...row, ...patch } : row
      ),
    });
  };

  const handleInitDefaultAlignment = () => {
    const existingLabels = new Set(
      alignmentEntries.map((e) => e.label.trim().toLowerCase())
    );
    const additions: SectionHeadAlignmentEntry[] = DEFAULT_ALIGNMENT_LABELS.filter(
      (tpl) => !existingLabels.has(tpl.label.toLowerCase())
    ).map((tpl, idx) => ({
      id: `sh-align-${Date.now()}-${idx}`,
      label: tpl.label,
      pic: activeUser.picKey,
      periodLabel: selectedMonth,
      targetDay: String(tpl.targetDay),
      actualDay: String(tpl.targetDay),
    }));
    if (additions.length === 0) return;
    updateSH({ alignmentEntries: [...alignmentEntries, ...additions] });
  };

  const handleAddAlignmentRow = () => {
    const next: SectionHeadAlignmentEntry = {
      id: `sh-align-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label: '',
      pic: activeUser.picKey,
      periodLabel: selectedMonth,
      targetDay: '5',
      actualDay: '',
    };
    updateSH({ alignmentEntries: [...alignmentEntries, next] });
  };

  const handleUpdateAlignment = (
    id: string,
    patch: Partial<SectionHeadAlignmentEntry>
  ) => {
    updateSH({
      alignmentEntries: alignmentEntries.map((row) =>
        row.id === id ? { ...row, ...patch } : row
      ),
    });
  };

  const behaviorAverage = useMemo(() => {
    const b = draftData.behavior || DEFAULT_BEHAVIOR;
    return Math.round((b.resp + b.pos + b.exc + b.compas + b.team) / 5);
  }, [draftData.behavior]);

  const totalBudgetMonth = projectCostItems.reduce((s, r) => s + (Number(r.budget) || 0), 0);
  const totalActualCostMonth = projectCostItems.reduce((s, r) => s + (Number(r.actualCost) || 0), 0);

  return (
    <div data-testid="sh-support-panel" className="space-y-5">
      {/* Live Team Aggregation Strip (Single-elevation flat metric band) */}
      <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-[#FAFAFC]">
          <div className="flex items-center gap-2 text-xs">
            <Users className="w-4 h-4 text-[#D9232E] shrink-0" />
            <span className="font-semibold text-slate-900">
              Mode Support Data Section Head · Section {section}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-medium text-slate-600">{semesterLabel}</span>
          </div>
          <div className="text-xs font-semibold text-[#B91C26] tabular-nums">
            Proyeksi Skor {selectedMonth}: {liveMonthPreview?.totalScore || '0.00'}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-100 tabular-nums">
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">Proyek Tim Selesai</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {liveMonthPreview?.detail.closedProjectsCount ?? 0}
            </div>
            <div className="text-[10.5px] text-slate-400">
              Otomatis dari Tracker {section}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">Produktivitas Tim</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {(liveMonthPreview?.detail.actualProductivity ?? 0).toFixed(2)}
              <span className="text-xs font-normal text-slate-400">
                {' '}/ {headcountConfig.stdProductivity.toFixed(1)}
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">
              Bobot {headcountConfig.headcountWeight.toFixed(1)} ({headcountConfig.staffPicKeys.length} staff + SH)
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">Kaizen Tim ({selectedMonth})</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {liveMonthPreview?.detail.teamKaizens.length ?? 0}
            </div>
            <div className="text-[10.5px] text-slate-400">
              Agregasi Support Staff + SH
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">SLA Tim ({selectedMonth})</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {liveMonthPreview?.detail.teamSlas.length ?? 0}
            </div>
            <div className="text-[10.5px] text-slate-400">
              Agregasi Support Staff + SH
            </div>
          </div>

          <div className="px-4 py-3 col-span-2 md:col-span-1">
            <div className="text-[11px] font-medium text-slate-500">Doc Tim · SH</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {liveMonthPreview?.metrics.documentation.act || '—'}
            </div>
            <div className="text-[10.5px] text-slate-400">
              {sh.docScoreOverride !== undefined && sh.docScoreOverride !== null
                ? 'Override Scorecard aktif'
                : 'Rata-rata audit tim'}
            </div>
          </div>
        </div>
      </section>

      {/* Row 1: Disciplinary & Absenteeism (2a) + Calibration & Behavior */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT 7 COLS: Disciplinary & Absenteeism (2a) */}
        <section
          data-testid="sh-disciplinary-section"
          className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Disciplinary &amp; Absenteeism Level (2a · Bobot 5%)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Standar: Telat &lt; 2x/bulan · Mangkir = 0. Kosongkan kolom jika sub-tabel bulan ini tidak dinilai.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {sectionMembers.length > 0 && (
                <button
                  type="button"
                  onClick={handleInitSectionMembersDisciplinary}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  + Isi Anggota {section}
                </button>
              )}
              <button
                type="button"
                onClick={handleAddDisciplinaryRow}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Baris
              </button>
            </div>
          </div>

          {disciplinaryEntries.length === 0 ? (
            <div className="px-5 py-7 text-center">
              <p className="text-xs font-medium text-slate-600">
                Belum ada catatan Disiplin &amp; Absensi tim untuk {selectedMonth}.
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Klik &quot;+ Isi Anggota {section}&quot; untuk memuat daftar anggota tim otomatis.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs text-left border-collapse">
                <thead className="bg-[#FAFAFC] text-slate-500 border-b border-slate-200/80 text-[11px] font-medium">
                  <tr>
                    <th className="py-2 px-4">PIC / Anggota Tim</th>
                    <th className="py-2 px-2 w-24 text-center">Telat (&lt;2)</th>
                    <th className="py-2 px-2 w-24 text-center">Mangkir (=0)</th>
                    <th className="py-2 px-3 w-28 text-center">Status</th>
                    <th className="py-2 pr-3 w-9" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {disciplinaryEntries.map((row, idx) => {
                    const discIdx = evaluateDisciplinaryRowIndex(row);
                    const absIdx = evaluateAbsenteeismRowIndex(row);
                    const isFail = discIdx === 0 || absIdx === 0;
                    const isPass = (discIdx === 1 || absIdx === 1) && !isFail;
                    const matchedMember = teamUsers.find(
                      (u) => u.picKey.trim().toUpperCase() === row.picKey.trim().toUpperCase()
                    );
                    return (
                      <tr key={`${row.picKey || 'disc'}-${idx}`} className="hover:bg-slate-50/60">
                        <td className="py-2 px-4">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              aria-label={`Kode PIC disiplin #${idx + 1}`}
                              value={row.picKey}
                              onChange={(e) =>
                                handleUpdateDisciplinary(idx, {
                                  picKey: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="PIC (mis. YUDI)"
                              className="w-28 px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs font-mono text-slate-800 focus:outline-none focus:border-[#D9232E]"
                            />
                            {matchedMember && (
                              <span className="text-[11px] text-slate-500 truncate">
                                {matchedMember.fullName}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min="0"
                            max="31"
                            aria-label={`Jumlah telat #${idx + 1}`}
                            value={row.lateCount === null || row.lateCount === undefined ? '' : row.lateCount}
                            onChange={(e) => {
                              const raw = e.target.value;
                              handleUpdateDisciplinary(idx, {
                                lateCount: raw === '' ? null : Math.max(0, parseInt(raw, 10) || 0),
                                disciplinaryIndex: undefined,
                              });
                            }}
                            placeholder="—"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-center tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min="0"
                            max="31"
                            aria-label={`Jumlah mangkir #${idx + 1}`}
                            value={
                              row.absentCount === null || row.absentCount === undefined
                                ? ''
                                : row.absentCount
                            }
                            onChange={(e) => {
                              const raw = e.target.value;
                              handleUpdateDisciplinary(idx, {
                                absentCount:
                                  raw === '' ? null : Math.max(0, parseInt(raw, 10) || 0),
                                absenteeismIndex: undefined,
                              });
                            }}
                            placeholder="—"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-center tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                          />
                        </td>
                        <td className="py-2 px-3 text-center text-[11px] font-semibold">
                          {isFail ? (
                            <span className="text-rose-600">Tidak Sesuai</span>
                          ) : isPass ? (
                            <span className="text-emerald-700">Sesuai</span>
                          ) : (
                            <span className="text-slate-400 font-normal">Kosong</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <button
                            type="button"
                            aria-label={`Hapus baris disiplin #${idx + 1}`}
                            onClick={() =>
                              updateSH({
                                disciplinaryEntries: disciplinaryEntries.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* RIGHT 5 COLS: Calibration (Doc Override & Headcount) + Behavior Review */}
        <div className="lg:col-span-5 space-y-5">
          {/* Documentation & Headcount Calibration */}
          <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">
                Audit Dokumentasi (3c) &amp; Kalibrasi Section
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Kosongkan kolom override untuk memakai perhitungan otomatis dari data tim Cloudflare D1.
              </p>
            </div>

            <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="sh-doc-override"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Override Doc Scorecard (%)
                </label>
                <input
                  id="sh-doc-override"
                  type="number"
                  min="0"
                  max="100"
                  value={sh.docScoreOverride ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    updateSH({
                      docScoreOverride:
                        raw === '' ? undefined : Math.max(0, Math.min(100, Number(raw) || 0)),
                    });
                  }}
                  placeholder="Otomatis dari tim"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold tabular-nums text-slate-900 bg-white focus:outline-none focus:border-[#D9232E]"
                />
                <p className="text-[10.5px] text-slate-400 mt-1">
                  Isi 100 jika Scorecard memakai nilai 100% meski audit Q4 belum diisi.
                </p>
              </div>

              <div>
                <label
                  htmlFor="sh-imp-override"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Override Improvement Actual (%)
                </label>
                <input
                  id="sh-imp-override"
                  type="number"
                  min="0"
                  max="500"
                  step="0.5"
                  value={sh.improvementActualOverride ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    updateSH({
                      improvementActualOverride:
                        raw === '' ? undefined : Math.max(0, Math.min(500, Number(raw) || 0)),
                    });
                  }}
                  placeholder="Otomatis (Kaizen tim)"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold tabular-nums text-slate-900 bg-white focus:outline-none focus:border-[#D9232E]"
                />
                <p className="text-[10.5px] text-slate-400 mt-1">
                  Opsional: sinkronisasi persentase aktual Improvement Level (2c).
                </p>
              </div>

              <div>
                <label
                  htmlFor="sh-headcount-weight"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Bobot Headcount Section
                </label>
                <input
                  id="sh-headcount-weight"
                  type="number"
                  min="0.5"
                  max="50"
                  step="0.5"
                  value={sh.headcountWeightOverride ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    updateSH({
                      headcountWeightOverride:
                        raw === '' ? undefined : Math.max(0.5, Math.min(50, Number(raw) || 0.5)),
                    });
                  }}
                  placeholder={`Auto: ${headcountConfig.headcountWeight.toFixed(1)}`}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold tabular-nums text-slate-900 bg-white focus:outline-none focus:border-[#D9232E]"
                />
              </div>

              <div>
                <label
                  htmlFor="sh-std-prod"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Standar Produktivitas (Project/Org)
                </label>
                <input
                  id="sh-std-prod"
                  type="number"
                  min="0.1"
                  max="50"
                  step="0.1"
                  value={sh.stdProductivityOverride ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    updateSH({
                      stdProductivityOverride:
                        raw === '' ? undefined : Math.max(0.1, Math.min(50, Number(raw) || 0.1)),
                    });
                  }}
                  placeholder={`Auto: ${headcountConfig.stdProductivity.toFixed(1)}`}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold tabular-nums text-slate-900 bg-white focus:outline-none focus:border-[#D9232E]"
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Row 2: Project Cost vs Budget (1b — Bobot 10%) */}
      <section
        data-testid="sh-project-cost-section"
        className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-900">
                Project Cost vs Budget (1b · Bobot 10%)
              </h2>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-xs font-semibold text-slate-700 tabular-nums">
                Aktual {formatRupiah(totalActualCostMonth)} / Budget {formatRupiah(totalBudgetMonth)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Bandingkan realisasi biaya trial/proyek terhadap budget. Indeks 100% jika Aktual ≤ Budget.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {teamCostTrialSuggestions.length > 0 && (
              <select
                aria-label="Tarik data Cost Trial tim bulan ini"
                defaultValue=""
                onChange={(e) => {
                  const key = e.target.value;
                  if (!key) return;
                  const found = teamCostTrialSuggestions.find((x) => x.key === key);
                  if (found) handleAddProjectCost(found);
                  e.target.value = '';
                }}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 bg-white hover:border-slate-300 focus:outline-none focus:border-[#D9232E] cursor-pointer max-w-[260px]"
              >
                <option value="">
                  + Tarik dari Cost Trial Tim ({teamCostTrialSuggestions.length})
                </option>
                {teamCostTrialSuggestions.map((item) => (
                  <option key={item.key} value={item.key}>
                    [{item.pic}] {item.projectName} ({formatRupiah(item.actualCost)})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => handleAddProjectCost()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Project Cost
            </button>
          </div>
        </div>

        {projectCostItems.length === 0 ? (
          <div className="px-5 py-7 text-center">
            <p className="text-xs font-medium text-slate-600">
              Belum ada rincian Project Cost untuk {selectedMonth}.
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Tambahkan manual atau tarik dari data Cost Trial tim untuk evaluasi budget.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-xs text-left border-collapse">
              <thead className="bg-[#FAFAFC] text-slate-500 border-b border-slate-200/80 text-[11px] font-medium">
                <tr>
                  <th className="py-2.5 px-4 w-28">PIC</th>
                  <th className="py-2.5 px-3">Nama Proyek / Indikator</th>
                  <th className="py-2.5 px-3 w-36 text-right">Budget (Rp)</th>
                  <th className="py-2.5 px-3 w-36 text-right">Aktual (Rp)</th>
                  <th className="py-2.5 px-3 w-28 text-center">Status</th>
                  <th className="py-2.5 pr-4 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projectCostItems.map((item, idx) => {
                  const isWithinBudget =
                    (Number(item.actualCost) || 0) <= (Number(item.budget) || 0);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-2 px-4">
                        <input
                          type="text"
                          aria-label={`PIC Project Cost #${idx + 1}`}
                          value={item.pic || ''}
                          onChange={(e) =>
                            handleUpdateProjectCost(item.id, {
                              pic: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="PIC"
                          className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs font-mono text-slate-700 focus:outline-none focus:border-[#D9232E]"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          aria-label={`Nama Proyek Cost #${idx + 1}`}
                          value={item.projectName}
                          onChange={(e) =>
                            handleUpdateProjectCost(item.id, { projectName: e.target.value })
                          }
                          placeholder="Nama proyek *"
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min="0"
                          aria-label={`Budget Proyek #${idx + 1}`}
                          value={item.budget}
                          onChange={(e) =>
                            handleUpdateProjectCost(item.id, {
                              budget: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-right tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min="0"
                          aria-label={`Aktual Biaya Proyek #${idx + 1}`}
                          value={item.actualCost}
                          onChange={(e) =>
                            handleUpdateProjectCost(item.id, {
                              actualCost: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs font-semibold text-right tabular-nums text-slate-900 focus:outline-none focus:border-[#D9232E]"
                        />
                      </td>
                      <td className="py-2 px-3 text-center text-[11px] font-semibold">
                        <span className={isWithinBudget ? 'text-emerald-700' : 'text-rose-600'}>
                          {isWithinBudget ? 'Sesuai' : 'Over Budget'}
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-right">
                        <button
                          type="button"
                          aria-label={`Hapus Project Cost #${idx + 1}`}
                          onClick={() =>
                            updateSH({
                              projectCostItems: projectCostItems.filter((x) => x.id !== item.id),
                            })
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Row 3: Improvement-1 (Reporting Skill) & Improvement-2 (Penyelarasan Performance) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Improvement-1: Reporting Skill */}
        <section
          data-testid="sh-reporting-section"
          className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Improvement-1: Reporting Skill (Bobot 5%)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Executive Summary: Revisi &lt; 2x (50%) + Sistematika 7 Poin (50%).
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddReportingSkill}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Laporan
            </button>
          </div>

          {reportingSkillEntries.length === 0 ? (
            <div className="px-5 py-7 text-center">
              <p className="text-xs font-medium text-slate-600">
                Belum ada laporan Executive Summary untuk {selectedMonth}.
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Klik &quot;Tambah Laporan&quot; untuk mencatat revisi dan kelengkapan sistematika.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {reportingSkillEntries.map((entry, idx) => {
                const pct = evaluateReportingSkillEntryPct(entry);
                return (
                  <div key={entry.id} className="px-5 py-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        Laporan #{idx + 1} ·{' '}
                        <span className={pct >= 100 ? 'text-emerald-700' : 'text-amber-700'}>
                          {pct}%
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus Reporting Skill #${idx + 1}`}
                        onClick={() =>
                          updateSH({
                            reportingSkillEntries: reportingSkillEntries.filter(
                              (x) => x.id !== entry.id
                            ),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-6">
                        <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                          Judul Executive Summary *
                        </label>
                        <input
                          type="text"
                          value={entry.title}
                          onChange={(e) =>
                            handleUpdateReportingSkill(entry.id, { title: e.target.value })
                          }
                          placeholder="Judul laporan..."
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                          Revisi (&lt; 2x)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="50"
                          value={entry.revisions}
                          onChange={(e) =>
                            handleUpdateReportingSkill(entry.id, {
                              revisions: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-center tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                          Sistematika 7 Poin
                        </label>
                        <select
                          value={entry.sistematikaOk ? 'ok' : 'no'}
                          onChange={(e) =>
                            handleUpdateReportingSkill(entry.id, {
                              sistematikaOk: e.target.value === 'ok',
                            })
                          }
                          className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-[#D9232E]"
                        >
                          <option value="ok">OK</option>
                          <option value="no">Belum OK</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Improvement-2: Penyelarasan Performance */}
        <section
          data-testid="sh-alignment-section"
          className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Improvement-2: Penyelarasan Performance (Bobot 5%)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Ketepatan jadwal IPP Sr.Staff, IPP SH, dan Report to Manager (Tgl Aktual ≤ Target).
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleInitDefaultAlignment}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
              >
                + 3 Standar
              </button>
              <button
                type="button"
                onClick={handleAddAlignmentRow}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </div>

          {alignmentEntries.length === 0 ? (
            <div className="px-5 py-7 text-center">
              <p className="text-xs font-medium text-slate-600">
                Belum ada data Penyelarasan Performance untuk {selectedMonth}.
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Klik &quot;+ 3 Standar&quot; untuk menambahkan IPP Sr.Staff, IPP SH, dan Report to Manager.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-xs text-left border-collapse">
                <thead className="bg-[#FAFAFC] text-slate-500 border-b border-slate-200/80 text-[11px] font-medium">
                  <tr>
                    <th className="py-2 px-4">Indikator</th>
                    <th className="py-2 px-2 w-20 text-center">Target Tgl</th>
                    <th className="py-2 px-2 w-20 text-center">Aktual Tgl</th>
                    <th className="py-2 px-2 w-24 text-center">Status</th>
                    <th className="py-2 pr-3 w-9" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alignmentEntries.map((entry, idx) => {
                    const status = evaluateAlignmentEntryStatus(entry);
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/60">
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            aria-label={`Indikator penyelarasan #${idx + 1}`}
                            value={entry.label}
                            onChange={(e) =>
                              handleUpdateAlignment(entry.id, { label: e.target.value })
                            }
                            placeholder="IPP Sr.Staff / IPP SH / Report..."
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            aria-label={`Target tanggal penyelarasan #${idx + 1}`}
                            value={entry.targetDay || ''}
                            onChange={(e) =>
                              handleUpdateAlignment(entry.id, {
                                targetDay: e.target.value,
                              })
                            }
                            placeholder="5"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-center tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            aria-label={`Aktual tanggal penyelarasan #${idx + 1}`}
                            value={entry.actualDay || ''}
                            onChange={(e) =>
                              handleUpdateAlignment(entry.id, {
                                actualDay: e.target.value,
                              })
                            }
                            placeholder="—"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-md bg-white text-xs text-center tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
                          />
                        </td>
                        <td className="py-2 px-2 text-center text-[11px] font-semibold">
                          <span
                            className={cn(
                              status === 'on-time'
                                ? 'text-emerald-700'
                                : status === 'late'
                                ? 'text-rose-600'
                                : 'text-slate-400 font-normal'
                            )}
                          >
                            {status === 'on-time'
                              ? 'Tepat Waktu'
                              : status === 'late'
                              ? 'Terlambat'
                              : 'Pending'}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <button
                            type="button"
                            aria-label={`Hapus penyelarasan #${idx + 1}`}
                            onClick={() =>
                              updateSH({
                                alignmentEntries: alignmentEntries.filter((x) => x.id !== entry.id),
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Optional Scorecard Override for Alignment */}
          <div className="px-5 py-3 border-t border-slate-100 bg-[#FAFAFC] flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="sh-align-override"
              className="text-[11px] font-medium text-slate-600"
            >
              Override Skor Penyelarasan di Scorecard (% · opsional)
            </label>
            <input
              id="sh-align-override"
              type="number"
              min="0"
              max="100"
              value={sh.alignmentScoreOverride ?? ''}
              onChange={(e) => {
                const raw = e.target.value;
                updateSH({
                  alignmentScoreOverride:
                    raw === '' ? undefined : Math.max(0, Math.min(100, Number(raw) || 0)),
                });
              }}
              placeholder="Auto"
              className="w-24 px-2.5 py-1 border border-slate-200 rounded-md bg-white text-xs font-semibold text-right tabular-nums text-slate-800 focus:outline-none focus:border-[#D9232E]"
            />
          </div>
        </section>
      </div>

      {/* Row 4: Optional Personal Kaizen & SLA (Left 7 cols) + Behavior Review SH 20% (Right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-slate-900">
                  Kaizen Pribadi Section Head (Opsional)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Digabung otomatis dengan Kaizen seluruh staff di Section {section}.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeDraft('kaizenEntries', [
                    ...draftData.kaizenEntries,
                    {
                      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      desc: '',
                      impact: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-2.5 py-1 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
            {draftData.kaizenEntries.length === 0 ? (
              <div className="px-5 py-4 text-[11px] text-slate-400">
                Tidak ada Kaizen pribadi SH di {selectedMonth}.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {draftData.kaizenEntries.map((k, idx) => (
                  <div key={k.id} className="px-5 py-3 flex items-start gap-2.5">
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={k.desc}
                        onChange={(e) =>
                          onChangeDraft(
                            'kaizenEntries',
                            draftData.kaizenEntries.map((x, i) =>
                              i === idx ? { ...x, desc: e.target.value } : x
                            )
                          )
                        }
                        placeholder="Deskripsi Kaizen *"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                      />
                      <input
                        type="text"
                        value={k.impact}
                        onChange={(e) =>
                          onChangeDraft(
                            'kaizenEntries',
                            draftData.kaizenEntries.map((x, i) =>
                              i === idx ? { ...x, impact: e.target.value } : x
                            )
                          )
                        }
                        placeholder="Dampak / hasil..."
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label={`Hapus Kaizen SH #${idx + 1}`}
                      onClick={() =>
                        onChangeDraft(
                          'kaizenEntries',
                          draftData.kaizenEntries.filter((x) => x.id !== k.id)
                        )
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-slate-900">
                  Tugas SLA Pribadi Section Head (Opsional)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Digabung otomatis dengan Tugas SLA seluruh staff di Section {section}.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeDraft('slaEntries', [
                    ...draftData.slaEntries,
                    {
                      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      desc: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-2.5 py-1 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
            {draftData.slaEntries.length === 0 ? (
              <div className="px-5 py-4 text-[11px] text-slate-400">
                Tidak ada Tugas SLA pribadi SH di {selectedMonth}.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {draftData.slaEntries.map((s, idx) => (
                  <div key={s.id} className="px-5 py-3 flex items-center gap-2.5">
                    <input
                      type="text"
                      value={s.desc}
                      onChange={(e) =>
                        onChangeDraft(
                          'slaEntries',
                          draftData.slaEntries.map((x, i) =>
                            i === idx ? { ...x, desc: e.target.value } : x
                          )
                        )
                      }
                      placeholder="Rincian tugas SLA *"
                      className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                    />
                    <button
                      type="button"
                      aria-label={`Hapus SLA SH #${idx + 1}`}
                      onClick={() =>
                        onChangeDraft(
                          'slaEntries',
                          draftData.slaEntries.filter((x) => x.id !== s.id)
                        )
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Behavior Review Card (20% Weight) */}
        <section
          data-testid="sh-behavior-section"
          className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Penilaian Behavior SH (Bobot 20%)
              </h2>
              {!canEditBehavior ? (
                <p className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Dinilai oleh Manager R&amp;D
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Masing-masing indikator berbobot 4% dari total KPI
                </p>
              )}
            </div>
            <div className="text-right tabular-nums">
              <div className="text-xs font-semibold text-[#B91C26]">
                {(behaviorAverage * 0.2).toFixed(1)} / 20
              </div>
              <div className="text-[11px] text-slate-400">Rata-rata {behaviorAverage}%</div>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {BEHAVIOR_FIELDS.map(({ key, label }) => {
              const value = draftData.behavior?.[key] ?? 0;
              return (
                <div
                  key={key}
                  className="px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/60"
                >
                  <label
                    htmlFor={`sh-behavior-${key}`}
                    className="text-xs font-semibold text-slate-800"
                  >
                    {label}
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      id={`sh-behavior-${key}`}
                      type="number"
                      min="0"
                      max="100"
                      disabled={!canEditBehavior}
                      value={value}
                      onChange={(e) => {
                        if (!canEditBehavior) return;
                        onBehaviorChange(key, e.target.value);
                      }}
                      className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-right tabular-nums text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    />
                    <span className="text-xs text-slate-400 font-medium w-3">%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
