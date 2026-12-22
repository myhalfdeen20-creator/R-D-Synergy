import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  MonthData,
  NplAuditPeriodKey,
  NplCostTrialForm,
  NplDocAuditEntry,
  NplLaunchEntry,
  NplRecommendationEntry,
  NplReportAccuracyEntry,
  NplSensoryTestEntry,
  NplStaffMonthData,
} from '../types';
import { MONTHS, cn } from '../utils';
import {
  NPL_DEFAULT_WORKING_DAYS,
  NPL_MAX_REPORT_REVISIONS,
  NPL_MONTHS_ID,
  computeCostTrialFormTotal,
  getAuditPeriodForMonth,
} from '../nplStaffKpi';

interface NplSupportDataPanelProps {
  selectedMonth: string;
  selectedYear: string;
  draftData: MonthData;
  onChangeNplData: (nextNpl: NplStaffMonthData) => void;
}

type SubTab = 'ops' | 'rec' | 'sensory' | 'report' | 'std' | 'launch-cost';

export const NplSupportDataPanel: React.FC<NplSupportDataPanelProps> = ({
  selectedMonth,
  selectedYear,
  draftData,
  onChangeNplData,
}) => {
  const [activeTab, setActiveTab] = useState<SubTab>('ops');
  const monthIndex = Math.max(0, MONTHS.indexOf(selectedMonth));
  const monthLabelId = NPL_MONTHS_ID[monthIndex] || selectedMonth;
  const auditPeriod: NplAuditPeriodKey = getAuditPeriodForMonth(monthIndex);

  const npl: NplStaffMonthData = draftData.nplStaff || {
    recommendations: [],
    sensoryTests: [],
    reportDocs: [],
    docAudits: [],
    launchEntries: [],
    costTrialForms: [],
  };

  const patchNpl = (partial: Partial<NplStaffMonthData>) => {
    onChangeNplData({
      ...npl,
      ...partial,
    });
  };

  const recommendations = npl.recommendations || [];
  const sensoryTests = npl.sensoryTests || [];
  const reportDocs = npl.reportDocs || [];
  const docAudits = npl.docAudits || [];
  const launchEntries = npl.launchEntries || [];
  const costTrialForms = npl.costTrialForms || [];

  const tabs: { id: SubTab; label: string; count?: number }[] = [
    { id: 'ops', label: 'Hari Kerja & Slot Kosong' },
    { id: 'rec', label: 'Recommendation (2b)', count: recommendations.length },
    { id: 'sensory', label: 'Sensori (4a)', count: sensoryTests.length },
    { id: 'report', label: 'Akurasi Report (4b)', count: reportDocs.length },
    { id: 'std', label: 'Complain & Audit (5b/5c)', count: docAudits.length },
    {
      id: 'launch-cost',
      label: 'NPL Launch & Cost Trial',
      count: launchEntries.length + costTrialForms.length,
    },
  ];

  // Handlers
  const addRecommendation = () => {
    const next: NplRecommendationEntry = {
      id: `npl-rec-${Date.now()}`,
      indicator: '',
      note: '',
    };
    patchNpl({ recommendations: [...recommendations, next] });
  };

  const addSensoryTest = () => {
    const next: NplSensoryTestEntry = {
      id: `npl-sens-${Date.now()}`,
      testName: '',
      methodStandard: 'Uji Hedonik',
      methodActual: 'Uji Hedonik',
      attributeStandard: '5 Parameter',
      attributeActual: '5 Parameter',
      note: '',
    };
    patchNpl({ sensoryTests: [...sensoryTests, next], sensoryBlankSlot: false });
  };

  const addReportDoc = () => {
    const next: NplReportAccuracyEntry = {
      id: `npl-rep-${Date.now()}`,
      documentName: '',
      maxRevisions: NPL_MAX_REPORT_REVISIONS,
      revisions: 0,
      note: '',
    };
    patchNpl({ reportDocs: [...reportDocs, next] });
  };

  const addDocAudit = () => {
    const next: NplDocAuditEntry = {
      id: `npl-aud-${Date.now()}`,
      period: auditPeriod,
      auditName: `Audit Project : `,
      targetPct: 100,
      actualPct: 100,
      note: '',
    };
    patchNpl({ docAudits: [...docAudits, next] });
  };

  const addLaunchItem = () => {
    const next: NplLaunchEntry = {
      id: `npl-launch-${Date.now()}`,
      menuName: '',
      launchDate: '',
    };
    patchNpl({ launchEntries: [...launchEntries, next] });
  };

  const addCostTrialForm = (formType: 'main' | 'additional') => {
    const next: NplCostTrialForm = {
      id: `npl-ct-form-${Date.now()}`,
      formType,
      projectName: '',
      targetFinish: '',
      pic: '',
      rows: [
        {
          id: `npl-ct-row-${Date.now()}`,
          activity: '',
          date: '',
          cost: null,
          note: '',
        },
      ],
    };
    patchNpl({ costTrialForms: [...costTrialForms, next] });
  };

  return (
    <div
      data-testid="npl-support-panel"
      className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-200/80 bg-sky-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Data Pendukung Khusus NPL Sr. Staff — {monthLabelId} {selectedYear}
          </h3>
          <p className="text-[11px] text-slate-600">
            Tersinkronisasi langsung dengan Scorecard 11 Indikator &amp; Export Excel 7-Sheet NPL (Lampiran B).
          </p>
        </div>
        <span className="text-[11px] font-semibold text-sky-800 bg-white border border-sky-200 px-2.5 py-1 rounded-md self-start sm:self-auto">
          Periode Audit: {auditPeriod}
        </span>
      </div>

      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="Kategori data pendukung NPL Sr. Staff"
        className="flex items-center gap-1 px-3 pt-2 border-b border-slate-200 overflow-x-auto bg-slate-50/60"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 whitespace-nowrap transition-colors cursor-pointer',
                active
                  ? 'border-[#D9232E] text-slate-900 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              )}
            >
              {tab.label}
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4 space-y-4">
        {/* TAB 1: Hari Kerja & Slot Kosong */}
        {activeTab === 'ops' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="npl-working-days"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Hari Kerja Efektif (3a — Productivity Level)
                </label>
                <input
                  id="npl-working-days"
                  type="number"
                  min={1}
                  max={31}
                  value={npl.workingDays ?? NPL_DEFAULT_WORKING_DAYS}
                  onChange={(e) => {
                    const val = e.target.value === '' ? null : Math.max(1, Number(e.target.value));
                    patchNpl({ workingDays: val });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#D9232E]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Rumus: MAX(Output Dokumen 2b, Closed Project 2c) ÷ Hari Kerja ≥ 5%.
                </p>
              </div>
              <div>
                <label
                  htmlFor="npl-working-days-note"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Catatan Hari Kerja (Opsional)
                </label>
                <input
                  id="npl-working-days-note"
                  type="text"
                  placeholder="Contoh: Hari kerja 21 estimasi"
                  value={npl.workingDaysNote || ''}
                  onChange={(e) => patchNpl({ workingDaysNote: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#D9232E]"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200/80 space-y-2.5">
              <div className="text-xs font-bold text-amber-900">
                Pengaturan Slot Input Kosong (Contoh: Desember belum diisi)
              </div>
              <p className="text-[11px] text-amber-800">
                Aktifkan jika bulan ini masih berupa slot input kosong agar tidak dihitung 0% di Scorecard (tetap kosong di total bulanan).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(npl.kaizenBlankSlot)}
                    onChange={(e) => patchNpl({ kaizenBlankSlot: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Slot Kosong Kaizen (BR2b)
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(npl.slaBlankSlot)}
                    onChange={(e) => patchNpl({ slaBlankSlot: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Slot Kosong SLA (BR2c)
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(npl.sensoryBlankSlot)}
                    onChange={(e) => patchNpl({ sensoryBlankSlot: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Slot Kosong Uji Sensori (BR3a)
                </label>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Recommendation (2b) */}
        {activeTab === 'rec' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Surat Informasi / LHP / Rekomendasi (New IIP/RM/Tools/Packaging) — Target min. 1 / bulan.
              </p>
              <button
                type="button"
                onClick={addRecommendation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Rekomendasi
              </button>
            </div>

            {recommendations.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                Belum ada dokumen rekomendasi di bulan {monthLabelId}.
              </p>
            ) : (
              <div className="space-y-2">
                {recommendations.map((rec, idx) => (
                  <div
                    key={rec.id}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/50"
                  >
                    <span className="text-[11px] font-bold text-slate-400 w-6 text-center shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      aria-label={`Judul rekomendasi ${idx + 1}`}
                      placeholder="Contoh: Surat Informasi Penyajian ... - QA"
                      value={rec.indicator}
                      onChange={(e) => {
                        const next = recommendations.map((item, i) =>
                          i === idx ? { ...item, indicator: e.target.value } : item
                        );
                        patchNpl({ recommendations: next });
                      }}
                      className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                    />
                    <input
                      type="text"
                      aria-label={`Keterangan rekomendasi ${idx + 1}`}
                      placeholder="Keterangan (opsional)"
                      value={rec.note || ''}
                      onChange={(e) => {
                        const next = recommendations.map((item, i) =>
                          i === idx ? { ...item, note: e.target.value } : item
                        );
                        patchNpl({ recommendations: next });
                      }}
                      className="sm:w-48 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                    />
                    <button
                      type="button"
                      aria-label={`Hapus rekomendasi ${idx + 1}`}
                      onClick={() =>
                        patchNpl({
                          recommendations: recommendations.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer self-end sm:self-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Sensory Analysis Quality (4a) */}
        {activeTab === 'sensory' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Uji Sensori bulan {monthLabelId} (Metode &amp; Atribut Mutu 5 Parameter). Bulan aktif tanpa uji sensori bernilai 0%.
              </p>
              <button
                type="button"
                onClick={addSensoryTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Uji Sensori
              </button>
            </div>

            {sensoryTests.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                Belum ada uji sensori tercatat di bulan {monthLabelId}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sensoryTests.map((st, idx) => (
                  <div
                    key={st.id}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Nama uji sensori ${idx + 1}`}
                        placeholder="Nama Uji Panelis / Produk"
                        value={st.testName}
                        onChange={(e) => {
                          const next = sensoryTests.map((item, i) =>
                            i === idx ? { ...item, testName: e.target.value } : item
                          );
                          patchNpl({ sensoryTests: next });
                        }}
                        className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs font-semibold bg-white"
                      />
                      <button
                        type="button"
                        aria-label={`Hapus uji sensori ${idx + 1}`}
                        onClick={() =>
                          patchNpl({ sensoryTests: sensoryTests.filter((_, i) => i !== idx) })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-medium text-slate-500 mb-0.5">
                          Metode Aktual (Standar: {st.methodStandard || 'Uji Hedonik'})
                        </label>
                        <input
                          type="text"
                          placeholder="Uji Hedonik / Segitiga / Deskriptif (kosong = 0)"
                          value={st.methodActual}
                          onChange={(e) => {
                            const next = sensoryTests.map((item, i) =>
                              i === idx
                                ? { ...item, methodActual: e.target.value, methodIndex: null }
                                : item
                            );
                            patchNpl({ sensoryTests: next });
                          }}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-medium text-slate-500 mb-0.5">
                          Atribut Mutu Aktual (Standar: {st.attributeStandard || '5 Parameter'})
                        </label>
                        <input
                          type="text"
                          placeholder="5 Parameter (kosong = 0)"
                          value={st.attributeActual}
                          onChange={(e) => {
                            const next = sensoryTests.map((item, i) =>
                              i === idx
                                ? { ...item, attributeActual: e.target.value, attributeIndex: null }
                                : item
                            );
                            patchNpl({ sensoryTests: next });
                          }}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Accuracy of Report (4b) */}
        {activeTab === 'report' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                Dokumen Laporan (SI, LHP, Rancangan Mutu, Flow Chart) — Indeks 1 jika jumlah revisi ≤ 2.
              </p>
              <button
                type="button"
                onClick={addReportDoc}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Dokumen
              </button>
            </div>

            {reportDocs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                Belum ada dokumen laporan di bulan {monthLabelId}.
              </p>
            ) : (
              <div className="space-y-2">
                {reportDocs.map((doc, idx) => {
                  const passed = doc.revisions <= (doc.maxRevisions ?? NPL_MAX_REPORT_REVISIONS);
                  return (
                    <div
                      key={doc.id}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/50"
                    >
                      <input
                        type="text"
                        aria-label={`Nama dokumen ${idx + 1}`}
                        placeholder="Nama Dokumen (SI / LHP / Rancangan Mutu)"
                        value={doc.documentName}
                        onChange={(e) => {
                          const next = reportDocs.map((item, i) =>
                            i === idx ? { ...item, documentName: e.target.value } : item
                          );
                          patchNpl({ reportDocs: next });
                        }}
                        className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="text-[11px] text-slate-500">Revisi:</label>
                        <input
                          type="number"
                          min={0}
                          aria-label={`Jumlah revisi dokumen ${idx + 1}`}
                          value={doc.revisions}
                          onChange={(e) => {
                            const rev = Math.max(0, Number(e.target.value) || 0);
                            const next = reportDocs.map((item, i) =>
                              i === idx ? { ...item, revisions: rev } : item
                            );
                            patchNpl({ reportDocs: next });
                          }}
                          className="w-16 px-2 py-1.5 border border-slate-200 rounded-md text-xs font-semibold text-center bg-white"
                        />
                        <span
                          className={cn(
                            'text-[10.5px] font-bold px-2 py-0.5 rounded',
                            passed
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          )}
                        >
                          {passed ? 'Indeks 1' : 'Indeks 0'}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Hapus dokumen ${idx + 1}`}
                        onClick={() =>
                          patchNpl({ reportDocs: reportDocs.filter((_, i) => i !== idx) })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: Complain (5b) & Bi-Monthly Documentation Audit (5c) */}
        {activeTab === 'std' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div>
                <label
                  htmlFor="npl-complain-count"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Number of Complain (5b — Target 0 / bulan)
                </label>
                <input
                  id="npl-complain-count"
                  type="number"
                  min={0}
                  value={npl.complainCount ?? 0}
                  onChange={(e) =>
                    patchNpl({ complainCount: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md text-xs font-semibold bg-white"
                />
              </div>
              <div>
                <label
                  htmlFor="npl-complain-note"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Keterangan Complain
                </label>
                <input
                  id="npl-complain-note"
                  type="text"
                  placeholder="No Complain"
                  value={npl.complainNote ?? 'No Complain'}
                  onChange={(e) => patchNpl({ complainNote: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    5c. Audit Documentation &amp; Filling — Periode {auditPeriod}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Audit per 2 bulan (target 100%). Simpan pada bulan awal periode (Jan, Mar, May, Jul, Sep, Nov).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addDocAudit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Audit
                </button>
              </div>

              {docAudits.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                  Belum ada catatan audit dokumentasi pada bulan ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {docAudits.map((aud, idx) => (
                    <div
                      key={aud.id}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/50"
                    >
                      <span className="text-[11px] font-bold text-sky-700 bg-sky-50 px-2 py-1 rounded shrink-0">
                        {aud.period}
                      </span>
                      <input
                        type="text"
                        aria-label={`Nama audit ${idx + 1}`}
                        placeholder="Audit Project 1 : ..."
                        value={aud.auditName}
                        onChange={(e) => {
                          const next = docAudits.map((item, i) =>
                            i === idx ? { ...item, auditName: e.target.value } : item
                          );
                          patchNpl({ docAudits: next });
                        }}
                        className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <label className="text-[11px] text-slate-500">Aktual %:</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={`Skor aktual audit ${idx + 1}`}
                          value={aud.actualPct ?? ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? null : Number(e.target.value);
                            const next = docAudits.map((item, i) =>
                              i === idx ? { ...item, actualPct: val } : item
                            );
                            patchNpl({ docAudits: next });
                          }}
                          className="w-16 px-2 py-1.5 border border-slate-200 rounded-md text-xs font-semibold text-center bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Hapus audit ${idx + 1}`}
                        onClick={() =>
                          patchNpl({ docAudits: docAudits.filter((_, i) => i !== idx) })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: NPL Launch (Sheet 6) & Cost Trial (Sheet 7) */}
        {activeTab === 'launch-cost' && (
          <div className="space-y-5">
            {/* NPL Launch Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Sheet 6 — Daftar Menu NPL Launch ({launchEntries.length})
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Menu yang di-launch pada tahun {selectedYear} (tereksport otomatis ke sheet NPL Launch).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addLaunchItem}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Menu Launch
                </button>
              </div>

              {launchEntries.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                  Belum ada item NPL Launch tercatat pada bulan ini.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {launchEntries.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 w-6 text-right">{idx + 1}.</span>
                      <input
                        type="text"
                        aria-label={`Nama menu launch ${idx + 1}`}
                        placeholder="Nama Menu"
                        value={item.menuName}
                        onChange={(e) => {
                          const next = launchEntries.map((l, i) =>
                            i === idx ? { ...l, menuName: e.target.value } : l
                          );
                          patchNpl({ launchEntries: next });
                        }}
                        className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                      />
                      <input
                        type="text"
                        aria-label={`Tanggal launch ${idx + 1}`}
                        placeholder="Contoh: 1 Februari 2026"
                        value={item.launchDate}
                        onChange={(e) => {
                          const next = launchEntries.map((l, i) =>
                            i === idx ? { ...l, launchDate: e.target.value } : l
                          );
                          patchNpl({ launchEntries: next });
                        }}
                        className="w-40 px-2.5 py-1.5 border border-slate-200 rounded-md text-xs bg-white"
                      />
                      <button
                        type="button"
                        aria-label={`Hapus menu launch ${idx + 1}`}
                        onClick={() =>
                          patchNpl({ launchEntries: launchEntries.filter((_, i) => i !== idx) })
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Cost Trial Forms Section */}
            <div className="space-y-2.5 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Sheet 7 — Form Cost Trial NPL ({costTrialForms.length} Form)
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Form Main Menu (kolom E–J) dan Additional Non Sampel (kolom O–T) dengan rumus SUM otomatis.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addCostTrialForm('main')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Form Main Menu
                  </button>
                  <button
                    type="button"
                    onClick={() => addCostTrialForm('additional')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Form Additional
                  </button>
                </div>
              </div>

              {costTrialForms.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                  Belum ada form Cost Trial tercatat pada bulan ini.
                </p>
              ) : (
                <div className="space-y-3">
                  {costTrialForms.map((form, fIdx) => {
                    const formTotal = computeCostTrialFormTotal(form);
                    return (
                      <div
                        key={form.id}
                        className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                            <span
                              className={cn(
                                'text-[10px] font-bold px-2 py-0.5 rounded shrink-0',
                                form.formType === 'main'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-amber-100 text-amber-800'
                              )}
                            >
                              {form.formType === 'main' ? 'Main Menu' : 'Additional'}
                            </span>
                            <input
                              type="text"
                              aria-label={`Nama project Cost Trial ${fIdx + 1}`}
                              placeholder="Nama Project (contoh: Bento 17)"
                              value={form.projectName}
                              onChange={(e) => {
                                const next = costTrialForms.map((item, i) =>
                                  i === fIdx ? { ...item, projectName: e.target.value } : item
                                );
                                patchNpl({ costTrialForms: next });
                              }}
                              className="flex-1 px-2.5 py-1 border border-slate-200 rounded-md text-xs font-semibold bg-white"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-emerald-700 tabular-nums">
                              Total: Rp {formTotal.toLocaleString('id-ID')}
                            </span>
                            <button
                              type="button"
                              aria-label={`Hapus form Cost Trial ${fIdx + 1}`}
                              onClick={() =>
                                patchNpl({
                                  costTrialForms: costTrialForms.filter((_, i) => i !== fIdx),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {(form.rows || []).map((row, rIdx) => (
                            <div key={row.id} className="grid grid-cols-12 gap-1.5 items-center">
                              <input
                                type="text"
                                placeholder="Aktivitas"
                                value={row.activity}
                                onChange={(e) => {
                                  const nextRows = form.rows.map((r, ri) =>
                                    ri === rIdx ? { ...r, activity: e.target.value } : r
                                  );
                                  const next = costTrialForms.map((item, i) =>
                                    i === fIdx ? { ...item, rows: nextRows } : item
                                  );
                                  patchNpl({ costTrialForms: next });
                                }}
                                className="col-span-4 px-2 py-1 border border-slate-200 rounded text-[11px] bg-white"
                              />
                              <input
                                type="date"
                                value={row.date}
                                onChange={(e) => {
                                  const nextRows = form.rows.map((r, ri) =>
                                    ri === rIdx ? { ...r, date: e.target.value } : r
                                  );
                                  const next = costTrialForms.map((item, i) =>
                                    i === fIdx ? { ...item, rows: nextRows } : item
                                  );
                                  patchNpl({ costTrialForms: next });
                                }}
                                className="col-span-2 px-1.5 py-1 border border-slate-200 rounded text-[11px] bg-white"
                              />
                              <input
                                type="number"
                                min={0}
                                placeholder="Cost (Rp)"
                                value={row.cost ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? null : Number(e.target.value);
                                  const nextRows = form.rows.map((r, ri) =>
                                    ri === rIdx ? { ...r, cost: val } : r
                                  );
                                  const next = costTrialForms.map((item, i) =>
                                    i === fIdx ? { ...item, rows: nextRows } : item
                                  );
                                  patchNpl({ costTrialForms: next });
                                }}
                                className="col-span-2 px-2 py-1 border border-slate-200 rounded text-[11px] text-right bg-white"
                              />
                              <input
                                type="text"
                                placeholder="Keterangan"
                                value={row.note || ''}
                                onChange={(e) => {
                                  const nextRows = form.rows.map((r, ri) =>
                                    ri === rIdx ? { ...r, note: e.target.value } : r
                                  );
                                  const next = costTrialForms.map((item, i) =>
                                    i === fIdx ? { ...item, rows: nextRows } : item
                                  );
                                  patchNpl({ costTrialForms: next });
                                }}
                                className="col-span-3 px-2 py-1 border border-slate-200 rounded text-[11px] bg-white"
                              />
                              <button
                                type="button"
                                aria-label={`Hapus baris biaya ${rIdx + 1}`}
                                onClick={() => {
                                  const nextRows = form.rows.filter((_, ri) => ri !== rIdx);
                                  const next = costTrialForms.map((item, i) =>
                                    i === fIdx ? { ...item, rows: nextRows } : item
                                  );
                                  patchNpl({ costTrialForms: next });
                                }}
                                className="col-span-1 p-1 text-slate-400 hover:text-rose-600 cursor-pointer flex justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const nextRows = [
                                ...(form.rows || []),
                                {
                                  id: `npl-ct-row-${Date.now()}`,
                                  activity: '',
                                  date: '',
                                  cost: null,
                                  note: '',
                                },
                              ];
                              const next = costTrialForms.map((item, i) =>
                                i === fIdx ? { ...item, rows: nextRows } : item
                              );
                              patchNpl({ costTrialForms: next });
                            }}
                            className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                          >
                            + Tambah Baris Aktivitas
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
