import PptxGenJS from 'pptxgenjs';
import {
  DashboardPptReportData,
  toIndonesianShortMonth,
} from './dashboardPptData';
import { WatchlistItem } from './dashboardAnalytics';
import { HOKBEN_LOGO_PNG_DATA_URI } from './hokbenLogoAsset';
import {
  renderKpiGapAnatomyInfographic,
  renderSlaFourPhaseInfographic,
} from './dashboardPptInfographics';

const FONT_DISPLAY = 'Arial';
const FONT_BODY = 'Calibri';

const SLIDE_W = 13.333;
const SLIDE_H = 7.5;
const MARGIN_X = 0.85;
const CONTENT_W = SLIDE_W - MARGIN_X * 2; // 11.633" — generous editorial stage margins

/**
 * International Accessibility Palette (WCAG AAA contrast on both dark & light stages)
 * - Dark stage (#111318 / #161922): inkOnDark (#F8FAFC), inkOnDarkBody (#E2E8F0), inkOnDarkMuted (#CBD5E1) > 11:1
 * - Light stage (#FFFFFF): inkPrimary (#0F172A), inkSecondary (#334155), inkMuted (#475569) > 7:1
 */
const K_COLORS = {
  stageDark: '111318',
  stageDarkAlt: '161922',
  stageDarkNode: '1F2430',
  stageDarkLine: '333B4D',
  stageLight: 'FFFFFF',
  stageLightLine: 'CBD5E1',
  inkPrimary: '0F172A',
  inkSecondary: '334155',
  inkMuted: '475569',
  inkOnDark: 'F8FAFC',
  inkOnDarkBody: 'E2E8F0',
  inkOnDarkMuted: 'CBD5E1',
  brandRed: 'D9232E',
  brandRedBright: 'FF6B74',
  brandGold: 'FDB913',
  emerald: '047857',
  emeraldBright: '34D399',
  amber: 'B45309',
  amberBright: 'FBBF24',
  slateChart: '334155',
  slateMuted: '475569',
};

function clipText(text: string, maxLen: number): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

/**
 * Color-blind safe risk label pairing text with unambiguous status glyphs (!, ◷, ↻)
 */
function formatKeynoteOverdueTag(item: WatchlistItem): string {
  if (item.primaryCategory === 'overdue') {
    if (item.daysUntilTarget !== null && item.daysUntilTarget < 0) {
      return `! Lewat ${Math.abs(item.daysUntilTarget)} hari`;
    }
    const d =
      item.project.delayDays > 0
        ? `${item.project.delayDays} hari`
        : item.shiftDays > 0
        ? `+${item.shiftDays} hari`
        : 'SLA';
    return `! Delay ${d}`;
  }
  if (item.primaryCategory === 'dueSoon') {
    return `◷ ${item.daysUntilTarget ?? 0} hari lagi`;
  }
  if (item.primaryCategory === 'extended') {
    return `↻ Extend ${item.extendCount || 1}x`;
  }
  return '! Belum Lengkap';
}

/**
 * Fallback concise Keynote takeaway if a custom block omits `keynoteTakeaway`
 * (never truncates mid-word with ellipsis).
 */
function condenseKeynotePillarPoint(text: string): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Tindak lanjuti bersama tim terkait sesuai target jadwal.';
  const firstSentence = clean.split(/[.]/)[0].trim();
  const words = firstSentence.split(/\s+/);
  if (words.length <= 15) return `${firstSentence}.`;
  return `${words.slice(0, 14).join(' ')}.`;
}

function addKeynoteFooter(
  slide: PptxGenJS.Slide,
  pageNumber: number,
  totalPages: number,
  dark: boolean
) {
  const pageText = `${String(pageNumber).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}`;
  slide.addText('PT Eka Bogainti (HokBen) · R&D Synergy', {
    x: MARGIN_X,
    y: 6.96,
    w: 8.5,
    h: 0.28,
    fontFace: FONT_BODY,
    fontSize: 9.5,
    color: dark ? K_COLORS.inkOnDarkMuted : K_COLORS.inkMuted,
    margin: 0,
  });
  slide.addText(pageText, {
    x: SLIDE_W - MARGIN_X - 1.5,
    y: 6.96,
    w: 1.5,
    h: 0.28,
    fontFace: FONT_DISPLAY,
    fontSize: 9.5,
    bold: true,
    color: dark ? K_COLORS.inkOnDarkMuted : K_COLORS.inkSecondary,
    align: 'right',
    margin: 0,
  });
}

function addTopBrandRibbon(pptx: PptxGenJS, slide: PptxGenJS.Slide, thin = false) {
  const redH = thin ? 0.05 : 0.09;
  const goldH = thin ? 0.02 : 0.032;
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: redH,
    fill: { color: K_COLORS.brandRed },
    line: { type: 'none' },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: redH,
    w: SLIDE_W,
    h: goldH,
    fill: { color: K_COLORS.brandGold },
    line: { type: 'none' },
  });
}

/**
 * Slide 1: Cinematic Stage Cover (Official HokBen logo, 40pt headline, >=14pt metadata)
 */
function buildKeynoteCoverSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: K_COLORS.stageDark };
  addTopBrandRibbon(pptx, slide, false);

  // Brand Logo + Brand Lockup
  slide.addImage({
    data: HOKBEN_LOGO_PNG_DATA_URI,
    x: MARGIN_X,
    y: 0.86,
    w: 1.12,
    h: 0.5,
  });

  slide.addText('PT EKA BOGAINTI (HOKBEN)  ·  R&D SYNERGY', {
    x: MARGIN_X + 1.3,
    y: 0.96,
    w: 8.5,
    h: 0.32,
    fontFace: FONT_DISPLAY,
    fontSize: 11.5,
    bold: true,
    color: K_COLORS.brandGold,
    charSpacing: 1.4,
    valign: 'middle',
    margin: 0,
  });

  // Dramatic Stage Headline
  slide.addText(report.meta.presentationTitle, {
    x: MARGIN_X,
    y: 1.92,
    w: CONTENT_W - 0.5,
    h: 1.9,
    fontFace: FONT_DISPLAY,
    fontSize: 40,
    bold: true,
    color: K_COLORS.inkOnDark,
    valign: 'top',
    margin: 0,
  });

  // Crisp HokBen Red focal bar
  slide.addShape(pptx.ShapeType.rect, {
    x: MARGIN_X,
    y: 4.04,
    w: 1.55,
    h: 0.06,
    fill: { color: K_COLORS.brandRed },
    line: { type: 'none' },
  });

  // Scope subtitle
  slide.addText(report.scopeLabel, {
    x: MARGIN_X,
    y: 4.34,
    w: CONTENT_W,
    h: 0.52,
    fontFace: FONT_DISPLAY,
    fontSize: 20,
    color: K_COLORS.inkOnDarkBody,
    margin: 0,
  });

  // Clean full-width hairline above metadata strip
  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X,
    y: 5.64,
    w: CONTENT_W,
    h: 0,
    line: { color: K_COLORS.stageDarkLine, width: 0.75 },
  });

  const metaCols = [
    { label: 'PERIODE', value: report.periodRangeText, x: MARGIN_X, w: 2.75 },
    { label: 'CUT-OFF DATA', value: report.generatedDateLabel, x: MARGIN_X + 2.95, w: 2.75 },
    { label: 'DISUSUN OLEH', value: report.presenterName, x: MARGIN_X + 5.9, w: 2.75 },
    { label: 'AUDIENS', value: report.meta.audienceLabel, x: MARGIN_X + 8.85, w: 2.78 },
  ];

  metaCols.forEach((col) => {
    slide.addText(col.label, {
      x: col.x,
      y: 5.84,
      w: col.w,
      h: 0.26,
      fontFace: FONT_DISPLAY,
      fontSize: 11,
      bold: true,
      color: K_COLORS.brandGold,
      charSpacing: 0.8,
      margin: 0,
    });
    slide.addText(col.value, {
      x: col.x,
      y: 6.16,
      w: col.w,
      h: 0.52,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      color: K_COLORS.inkOnDark,
      valign: 'top',
      margin: 0,
    });
  });

  slide.addNotes(
    `Slide Pembuka Keynote (${report.meta.label}).\n` +
      `Disusun oleh: ${report.presenterName} (${report.presenterTitle}) · Tanggal: ${report.generatedDateLabel}.\n` +
      `Cakupan: ${report.scopeFilterLabel} · Periode: ${report.periodRangeText}.\n` +
      `Struktur deck: ${report.keynoteStorySlideCount} slide inti${report.keynoteAppendixSlideCount > 0 ? ` + ${report.keynoteAppendixSlideCount} slide lampiran Q&A (total ${totalPages} halaman)` : ''}.\n` +
      `Angka pembuka: ${report.stats.totalProjects} project, ${report.stats.completedPercentage}% selesai, On-Time SLA ${report.onTimeSlaRate.toFixed(1)}%, KPI ${report.trendSeries.latestScore.toFixed(1)}.`
  );
}

