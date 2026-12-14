import PptxGenJS from 'pptxgenjs';
import { KpiGapAnatomy, SlaPhaseSummary } from './dashboardPptData';

const FONT_DISPLAY = 'Arial';
const FONT_BODY = 'Calibri';

const INFO_COLORS = {
  // Brand & semantic accents
  brandRed: 'D9232E',
  brandRedBright: 'FF6B74',
  brandRedSoft: 'FEF2F2',
  brandRedDarkFill: '2D161C',
  brandGold: 'FDB913',
  brandGoldDark: 'B45309',
  emerald: '047857',
  emeraldBright: '34D399',
  emeraldSoft: 'ECFDF5',
  amber: 'B45309',
  amberBright: 'FBBF24',
  amberSoft: 'FFFBEB',

  // Dark stage tokens (WCAG AAA)
  darkNode: '1D222E',
  darkBorder: '333C4F',
  darkTrack: '2A3142',
  darkPrimary: 'F8FAFC',
  darkBody: 'E2E8F0',
  darkMuted: 'CBD5E1',

  // Light canvas tokens (WCAG AAA)
  lightNode: 'F8FAFC',
  lightBorder: 'CBD5E1',
  lightTrack: 'E2E8F0',
  lightPrimary: '0F172A',
  lightBody: '334155',
  lightMuted: '475569',
  white: 'FFFFFF',
};

export interface SlaInfographicOpts {
  x: number;
  y: number;
  w: number;
  h: number;
  theme: 'dark' | 'light';
  /** 'keynote' uses projector-ready >=11pt/14pt typography; 'boardroom' uses compact board-pack sizing */
  density: 'keynote' | 'boardroom';
}

/**
 * Renders a 100% native-editable 4-Phase End-to-End R&D SLA Pipeline Infographic:
 * Phase 1 (T1–3) → Phase 2 (T4–6) → Phase 3 (T7–9) → Phase 4 (T10–14)
 * Highlights the primary bottleneck phase in HokBen Red + Gold hotspot badge + proportional bottom bar.
 */
