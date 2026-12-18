import React, { useMemo } from 'react';
import { Download, Lock, Plus, Trash2 } from 'lucide-react';
import {
  BehaviorScores,
  ImpReportAccuracyEntry,
  ImpSensoryEntry,
  ImpSensoryResult,
  ImpStaffMonthData,
  MonthData,
  Project,
} from '../types';
import { DEFAULT_BEHAVIOR, MONTHS, cn } from '../utils';
import {
  IMP_SENSORY_RESULT_OPTIONS,
  getImpSensoryIndex,
} from '../impStaffKpi';

interface ImpStaffSupportPanelProps {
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

const QUARTER_INFO: { label: string; months: string }[] = [
  { label: 'Q1', months: 'Jan–Mar' },
  { label: 'Q2', months: 'Apr–Jun' },
  { label: 'Q3', months: 'Jul–Sep' },
  { label: 'Q4', months: 'Okt–Des' },
];

export const ImpStaffSupportPanel: React.FC<ImpStaffSupportPanelProps> = ({
  selectedYear,
  selectedMonth,
  completedProjectsThisMonth,
  draftData,
  canEditBehavior,
  onChangeDraft,
  onBehaviorChange,
}) => {
  const impData: ImpStaffMonthData = draftData.impStaff || {};
  const sensoryEntries = impData.sensoryEntries || [];
  const reportAccuracyEntries = impData.reportAccuracyEntries || [];
  const hasExplicitAudit =
    typeof impData.docAuditScore === 'number' && Number.isFinite(impData.docAuditScore);

  const monthIdx = Math.max(0, MONTHS.indexOf(selectedMonth));
  const activeQuarter = QUARTER_INFO[Math.floor(monthIdx / 3)] || QUARTER_INFO[0];

  const updateImpData = (patch: Partial<ImpStaffMonthData>) => {
    const next: ImpStaffMonthData = {
      ...impData,
      ...patch,
    };
    onChangeDraft('impStaff', next);
  };

  const behaviorAverage = useMemo(() => {
    const b = draftData.behavior || DEFAULT_BEHAVIOR;
    return Math.round((b.resp + b.pos + b.exc + b.compas + b.team) / 5);
  }, [draftData.behavior]);

  const sensorySummary = useMemo(() => {
    const indices = sensoryEntries
      .map((e) => getImpSensoryIndex(e.result))
      .filter((v): v is 0 | 1 => v !== null);
    if (indices.length === 0) return null;
    const avg = (indices.reduce((a, b) => a + b, 0) / indices.length) * 100;
    return { count: indices.length, pct: avg };
  }, [sensoryEntries]);

  const reportSummary = useMemo(() => {
    if (reportAccuracyEntries.length === 0) return null;
    const passCount = reportAccuracyEntries.filter((r) => Number(r.revisions) <= 2).length;
    return {
      count: reportAccuracyEntries.length,
      pct: (passCount / reportAccuracyEntries.length) * 100,
    };
  }, [reportAccuracyEntries]);

  const handleSeedSensoryFromProjects = () => {
    if (completedProjectsThisMonth.length === 0) return;
    const existingNames = new Set(
      sensoryEntries.map((s) => s.testName.trim().toLowerCase())
    );
    const additions: ImpSensoryEntry[] = completedProjectsThisMonth
      .filter((p) => !existingNames.has(p.namaProject.trim().toLowerCase()))
      .map((p, idx) => ({
        id: `imp-sens-${Date.now()}-${idx}`,
        testName: p.namaProject,
        result: 'Sama dengan Standar' as ImpSensoryResult,
        note: '',
      }));
    if (additions.length === 0) return;
    updateImpData({ sensoryEntries: [...sensoryEntries, ...additions] });
  };

  const handleSeedReportsFromProjects = () => {
    if (completedProjectsThisMonth.length === 0) return;
    const existingNames = new Set(
      reportAccuracyEntries.map((r) => r.documentName.trim().toLowerCase())
    );
    const additions: ImpReportAccuracyEntry[] = completedProjectsThisMonth
      .filter((p) => !existingNames.has(p.namaProject.trim().toLowerCase()))
      .map((p, idx) => ({
        id: `imp-rep-${Date.now()}-${idx}`,
        documentName: p.namaProject,
        revisions: Number(p.documentRevisions || 0),
        note: '',
      }));
    if (additions.length === 0) return;
    updateImpData({ reportAccuracyEntries: [...reportAccuracyEntries, ...additions] });
  };

  return (
    <div data-testid="imp-staff-support-panel" className="space-y-5">
      {/* Row 1: 12-Col Grid (5 cols Productivity/Audit/Behavior | 7 cols Kaizen/SLA) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-5">
          {/* Productivity (IMP: >=1/month) & Quarterly Documentation Audit (3c) */}
          <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              <div className="p-4 sm:p-5">
                <div className="text-xs font-semibold text-slate-700">
                  Produktivitas PPRI (2a)
                </div>
                <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-2xl font-bold text-slate-900 leading-none">
                    {completedProjectsThisMonth.length}
                  </span>
                  <span className="text-xs text-slate-500">/ Target ≥1 selesai</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Standar Section IMP: minimal 1 proyek selesai per bulan ({selectedMonth}{' '}
                  {selectedYear === 'All' ? '' : selectedYear}).
                </p>
              </div>

              <div className="p-4 sm:p-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="imp-doc-audit-score"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Audit Dokumentasi ({activeQuarter.label})
                  </label>
                  <span className="text-[10.5px] font-medium text-slate-400">
                    {activeQuarter.months}
                  </span>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasExplicitAudit}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const initial = draftData.docScore > 0 ? draftData.docScore : 100;
                        updateImpData({ docAuditScore: initial });
                        onChangeDraft('docScore', initial);
                      } else {
                        updateImpData({ docAuditScore: null });
                        onChangeDraft('docScore', 0);
                      }
                    }}
                    className="rounded border-slate-300 text-[#D9232E] focus:ring-[#D9232E]/25"
                  />
                  <span>Audit sudah dinilai (isi skor)</span>
                </label>

                {hasExplicitAudit ? (
                  <div className="flex items-center gap-2">
                    <input
                      id="imp-doc-audit-score"
                      type="number"
                      min="0"
                      max="100"
                      value={impData.docAuditScore ?? 0}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0));
                        updateImpData({ docAuditScore: val });
                        onChangeDraft('docScore', val);
                      }}
                      className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm font-bold text-slate-900 bg-white tabular-nums focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15"
                    />
                    <span className="text-xs font-medium text-slate-500">%</span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Skor indikator 3c pada {activeQuarter.label} tampil kosong (—) seperti IPP resmi sampai hasil audit tersedia.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Behavior Review Card (20% Weight) */}
          <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Penilaian Behavior (Bobot 20%)
                </h2>
                {!canEditBehavior ? (
                  <p className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Dinilai oleh Section Head / Manager R&amp;D
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Isi 0 jika penilaian 360° belum dilakukan (tampil kosong di Scorecard IMP)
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
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <label
                        htmlFor={`imp-behavior-${key}`}
                        className="block text-xs font-semibold text-slate-800"
                      >
                        {label}
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        Kontribusi: {((value / 100) * 4).toFixed(1)} / 4.0 poin
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        id={`imp-behavior-${key}`}
                        type="number"
                        min="0"
                        max="100"
                        disabled={!canEditBehavior}
                        value={value}
                        onChange={(e) => {
                          if (!canEditBehavior) return;
                          onBehaviorChange(key, e.target.value);
                        }}
                        className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-right tabular-nums text-slate-800 bg-white focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                      <span className="text-xs text-slate-400 font-medium w-3">%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Kaizen (with Contoh & Tujuan for IMP 6th Sheet) & SLA */}
        <div className="lg:col-span-7 space-y-5">
          {/* Improvement / Kaizen (2b) */}
          <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Improvement / Kaizen (2b · Sheet 6 Improvement)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Standar ≥1 improvement per bulan. Field Contoh &amp; Tujuan akan mengisi sheet <strong>Improvement</strong> saat export Excel.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onChangeDraft('kaizenEntries', [
                    ...draftData.kaizenEntries,
                    {
                      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      desc: '',
                      impact: '',
                      contoh: '',
                      tujuan: '',
                    },
                  ]);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Kaizen
              </button>
            </div>

            {draftData.kaizenEntries.length === 0 ? (
              <div className="px-5 py-7 text-center">
                <p className="text-xs font-medium text-slate-600">
                  Belum ada catatan Kaizen untuk {selectedMonth}.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {draftData.kaizenEntries.map((k, i) => (
                  <div key={k.id} className="px-5 py-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        Improvement #{i + 1}
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus Improvement #${i + 1}`}
                        onClick={() =>
                          onChangeDraft(
                            'kaizenEntries',
                            draftData.kaizenEntries.filter((x) => x.id !== k.id)
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Judul / Deskripsi Improvement *
                        </label>
                        <textarea
                          value={k.desc}
                          onChange={(e) => {
                            const next = draftData.kaizenEntries.map((entry, idx) =>
                              idx === i ? { ...entry, desc: e.target.value } : entry
                            );
                            onChangeDraft('kaizenEntries', next);
                          }}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                          rows={2}
                          placeholder="Judul improvement / sistem yang dibuat..."
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Dampak / Keterangan
                        </label>
                        <textarea
                          value={k.impact}
                          onChange={(e) => {
                            const next = draftData.kaizenEntries.map((entry, idx) =>
                              idx === i ? { ...entry, impact: e.target.value } : entry
                            );
                            onChangeDraft('kaizenEntries', next);
                          }}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                          rows={2}
                          placeholder="Hasil / manfaat bagi operasional..."
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Contoh Implementasi (Sheet Improvement)
                        </label>
                        <input
                          type="text"
                          value={k.contoh || ''}
                          onChange={(e) => {
                            const next = draftData.kaizenEntries.map((entry, idx) =>
                              idx === i ? { ...entry, contoh: e.target.value } : entry
                            );
                            onChangeDraft('kaizenEntries', next);
                          }}
                          className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                          placeholder="Contoh penerapan / lampiran..."
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Tujuan (Sheet Improvement)
                        </label>
                        <input
                          type="text"
                          value={k.tujuan || ''}
                          onChange={(e) => {
                            const next = draftData.kaizenEntries.map((entry, idx) =>
                              idx === i ? { ...entry, tujuan: e.target.value } : entry
                            );
                            onChangeDraft('kaizenEntries', next);
                          }}
                          className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                          placeholder="Tujuan perbaikan..."
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Tugas SLA (2c) */}
          <section className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Tugas SLA (2c · Bobot 10%)</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Dukungan operasional, analisa, atau tugas lintas departemen pada {selectedMonth}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onChangeDraft('slaEntries', [
                    ...draftData.slaEntries,
                    {
                      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      desc: '',
                    },
                  ]);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-3 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah SLA
              </button>
            </div>

            {draftData.slaEntries.length === 0 ? (
              <div className="px-5 py-6 text-center text-xs text-slate-500">
                Belum ada tugas SLA untuk {selectedMonth}.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {draftData.slaEntries.map((s, i) => (
                  <div key={s.id} className="px-5 py-3 flex items-center gap-2.5">
                    <span className="text-xs font-semibold text-slate-400 tabular-nums w-6">
                      #{i + 1}
                    </span>
                    <input
                      type="text"
                      value={s.desc}
                      onChange={(e) => {
                        const next = draftData.slaEntries.map((entry, idx) =>
                          idx === i ? { ...entry, desc: e.target.value } : entry
                        );
                        onChangeDraft('slaEntries', next);
                      }}
                      className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E] focus:ring-2 focus:ring-[#D9232E]/15 bg-white"
                      placeholder="Deskripsi tugas SLA..."
                    />
                    <button
                      type="button"
                      aria-label={`Hapus SLA #${i + 1}`}
                      onClick={() =>
                        onChangeDraft(
                          'slaEntries',
                          draftData.slaEntries.filter((x) => x.id !== s.id)
                        )
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Row 2: Dedicated IMP PPRI Tables (1b Uji Beda & Hedonik | 3b2 Report Accuracy) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        {/* 1b. Uji Beda & Uji Mutu Hedonik */}
        <section
          data-testid="imp-sensory-table-section"
          className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Uji Beda &amp; Uji Mutu Hedonik (1b · Bobot 10%)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Terpisah dari daftar proyek · &quot;Tidak sama dengan standar&quot; bernilai 0%
                {sensorySummary ? ` · Capaian ${selectedMonth}: ${sensorySummary.pct.toFixed(1)}% (${sensorySummary.count} uji)` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {completedProjectsThisMonth.length > 0 && (
                <button
                  type="button"
                  onClick={handleSeedSensoryFromProjects}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3 text-slate-500" />
                  Tarik Proyek
                </button>
              )}
              <button
                type="button"
                data-testid="imp-add-sensory-btn"
                onClick={() =>
                  updateImpData({
                    sensoryEntries: [
                      ...sensoryEntries,
                      {
                        id: `imp-sens-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        testName: '',
                        result: 'Sama dengan Standar',
                        note: '',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Uji
              </button>
            </div>
          </div>

          {sensoryEntries.length === 0 ? (
            <div className="px-5 py-7 text-center text-xs text-slate-500">
              Belum ada data Uji Beda &amp; Hedonik khusus pada {selectedMonth}. Klik &quot;Tambah Uji&quot; atau &quot;Tarik Proyek&quot;.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sensoryEntries.map((entry, idx) => {
                const idxVal = getImpSensoryIndex(entry.result);
                return (
                  <div key={entry.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        Uji #{idx + 1} ·{' '}
                        <span
                          className={cn(
                            'font-semibold',
                            idxVal === 0 ? 'text-rose-600' : 'text-emerald-700'
                          )}
                        >
                          Indeks {idxVal ?? 1} ({idxVal === 0 ? '0%' : '100%'})
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus Uji Beda #${idx + 1}`}
                        onClick={() =>
                          updateImpData({
                            sensoryEntries: sensoryEntries.filter((x) => x.id !== entry.id),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        aria-label={`Nama proyek uji beda #${idx + 1}`}
                        value={entry.testName}
                        onChange={(e) => {
                          const next = sensoryEntries.map((row, rIdx) =>
                            rIdx === idx ? { ...row, testName: e.target.value } : row
                          );
                          updateImpData({ sensoryEntries: next });
                        }}
                        placeholder="Nama proyek / sampel uji..."
                        className="sm:col-span-7 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:border-[#D9232E]"
                      />
                      <select
                        aria-label={`Hasil uji beda #${idx + 1}`}
                        value={entry.result}
                        onChange={(e) => {
                          const next = sensoryEntries.map((row, rIdx) =>
                            rIdx === idx
                              ? { ...row, result: e.target.value as ImpSensoryResult }
                              : row
                          );
                          updateImpData({ sensoryEntries: next });
                        }}
                        className="sm:col-span-5 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-[#D9232E]"
                      >
                        {IMP_SENSORY_RESULT_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={entry.note || ''}
                      onChange={(e) => {
                        const next = sensoryEntries.map((row, rIdx) =>
                          rIdx === idx ? { ...row, note: e.target.value } : row
                        );
                        updateImpData({ sensoryEntries: next });
                      }}
                      placeholder="Keterangan / hasil panel (opsional)..."
                      className="w-full px-2.5 py-1.5 border border-slate-200/80 rounded-lg text-[11px] text-slate-700 bg-slate-50/50 focus:outline-none focus:border-[#D9232E] focus:bg-white"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3b2. Report Accuracy (<=2 revisions -> 100%) */}
        <section
          data-testid="imp-report-accuracy-section"
          className="bg-white border border-slate-200/80 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Report Accuracy (3b2 · Bobot 7.5%)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Standar ≤2 revisi per dokumen (LHP / Rancangan Mutu) = 100%
                {reportSummary ? ` · Capaian ${selectedMonth}: ${reportSummary.pct.toFixed(1)}% (${reportSummary.count} dok)` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {completedProjectsThisMonth.length > 0 && (
                <button
                  type="button"
                  data-testid="imp-seed-reports-btn"
                  onClick={handleSeedReportsFromProjects}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3 text-slate-500" />
                  Tarik dari Proyek Selesai
                </button>
              )}
              <button
                type="button"
                data-testid="imp-add-report-btn"
                onClick={() =>
                  updateImpData({
                    reportAccuracyEntries: [
                      ...reportAccuracyEntries,
                      {
                        id: `imp-rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        documentName: '',
                        revisions: 0,
                        note: '',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C26] hover:bg-[#FEE2E2] bg-[#FEF2F2] px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Dokumen
              </button>
            </div>
          </div>

          {reportAccuracyEntries.length === 0 ? (
            <div className="px-5 py-7 text-center text-xs text-slate-500">
              Belum ada catatan dokumen Report Accuracy pada {selectedMonth}. Jika kosong, aplikasi otomatis membaca revisi dari proyek selesai bulan ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {reportAccuracyEntries.map((entry, idx) => {
                const isPass = Number(entry.revisions) <= 2;
                return (
                  <div key={entry.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        Dokumen #{idx + 1} ·{' '}
                        <span className={isPass ? 'text-emerald-700' : 'text-rose-600'}>
                          Indeks {isPass ? '1 (100%)' : '0 (0%)'}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus Dokumen Report #${idx + 1}`}
                        onClick={() =>
                          updateImpData({
                            reportAccuracyEntries: reportAccuracyEntries.filter(
                              (x) => x.id !== entry.id
                            ),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        aria-label={`Nama dokumen report #${idx + 1}`}
                        value={entry.documentName}
                        onChange={(e) => {
                          const next = reportAccuracyEntries.map((row, rIdx) =>
                            rIdx === idx ? { ...row, documentName: e.target.value } : row
                          );
                          updateImpData({ reportAccuracyEntries: next });
                        }}
                        placeholder="Nama proyek / laporan LHP..."
                        className="sm:col-span-8 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-800 bg-white focus:outline-none focus:border-[#D9232E]"
                      />
                      <div className="sm:col-span-4 flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          max="20"
                          aria-label={`Jumlah revisi dokumen #${idx + 1}`}
                          value={entry.revisions}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0));
                            const next = reportAccuracyEntries.map((row, rIdx) =>
                              rIdx === idx ? { ...row, revisions: val } : row
                            );
                            updateImpData({ reportAccuracyEntries: next });
                          }}
                          className="w-16 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-right tabular-nums text-slate-800 bg-white focus:outline-none focus:border-[#D9232E]"
                        />
                        <span className="text-[11px] text-slate-500">revisi</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