/**
 * Slide 2: The Big Number — Pure White Editorial Hero Stat Spotlight (<= 60 words, >= 14pt body)
 */
function buildKeynoteHeroNumberSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: K_COLORS.stageLight };
  addTopBrandRibbon(pptx, slide, true);

  slide.addText(`01. SOROTAN UTAMA  ·  ${report.periodRangeText}`, {
    x: MARGIN_X,
    y: 0.46,
    w: CONTENT_W,
    h: 0.28,
    fontFace: FONT_DISPLAY,
    fontSize: 11,
    bold: true,
    color: K_COLORS.brandRed,
    charSpacing: 1.0,
    margin: 0,
  });

  const hasData = report.stats.totalProjects > 0;
  const completedPctNum = Number(report.stats.completedPercentage) || 0;
  const heroColor = !hasData
    ? K_COLORS.inkMuted
    : completedPctNum >= 85
    ? K_COLORS.emerald
    : completedPctNum >= 70
    ? K_COLORS.inkPrimary
    : K_COLORS.brandRed;

  // Giant TEDx Hero Number on Left
  slide.addText(hasData ? `${report.stats.completedPercentage}%` : '0', {
    x: MARGIN_X,
    y: 1.24,
    w: 5.5,
    h: 2.05,
    fontFace: FONT_DISPLAY,
    fontSize: 92,
    bold: true,
    color: heroColor,
    valign: 'middle',
    margin: 0,
  });

  const completionGlyph = !hasData ? '—' : completedPctNum >= 85 ? '✓' : '▲';
  slide.addText(
    hasData
      ? `${completionGlyph} ${report.stats.completedProjects} dari ${report.stats.totalProjects} project selesai`
      : 'Belum ada project pada periode ini',
    {
      x: MARGIN_X,
      y: 3.36,
      w: 5.5,
      h: 0.46,
      fontFace: FONT_BODY,
      fontSize: 16,
      bold: true,
      color: K_COLORS.inkSecondary,
      margin: 0,
    }
  );

  // Editorial Thesis Statement on Right (concise, projector-ready 25pt + 15pt)
  const thesisHeadline = !hasData
    ? 'Belum ada aktivitas project pada filter terpilih.'
    : report.stats.overdueProjects > 0
    ? `${report.stats.completedProjects} project tuntas, ${report.stats.overdueProjects} perlu percepatan.`
    : `${report.stats.completedProjects} project tuntas tanpa keterlambatan aktif.`;

  slide.addText(thesisHeadline, {
    x: 6.55,
    y: 1.48,
    w: SLIDE_W - MARGIN_X - 6.55,
    h: 1.45,
    fontFace: FONT_DISPLAY,
    fontSize: 25,
    bold: true,
    color: K_COLORS.inkPrimary,
    valign: 'top',
    margin: 0,
  });

  const shortNarrative = !hasData
    ? 'Metrik penyelesaian, SLA, dan KPI akan muncul otomatis saat data tersedia.'
    : report.onTimeSlaRate >= 85
    ? '✓ Kepatuhan SLA melampaui target 85% dengan ritme eksekusi terjaga.'
    : `▼ On-Time SLA di ${report.onTimeSlaRate.toFixed(1)}% — fokus pada penutupan antrean kritis.`;

  slide.addText(shortNarrative, {
    x: 6.55,
    y: 3.06,
    w: SLIDE_W - MARGIN_X - 6.55,
    h: 1.05,
    fontFace: FONT_BODY,
    fontSize: 15,
    color: K_COLORS.inkSecondary,
    valign: 'top',
    margin: 0,
  });

  // Bottom 3-Column Unboxed Proof Strip (hairline separated, >=14pt subtext)
  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X,
    y: 4.72,
    w: CONTENT_W,
    h: 0,
    line: { color: K_COLORS.stageLightLine, width: 1 },
  });

  const hasIncompleteKpiInputs =
    hasData &&
    (report.kpiAudit.missingBenefitCount > 0 ||
      report.kpiAudit.missingSensoricCount > 0 ||
      report.kpiAudit.missingSupportEmployees.length > 0);

  const slaColor = !hasData
    ? K_COLORS.inkMuted
    : report.onTimeSlaRate >= 85
    ? K_COLORS.emerald
    : report.onTimeSlaRate >= 70
    ? K_COLORS.amber
    : K_COLORS.brandRed;

  const slaSymbol = !hasData ? '' : report.onTimeSlaRate >= 85 ? '✓ ' : '▼ ';
  const kpiSymbol = !hasData
    ? ''
    : report.trendSeries.latestScore >= 80
    ? '✓ '
    : hasIncompleteKpiInputs
    ? '◷ '
    : '▼ ';

  const proofMetrics = [
    {
      label: 'TOTAL PORTOFOLIO',
      value: `${report.stats.totalProjects}`,
      sub: `Main ${report.mainCount} · Add ${report.additionalCount}`,
      color: K_COLORS.inkPrimary,
    },
    {
      label: 'ON-TIME SLA',
      value: `${slaSymbol}${report.onTimeSlaRate.toFixed(1)}%`,
      sub: `Target 85% · Extend ${report.watchlist.scheduleCreep.extendedProjectsCount}`,
      color: slaColor,
    },
    {
      label: 'SKOR KPI YTD',
      value: `${kpiSymbol}${report.trendSeries.latestScore.toFixed(1)}`,
      sub: hasIncompleteKpiInputs ? 'Target 80.0 · Sementara' : 'Target ideal 80.0',
      color: report.trendSeries.latestScore >= 80 ? K_COLORS.emerald : K_COLORS.inkPrimary,
    },
  ];

  const colW = CONTENT_W / 3;
  proofMetrics.forEach((m, idx) => {
    const cx = MARGIN_X + idx * colW;
    if (idx > 0) {
      slide.addShape(pptx.ShapeType.line, {
        x: cx - 0.16,
        y: 5.0,
        w: 0,
        h: 1.52,
        line: { color: K_COLORS.stageLightLine, width: 0.75 },
      });
    }
    slide.addText(m.label, {
      x: cx + (idx > 0 ? 0.14 : 0),
      y: 4.96,
      w: colW - 0.28,
      h: 0.28,
      fontFace: FONT_DISPLAY,
      fontSize: 11,
      bold: true,
      color: K_COLORS.inkMuted,
      charSpacing: 0.7,
      margin: 0,
    });
    slide.addText(m.value, {
      x: cx + (idx > 0 ? 0.14 : 0),
      y: 5.28,
      w: colW - 0.28,
      h: 0.7,
      fontFace: FONT_DISPLAY,
      fontSize: 34,
      bold: true,
      color: m.color,
      margin: 0,
    });
    slide.addText(m.sub, {
      x: cx + (idx > 0 ? 0.14 : 0),
      y: 6.06,
      w: colW - 0.28,
      h: 0.45,
      fontFace: FONT_BODY,
      fontSize: 14,
      color: K_COLORS.inkSecondary,
      valign: 'top',
      margin: 0,
    });
  });

  addKeynoteFooter(slide, pageNumber, totalPages, false);

  slide.addNotes(
    `Slide 02 — Sorotan Angka Utama:\n` +
      `- Sampaikan angka utama ${report.stats.completedPercentage}% (${report.stats.completedProjects}/${report.stats.totalProjects} project) sebelum masuk rincian.\n` +
      `- Narasi lengkap: ${report.summaryInsight.headline} ${report.summaryInsight.detail || ''}\n` +
      `- Portofolio: Main ${report.mainCount}, Additional ${report.additionalCount}, Ditunda/Batal ${report.stats.holdCancelProjects}.\n` +
      `- On-Time SLA: ${report.onTimeSlaRate.toFixed(1)}% vs target 85%. Total Extend YTD: ${report.watchlist.scheduleCreep.extendedProjectsCount} project (Extend Aktif: ${report.watchlist.counts.extended}).\n` +
      `- Skor KPI YTD: ${report.trendSeries.latestScore.toFixed(1)} vs target 80.0${hasIncompleteKpiInputs ? ' (sementara: review Benefit/Sensorik atau Data Pendukung belum lengkap)' : ''}.`
  );
}

