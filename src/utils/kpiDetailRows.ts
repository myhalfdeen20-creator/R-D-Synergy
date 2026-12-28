import { EmployeeSupportData, Project, WorkSection } from '../types';
import {
  MONTHS,
  getCompletedKpiProjectsForMonth,
  getMonthSupportData,
  getProjectKPI,
  getQualitativeResultScore,
  resolveProjectCompletionDate,
  resolveProjectKpiDate,
} from '../utils';
import {
  ImpStaffMetricKey,
  getImpSensoryIndex,
  resolveImpReportAccuracyEntriesForMonth,
  resolveImpSensoryEntriesForMonth,
  selectImpStaffClosedProjects,
} from '../impStaffKpi';
import {
  NPL_AUDIT_PERIODS,
  NplStaffMetricKey,
  evaluateSensoryEntryIndices,
  selectNplStaffClosedProjects,
} from '../nplStaffKpi';
import {
  RtlStaffMetricKey,
  evaluateRtlFormQualityIndex,
  evaluateRtlFormRepIndex,
  evaluateRtlReportDocIndices,
  evaluateRtlSensoryQualityIndices,
  evaluateRtlSensoryRepIndex,
  evaluateRtlSopStageIndices,
  selectRtlStaffClosedProjects,
} from '../rtlStaffKpi';
import {
  RtlSectionHeadMetricKey,
  selectRtlSectionHeadProjects,
} from '../rtlSectionHeadKpi';
import {
  SectionHeadMetricKey,
  evaluateAbsenteeismRowIndex,
  evaluateAlignmentEntryStatus,
  evaluateDisciplinaryRowIndex,
  evaluateReportingSkillEntryPct,
  evaluateSectionHeadBenefitScore,
  evaluateSectionHeadComplianceScore,
  selectSectionClosedProjects,
} from '../sectionHeadKpi';

export type KpiDetailBadgeTone = 'success' | 'warning' | 'danger' | 'neutral';

export interface KpiDetailRow {
  id: string;
  monthKey: string;
  monthLabel: string;
  code?: string;
  title: string;
  subtitle?: string;
  target?: string;
  actual?: string;
  statusLabel: string;
  statusTone: KpiDetailBadgeTone;
  note?: string;
}

export interface KpiIndicatorDetailPayload {
  indicatorKey: string;
  title: string;
  weightLabel: string;
  sourceHint: string;
  targetColumnLabel: string;
  actualColumnLabel: string;
  rows: KpiDetailRow[];
}

const MONTH_LABELS_ID: Record<string, string> = {
  Jan: 'Januari',
  Feb: 'Februari',
  Mar: 'Maret',
  Apr: 'April',
  May: 'Mei',
  Jun: 'Juni',
  Jul: 'Juli',
  Aug: 'Agustus',
  Sep: 'September',
  Oct: 'Oktober',
  Nov: 'November',
  Dec: 'Desember',
};

function monthLabelFor(monthKey: string): string {
  return MONTH_LABELS_ID[monthKey] || monthKey || '—';
}

