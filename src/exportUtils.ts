import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Project, Role } from './types';
import { getProjectKPI } from './utils';

const formatTargetDate = (dateStr: string) => {
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export async function exportToExcel(projects: Project[], role: Role) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'R&D Performance Hub';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Projects', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  // Define columns
  sheet.columns = [
    { header: 'Project Code', key: 'code', width: 18 },
    { header: 'Project Name', key: 'name', width: 45 },
    { header: 'Section', key: 'section', width: 12 },
    { header: 'Complexity', key: 'complexity', width: 15 },
    { header: 'PIC', key: 'pic', width: 30 },
    { header: 'Status', key: 'status', width: 15 },
    { header: 'Prog (%)', key: 'progress', width: 12 },
    { header: 'Target Date', key: 'target', width: 18 },
    { header: 'Delay (Days)', key: 'delay', width: 15 },
    { header: 'Timeline Scr', key: 'timeline', width: 15 },
    { header: 'Benefit Scr', key: 'benefit', width: 15 },
    { header: 'Speed Scr', key: 'speed', width: 15 },
    { header: 'Comp Scr', key: 'comp', width: 15 },
    { header: 'Basic Prin', key: 'basic', width: 15 }
  ];

  // Style Header
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E293B' } // slate-800
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 25;

  projects.forEach((p, index) => {
    const kpi = getProjectKPI(p);
    const row = sheet.addRow({
      code: p.kodeProject,
      name: p.namaProject,
      section: p.section,
      complexity: p.kategori,
      pic: p.pic,
      status: p.status,
      progress: p.progress,
      target: formatTargetDate(p.targetPenyelesaian),
      delay: p.delayDays,
      timeline: kpi.timeline,
      benefit: kpi.benefit,
      speed: kpi.speed,
      comp: kpi.comp,
      basic: kpi.basic
    });

    // Striping
    if (index % 2 !== 0) {
      row.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF8FAFC' } // slate-50
      };
    }

    // Status Colors
    const statusCell = row.getCell('status');
    statusCell.font = { bold: true };
    if (p.status === 'Completed') statusCell.font.color = { argb: 'FF10B981' }; // emerald-500
    else if (p.status === 'On-Going') statusCell.font.color = { argb: 'FFF59E0B' }; // amber-500
    else if (p.status === 'Overdue') statusCell.font.color = { argb: 'FFF43F5E' }; // rose-500
    else if (p.status === 'Hold/Cancel') statusCell.font.color = { argb: 'FF94A3B8' }; // slate-400

    row.alignment = { vertical: 'middle' };
    row.getCell('progress').alignment = { horizontal: 'center' };
    row.getCell('section').alignment = { horizontal: 'center' };
    row.getCell('target').alignment = { horizontal: 'center' };
    row.getCell('delay').alignment = { horizontal: 'center' };
    row.getCell('timeline').alignment = { horizontal: 'center' };
    row.getCell('benefit').alignment = { horizontal: 'center' };
    row.getCell('speed').alignment = { horizontal: 'center' };
    row.getCell('comp').alignment = { horizontal: 'center' };
    row.getCell('basic').alignment = { horizontal: 'center' };
  });

  // Borders
  sheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `Report_${role.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`);
}

export function exportToPDF(projects: Project[], role: Role) {
  const doc = new jsPDF('landscape');
  
  // Header / Title background
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, doc.internal.pageSize.width, 40, 'F');

  // Title
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(`R&D Performance Report`, 14, 22);
  
  // Subtitle
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(`Role: ${role}`, 14, 30);
  doc.text(`Exported: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}`, doc.internal.pageSize.width - 14, 30, { align: 'right' });

  // Divider Line
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 36, doc.internal.pageSize.width - 14, 36);

  const tableData = projects.map(p => {
    const kpi = getProjectKPI(p);
    return [
      p.kodeProject,
      p.namaProject,
      p.section,
      p.pic,
      p.status,
      `${p.progress}%`,
      formatTargetDate(p.targetPenyelesaian),
      kpi.timeline,
      kpi.comp,
      kpi.speed
    ];
  });

  autoTable(doc, {
    startY: 45,
    head: [['Code', 'Project Name', 'Section', 'PIC', 'Status', 'Prog', 'Target', 'Time Scr', 'Comp Scr', 'Spd Scr']],
    body: tableData,
    theme: 'grid',
    styles: { 
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 4,
      lineColor: [241, 245, 249], // slate-100
      lineWidth: 0.1,
    },
    headStyles: { 
      fillColor: [30, 41, 59], // slate-800
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fontSize: 8
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250] // extremely light slate
    },
    columnStyles: {
      0: { cellWidth: 20, fontStyle: 'bold', textColor: [71, 85, 105] }, // Code
      1: { cellWidth: 55 }, // Name
      2: { cellWidth: 15, halign: 'center' }, // Section
      3: { cellWidth: 35 }, // PIC
      4: { cellWidth: 22, halign: 'center' }, // Status
      5: { cellWidth: 12, halign: 'center', fontStyle: 'bold' }, // Progress
      6: { cellWidth: 22, halign: 'center' }, // Target Date
      7: { cellWidth: 16, halign: 'center' }, // Timeline Score
      8: { cellWidth: 16, halign: 'center' }, // Compliance Score
      9: { cellWidth: 16, halign: 'center' }  // Speed Score
    },
    didDrawCell: (data) => {
      // Add color to status column text in PDF
      if (data.section === 'body' && data.column.index === 4) {
        const status = data.cell.raw;
        if (status === 'Completed') {
          doc.setTextColor(16, 185, 129); // emerald-500
        } else if (status === 'On-Going') {
          doc.setTextColor(245, 158, 11); // amber-500
        } else if (status === 'Overdue') {
          doc.setTextColor(244, 63, 94); // rose-500
        } else if (status === 'Hold/Cancel') {
          doc.setTextColor(148, 163, 184); // slate-400
        }
      }
    }
  });

  // Footer
  const pageCount = (doc as any).internal.getNumberOfPages();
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

  doc.save(`Report_${role.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
}