/**
 * Slide 3: Single Visual Performance Story (Projector-ready >=14pt callouts + >=11pt chart labels)
 */
function buildKeynotePerformanceVisualSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: K_COLORS.stageLight };
  addTopBrandRibbon(pptx, slide, true);

  const kickerLabel =
    report.hierarchyLevel === 'BOD'
      ? `02. PETA PERFORMA SECTION  ·  ${report.periodRangeText}`
      : report.hierarchyLevel === 'SECTION'
      ? `02. PERFORMA TIM SECTION ${report.sectionScope}  ·  ${report.periodRangeText}`
      : `02. KOMPOSISI PROJECT PRIBADI  ·  ${report.periodRangeText}`;

  slide.addText(kickerLabel, {
    x: MARGIN_X,
    y: 0.46,
    w: CONTENT_W,
    h: 0.28,
    fontFace: FONT_DISPLAY,
    fontSize: 11,
    bold: true,
    color: K_COLORS.brandRed,
    charSpacing: 1.0,
    margin: 0,
  });

  const chartX = MARGIN_X;
  const chartY = 1.72;
  const chartW = 7.55;
  const chartH = 4.9;
  const sideX = MARGIN_X + chartW + 0.5;
  const sideW = CONTENT_W - chartW - 0.5;

  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X + chartW + 0.24,
    y: 1.82,
    w: 0,
    h: 4.72,
    line: { color: K_COLORS.stageLightLine, width: 0.75 },
  });

  if (report.hierarchyLevel === 'BOD') {
    const activeRows = report.sectionScorecard.filter((r) => r.totalProjects > 0);
    const topSec = [...activeRows].sort(
      (a, b) => b.onTimeSlaRate - a.onTimeSlaRate || b.completionRate - a.completionRate
    )[0];
    const watchSec = [...activeRows].sort(
      (a, b) => b.overdueCount - a.overdueCount || a.onTimeSlaRate - b.onTimeSlaRate
    )[0];

    const headline =
      activeRows.length === 0
        ? 'Belum ada data section aktif pada periode ini.'
        : activeRows.length === 1
        ? `Section ${activeRows[0].section}: ${activeRows[0].totalProjects} project dengan SLA ${activeRows[0].onTimeSlaRate.toFixed(1)}%.`
        : `${topSec.section} memimpin SLA (${topSec.onTimeSlaRate.toFixed(1)}%), ${watchSec.section} jadi fokus pendampingan.`;

    slide.addText(headline, {
      x: MARGIN_X,
      y: 0.82,
      w: CONTENT_W,
      h: 0.76,
      fontFace: FONT_DISPLAY,
      fontSize: 22,
      bold: true,
      color: K_COLORS.inkPrimary,
      valign: 'top',
      margin: 0,
    });

    if (activeRows.length > 0) {
      const labels = activeRows.map((r) => r.section);
      slide.addChart(
        pptx.ChartType.bar,
        [
          { name: 'On-Time SLA (%)', labels, values: activeRows.map((r) => Number(r.onTimeSlaRate.toFixed(1))) },
          { name: 'Rasio Selesai (%)', labels, values: activeRows.map((r) => Number(r.completionRate.toFixed(1))) },
        ],
        {
          x: chartX,
          y: chartY,
          w: chartW,
          h: chartH,
          barDir: 'col',
          barGrouping: 'clustered',
          valAxisMinVal: 0,
          valAxisMaxVal: 100,
          valAxisMajorUnit: 25,
          showLegend: true,
          legendPos: 't',
          legendFontSize: 11,
          catAxisLabelFontSize: 12,
          valAxisLabelFontSize: 11,
          showValue: true,
          dataLabelFontSize: 11,
          chartColors: [K_COLORS.brandRed, K_COLORS.slateChart],
        }
      );

      // Callout 1: Top Performer
      slide.addText('▲ PERFORMA TERTINGGI', {
        x: sideX,
        y: 1.88,
        w: sideW,
        h: 0.28,
        fontFace: FONT_DISPLAY,
        fontSize: 11,
        bold: true,
        color: K_COLORS.emerald,
        charSpacing: 0.6,
        margin: 0,
      });
      slide.addText(topSec.section, {
        x: sideX,
        y: 2.18,
        w: sideW,
        h: 0.56,
        fontFace: FONT_DISPLAY,
        fontSize: 30,
        bold: true,
        color: K_COLORS.inkPrimary,
        margin: 0,
      });
      slide.addText(
        `SLA ${topSec.onTimeSlaRate.toFixed(1)}% · ${topSec.completedCount}/${topSec.totalProjects} tuntas`,
        {
          x: sideX,
          y: 2.78,
          w: sideW,
          h: 0.45,
          fontFace: FONT_BODY,
          fontSize: 14,
          color: K_COLORS.inkSecondary,
          margin: 0,
        }
      );

      slide.addShape(pptx.ShapeType.line, {
        x: sideX,
        y: 3.42,
        w: sideW,
        h: 0,
        line: { color: K_COLORS.stageLightLine, width: 0.75 },
      });

      // Callout 2: Focus Area (when >1 section)
      if (activeRows.length > 1 && watchSec) {
        slide.addText('! FOKUS PENDAMPINGAN', {
          x: sideX,
          y: 3.62,
          w: sideW,
          h: 0.28,
          fontFace: FONT_DISPLAY,
          fontSize: 11,
          bold: true,
          color: K_COLORS.brandRed,
          charSpacing: 0.6,
          margin: 0,
        });
        slide.addText(watchSec.section, {
          x: sideX,
          y: 3.92,
          w: sideW,
          h: 0.56,
          fontFace: FONT_DISPLAY,
          fontSize: 30,
          bold: true,
          color: K_COLORS.brandRed,
          margin: 0,
        });
        slide.addText(
          `${watchSec.overdueCount} telat · SLA ${watchSec.onTimeSlaRate.toFixed(1)}%`,
          {
            x: sideX,
            y: 4.52,
            w: sideW,
            h: 0.45,
            fontFace: FONT_BODY,
            fontSize: 14,
            color: K_COLORS.inkSecondary,
            margin: 0,
          }
        );
      }

      slide.addShape(pptx.ShapeType.line, {
        x: sideX,
        y: 5.14,
        w: sideW,
        h: 0,
        line: { color: K_COLORS.stageLightLine, width: 0.75 },
      });

      // Callout 3: Portfolio Mix
      slide.addText('BAURAN PORTOFOLIO', {
        x: sideX,
        y: 5.34,
        w: sideW,
        h: 0.28,
        fontFace: FONT_DISPLAY,
        fontSize: 11,
        bold: true,
        color: K_COLORS.inkMuted,
        charSpacing: 0.6,
        margin: 0,
      });
      slide.addText(`${report.portfolioMix.mainPct}% Main · ${report.portfolioMix.additionalPct}% Add`, {
        x: sideX,
        y: 5.66,
        w: sideW,
        h: 0.42,
        fontFace: FONT_DISPLAY,
        fontSize: 16,
        bold: true,
        color: K_COLORS.inkPrimary,
        margin: 0,
      });
      const topReq = report.portfolioMix.topRequesters[0];
      slide.addText(
        topReq ? `Top: ${clipText(topReq.requester, 18)} (${topReq.sharePct}%)` : 'Main vs Additional',
        {
          x: sideX,
          y: 6.12,
          w: sideW,
          h: 0.4,
          fontFace: FONT_BODY,
          fontSize: 14,
          color: K_COLORS.inkSecondary,
          margin: 0,
        }
      );
    } else {
      slide.addText('Belum ada data project aktif di seluruh section.', {
        x: chartX,
        y: 3.6,
        w: chartW,
        h: 0.65,
        fontFace: FONT_BODY,
        fontSize: 15,
        color: K_COLORS.inkMuted,
        align: 'center',
      });
    }
  } else if (report.hierarchyLevel === 'SECTION') {
    const topPics = report.teamWorkload.slice(0, 6);
    const highLoadCount = report.teamWorkload.filter((r) => r.loadLevel === 'Tinggi').length;
    const headline =
      topPics.length === 0
        ? `Belum ada aktivitas PIC pada Section ${report.sectionScope}.`
        : highLoadCount > 0
        ? `${highLoadCount} dari ${report.teamWorkload.length} PIC berada pada beban kerja Tinggi.`
        : `Seluruh ${report.teamWorkload.length} PIC aktif bekerja pada beban terkendali.`;

    slide.addText(headline, {
      x: MARGIN_X,
      y: 0.82,
      w: CONTENT_W,
      h: 0.76,
      fontFace: FONT_DISPLAY,
      fontSize: 22,
      bold: true,
      color: K_COLORS.inkPrimary,
      valign: 'top',
      margin: 0,
    });

    if (topPics.length > 0) {
      const labels = topPics.map((p) => clipText(p.fullName === p.picKey ? p.picKey : p.fullName, 16));
      slide.addChart(
        pptx.ChartType.bar,
        [
          { name: 'On-Time SLA (%)', labels, values: topPics.map((p) => Number(p.onTimeRate.toFixed(1))) },
        ],
        {
          x: chartX,
          y: chartY,
          w: chartW,
          h: chartH,
          barDir: 'bar',
          barGrouping: 'clustered',
          valAxisMinVal: 0,
          valAxisMaxVal: 100,
          valAxisMajorUnit: 25,
          showLegend: false,
          catAxisLabelFontSize: 11.5,
          valAxisLabelFontSize: 11,
          showValue: true,
          dataLabelFontSize: 11,
          chartColors: [K_COLORS.brandRed],
        }
      );

      const busiest = topPics[0];
      slide.addText('! BEBAN AKTIF TERTINGGI', {
        x: sideX,
        y: 1.92,
        w: sideW,
        h: 0.28,
        fontFace: FONT_DISPLAY,
        fontSize: 11,
        bold: true,
        color: K_COLORS.brandRed,
        charSpacing: 0.6,
        margin: 0,
      });
      slide.addText(clipText(busiest.fullName, 18), {
        x: sideX,
        y: 2.24,
        w: sideW,
        h: 0.54,
        fontFace: FONT_DISPLAY,
        fontSize: 24,
        bold: true,
        color: K_COLORS.inkPrimary,
        margin: 0,
      });
      slide.addText(
        `${busiest.activeCount} aktif · ${busiest.overdueCount} telat · SLA ${busiest.onTimeRate.toFixed(1)}%`,
        {
          x: sideX,
          y: 2.86,
          w: sideW,
          h: 0.62,
          fontFace: FONT_BODY,
          fontSize: 14,
          color: K_COLORS.inkSecondary,
          margin: 0,
        }
      );

      slide.addShape(pptx.ShapeType.line, {
        x: sideX,
        y: 3.74,
        w: sideW,
        h: 0,
        line: { color: K_COLORS.stageLightLine, width: 0.75 },
      });

      slide.addText('KAPASITAS SECTION', {
        x: sideX,
        y: 3.98,
        w: sideW,
        h: 0.28,
        fontFace: FONT_DISPLAY,
        fontSize: 11,
        bold: true,
        color: K_COLORS.inkMuted,
        charSpacing: 0.6,
        margin: 0,
      });
      slide.addText(`${report.teamWorkload.length} PIC Aktif`, {
        x: sideX,
        y: 4.3,
        w: sideW,
        h: 0.52,
        fontFace: FONT_DISPLAY,
        fontSize: 24,
        bold: true,
        color: K_COLORS.inkPrimary,
        margin: 0,
      });
      slide.addText(
        `Beban Tinggi: ${highLoadCount} · Main ${report.portfolioMix.mainPct}%`,
        {
          x: sideX,
          y: 4.9,
          w: sideW,
          h: 0.6,
          fontFace: FONT_BODY,
          fontSize: 14,
          color: K_COLORS.inkSecondary,
          margin: 0,
        }
      );
    } else {
      slide.addText('Belum ada data beban tim untuk divisualisasikan.', {
        x: chartX,
        y: 3.6,
        w: chartW,
        h: 0.65,
        fontFace: FONT_BODY,
        fontSize: 15,
        color: K_COLORS.inkMuted,
        align: 'center',
      });
    }
  } else {
    // PIC level: clean doughnut + Top 3 priority projects at >=14pt
    const nonZeroSlices = [
      { label: 'Selesai', value: report.stats.completedProjects, color: K_COLORS.emerald },
      { label: 'Berjalan', value: report.stats.ongoingProjects, color: K_COLORS.amber },
      { label: 'Terlambat', value: report.stats.overdueProjects, color: K_COLORS.brandRed },
      { label: 'Ditunda/Batal', value: report.stats.holdCancelProjects, color: K_COLORS.slateMuted },
    ].filter((s) => s.value > 0);

    const headline =
      report.stats.totalProjects === 0
        ? `Belum ada project untuk ${report.targetPicLabel || report.presenterName} pada periode ini.`
        : `Rata-rata progres ${report.stats.averageProgress}% dengan ${report.stats.completedProjects} project tuntas.`;

    slide.addText(headline, {
      x: MARGIN_X,
      y: 0.82,
      w: CONTENT_W,
      h: 0.76,
      fontFace: FONT_DISPLAY,
      fontSize: 22,
      bold: true,
      color: K_COLORS.inkPrimary,
      valign: 'top',
      margin: 0,
    });

    if (nonZeroSlices.length > 0) {
      slide.addChart(
        pptx.ChartType.doughnut,
        [
          {
            name: 'Status Project',
            labels: nonZeroSlices.map((s) => s.label),
            values: nonZeroSlices.map((s) => s.value),
          },
        ],
        {
          x: chartX + 0.3,
          y: chartY + 0.12,
          w: chartW - 0.6,
          h: chartH - 0.24,
          holeSize: 56,
          showLegend: true,
          legendPos: 'r',
          legendFontSize: 12,
          showValue: true,
          showPercent: true,
          dataLabelFontSize: 11,
          dataLabelColor: K_COLORS.inkPrimary,
          chartColors: nonZeroSlices.map((s) => s.color),
        }
      );
    } else {
      slide.addText('Belum ada distribusi status project untuk ditampilkan.', {
        x: chartX,
        y: 3.6,
        w: chartW,
        h: 0.65,
        fontFace: FONT_BODY,
        fontSize: 15,
        color: K_COLORS.inkMuted,
        align: 'center',
      });
    }

    slide.addText('PRIORITAS UTAMA', {
      x: sideX,
      y: 1.88,
      w: sideW,
      h: 0.28,
      fontFace: FONT_DISPLAY,
      fontSize: 11,
      bold: true,
      color: K_COLORS.brandRed,
      charSpacing: 0.7,
      margin: 0,
    });

    const top3 = report.picProjectRows.slice(0, 3);
    if (top3.length > 0) {
      top3.forEach((p, idx) => {
        const yOff = 2.34 + idx * 1.38;
        if (idx > 0) {
          slide.addShape(pptx.ShapeType.line, {
            x: sideX,
            y: yOff - 0.16,
            w: sideW,
            h: 0,
            line: { color: K_COLORS.stageLightLine, width: 0.6 },
          });
        }
        const statusGlyph = p.effectiveStatus === 'Overdue' ? '! ' : p.effectiveStatus === 'Completed' ? '✓ ' : '◷ ';
        slide.addText(`${statusGlyph}${clipText(p.kodeProject, 18)} · ${p.progress}%`, {
          x: sideX,
          y: yOff,
          w: sideW,
          h: 0.28,
          fontFace: FONT_DISPLAY,
          fontSize: 11.5,
          bold: true,
          color: p.effectiveStatus === 'Overdue' ? K_COLORS.brandRed : K_COLORS.inkMuted,
          margin: 0,
        });
        slide.addText(clipText(p.namaProject, 30), {
          x: sideX,
          y: yOff + 0.34,
          w: sideW,
          h: 0.66,
          fontFace: FONT_BODY,
          fontSize: 14,
          bold: true,
          color: K_COLORS.inkPrimary,
          valign: 'top',
          margin: 0,
        });
      });
    } else {
      slide.addText('Tidak ada project aktif pada rentang ini.', {
        x: sideX,
        y: 2.4,
        w: sideW,
        h: 0.6,
        fontFace: FONT_BODY,
        fontSize: 14,
        color: K_COLORS.inkMuted,
        margin: 0,
      });
    }
  }

  addKeynoteFooter(slide, pageNumber, totalPages, false);

  slide.addNotes(
    `Slide 03 — Peta Performa (${report.meta.shortLabel}):\n` +
      `Grafik native di sisi kiri menampilkan perbandingan utama secara visual; tabel rincian scorecard & beban tim tersedia pada Lampiran Data.`
  );
}

