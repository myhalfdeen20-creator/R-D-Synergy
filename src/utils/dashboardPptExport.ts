import PptxGenJS from 'pptxgenjs';
import {
  DashboardPptReportData,
  PicProjectDetailRow,
  formatIdNumber,
  formatPicDisplayLabel,
  getAvailableSlideSections,
  toIndonesianShortMonth,
} from './dashboardPptData';
import {
  SectionHealthRow,
  TeamWorkloadRow,
  WatchlistItem,
} from './dashboardAnalytics';
import { buildKeynoteDeckSlides } from './dashboardPptKeynote';
import { HOKBEN_LOGO_PNG_DATA_URI } from './hokbenLogoAsset';
import {
  renderKpiGapAnatomyInfographic,
  renderSlaFourPhaseInfographic,
} from './dashboardPptInfographics';

const FONT_HEADING = 'Calibri';
const FONT_BODY = 'Calibri';

const COLORS = {
  // Surfaces & neutrals
  bgDark: '16181D',
  bgDarkPanel: '21242C',
  bgDarkCard: '181B22',
  bgCanvas: 'F8FAFC',
  white: 'FFFFFF',
  border: 'E2E8F0',
  borderSubtle: 'CBD5E1',
  textPrimary: '0F172A',
  textSecondary: '475569',
  textMuted: '64748B',
  textOnDark: 'F8FAFC',
  textOnDarkMuted: 'CBD5E1',

  // SPECIFIC INNOVATION PLATFORM Brand palette
  brandRed: 'D9232E',
  brandRedDark: 'B91C26',
  brandRedSoft: 'FEF2F2',
  brandRedBorder: 'FECACA',
  brandRedText: '7F1D1D',
  brandGold: 'FDB913',
  brandGoldDark: 'B45309',
  brandGoldSoft: 'FFFBEB',
  slateHeader: '1F2937',
  tableStripe: 'F8FAFC',

  // Semantic states
  emerald: '059669',
  emeraldBg: 'ECFDF5',
  amber: 'D97706',
  amberBg: 'FFFBEB',
  rose: 'D9232E',
  roseBg: 'FEF2F2',
  slate: '64748B',
  slateBg: 'F1F5F9',

  // Project Hub complexity colors (Heavy=red, Medium=blue, Easy=pink)
  heavyText: 'DC2626',
  heavyBg: 'FEF2F2',
  mediumText: '2563EB',
  mediumBg: 'EFF6FF',
  easyText: 'DB2777',
  easyBg: 'FDF2F8',
};

const SLIDE_W = 13.333;
const SLIDE_H = 7.5;
const MARGIN_X = 0.55;
const CONTENT_W = SLIDE_W - MARGIN_X * 2; // 12.233

function truncateText(text: string, maxLen: number): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function statusStyle(status: string): { color: string; fill: string; label: string } {
  if (status === 'Completed') {
    return { color: COLORS.emerald, fill: COLORS.emeraldBg, label: 'Selesai' };
  }
  if (status === 'Overdue') {
    return { color: COLORS.rose, fill: COLORS.roseBg, label: 'Terlambat' };
  }
  if (status === 'On-Going') {
    return { color: COLORS.amber, fill: COLORS.amberBg, label: 'Berjalan' };
  }
  return { color: COLORS.slate, fill: COLORS.slateBg, label: 'Ditunda/Batal' };
}

function complexityStyle(kategori: string): { color: string; fill: string } {
  if (kategori === 'Heavy') {
    return { color: COLORS.heavyText, fill: COLORS.heavyBg };
  }
  if (kategori === 'Medium') {
    return { color: COLORS.mediumText, fill: COLORS.mediumBg };
  }
  if (kategori === 'Easy') {
    return { color: COLORS.easyText, fill: COLORS.easyBg };
  }
  return { color: COLORS.textSecondary, fill: COLORS.white };
}

function watchlistCategoryLabel(item: WatchlistItem): { label: string; color: string; fill: string } {
  switch (item.primaryCategory) {
    case 'overdue': {
      if (item.daysUntilTarget !== null && item.daysUntilTarget < 0) {
        return {
          label: `Lewat Target (${formatIdNumber(Math.abs(item.daysUntilTarget))} hari)`,
          color: COLORS.rose,
          fill: COLORS.roseBg,
        };
      }
      const delayInfo =
        item.project.delayDays > 0
          ? `${formatIdNumber(item.project.delayDays)} hari`
          : item.shiftDays > 0
          ? `+${formatIdNumber(item.shiftDays)} hari`
          : 'SLA';
      return {
        label: `Delay SLA (${delayInfo})`,
        color: COLORS.rose,
        fill: COLORS.roseBg,
      };
    }
    case 'dueSoon':
      return {
        label: `Jatuh Tempo (${item.daysUntilTarget ?? 0} hari lagi)`,
        color: COLORS.amber,
        fill: COLORS.amberBg,
      };
    case 'extended':
      return {
        label: `Extend (${item.extendCount || 1}x${item.shiftDays > 0 ? ` · +${formatIdNumber(item.shiftDays)} hari` : ''})`,
        color: COLORS.brandGoldDark,
        fill: COLORS.brandGoldSoft,
      };
    default:
      return {
        label: 'Belum Lengkap',
        color: COLORS.slate,
        fill: COLORS.slateBg,
      };
  }
}

function loadLevelStyle(level: TeamWorkloadRow['loadLevel']): { color: string; fill: string } {
  if (level === 'Tinggi') return { color: COLORS.rose, fill: COLORS.roseBg };
  if (level === 'Normal') return { color: COLORS.emerald, fill: COLORS.emeraldBg };
  return { color: COLORS.slate, fill: COLORS.slateBg };
}

function addSlideChrome(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  report: DashboardPptReportData,
  opts: {
    kicker: string;
    title: string;
    takeaway: string;
    pageNumber: number;
    totalPages: number;
  }
) {
  slide.background = { color: COLORS.bgCanvas };

  // SPECIFIC INNOVATION PLATFORM twin top brand line (Red + Gold)
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.055,
    fill: { color: COLORS.brandRed },
    line: { type: 'none' },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0.055,
    w: SLIDE_W,
    h: 0.02,
    fill: { color: COLORS.brandGold },
    line: { type: 'none' },
  });

  // Kicker + hierarchy context
  slide.addText(
    `${opts.kicker}  ·  ${report.meta.shortLabel}  ·  ${report.periodRangeText}`,
    {
      x: MARGIN_X,
      y: 0.19,
      w: CONTENT_W,
      h: 0.21,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      bold: true,
      color: COLORS.brandRed,
      margin: 0,
    }
  );

  // Slide title
  slide.addText(opts.title, {
    x: MARGIN_X,
    y: 0.41,
    w: CONTENT_W,
    h: 0.36,
    fontFace: FONT_HEADING,
    fontSize: 19.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  // Key takeaway bar (generous 2-line safe height with HokBen red accent strip)
  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: 0.83,
    w: CONTENT_W,
    h: 0.48,
    rectRadius: 0.06,
    fill: { color: COLORS.brandRedSoft },
    line: { color: COLORS.brandRedBorder, width: 0.75 },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: MARGIN_X,
    y: 0.83,
    w: 0.07,
    h: 0.48,
    fill: { color: COLORS.brandRed },
    line: { type: 'none' },
  });
  slide.addText(`Inti Pesan: ${truncateText(opts.takeaway, 195)}`, {
    x: MARGIN_X + 0.18,
    y: 0.86,
    w: CONTENT_W - 0.32,
    h: 0.42,
    fontFace: FONT_BODY,
    fontSize: 9,
    bold: false,
    color: COLORS.brandRedText,
    valign: 'middle',
    margin: 0,
  });

  // Footer hairline & corporate metadata
  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X,
    y: 7.05,
    w: CONTENT_W,
    h: 0,
    line: { color: COLORS.border, width: 0.75 },
  });

  const footerBrand =
    report.presentationStyle === 'keynote'
      ? 'PT Eka Bogainti (HokBen) · R&D Synergy'
      : 'PT Eka Bogainti (HokBen) · R&D Synergy 2.0';

  slide.addText(
    `${footerBrand}  ·  ${report.scopeLabel}  ·  ${report.scopeFilterLabel}`,
    {
      x: MARGIN_X,
      y: 7.11,
      w: 10.1,
      h: 0.25,
      fontFace: FONT_BODY,
      fontSize: 8,
      color: COLORS.textMuted,
      margin: 0,
    }
  );

  slide.addText(`Hal. ${opts.pageNumber} / ${opts.totalPages}`, {
    x: SLIDE_W - MARGIN_X - 1.6,
    y: 7.11,
    w: 1.6,
    h: 0.25,
    fontFace: FONT_BODY,
    fontSize: 8,
    bold: true,
    color: COLORS.textSecondary,
    align: 'right',
    margin: 0,
  });
}

function addKpiCard(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  cfg: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
    value: string;
    subtext: string;
    badgeText?: string;
    valueColor?: string;
    badgeColor?: string;
  }
) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: cfg.x,
    y: cfg.y,
    w: cfg.w,
    h: cfg.h,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText(cfg.label, {
    x: cfg.x + 0.16,
    y: cfg.y + 0.12,
    w: cfg.w - 1.15,
    h: 0.22,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    bold: true,
    color: COLORS.textMuted,
    margin: 0,
  });

  if (cfg.badgeText) {
    slide.addText(cfg.badgeText, {
      x: cfg.x + cfg.w - 1.15,
      y: cfg.y + 0.12,
      w: 1.0,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      bold: true,
      color: cfg.badgeColor || COLORS.textSecondary,
      align: 'right',
      margin: 0,
    });
  }

  slide.addText(cfg.value, {
    x: cfg.x + 0.16,
    y: cfg.y + 0.37,
    w: cfg.w - 0.32,
    h: 0.42,
    fontFace: FONT_HEADING,
    fontSize: 22.5,
    bold: true,
    color: cfg.valueColor || COLORS.textPrimary,
    margin: 0,
  });

  slide.addText(cfg.subtext, {
    x: cfg.x + 0.16,
    y: cfg.y + cfg.h - 0.29,
    w: cfg.w - 0.32,
    h: 0.22,
    fontFace: FONT_BODY,
    fontSize: 8.2,
    color: COLORS.textSecondary,
    margin: 0,
  });
}

function buildCoverSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };

  // HokBen Corporate Twin Top Brand Bar (Red + Gold)
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.1,
    fill: { color: COLORS.brandRed },
    line: { type: 'none' },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0.1,
    w: SLIDE_W,
    h: 0.035,
    fill: { color: COLORS.brandGold },
    line: { type: 'none' },
  });

  // Right Panel for Executive Snapshot
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 8.55,
    y: 0.72,
    w: 4.23,
    h: 6.08,
    rectRadius: 0.12,
    fill: { color: COLORS.bgDarkPanel },
    line: { color: '333842', width: 1 },
  });

  // Left Top: Brand Logo + Brand Header
  slide.addImage({
    data: HOKBEN_LOGO_PNG_DATA_URI,
    x: 0.65,
    y: 0.74,
    w: 1.05,
    h: 0.47,
  });

  slide.addText('PT EKA BOGAINTI (HOKBEN)  ·  R&D SYNERGY 2.0', {
    x: 1.85,
    y: 0.84,
    w: 6.25,
    h: 0.28,
    fontFace: FONT_BODY,
    fontSize: 10.5,
    bold: true,
    color: COLORS.brandGold,
    charSpacing: 1.1,
    valign: 'middle',
    margin: 0,
  });

  slide.addText(report.meta.presentationTitle, {
    x: 0.65,
    y: 1.42,
    w: 7.45,
    h: 1.35,
    fontFace: FONT_HEADING,
    fontSize: 29,
    bold: true,
    color: COLORS.textOnDark,
    valign: 'top',
    margin: 0,
  });

  slide.addText(report.scopeLabel, {
    x: 0.65,
    y: 2.86,
    w: 7.4,
    h: 0.42,
    fontFace: FONT_HEADING,
    fontSize: 15,
    bold: true,
    color: 'FCA5A5',
    margin: 0,
  });

  slide.addText(
    `Periode: ${report.periodRangeText} (${report.periodLabel})  ·  Cakupan: ${report.scopeFilterLabel}`,
    {
      x: 0.65,
      y: 3.34,
      w: 7.4,
      h: 0.35,
      fontFace: FONT_BODY,
      fontSize: 11,
      color: COLORS.textOnDarkMuted,
      margin: 0,
    }
  );

  // Accent divider
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.65,
    y: 3.96,
    w: 1.2,
    h: 0.04,
    fill: { color: COLORS.brandRed },
    line: { type: 'none' },
  });
  slide.addShape(pptx.ShapeType.line, {
    x: 1.85,
    y: 3.98,
    w: 6.0,
    h: 0,
    line: { color: '333842', width: 1 },
  });

  // Presenter & Audience Metadata Grid (clean executive copy)
  const metaItems = [
    { label: 'AUDIENS PRESENTASI', val: report.meta.audienceLabel, x: 0.65, y: 4.22 },
    { label: 'DISUSUN OLEH', val: `${report.presenterName} (${report.presenterTitle})`, x: 0.65, y: 4.96 },
    { label: 'TANGGAL PEMBUATAN', val: report.generatedDateLabel, x: 0.65, y: 5.7 },
    { label: 'JUMLAH HALAMAN', val: `${totalPages} Halaman Presentasi`, x: 4.3, y: 5.7 },
  ];

  metaItems.forEach((item) => {
    slide.addText(item.label, {
      x: item.x,
      y: item.y,
      w: 3.6,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      bold: true,
      color: COLORS.textOnDarkMuted,
      margin: 0,
    });
    slide.addText(item.val, {
      x: item.x,
      y: item.y + 0.22,
      w: item.x === 0.65 && item.y < 5.6 ? 7.2 : 3.5,
      h: 0.32,
      fontFace: FONT_BODY,
      fontSize: 11.5,
      bold: true,
      color: COLORS.textOnDark,
      margin: 0,
    });
  });

  // Right Panel: 4 Quick Glance Metrics
  slide.addText('RINGKASAN CEPAT', {
    x: 8.85,
    y: 0.98,
    w: 3.6,
    h: 0.26,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    bold: true,
    color: COLORS.brandGold,
    charSpacing: 1,
    margin: 0,
  });

  const coverMetrics = [
    {
      label: 'Total Project',
      value: formatIdNumber(report.stats.totalProjects),
      sub: `Main ${formatIdNumber(report.mainCount)} · Additional ${formatIdNumber(report.additionalCount)}`,
      accent: COLORS.textOnDark,
    },
    {
      label: 'Tingkat Penyelesaian',
      value: `${report.stats.completedPercentage}%`,
      sub: `${formatIdNumber(report.stats.completedProjects)} selesai · ${formatIdNumber(report.stats.ongoingProjects + report.stats.overdueProjects)} aktif`,
      accent: '34D399',
    },
    {
      label: 'On-Time SLA (Target 85%)',
      value: `${report.onTimeSlaRate.toFixed(1)}%`,
      sub: report.onTimeSlaRate >= 85 ? 'Sesuai target departemen' : 'Perlu akselerasi jadwal',
      accent: report.onTimeSlaRate >= 85 ? '34D399' : report.onTimeSlaRate >= 70 ? 'FBBF24' : 'F87171',
    },
    {
      label: 'Skor KPI & Risiko',
      value: `${report.trendSeries.latestScore.toFixed(1)}`,
      sub: `Target 80.0 · ${report.watchlist.counts.overdue} terlambat · ${report.watchlist.counts.dueSoon} ≤14 hari`,
      accent: report.trendSeries.latestScore >= 80 ? '34D399' : 'FBBF24',
    },
  ];

  coverMetrics.forEach((m, idx) => {
    const yPos = 1.42 + idx * 1.25;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 8.82,
      y: yPos,
      w: 3.68,
      h: 1.09,
      rectRadius: 0.08,
      fill: { color: COLORS.bgDarkCard },
      line: { color: '333842', width: 0.75 },
    });
    slide.addText(m.label, {
      x: 9.0,
      y: yPos + 0.12,
      w: 3.3,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 9,
      color: COLORS.textOnDarkMuted,
      margin: 0,
    });
    slide.addText(m.value, {
      x: 9.0,
      y: yPos + 0.34,
      w: 3.3,
      h: 0.4,
      fontFace: FONT_HEADING,
      fontSize: 22,
      bold: true,
      color: m.accent,
      margin: 0,
    });
    slide.addText(m.sub, {
      x: 9.0,
      y: yPos + 0.78,
      w: 3.32,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      color: COLORS.textOnDarkMuted,
      margin: 0,
    });
  });

  slide.addNotes(
    `Slide Pembuka (${report.meta.label}).\n` +
      `Presentasi ini disusun oleh ${report.presenterName} (${report.presenterRole}) untuk ${report.meta.audienceLabel}.\n` +
      `Cakupan data: ${report.scopeLabel}, periode ${report.periodRangeText} (${report.scopeFilterLabel}).\n` +
      `Ringkasan cepat: ${report.stats.totalProjects} total project, ${report.stats.completedProjects} selesai (${report.stats.completedPercentage}%), On-Time SLA ${report.onTimeSlaRate.toFixed(1)}%, dan skor KPI ${report.trendSeries.latestScore.toFixed(1)}.\n` +
      `Catatan teknis: Seluruh teks, tabel, dan grafik dalam presentasi ini bersifat native & editable langsung di PowerPoint.`
  );
}

function buildExecutiveSummarySlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  const titleMap = {
    BOD: 'Ringkasan Eksekutif Departemen R&D',
    SECTION: `Ringkasan Kinerja ${report.sectionFullName}`,
    PIC: `Ringkasan Kinerja Pribadi — ${report.targetPicLabel || report.presenterName}`,
  };

  addSlideChrome(pptx, slide, report, {
    kicker: 'RINGKASAN EKSEKUTIF',
    title: titleMap[report.hierarchyLevel],
    takeaway: `${report.summaryInsight.headline}${report.summaryInsight.detail ? ` — ${report.summaryInsight.detail}` : ''}`,
    pageNumber,
    totalPages,
  });

  // Row 1: 4 Executive KPI Cards
  const cardGap = 0.22;
  const cardW = (CONTENT_W - cardGap * 3) / 4;
  const cardY = 1.44;
  const cardH = 1.22;

  const slaColor =
    report.stats.totalProjects === 0
      ? COLORS.slate
      : report.onTimeSlaRate >= 85
      ? COLORS.emerald
      : report.onTimeSlaRate >= 70
      ? COLORS.amber
      : COLORS.rose;

  addKpiCard(pptx, slide, {
    x: MARGIN_X,
    y: cardY,
    w: cardW,
    h: cardH,
    label: 'TOTAL PROJECT',
    value: formatIdNumber(report.stats.totalProjects),
    subtext: `Main ${formatIdNumber(report.mainCount)}  ·  Additional ${formatIdNumber(report.additionalCount)}`,
    badgeText: `Main ${report.portfolioMix.mainPct}%`,
    badgeColor: COLORS.brandRed,
  });

  addKpiCard(pptx, slide, {
    x: MARGIN_X + (cardW + cardGap),
    y: cardY,
    w: cardW,
    h: cardH,
    label: 'PROJECT SELESAI',
    value: formatIdNumber(report.stats.completedProjects),
    subtext: `Aktif ${formatIdNumber(report.stats.ongoingProjects + report.stats.overdueProjects)}  ·  Ditunda ${formatIdNumber(report.stats.holdCancelProjects)}`,
    badgeText: `${report.stats.completedPercentage}%`,
    valueColor: COLORS.emerald,
    badgeColor: COLORS.emerald,
  });

  const hasIncompleteKpiInputs =
    report.stats.totalProjects > 0 &&
    (report.kpiAudit.missingBenefitCount > 0 ||
      report.kpiAudit.missingSensoricCount > 0 ||
      report.kpiAudit.missingSupportEmployees.length > 0);

  addKpiCard(pptx, slide, {
    x: MARGIN_X + (cardW + cardGap) * 2,
    y: cardY,
    w: cardW,
    h: cardH,
    label: 'PERLU PERHATIAN',
    value: formatIdNumber(report.watchlist.counts.all),
    subtext: `Telat ${report.watchlist.counts.overdue} · ≤14 hari ${report.watchlist.counts.dueSoon} · Ext ${report.watchlist.counts.extended}`,
    badgeText: report.watchlist.counts.overdue > 0 ? 'Prioritas' : 'Terkendali',
    valueColor: report.watchlist.counts.overdue > 0 ? COLORS.rose : COLORS.textPrimary,
    badgeColor: report.watchlist.counts.overdue > 0 ? COLORS.rose : COLORS.emerald,
  });

  addKpiCard(pptx, slide, {
    x: MARGIN_X + (cardW + cardGap) * 3,
    y: cardY,
    w: cardW,
    h: cardH,
    label: 'ON-TIME SLA',
    value: `${report.onTimeSlaRate.toFixed(1)}%`,
    subtext: hasIncompleteKpiInputs
      ? `Target 85% · KPI ${report.trendSeries.latestScore.toFixed(1)} (parsial)`
      : `Target 85%  ·  Skor KPI ${report.trendSeries.latestScore.toFixed(1)}`,
    badgeText: report.onTimeSlaRate >= 85 ? 'Tercapai' : 'Di Bawah',
    valueColor: slaColor,
    badgeColor: slaColor,
  });

  // Row 2: Left Panel (Native Doughnut Chart — omits 0-value slices) + Right Panel (Complexity & Schedule)
  const panelY = 2.86;
  const panelH = 4.02;
  const leftW = 5.75;
  const rightX = MARGIN_X + leftW + 0.25;
  const rightW = CONTENT_W - leftW - 0.25;

  // Left card container
  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: panelY,
    w: leftW,
    h: panelH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Distribusi Status Project', {
    x: MARGIN_X + 0.18,
    y: panelY + 0.14,
    w: leftW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 12,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });
  slide.addText('Target Departemen R&D: 85% Selesai · Ditunda/Batal dihitung terpisah', {
    x: MARGIN_X + 0.18,
    y: panelY + 0.4,
    w: leftW - 0.36,
    h: 0.2,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    color: COLORS.textMuted,
    margin: 0,
  });

  const nonZeroStatusSlices = [
    { label: 'Selesai', value: report.stats.completedProjects, color: COLORS.emerald },
    { label: 'Berjalan', value: report.stats.ongoingProjects, color: COLORS.amber },
    { label: 'Terlambat', value: report.stats.overdueProjects, color: COLORS.rose },
    { label: 'Ditunda/Batal', value: report.stats.holdCancelProjects, color: COLORS.slate },
  ].filter((item) => item.value > 0);

  if (nonZeroStatusSlices.length > 0) {
    slide.addChart(
      pptx.ChartType.doughnut,
      [
        {
          name: 'Status Project',
          labels: nonZeroStatusSlices.map((s) => s.label),
          values: nonZeroStatusSlices.map((s) => s.value),
        },
      ],
      {
        x: MARGIN_X + 0.15,
        y: panelY + 0.68,
        w: leftW - 0.3,
        h: panelH - 0.85,
        holeSize: 55,
        showLegend: true,
        legendPos: 'r',
        legendFontSize: 9,
        showValue: true,
        showPercent: true,
        dataLabelFontSize: 8.5,
        dataLabelColor: COLORS.textPrimary,
        chartColors: nonZeroStatusSlices.map((s) => s.color),
      }
    );
  } else {
    slide.addText('Belum ada data project pada periode dan cakupan filter ini.', {
      x: MARGIN_X + 0.3,
      y: panelY + 1.65,
      w: leftW - 0.6,
      h: 0.7,
      fontFace: FONT_BODY,
      fontSize: 11,
      color: COLORS.textMuted,
      align: 'center',
      valign: 'middle',
    });
  }

  // Right card container: Complexity breakdown + Schedule Creep summary
  slide.addShape(pptx.ShapeType.roundRect, {
    x: rightX,
    y: panelY,
    w: rightW,
    h: panelH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Rincian Kategori Kompleksitas & Disiplin Jadwal', {
    x: rightX + 0.18,
    y: panelY + 0.14,
    w: rightW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 12,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  const complexityRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Kategori', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
      { text: 'Total', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Selesai', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Rasio', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Karakteristik', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
    ],
    ...[
      {
        name: 'Heavy',
        total: report.stats.heavyCount,
        done: report.stats.heavyCompleted,
        desc: 'Produk baru, formulasi kompleks',
      },
      {
        name: 'Medium',
        total: report.stats.mediumCount,
        done: report.stats.mediumCompleted,
        desc: 'Modifikasi proses, uji mesin/kemasan',
      },
      {
        name: 'Easy',
        total: report.stats.easyCount,
        done: report.stats.easyCompleted,
        desc: 'Alternatif material minor, evaluasi cepat',
      },
    ].map((c, idx): PptxGenJS.TableRow => {
      const pct = c.total > 0 ? `${Math.round((c.done / c.total) * 100)}%` : '0%';
      const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
      const catStyle = complexityStyle(c.name);
      return [
        { text: c.name, options: { bold: true, color: catStyle.color, fill: { color: catStyle.fill } } },
        { text: `${c.total}`, options: { align: 'center', color: COLORS.textPrimary, fill: { color: bg } } },
        { text: `${c.done}`, options: { align: 'center', bold: true, color: COLORS.emerald, fill: { color: bg } } },
        { text: pct, options: { align: 'center', bold: true, color: COLORS.brandRed, fill: { color: bg } } },
        { text: c.desc, options: { color: COLORS.textSecondary, fill: { color: bg } } },
      ];
    }),
  ];

  slide.addTable(complexityRows, {
    x: rightX + 0.18,
    y: panelY + 0.52,
    w: rightW - 0.36,
    colW: [0.95, 0.65, 0.72, 0.72, rightW - 0.36 - 3.04],
    fontFace: FONT_BODY,
    fontSize: 9,
    border: { type: 'solid', pt: 0.5, color: COLORS.border },
    valign: 'middle',
    rowH: 0.38,
  });

  // Schedule health mini-summary below table
  const creepY = panelY + 2.28;
  slide.addText('Indikator Ketepatan Jadwal & Delay', {
    x: rightX + 0.18,
    y: creepY,
    w: rightW - 0.36,
    h: 0.24,
    fontFace: FONT_HEADING,
    fontSize: 10.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  const miniStats = [
    {
      label: 'Total Delay Aktif',
      val: `${formatIdNumber(report.stats.activeDelay)} hari`,
      sub: `Closed delay: ${formatIdNumber(report.stats.closedDelay)} hari`,
      color: report.stats.activeDelay > 0 ? COLORS.rose : COLORS.emerald,
    },
    {
      label: `Total Extend (${report.periodFilter === 'FULL_YEAR' ? 'YTD' : report.periodFilter === 'CURRENT_MONTH' ? 'Bulan Ini' : report.periodFilter})`,
      val: `${formatIdNumber(report.watchlist.scheduleCreep.extendedProjectsCount)} proj`,
      sub: `${formatIdNumber(report.watchlist.scheduleCreep.totalExtendEvents)}x revisi (termasuk selesai)`,
      color: report.watchlist.scheduleCreep.extendedProjectsCount > 0 ? COLORS.amber : COLORS.emerald,
    },
    {
      label: 'Rata-rata Geser',
      val: `+${formatIdNumber(report.watchlist.scheduleCreep.avgShiftDays)} hari`,
      sub: `${formatIdNumber(report.watchlist.scheduleCreep.shiftedProjectsCount)} project bergeser`,
      color: report.watchlist.scheduleCreep.avgShiftDays > 14 ? COLORS.rose : COLORS.brandRedDark,
    },
  ];

  const miniGap = 0.14;
  const miniW = (rightW - 0.36 - miniGap * 2) / 3;
  miniStats.forEach((ms, i) => {
    const mx = rightX + 0.18 + i * (miniW + miniGap);
    slide.addShape(pptx.ShapeType.roundRect, {
      x: mx,
      y: creepY + 0.32,
      w: miniW,
      h: 1.2,
      rectRadius: 0.06,
      fill: { color: COLORS.bgCanvas },
      line: { color: COLORS.border, width: 0.75 },
    });
    slide.addText(ms.label, {
      x: mx + 0.12,
      y: creepY + 0.42,
      w: miniW - 0.24,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      bold: true,
      color: COLORS.textMuted,
      margin: 0,
    });
    slide.addText(ms.val, {
      x: mx + 0.12,
      y: creepY + 0.68,
      w: miniW - 0.24,
      h: 0.34,
      fontFace: FONT_HEADING,
      fontSize: 16,
      bold: true,
      color: ms.color,
      margin: 0,
    });
    slide.addText(ms.sub, {
      x: mx + 0.12,
      y: creepY + 1.13,
      w: miniW - 0.24,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 8,
      color: COLORS.textSecondary,
      margin: 0,
    });
  });

  slide.addNotes(
    `Ringkasan Eksekutif:\n` +
      `- Total project: ${report.stats.totalProjects} (Main: ${report.mainCount}, Additional: ${report.additionalCount}).\n` +
      `- Selesai: ${report.stats.completedProjects} (${report.stats.completedPercentage}%), Berjalan: ${report.stats.ongoingProjects}, Terlambat: ${report.stats.overdueProjects}, Ditunda/Batal: ${report.stats.holdCancelProjects}.\n` +
      `- On-Time SLA: ${report.onTimeSlaRate.toFixed(1)}% dibanding target 85%.\n` +
      `- Catatan: Grafik donat di sisi kiri adalah grafik native PowerPoint yang datanya dapat diedit langsung.`
  );
}

function buildSectionScorecardSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  const rows = report.sectionScorecard;
  const activeRows = rows.filter((r) => r.totalProjects > 0);
  const topSection = [...activeRows].sort(
    (a, b) => b.onTimeSlaRate - a.onTimeSlaRate || b.completionRate - a.completionRate
  )[0];
  const watchSection = [...activeRows].sort(
    (a, b) => b.overdueCount - a.overdueCount || a.onTimeSlaRate - b.onTimeSlaRate
  )[0];

  let takeaway: string;
  if (activeRows.length === 0) {
    takeaway = 'Belum ada project tercatat di seluruh section pada periode ini.';
  } else if (activeRows.length === 1) {
    const only = activeRows[0];
    takeaway = `Saat ini hanya Section ${only.section} yang memiliki data aktif (${only.totalProjects} project, Selesai ${only.completionRate.toFixed(0)}%, On-Time SLA ${only.onTimeSlaRate.toFixed(1)}%, ${only.overdueCount} terlambat).`;
  } else {
    takeaway = `Section tertinggi SLA: ${topSection.section} (${topSection.onTimeSlaRate.toFixed(1)}%, KPI ${topSection.avgKpiYtd.toFixed(1)}). Fokus pendampingan: ${watchSection.section} (${watchSection.overdueCount} terlambat, SLA ${watchSection.onTimeSlaRate.toFixed(1)}%).`;
  }

  addSlideChrome(pptx, slide, report, {
    kicker: 'PERBANDINGAN LINTAS SECTION',
    title: 'Scorecard Kesehatan & Pencapaian Antar Section R&D',
    takeaway,
    pageNumber,
    totalPages,
  });

  // Top: Native Clustered Bar Chart (plots active sections only to avoid zero-bar clutter)
  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: 1.44,
    w: CONTENT_W,
    h: 2.46,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  const chartRows = activeRows.length > 0 ? activeRows : rows;
  if (chartRows.length > 0 && activeRows.length > 0) {
    const labels = chartRows.map((r) => r.section);
    slide.addChart(
      pptx.ChartType.bar,
      [
        { name: 'Rasio Selesai (%)', labels, values: chartRows.map((r) => Number(r.completionRate.toFixed(1))) },
        { name: 'On-Time SLA (%)', labels, values: chartRows.map((r) => Number(r.onTimeSlaRate.toFixed(1))) },
        {
          name: `Skor KPI ${report.periodFilter === 'FULL_YEAR' ? 'YTD' : report.periodFilter === 'CURRENT_MONTH' ? 'Bulan Ini' : report.periodFilter}`,
          labels,
          values: chartRows.map((r) => Number(r.avgKpiYtd.toFixed(1))),
        },
      ],
      {
        x: MARGIN_X + 0.14,
        y: 1.52,
        w: CONTENT_W - 0.28,
        h: 2.3,
        barDir: 'col',
        barGrouping: 'clustered',
        valAxisMaxVal: 100,
        valAxisMinVal: 0,
        valAxisMajorUnit: 25,
        showLegend: true,
        legendPos: 't',
        legendFontSize: 8.5,
        catAxisLabelFontSize: 9,
        valAxisLabelFontSize: 8.5,
        showValue: true,
        dataLabelFontSize: 8,
        chartColors: [COLORS.emerald, COLORS.brandRed, COLORS.brandGold],
      }
    );
  } else {
    slide.addText('Belum ada data project aktif untuk divisualisasikan pada grafik perbandingan section.', {
      x: MARGIN_X + 0.5,
      y: 2.35,
      w: CONTENT_W - 1,
      h: 0.6,
      fontFace: FONT_BODY,
      fontSize: 10.5,
      color: COLORS.textMuted,
      align: 'center',
      valign: 'middle',
    });
  }

  // Bottom: Active-Section Scorecard Table (omits 0-project sections to avoid visual clutter; listed in footnote)
  const displayRows = activeRows.length > 0 ? activeRows : rows;
  const zeroSections = rows.filter((r) => r.totalProjects === 0).map((r) => r.section);

  const tableRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Section', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
      { text: 'PIC', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Total', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Selesai', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Berjalan', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Terlambat', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Ditunda', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Selesai %', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'On-Time SLA', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Delay SLA / Lewat', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Avg KPI', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
    ],
    ...displayRows.map((r: SectionHealthRow, idx): PptxGenJS.TableRow => {
      const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
      const slaColor =
        r.totalProjects === 0
          ? COLORS.textMuted
          : r.onTimeSlaRate >= 85
          ? COLORS.emerald
          : r.onTimeSlaRate >= 70
          ? COLORS.amber
          : COLORS.rose;
      const kpiColor =
        r.totalProjects === 0
          ? COLORS.textMuted
          : r.avgKpiYtd >= 80
          ? COLORS.emerald
          : r.avgKpiYtd >= 65
          ? COLORS.amber
          : COLORS.rose;
      const delayCellText =
        r.overdueTargetDays > 0
          ? `${formatIdNumber(r.activeDelayDays)} / ${formatIdNumber(r.overdueTargetDays)} hari`
          : `${formatIdNumber(r.activeDelayDays)} hari`;
      const hasAnyDelay = r.activeDelayDays > 0 || r.overdueTargetDays > 0;
      return [
        { text: r.section, options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
        { text: `${r.activePicCount}`, options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } } },
        { text: formatIdNumber(r.totalProjects), options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
        { text: formatIdNumber(r.completedCount), options: { align: 'center', color: COLORS.emerald, fill: { color: bg } } },
        { text: formatIdNumber(r.ongoingCount), options: { align: 'center', color: COLORS.amber, fill: { color: bg } } },
        {
          text: formatIdNumber(r.overdueCount),
          options: {
            align: 'center',
            bold: r.overdueCount > 0,
            color: r.overdueCount > 0 ? COLORS.rose : COLORS.textMuted,
            fill: { color: r.overdueCount > 0 ? COLORS.roseBg : bg },
          },
        },
        { text: formatIdNumber(r.holdCancelCount), options: { align: 'center', color: COLORS.textMuted, fill: { color: bg } } },
        { text: `${r.completionRate.toFixed(0)}%`, options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
        { text: `${r.onTimeSlaRate.toFixed(1)}%`, options: { align: 'center', bold: true, color: slaColor, fill: { color: bg } } },
        { text: delayCellText, options: { align: 'center', color: hasAnyDelay ? COLORS.rose : COLORS.textMuted, fill: { color: bg } } },
        { text: `${r.avgKpiYtd.toFixed(1)}`, options: { align: 'center', bold: true, color: kpiColor, fill: { color: bg } } },
      ];
    }),
  ];

  slide.addTable(tableRows, {
    x: MARGIN_X,
    y: 4.08,
    w: CONTENT_W,
    colW: [1.05, 0.72, 0.82, 0.85, 0.9, 1.0, 0.85, 1.05, 1.38, 2.05, 1.563],
    fontFace: FONT_BODY,
    fontSize: 9,
    border: { type: 'solid', pt: 0.5, color: COLORS.border },
    valign: 'middle',
    rowH: displayRows.length <= 4 ? 0.44 : 0.37,
  });

  const zeroNote =
    zeroSections.length > 0 && activeRows.length > 0
      ? `Section tanpa project pada periode ini: ${zeroSections.join(', ')}  ·  `
      : '';
  slide.addText(
    `${zeroNote}Delay SLA / Lewat = akumulasi hari kerja delay tahap SLA / hari kalender lewat target project aktif  ·  PIC dihitung per section utama.`,
    {
      x: MARGIN_X,
      y: 6.66,
      w: CONTENT_W,
      h: 0.28,
      fontFace: FONT_BODY,
      fontSize: 8.2,
      color: COLORS.textMuted,
      margin: 0,
    }
  );

  slide.addNotes(
    `Scorecard Antar Section untuk BOD (grafik & tabel menampilkan section aktif; section tanpa project dicatat di catatan kaki).\n` +
      rows
        .map(
          (r) =>
            `- ${r.section}: ${r.totalProjects} project (${r.completedCount} selesai, ${r.overdueCount} terlambat), PIC utama ${r.activePicCount}, Delay SLA ${r.activeDelayDays} hari / Lewat Target ${r.overdueTargetDays} hari, On-Time SLA ${r.onTimeSlaRate.toFixed(1)}%, Avg KPI ${r.avgKpiYtd.toFixed(1)}.`
        )
        .join('\n')
  );
}

function buildTeamWorkloadSlides(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  startPage: number,
  totalPages: number
): number {
  let currentPage = startPage;
  const pages = report.teamWorkloadPages;
  const highCount = report.teamWorkload.filter((r) => r.loadLevel === 'Tinggi').length;
  const normalCount = report.teamWorkload.filter((r) => r.loadLevel === 'Normal').length;
  const lightCount = report.teamWorkload.filter((r) => r.loadLevel === 'Ringan').length;

  pages.forEach((rows, pageIdx) => {
    const slide = pptx.addSlide();
    const pageSuffix = pages.length > 1 ? ` (${pageIdx + 1}/${pages.length})` : '';
    const takeaway =
      report.teamWorkload.length === 0
        ? 'Belum ada data beban kerja PIC aktif pada periode ini.'
        : `Total ${report.teamWorkload.length} PIC aktif: ${highCount} beban Tinggi, ${normalCount} Normal, ${lightCount} Ringan. Bobot aktif dihitung dari Heavy (×3), Medium (×2), Easy (×1).`;

    addSlideChrome(pptx, slide, report, {
      kicker: 'KAPASITAS & KINERJA TIM',
      title: `Matriks Beban Kerja & Skor KPI per PIC${pageSuffix}`,
      takeaway,
      pageNumber: currentPage,
      totalPages,
    });

    if (rows.length === 0) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: MARGIN_X,
        y: 1.5,
        w: CONTENT_W,
        h: 4.9,
        rectRadius: 0.08,
        fill: { color: COLORS.white },
        line: { color: COLORS.border, width: 0.75 },
      });
      slide.addText('Belum ada PIC yang memiliki project pada cakupan dan periode terpilih.', {
        x: MARGIN_X + 0.5,
        y: 3.4,
        w: CONTENT_W - 1,
        h: 0.6,
        fontFace: FONT_BODY,
        fontSize: 12,
        color: COLORS.textMuted,
        align: 'center',
      });
    } else {
      const tableRows: PptxGenJS.TableRow[] = [
        [
          { text: 'PIC / Nama', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
          { text: 'Section', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Total', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Aktif (H/M/E)', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Bobot', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Level Beban', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Selesai', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Telat', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'On-Time SLA', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          {
            text: `KPI ${report.periodFilter === 'FULL_YEAR' ? 'YTD' : report.periodFilter === 'CURRENT_MONTH' ? 'Bulan Ini' : report.periodFilter}`,
            options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' },
          },
        ],
        ...rows.map((r: TeamWorkloadRow, idx): PptxGenJS.TableRow => {
          const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
          const loadStyle = loadLevelStyle(r.loadLevel);
          const slaColor =
            r.onTimeRate >= 85 ? COLORS.emerald : r.onTimeRate >= 70 ? COLORS.amber : COLORS.rose;
          const kpiColor =
            r.kpiYtd >= 80 ? COLORS.emerald : r.kpiYtd >= 65 ? COLORS.amber : COLORS.rose;
          return [
            {
              text: truncateText(formatPicDisplayLabel(r.fullName, r.picKey), 26),
              options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } },
            },
            { text: r.section, options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } } },
            { text: `${r.totalProjects}`, options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
            {
              text: `${r.activeCount} (${r.activeHeavy}/${r.activeMedium}/${r.activeEasy})`,
              options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } },
            },
            { text: `${r.weightedActiveLoad}`, options: { align: 'center', bold: true, color: COLORS.brandRedDark, fill: { color: bg } } },
            {
              text: r.loadLevel,
              options: {
                align: 'center',
                bold: true,
                color: loadStyle.color,
                fill: { color: loadStyle.fill },
              },
            },
            { text: `${r.completedCount}`, options: { align: 'center', color: COLORS.emerald, fill: { color: bg } } },
            {
              text: `${r.overdueCount}`,
              options: {
                align: 'center',
                bold: r.overdueCount > 0,
                color: r.overdueCount > 0 ? COLORS.rose : COLORS.textMuted,
                fill: { color: r.overdueCount > 0 ? COLORS.roseBg : bg },
              },
            },
            { text: `${r.onTimeRate.toFixed(1)}%`, options: { align: 'center', bold: true, color: slaColor, fill: { color: bg } } },
            { text: `${r.kpiYtd.toFixed(1)}`, options: { align: 'center', bold: true, color: kpiColor, fill: { color: bg } } },
          ];
        }),
      ];

      slide.addTable(tableRows, {
        x: MARGIN_X,
        y: 1.48,
        w: CONTENT_W,
        colW: [2.5, 0.9, 0.75, 1.5, 0.85, 1.18, 0.85, 0.8, 1.45, 1.453],
        fontFace: FONT_BODY,
        fontSize: 8.8,
        border: { type: 'solid', pt: 0.5, color: COLORS.border },
        valign: 'middle',
        rowH: 0.43,
      });

      // Footnote legend (explains multi-PIC collaboration counting vs unique department totals)
      slide.addText(
        'Keterangan: Project kolaborasi multi-PIC dihitung pada setiap PIC terlibat · H/M/E = Heavy/Medium/Easy aktif · Beban Tinggi ≥ 10 atau Telat ≥ 2 · Target SLA ≥ 85% · KPI ≥ 80.0.',
        {
          x: MARGIN_X,
          y: 6.66,
          w: CONTENT_W,
          h: 0.28,
          fontFace: FONT_BODY,
          fontSize: 8.1,
          color: COLORS.textMuted,
          margin: 0,
        }
      );
    }

    slide.addNotes(
      `Matriks Beban Kerja Tim${pageSuffix}:\n` +
        rows
          .map(
            (r) =>
              `- ${r.fullName} (${r.section}): ${r.activeCount} aktif (bobot ${r.weightedActiveLoad}, level ${r.loadLevel}), ${r.overdueCount} terlambat, SLA ${r.onTimeRate.toFixed(1)}%, KPI ${r.kpiYtd.toFixed(1)}.`
          )
          .join('\n')
    );
    currentPage += 1;
  });

  return currentPage;
}