export function renderSlaFourPhaseInfographic(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  phases: SlaPhaseSummary[],
  opts: SlaInfographicOpts
): void {
  const { x, y, w, h, theme, density } = opts;
  const isDark = theme === 'dark';
  const isKeynote = density === 'keynote';

  const count = Math.max(1, phases.length);
  const arrowW = isKeynote ? 0.34 : 0.24;
  const cardW = (w - arrowW * (count - 1)) / count;

  const maxQueue = Math.max(1, ...phases.map((p) => p.activeQueueCount));

  phases.forEach((phase, idx) => {
    const cx = x + idx * (cardW + arrowW);
    const isHot = phase.isHotspot;
    const isDelayOnlyHot = !isHot && Boolean(phase.isDelayHotspot);

    // 1. Native rounded card body (100% editable shape)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: cx,
      y,
      w: cardW,
      h,
      rectRadius: 0.08,
      fill: {
        color: isHot
          ? isDark
            ? INFO_COLORS.brandRedDarkFill
            : INFO_COLORS.brandRedSoft
          : isDelayOnlyHot
          ? isDark
            ? '2A2315'
            : INFO_COLORS.amberSoft
          : isDark
          ? INFO_COLORS.darkNode
          : INFO_COLORS.lightNode,
      },
      line: {
        color: isHot
          ? INFO_COLORS.brandRed
          : isDelayOnlyHot
          ? INFO_COLORS.brandGold
          : isDark
          ? INFO_COLORS.darkBorder
          : INFO_COLORS.lightBorder,
        width: isHot ? 1.75 : isDelayOnlyHot ? 1.35 : 0.85,
      },
    });

    // 2. Top color accent bar inside phase node
    slide.addShape(pptx.ShapeType.rect, {
      x: cx + 0.06,
      y: y + 0.05,
      w: cardW - 0.12,
      h: isKeynote ? 0.055 : 0.045,
      fill: {
        color: isHot
          ? INFO_COLORS.brandRed
          : isDelayOnlyHot || phase.activeQueueCount > 0
          ? INFO_COLORS.brandGold
          : isDark
          ? INFO_COLORS.darkBorder
          : INFO_COLORS.lightBorder,
      },
      line: { type: 'none' },
    });

    // 3. Top row: Stage Range (left) + Hotspot/Status symbol (right)
    const rangeTag = `${phase.stageRange}`;
    const statusBadge = isHot
      ? phase.isDelayHotspot
        ? '! HOTSPOT'
        : isKeynote
        ? '! HOTSPOT ANTREAN'
        : '! HOTSPOT'
      : isDelayOnlyHot
      ? isKeynote
        ? '◷ DELAY TERTINGGI'
        : '◷ DELAY MAX'
      : phase.activeQueueCount === 0
      ? '✓ Lancar'
      : `${phase.queueSharePct}%`;

    slide.addText(rangeTag, {
      x: cx + 0.12,
      y: y + (isKeynote ? 0.15 : 0.13),
      w: cardW * 0.36,
      h: isKeynote ? 0.24 : 0.2,
      fontFace: FONT_DISPLAY,
      fontSize: isKeynote ? 11 : 8.5,
      bold: true,
      color: isHot
        ? isDark
          ? INFO_COLORS.brandGold
          : INFO_COLORS.brandRed
        : isDelayOnlyHot
        ? isDark
          ? INFO_COLORS.amberBright
          : INFO_COLORS.amber
        : isDark
        ? INFO_COLORS.darkMuted
        : INFO_COLORS.lightMuted,
      margin: 0,
    });

    slide.addText(statusBadge, {
      x: cx + cardW * 0.34,
      y: y + (isKeynote ? 0.15 : 0.13),
      w: cardW * 0.66 - 0.12,
      h: isKeynote ? 0.24 : 0.2,
      fontFace: FONT_DISPLAY,
      fontSize: isKeynote ? 11 : 7.8,
      bold: true,
      color: isHot
        ? isDark
          ? INFO_COLORS.brandRedBright
          : INFO_COLORS.brandRed
        : isDelayOnlyHot
        ? isDark
          ? INFO_COLORS.amberBright
          : INFO_COLORS.amber
        : phase.activeQueueCount === 0
        ? isDark
          ? INFO_COLORS.emeraldBright
          : INFO_COLORS.emerald
        : isDark
        ? INFO_COLORS.darkMuted
        : INFO_COLORS.lightMuted,
      align: 'right',
      margin: 0,
    });

    // 4. Phase Title
    slide.addText(isKeynote ? phase.shortTitle : phase.title, {
      x: cx + 0.12,
      y: y + (isKeynote ? 0.42 : 0.35),
      w: cardW - 0.24,
      h: isKeynote ? 0.34 : 0.26,
      fontFace: FONT_DISPLAY,
      fontSize: isKeynote ? 14 : 9.5,
      bold: true,
      color: isDark ? INFO_COLORS.darkPrimary : INFO_COLORS.lightPrimary,
      margin: 0,
    });

    // 5. Queue & Delay Metric Line (uniform 'hari' unit)
    const metricText =
      phase.activeQueueCount > 0
        ? phase.avgDelayWorkingDays > 0
          ? `${phase.activeQueueCount} antrean · +${phase.avgDelayWorkingDays} hari`
          : `${phase.activeQueueCount} antrean aktif`
        : phase.delayedOccurrences > 0
        ? `0 aktif · +${phase.avgDelayWorkingDays} hari riw.`
        : '0 antrean';

    slide.addText(metricText, {
      x: cx + 0.12,
      y: y + (isKeynote ? 0.78 : 0.63),
      w: cardW - 0.24,
      h: isKeynote ? 0.3 : 0.24,
      fontFace: FONT_BODY,
      fontSize: isKeynote ? 12.5 : 8.3,
      bold: isHot || isDelayOnlyHot,
      color: isHot
        ? isDark
          ? INFO_COLORS.darkPrimary
          : INFO_COLORS.brandRed
        : isDelayOnlyHot
        ? isDark
          ? INFO_COLORS.amberBright
          : INFO_COLORS.amber
        : isDark
        ? INFO_COLORS.darkBody
        : INFO_COLORS.lightBody,
      margin: 0,
    });

    // 6. Bottom proportional intensity track + bar (native visual density indicator)
    const barTrackX = cx + 0.12;
    const barTrackW = cardW - 0.24;
    const barH = isKeynote ? 0.09 : 0.07;
    const barY = y + h - (isKeynote ? 0.18 : 0.14);

    slide.addShape(pptx.ShapeType.roundRect, {
      x: barTrackX,
      y: barY,
      w: barTrackW,
      h: barH,
      rectRadius: 0.04,
      fill: { color: isDark ? INFO_COLORS.darkTrack : INFO_COLORS.lightTrack },
      line: { type: 'none' },
    });

    if (phase.activeQueueCount > 0) {
      const fillRatio = Math.max(0.12, Math.min(1, phase.activeQueueCount / maxQueue));
      slide.addShape(pptx.ShapeType.roundRect, {
        x: barTrackX,
        y: barY,
        w: barTrackW * fillRatio,
        h: barH,
        rectRadius: 0.04,
        fill: { color: isHot ? INFO_COLORS.brandRed : INFO_COLORS.brandGold },
        line: { type: 'none' },
      });
    }

    // 7. Directional Connector Arrow between consecutive phases
    if (idx < count - 1) {
      slide.addText('→', {
        x: cx + cardW,
        y: y + h * 0.24,
        w: arrowW,
        h: h * 0.52,
        fontFace: FONT_DISPLAY,
        fontSize: isKeynote ? 18 : 13,
        bold: true,
        color: INFO_COLORS.brandGold,
        align: 'center',
        valign: 'middle',
        margin: 0,
      });
    }
  });
}

