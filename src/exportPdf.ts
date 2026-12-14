import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { EmployeeSupportData, Project, Role } from './types';
import {
  MONTHS,
  buildCumulativeMonthlyKPI,
  getEffectiveProjectStatus,
  getProjectKPI,
} from './utils';

const formatTargetDate = (dateStr: string) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime())
    ? dateStr
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const KPI_ROWS = [
  { label: 'Timeline Accuracy', weight: '15%', key: 'timeline' },
  { label: 'Benefit', weight: '15%', key: 'benefit' },
  { label: 'Sensoric Test level', weight: '10%', key: 'sensoric' },
  { label: 'Speed', weight: '10%', key: 'speed' },
  { label: 'Productivity level', weight: '10%', key: 'prod' },
  { label: 'Improvement level (Kaizen)', weight: '5%', key: 'imp' },
  { label: 'SLA Tasks', weight: '5%', key: 'sla' },
  { label: 'Sistem Compliance', weight: '10%', key: 'comp' },
  { label: 'Basic Principle', weight: '10%', key: 'basic' },
  { label: 'Documentation', weight: '10%', key: 'doc' },
  { label: 'Responsiveness', weight: '20% (of 20%)', key: 'resp' },
  { label: 'Positivity', weight: '20% (of 20%)', key: 'pos' },
  { label: 'Excellence', weight: '20% (of 20%)', key: 'exc' },
  { label: 'Compassion', weight: '20% (of 20%)', key: 'compas' },
  { label: 'Teamwork', weight: '20% (of 20%)', key: 'team' },
] as const;

export function exportToPDF(projects: Project[], role: Role, year: string = 'All') {
  const doc = new jsPDF('landscape');

  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, doc.internal.pageSize.width, 40, 'F');

  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`R&D Performance Report (${year === 'All' ? 'All Years' : year})`, 14, 21);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Role: ${role} • Total Projects: ${projects.length}`, 14, 30);
  doc.text(
    `Exported: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}`,
    doc.internal.pageSize.width - 14,
    30,
    { align: 'right' }
  );

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 36, doc.internal.pageSize.width - 14, 36);

  const tableData = projects.map((p) => {
    const kpi = getProjectKPI(p);
    return [
      p.kodeProject,
      p.namaProject,
      p.section,
      p.kategori,
      p.pic,
      getEffectiveProjectStatus(p),
      `${p.progress}%`,
      p.targetPenyelesaian ? formatTargetDate(p.targetPenyelesaian) : p.targetNote || '—',
      p.delayDays,
      kpi.timeline,
      kpi.benefit,
      kpi.sensoric,
      kpi.comp,
      kpi.speed,
      kpi.basic,
    ];
  });

  autoTable(doc, {
    startY: 45,
    head: [
      [
        'Code',
        'Project Name',
        'Sec',
        'Cat',
        'PIC',
        'Status',
        'Prog',
        'Target',
        'Dly',
        'Time',
        'Ben',
        'Sens',
        'Comp',
        'Spd',
        'Bsc',
      ],
    ],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.5,
      lineColor: [241, 245, 249],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fontSize: 7,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250],
    },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold', textColor: [71, 85, 105] },
      1: { cellWidth: 52 },
      2: { cellWidth: 12, halign: 'center' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 24 },
      5: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 20, halign: 'center' },
      8: { cellWidth: 10, halign: 'center' },
      9: { cellWidth: 12, halign: 'center' },
      10: { cellWidth: 12, halign: 'center' },
      11: { cellWidth: 12, halign: 'center' },
      12: { cellWidth: 12, halign: 'center' },
      13: { cellWidth: 12, halign: 'center' },
      14: { cellWidth: 12, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const status = data.cell.raw;
        if (status === 'Completed') {
          data.cell.styles.textColor = [16, 185, 129];
        } else if (status === 'On-Going') {
          data.cell.styles.textColor = [245, 158, 11];
        } else if (status === 'Overdue') {
          data.cell.styles.textColor = [244, 63, 94];
        } else if (status === 'Hold/Cancel') {
          data.cell.styles.textColor = [148, 163, 184];
        }
      }
    },
  });

  const pageCount = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Page ${i} of ${pageCount}`,
      doc.internal.pageSize.width - 14,
      doc.internal.pageSize.height - 10,
      { align: 'right' }
    );
  }

  doc.save(
    `Report_${year}_${role.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`
  );
}

export function exportKPIToPDF(
  projects: Project[],
  manualKPIs: Record<string, EmployeeSupportData>,
  employee: string,
  year: string
) {
  const cumulative = buildCumulativeMonthlyKPI(projects, employee, manualKPIs, year);
  const doc = new jsPDF('landscape');

  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, doc.internal.pageSize.width, 36, 'F');
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Individual KPI Matrix - ${employee} (${year === 'All' ? 'All Years' : year})`, 14, 18);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Cumulative Weighted Monthly Score • Exported ${new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })}`,
    14,
    27
  );

  const body = KPI_ROWS.map((item) => [
    item.label,
    item.weight,
    ...MONTHS.map((m) => cumulative[m][item.key].val),
  ]);
  body.push(['TOTAL FINAL SCORE', '100%', ...MONTHS.map((m) => cumulative[m].totalScore)]);

  autoTable(doc, {
    startY: 42,
    head: [['Indicator', 'Weight', ...MONTHS]],
    body,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2.5, halign: 'center' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { halign: 'left', cellWidth: 46 }, 1: { cellWidth: 22 } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === body.length - 1) {
        data.cell.styles.fillColor = [15, 23, 42];
        data.cell.styles.textColor = [52, 211, 153];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  doc.save(`KPI_${employee}_${year}_${new Date().toISOString().split('T')[0]}.pdf`);
}
