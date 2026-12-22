import React, { useMemo, useState } from 'react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import {
  BehaviorScores,
  MonthData,
  Project,
  RtlAlignmentSubRow,
  RtlDisciplinaryEntry,
  RtlProjectEvaluation,
  RtlSectionHeadMonthData,
  RtlSlaActivityEntry,
  RtlStaffMonthData,
} from '../types';
import { DEFAULT_BEHAVIOR, MONTHS, cn } from '../utils';
import {
  RTL_MONTHS_ID,
  RTL_REPORT_DOC_TYPES,
  evaluateRtlFormQualityIndex,
  evaluateRtlReportDocIndices,
} from '../rtlStaffKpi';
import { RTL_SH_ALIGNMENT_DEFAULT_INDICATORS } from '../rtlSectionHeadKpi';

interface RtlSupportDataPanelProps {
  mode: 'staff' | 'section-head';
  selectedYear: string;
  selectedMonth: string;
  completedProjectsThisMonth: Project[];
  draftData: MonthData;
  canEditBehavior: boolean;
  onChangeDraft: <K extends keyof MonthData>(field: K, value: MonthData[K]) => void;
  onBehaviorChange: (field: keyof BehaviorScores, rawVal: string) => void;
}

const BEHAVIOR_FIELDS: { key: keyof BehaviorScores; label: string }[] = [
  { key: 'resp', label: 'Responsiveness' },
  { key: 'pos', label: 'Positivity' },
  { key: 'exc', label: 'Excellence' },
  { key: 'compas', label: 'Compassion' },
  { key: 'team', label: 'Teamwork' },
];