export interface KpiGapAnatomyOpts {
  x: number;
  y: number;
  w: number;
  h: number;
  density: 'keynote' | 'boardroom';
}

/**
 * Renders a 100% native-editable KPI Gap Anatomy Infographic:
 * 1) Target 80.0 Gauge Bar showing recorded KPI score against a crisp vertical 80.0 benchmark marker
 * 2) Three exact Data Readiness mini-bars (Review Benefit, Review Sensorik, Data Pendukung)
 *    so executives immediately distinguish incomplete inputs from true performance gaps.
 */
export function renderKpiGapAnatomyInfographic(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  anatomy: KpiGapAnatomy,
  opts: KpiGapAnatomyOpts
): void {
  const { x, y, w, h, density } = opts;
  const isKeynote = density === 'keynote';

  // Section 1: Target 80.0 Visual Gauge Track
  const gaugeLabelY = y;
  const statusTag =
    anatomy.readinessStatus === 'empty'
      ? 'Belum ada data'
      : anatomy.isOnTarget
      ? `✓ +${anatomy.surplusAboveTarget} di atas 80`
      : anatomy.readinessStatus === 'incomplete'
      ? `◷ -${anatomy.gapToTarget} (Sementara)`
      : `▼ -${anatomy.gapToTarget} ke target`;

  const statusColor =
    anatomy.readinessStatus === 'empty'
      ? INFO_COLORS.lightMuted
      : anatomy.isOnTarget
      ? INFO_COLORS.emerald
      : anatomy.readinessStatus === 'incomplete'
      ? INFO_COLORS.amber
      : INFO_COLORS.brandRed;

  slide.addText(
    isKeynote ? 'POSISI VS TARGET 80' : `Anatomi Gap vs Target 80.0`,
    {
      x,
      y: gaugeLabelY,
      w: w * 0.56,
      h: isKeynote ? 0.24 : 0.22,
      fontFace: FONT_DISPLAY,
      fontSize: isKeynote ? 11 : 9,
      bold: true,
      color: INFO_COLORS.lightMuted,
      margin: 0,
    }
  );

  slide.addText(statusTag, {
    x: x + w * 0.45,
    y: gaugeLabelY,
    w: w * 0.55,
    h: isKeynote ? 0.24 : 0.22,
    fontFace: FONT_BODY,
    fontSize: isKeynote ? 11.5 : 8.8,
    bold: true,
    color: statusColor,
    align: 'right',
    margin: 0,
  });

  // Gauge Bar Geometry (0..100 scale, target marker strictly at 80%)
  const barY = gaugeLabelY + (isKeynote ? 0.34 : 0.28);
  const barH = isKeynote ? 0.24 : 0.2;
  const targetMarkerX = x + w * 0.8;

  // Background 0..100 Track
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y: barY,
    w,
    h: barH,
    rectRadius: 0.06,
    fill: { color: INFO_COLORS.lightTrack },
    line: { type: 'none' },
  });

  // Highlighted Gap Zone between recordedScore and Target 80 (soft amber if incomplete, soft rose if complete)
  if (!anatomy.isOnTarget && anatomy.readinessStatus !== 'empty' && anatomy.recordedScore < 80) {
    const startX = x + w * (anatomy.recordedScore / 100);
    const gapW = Math.max(0.05, targetMarkerX - startX);
    slide.addShape(pptx.ShapeType.rect, {
      x: startX,
      y: barY + 0.02,
      w: gapW,
      h: barH - 0.04,
      fill: {
        color:
          anatomy.readinessStatus === 'incomplete'
            ? 'FDE68A'
            : 'FECACA',
      },
      line: { type: 'none' },
    });
  }

  // Recorded KPI Solid Bar
  if (anatomy.recordedScore > 0) {
    const fillW = Math.max(0.08, w * (Math.min(100, anatomy.recordedScore) / 100));
    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y: barY,
      w: fillW,
      h: barH,
      rectRadius: 0.06,
      fill: {
        color: anatomy.isOnTarget ? INFO_COLORS.emerald : INFO_COLORS.brandRed,
      },
      line: { type: 'none' },
    });
  }

  // Crisp Vertical Target 80.0 Benchmark Marker Line
  slide.addShape(pptx.ShapeType.line, {
    x: targetMarkerX,
    y: barY - 0.05,
    w: 0,
    h: barH + 0.1,
    line: { color: INFO_COLORS.lightPrimary, width: 1.5 },
  });

  // Scale caption underneath gauge
  const scaleY = barY + barH + 0.04;
  slide.addText(`Skor ${anatomy.recordedScore.toFixed(1)}`, {
    x,
    y: scaleY,
    w: w * 0.55,
    h: isKeynote ? 0.22 : 0.18,
    fontFace: FONT_BODY,
    fontSize: isKeynote ? 11 : 8,
    bold: true,
    color: INFO_COLORS.lightPrimary,
    margin: 0,
  });
  slide.addText('Target 80', {
    x: targetMarkerX - 0.52,
    y: scaleY,
    w: 1.04,
    h: isKeynote ? 0.22 : 0.18,
    fontFace: FONT_DISPLAY,
    fontSize: isKeynote ? 11 : 8,
    bold: true,
    color: INFO_COLORS.lightMuted,
    align: 'center',
    margin: 0,
  });

  // Section 2: 3 Exact Data-Readiness Mini-Bars (Benefit, Sensorik, Support)
  const readinessStartY = scaleY + (isKeynote ? 0.36 : 0.28);
  const availH = Math.max(0.9, y + h - readinessStartY);
  const rowStep = availH / Math.max(1, anatomy.readinessBars.length);

  anatomy.readinessBars.forEach((bar, idx) => {
    const ry = readinessStartY + idx * rowStep;
    const barColor =
      bar.status === 'complete'
        ? INFO_COLORS.emerald
        : bar.status === 'partial'
        ? INFO_COLORS.amber
        : INFO_COLORS.brandRed;
    const glyph =
      bar.status === 'complete' ? '✓' : bar.status === 'partial' ? '◷' : '!';

    const labelText = isKeynote ? bar.shortLabel : bar.label;
    const valueText =
      bar.totalCount > 0
        ? `${glyph} ${bar.completionPct}%`
        : anatomy.readinessStatus === 'empty'
        ? '—'
        : '✓ 100%';

    slide.addText(labelText, {
      x,
      y: ry,
      w: w * 0.65,
      h: isKeynote ? 0.24 : 0.19,
      fontFace: FONT_BODY,
      fontSize: isKeynote ? 12 : 8.5,
      bold: true,
      color: INFO_COLORS.lightBody,
      margin: 0,
    });

    slide.addText(
      isKeynote
        ? valueText
        : `${valueText} (${bar.filledCount}/${bar.totalCount})`,
      {
        x: x + w * 0.5,
        y: ry,
        w: w * 0.5,
        h: isKeynote ? 0.24 : 0.19,
        fontFace: FONT_DISPLAY,
        fontSize: isKeynote ? 12 : 8.5,
        bold: true,
        color: barColor,
        align: 'right',
        margin: 0,
      }
    );

    // Thin readiness bar track
    const miniY = ry + (isKeynote ? 0.26 : 0.21);
    const miniH = isKeynote ? 0.1 : 0.08;
    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y: miniY,
      w,
      h: miniH,
      rectRadius: 0.04,
      fill: { color: INFO_COLORS.lightTrack },
      line: { type: 'none' },
    });

    if (bar.completionPct > 0) {
      slide.addShape(pptx.ShapeType.roundRect, {
        x,
        y: miniY,
        w: Math.max(0.08, w * (bar.completionPct / 100)),
        h: miniH,
        rectRadius: 0.04,
        fill: { color: barColor },
        line: { type: 'none' },
      });
    }
  });
}