function buildPicProjectSlides(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  startPage: number,
  totalPages: number
): number {
  let currentPage = startPage;
  const pages = report.picProjectPages;

  pages.forEach((rows, pageIdx) => {
    const slide = pptx.addSlide();
    const pageSuffix = pages.length > 1 ? ` (${pageIdx + 1}/${pages.length})` : '';
    const takeaway =
      report.picProjectRows.length === 0
        ? 'Belum ada project yang ditugaskan pada periode ini.'
        : report.picProjectRows.length < report.stats.totalProjects
        ? `Menampilkan ${report.picProjectRows.length} project prioritas (seluruh ${report.stats.overdueProjects + report.stats.ongoingProjects} project aktif/terlambat + sorotan selesai terbaru) dari total ${report.stats.totalProjects} project.`
        : `Menampilkan ${report.picProjectRows.length} project (${report.stats.overdueProjects} terlambat, ${report.stats.ongoingProjects} berjalan, ${report.stats.completedProjects} selesai) diurutkan berdasarkan prioritas penanganan.`;

    addSlideChrome(pptx, slide, report, {
      kicker: 'DAFTAR PROJECT PRIBADI',
      title: `Rincian Progres & Tahap SLA Project${pageSuffix}`,
      takeaway,
      pageNumber: currentPage,
      totalPages,
    });

    if (rows.length === 0) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: MARGIN_X,
        y: 1.5,
        w: CONTENT_W,
        h: 4.9,
        rectRadius: 0.08,
        fill: { color: COLORS.white },
        line: { color: COLORS.border, width: 0.75 },
      });
      slide.addText('Belum ada project tercatat untuk PIC ini pada filter periode terpilih.', {
        x: MARGIN_X + 0.5,
        y: 3.4,
        w: CONTENT_W - 1,
        h: 0.6,
        fontFace: FONT_BODY,
        fontSize: 12,
        color: COLORS.textMuted,
        align: 'center',
      });
    } else {
      const tableRows: PptxGenJS.TableRow[] = [
        [
          { text: 'Kode Project', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
          { text: 'Nama Project', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
          { text: 'Kat.', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Tahap SLA Aktif', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
          { text: 'Progres', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Target', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Status', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Catatan / Kendala', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
        ],
        ...rows.map((p: PicProjectDetailRow, idx): PptxGenJS.TableRow => {
          const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
          const st = statusStyle(p.effectiveStatus);
          return [
            {
              text: truncateText(p.kodeProject, 22),
              options: { bold: true, fontSize: 8, color: COLORS.brandRedDark, fill: { color: bg } },
            },
            { text: truncateText(p.namaProject, 34), options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
            {
              text: p.kategori,
              options: {
                align: 'center',
                bold: true,
                color: complexityStyle(p.kategori).color,
                fill: { color: complexityStyle(p.kategori).fill },
              },
            },
            { text: truncateText(p.activeStageLabel, 28), options: { color: COLORS.textSecondary, fill: { color: bg } } },
            {
              text: `${p.progress}% (${p.completedSteps}/${p.totalSteps})`,
              options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } },
            },
            { text: truncateText(p.targetDate, 12), options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } } },
            {
              text: st.label,
              options: {
                align: 'center',
                bold: true,
                color: st.color,
                fill: { color: st.fill },
              },
            },
            {
              text: truncateText(p.notes || (p.delayDays > 0 ? `Delay ${p.delayDays} hari kerja` : 'Sesuai rencana'), 26),
              options: { color: COLORS.textSecondary, fill: { color: bg } },
            },
          ];
        }),
      ];

      slide.addTable(tableRows, {
        x: MARGIN_X,
        y: 1.48,
        w: CONTENT_W,
        colW: [1.65, 2.45, 0.75, 2.08, 1.12, 1.05, 1.03, 2.103],
        fontFace: FONT_BODY,
        fontSize: 8.3,
        border: { type: 'solid', pt: 0.5, color: COLORS.border },
        valign: 'middle',
        rowH: 0.52,
      });
    }

    slide.addNotes(
      `Daftar Rinci Project Pribadi${pageSuffix}:\n` +
        rows
          .map(
            (p) =>
              `- [${p.kodeProject}] ${p.namaProject}: ${p.effectiveStatus}, progres ${p.progress}%, tahap ${p.activeStageLabel}, target ${p.targetDate}.`
          )
          .join('\n')
    );
    currentPage += 1;
  });

  return currentPage;
}