const QUARTER_MAP: ('Q1' | 'Q2' | 'Q3' | 'Q4')[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export const RtlSupportDataPanel: React.FC<RtlSupportDataPanelProps> = ({
  mode,
  selectedYear,
  selectedMonth,
  completedProjectsThisMonth,
  draftData,
  canEditBehavior,
  onChangeDraft,
  onBehaviorChange,
}) => {
  const [activeTab, setActiveTab] = useState<'projects' | 'ops' | 'audit' | 'behavior'>('projects');

  const monthIdx = Math.max(0, MONTHS.indexOf(selectedMonth));
  const monthLabelId = RTL_MONTHS_ID[monthIdx] || selectedMonth;
  const activeQuarter = QUARTER_MAP[Math.floor(monthIdx / 3)] || 'Q1';

  const staffData: RtlStaffMonthData = draftData.rtlStaff || { slaActivities: [], projectOverrides: {} };
  const shData: RtlSectionHeadMonthData = draftData.rtlSectionHead || {
    disciplinaryEntries: [],
    slaActivities: [],
    alignmentSubRows: [],
    projectOverrides: {},
  };

  const updateStaffData = (patch: Partial<RtlStaffMonthData>) => {
    onChangeDraft('rtlStaff', { ...staffData, ...patch });
  };

  const updateShData = (patch: Partial<RtlSectionHeadMonthData>) => {
    onChangeDraft('rtlSectionHead', { ...shData, ...patch });
  };

  const updateProjectOverride = (projectId: string, patch: Partial<RtlProjectEvaluation>) => {
    if (mode === 'staff') {
      const current = staffData.projectOverrides?.[projectId] || {};
      updateStaffData({
        projectOverrides: {
          ...(staffData.projectOverrides || {}),
          [projectId]: { ...current, ...patch },
        },
      });
    } else {
      const current = shData.projectOverrides?.[projectId] || {};
      updateShData({
        projectOverrides: {
          ...(shData.projectOverrides || {}),
          [projectId]: { ...current, ...patch },
        },
      });
    }
  };

  const getMergedEval = (project: Project): RtlProjectEvaluation => {
    const ov =
      mode === 'staff'
        ? staffData.projectOverrides?.[project.id]
        : shData.projectOverrides?.[project.id];
    return { ...(project.rtlMeta || {}), ...(ov || {}) };
  };

  const slaList: RtlSlaActivityEntry[] =
    mode === 'staff' ? staffData.slaActivities || [] : shData.slaActivities || [];

  const setSlaList = (next: RtlSlaActivityEntry[]) => {
    if (mode === 'staff') {
      updateStaffData({ slaActivities: next });
    } else {
      updateShData({ slaActivities: next });
    }
  };

  const addSlaRow = () => {
    setSlaList([
      ...slaList,
      {
        id: `rtl-sla-${Date.now()}`,
        date: `${selectedYear}-${String(monthIdx + 1).padStart(2, '0')}-15`,
        pic: mode === 'staff' ? 'Gerry' : 'Tim RTL',
        activity: '',
        standard: 1,
        actual: 1,
      },
    ]);
  };

  const disciplinaryList: RtlDisciplinaryEntry[] = shData.disciplinaryEntries || [];
  const initDisciplinaryDefaults = () => {
    updateShData({
      disciplinaryEntries: [
        { id: `disc-rifky-${selectedMonth}`, personLabel: 'Rifky Dwi Ananda', employeeName: 'Rifky Dwi Ananda', lateCount: 0, absentCount: 0 },
        { id: `disc-gerry-${selectedMonth}`, personLabel: 'Gerry Sandy Yudita', employeeName: 'Gerry Sandy Yudita', lateCount: 0, absentCount: 0 },
      ],
    });
  };

  const alignmentRows: RtlAlignmentSubRow[] = shData.alignmentSubRows || [];
  const initAlignmentDefaults = () => {
    updateShData({
      alignmentSubRows: RTL_SH_ALIGNMENT_DEFAULT_INDICATORS.map((indicator, idx) => ({
        id: `align-${selectedMonth}-${idx + 1}`,
        indicator,
        standard: 'Sesuai',
        achievement: 'Sesuai',
        actual: 'Sesuai',
        index: 1,
      })),
    });
  };

  const auditEntry = mode === 'staff' ? staffData.auditEntry : shData.auditEntry;
  const setAuditActual = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (mode === 'staff') updateStaffData({ auditEntry: null });
      else updateShData({ auditEntry: null });
      onChangeDraft('docScore', 0);
      return;
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return;
    const normalized = n > 1 ? Math.min(1, n / 100) : Math.max(0, Math.min(1, n));
    const nextAudit = {
      quarter: activeQuarter,
      auditedProject: auditEntry?.auditedProject || `Audit RTL ${activeQuarter}`,
      actual: normalized,
      note: auditEntry?.note,
    };
    if (mode === 'staff') updateStaffData({ auditEntry: nextAudit });
    else updateShData({ auditEntry: nextAudit });
    onChangeDraft('docScore', Math.round(normalized * 100));
  };

  const behaviorAverage = useMemo(() => {
    const b = draftData.behavior || DEFAULT_BEHAVIOR;
    return Math.round((b.resp + b.pos + b.exc + b.compas + b.team) / 5);
  }, [draftData.behavior]);

  return (
    <div className="space-y-4">
      {/* Header + Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
        <div>
          <h3 className="text-[14px] font-bold text-[#1e2433]">
            Support Data RTL — {mode === 'staff' ? 'RTL Sr. Staff (5 Sheet)' : 'Section Head RTL (1 Sheet)'}
          </h3>
          <p className="text-[12px] text-slate-500">
            Periode {monthLabelId} {selectedYear} ({activeQuarter}) · {completedProjectsThisMonth.length} proyek RTL closed bulan ini
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('projects')}
            className={cn(
              'px-2.5 py-1 text-[12px] font-semibold rounded-md transition',
              activeTab === 'projects' ? 'bg-white text-[#1e2433] shadow-sm' : 'text-slate-600 hover:text-[#1e2433]'
            )}
          >
            {mode === 'staff' ? 'Proyek & Formulasi' : 'Proyek & Biaya (1A–1C)'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ops')}
            className={cn(
              'px-2.5 py-1 text-[12px] font-semibold rounded-md transition',
              activeTab === 'ops' ? 'bg-white text-[#1e2433] shadow-sm' : 'text-slate-600 hover:text-[#1e2433]'
            )}
          >
            {mode === 'staff' ? 'Kaizen & SLA (2B–2C)' : 'Operasional Tim (2A–2D)'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={cn(
              'px-2.5 py-1 text-[12px] font-semibold rounded-md transition',
              activeTab === 'audit' ? 'bg-white text-[#1e2433] shadow-sm' : 'text-slate-600 hover:text-[#1e2433]'
            )}
          >
            {mode === 'staff' ? 'Audit 3C' : 'Audit, Culinary & Penyelarasan'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('behavior')}
            className={cn(
              'px-2.5 py-1 text-[12px] font-semibold rounded-md transition',
              activeTab === 'behavior' ? 'bg-white text-[#1e2433] shadow-sm' : 'text-slate-600 hover:text-[#1e2433]'
            )}
          >
            Behavior (20%)
          </button>
        </div>
      </div>

      {/* TAB 1: PROJECTS */}
      {activeTab === 'projects' && (
        <div className="space-y-3">
          {mode === 'staff' && completedProjectsThisMonth.length === 0 && (
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 bg-amber-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(staffData.zeroClosedProjectMonth)}
                onChange={(e) => updateStaffData({ zeroClosedProjectMonth: e.target.checked })}
                className="mt-0.5 rounded border-amber-400 text-[#D9232E] focus:ring-[#D9232E]"
              />
              <span className="text-[12px] text-amber-900">
                <strong className="font-semibold">Tandai sebagai bulan 0 proyek closed (Indeks 0%)</strong>
                <span className="block text-amber-800 mt-0.5">
                  Sesuai aturan IPP RTL Gerry (mis. Juli), bulan tanpa proyek closed akan dihitung 0% pada indikator 1A–1D, 2A, 3A, 3B1, dan 3B2.
                </span>
              </span>
            </label>
          )}

          {mode === 'section-head' && (
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(shData.projectCostBlankSlot)}
                onChange={(e) => updateShData({ projectCostBlankSlot: e.target.checked })}
                className="mt-0.5 rounded border-slate-300 text-[#1e3a5f]"
              />
              <span className="text-[12px] text-slate-700">
                <strong className="font-semibold">Biarkan 1B RTL Dev Project Cost kosong (Slot Input Sem 2)</strong>
                <span className="block text-slate-500 mt-0.5">
                  Jika dicentang, nilai 1B pada bulan ini dibiarkan kosong (—) tanpa fallback sesuai template Section Head RTL.
                </span>
              </span>
            </label>
          )}

          {completedProjectsThisMonth.length === 0 ? (
            <div className="py-6 text-center text-[12px] text-slate-400 border border-dashed border-slate-200 rounded-xl">
              Tidak ada proyek RTL closed pada bulan {monthLabelId} {selectedYear}.
            </div>
          ) : (
            <div className="space-y-3">
              {completedProjectsThisMonth.map((proj) => {
                const meta = getMergedEval(proj);
                const fq = evaluateRtlFormQualityIndex(proj, meta);
                const rep = evaluateRtlReportDocIndices(proj, meta);
                return (
                  <div
                    key={proj.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div>
                        <div className="text-[13px] font-bold text-[#1e2433]">{proj.namaProject}</div>
                        <div className="text-[11px] text-slate-500">
                          PIC: {proj.pic} · Target: {meta.revisedTargetDate || proj.targetPenyelesaian || '—'} · Closed: {meta.actualClosedDate || proj.completedDate || '—'}
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        1A/1C: {fq.index === null ? 'N/A' : fq.index === 1 ? '100%' : '0%'} · 3B2: {rep.indices.length} dok
                      </div>
                    </div>

                    {mode === 'staff' ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[12px]">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Target Perubahan (3B1)
                          </label>
                          <input
                            type="date"
                            value={meta.revisedTargetDate || ''}
                            onChange={(e) =>
                              updateProjectOverride(proj.id, { revisedTargetDate: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-[12px]"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Justifikasi Timeline (tulis [EKSTERNAL] untuk pengecualian 100%)
                          </label>
                          <input
                            type="text"
                            value={meta.timelineNote ?? proj.notes ?? ''}
                            onChange={(e) =>
                              updateProjectOverride(proj.id, { timelineNote: e.target.value })
                            }
                            placeholder="Contoh: [EKSTERNAL] Menunggu jadwal vendor kemasan"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-[12px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            1A Formulation Quality
                          </label>
                          <select
                            value={
                              meta.formQualityIndex === 1
                                ? '1'
                                : meta.formQualityIndex === 0
                                ? '0'
                                : meta.formQualityStandard === '-'
                                ? 'na'
                                : 'auto'
                            }
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === '1') updateProjectOverride(proj.id, { formQualityIndex: 1, formQualityStandard: '80%', formQualityActual: '80%' });
                              else if (v === '0') updateProjectOverride(proj.id, { formQualityIndex: 0 });
                              else if (v === 'na') updateProjectOverride(proj.id, { formQualityIndex: null, formQualityStandard: '-', formQualityActual: '-' });
                              else updateProjectOverride(proj.id, { formQualityIndex: undefined, formQualityStandard: undefined, formQualityActual: undefined });
                            }}
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-[12px]"
                          >
                            <option value="auto">Otomatis</option>
                            <option value="1">Sesuai (100%)</option>
                            <option value="0">Tidak Sesuai (0%)</option>
                            <option value="na">N/A (Non-Formulasi)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            1B Repetition Formulasi (Maks 3x)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={meta.formRepActual ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? null : Number(e.target.value);
                              updateProjectOverride(proj.id, {
                                formRepStandard: val === null ? null : 3,
                                formRepActual: val,
                                formRepIndex: val === null ? null : val <= 3 ? 1 : 0,
                              });
                            }}
                            placeholder="Kosong = Auto / N/A"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-[12px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            1D Repetition Sensori (Maks 1x)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={meta.sensoryRepActual ?? ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? null : Number(e.target.value);
                              updateProjectOverride(proj.id, {
                                sensoryRepStandard: val === null ? null : 1,
                                sensoryRepActual: val,
                                sensoryRepIndex: val === null ? null : val <= 1 ? 1 : 0,
                              });
                            }}
                            placeholder="Kosong = Auto / N/A"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-[12px]"
                          />
                        </div>
                        <div className="md:col-span-3 pt-1">
                          <div className="text-[11px] font-semibold text-slate-500 mb-1">
                            3B2 Revisi Dokumen (Std &lt;= 2x)
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                            {RTL_REPORT_DOC_TYPES.map((docType) => {
                              const existing = (meta.reportDocs || []).find((d) => d.docType === docType);
                              return (
                                <div key={docType}>
                                  <label className="block text-[10px] text-slate-500 truncate" title={docType}>
                                    {docType}
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    value={existing?.revisions ?? ''}
                                    onChange={(e) => {
                                      const rev = e.target.value === '' ? null : Number(e.target.value);
                                      const nextDocs = RTL_REPORT_DOC_TYPES.map((dt) => {
                                        if (dt === docType) {
                                          return {
                                            docType: dt,
                                            revisions: rev,
                                            index: rev === null ? null : ((rev <= 2 ? 1 : 0) as 0 | 1),
                                          };
                                        }
                                        const prev = (meta.reportDocs || []).find((d) => d.docType === dt);
                                        return prev || { docType: dt, revisions: null, index: null };
                                      });
                                      updateProjectOverride(proj.id, { reportDocs: nextDocs });
                                    }}
                                    placeholder="-"
                                    className="w-full px-2 py-1 border border-slate-200 rounded-md font-mono text-[11px]"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-[12px]">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            1B Budget Proyek (Rp, 0 = N/A)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={meta.costBudgetRp ?? ''}
                            onChange={(e) =>
                              updateProjectOverride(proj.id, {
                                costBudgetRp: e.target.value === '' ? null : Number(e.target.value),
                                costIndex: undefined,
                              })
                            }
                            placeholder="0"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-[12px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            1B Biaya Aktual (Rp)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={meta.costActualRp ?? ''}
                            onChange={(e) =>
                              updateProjectOverride(proj.id, {
                                costActualRp: e.target.value === '' ? null : Number(e.target.value),
                                costIndex: undefined,
                              })
                            }
                            placeholder="0"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-[12px]"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Catatan 1B (tulis [OVER APPROVED] untuk Indeks 100%)
                          </label>
                          <input
                            type="text"
                            value={meta.costNote || ''}
                            onChange={(e) =>
                              updateProjectOverride(proj.id, {
                                costNote: e.target.value,
                                costIndex: undefined,
                              })
                            }
                            placeholder="[OVER APPROVED] Disetujui Manager R&D"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-[12px]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OPERATIONS (2A–2D / 2B–2C) */}
      {activeTab === 'ops' && (
        <div className="space-y-4">
          {mode === 'section-head' && (
            <>
              {/* 2A Disciplinary */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-[13px] font-bold text-[#1e2433]">
                      2A. Disciplinary &amp; Absenteeism Level (Terlambat &lt;= 2x · Absen = 0)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Kosongkan seluruh baris jika bulan ini adalah slot input Sem 2 yang belum diisi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={initDisciplinaryDefaults}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                  >
                    + Isi Template Tim RTL
                  </button>
                </div>

                {disciplinaryList.length === 0 ? (
                  <div className="text-[12px] text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                    Slot kosong (—). Klik &ldquo;Isi Template Tim RTL&rdquo; untuk mengisi data absensi bulan ini.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {disciplinaryList.map((entry, idx) => (
                      <div key={entry.id} className="grid grid-cols-12 gap-2 items-center text-[12px]">
                        <input
                          type="text"
                          value={entry.employeeName || entry.personLabel || ''}
                          onChange={(e) => {
                            const next = [...disciplinaryList];
                            next[idx] = { ...entry, personLabel: e.target.value, employeeName: e.target.value };
                            updateShData({ disciplinaryEntries: next });
                          }}
                          className="col-span-5 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                          placeholder="Nama karyawan"
                        />
                        <input
                          type="number"
                          min={0}
                          value={entry.lateCount ?? ''}
                          onChange={(e) => {
                            const next = [...disciplinaryList];
                            next[idx] = {
                              ...entry,
                              lateCount: e.target.value === '' ? null : Number(e.target.value),
                            };
                            updateShData({ disciplinaryEntries: next });
                          }}
                          className="col-span-3 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                          placeholder="Terlambat (<=2)"
                        />
                        <input
                          type="number"
                          min={0}
                          value={entry.absentCount ?? ''}
                          onChange={(e) => {
                            const next = [...disciplinaryList];
                            next[idx] = {
                              ...entry,
                              absentCount: e.target.value === '' ? null : Number(e.target.value),
                            };
                            updateShData({ disciplinaryEntries: next });
                          }}
                          className="col-span-3 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                          placeholder="Mangkir (=0)"
                        />
                        <button
                          type="button"
                          aria-label={`Hapus data absensi ${entry.employeeName}`}
                          onClick={() =>
                            updateShData({
                              disciplinaryEntries: disciplinaryList.filter((_, i) => i !== idx),
                            })
                          }
                          className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2B Headcount */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-[13px] font-bold text-[#1e2433]">
                    2B. Productivity Headcount (Default 1.5 = SH 0.5 + Staff 1.0)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Standar produktivitas = 1 / Headcount ({(1 / (shData.headcount || 1.5)).toFixed(2)} proyek/orang/bulan).
                  </p>
                </div>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={shData.headcount ?? 1.5}
                  onChange={(e) =>
                    updateShData({
                      headcount: e.target.value === '' ? undefined : Number(e.target.value),
                    })
                  }
                  className="w-28 px-3 py-1.5 border border-slate-200 rounded-lg font-mono text-[13px] text-right"
                />
              </div>
            </>
          )}

          {/* 2B / 2C Kaizen Improvement */}
          <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-[13px] font-bold text-[#1e2433]">
                  {mode === 'staff' ? '2B. Improvement Level (Kaizen)' : '2C. Improvement Level (Kaizen)'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Target 1 ide/bulan. Isi angka 0 untuk skor 0%, 1+ untuk 100%, atau kosongkan bila belum diisi.
                </p>
              </div>
              <input
                type="number"
                min={0}
                value={
                  mode === 'staff'
                    ? staffData.kaizenActualOverride ?? ''
                    : shData.improvementActualOverride ?? ''
                }
                onChange={(e) => {
                  const val = e.target.value === '' ? null : Number(e.target.value);
                  if (mode === 'staff') updateStaffData({ kaizenActualOverride: val });
                  else updateShData({ improvementActualOverride: val });
                }}
                placeholder="Kosong (—)"
                className="w-32 px-3 py-1.5 border border-slate-200 rounded-lg font-mono text-[12px] text-right"
              />
            </div>
          </div>

          {/* 2C / 2D SLA */}
          <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-[13px] font-bold text-[#1e2433]">
                  {mode === 'staff' ? '2C. SLA RTL Sr. Staff' : '2D. SLA Section RTL (Tim)'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Aktivitas support SLA bulan {monthLabelId}.
                </p>
              </div>
              <button
                type="button"
                onClick={addSlaRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah SLA
              </button>
            </div>

            <label className="flex items-center gap-2 text-[12px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(
                  mode === 'staff' ? staffData.slaNoRequestCarryForward : shData.slaNoRequestCarryForward
                )}
                onChange={(e) => {
                  if (mode === 'staff') updateStaffData({ slaNoRequestCarryForward: e.target.checked });
                  else updateShData({ slaNoRequestCarryForward: e.target.checked });
                }}
                className="rounded border-slate-300"
              />
              <span>Tidak ada permintaan SLA bulan ini (Carry-Forward kumulatif bulan sebelumnya)</span>
            </label>

            {slaList.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center text-[12px]">
                <input
                  type="text"
                  value={item.activity}
                  onChange={(e) => {
                    const next = [...slaList];
                    next[idx] = { ...item, activity: e.target.value };
                    setSlaList(next);
                  }}
                  placeholder="Aktivitas SLA"
                  className="col-span-6 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                />
                <input
                  type="number"
                  min={0}
                  value={item.standard ?? ''}
                  onChange={(e) => {
                    const next = [...slaList];
                    next[idx] = { ...item, standard: e.target.value === '' ? null : Number(e.target.value) };
                    setSlaList(next);
                  }}
                  placeholder="Std"
                  className="col-span-2 px-2 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={item.actual ?? ''}
                  onChange={(e) => {
                    const next = [...slaList];
                    next[idx] = { ...item, actual: e.target.value === '' ? null : Number(e.target.value) };
                    setSlaList(next);
                  }}
                  placeholder="Aktual"
                  className="col-span-3 px-2 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
                <button
                  type="button"
                  aria-label={`Hapus aktivitas SLA ${idx + 1}`}
                  onClick={() => setSlaList(slaList.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: AUDIT 3C + CULINARY 4 + ALIGNMENT 5 */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
            <h4 className="text-[13px] font-bold text-[#1e2433]">
              3C. Documentation &amp; Filing — Audit Kuartal {activeQuarter}
            </h4>
            <p className="text-[11px] text-slate-500">
              Isi nilai 100 (atau 1) bila audit {activeQuarter} terpenuhi, atau kosongkan bila kuartal belum diaudit (Q3–Q4 kosong tanpa fallback).
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[12px]">
              <input
                type="text"
                value={auditEntry?.auditedProject || ''}
                onChange={(e) => {
                  const next = {
                    quarter: activeQuarter,
                    auditedProject: e.target.value,
                    actual: auditEntry?.actual ?? null,
                    note: auditEntry?.note,
                  };
                  if (mode === 'staff') updateStaffData({ auditEntry: next });
                  else updateShData({ auditEntry: next });
                }}
                placeholder="Proyek yang diaudit"
                className="md:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={
                  auditEntry?.actual !== null && auditEntry?.actual !== undefined
                    ? Math.round(auditEntry.actual * 100)
                    : ''
                }
                onChange={(e) => setAuditActual(e.target.value)}
                placeholder="Skor Audit (0–100 / kosong)"
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-right"
              />
            </div>
          </div>

          {mode === 'section-head' && (
            <>
              {/* 4. Culinary Innovation */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
                <h4 className="text-[13px] font-bold text-[#1e2433]">
                  4. Culinary Innovation (Target 1 Spesifikasi Desain Produk / Bulan)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[12px]">
                  <input
                    type="text"
                    value={shData.culinaryEntry?.productSpec || shData.culinaryEntry?.specTitle || ''}
                    onChange={(e) =>
                      updateShData({
                        culinaryEntry: {
                          specTitle: e.target.value,
                          productSpec: e.target.value,
                          standard: shData.culinaryEntry?.standard ?? 1,
                          actual: shData.culinaryEntry?.actual ?? null,
                        },
                      })
                    }
                    placeholder="Nama produk / spesifikasi culinary innovation"
                    className="md:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={shData.culinaryEntry?.actual ?? ''}
                    onChange={(e) =>
                      updateShData({
                        culinaryEntry: {
                          specTitle: shData.culinaryEntry?.specTitle || shData.culinaryEntry?.productSpec || '',
                          productSpec: shData.culinaryEntry?.productSpec || shData.culinaryEntry?.specTitle || '',
                          standard: 1,
                          actual: e.target.value === '' ? null : Number(e.target.value),
                        },
                      })
                    }
                    placeholder="Aktual (1 / kosong)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-right"
                  />
                </div>
              </div>

              {/* 5. Penyelarasan Performance */}
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-[13px] font-bold text-[#1e2433]">
                      5. Penyelarasan Performance Sr. Staff s/d Manager (5 Sub-Indikator)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Kosongkan jika bulan ini termasuk slot input Sem 2.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={initAlignmentDefaults}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                  >
                    + Isi 5 Indikator Standar
                  </button>
                </div>

                {alignmentRows.length === 0 ? (
                  <div className="text-[12px] text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                    Slot kosong (—).
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {alignmentRows.map((row, idx) => (
                      <div key={row.id} className="grid grid-cols-12 gap-2 items-center text-[12px]">
                        <span className="col-span-8 text-slate-700 truncate" title={row.indicator}>
                          {row.indicator}
                        </span>
                        <select
                          aria-label={`Status penyelarasan ${row.indicator}`}
                          value={row.index === 1 ? '1' : row.index === 0 ? '0' : ''}
                          onChange={(e) => {
                            const next = [...alignmentRows];
                            const v = e.target.value;
                            const label = v === '1' ? 'Sesuai' : v === '0' ? 'Belum Sesuai' : '';
                            next[idx] = {
                              ...row,
                              achievement: label,
                              actual: label,
                              index: v === '1' ? 1 : v === '0' ? 0 : null,
                            };
                            updateShData({ alignmentSubRows: next });
                          }}
                          className="col-span-4 px-2 py-1 border border-slate-200 rounded-lg bg-white text-[12px]"
                        >
                          <option value="">Kosong (—)</option>
                          <option value="1">Sesuai (100%)</option>
                          <option value="0">Belum Sesuai (0%)</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: BEHAVIOR REVIEW (20%) */}
      {activeTab === 'behavior' && (
        <div className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-[13px] font-bold text-[#1e2433]">
                Behavior Review 360-Degree (20%)
              </h4>
              <p className="text-[11px] text-slate-500">
                Rata-rata saat ini: <strong className="font-mono text-[#1e2433]">{behaviorAverage}%</strong> · Biarkan 0 bila belum ada penilaian.
              </p>
            </div>
            {!canEditBehavior && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Lock className="w-3.5 h-3.5" /> Hanya Manager / Atasan
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {BEHAVIOR_FIELDS.map(({ key, label }) => (
              <div key={key}>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {label} (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!canEditBehavior}
                  value={draftData.behavior?.[key] ?? 0}
                  onChange={(e) => onBehaviorChange(key, e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-[13px] text-right disabled:bg-slate-50 disabled:text-slate-400"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