function formatRp(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

function buildBehaviorDetailRows(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string,
  behaviorKey: 'resp' | 'pos' | 'exc' | 'compas' | 'team',
  label: string
): KpiDetailRow[] {
  const normPic = picKey.trim().toUpperCase();
  const rows: KpiDetailRow[] = [];
  MONTHS.forEach((m) => {
    const mData = getMonthSupportData(manualKPIs, normPic, year, m);
    const score = Number(mData?.behavior?.[behaviorKey] || 0);
    if (score > 0) {
      rows.push({
        id: `beh-${behaviorKey}-${m}`,
        monthKey: m,
        monthLabel: monthLabelFor(m),
        title: `Penilaian 360° — ${label}`,
        target: '100%',
        actual: `${score}%`,
        statusLabel: score >= 80 ? 'Baik' : score >= 60 ? 'Cukup' : 'Perlu Peningkatan',
        statusTone: score >= 80 ? 'success' : score >= 60 ? 'warning' : 'danger',
      });
    }
  });
  return rows;
}

function buildKaizenDetailRows(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string
): KpiDetailRow[] {
  const normPic = picKey.trim().toUpperCase();
  const rows: KpiDetailRow[] = [];
  MONTHS.forEach((m) => {
    const mData = getMonthSupportData(manualKPIs, normPic, year, m);
    (mData?.kaizenEntries || [])
      .filter((k) => k.desc.trim().length > 0)
      .forEach((k, idx) => {
        rows.push({
          id: `kz-${m}-${idx}-${k.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: k.desc.trim(),
          subtitle: k.impact?.trim() || undefined,
          target: '≥ 1 / bulan',
          actual: 'Tercatat',
          statusLabel: 'Tercapai (1)',
          statusTone: 'success',
        });
      });
  });
  return rows;
}

function buildSlaDetailRows(
  manualKPIs: Record<string, EmployeeSupportData>,
  picKey: string,
  year: string
): KpiDetailRow[] {
  const normPic = picKey.trim().toUpperCase();
  const rows: KpiDetailRow[] = [];
  MONTHS.forEach((m) => {
    const mData = getMonthSupportData(manualKPIs, normPic, year, m);
    (mData?.slaEntries || [])
      .filter((s) => s.desc.trim().length > 0)
      .forEach((s, idx) => {
        rows.push({
          id: `sla-${m}-${idx}-${s.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: s.desc.trim(),
          target: '≥ 1 / bulan',
          actual: 'Completed',
          statusLabel: 'Tercapai (1)',
          statusTone: 'success',
        });
      });
  });
  return rows;
}

// =============================================================================
// 1. MTPP / Default Staff Indicator Drill-Down
// =============================================================================
export function buildMtppStaffIndicatorDetail(params: {
  indicatorKey: string;
  title: string;
  weightLabel: string;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
}): KpiIndicatorDetailPayload {
  const { indicatorKey, title, weightLabel, projects, manualKPIs, picKey, year } = params;
  const normPic = picKey.trim().toUpperCase();

  if (
    indicatorKey === 'resp' ||
    indicatorKey === 'pos' ||
    indicatorKey === 'exc' ||
    indicatorKey === 'compas' ||
    indicatorKey === 'team'
  ) {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Behavior Review (360-Degree)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor',
      rows: buildBehaviorDetailRows(manualKPIs, normPic, year, indicatorKey, title),
    };
  }

  if (indicatorKey === 'imp') {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Improvement / Kaizen',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows: buildKaizenDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'sla') {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Service Level Agreement (SLA)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows: buildSlaDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'doc') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const score = Number(mData?.docScore || 0);
      if (score > 0) {
        rows.push({
          id: `mtpp-doc-${m}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: `Audit Documentation & Filling — ${monthLabelFor(m)}`,
          target: '100%',
          actual: `${score}%`,
          statusLabel: score >= 100 ? 'Memenuhi' : score >= 80 ? 'Cukup' : 'Perlu Perbaikan',
          statusTone: score >= 100 ? 'success' : score >= 80 ? 'warning' : 'danger',
        });
      }
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Documentation & Filling',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor Audit',
      rows,
    };
  }

  const rows: KpiDetailRow[] = [];
  MONTHS.forEach((m) => {
    const monthProjects = getCompletedKpiProjectsForMonth(projects, normPic, year, m);
    monthProjects.forEach((p, idx) => {
      const kpi = getProjectKPI(p);
      const completionDate = resolveProjectCompletionDate(p);
      let target = p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 10) : '—';
      let actual = completionDate || '—';
      let score = 100;
      let note = '';

      if (indicatorKey === 'timeline') {
        score = kpi.timeline;
      } else if (indicatorKey === 'benefit') {
        target = 'Benefit tercapai';
        actual = p.benefitResult?.trim() || (kpi.benefit >= 100 ? 'Tercapai' : 'Belum diisi');
        score = getQualitativeResultScore(p.benefitResult) || kpi.benefit;
      } else if (indicatorKey === 'sensoric') {
        target = 'Sesuai standar';
        actual = p.sensoricResult?.trim() || (kpi.sensoric >= 100 ? 'Sesuai standar' : 'Belum diisi');
        score = getQualitativeResultScore(p.sensoricResult) || kpi.sensoric;
      } else if (indicatorKey === 'speed') {
        target = p.ippSpeedStdDays !== undefined ? `${p.ippSpeedStdDays} hari` : target;
        actual = p.ippSpeedActualDays !== undefined ? `${p.ippSpeedActualDays} hari` : actual;
        score = kpi.speed;
      } else if (indicatorKey === 'prod') {
        target = 'Closed Project';
        actual = p.status;
        score = 100;
      } else if (indicatorKey === 'comp') {
        target = '100% tahap tepat waktu';
        actual = `${Math.round(kpi.comp)}%`;
        score = kpi.comp;
      } else if (indicatorKey === 'basic') {
        target = '≤ 2x revisi';
        const rev = Number(p.documentRevisions || 0);
        actual = `${rev}x revisi`;
        score = kpi.basic;
        if (p.reportDocuments && p.reportDocuments.length > 0) {
          note = `${p.reportDocuments.length} dokumen laporan`;
        }
      }

      rows.push({
        id: `mtpp-${indicatorKey}-${m}-${idx}-${p.id}`,
        monthKey: m,
        monthLabel: monthLabelFor(m),
        code: p.kodeProject,
        title: p.namaProject,
        subtitle: p.kategori ? `${p.kategori} · ${p.pic}` : p.pic,
        target,
        actual,
        statusLabel: `${Math.round(score)}%`,
        statusTone: score >= 100 ? 'success' : score >= 75 ? 'warning' : 'danger',
        ...(note ? { note } : {}),
      });
    });
  });

  return {
    indicatorKey,
    title,
    weightLabel,
    sourceHint: 'Project Hub · Proyek Closed (Completed & Hold/Cancel)',
    targetColumnLabel:
      indicatorKey === 'basic' ? 'Standar' : indicatorKey === 'speed' ? 'Target / Std' : 'Target',
    actualColumnLabel:
      indicatorKey === 'benefit' || indicatorKey === 'sensoric'
        ? 'Hasil'
        : indicatorKey === 'basic'
        ? 'Revisi'
        : 'Aktual',
    rows,
  };
}

// =============================================================================
// 2. IMP Staff Indicator Drill-Down
// =============================================================================
export function buildImpStaffIndicatorDetail(params: {
  indicatorKey: ImpStaffMetricKey;
  title: string;
  weightLabel: string;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
}): KpiIndicatorDetailPayload {
  const { indicatorKey, title, weightLabel, projects, manualKPIs, picKey, year } = params;
  const normPic = picKey.trim().toUpperCase();

  if (
    indicatorKey === 'resp' ||
    indicatorKey === 'pos' ||
    indicatorKey === 'exc' ||
    indicatorKey === 'compas' ||
    indicatorKey === 'team'
  ) {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Behavior Review (360-Degree)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor',
      rows: buildBehaviorDetailRows(manualKPIs, normPic, year, indicatorKey, title),
    };
  }

  if (indicatorKey === 'improvement') {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Improvement Level (Kaizen)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows: buildKaizenDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'sla') {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Service Level Agreement (SLA)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows: buildSlaDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'doc') {
    const rows: KpiDetailRow[] = [];
    const qLabels = ['Q1 (Jan–Mar)', 'Q2 (Apr–Jun)', 'Q3 (Jul–Sep)', 'Q4 (Okt–Des)'];
    for (let q = 0; q < 4; q++) {
      const qMonths = [MONTHS[q * 3], MONTHS[q * 3 + 1], MONTHS[q * 3 + 2]];
      let foundScore: number | null = null;
      let foundNote = '';
      for (const m of qMonths) {
        const mData = getMonthSupportData(manualKPIs, normPic, year, m);
        const explicit = mData?.impStaff?.docAuditScore;
        if (typeof explicit === 'number' && Number.isFinite(explicit)) {
          foundScore = explicit;
          foundNote = mData?.impStaff?.docAuditNote || '';
          break;
        }
        if (typeof mData?.docScore === 'number' && mData.docScore > 0) {
          foundScore = mData.docScore;
          break;
        }
      }
      if (foundScore !== null) {
        rows.push({
          id: `imp-doc-q${q + 1}`,
          monthKey: qMonths[0],
          monthLabel: qLabels[q],
          title: `Audit Documentation & Filling ${qLabels[q]}`,
          target: '100%',
          actual: `${foundScore}%`,
          statusLabel: foundScore >= 100 ? 'Memenuhi' : foundScore >= 80 ? 'Cukup' : 'Kurang',
          statusTone: foundScore >= 100 ? 'success' : foundScore >= 80 ? 'warning' : 'danger',
          ...(foundNote ? { note: foundNote } : {}),
        });
      }
    }
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data IMP · Audit Kuartalan (Q1–Q4)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Nilai Audit',
      rows,
    };
  }

  const closedProjects = selectImpStaffClosedProjects(projects, normPic, year, 12);

  if (indicatorKey === 'sensory') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m, idx) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const mProjs = closedProjects.filter((item) => item.monthIndex === idx);
      const entries = resolveImpSensoryEntriesForMonth(mData, mProjs);
      entries.forEach((entry, eIdx) => {
        const pass = getImpSensoryIndex(entry.result);
        rows.push({
          id: `imp-sens-${m}-${eIdx}-${entry.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: entry.testName,
          target: 'Sama / Lebih baik standar',
          actual: entry.result,
          statusLabel: pass === 1 ? 'Lulus (1)' : pass === 0 ? 'Tidak Sama (0)' : '—',
          statusTone: pass === 1 ? 'success' : pass === 0 ? 'danger' : 'neutral',
          ...(entry.note ? { note: entry.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data IMP · Uji Beda & Uji Mutu Hedonik',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Hasil Uji',
      rows,
    };
  }

  if (indicatorKey === 'reportAccuracy') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m, idx) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const mProjs = closedProjects.filter((item) => item.monthIndex === idx);
      const docs = resolveImpReportAccuracyEntriesForMonth(mData, mProjs);
      docs.forEach((doc, dIdx) => {
        const rev = Math.max(0, Math.round(Number(doc.revisions) || 0));
        const ok = rev <= 2;
        rows.push({
          id: `imp-rep-${m}-${dIdx}-${doc.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: doc.documentName,
          target: '≤ 2x revisi',
          actual: `${rev}x revisi`,
          statusLabel: ok ? 'Memenuhi (1)' : 'Revisi > 2x (0)',
          statusTone: ok ? 'success' : 'danger',
          ...(doc.note ? { note: doc.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data IMP / Dokumen Laporan Proyek',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Revisi',
      rows,
    };
  }

  const rows: KpiDetailRow[] = closedProjects.map((item, idx) => {
    const p = item.project;
    let target = item.targetEndDate || '—';
    let actual = item.actualEndDate || 'Belum diisi';
    let statusLabel = 'Tercapai (1)';
    let statusTone: KpiDetailBadgeTone = 'success';
    let note = '';

    if (indicatorKey === 'benefit') {
      target = 'Applicable & Acceptable';
      actual = p.benefitResult?.trim() || 'Tercapai';
    } else if (indicatorKey === 'speed') {
      target = item.stdDays !== null ? `${item.stdDays} hari` : '—';
      actual = item.actualDays !== null ? `${item.actualDays} hari` : '—';
      statusLabel = item.speedIndex === 1 ? 'Tepat (1)' : 'Lebih Lama (0)';
      statusTone = item.speedIndex === 1 ? 'success' : 'danger';
    } else if (indicatorKey === 'productivity') {
      target = '≥ 1 proyek/bln';
      actual = p.status;
      statusLabel = 'Closed';
    } else if (indicatorKey === 'compliance') {
      const totalSt = item.complianceStages.length;
      const onTimeSt = item.complianceStages.filter((s) => s.index === 1).length;
      target = totalSt > 0 ? `${totalSt} tahap aktif` : 'Belum ada tahap aktual';
      actual = totalSt > 0 ? `${onTimeSt}/${totalSt} tepat waktu` : '—';
      const pct = totalSt > 0 ? Math.round((onTimeSt / totalSt) * 100) : null;
      statusLabel = pct !== null ? `${pct}%` : '—';
      statusTone = pct === null ? 'neutral' : pct >= 100 ? 'success' : pct >= 75 ? 'warning' : 'danger';
    } else if (indicatorKey === 'timeline') {
      statusLabel = item.timelineIndex === 1 ? 'Tepat Waktu (1)' : 'Terlambat (0)';
      statusTone = item.timelineIndex === 1 ? 'success' : 'danger';
    }

    if (p.sheetGroup === 'ADDITIONAL_PANEL_MI') {
      note = 'Additional Panel MI';
    } else if (p.sheetGroup === 'ADDITIONAL') {
      note = 'Additional Project';
    }

    return {
      id: `imp-${indicatorKey}-${idx}-${p.id}`,
      monthKey: item.monthKey,
      monthLabel: monthLabelFor(item.monthKey),
      code: p.kodeProject,
      title: p.namaProject,
      subtitle: `${p.status} · ${p.pic}`,
      target,
      actual,
      statusLabel,
      statusTone,
      ...(note ? { note } : {}),
    };
  });

  return {
    indicatorKey,
    title,
    weightLabel,
    sourceHint: 'Project Hub IMP · Main, Additional & Additional Panel MI (Closed)',
    targetColumnLabel:
      indicatorKey === 'speed' ? 'Std Hari' : indicatorKey === 'compliance' ? 'Tahapan SOP' : 'Target',
    actualColumnLabel:
      indicatorKey === 'speed'
        ? 'Aktual Hari'
        : indicatorKey === 'compliance'
        ? 'Tepat Waktu'
        : indicatorKey === 'benefit'
        ? 'Hasil Benefit'
        : 'Aktual Selesai',
    rows,
  };
}

// =============================================================================
// 3. NPL Staff Indicator Drill-Down
// =============================================================================
export function buildNplStaffIndicatorDetail(params: {
  indicatorKey: NplStaffMetricKey;
  title: string;
  weightLabel: string;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
}): KpiIndicatorDetailPayload {
  const { indicatorKey, title, weightLabel, projects, manualKPIs, picKey, year } = params;
  const normPic = picKey.trim().toUpperCase();

  if (
    indicatorKey === 'resp' ||
    indicatorKey === 'pos' ||
    indicatorKey === 'exc' ||
    indicatorKey === 'compas' ||
    indicatorKey === 'team'
  ) {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Behavior Review (360-Degree)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor',
      rows: buildBehaviorDetailRows(manualKPIs, normPic, year, indicatorKey, title),
    };
  }

  if (indicatorKey === 'kaizen') {
    const rows = buildKaizenDetailRows(manualKPIs, normPic, year);
    if (rows.length === 0) {
      MONTHS.forEach((m) => {
        const mData = getMonthSupportData(manualKPIs, normPic, year, m);
        const ov = mData?.nplStaff?.kaizenActualOverride;
        if (typeof ov === 'number' && Number.isFinite(ov)) {
          rows.push({
            id: `npl-kz-ov-${m}`,
            monthKey: m,
            monthLabel: monthLabelFor(m),
            title: `Improvement / Kaizen — ${monthLabelFor(m)}`,
            target: '≥ 1 / bulan',
            actual: `${ov} Kaizen`,
            statusLabel: ov >= 1 ? 'Tercapai (1)' : '0 Kaizen',
            statusTone: ov >= 1 ? 'success' : 'danger',
            ...(mData?.nplStaff?.kaizenNote ? { note: mData.nplStaff.kaizenNote } : {}),
          });
        }
      });
    }
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data NPL · Improvement Level (Kaizen)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows,
    };
  }

  if (indicatorKey === 'sla') {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data NPL · Service Level Agreement (SLA)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows: buildSlaDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'recommendation') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.nplStaff?.recommendations || []).forEach((rec, idx) => {
        if (!rec.indicator.trim()) return;
        rows.push({
          id: `npl-rec-${m}-${idx}-${rec.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: rec.indicator.trim(),
          target: 'SI / LHP Tercatat',
          actual: 'Tercatat',
          statusLabel: 'Memenuhi (1)',
          statusTone: 'success',
          ...(rec.note ? { note: rec.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data NPL · Rekomendasi New IIP/RM/Tools/Packaging',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows,
    };
  }

  if (indicatorKey === 'sensoryQuality') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.nplStaff?.sensoryTests || []).forEach((entry, idx) => {
        const [mIdx, aIdx] = evaluateSensoryEntryIndices(entry);
        const pct = Math.round(((mIdx + aIdx) / 2) * 100);
        rows.push({
          id: `npl-sens-${m}-${idx}-${entry.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: entry.testName,
          subtitle: `Metode: ${entry.methodActual || '—'} · Atribut: ${entry.attributeActual || '—'}`,
          target: `${entry.methodStandard || 'Metode'} / ${entry.attributeStandard || 'Atribut'}`,
          actual: `${mIdx + aIdx}/2 lulus`,
          statusLabel: `${pct}%`,
          statusTone: pct >= 100 ? 'success' : pct >= 50 ? 'warning' : 'danger',
          ...(entry.note ? { note: entry.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data NPL · Evaluasi Uji Sensorik',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Capaian',
      rows,
    };
  }

  if (indicatorKey === 'reportAccuracy') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.nplStaff?.reportDocs || []).forEach((doc, idx) => {
        const maxRev = Number.isFinite(doc.maxRevisions) ? doc.maxRevisions : 2;
        const rev = Math.max(0, Math.round(Number(doc.revisions) || 0));
        const ok = rev <= maxRev;
        rows.push({
          id: `npl-rep-${m}-${idx}-${doc.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: doc.documentName,
          target: `≤ ${maxRev}x revisi`,
          actual: `${rev}x revisi`,
          statusLabel: ok ? 'Memenuhi (1)' : `Revisi > ${maxRev}x (0)`,
          statusTone: ok ? 'success' : 'danger',
          ...(doc.note ? { note: doc.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data NPL · Akurasi Laporan & Dokumen',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Revisi',
      rows,
    };
  }

  if (indicatorKey === 'complain') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const count = mData?.nplStaff?.complainCount;
      if (typeof count === 'number' && Number.isFinite(count)) {
        const ok = count <= 0;
        rows.push({
          id: `npl-comp-${m}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: `Monitoring Complain — ${monthLabelFor(m)}`,
          target: '0 complain',
          actual: `${count} complain`,
          statusLabel: ok ? 'Zero Complain (100%)' : `${count} Complain`,
          statusTone: ok ? 'success' : 'danger',
          ...(mData?.nplStaff?.complainNote ? { note: mData.nplStaff.complainNote } : {}),
        });
      }
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data NPL · Number of Complain',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Aktual',
      rows,
    };
  }

  if (indicatorKey === 'documentation') {
    const rows: KpiDetailRow[] = [];
    NPL_AUDIT_PERIODS.forEach((ap) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, ap.startMonthKey);
      const audits = (mData?.nplStaff?.docAudits || []).filter((a) => a.period === ap.key);
      audits.forEach((aud, idx) => {
        const score = aud.actualPct;
        rows.push({
          id: `npl-doc-${ap.key}-${idx}-${aud.id}`,
          monthKey: ap.startMonthKey,
          monthLabel: ap.label,
          title: aud.auditName || `Audit 5R & Filling — ${ap.label}`,
          target: `${aud.targetPct || 100}%`,
          actual: score !== null && Number.isFinite(score) ? `${score}%` : '—',
          statusLabel:
            score === null
              ? 'Belum Diisi'
              : score >= (aud.targetPct || 100)
              ? 'Memenuhi'
              : score >= 80
              ? 'Cukup'
              : 'Kurang',
          statusTone:
            score === null
              ? 'neutral'
              : score >= (aud.targetPct || 100)
              ? 'success'
              : score >= 80
              ? 'warning'
              : 'danger',
          ...(aud.note ? { note: aud.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data NPL · Audit Dokumentasi 2-Bulanan (Jan–Des)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor Audit',
      rows,
    };
  }

  // Project-derived NPL indicators: timelineAccuracy, closedProject, productivity, systemCompliance
  const closedRows = selectNplStaffClosedProjects(projects, normPic, year, 12, manualKPIs);
  const rows: KpiDetailRow[] = closedRows.map((item, idx) => {
    const p = item.project;
    let target = item.targetDate || '—';
    let actual = item.actualDate || '—';
    let statusLabel = 'Tercapai (1)';
    let statusTone: KpiDetailBadgeTone = 'success';
    let note = item.timelineNote || '';

    if (indicatorKey === 'timelineAccuracy') {
      statusLabel = item.timelineIndex === 1 ? 'Tepat Waktu (1)' : 'Terlambat (0)';
      statusTone = item.timelineIndex === 1 ? 'success' : 'danger';
    } else if (indicatorKey === 'closedProject' || indicatorKey === 'productivity') {
      target = item.projectType;
      actual = p.status;
      statusLabel = 'Closed';
    } else if (indicatorKey === 'systemCompliance') {
      const totalSt = item.complianceStages.length;
      const okSt = item.complianceStages.filter((s) => s.index === 1).length;
      target = totalSt > 0 ? `${totalSt} tahapan` : 'Standar SOP';
      actual = totalSt > 0 ? `${okSt}/${totalSt} tepat` : `${Math.round(item.complianceIndex * 100)}%`;
      const pct = Math.round(item.complianceIndex * 100);
      statusLabel = `${pct}%`;
      statusTone = pct >= 100 ? 'success' : pct >= 75 ? 'warning' : 'danger';
      note = item.complianceNote || note;
    }

    return {
      id: `npl-${indicatorKey}-${idx}-${p.id}`,
      monthKey: item.monthKey,
      monthLabel: monthLabelFor(item.monthKey),
      code: p.kodeProject,
      title: p.namaProject,
      subtitle: `${item.projectType} · ${p.pic}`,
      target,
      actual,
      statusLabel,
      statusTone,
      ...(note ? { note } : {}),
    };
  });

  return {
    indicatorKey,
    title,
    weightLabel,
    sourceHint: 'Project Hub NPL · Proyek Closed',
    targetColumnLabel: indicatorKey === 'systemCompliance' ? 'Tahapan SOP' : 'Target',
    actualColumnLabel: indicatorKey === 'systemCompliance' ? 'Capaian' : 'Aktual',
    rows,
  };
}

// =============================================================================
// 4. RTL Staff Indicator Drill-Down
// =============================================================================
export function buildRtlStaffIndicatorDetail(params: {
  indicatorKey: RtlStaffMetricKey;
  title: string;
  weightLabel: string;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  picKey: string;
  year: string;
}): KpiIndicatorDetailPayload {
  const { indicatorKey, title, weightLabel, projects, manualKPIs, picKey, year } = params;
  const normPic = picKey.trim().toUpperCase();

  if (
    indicatorKey === 'resp' ||
    indicatorKey === 'pos' ||
    indicatorKey === 'exc' ||
    indicatorKey === 'compas' ||
    indicatorKey === 'team'
  ) {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data KPI · Behavior Review (360-Degree)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor',
      rows: buildBehaviorDetailRows(manualKPIs, normPic, year, indicatorKey, title),
    };
  }

  if (indicatorKey === 'improvement') {
    const rows = buildKaizenDetailRows(manualKPIs, normPic, year);
    if (rows.length === 0) {
      MONTHS.forEach((m) => {
        const mData = getMonthSupportData(manualKPIs, normPic, year, m);
        const ov = mData?.rtlStaff?.kaizenActualOverride;
        if (typeof ov === 'number' && Number.isFinite(ov)) {
          rows.push({
            id: `rtl-kz-ov-${m}`,
            monthKey: m,
            monthLabel: monthLabelFor(m),
            title: `Improvement / Kaizen RTL — ${monthLabelFor(m)}`,
            target: '≥ 1 / bulan',
            actual: `${ov} Kaizen`,
            statusLabel: ov >= 1 ? 'Tercapai (1)' : '0 Kaizen',
            statusTone: ov >= 1 ? 'success' : 'danger',
            ...(mData?.rtlStaff?.kaizenNote ? { note: mData.rtlStaff.kaizenNote } : {}),
          });
        }
      });
    }
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data RTL · Improvement Level (Kaizen)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows,
    };
  }

  if (indicatorKey === 'sla') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.rtlStaff?.slaActivities || []).forEach((act, idx) => {
        if (!act.activity.trim()) return;
        const ok =
          act.standard === null || act.actual === null ? null : act.actual >= act.standard;
        rows.push({
          id: `rtl-sla-${m}-${idx}-${act.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: act.activity.trim(),
          subtitle: act.date || undefined,
          target: act.standard !== null ? `${act.standard}` : 'N/A',
          actual: act.actual !== null ? `${act.actual}` : '—',
          statusLabel: ok === null ? 'N/A' : ok ? 'Tercapai (1)' : 'Belum (0)',
          statusTone: ok === null ? 'neutral' : ok ? 'success' : 'danger',
          ...(act.note ? { note: act.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data RTL · Service Level Agreement (SLA)',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Aktual',
      rows: rows.length > 0 ? rows : buildSlaDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'documentation') {
    const rows: KpiDetailRow[] = [];
    const seenQuarter = new Set<string>();
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const aud = mData?.rtlStaff?.auditEntry;
      if (aud && !seenQuarter.has(aud.quarter) && aud.actual !== null) {
        seenQuarter.add(aud.quarter);
        rows.push({
          id: `rtl-doc-${aud.quarter}`,
          monthKey: m,
          monthLabel: `${aud.quarter} (${monthLabelFor(m)})`,
          title: aud.auditedProject || `Audit Documentation & Filling ${aud.quarter}`,
          target: '100%',
          actual: `${aud.actual}%`,
          statusLabel: aud.actual >= 100 ? 'Memenuhi' : aud.actual >= 80 ? 'Cukup' : 'Kurang',
          statusTone: aud.actual >= 100 ? 'success' : aud.actual >= 80 ? 'warning' : 'danger',
          ...(aud.note ? { note: aud.note } : {}),
        });
      }
    });
    if (rows.length === 0) {
      MONTHS.forEach((m) => {
        const mData = getMonthSupportData(manualKPIs, normPic, year, m);
        if (typeof mData?.docScore === 'number' && mData.docScore > 0) {
          rows.push({
            id: `rtl-doc-m-${m}`,
            monthKey: m,
            monthLabel: monthLabelFor(m),
            title: `Audit Documentation & Filling — ${monthLabelFor(m)}`,
            target: '100%',
            actual: `${mData.docScore}%`,
            statusLabel: mData.docScore >= 100 ? 'Memenuhi' : 'Cukup',
            statusTone: mData.docScore >= 100 ? 'success' : 'warning',
          });
        }
      });
    }
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data RTL · Audit Kuartalan (Q1–Q4)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Nilai Audit',
      rows,
    };
  }

  const closedRows = selectRtlStaffClosedProjects(projects, normPic, year, 12, manualKPIs);
  const rows: KpiDetailRow[] = closedRows.map((item, idx) => {
    const p = item.project;
    const mKey = MONTHS[item.monthIndex] || MONTHS[0];
    let target = item.targetAcuan || '—';
    let actual = item.actualClosedDate || '—';
    let statusLabel = 'Tercapai (1)';
    let statusTone: KpiDetailBadgeTone = 'success';
    let note = item.timelineNote || '';

    if (indicatorKey === 'formQuality') {
      const ev = evaluateRtlFormQualityIndex(p, item.evalMeta);
      target = item.evalMeta.formQualityStandard || 'Sesuai standar';
      actual = item.evalMeta.formQualityActual || (ev.isDefault100 ? 'Default 100%' : '—');
      statusLabel = ev.index === null ? 'N/A' : ev.index === 1 ? 'Lulus (1)' : 'Tidak Lulus (0)';
      statusTone = ev.index === null ? 'neutral' : ev.index === 1 ? 'success' : 'danger';
      note = item.evalMeta.formQualityNote || note;
    } else if (indicatorKey === 'formRep') {
      const ev = evaluateRtlFormRepIndex(p, item.evalMeta);
      target = `≤ ${item.evalMeta.formRepStandard ?? 3}x trial`;
      actual =
        typeof item.evalMeta.formRepActual === 'number'
          ? `${item.evalMeta.formRepActual}x trial`
          : ev.isDefault100
          ? 'Default 100%'
          : '—';
      statusLabel = ev.index === null ? 'N/A' : ev.index === 1 ? 'Memenuhi (1)' : 'Melebihi (0)';
      statusTone = ev.index === null ? 'neutral' : ev.index === 1 ? 'success' : 'danger';
      note = item.evalMeta.formRepNote || note;
    } else if (indicatorKey === 'sensoryQuality') {
      const ev = evaluateRtlSensoryQualityIndices(p, item.evalMeta);
      target = 'Lulus uji sensorik';
      if (ev.indices.length > 0) {
        const ok = ev.indices.filter((x) => x === 1).length;
        actual = `${ok}/${ev.indices.length} parameter lulus`;
        statusLabel = `${Math.round((ok / ev.indices.length) * 100)}%`;
        statusTone = ok === ev.indices.length ? 'success' : 'warning';
      } else {
        actual = 'N/A';
        statusLabel = 'N/A';
        statusTone = 'neutral';
      }
      note = item.evalMeta.sensoryQualityNote || note;
    } else if (indicatorKey === 'sensoryRep') {
      const ev = evaluateRtlSensoryRepIndex(p, item.evalMeta);
      target = `≤ ${item.evalMeta.sensoryRepStandard ?? 1}x uji`;
      actual =
        typeof item.evalMeta.sensoryRepActual === 'number'
          ? `${item.evalMeta.sensoryRepActual}x uji`
          : ev.isDefault100
          ? 'Default 100%'
          : '—';
      statusLabel = ev.index === null ? 'N/A' : ev.index === 1 ? 'Memenuhi (1)' : 'Melebihi (0)';
      statusTone = ev.index === null ? 'neutral' : ev.index === 1 ? 'success' : 'danger';
      note = item.evalMeta.sensoryRepNote || note;
    } else if (indicatorKey === 'productivity') {
      target = '≥ 1 proyek/bln';
      actual = p.status;
      statusLabel = 'Closed';
    } else if (indicatorKey === 'sistemCompliance') {
      const ev = evaluateRtlSopStageIndices(p, item.evalMeta);
      if (ev.indices.length > 0) {
        const ok = ev.indices.filter((x) => x === 1).length;
        target = `${ev.indices.length} tahapan SOP`;
        actual = `${ok}/${ev.indices.length} tepat waktu`;
        const pct = Math.round((ok / ev.indices.length) * 100);
        statusLabel = `${pct}%`;
        statusTone = pct >= 100 ? 'success' : pct >= 75 ? 'warning' : 'danger';
      } else {
        target = 'Tahapan SOP';
        actual = '—';
        statusLabel = 'N/A';
        statusTone = 'neutral';
      }
    } else if (indicatorKey === 'timelineAccuracy') {
      statusLabel = item.timelineIndex === 1 ? 'Tepat Waktu (1)' : 'Terlambat (0)';
      statusTone = item.timelineIndex === 1 ? 'success' : 'danger';
      if (item.isExternalExemption) note = '[EKSTERNAL] Exempt';
    } else if (indicatorKey === 'reportAccuracy') {
      const ev = evaluateRtlReportDocIndices(p, item.evalMeta);
      target = '≤ 2x revisi';
      if (ev.indices.length > 0) {
        const ok = ev.indices.filter((x) => x === 1).length;
        actual = `${ok}/${ev.indices.length} dokumen lulus`;
        statusLabel = `${Math.round((ok / ev.indices.length) * 100)}%`;
        statusTone = ok === ev.indices.length ? 'success' : 'warning';
      } else {
        actual = '—';
        statusLabel = 'N/A';
        statusTone = 'neutral';
      }
    }

    return {
      id: `rtl-${indicatorKey}-${idx}-${p.id}`,
      monthKey: mKey,
      monthLabel: monthLabelFor(mKey),
      code: p.kodeProject,
      title: p.namaProject,
      subtitle: p.pic,
      target,
      actual,
      statusLabel,
      statusTone,
      ...(note ? { note } : {}),
    };
  });

  return {
    indicatorKey,
    title,
    weightLabel,
    sourceHint: 'Project Hub RTL · Proyek Closed',
    targetColumnLabel: 'Standar / Target',
    actualColumnLabel: 'Aktual / Hasil',
    rows,
  };
}

// =============================================================================
// 5. Section Head (Non-RTL) Indicator Drill-Down
// =============================================================================
export function buildSectionHeadIndicatorDetail(params: {
  indicatorKey: SectionHeadMetricKey;
  title: string;
  weightLabel: string;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  sectionHeadPicKey: string;
  section: WorkSection;
  year: string;
}): KpiIndicatorDetailPayload {
  const { indicatorKey, title, weightLabel, projects, manualKPIs, sectionHeadPicKey, section, year } =
    params;
  const normPic = sectionHeadPicKey.trim().toUpperCase();

  if (
    indicatorKey === 'resp' ||
    indicatorKey === 'pos' ||
    indicatorKey === 'exc' ||
    indicatorKey === 'compas' ||
    indicatorKey === 'team'
  ) {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head · Behavior Review (360-Degree)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor',
      rows: buildBehaviorDetailRows(manualKPIs, normPic, year, indicatorKey, title),
    };
  }

  if (indicatorKey === 'projectCost') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.sectionHead?.projectCostItems || []).forEach((e, idx) => {
        const within = e.budget <= 0 || e.actualCost <= e.budget;
        rows.push({
          id: `sh-cost-${m}-${idx}-${e.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: e.projectName,
          subtitle: e.pic || undefined,
          target: formatRp(e.budget),
          actual: formatRp(e.actualCost),
          statusLabel: within ? 'Sesuai Budget (1)' : 'Over Budget (0)',
          statusTone: within ? 'success' : 'danger',
          ...(e.note ? { note: e.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: `Support Data Section Head ${section} · Project Cost`,
      targetColumnLabel: 'Budget',
      actualColumnLabel: 'Aktual Biaya',
      rows,
    };
  }

  if (indicatorKey === 'disciplinary') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.sectionHead?.disciplinaryEntries || []).forEach((e, idx) => {
        const discRes = evaluateDisciplinaryRowIndex(e);
        const absRes = evaluateAbsenteeismRowIndex(e);
        if (discRes === null && absRes === null) return;
        const ok = (discRes ?? 1) === 1 && (absRes ?? 1) === 1;
        rows.push({
          id: `sh-disc-${m}-${idx}-${e.picKey}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: e.picKey || 'Anggota Tim',
          target: 'Terlambat < 2 · Mangkir = 0',
          actual: `Terlambat: ${e.lateCount ?? '—'} · Mangkir: ${e.absentCount ?? '—'}`,
          statusLabel: ok ? 'Memenuhi (100%)' : 'Perlu Perhatian',
          statusTone: ok ? 'success' : 'danger',
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: `Support Data Section Head ${section} · Disiplin & Kehadiran Tim`,
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Aktual',
      rows,
    };
  }

  if (indicatorKey === 'improvement') {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: `Support Data Section Head ${section} · Improvement / Kaizen`,
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows: buildKaizenDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'sla') {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: `Support Data Section Head ${section} · SLA`,
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows: buildSlaDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'reportingSkill') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.sectionHead?.reportingSkillEntries || []).forEach((e, idx) => {
        const pct = Math.round(evaluateReportingSkillEntryPct(e));
        rows.push({
          id: `sh-rep-${m}-${idx}-${e.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: e.title || 'Laporan',
          subtitle: [e.pic, e.periodLabel].filter(Boolean).join(' · ') || undefined,
          target: 'Revisi < 2 & Sistematika OK',
          actual: `${e.revisions}x rev · ${e.sistematikaOk ? 'Sistematika OK' : 'Perlu Perbaikan'}`,
          statusLabel: `${pct}%`,
          statusTone: pct >= 100 ? 'success' : pct >= 50 ? 'warning' : 'danger',
          ...(e.note ? { note: e.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: `Support Data Section Head ${section} · Reporting Skill`,
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Evaluasi',
      rows,
    };
  }

  if (indicatorKey === 'penyelarasan') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.sectionHead?.alignmentEntries || []).forEach((e, idx) => {
        const status = evaluateAlignmentEntryStatus(e);
        rows.push({
          id: `sh-align-${m}-${idx}-${e.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: e.label || 'Penyelarasan Performance',
          subtitle: [e.pic, e.periodLabel].filter(Boolean).join(' · ') || undefined,
          target: e.targetDay || '—',
          actual: e.actualDay || '—',
          statusLabel:
            status === 'on-time' ? 'Tepat Waktu (1)' : status === 'late' ? 'Terlambat (0)' : 'Pending',
          statusTone: status === 'on-time' ? 'success' : status === 'late' ? 'danger' : 'neutral',
          ...(e.note ? { note: e.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: `Support Data Section Head ${section} · Penyelarasan Performance`,
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Aktual',
      rows,
    };
  }

  if (indicatorKey === 'documentation') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const override = mData?.sectionHead?.docScoreOverride;
      const score =
        typeof override === 'number' && Number.isFinite(override)
          ? override
          : Number(mData?.docScore || 0);
      if (score > 0) {
        rows.push({
          id: `sh-doc-${m}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: `Audit Documentation & Filing — ${monthLabelFor(m)}`,
          target: '100%',
          actual: `${score}%`,
          statusLabel: score >= 100 ? 'Memenuhi' : score >= 80 ? 'Cukup' : 'Kurang',
          statusTone: score >= 100 ? 'success' : score >= 80 ? 'warning' : 'danger',
        });
      }
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: `Support Data Section Head ${section} · Documentation & Filing`,
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor',
      rows,
    };
  }

  // Project-derived Section Head indicators (timeline, benefit, productivity, sistemCompliance, basicPrinciple)
  const closedProjects = selectSectionClosedProjects(projects, section, year);
  const rows: KpiDetailRow[] = closedProjects.map((p, idx) => {
    const kpiDate = resolveProjectKpiDate(p);
    const mIdx =
      kpiDate && kpiDate.length >= 7
        ? Math.max(0, Math.min(11, Number(kpiDate.slice(5, 7)) - 1))
        : 0;
    const mKey = MONTHS[mIdx];
    const kpi = getProjectKPI(p);

    let target = p.targetPenyelesaian ? p.targetPenyelesaian.slice(0, 10) : '—';
    let actual = resolveProjectCompletionDate(p) || '—';
    let statusLabel = 'Tercapai';
    let statusTone: KpiDetailBadgeTone = 'success';

    if (indicatorKey === 'timeline') {
      statusLabel = kpi.timeline >= 100 ? 'Tepat Waktu (1)' : 'Terlambat (0)';
      statusTone = kpi.timeline >= 100 ? 'success' : 'danger';
    } else if (indicatorKey === 'benefit') {
      const ben = evaluateSectionHeadBenefitScore(p);
      target = 'Benefit tercapai';
      actual = ben.displayLabel || 'Acceptable';
      statusLabel = `${Math.round(ben.score)}%`;
      statusTone = ben.score >= 100 ? 'success' : ben.score >= 75 ? 'warning' : 'danger';
    } else if (indicatorKey === 'productivity') {
      target = `Tim Section ${section}`;
      actual = p.status;
      statusLabel = 'Closed';
    } else if (indicatorKey === 'sistemCompliance') {
      const compPct = Math.round(evaluateSectionHeadComplianceScore(p));
      target = '100% SOP tepat waktu';
      actual = `${compPct}%`;
      statusLabel = `${compPct}%`;
      statusTone = compPct >= 100 ? 'success' : compPct >= 75 ? 'warning' : 'danger';
    } else if (indicatorKey === 'basicPrinciple') {
      const rev = Number(p.documentRevisions || 0);
      target = '≤ 2x revisi';
      actual = `${rev}x revisi`;
      statusLabel = rev <= 2 ? 'Memenuhi (1)' : 'Revisi > 2x (0)';
      statusTone = rev <= 2 ? 'success' : 'danger';
    }

    return {
      id: `sh-${indicatorKey}-${idx}-${p.id}`,
      monthKey: mKey,
      monthLabel: monthLabelFor(mKey),
      code: p.kodeProject,
      title: p.namaProject,
      subtitle: p.pic,
      target,
      actual,
      statusLabel,
      statusTone,
    };
  });

  return {
    indicatorKey,
    title,
    weightLabel,
    sourceHint: `Project Hub Section ${section} · Agregasi Proyek Completed Tim`,
    targetColumnLabel: 'Target / Standar',
    actualColumnLabel: 'Aktual / Hasil',
    rows,
  };
}

// =============================================================================
// 6. RTL Section Head Indicator Drill-Down
// =============================================================================
export function buildRtlSectionHeadIndicatorDetail(params: {
  indicatorKey: RtlSectionHeadMetricKey;
  title: string;
  weightLabel: string;
  projects: Project[];
  manualKPIs: Record<string, EmployeeSupportData>;
  sectionHeadPicKey: string;
  year: string;
}): KpiIndicatorDetailPayload {
  const { indicatorKey, title, weightLabel, projects, manualKPIs, sectionHeadPicKey, year } =
    params;
  const normPic = sectionHeadPicKey.trim().toUpperCase();

  if (
    indicatorKey === 'resp' ||
    indicatorKey === 'pos' ||
    indicatorKey === 'exc' ||
    indicatorKey === 'compas' ||
    indicatorKey === 'team'
  ) {
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head RTL · Behavior Review (360-Degree)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Skor',
      rows: buildBehaviorDetailRows(manualKPIs, normPic, year, indicatorKey, title),
    };
  }

  if (indicatorKey === 'improvement') {
    const rows = buildKaizenDetailRows(manualKPIs, normPic, year);
    if (rows.length === 0) {
      MONTHS.forEach((m) => {
        const mData = getMonthSupportData(manualKPIs, normPic, year, m);
        const ov = mData?.rtlSectionHead?.improvementActualOverride;
        if (typeof ov === 'number' && Number.isFinite(ov)) {
          rows.push({
            id: `rtlsh-kz-ov-${m}`,
            monthKey: m,
            monthLabel: monthLabelFor(m),
            title: `Improvement Tim RTL — ${monthLabelFor(m)}`,
            target: '≥ 1 / bulan',
            actual: `${ov} Kaizen`,
            statusLabel: ov >= 1 ? 'Tercapai (1)' : '0 Kaizen',
            statusTone: ov >= 1 ? 'success' : 'danger',
            ...(mData?.rtlSectionHead?.improvementNote
              ? { note: mData.rtlSectionHead.improvementNote }
              : {}),
          });
        }
      });
    }
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head RTL · Improvement / Kaizen',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Status',
      rows,
    };
  }

  if (indicatorKey === 'sla') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.rtlSectionHead?.slaActivities || []).forEach((act, idx) => {
        if (!act.activity.trim()) return;
        const ok =
          act.standard === null || act.actual === null ? null : act.actual >= act.standard;
        rows.push({
          id: `rtlsh-sla-${m}-${idx}-${act.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: act.activity.trim(),
          subtitle: [act.pic, act.date].filter(Boolean).join(' · ') || undefined,
          target: act.standard !== null ? `${act.standard}` : 'N/A',
          actual: act.actual !== null ? `${act.actual}` : '—',
          statusLabel: ok === null ? 'N/A' : ok ? 'Tercapai (1)' : 'Belum (0)',
          statusTone: ok === null ? 'neutral' : ok ? 'success' : 'danger',
          ...(act.note ? { note: act.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head RTL · SLA Tim RTL',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Aktual',
      rows: rows.length > 0 ? rows : buildSlaDetailRows(manualKPIs, normPic, year),
    };
  }

  if (indicatorKey === 'disciplinary') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.rtlSectionHead?.disciplinaryEntries || []).forEach((e, idx) => {
        if (e.lateCount === null && e.absentCount === null) return;
        const lateOk = e.lateCount === null || e.lateCount <= 2;
        const absOk = e.absentCount === null || e.absentCount <= 0;
        const ok = lateOk && absOk;
        rows.push({
          id: `rtlsh-disc-${m}-${idx}-${e.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: e.employeeName || e.personLabel || e.picKey || 'Anggota Tim RTL',
          target: 'Terlambat ≤ 2 · Mangkir = 0',
          actual: `Terlambat: ${e.lateCount ?? '—'} · Mangkir: ${e.absentCount ?? '—'}`,
          statusLabel: ok ? 'Memenuhi (100%)' : 'Perlu Perhatian',
          statusTone: ok ? 'success' : 'danger',
          ...(e.note ? { note: e.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head RTL · Disciplinary & Absenteeism',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Aktual',
      rows,
    };
  }

  if (indicatorKey === 'culinaryInnovation') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const entry = mData?.rtlSectionHead?.culinaryEntry;
      if (!entry || entry.actual === null) return;
      const ok = entry.actual >= (entry.standard || 1);
      rows.push({
        id: `rtlsh-cul-${m}-${entry.id || m}`,
        monthKey: m,
        monthLabel: monthLabelFor(m),
        title: entry.specTitle || entry.productSpec || `Culinary Innovation — ${monthLabelFor(m)}`,
        target: `${entry.standard || 1} spec`,
        actual: `${entry.actual} spec`,
        statusLabel: ok ? 'Tercapai (1)' : 'Belum (0)',
        statusTone: ok ? 'success' : 'danger',
        ...(entry.note ? { note: entry.note } : {}),
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head RTL · Culinary Innovation',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Aktual',
      rows,
    };
  }

  if (indicatorKey === 'alignment') {
    const rows: KpiDetailRow[] = [];
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      (mData?.rtlSectionHead?.alignmentSubRows || []).forEach((e, idx) => {
        if (!e.indicator.trim()) return;
        const actText = e.achievement ?? e.actual ?? '—';
        rows.push({
          id: `rtlsh-align-${m}-${idx}-${e.id}`,
          monthKey: m,
          monthLabel: monthLabelFor(m),
          title: e.indicator,
          target: e.standard || '—',
          actual: actText || '—',
          statusLabel: e.index === 1 ? 'Tercapai (1)' : e.index === 0 ? 'Belum (0)' : 'N/A',
          statusTone: e.index === 1 ? 'success' : e.index === 0 ? 'danger' : 'neutral',
          ...(e.note ? { note: e.note } : {}),
        });
      });
    });
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head RTL · Penyelarasan Performance',
      targetColumnLabel: 'Standar',
      actualColumnLabel: 'Aktual',
      rows,
    };
  }

  if (indicatorKey === 'documentation') {
    const rows: KpiDetailRow[] = [];
    const seenQuarter = new Set<string>();
    MONTHS.forEach((m) => {
      const mData = getMonthSupportData(manualKPIs, normPic, year, m);
      const aud = mData?.rtlSectionHead?.auditEntry;
      if (aud && !seenQuarter.has(aud.quarter) && aud.actual !== null) {
        seenQuarter.add(aud.quarter);
        rows.push({
          id: `rtlsh-doc-${aud.quarter}`,
          monthKey: m,
          monthLabel: `${aud.quarter} (${monthLabelFor(m)})`,
          title: aud.auditedProject || `Audit Documentation & Filing ${aud.quarter}`,
          target: '100%',
          actual: `${aud.actual}%`,
          statusLabel: aud.actual >= 100 ? 'Memenuhi' : aud.actual >= 80 ? 'Cukup' : 'Kurang',
          statusTone: aud.actual >= 100 ? 'success' : aud.actual >= 80 ? 'warning' : 'danger',
          ...(aud.note ? { note: aud.note } : {}),
        });
      }
    });
    if (rows.length === 0) {
      MONTHS.forEach((m) => {
        const mData = getMonthSupportData(manualKPIs, normPic, year, m);
        if (typeof mData?.docScore === 'number' && mData.docScore > 0) {
          rows.push({
            id: `rtlsh-doc-m-${m}`,
            monthKey: m,
            monthLabel: monthLabelFor(m),
            title: `Audit Documentation & Filing — ${monthLabelFor(m)}`,
            target: '100%',
            actual: `${mData.docScore}%`,
            statusLabel: mData.docScore >= 100 ? 'Memenuhi' : 'Cukup',
            statusTone: mData.docScore >= 100 ? 'success' : 'warning',
          });
        }
      });
    }
    return {
      indicatorKey,
      title,
      weightLabel,
      sourceHint: 'Support Data Section Head RTL · Audit Kuartalan (Q1–Q4)',
      targetColumnLabel: 'Target',
      actualColumnLabel: 'Nilai Audit',
      rows,
    };
  }

  // Project-derived RTL SH indicators: timelineAccuracy, projectCost, acceptanceLevel, productivity, sistemCompliance, reportAccuracy
  const { closedRows } = selectRtlSectionHeadProjects(projects, year, 12, {
    includeOnGoingSlots: false,
    manualKPIs,
    shPicKey: normPic,
  });

  const rows: KpiDetailRow[] = closedRows.map((item, idx) => {
    const p = item.project;
    const mKey = MONTHS[item.monthIndex] || MONTHS[0];
    let target = item.targetAcuan || '—';
    let actual = item.actualClosedDate || '—';
    let statusLabel = 'Tercapai (1)';
    let statusTone: KpiDetailBadgeTone = 'success';
    let note = item.timelineNote || '';

    if (indicatorKey === 'timelineAccuracy') {
      statusLabel = item.timelineIndex === 1 ? 'Tepat Waktu (1)' : 'Terlambat (0)';
      statusTone = item.timelineIndex === 1 ? 'success' : 'danger';
    } else if (indicatorKey === 'projectCost') {
      target = formatRp(item.costBudgetRp);
      actual = formatRp(item.costActualRp);
      statusLabel =
        item.costIndex === null ? 'N/A' : item.costIndex === 1 ? 'Sesuai Budget (1)' : 'Over Budget (0)';
      statusTone = item.costIndex === null ? 'neutral' : item.costIndex === 1 ? 'success' : 'danger';
      note = item.costNote || '';
    } else if (indicatorKey === 'acceptanceLevel') {
      const ev = evaluateRtlFormQualityIndex(p, item.evalMeta);
      target = item.evalMeta.formQualityStandard || 'Sesuai standar';
      actual = item.evalMeta.formQualityActual || (ev.isDefault100 ? 'Default 100%' : '—');
      statusLabel = ev.index === null ? 'N/A' : ev.index === 1 ? 'Diterima (1)' : 'Tidak Lulus (0)';
      statusTone = ev.index === null ? 'neutral' : ev.index === 1 ? 'success' : 'danger';
      note = item.evalMeta.formQualityNote || note;
    } else if (indicatorKey === 'productivity') {
      target = 'Closed Project Tim RTL';
      actual = p.status;
      statusLabel = 'Closed';
    } else if (indicatorKey === 'sistemCompliance') {
      const ev = evaluateRtlSopStageIndices(p, item.evalMeta);
      if (ev.indices.length > 0) {
        const ok = ev.indices.filter((x) => x === 1).length;
        target = `${ev.indices.length} tahapan SOP`;
        actual = `${ok}/${ev.indices.length} tepat waktu`;
        const pct = Math.round((ok / ev.indices.length) * 100);
        statusLabel = `${pct}%`;
        statusTone = pct >= 100 ? 'success' : pct >= 75 ? 'warning' : 'danger';
      } else {
        target = 'Tahapan SOP';
        actual = '—';
        statusLabel = 'N/A';
        statusTone = 'neutral';
      }
    } else if (indicatorKey === 'reportAccuracy') {
      const ev = evaluateRtlReportDocIndices(p, item.evalMeta);
      target = '≤ 2x revisi';
      if (ev.indices.length > 0) {
        const ok = ev.indices.filter((x) => x === 1).length;
        actual = `${ok}/${ev.indices.length} dokumen lulus`;
        statusLabel = `${Math.round((ok / ev.indices.length) * 100)}%`;
        statusTone = ok === ev.indices.length ? 'success' : 'warning';
      } else {
        actual = '—';
        statusLabel = 'N/A';
        statusTone = 'neutral';
      }
    }

    return {
      id: `rtlsh-${indicatorKey}-${idx}-${p.id}`,
      monthKey: mKey,
      monthLabel: monthLabelFor(mKey),
      code: p.kodeProject,
      title: p.namaProject,
      subtitle: p.pic,
      target,
      actual,
      statusLabel,
      statusTone,
      ...(note ? { note } : {}),
    };
  });

  return {
    indicatorKey,
    title,
    weightLabel,
    sourceHint: 'Project Hub RTL · Agregasi Proyek Closed Tim RTL',
    targetColumnLabel: indicatorKey === 'projectCost' ? 'Budget' : 'Target / Standar',
    actualColumnLabel: indicatorKey === 'projectCost' ? 'Aktual Biaya' : 'Aktual / Hasil',
    rows,
  };
}