function buildWatchlistRiskSlides(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  startPage: number,
  totalPages: number
): number {
  let currentPage = startPage;
  const pages = report.watchlistPages;
  const { counts, scheduleCreep } = report.watchlist;

  pages.forEach((items, pageIdx) => {
    const slide = pptx.addSlide();
    const pageSuffix = pages.length > 1 ? ` (${pageIdx + 1}/${pages.length})` : '';
    const capNote =
      report.watchlistOmittedCount > 0
        ? ` Menampilkan Top ${report.watchlistDisplayedCount} risiko paling kritis.`
        : '';
    const takeaway =
      counts.all === 0
        ? 'Tidak ada project aktif berisiko tinggi (0 terlambat, 0 jatuh tempo ≤14 hari, 0 extend aktif) pada periode ini.'
        : `Total ${counts.all} project aktif perlu perhatian: ${counts.overdue} terlambat, ${counts.dueSoon} jatuh tempo ≤14 hari, ${counts.extended} extend aktif (rata-rata geser ${report.periodFilter === 'FULL_YEAR' ? 'YTD' : report.periodFilter === 'CURRENT_MONTH' ? 'Bulan Ini' : report.periodFilter} +${scheduleCreep.avgShiftDays} hari).${capNote}`;

    const titleMap = {
      BOD: `Eskalasi Risiko & Project Kritis Lintas R&D${pageSuffix}`,
      SECTION: `Watchlist Risiko & Keterlambatan Section ${report.sectionScope}${pageSuffix}`,
      PIC: `Project Berisiko & Kendala Jadwal Pribadi${pageSuffix}`,
    };

    addSlideChrome(pptx, slide, report, {
      kicker: 'WATCHLIST RISIKO & JADWAL',
      title: titleMap[report.hierarchyLevel],
      takeaway,
      pageNumber: currentPage,
      totalPages,
    });

    const isFirstPage = pageIdx === 0;

    // Top compact risk summary strip (shown ONLY on page 1 so continuation pages hold up to 11 rows cleanly)
    if (isFirstPage) {
      const stripGap = 0.2;
      const stripW = (CONTENT_W - stripGap * 3) / 4;
      const riskCards = [
        { label: 'Terlambat (Overdue)', val: counts.overdue, color: counts.overdue > 0 ? COLORS.rose : COLORS.emerald, bg: counts.overdue > 0 ? COLORS.roseBg : COLORS.white },
        { label: 'Jatuh Tempo ≤ 14 Hari', val: counts.dueSoon, color: counts.dueSoon > 0 ? COLORS.amber : COLORS.textPrimary, bg: counts.dueSoon > 0 ? COLORS.amberBg : COLORS.white },
        { label: 'Extend Aktif', val: counts.extended, color: counts.extended > 0 ? COLORS.brandGoldDark : COLORS.textPrimary, bg: counts.extended > 0 ? COLORS.brandGoldSoft : COLORS.white },
        { label: 'Tanpa Target / PIC', val: counts.unassignedOrNoTarget, color: COLORS.textSecondary, bg: COLORS.white },
      ];

      riskCards.forEach((rc, i) => {
        const rx = MARGIN_X + i * (stripW + stripGap);
        slide.addShape(pptx.ShapeType.roundRect, {
          x: rx,
          y: 1.44,
          w: stripW,
          h: 0.7,
          rectRadius: 0.06,
          fill: { color: rc.bg },
          line: { color: COLORS.border, width: 0.75 },
        });
        slide.addText(rc.label, {
          x: rx + 0.14,
          y: 1.51,
          w: stripW - 0.9,
          h: 0.26,
          fontFace: FONT_BODY,
          fontSize: 8.5,
          bold: true,
          color: COLORS.textSecondary,
          valign: 'middle',
          margin: 0,
        });
        slide.addText(`${rc.val}`, {
          x: rx + stripW - 0.95,
          y: 1.49,
          w: 0.8,
          h: 0.56,
          fontFace: FONT_HEADING,
          fontSize: 20,
          bold: true,
          color: rc.color,
          align: 'right',
          valign: 'middle',
          margin: 0,
        });
        slide.addText('project aktif', {
          x: rx + 0.14,
          y: 1.81,
          w: stripW - 1.0,
          h: 0.22,
          fontFace: FONT_BODY,
          fontSize: 8,
          color: COLORS.textMuted,
          margin: 0,
        });
      });
    }

    if (items.length === 0) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: MARGIN_X,
        y: 2.32,
        w: CONTENT_W,
        h: 4.35,
        rectRadius: 0.08,
        fill: { color: COLORS.emeraldBg },
        line: { color: 'A7F3D0', width: 0.75 },
      });
      slide.addText('Seluruh project berada dalam kondisi jadwal aman dan terkendali.', {
        x: MARGIN_X + 0.5,
        y: 4.15,
        w: CONTENT_W - 1,
        h: 0.6,
        fontFace: FONT_HEADING,
        fontSize: 14,
        bold: true,
        color: COLORS.emerald,
        align: 'center',
      });
    } else {
      const tableRows: PptxGenJS.TableRow[] = [
        [
          { text: 'Kode Project', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
          { text: 'Nama Project', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
          { text: 'Sec / PIC', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Risiko Utama', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Tahap SLA Aktif', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
          { text: 'Target', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
          { text: 'Prog.', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
        ],
        ...items.map((item: WatchlistItem, idx): PptxGenJS.TableRow => {
          const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
          const risk = watchlistCategoryLabel(item);
          const stageTxt =
            item.activeStage.stageNumber > 0
              ? `T${item.activeStage.stageNumber}: ${item.activeStage.stageName}`
              : item.activeStage.stageName ||
                ((item.project.progress || 0) >= 100 ? 'Semua Tahap Selesai' : 'Belum dimulai');
          return [
            {
              text: truncateText(item.project.kodeProject || '-', 22),
              options: { bold: true, fontSize: 8, color: COLORS.brandRedDark, fill: { color: bg } },
            },
            { text: truncateText(item.project.namaProject || '-', 36), options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
            {
              text: `${item.project.section} · ${truncateText(item.project.pic || 'TBD', 13)}`,
              options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } },
            },
            {
              text: risk.label,
              options: {
                align: 'center',
                bold: true,
                color: risk.color,
                fill: { color: risk.fill },
              },
            },
            { text: truncateText(stageTxt, 30), options: { color: COLORS.textSecondary, fill: { color: bg } } },
            {
              text: truncateText(item.project.targetPenyelesaian || item.project.targetNote || 'TBD', 12),
              options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } },
            },
            {
              text: `${item.project.progress || 0}%`,
              options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } },
            },
          ];
        }),
      ];

      slide.addTable(tableRows, {
        x: MARGIN_X,
        y: isFirstPage ? 2.3 : 1.48,
        w: CONTENT_W,
        colW: [1.68, 2.68, 1.45, 1.85, 2.62, 1.15, 0.803],
        fontFace: FONT_BODY,
        fontSize: 8.2,
        border: { type: 'solid', pt: 0.5, color: COLORS.border },
        valign: 'middle',
        rowH: isFirstPage ? 0.45 : 0.41,
      });

      const overlapNote =
        counts.extended > 0
          ? 'Irisan Extend: project Extend yang juga Terlambat/Jatuh Tempo dilabeli sesuai kategori prioritas tertingginya.'
          : '';
      const omittedNote =
        report.watchlistOmittedCount > 0 && pageIdx === pages.length - 1
          ? `Menampilkan Top ${report.watchlistDisplayedCount} dari ${counts.all} project berisiko (${report.watchlistOmittedCount} lainnya tersedia pada mode Lengkap / Projects Hub).`
          : '';
      const footnoteText = [omittedNote, overlapNote].filter(Boolean).join('  ·  ');

      if (footnoteText) {
        slide.addText(footnoteText, {
          x: MARGIN_X,
          y: 6.68,
          w: CONTENT_W,
          h: 0.26,
          fontFace: FONT_BODY,
          fontSize: 8,
          italic: true,
          color: COLORS.textMuted,
          margin: 0,
        });
      }
    }

    slide.addNotes(
      `Watchlist Risiko${pageSuffix} (${counts.all} total project berisiko, ditampilkan ${report.watchlistDisplayedCount}):\n` +
        items
          .map(
            (i) =>
              `- [${i.project.kodeProject}] ${i.project.namaProject} (${i.project.section}/${i.project.pic}): ${watchlistCategoryLabel(i).label}, tahap T${i.activeStage.stageNumber} ${i.activeStage.stageName}.`
          )
          .join('\n')
    );
    currentPage += 1;
  });

  return currentPage;
}

function buildKpiTrendGovernanceSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  const modeText = report.kpiTrendMode === 'cumulative' ? 'Kumulatif' : 'Bulanan';
  const scoreDelta = Number((report.trendSeries.latestScore - 80).toFixed(1));
  const weakest = report.kpiAudit.weakestComponents[0];
  const refMonthId = toIndonesianShortMonth(report.kpiAudit.referenceMonthName);
  const isZeroProjectEmpty =
    report.stats.totalProjects === 0 && report.trendSeries.latestScore === 0;
  const hasIncompleteKpiInputs =
    report.stats.totalProjects > 0 &&
    (report.kpiAudit.missingBenefitCount > 0 ||
      report.kpiAudit.missingSensoricCount > 0 ||
      report.kpiAudit.missingSupportEmployees.length > 0);

  const isWeakestDrivenByUnfilled =
    Boolean(weakest) &&
    ((weakest.key === 'benefit' && report.kpiAudit.missingBenefitCount > 0) ||
      (weakest.key === 'sensoric' && report.kpiAudit.missingSensoricCount > 0) ||
      (weakest.category === 'Support' && report.kpiAudit.missingSupportEmployees.length > 0));

  const takeaway = isZeroProjectEmpty
    ? 'Belum ada project maupun pencatatan skor KPI pada periode dan cakupan filter ini.'
    : hasIncompleteKpiInputs && isWeakestDrivenByUnfilled
    ? `Skor KPI ${modeText} terkini: ${report.trendSeries.latestScore.toFixed(1)} — Skor Parsial (belum termasuk review Benefit, Sensorik & Data Pendukung ${refMonthId}). Prioritas utama: percepatan penutupan input review KPI.`
    : `Skor KPI ${modeText} terkini: ${report.trendSeries.latestScore.toFixed(1)}${hasIncompleteKpiInputs ? ' (parsial)' : ''} (${scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta} vs target 80.0).` +
      (weakest ? ` Fokus perbaikan utama: ${weakest.label} (${weakest.avgAch}%).` : '');

  addSlideChrome(pptx, slide, report, {
    kicker: 'TREN KINERJA & TATA KELOLA KPI',
    title: `Tren Pencapaian KPI (${modeText}) & Audit Kelengkapan`,
    takeaway,
    pageNumber,
    totalPages,
  });

  // Left: Native Combo Line Chart (Actual KPI shows values; Dashed Target 80.0 hides redundant labels)
  const leftW = 7.45;
  const panelY = 1.44;
  const panelH = 5.44;

  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: panelY,
    w: leftW,
    h: panelH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText(`Grafik Tren KPI ${modeText} vs Target Ideal (80.0)`, {
    x: MARGIN_X + 0.18,
    y: panelY + 0.15,
    w: leftW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 11.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });
  slide.addText(
    `Rentang evaluasi: ${report.periodRangeText} · ${report.activePICs.length} PIC aktif` +
      (hasIncompleteKpiInputs ? ' · Skor Parsial (belum termasuk review Benefit, Sensorik & Support)' : ''),
    {
      x: MARGIN_X + 0.18,
      y: panelY + 0.41,
      w: leftW - 0.36,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 8.3,
      color: hasIncompleteKpiInputs ? COLORS.amber : COLORS.textMuted,
      margin: 0,
    }
  );

  const validPoints = report.trendSeries.points.filter((p) => p.score !== null);
  if (!isZeroProjectEmpty && validPoints.length > 0) {
    const labels = validPoints.map((p) => toIndonesianShortMonth(p.name));
    const actualVals = validPoints.map((p) => Number(p.score ?? 0));
    const idealVals = validPoints.map((p) => p.ideal);

    const comboSeries: PptxGenJS.IChartMulti[] = [
      {
        type: pptx.ChartType.line,
        data: [{ name: `Skor KPI ${modeText}`, labels, values: actualVals }],
        options: {
          showValue: true,
          dataLabelFontSize: 8,
          dataLabelColor: COLORS.textPrimary,
          lineSmooth: false,
          lineSize: 2.5,
          chartColors: [COLORS.brandRed],
        },
      },
      {
        type: pptx.ChartType.line,
        data: [{ name: 'Target Ideal (80.0)', labels, values: idealVals }],
        options: {
          showValue: false,
          lineSmooth: false,
          lineDash: 'dash',
          lineSize: 1.75,
          chartColors: [COLORS.slate],
        },
      },
    ];
    const comboChartOpts: PptxGenJS.IChartOpts = {
      x: MARGIN_X + 0.16,
      y: panelY + 0.7,
      w: leftW - 0.32,
      h: panelH - 0.9,
      valAxisMinVal: 0,
      valAxisMaxVal: 100,
      valAxisMajorUnit: 20,
      showLegend: true,
      legendPos: 't',
      legendFontSize: 9,
      catAxisLabelFontSize: 9,
      valAxisLabelFontSize: 8.5,
    };
    slide.addChart(comboSeries, undefined as unknown as [], comboChartOpts);
  } else {
    slide.addText('Belum ada data project atau skor KPI yang tercatat pada rentang periode ini.', {
      x: MARGIN_X + 0.4,
      y: panelY + 2.3,
      w: leftW - 0.8,
      h: 0.6,
      fontFace: FONT_BODY,
      fontSize: 11,
      color: COLORS.textMuted,
      align: 'center',
    });
  }

  // Right: Weakest Components + Governance Audit Card
  const rightX = MARGIN_X + leftW + 0.25;
  const rightW = CONTENT_W - leftW - 0.25;

  slide.addShape(pptx.ShapeType.roundRect, {
    x: rightX,
    y: panelY,
    w: rightW,
    h: 2.92,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Fokus Perbaikan Komponen KPI', {
    x: rightX + 0.18,
    y: panelY + 0.15,
    w: rightW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 11.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  if (!isZeroProjectEmpty && report.kpiAudit.weakestComponents.length > 0) {
    const compRows: PptxGenJS.TableRow[] = [
      [
        { text: 'Komponen KPI', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
        { text: 'Kat.', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
        { text: 'Capaian', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      ],
      ...report.kpiAudit.weakestComponents.slice(0, 5).map((comp, idx): PptxGenJS.TableRow => {
        const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
        const color =
          comp.avgAch >= 80 ? COLORS.emerald : comp.avgAch >= 50 ? COLORS.amber : COLORS.rose;
        const localizedLabel = comp.label.replace(
          `(${report.kpiAudit.referenceMonthName})`,
          `(${refMonthId})`
        );
        return [
          { text: truncateText(localizedLabel, 24), options: { color: COLORS.textPrimary, fill: { color: bg } } },
          { text: comp.category, options: { align: 'center', color: COLORS.textMuted, fill: { color: bg } } },
          { text: `${comp.avgAch}%`, options: { align: 'center', bold: true, color, fill: { color: bg } } },
        ];
      }),
    ];

    slide.addTable(compRows, {
      x: rightX + 0.16,
      y: panelY + 0.48,
      w: rightW - 0.32,
      colW: [rightW - 0.32 - 1.68, 0.88, 0.8],
      fontFace: FONT_BODY,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLORS.border },
      valign: 'middle',
      rowH: 0.36,
    });
  } else {
    slide.addText('Belum ada komponen penilaian KPI untuk dievaluasi pada periode ini.', {
      x: rightX + 0.25,
      y: panelY + 1.35,
      w: rightW - 0.5,
      h: 0.6,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      color: COLORS.textMuted,
      align: 'center',
      valign: 'middle',
    });
  }

  // Right Bottom: Visual KPI Gap Anatomy & Readiness Infographic (100% native editable)
  const auditY = panelY + 3.06;
  const auditH = panelH - 3.06;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: rightX,
    y: auditY,
    w: rightW,
    h: auditH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  renderKpiGapAnatomyInfographic(pptx, slide, report.kpiGapAnatomy, {
    x: rightX + 0.18,
    y: auditY + 0.14,
    w: rightW - 0.36,
    h: auditH - 0.24,
    density: 'boardroom',
  });

  slide.addNotes(
    `Tren KPI (${modeText}) & Audit Kelengkapan:\n` +
      `- Skor KPI terakhir: ${report.trendSeries.latestScore.toFixed(1)} (target 80.0)${hasIncompleteKpiInputs ? ' [skor sementara karena review/data pendukung belum lengkap]' : ''}.\n` +
      `- Komponen terlemah: ${report.kpiAudit.weakestComponents.slice(0, 3).map((c) => `${c.label} (${c.avgAch}%)`).join(', ') || '-'}.\n` +
      `- Audit kelengkapan: ${report.kpiAudit.missingBenefitCount} project kurang Benefit, ${report.kpiAudit.missingSensoricCount} kurang Sensorik, ${report.kpiAudit.missingSupportEmployees.length} PIC kurang data pendukung ${refMonthId}.\n` +
      `- Catatan teknis: Grafik garis di sisi kiri adalah grafik native PowerPoint yang datanya dapat diedit langsung.`
  );
}

function buildBottleneckPortfolioSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  const topStage = report.topBottlenecks[0];
  const topDelayStage = [...report.topBottlenecks]
    .filter((b) => b.avgDelayWorkingDays > 0)
    .sort((a, b) => b.avgDelayWorkingDays - a.avgDelayWorkingDays || b.delayedOccurrences - a.delayedOccurrences)[0];
  const queueHotspotPhase = report.slaFourPhases.find((p) => p.isHotspot);
  const topReq = report.portfolioMix.topRequesters[0];

  const queueAndDelaySplit =
    queueHotspotPhase &&
    topDelayStage &&
    queueHotspotPhase.activeQueueCount > 0 &&
    !queueHotspotPhase.stageNumbers.includes(topDelayStage.stageNumber);

  const takeaway = queueAndDelaySplit
    ? `Hotspot volume antrean di Fase ${queueHotspotPhase.stageRange} (${queueHotspotPhase.activeQueueCount} antrean), sedangkan delay tertinggi di Tahap ${topDelayStage.stageNumber} (${topDelayStage.stageName}, +${topDelayStage.avgDelayWorkingDays} hari). Portofolio: ${report.portfolioMix.mainPct}% Main vs ${report.portfolioMix.additionalPct}% Additional.`
    : topStage
    ? topStage.avgDelayWorkingDays > 0
      ? `Hambatan terbesar ada di Tahap ${topStage.stageNumber} (${topStage.stageName}): ${topStage.activeWaitingCount} antrean aktif & rata-rata delay ${topStage.avgDelayWorkingDays} hari kerja. Portofolio: ${report.portfolioMix.mainPct}% Main vs ${report.portfolioMix.additionalPct}% Additional.`
      : `Antrean aktif terbanyak ada di Tahap ${topStage.stageNumber} (${topStage.stageName}) sebanyak ${topStage.activeWaitingCount} project (belum ada catatan delay tahap). Portofolio: ${report.portfolioMix.mainPct}% Main vs ${report.portfolioMix.additionalPct}% Additional.`
    : `Tidak ditemukan penumpukan bottleneck tahap SLA signifikan. Portofolio terdiri dari ${report.portfolioMix.mainPct}% Main (${report.portfolioMix.mainCount}) dan ${report.portfolioMix.additionalPct}% Additional (${report.portfolioMix.additionalCount}).`;

  addSlideChrome(pptx, slide, report, {
    kicker: 'ANALISA PROSES & PORTOFOLIO',
    title: 'Bottleneck 14 Tahap SLA, Portofolio & Top Requester',
    takeaway,
    pageNumber,
    totalPages,
  });

  const panelY = 1.44;
  const panelH = 5.44;
  const leftW = 7.05;
  const rightX = MARGIN_X + leftW + 0.25;
  const rightW = CONTENT_W - leftW - 0.25;

  // Left: Single-unit Bar Chart (Active Waiting Projects) + Clean Detail Table (Wait vs Delay)
  // Avoids mixing Project Count & Delay Working Days on the same linear axis
  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: panelY,
    w: leftW,
    h: panelH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Peta Alur 4 Fase SLA & Detail Top 5 Hambatan', {
    x: MARGIN_X + 0.18,
    y: panelY + 0.14,
    w: leftW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 11.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });
  slide.addText('Merah = Hotspot Volume Antrean · Kuning = Durasi Delay Tertinggi · Tabel merinci Top 5 tahap', {
    x: MARGIN_X + 0.18,
    y: panelY + 0.4,
    w: leftW - 0.36,
    h: 0.2,
    fontFace: FONT_BODY,
    fontSize: 8.3,
    color: COLORS.textMuted,
    margin: 0,
  });

  // 4-Phase End-to-End SLA Pipeline Infographic (100% native editable shapes)
  renderSlaFourPhaseInfographic(pptx, slide, report.slaFourPhases, {
    x: MARGIN_X + 0.18,
    y: panelY + 0.72,
    w: leftW - 0.36,
    h: 1.18,
    theme: 'light',
    density: 'boardroom',
  });

  if (report.topBottlenecks.length > 0) {
    const topFive = report.topBottlenecks.slice(0, 5);

    // Compact Bottleneck Detail Table directly below the 4-phase process map
    const bnRows: PptxGenJS.TableRow[] = [
      [
        { text: 'Tahap SLA', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
        { text: 'Antrean', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
        { text: 'Kejadian Delay', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
        { text: 'Avg Delay', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      ],
      ...topFive.map((b, idx): PptxGenJS.TableRow => {
        const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
        return [
          {
            text: `T${b.stageNumber}. ${truncateText(b.stageName, 34)}`,
            options: { bold: idx === 0, color: COLORS.textPrimary, fill: { color: bg } },
          },
          {
            text: `${b.activeWaitingCount} proj`,
            options: {
              align: 'center',
              bold: b.activeWaitingCount > 0,
              color: b.activeWaitingCount > 0 ? COLORS.brandRed : COLORS.textMuted,
              fill: { color: bg },
            },
          },
          {
            text: `${b.delayedOccurrences}x`,
            options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } },
          },
          {
            text: `${b.avgDelayWorkingDays} hari`,
            options: {
              align: 'center',
              bold: b.avgDelayWorkingDays > 0,
              color: b.avgDelayWorkingDays > 10 ? COLORS.rose : COLORS.amber,
              fill: { color: bg },
            },
          },
        ];
      }),
    ];

    slide.addTable(bnRows, {
      x: MARGIN_X + 0.18,
      y: panelY + 2.12,
      w: leftW - 0.36,
      colW: [leftW - 0.36 - 2.95, 0.9, 1.15, 0.9],
      fontFace: FONT_BODY,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLORS.border },
      valign: 'middle',
      rowH: 0.45,
    });
  } else {
    slide.addText('Belum ada antrean aktif atau riwayat keterlambatan tahap SLA pada periode ini.', {
      x: MARGIN_X + 0.4,
      y: panelY + 2.9,
      w: leftW - 0.8,
      h: 0.6,
      fontFace: FONT_BODY,
      fontSize: 11,
      color: COLORS.textMuted,
      align: 'center',
    });
  }

  // Right Top: Main vs Additional Split
  slide.addShape(pptx.ShapeType.roundRect, {
    x: rightX,
    y: panelY,
    w: rightW,
    h: 1.62,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Komposisi Portofolio (Main vs Additional)', {
    x: rightX + 0.18,
    y: panelY + 0.14,
    w: rightW - 0.36,
    h: 0.25,
    fontFace: FONT_HEADING,
    fontSize: 11,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  const halfW = (rightW - 0.5) / 2;
  [
    {
      label: 'MAIN PROJECT',
      val: `${report.portfolioMix.mainCount}`,
      pct: `${report.portfolioMix.mainPct}% dari total`,
      x: rightX + 0.18,
      color: COLORS.brandRed,
      bg: COLORS.brandRedSoft,
    },
    {
      label: 'ADDITIONAL PROJECT',
      val: `${report.portfolioMix.additionalCount}`,
      pct: `${report.portfolioMix.additionalPct}% dari total`,
      x: rightX + 0.32 + halfW,
      color: COLORS.brandGoldDark,
      bg: COLORS.brandGoldSoft,
    },
  ].forEach((box) => {
    slide.addShape(pptx.ShapeType.roundRect, {
      x: box.x,
      y: panelY + 0.48,
      w: halfW,
      h: 0.96,
      rectRadius: 0.06,
      fill: { color: box.bg },
      line: { color: COLORS.border, width: 0.5 },
    });
    slide.addText(box.label, {
      x: box.x + 0.12,
      y: panelY + 0.56,
      w: halfW - 0.24,
      h: 0.2,
      fontFace: FONT_BODY,
      fontSize: 8,
      bold: true,
      color: COLORS.textSecondary,
      margin: 0,
    });
    slide.addText(box.val, {
      x: box.x + 0.12,
      y: panelY + 0.78,
      w: halfW - 0.24,
      h: 0.34,
      fontFace: FONT_HEADING,
      fontSize: 18,
      bold: true,
      color: box.color,
      margin: 0,
    });
    slide.addText(box.pct, {
      x: box.x + 0.12,
      y: panelY + 1.15,
      w: halfW - 0.24,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 8,
      color: COLORS.textSecondary,
      margin: 0,
    });
  });

  // Right Bottom: Top 5 Requesters Table (generous bottom breathing room inside card)
  const reqY = panelY + 1.8;
  const reqH = panelH - 1.8;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: rightX,
    y: reqY,
    w: rightW,
    h: reqH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Top 5 Unit Peminta (Requester)', {
    x: rightX + 0.18,
    y: reqY + 0.14,
    w: rightW - 0.36,
    h: 0.25,
    fontFace: FONT_HEADING,
    fontSize: 11,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  if (report.portfolioMix.topRequesters.length > 0) {
    const reqRows: PptxGenJS.TableRow[] = [
      [
        { text: 'Requester', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
        { text: 'Total', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
        { text: 'Aktif', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
        { text: 'Selesai', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
        { text: 'Porsi', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      ],
      ...report.portfolioMix.topRequesters.slice(0, 5).map((rq, idx): PptxGenJS.TableRow => {
        const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
        return [
          { text: truncateText(rq.requester, 20), options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
          { text: `${rq.total}`, options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
          { text: `${rq.active}`, options: { align: 'center', color: COLORS.amber, fill: { color: bg } } },
          { text: `${rq.completed}`, options: { align: 'center', color: COLORS.emerald, fill: { color: bg } } },
          { text: `${rq.sharePct}%`, options: { align: 'center', color: COLORS.brandRedDark, fill: { color: bg } } },
        ];
      }),
    ];

    slide.addTable(reqRows, {
      x: rightX + 0.16,
      y: reqY + 0.5,
      w: rightW - 0.32,
      colW: [rightW - 0.32 - 2.52, 0.6, 0.58, 0.68, 0.66],
      fontFace: FONT_BODY,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLORS.border },
      valign: 'middle',
      rowH: 0.42,
    });
  } else {
    slide.addText('Belum ada data unit requester tercatat.', {
      x: rightX + 0.2,
      y: reqY + 1.4,
      w: rightW - 0.4,
      h: 0.5,
      fontFace: FONT_BODY,
      fontSize: 10,
      color: COLORS.textMuted,
      align: 'center',
    });
  }

  slide.addNotes(
    `Analisa Bottleneck & Portofolio:\n` +
      (topStage
        ? `- Bottleneck utama: Tahap ${topStage.stageNumber} (${topStage.stageName}) — ${topStage.activeWaitingCount} antrean aktif, rata-rata delay ${topStage.avgDelayWorkingDays} hari kerja.\n`
        : '- Tidak ada bottleneck signifikan.\n') +
      `- Portofolio: Main ${report.portfolioMix.mainCount} (${report.portfolioMix.mainPct}%) vs Additional ${report.portfolioMix.additionalCount} (${report.portfolioMix.additionalPct}%).\n` +
      (topReq ? `- Top requester: ${topReq.requester} (${topReq.total} project / ${topReq.sharePct}%).\n` : '') +
      `- Catatan tata letak: Panel kiri menampilkan infografis 4 Fase SLA dan tabel Top 5 Tahap Bottleneck, sedangkan panel kanan menampilkan komposisi Main vs Additional dan tabel Top Requester.`
  );
}

function buildActionPlanSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  const titleMap = {
    BOD: 'Keputusan Strategis & Tindak Lanjut untuk BOD',
    SECTION: `Rencana Mitigasi Section ${report.sectionScope} & Dukungan Manager`,
    PIC: 'Rencana Tindak Lanjut & Dukungan yang Dibutuhkan',
  };
  const takeawayMap = {
    BOD: 'Ringkasan poin eskalasi lintas departemen dan usulan keputusan strategis kepada Board of Directors.',
    SECTION: 'Prioritas perbaikan section, tata kelola KPI, dan poin dukungan yang diajukan ke Manager R&D.',
    PIC: 'Fokus penyelesaian project prioritas, peningkatan KPI pribadi, dan dukungan yang dibutuhkan dari Atasan.',
  };

  addSlideChrome(pptx, slide, report, {
    kicker: 'TINDAK LANJUT & KEPUTUSAN',
    title: titleMap[report.hierarchyLevel],
    takeaway: takeawayMap[report.hierarchyLevel],
    pageNumber,
    totalPages,
  });

  const colGap = 0.24;
  const colW = (CONTENT_W - colGap * 2) / 3;
  const colY = 1.48;
  const colH = 5.34;
  const headerColors = [COLORS.slateHeader, COLORS.brandRed, COLORS.emerald];

  report.actionPlanBlocks.slice(0, 3).forEach((block, idx) => {
    const cx = MARGIN_X + idx * (colW + colGap);
    const headerBg = headerColors[idx] || COLORS.slateHeader;

    slide.addShape(pptx.ShapeType.roundRect, {
      x: cx,
      y: colY,
      w: colW,
      h: colH,
      rectRadius: 0.08,
      fill: { color: COLORS.white },
      line: { color: COLORS.border, width: 0.75 },
    });

    // Clean top header bar inside card
    slide.addShape(pptx.ShapeType.rect, {
      x: cx,
      y: colY,
      w: colW,
      h: 0.52,
      fill: { color: headerBg },
      line: { type: 'none' },
    });

    slide.addText(block.title, {
      x: cx + 0.16,
      y: colY + 0.08,
      w: colW - 0.32,
      h: 0.36,
      fontFace: FONT_HEADING,
      fontSize: 10.5,
      bold: true,
      color: COLORS.white,
      valign: 'middle',
      margin: 0,
    });

    slide.addText(
      block.bullets.map((line) => ({
        text: line,
        options: { bullet: true, breakLine: true },
      })),
      {
        x: cx + 0.18,
        y: colY + 0.72,
        w: colW - 0.36,
        h: colH - 0.9,
        fontFace: FONT_BODY,
        fontSize: 10,
        color: COLORS.textPrimary,
        paraSpaceAfter: 12,
        valign: 'top',
        margin: 0,
      }
    );
  });

  slide.addNotes(
    `Slide Penutup — Tindak Lanjut & Keputusan (${report.meta.audienceLabel}):\n` +
      report.actionPlanBlocks
        .map((b) => `${b.title}:\n${b.bullets.map((x) => `  • ${x}`).join('\n')}`)
        .join('\n\n') +
      `\n\nCatatan: Seluruh poin tindak lanjut dapat disesuaikan langsung di PowerPoint sebelum rapat.`
  );
}

/**
 * Builds the complete editable PowerPoint presentation instance in memory.
 * Slide order is strictly derived from `getAvailableSlideSections(report.hierarchyLevel)`
 * so the exported `.pptx` always matches the Export Modal checklist 1:1.
 */
export function buildDashboardPptInstance(report: DashboardPptReportData): PptxGenJS {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333" x 7.5" (16:9 Widescreen)
  pptx.author = report.presenterName;
  pptx.company = 'PT Eka Bogainti (HokBen) — R&D Department';
  pptx.subject = `${report.meta.presentationTitle} (${report.scopeLabel})`;
  pptx.title = `${report.meta.presentationTitle} — ${report.periodRangeText}`;

  const totalPages = report.estimatedSlideCount;

  if (report.presentationStyle === 'keynote') {
    buildKeynoteDeckSlides(pptx, report, {
      addSectionScorecard: (pageNumber) => {
        buildSectionScorecardSlide(pptx, report, pageNumber, totalPages);
        return pageNumber + 1;
      },
      addPicProjects: (startPage) =>
        buildPicProjectSlides(pptx, report, startPage, totalPages),
      addWatchlistRisk: (startPage) =>
        buildWatchlistRiskSlides(pptx, report, startPage, totalPages),
      addTeamWorkload: (startPage) =>
        buildTeamWorkloadSlides(pptx, report, startPage, totalPages),
    });
    return pptx;
  }

  let currentPage = 1;

  // Slide 1: Cover Slide (always included)
  buildCoverSlide(pptx, report, totalPages);
  currentPage += 1;

  // Follow the exact module order shown in the Export Modal checklist
  const orderedModules = getAvailableSlideSections(report.hierarchyLevel);
  for (const mod of orderedModules) {
    if (!report.includedSections[mod.key]) continue;

    switch (mod.key) {
      case 'executiveSummary':
        buildExecutiveSummarySlide(pptx, report, currentPage, totalPages);
        currentPage += 1;
        break;
      case 'sectionScorecard':
        if (report.hierarchyLevel === 'BOD') {
          buildSectionScorecardSlide(pptx, report, currentPage, totalPages);
          currentPage += 1;
        }
        break;
      case 'picProjects':
        if (report.hierarchyLevel === 'PIC') {
          currentPage = buildPicProjectSlides(pptx, report, currentPage, totalPages);
        }
        break;
      case 'teamWorkload':
        if (report.hierarchyLevel !== 'PIC') {
          currentPage = buildTeamWorkloadSlides(pptx, report, currentPage, totalPages);
        }
        break;
      case 'watchlistRisk':
        currentPage = buildWatchlistRiskSlides(pptx, report, currentPage, totalPages);
        break;
      case 'kpiTrendGovernance':
        buildKpiTrendGovernanceSlide(pptx, report, currentPage, totalPages);
        currentPage += 1;
        break;
      case 'bottleneckPortfolio':
        buildBottleneckPortfolioSlide(pptx, report, currentPage, totalPages);
        currentPage += 1;
        break;
      case 'actionPlan':
        buildActionPlanSlide(pptx, report, currentPage, totalPages);
        currentPage += 1;
        break;
    }
  }

  return pptx;
}

export async function generateDashboardPptArrayBuffer(
  report: DashboardPptReportData
): Promise<ArrayBuffer> {
  const pptx = buildDashboardPptInstance(report);
  const output = await pptx.write({ outputType: 'arraybuffer' });
  if (output instanceof ArrayBuffer) {
    return output;
  }
  if (ArrayBuffer.isView(output)) {
    const copy = new Uint8Array(output.byteLength);
    copy.set(new Uint8Array(output.buffer, output.byteOffset, output.byteLength));
    return copy.buffer;
  }
  throw new Error('Gagal menghasilkan buffer file PowerPoint.');
}

export const PPTX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export async function generateDashboardPptBlob(
  report: DashboardPptReportData
): Promise<Blob> {
  const buffer = await generateDashboardPptArrayBuffer(report);
  return new Blob([buffer], { type: PPTX_MIME_TYPE });
}

/**
 * Generates and downloads an editable `.pptx` file in the browser with the
 * official PowerPoint MIME type so OS/browsers never misclassify it as `.zip`.
 * Returns the downloaded filename.
 */
export async function exportDashboardToPptx(
  report: DashboardPptReportData
): Promise<string> {
  const safeFileName = report.fileName.toLowerCase().endsWith('.pptx')
    ? report.fileName
    : `${report.fileName}.pptx`;
  const blob = await generateDashboardPptBlob(report);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.style.display = 'none';
  link.dataset.interception = 'off';
  link.href = url;
  link.download = safeFileName;
  link.type = PPTX_MIME_TYPE;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    URL.revokeObjectURL(url);
  }, 10_000);
  return safeFileName;
}