/**
 * Slide 4: Dark Spotlight — Core Challenge (<= 65 words, >= 14pt body, Visual 3-Node Bottleneck Flow)
 */
function buildKeynoteChallengeDarkSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: K_COLORS.stageDarkAlt };
  addTopBrandRibbon(pptx, slide, true);

  const { counts, scheduleCreep } = report.watchlist;
  const topStage = report.topBottlenecks[0];

  slide.addText('03. TANTANGAN  ·  RISIKO', {
    x: MARGIN_X,
    y: 0.46,
    w: CONTENT_W,
    h: 0.28,
    fontFace: FONT_DISPLAY,
    fontSize: 11,
    bold: true,
    color: K_COLORS.brandGold,
    charSpacing: 1.0,
    margin: 0,
  });

  const headline =
    counts.overdue > 0
      ? `${counts.overdue} project terlambat menjadi prioritas akselerasi.`
      : counts.dueSoon > 0
      ? `${counts.dueSoon} project jatuh tempo ≤14 hari perlu pengawalan.`
      : topStage
      ? `Antrean terbesar di Tahap ${topStage.stageNumber}: ${clipText(topStage.stageName, 26)}.`
      : '✓ Tidak ada keterlambatan ataupun bottleneck kritis.';

  slide.addText(headline, {
    x: MARGIN_X,
    y: 0.82,
    w: CONTENT_W,
    h: 0.72,
    fontFace: FONT_DISPLAY,
    fontSize: 24,
    bold: true,
    color: K_COLORS.inkOnDark,
    valign: 'top',
    margin: 0,
  });

  // Left Dramatic Hero Risk Counter
  const heroVal = counts.overdue > 0 ? counts.overdue : counts.all;
  const heroColor =
    counts.overdue > 0
      ? K_COLORS.brandRedBright
      : counts.all > 0
      ? K_COLORS.amberBright
      : K_COLORS.emeraldBright;
  const heroSymbol = counts.overdue > 0 ? '! ' : counts.all > 0 ? '◷ ' : '✓ ';

  slide.addText(`${heroVal}`, {
    x: MARGIN_X,
    y: 1.72,
    w: 4.1,
    h: 1.85,
    fontFace: FONT_DISPLAY,
    fontSize: 92,
    bold: true,
    color: heroColor,
    valign: 'middle',
    margin: 0,
  });

  slide.addText(
    `${heroSymbol}${counts.overdue > 0 ? 'Project Terlambat' : 'Project Watchlist'}`,
    {
      x: MARGIN_X,
      y: 3.62,
      w: 4.2,
      h: 0.42,
      fontFace: FONT_DISPLAY,
      fontSize: 16,
      bold: true,
      color: K_COLORS.inkOnDark,
      margin: 0,
    }
  );

  slide.addText(`≤14 hari: ${counts.dueSoon}  ·  Extend YTD: ${scheduleCreep.extendedProjectsCount}`, {
    x: MARGIN_X,
    y: 4.12,
    w: 4.25,
    h: 0.42,
    fontFace: FONT_BODY,
    fontSize: 14,
    color: K_COLORS.inkOnDarkBody,
    margin: 0,
  });

  // Vertical hairline divider
  slide.addShape(pptx.ShapeType.line, {
    x: 5.26,
    y: 1.82,
    w: 0,
    h: 3.22,
    line: { color: K_COLORS.stageDarkLine, width: 0.75 },
  });

  // Right: Top 3 Ultra-Scannable Critical Escalations (>= 14pt titles, compact word budget)
  const rightX = 5.62;
  const rightW = SLIDE_W - MARGIN_X - rightX;
  const topRisks = report.watchlist.items.slice(0, 3);

  slide.addText(
    topRisks.length > 0 ? 'TOP 3 ESKALASI' : 'STATUS KENDALI JADWAL',
    {
      x: rightX,
      y: 1.76,
      w: rightW,
      h: 0.28,
      fontFace: FONT_DISPLAY,
      fontSize: 11,
      bold: true,
      color: K_COLORS.brandGold,
      charSpacing: 0.8,
      margin: 0,
    }
  );

  if (topRisks.length > 0) {
    topRisks.forEach((item, idx) => {
      const yRow = 2.18 + idx * 0.98;
      if (idx > 0) {
        slide.addShape(pptx.ShapeType.line, {
          x: rightX,
          y: yRow - 0.1,
          w: rightW,
          h: 0,
          line: { color: K_COLORS.stageDarkLine, width: 0.6 },
        });
      }
      const tag = formatKeynoteOverdueTag(item);

      slide.addText(`${clipText(item.project.kodeProject || '-', 20)} · ${item.project.section}`, {
        x: rightX,
        y: yRow,
        w: rightW - 2.25,
        h: 0.28,
        fontFace: FONT_DISPLAY,
        fontSize: 11.5,
        bold: true,
        color: K_COLORS.inkOnDarkMuted,
        margin: 0,
      });
      slide.addText(tag, {
        x: rightX + rightW - 2.25,
        y: yRow,
        w: 2.25,
        h: 0.28,
        fontFace: FONT_DISPLAY,
        fontSize: 11.5,
        bold: true,
        color: item.primaryCategory === 'overdue' ? K_COLORS.brandRedBright : K_COLORS.amberBright,
        align: 'right',
        margin: 0,
      });
      slide.addText(clipText(item.project.namaProject || '-', 32), {
        x: rightX,
        y: yRow + 0.32,
        w: rightW,
        h: 0.42,
        fontFace: FONT_BODY,
        fontSize: 15,
        bold: true,
        color: K_COLORS.inkOnDark,
        valign: 'top',
        margin: 0,
      });
    });
  } else {
    slide.addText('✓ Seluruh project aktif berjalan sesuai target SLA.', {
      x: rightX,
      y: 2.45,
      w: rightW,
      h: 0.75,
      fontFace: FONT_BODY,
      fontSize: 16,
      bold: true,
      color: K_COLORS.emeraldBright,
      margin: 0,
    });
  }

  // Bottom 4-Phase End-to-End SLA Pipeline Hotspot Infographic (100% native editable shapes)
  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X,
    y: 5.18,
    w: CONTENT_W,
    h: 0,
    line: { color: K_COLORS.stageDarkLine, width: 0.75 },
  });

  renderSlaFourPhaseInfographic(pptx, slide, report.slaFourPhases, {
    x: MARGIN_X,
    y: 5.36,
    w: CONTENT_W,
    h: 1.38,
    theme: 'dark',
    density: 'keynote',
  });

  addKeynoteFooter(slide, pageNumber, totalPages, true);

  // Full detailed risk notes for presenter during Q&A
  const riskNotes = topRisks
    .map((item, i) => {
      const stageTxt =
        item.activeStage.stageNumber > 0
          ? `Tahap ${item.activeStage.stageNumber}: ${item.activeStage.stageName}`
          : item.activeStage.stageName || ((item.project.progress || 0) >= 100 ? 'Semua Tahap Selesai' : 'Belum dimulai');
      return `${i + 1}. ${item.project.kodeProject} (${item.project.section} / ${item.project.pic || 'TBD'}) — ${item.project.namaProject} | ${formatKeynoteOverdueTag(item)} | ${stageTxt} | Progres ${item.project.progress || 0}% | Target ${item.project.targetPenyelesaian || item.project.targetNote || 'TBD'}`;
    })
    .join('\n');

  const queueHotspotPhase = report.slaFourPhases.find((p) => p.isHotspot);
  const delayHotspotPhase = report.slaFourPhases.find((p) => p.isDelayHotspot);

  slide.addNotes(
    `Slide 04 — Fokus Tantangan & Bottleneck:\n` +
      `- Total ${counts.all} project aktif dalam watchlist (${counts.overdue} terlambat, ${counts.dueSoon} jatuh tempo ≤14 hari, ${counts.extended} extend aktif; Total Extend YTD ${scheduleCreep.extendedProjectsCount} project, rata-rata geser +${scheduleCreep.avgShiftDays} hari).\n` +
      (queueHotspotPhase
        ? `- Hotspot Volume Antrean: Fase ${queueHotspotPhase.stageRange} (${queueHotspotPhase.title}) — ${queueHotspotPhase.activeQueueCount} antrean aktif.\n`
        : '') +
      (delayHotspotPhase
        ? `- Hotspot Durasi Delay: Fase ${delayHotspotPhase.stageRange} (${delayHotspotPhase.title}) — rata-rata delay +${delayHotspotPhase.avgDelayWorkingDays} hari kerja.\n`
        : '') +
      (topStage
        ? `- Detail tahap teratas: Tahap ${topStage.stageNumber} (${topStage.stageName}) — ${topStage.activeWaitingCount} antrean aktif${topStage.avgDelayWorkingDays > 0 ? `, rata-rata delay ${topStage.avgDelayWorkingDays} hari kerja` : ''}.\n`
        : '') +
      (riskNotes ? `\nRincian 3 Eskalasi Teratas:\n${riskNotes}\n` : '') +
      `\nDaftar lengkap tersedia pada slide Lampiran Data di belakang presentasi.`
  );
}

