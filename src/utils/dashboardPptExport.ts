import PptxGenJS from 'pptxgenjs';
import {
  DashboardPptReportData,
  PicProjectDetailRow,
} from './dashboardPptData';
import {
  SectionHealthRow,
  TeamWorkloadRow,
  WatchlistItem,
} from './dashboardAnalytics';

const FONT_HEADING = 'Calibri';
const FONT_BODY = 'Calibri';

const COLORS = {
  // Surfaces & neutrals
  bgDark: '0F172A',
  bgDarkPanel: '1E293B',
  bgCanvas: 'F8FAFC',
  white: 'FFFFFF',
  border: 'E2E8F0',
  borderSubtle: 'CBD5E1',
  textPrimary: '0F172A',
  textSecondary: '475569',
  textMuted: '64748B',
  textOnDark: 'F8FAFC',
  textOnDarkMuted: '94A3B8',

  // Brand & accents
  indigo: '4F46E5',
  indigoLight: 'EEF2FF',
  indigoBright: '818CF8',
  slateHeader: '1E293B',
  tableStripe: 'F8FAFC',

  // Semantic states
  emerald: '059669',
  emeraldBg: 'ECFDF5',
  amber: 'D97706',
  amberBg: 'FFFBEB',
  rose: 'E11D48',
  roseBg: 'FFF1F2',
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
    case 'overdue':
      return {
        label: `Terlambat (${item.daysUntilTarget !== null ? Math.abs(item.daysUntilTarget) : item.project.delayDays}h)`,
        color: COLORS.rose,
        fill: COLORS.roseBg,
      };
    case 'dueSoon':
      return {
        label: `Jatuh Tempo (${item.daysUntilTarget ?? 0}h lagi)`,
        color: COLORS.amber,
        fill: COLORS.amberBg,
      };
    case 'extended':
      return {
        label: `Extend (${item.extendCount || 1}x${item.shiftDays > 0 ? ` · +${item.shiftDays}h` : ''})`,
        color: COLORS.indigo,
        fill: COLORS.indigoLight,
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

  // Subtle top brand line
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.06,
    fill: { color: COLORS.indigo },
    line: { type: 'none' },
  });

  // Kicker + hierarchy context
  slide.addText(
    `${opts.kicker}  ·  ${report.meta.shortLabel}  ·  ${report.periodRangeText}`,
    {
      x: MARGIN_X,
      y: 0.2,
      w: CONTENT_W,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 9,
      bold: true,
      color: COLORS.indigo,
      margin: 0,
    }
  );

  // Slide title
  slide.addText(opts.title, {
    x: MARGIN_X,
    y: 0.43,
    w: CONTENT_W,
    h: 0.36,
    fontFace: FONT_HEADING,
    fontSize: 20,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  // Key takeaway bar (clean white surface, subtle hairline border)
  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: 0.85,
    w: CONTENT_W,
    h: 0.38,
    rectRadius: 0.06,
    fill: { color: COLORS.indigoLight },
    line: { color: 'C7D2FE', width: 0.75 },
  });
  slide.addText(`Inti Pesan: ${opts.takeaway}`, {
    x: MARGIN_X + 0.14,
    y: 0.88,
    w: CONTENT_W - 0.28,
    h: 0.32,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    bold: false,
    color: '312E81',
    valign: 'middle',
    margin: 0,
  });

  // Footer hairline & metadata
  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X,
    y: 7.04,
    w: CONTENT_W,
    h: 0,
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText(
    `R&D Synergy 2.0  ·  ${report.scopeLabel}  ·  ${report.scopeFilterLabel}`,
    {
      x: MARGIN_X,
      y: 7.1,
      w: 9.8,
      h: 0.25,
      fontFace: FONT_BODY,
      fontSize: 8,
      color: COLORS.textMuted,
      margin: 0,
    }
  );

  slide.addText(`Hal. ${opts.pageNumber} / ${opts.totalPages}`, {
    x: SLIDE_W - MARGIN_X - 1.6,
    y: 7.1,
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
    y: cfg.y + 0.13,
    w: cfg.w - 1.15,
    h: 0.22,
    fontFace: FONT_BODY,
    fontSize: 9,
    bold: true,
    color: COLORS.textMuted,
    margin: 0,
  });

  if (cfg.badgeText) {
    slide.addText(cfg.badgeText, {
      x: cfg.x + cfg.w - 1.15,
      y: cfg.y + 0.13,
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
    y: cfg.y + 0.39,
    w: cfg.w - 0.32,
    h: 0.42,
    fontFace: FONT_HEADING,
    fontSize: 23,
    bold: true,
    color: cfg.valueColor || COLORS.textPrimary,
    margin: 0,
  });

  slide.addText(cfg.subtext, {
    x: cfg.x + 0.16,
    y: cfg.y + cfg.h - 0.3,
    w: cfg.w - 0.32,
    h: 0.22,
    fontFace: FONT_BODY,
    fontSize: 8.5,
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

  // Subtle top accent band
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.1,
    fill: { color: COLORS.indigo },
    line: { type: 'none' },
  });

  // Decorative architectural right panel for Executive Snapshot
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 8.55,
    y: 0.72,
    w: 4.23,
    h: 6.06,
    rectRadius: 0.12,
    fill: { color: COLORS.bgDarkPanel },
    line: { color: '334155', width: 1 },
  });

  // Left: Brand & Hierarchy Context
  slide.addText('R&D SYNERGY 2.0  ·  DASHBOARD REPORT', {
    x: 0.65,
    y: 0.85,
    w: 7.4,
    h: 0.28,
    fontFace: FONT_BODY,
    fontSize: 10,
    bold: true,
    color: COLORS.indigoBright,
    charSpacing: 1.2,
    margin: 0,
  });

  slide.addText(report.meta.presentationTitle, {
    x: 0.65,
    y: 1.3,
    w: 7.45,
    h: 1.35,
    fontFace: FONT_HEADING,
    fontSize: 30,
    bold: true,
    color: COLORS.textOnDark,
    valign: 'top',
    margin: 0,
  });

  slide.addText(report.scopeLabel, {
    x: 0.65,
    y: 2.75,
    w: 7.4,
    h: 0.42,
    fontFace: FONT_HEADING,
    fontSize: 15,
    bold: true,
    color: 'C7D2FE',
    margin: 0,
  });

  slide.addText(
    `Periode: ${report.periodRangeText} (${report.periodLabel})  ·  Cakupan: ${report.scopeFilterLabel}`,
    {
      x: 0.65,
      y: 3.22,
      w: 7.4,
      h: 0.35,
      fontFace: FONT_BODY,
      fontSize: 11,
      color: COLORS.textOnDarkMuted,
      margin: 0,
    }
  );

  // Clean hairline divider
  slide.addShape(pptx.ShapeType.line, {
    x: 0.65,
    y: 3.92,
    w: 7.2,
    h: 0,
    line: { color: '334155', width: 1 },
  });

  // Presenter & Audience Metadata Table (clean 2x2 grid)
  const metaItems = [
    { label: 'AUDIENS PRESENTASI', val: report.meta.audienceLabel, x: 0.65, y: 4.18 },
    { label: 'DISUSUN OLEH', val: `${report.presenterName} (${report.presenterTitle})`, x: 0.65, y: 4.92 },
    { label: 'TANGGAL PEMBUATAN', val: report.generatedDateLabel, x: 0.65, y: 5.66 },
    { label: 'JUMLAH HALAMAN', val: `${totalPages} Slide (Editable PowerPoint)`, x: 4.3, y: 5.66 },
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
    y: 1.0,
    w: 3.6,
    h: 0.26,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    bold: true,
    color: COLORS.indigoBright,
    charSpacing: 1,
    margin: 0,
  });

  const coverMetrics = [
    {
      label: 'Total Project',
      value: `${report.stats.totalProjects}`,
      sub: `Main ${report.mainCount} · Additional ${report.additionalCount}`,
      accent: COLORS.textOnDark,
    },
    {
      label: 'Tingkat Penyelesaian',
      value: `${report.stats.completedPercentage}%`,
      sub: `${report.stats.completedProjects} selesai · ${report.stats.ongoingProjects + report.stats.overdueProjects} aktif`,
      accent: '34D399',
    },
    {
      label: 'On-Time SLA (Target 85%)',
      value: `${report.onTimeSlaRate.toFixed(1)}%`,
      sub: report.onTimeSlaRate >= 85 ? 'Sesuai target departemen' : 'Perlu akselerasi jadwal',
      accent: report.onTimeSlaRate >= 85 ? '34D399' : report.onTimeSlaRate >= 70 ? 'FBBF24' : 'FB7185',
    },
    {
      label: 'Skor KPI & Risiko',
      value: `${report.trendSeries.latestScore.toFixed(1)}`,
      sub: `Target 80.0 · ${report.watchlist.counts.overdue} terlambat · ${report.watchlist.counts.dueSoon} ≤14h`,
      accent: report.trendSeries.latestScore >= 80 ? '34D399' : 'FBBF24',
    },
  ];

  coverMetrics.forEach((m, idx) => {
    const yPos = 1.44 + idx * 1.24;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 8.82,
      y: yPos,
      w: 3.68,
      h: 1.08,
      rectRadius: 0.08,
      fill: { color: '0F172A' },
      line: { color: '334155', width: 0.75 },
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
      y: yPos + 0.77,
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
      `Ringkasan cepat: ${report.stats.totalProjects} total project, ${report.stats.completedProjects} selesai (${report.stats.completedPercentage}%), On-Time SLA ${report.onTimeSlaRate.toFixed(1)}%, dan skor KPI ${report.trendSeries.latestScore.toFixed(1)}.`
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
  const cardY = 1.4;
  const cardH = 1.24;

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
    value: `${report.stats.totalProjects}`,
    subtext: `Main ${report.mainCount}  ·  Additional ${report.additionalCount}`,
    badgeText: `Avg ${report.stats.averageProgress}%`,
    badgeColor: COLORS.indigo,
  });

  addKpiCard(pptx, slide, {
    x: MARGIN_X + (cardW + cardGap),
    y: cardY,
    w: cardW,
    h: cardH,
    label: 'PROJECT SELESAI',
    value: `${report.stats.completedProjects}`,
    subtext: `Aktif ${report.stats.ongoingProjects + report.stats.overdueProjects}  ·  Ditunda ${report.stats.holdCancelProjects}`,
    badgeText: `${report.stats.completedPercentage}%`,
    valueColor: COLORS.emerald,
    badgeColor: COLORS.emerald,
  });

  addKpiCard(pptx, slide, {
    x: MARGIN_X + (cardW + cardGap) * 2,
    y: cardY,
    w: cardW,
    h: cardH,
    label: 'PERLU PERHATIAN',
    value: `${report.watchlist.counts.all}`,
    subtext: `Telat ${report.watchlist.counts.overdue} · ≤14h ${report.watchlist.counts.dueSoon} · Ext ${report.watchlist.counts.extended}`,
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
    subtext: `Target 85%  ·  Skor KPI ${report.trendSeries.latestScore.toFixed(1)}`,
    badgeText: report.onTimeSlaRate >= 85 ? 'Tercapai' : 'Di Bawah',
    valueColor: slaColor,
    badgeColor: slaColor,
  });

  // Row 2: Left Panel (Native Editable Doughnut Chart) + Right Panel (Complexity & Status Detail)
  const panelY = 2.86;
  const panelH = 3.98;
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

  slide.addText('Distribusi Status Project (Editable Chart)', {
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

  if (report.stats.totalProjects > 0) {
    const statusLabels = ['Selesai', 'Berjalan', 'Terlambat', 'Ditunda/Batal'];
    const statusValues = [
      report.stats.completedProjects,
      report.stats.ongoingProjects,
      report.stats.overdueProjects,
      report.stats.holdCancelProjects,
    ];
    slide.addChart(
      pptx.ChartType.doughnut,
      [{ name: 'Status Project', labels: statusLabels, values: statusValues }],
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
        chartColors: [COLORS.emerald, COLORS.amber, COLORS.rose, COLORS.slate],
      }
    );
  } else {
    slide.addText('Belum ada data project pada periode dan cakupan filter ini.', {
      x: MARGIN_X + 0.3,
      y: panelY + 1.6,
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
        { text: pct, options: { align: 'center', bold: true, color: COLORS.indigo, fill: { color: bg } } },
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
  const creepY = panelY + 2.26;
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
      val: `${report.stats.activeDelay} hari`,
      sub: `Closed delay: ${report.stats.closedDelay} hari`,
      color: report.stats.activeDelay > 0 ? COLORS.rose : COLORS.emerald,
    },
    {
      label: 'Project Extend',
      val: `${report.watchlist.scheduleCreep.extendedProjectsCount} proj`,
      sub: `Total ${report.watchlist.scheduleCreep.totalExtendEvents}x revisi`,
      color: report.watchlist.scheduleCreep.extendedProjectsCount > 0 ? COLORS.amber : COLORS.emerald,
    },
    {
      label: 'Rata-rata Geser',
      val: `+${report.watchlist.scheduleCreep.avgShiftDays} hari`,
      sub: `${report.watchlist.scheduleCreep.shiftedProjectsCount} project bergeser`,
      color: report.watchlist.scheduleCreep.avgShiftDays > 14 ? COLORS.rose : COLORS.indigo,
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
      h: 1.18,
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
      y: creepY + 1.12,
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
  const topSection = [...activeRows].sort((a, b) => b.onTimeSlaRate - a.onTimeSlaRate || b.completionRate - a.completionRate)[0];
  const watchSection = [...activeRows].sort((a, b) => b.overdueCount - a.overdueCount || a.onTimeSlaRate - b.onTimeSlaRate)[0];

  const takeaway =
    activeRows.length === 0
      ? 'Belum ada project tercatat di seluruh section pada periode ini.'
      : `Section tertinggi SLA: ${topSection.section} (${topSection.onTimeSlaRate.toFixed(1)}%, KPI ${topSection.avgKpiYtd.toFixed(1)}). Fokus pendampingan: ${watchSection.section} (${watchSection.overdueCount} terlambat, SLA ${watchSection.onTimeSlaRate.toFixed(1)}%).`;

  addSlideChrome(pptx, slide, report, {
    kicker: 'PERBANDINGAN LINTAS SECTION',
    title: 'Scorecard Kesehatan & Pencapaian Antar Section R&D',
    takeaway,
    pageNumber,
    totalPages,
  });

  // Top: Native Clustered Bar Chart (Completion % vs On-Time SLA %)
  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: 1.38,
    w: CONTENT_W,
    h: 2.48,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  if (rows.length > 0) {
    const labels = rows.map((r) => r.section);
    slide.addChart(
      pptx.ChartType.bar,
      [
        { name: 'Rasio Selesai (%)', labels, values: rows.map((r) => Number(r.completionRate.toFixed(1))) },
        { name: 'On-Time SLA (%)', labels, values: rows.map((r) => Number(r.onTimeSlaRate.toFixed(1))) },
        { name: 'Skor KPI YTD', labels, values: rows.map((r) => Number(r.avgKpiYtd.toFixed(1))) },
      ],
      {
        x: MARGIN_X + 0.14,
        y: 1.46,
        w: CONTENT_W - 0.28,
        h: 2.32,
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
        dataLabelFontSize: 7.5,
        chartColors: [COLORS.emerald, COLORS.indigo, COLORS.amber],
      }
    );
  }

  // Bottom: Editable Scorecard Table
  const tableRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Section', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
      { text: 'PIC Aktif', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Total', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Selesai', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Berjalan', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Terlambat', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Ditunda', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Selesai %', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'On-Time SLA', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Delay Aktif', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
      { text: 'Avg KPI', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
    ],
    ...rows.map((r: SectionHealthRow, idx): PptxGenJS.TableRow => {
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
      return [
        { text: r.section, options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
        { text: `${r.activePicCount}`, options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } } },
        { text: `${r.totalProjects}`, options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
        { text: `${r.completedCount}`, options: { align: 'center', color: COLORS.emerald, fill: { color: bg } } },
        { text: `${r.ongoingCount}`, options: { align: 'center', color: COLORS.amber, fill: { color: bg } } },
        {
          text: `${r.overdueCount}`,
          options: {
            align: 'center',
            bold: r.overdueCount > 0,
            color: r.overdueCount > 0 ? COLORS.rose : COLORS.textMuted,
            fill: { color: r.overdueCount > 0 ? COLORS.roseBg : bg },
          },
        },
        { text: `${r.holdCancelCount}`, options: { align: 'center', color: COLORS.textMuted, fill: { color: bg } } },
        { text: `${r.completionRate.toFixed(0)}%`, options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
        { text: `${r.onTimeSlaRate.toFixed(1)}%`, options: { align: 'center', bold: true, color: slaColor, fill: { color: bg } } },
        { text: `${r.activeDelayDays}h`, options: { align: 'center', color: r.activeDelayDays > 0 ? COLORS.rose : COLORS.textMuted, fill: { color: bg } } },
        { text: `${r.avgKpiYtd.toFixed(1)}`, options: { align: 'center', bold: true, color: kpiColor, fill: { color: bg } } },
      ];
    }),
  ];

  slide.addTable(tableRows, {
    x: MARGIN_X,
    y: 4.02,
    w: CONTENT_W,
    colW: [1.15, 0.9, 0.85, 0.9, 0.95, 1.05, 0.9, 1.15, 1.45, 1.33, 1.6],
    fontFace: FONT_BODY,
    fontSize: 9,
    border: { type: 'solid', pt: 0.5, color: COLORS.border },
    valign: 'middle',
    rowH: 0.37,
  });

  slide.addNotes(
    `Scorecard Antar Section untuk BOD.\n` +
      rows
        .map(
          (r) =>
            `- ${r.section}: ${r.totalProjects} project (${r.completedCount} selesai, ${r.overdueCount} terlambat), On-Time SLA ${r.onTimeSlaRate.toFixed(1)}%, Avg KPI ${r.avgKpiYtd.toFixed(1)}.`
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
          { text: 'KPI YTD', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader }, align: 'center' } },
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
              text: truncateText(r.fullName === r.picKey ? r.picKey : `${r.fullName} (${r.picKey})`, 26),
              options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } },
            },
            { text: r.section, options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } } },
            { text: `${r.totalProjects}`, options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
            {
              text: `${r.activeCount} (${r.activeHeavy}/${r.activeMedium}/${r.activeEasy})`,
              options: { align: 'center', color: COLORS.textSecondary, fill: { color: bg } },
            },
            { text: `${r.weightedActiveLoad}`, options: { align: 'center', bold: true, color: COLORS.indigo, fill: { color: bg } } },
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
        y: 1.44,
        w: CONTENT_W,
        colW: [2.5, 0.9, 0.75, 1.5, 0.85, 1.18, 0.85, 0.8, 1.45, 1.45],
        fontFace: FONT_BODY,
        fontSize: 9,
        border: { type: 'solid', pt: 0.5, color: COLORS.border },
        valign: 'middle',
        rowH: 0.45,
      });

      // Footnote legend
      slide.addText(
        'Keterangan: H/M/E = Heavy / Medium / Easy aktif · Beban Tinggi jika Bobot ≥ 10 atau Terlambat ≥ 2 · Target SLA ≥ 85% · Target KPI ≥ 80.0',
        {
          x: MARGIN_X,
          y: 6.62,
          w: CONTENT_W,
          h: 0.28,
          fontFace: FONT_BODY,
          fontSize: 8.5,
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
          { text: 'Kode', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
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
            { text: truncateText(p.kodeProject, 14), options: { bold: true, color: COLORS.indigo, fill: { color: bg } } },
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
              text: truncateText(p.notes || (p.delayDays > 0 ? `Delay ${p.delayDays} hari kerja` : 'Sesuai rencana'), 28),
              options: { color: COLORS.textSecondary, fill: { color: bg } },
            },
          ];
        }),
      ];

      slide.addTable(tableRows, {
        x: MARGIN_X,
        y: 1.44,
        w: CONTENT_W,
        colW: [1.18, 2.52, 0.8, 2.15, 1.15, 1.05, 1.08, 2.3],
        fontFace: FONT_BODY,
        fontSize: 8.5,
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
    const takeaway =
      counts.all === 0
        ? 'Tidak ada project berisiko tinggi (0 terlambat, 0 jatuh tempo ≤14 hari, 0 extend) pada periode ini.'
        : `Total ${counts.all} project perlu perhatian: ${counts.overdue} terlambat, ${counts.dueSoon} jatuh tempo ≤14 hari, ${counts.extended} extend (+${scheduleCreep.avgShiftDays}h rata-rata geser), ${counts.unassignedOrNoTarget} belum lengkap.`;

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

    // Top compact risk summary strip (4 counters)
    const stripGap = 0.2;
    const stripW = (CONTENT_W - stripGap * 3) / 4;
    const riskCards = [
      { label: 'Terlambat (Overdue)', val: counts.overdue, color: counts.overdue > 0 ? COLORS.rose : COLORS.emerald, bg: counts.overdue > 0 ? COLORS.roseBg : COLORS.white },
      { label: 'Jatuh Tempo ≤ 14 Hari', val: counts.dueSoon, color: counts.dueSoon > 0 ? COLORS.amber : COLORS.textPrimary, bg: counts.dueSoon > 0 ? COLORS.amberBg : COLORS.white },
      { label: 'Mengalami Extend', val: counts.extended, color: counts.extended > 0 ? COLORS.indigo : COLORS.textPrimary, bg: counts.extended > 0 ? COLORS.indigoLight : COLORS.white },
      { label: 'Tanpa Target / PIC', val: counts.unassignedOrNoTarget, color: COLORS.textSecondary, bg: COLORS.white },
    ];

    riskCards.forEach((rc, i) => {
      const rx = MARGIN_X + i * (stripW + stripGap);
      slide.addShape(pptx.ShapeType.roundRect, {
        x: rx,
        y: 1.38,
        w: stripW,
        h: 0.72,
        rectRadius: 0.06,
        fill: { color: rc.bg },
        line: { color: COLORS.border, width: 0.75 },
      });
      slide.addText(rc.label, {
        x: rx + 0.14,
        y: 1.46,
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
        y: 1.44,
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
      slide.addText('project', {
        x: rx + 0.14,
        y: 1.76,
        w: stripW - 1.0,
        h: 0.22,
        fontFace: FONT_BODY,
        fontSize: 8,
        color: COLORS.textMuted,
        margin: 0,
      });
    });

    if (items.length === 0) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: MARGIN_X,
        y: 2.3,
        w: CONTENT_W,
        h: 4.35,
        rectRadius: 0.08,
        fill: { color: COLORS.emeraldBg },
        line: { color: 'A7F3D0', width: 0.75 },
      });
      slide.addText('Seluruh project berada dalam kondisi jadwal aman dan terkendali.', {
        x: MARGIN_X + 0.5,
        y: 4.1,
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
          { text: 'Kode', options: { bold: true, color: COLORS.white, fill: { color: COLORS.slateHeader } } },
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
              : 'Belum dimulai';
          return [
            { text: truncateText(item.project.kodeProject || '-', 14), options: { bold: true, color: COLORS.indigo, fill: { color: bg } } },
            { text: truncateText(item.project.namaProject || '-', 36), options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
            {
              text: `${item.project.section} · ${truncateText(item.project.pic || 'TBD', 12)}`,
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
        y: 2.28,
        w: CONTENT_W,
        colW: [1.22, 2.9, 1.55, 1.88, 2.7, 1.15, 0.83],
        fontFace: FONT_BODY,
        fontSize: 8.5,
        border: { type: 'solid', pt: 0.5, color: COLORS.border },
        valign: 'middle',
        rowH: 0.49,
      });
    }

    slide.addNotes(
      `Watchlist Risiko${pageSuffix} (${counts.all} total project berisiko):\n` +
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

  const takeaway =
    `Skor KPI ${modeText} terkini: ${report.trendSeries.latestScore.toFixed(1)} (${scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta} vs target 80.0).` +
    (weakest ? ` Fokus perbaikan utama: ${weakest.label} (${weakest.avgAch}%).` : '');

  addSlideChrome(pptx, slide, report, {
    kicker: 'TREN KINERJA & TATA KELOLA KPI',
    title: `Tren Pencapaian KPI (${modeText}) & Audit Kelengkapan`,
    takeaway,
    pageNumber,
    totalPages,
  });

  // Left: Native Editable Line Chart (KPI Score vs Target Ideal 80.0)
  const leftW = 7.55;
  const panelY = 1.4;
  const panelH = 5.42;

  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: panelY,
    w: leftW,
    h: panelH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText(`Grafik Tren KPI ${modeText} vs Target Ideal 80.0 (Editable Chart)`, {
    x: MARGIN_X + 0.18,
    y: panelY + 0.16,
    w: leftW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 11.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });
  slide.addText(`Rentang evaluasi: ${report.periodRangeText} · ${report.activePICs.length} PIC aktif`, {
    x: MARGIN_X + 0.18,
    y: panelY + 0.42,
    w: leftW - 0.36,
    h: 0.2,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    color: COLORS.textMuted,
    margin: 0,
  });

  const validPoints = report.trendSeries.points.filter((p) => p.score !== null);
  if (validPoints.length > 0) {
    const labels = validPoints.map((p) => p.name);
    const actualVals = validPoints.map((p) => Number(p.score ?? 0));
    const idealVals = validPoints.map((p) => p.ideal);

    slide.addChart(
      pptx.ChartType.line,
      [
        { name: `Skor KPI ${modeText}`, labels, values: actualVals },
        { name: 'Target Ideal (80.0)', labels, values: idealVals },
      ],
      {
        x: MARGIN_X + 0.16,
        y: panelY + 0.72,
        w: leftW - 0.32,
        h: panelH - 0.92,
        valAxisMinVal: 0,
        valAxisMaxVal: 100,
        valAxisMajorUnit: 20,
        showLegend: true,
        legendPos: 't',
        legendFontSize: 9,
        catAxisLabelFontSize: 9,
        valAxisLabelFontSize: 8.5,
        lineSmooth: false,
        lineSize: 2.5,
        showValue: true,
        dataLabelFontSize: 8,
        chartColors: [COLORS.indigo, COLORS.rose],
      }
    );
  } else {
    slide.addText('Belum ada skor KPI yang tercatat pada rentang periode ini.', {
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
    h: 3.12,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Fokus Perbaikan Komponen KPI', {
    x: rightX + 0.18,
    y: panelY + 0.16,
    w: rightW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 11.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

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
      return [
        { text: truncateText(comp.label, 24), options: { color: COLORS.textPrimary, fill: { color: bg } } },
        { text: comp.category, options: { align: 'center', color: COLORS.textMuted, fill: { color: bg } } },
        { text: `${comp.avgAch}%`, options: { align: 'center', bold: true, color, fill: { color: bg } } },
      ];
    }),
  ];

  if (report.kpiAudit.weakestComponents.length > 0) {
    slide.addTable(compRows, {
      x: rightX + 0.16,
      y: panelY + 0.5,
      w: rightW - 0.32,
      colW: [rightW - 0.32 - 1.65, 0.85, 0.8],
      fontFace: FONT_BODY,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLORS.border },
      valign: 'middle',
      rowH: 0.4,
    });
  }

  // Right Bottom: Audit Kelengkapan Review & Support
  const auditY = panelY + 3.28;
  const auditH = panelH - 3.28;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: rightX,
    y: auditY,
    w: rightW,
    h: auditH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText(`Audit Kelengkapan (${report.kpiAudit.referenceMonthName})`, {
    x: rightX + 0.18,
    y: auditY + 0.14,
    w: rightW - 0.36,
    h: 0.25,
    fontFace: FONT_HEADING,
    fontSize: 11,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });

  const auditBullets = [
    `Review Benefit belum terisi: ${report.kpiAudit.missingBenefitCount} project selesai`,
    `Review Sensorik belum terisi: ${report.kpiAudit.missingSensoricCount} project selesai`,
    `Data Pendukung (${report.kpiAudit.referenceMonthName}) belum lengkap: ${report.kpiAudit.missingSupportEmployees.length} PIC`,
    report.kpiAudit.missingQualitativeProjects.length === 0 &&
    report.kpiAudit.missingSupportEmployees.length === 0
      ? 'Status Tata Kelola: Lengkap & siap evaluasi KPI.'
      : 'Rekomendasi: Lengkapi review & support sebelum cut-off bulanan.',
  ];

  slide.addText(
    auditBullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
    {
      x: rightX + 0.18,
      y: auditY + 0.46,
      w: rightW - 0.36,
      h: auditH - 0.58,
      fontFace: FONT_BODY,
      fontSize: 9,
      color: COLORS.textSecondary,
      paraSpaceAfter: 5,
      valign: 'top',
      margin: 0,
    }
  );

  slide.addNotes(
    `Tren KPI (${modeText}) & Audit Kelengkapan:\n` +
      `- Skor KPI terakhir: ${report.trendSeries.latestScore.toFixed(1)} (target 80.0).\n` +
      `- Komponen terlemah: ${report.kpiAudit.weakestComponents.slice(0, 3).map((c) => `${c.label} (${c.avgAch}%)`).join(', ') || '-'}.\n` +
      `- Audit kelengkapan: ${report.kpiAudit.missingBenefitCount} project kurang Benefit, ${report.kpiAudit.missingSensoricCount} kurang Sensorik, ${report.kpiAudit.missingSupportEmployees.length} PIC kurang data pendukung ${report.kpiAudit.referenceMonthName}.`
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
  const topReq = report.portfolioMix.topRequesters[0];

  const takeaway =
    topStage
      ? `Hambatan terbesar ada di Tahap ${topStage.stageNumber} (${topStage.stageName}) dengan ${topStage.activeWaitingCount} antrean aktif & rata-rata delay ${topStage.avgDelayWorkingDays} hari kerja. Portofolio: ${report.portfolioMix.mainPct}% Main vs ${report.portfolioMix.additionalPct}% Additional.`
      : `Tidak ditemukan penumpukan bottleneck tahap SLA signifikan. Portofolio terdiri dari ${report.portfolioMix.mainPct}% Main (${report.portfolioMix.mainCount}) dan ${report.portfolioMix.additionalPct}% Additional (${report.portfolioMix.additionalCount}).`;

  addSlideChrome(pptx, slide, report, {
    kicker: 'ANALISA PROSES & PORTOFOLIO',
    title: 'Bottleneck 14 Tahap SLA, Portofolio & Top Requester',
    takeaway,
    pageNumber,
    totalPages,
  });

  const panelY = 1.4;
  const panelH = 5.42;
  const leftW = 7.05;
  const rightX = MARGIN_X + leftW + 0.25;
  const rightW = CONTENT_W - leftW - 0.25;

  // Left: Horizontal Bar Chart of Top Bottleneck Stages
  slide.addShape(pptx.ShapeType.roundRect, {
    x: MARGIN_X,
    y: panelY,
    w: leftW,
    h: panelH,
    rectRadius: 0.08,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 0.75 },
  });

  slide.addText('Top Tahap SLA dengan Antrean Aktif & Riwayat Delay (Editable Chart)', {
    x: MARGIN_X + 0.18,
    y: panelY + 0.16,
    w: leftW - 0.36,
    h: 0.26,
    fontFace: FONT_HEADING,
    fontSize: 11.5,
    bold: true,
    color: COLORS.textPrimary,
    margin: 0,
  });
  slide.addText('Membandingkan jumlah project aktif yang sedang menunggu vs rata-rata delay (hari kerja)', {
    x: MARGIN_X + 0.18,
    y: panelY + 0.42,
    w: leftW - 0.36,
    h: 0.2,
    fontFace: FONT_BODY,
    fontSize: 8.5,
    color: COLORS.textMuted,
    margin: 0,
  });

  if (report.topBottlenecks.length > 0) {
    const labels = report.topBottlenecks.map(
      (b) => `T${b.stageNumber}. ${truncateText(b.stageName, 22)}`
    );
    slide.addChart(
      pptx.ChartType.bar,
      [
        {
          name: 'Antrean Aktif (Project)',
          labels,
          values: report.topBottlenecks.map((b) => b.activeWaitingCount),
        },
        {
          name: 'Rata-rata Delay (Hari Kerja)',
          labels,
          values: report.topBottlenecks.map((b) => b.avgDelayWorkingDays),
        },
      ],
      {
        x: MARGIN_X + 0.14,
        y: panelY + 0.7,
        w: leftW - 0.28,
        h: panelH - 0.88,
        barDir: 'bar',
        barGrouping: 'clustered',
        showLegend: true,
        legendPos: 't',
        legendFontSize: 8.5,
        catAxisLabelFontSize: 8.5,
        valAxisLabelFontSize: 8.5,
        showValue: true,
        dataLabelFontSize: 8,
        chartColors: [COLORS.indigo, COLORS.rose],
      }
    );
  } else {
    slide.addText('Belum ada antrean aktif atau riwayat keterlambatan tahap SLA pada periode ini.', {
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
      color: COLORS.indigo,
      bg: COLORS.indigoLight,
    },
    {
      label: 'ADDITIONAL PROJECT',
      val: `${report.portfolioMix.additionalCount}`,
      pct: `${report.portfolioMix.additionalPct}% dari total`,
      x: rightX + 0.32 + halfW,
      color: COLORS.amber,
      bg: COLORS.amberBg,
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

  // Right Bottom: Top Requesters Table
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

  slide.addText('Top Unit Peminta (Requester)', {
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
      ...report.portfolioMix.topRequesters.slice(0, 6).map((rq, idx): PptxGenJS.TableRow => {
        const bg = idx % 2 === 1 ? COLORS.tableStripe : COLORS.white;
        return [
          { text: truncateText(rq.requester, 20), options: { bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
          { text: `${rq.total}`, options: { align: 'center', bold: true, color: COLORS.textPrimary, fill: { color: bg } } },
          { text: `${rq.active}`, options: { align: 'center', color: COLORS.amber, fill: { color: bg } } },
          { text: `${rq.completed}`, options: { align: 'center', color: COLORS.emerald, fill: { color: bg } } },
          { text: `${rq.sharePct}%`, options: { align: 'center', color: COLORS.indigo, fill: { color: bg } } },
        ];
      }),
    ];

    slide.addTable(reqRows, {
      x: rightX + 0.16,
      y: reqY + 0.48,
      w: rightW - 0.32,
      colW: [rightW - 0.32 - 2.6, 0.62, 0.62, 0.68, 0.68],
      fontFace: FONT_BODY,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLORS.border },
      valign: 'middle',
      rowH: 0.4,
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
      (topReq ? `- Top requester: ${topReq.requester} (${topReq.total} project / ${topReq.sharePct}%).` : '')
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
    BOD: 'Ringkasan poin eskalasi lintas departemen dan keputusan strategis yang diusulkan kepada Board of Directors (seluruh teks siap diedit).',
    SECTION: 'Prioritas perbaikan section, tata kelola KPI, dan poin dukungan yang diajukan ke Manager R&D (seluruh teks siap diedit).',
    PIC: 'Fokus penyelesaian project prioritas, peningkatan KPI pribadi, dan dukungan yang dibutuhkan dari Atasan (seluruh teks siap diedit).',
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
  const colY = 1.44;
  const colH = 5.34;
  const headerColors = [COLORS.indigo, COLORS.rose, COLORS.emerald];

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
        .join('\n\n')
  );
}

/**
 * Builds the complete editable PowerPoint presentation instance in memory.
 * Works identically in browser and Node.js (for automated validation).
 */
export function buildDashboardPptInstance(report: DashboardPptReportData): PptxGenJS {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333" x 7.5" (16:9 Widescreen)
  pptx.author = report.presenterName;
  pptx.company = 'R&D Department — R&D Synergy 2.0';
  pptx.subject = `${report.meta.presentationTitle} (${report.scopeLabel})`;
  pptx.title = `${report.meta.presentationTitle} — ${report.periodRangeText}`;

  const totalPages = report.estimatedSlideCount;
  let currentPage = 1;

  // Slide 1: Cover Slide (always included)
  buildCoverSlide(pptx, report, totalPages);
  currentPage += 1;

  // Slide 2: Executive Summary
  if (report.includedSections.executiveSummary) {
    buildExecutiveSummarySlide(pptx, report, currentPage, totalPages);
    currentPage += 1;
  }

  // Slide 3: Section Scorecard (BOD only)
  if (report.includedSections.sectionScorecard && report.hierarchyLevel === 'BOD') {
    buildSectionScorecardSlide(pptx, report, currentPage, totalPages);
    currentPage += 1;
  }

  // Slide 4+: PIC Project Detail (PIC level only)
  if (report.includedSections.picProjects && report.hierarchyLevel === 'PIC') {
    currentPage = buildPicProjectSlides(pptx, report, currentPage, totalPages);
  }

  // Slide 4+: Team Workload Matrix (Section Head & Manager/BOD)
  if (report.includedSections.teamWorkload && report.hierarchyLevel !== 'PIC') {
    currentPage = buildTeamWorkloadSlides(pptx, report, currentPage, totalPages);
  }

  // Watchlist Risk & Escalation (paginated)
  if (report.includedSections.watchlistRisk) {
    currentPage = buildWatchlistRiskSlides(pptx, report, currentPage, totalPages);
  }

  // KPI Trend & Governance Audit
  if (report.includedSections.kpiTrendGovernance) {
    buildKpiTrendGovernanceSlide(pptx, report, currentPage, totalPages);
    currentPage += 1;
  }

  // Bottleneck 14 SLA Stages & Portfolio Mix
  if (report.includedSections.bottleneckPortfolio) {
    buildBottleneckPortfolioSlide(pptx, report, currentPage, totalPages);
    currentPage += 1;
  }

  // Action Plan & Executive Decisions
  if (report.includedSections.actionPlan) {
    buildActionPlanSlide(pptx, report, currentPage, totalPages);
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