/**
 * Slide 5: KPI Trajectory — Spacious Combo Line Chart + Projector-Ready >=14pt Insights
 */
function buildKeynoteKpiTrajectorySlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: K_COLORS.stageLight };
  addTopBrandRibbon(pptx, slide, true);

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

  slide.addText(`04. LINTASAN KINERJA  ·  TREN KPI ${modeText.toUpperCase()}`, {
    x: MARGIN_X,
    y: 0.46,
    w: CONTENT_W,
    h: 0.28,
    fontFace: FONT_DISPLAY,
    fontSize: 11,
    bold: true,
    color: K_COLORS.brandRed,
    charSpacing: 1.0,
    margin: 0,
  });

  const headline = isZeroProjectEmpty
    ? 'Belum ada data skor KPI pada periode ini.'
    : hasIncompleteKpiInputs
    ? `KPI parsial ${report.trendSeries.latestScore.toFixed(1)} — review KPI belum lengkap.`
    : scoreDelta >= 0
    ? `✓ Skor KPI ${report.trendSeries.latestScore.toFixed(1)}, melampaui target ideal 80.0.`
    : `Skor KPI ${report.trendSeries.latestScore.toFixed(1)}, terpaut ${Math.abs(scoreDelta)} poin dari 80.0.`;

  slide.addText(headline, {
    x: MARGIN_X,
    y: 0.82,
    w: CONTENT_W,
    h: 0.76,
    fontFace: FONT_DISPLAY,
    fontSize: 22,
    bold: true,
    color: K_COLORS.inkPrimary,
    valign: 'top',
    margin: 0,
  });

  const chartX = MARGIN_X;
  const chartY = 1.72;
  const chartW = 7.55;
  const chartH = 4.9;
  const sideX = MARGIN_X + chartW + 0.5;
  const sideW = CONTENT_W - chartW - 0.5;

  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X + chartW + 0.24,
    y: 1.82,
    w: 0,
    h: 4.72,
    line: { color: K_COLORS.stageLightLine, width: 0.75 },
  });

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
          dataLabelFontSize: 10.5,
          dataLabelColor: K_COLORS.inkPrimary,
          lineSmooth: false,
          lineSize: 3,
          chartColors: [K_COLORS.brandRed],
        },
      },
      {
        type: pptx.ChartType.line,
        data: [{ name: 'Target Ideal (80.0)', labels, values: idealVals }],
        options: {
          showValue: false,
          lineSmooth: false,
          lineDash: 'dash',
          lineSize: 2,
          chartColors: [K_COLORS.slateMuted],
        },
      },
    ];

    const comboOpts: PptxGenJS.IChartOpts = {
      x: chartX,
      y: chartY,
      w: chartW,
      h: chartH,
      valAxisMinVal: 0,
      valAxisMaxVal: 100,
      valAxisMajorUnit: 20,
      showLegend: true,
      legendPos: 't',
      legendFontSize: 11,
      catAxisLabelFontSize: 11,
      valAxisLabelFontSize: 10.5,
    };

    slide.addChart(comboSeries, undefined as unknown as [], comboOpts);
  } else {
    slide.addText('Belum ada data skor KPI pada rentang periode terpilih.', {
      x: chartX,
      y: 3.6,
      w: chartW,
      h: 0.65,
      fontFace: FONT_BODY,
      fontSize: 15,
      color: K_COLORS.inkMuted,
      align: 'center',
    });
  }

  // Right Top: Bold KPI Numeral + Accurate Focus Lever
  slide.addText(
    hasIncompleteKpiInputs
      ? `SKOR PARSIAL (${refMonthId.toUpperCase()})`
      : `SKOR TERKINI (${refMonthId.toUpperCase()})`,
    {
      x: sideX,
      y: 1.82,
      w: sideW,
      h: 0.26,
      fontFace: FONT_DISPLAY,
      fontSize: 11,
      bold: true,
      color: hasIncompleteKpiInputs ? K_COLORS.amber : K_COLORS.inkMuted,
      charSpacing: 0.7,
      margin: 0,
    }
  );

  slide.addText(report.trendSeries.latestScore.toFixed(1), {
    x: sideX,
    y: 2.1,
    w: sideW,
    h: 0.88,
    fontFace: FONT_DISPLAY,
    fontSize: 52,
    bold: true,
    color: isZeroProjectEmpty
      ? K_COLORS.inkMuted
      : report.trendSeries.latestScore >= 80
      ? K_COLORS.emerald
      : hasIncompleteKpiInputs
      ? K_COLORS.amber
      : K_COLORS.brandRed,
    margin: 0,
  });

  const isWeakestMissingInput =
    Boolean(weakest) &&
    ((weakest.key === 'benefit' && report.kpiAudit.missingBenefitCount > 0) ||
      (weakest.key === 'sensoric' && report.kpiAudit.missingSensoricCount > 0) ||
      (weakest.category === 'Support' && report.kpiAudit.missingSupportEmployees.length > 0));

  const leverLine = isZeroProjectEmpty
    ? 'Menunggu evaluasi KPI'
    : hasIncompleteKpiInputs && isWeakestMissingInput
    ? 'Prioritas: Tutup Input Review KPI'
    : weakest
    ? `Fokus #1: ${clipText(weakest.label.replace(`(${report.kpiAudit.referenceMonthName})`, `(${refMonthId})`), 22)} (${weakest.avgAch}%)`
    : 'Menunggu evaluasi KPI';

  slide.addText(leverLine, {
    x: sideX,
    y: 3.04,
    w: sideW,
    h: 0.38,
    fontFace: FONT_BODY,
    fontSize: 13.5,
    bold: true,
    color: hasIncompleteKpiInputs && isWeakestMissingInput ? K_COLORS.amber : K_COLORS.inkSecondary,
    margin: 0,
  });

  slide.addShape(pptx.ShapeType.line, {
    x: sideX,
    y: 3.54,
    w: sideW,
    h: 0,
    line: { color: K_COLORS.stageLightLine, width: 0.75 },
  });

  // Right Bottom: Native Editable KPI Gap Anatomy Infographic (Target 80 Gauge + 3 Readiness Bars)
  renderKpiGapAnatomyInfographic(pptx, slide, report.kpiGapAnatomy, {
    x: sideX,
    y: 3.74,
    w: sideW,
    h: 2.94,
    density: 'keynote',
  });

  addKeynoteFooter(slide, pageNumber, totalPages, false);

  slide.addNotes(
    `Slide 05 — Lintasan Tren KPI (${modeText}):\n` +
      `- Skor terkini (${refMonthId}): ${report.trendSeries.latestScore.toFixed(1)} vs target 80.0${hasIncompleteKpiInputs ? ' (bersifat sementara karena review Benefit/Sensorik atau Data Pendukung belum lengkap)' : ''}.\n` +
      `- Komponen terlemah: ${weakest ? `${weakest.label} (${weakest.avgAch}%, ${weakest.category})` : '-'}.\n` +
      `- Rincian kelengkapan data: Benefit belum terisi ${report.kpiAudit.missingBenefitCount} project, Sensorik belum terisi ${report.kpiAudit.missingSensoricCount} project, Data Pendukung ${refMonthId} belum lengkap untuk ${report.kpiAudit.missingSupportEmployees.length} PIC.`
  );
}

/**
 * Slide 6: High-Impact Closing Stage Slide — 3 Crisp Numbered Pillars (<= 65 words, >= 14.5pt body)
 */
function buildKeynoteClosingSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: K_COLORS.stageDark };
  addTopBrandRibbon(pptx, slide, false);

  slide.addText(`05. LANGKAH BERIKUTNYA  ·  ${report.meta.audienceLabel.toUpperCase()}`, {
    x: MARGIN_X,
    y: 0.52,
    w: CONTENT_W,
    h: 0.28,
    fontFace: FONT_DISPLAY,
    fontSize: 11,
    bold: true,
    color: K_COLORS.brandGold,
    charSpacing: 1.0,
    margin: 0,
  });

  const closingHeadline =
    report.hierarchyLevel === 'BOD'
      ? 'Tiga Fokus Keputusan untuk Akselerasi R&D'
      : report.hierarchyLevel === 'SECTION'
      ? `Tiga Prioritas Percepatan Section ${report.sectionScope}`
      : 'Tiga Prioritas Kerja & Dukungan Utama';

  slide.addText(closingHeadline, {
    x: MARGIN_X,
    y: 0.9,
    w: CONTENT_W,
    h: 0.78,
    fontFace: FONT_DISPLAY,
    fontSize: 28,
    bold: true,
    color: K_COLORS.inkOnDark,
    margin: 0,
  });

  const pillarAccent = [K_COLORS.brandGold, K_COLORS.brandRedBright, K_COLORS.emeraldBright];
  const colGap = 0.52;
  const colW = (CONTENT_W - colGap * 2) / 3;

  report.actionPlanBlocks.slice(0, 3).forEach((block, idx) => {
    const cx = MARGIN_X + idx * (colW + colGap);
    const cleanTitle = block.keynoteTitle || block.title.replace(/^\d+\.\s*/, '');

    if (idx > 0) {
      slide.addShape(pptx.ShapeType.line, {
        x: cx - colGap / 2,
        y: 2.08,
        w: 0,
        h: 3.45,
        line: { color: K_COLORS.stageDarkLine, width: 0.75 },
      });
    }

    slide.addText(`0${idx + 1}`, {
      x: cx,
      y: 1.96,
      w: colW,
      h: 0.78,
      fontFace: FONT_DISPLAY,
      fontSize: 42,
      bold: true,
      color: pillarAccent[idx] || K_COLORS.brandGold,
      margin: 0,
    });

    slide.addText(cleanTitle, {
      x: cx,
      y: 2.86,
      w: colW,
      h: 0.68,
      fontFace: FONT_DISPLAY,
      fontSize: 16.5,
      bold: true,
      color: K_COLORS.inkOnDark,
      valign: 'top',
      wrap: true,
      margin: 0,
    });

    // Dedicated whole-sentence Keynote takeaway (zero mid-word truncation; full bullets in Speaker Notes)
    const crispAction = block.keynoteTakeaway || condenseKeynotePillarPoint(block.bullets[0] || '');
    slide.addText(crispAction, {
      x: cx,
      y: 3.68,
      w: colW,
      h: 1.95,
      fontFace: FONT_BODY,
      fontSize: 14.5,
      color: K_COLORS.inkOnDarkBody,
      valign: 'top',
      wrap: true,
      margin: 0,
    });
  });

  // Closing thank-you hairline + Official HokBen Emblem
  slide.addShape(pptx.ShapeType.line, {
    x: MARGIN_X,
    y: 5.98,
    w: CONTENT_W,
    h: 0,
    line: { color: K_COLORS.stageDarkLine, width: 0.75 },
  });

  slide.addImage({
    data: HOKBEN_LOGO_PNG_DATA_URI,
    x: MARGIN_X,
    y: 6.2,
    w: 0.88,
    h: 0.39,
  });

  const closingFooterMsg =
    report.keynoteAppendixSlideCount > 0
      ? 'Terima kasih  ·  Lampiran data tersedia untuk sesi Q&A.'
      : `Terima kasih  ·  ${report.presenterName}`;

  slide.addText(closingFooterMsg, {
    x: MARGIN_X + 1.04,
    y: 6.21,
    w: CONTENT_W - 1.04,
    h: 0.38,
    fontFace: FONT_BODY,
    fontSize: 14.5,
    bold: true,
    color: K_COLORS.inkOnDark,
    valign: 'middle',
    margin: 0,
  });

  addKeynoteFooter(slide, pageNumber, totalPages, true);

  // Preserve ALL detailed bullets inside Speaker Notes for presenter guidance
  slide.addNotes(
    `Slide 06 — Penutup & Tindak Lanjut (${report.meta.audienceLabel}):\n` +
      report.actionPlanBlocks
        .map((b) => `${b.title}:\n${b.bullets.map((x) => `  • ${x}`).join('\n')}`)
        .join('\n\n')
  );
}

/**
 * Optional Dark Chapter Divider separating Keynote story slides from Q&A Appendix tables
 */
function buildKeynoteAppendixDividerSlide(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  appendixLabels: string[],
  pageNumber: number,
  totalPages: number
) {
  const slide = pptx.addSlide();
  slide.background = { color: K_COLORS.stageDark };
  addTopBrandRibbon(pptx, slide, true);

  slide.addImage({
    data: HOKBEN_LOGO_PNG_DATA_URI,
    x: MARGIN_X,
    y: 1.4,
    w: 1.08,
    h: 0.48,
  });

  slide.addText('LAMPIRAN DATA  ·  SESI TANYA-JAWAB', {
    x: MARGIN_X,
    y: 2.22,
    w: CONTENT_W,
    h: 0.3,
    fontFace: FONT_DISPLAY,
    fontSize: 11.5,
    bold: true,
    color: K_COLORS.brandGold,
    charSpacing: 1.4,
    margin: 0,
  });

  slide.addText('Data Pendukung & Rincian Tabel', {
    x: MARGIN_X,
    y: 2.66,
    w: CONTENT_W,
    h: 0.92,
    fontFace: FONT_DISPLAY,
    fontSize: 38,
    bold: true,
    color: K_COLORS.inkOnDark,
    margin: 0,
  });

  slide.addShape(pptx.ShapeType.rect, {
    x: MARGIN_X,
    y: 3.74,
    w: 1.5,
    h: 0.06,
    fill: { color: K_COLORS.brandRed },
    line: { type: 'none' },
  });

  slide.addText(appendixLabels.join('  ·  '), {
    x: MARGIN_X,
    y: 4.06,
    w: CONTENT_W,
    h: 0.55,
    fontFace: FONT_BODY,
    fontSize: 15.5,
    color: K_COLORS.inkOnDarkBody,
    margin: 0,
  });

  addKeynoteFooter(slide, pageNumber, totalPages, true);

  slide.addNotes(
    `Slide Pembatas Lampiran Data.\nBagian berikut memuat tabel detail (${appendixLabels.join(', ')}) sebagai referensi saat sesi tanya-jawab.`
  );
}

export interface KeynoteAppendixBuilders {
  addSectionScorecard: (pageNumber: number) => number;
  addPicProjects: (startPage: number) => number;
  addWatchlistRisk: (startPage: number) => number;
  addTeamWorkload: (startPage: number) => number;
}

/**
 * Builds the complete Executive Keynote (TEDx-style) slide sequence:
 * 6 curated editorial stage slides (<=65 words, >=14pt body, official HokBen logo, visual bottleneck flow)
 * + optional Dark Divider & Q&A Appendix tables.
 */
export function buildKeynoteDeckSlides(
  pptx: PptxGenJS,
  report: DashboardPptReportData,
  appendixBuilders: KeynoteAppendixBuilders
): void {
  const totalPages = report.estimatedSlideCount;
  let currentPage = 1;

  // 1. Cinematic Dark Stage Cover
  buildKeynoteCoverSlide(pptx, report, totalPages);
  currentPage += 1;

  // 2. White Editorial Hero Number Spotlight
  buildKeynoteHeroNumberSlide(pptx, report, currentPage, totalPages);
  currentPage += 1;

  // 3. White Single-Visual Performance Story
  buildKeynotePerformanceVisualSlide(pptx, report, currentPage, totalPages);
  currentPage += 1;

  // 4. Dark Contrast Spotlight — Core Challenge & Visual Bottleneck Flow
  buildKeynoteChallengeDarkSlide(pptx, report, currentPage, totalPages);
  currentPage += 1;

  // 5. White Spacious KPI Trajectory
  buildKeynoteKpiTrajectorySlide(pptx, report, currentPage, totalPages);
  currentPage += 1;

  // 6. Dark High-Impact Closing — 3 Editorial Pillars
  buildKeynoteClosingSlide(pptx, report, currentPage, totalPages);
  currentPage += 1;

  // Optional Q&A Appendix Tables (reusing audited executive tables cleanly after closing slide)
  if (!report.includeKeynoteAppendix || report.keynoteAppendixSlideCount <= 0) {
    return;
  }

  const appendixLabels: string[] = [];
  if (report.hierarchyLevel === 'BOD' && report.includedSections.sectionScorecard) {
    appendixLabels.push('Scorecard Section');
  }
  if (report.hierarchyLevel === 'PIC' && report.includedSections.picProjects) {
    appendixLabels.push('Daftar Project PIC');
  }
  if (report.includedSections.watchlistRisk) {
    appendixLabels.push('Watchlist Risiko');
  }
  if (report.hierarchyLevel !== 'PIC' && report.includedSections.teamWorkload) {
    appendixLabels.push('Beban & Kinerja Tim');
  }

  buildKeynoteAppendixDividerSlide(pptx, report, appendixLabels, currentPage, totalPages);
  currentPage += 1;

  if (report.hierarchyLevel === 'BOD' && report.includedSections.sectionScorecard) {
    currentPage = appendixBuilders.addSectionScorecard(currentPage);
  }
  if (report.hierarchyLevel === 'PIC' && report.includedSections.picProjects) {
    currentPage = appendixBuilders.addPicProjects(currentPage);
  }
  if (report.includedSections.watchlistRisk) {
    currentPage = appendixBuilders.addWatchlistRisk(currentPage);
  }
  if (report.hierarchyLevel !== 'PIC' && report.includedSections.teamWorkload) {
    currentPage = appendixBuilders.addTeamWorkload(currentPage);
  }
}
