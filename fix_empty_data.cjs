const fs = require('fs');

let dataFile = fs.readFileSync('src/data.ts', 'utf-8');
dataFile = dataFile.replace(/import \{ Project \} from '\.\/types';/, '');
dataFile = dataFile.replace(/export const mockProjects: Project\[\] = /, 'module.exports = ');
fs.writeFileSync('temp_modify.cjs', dataFile);

const projects = require('./temp_modify.cjs');

projects.forEach(p => {
  if (p.kodeProject === 'MTPP26-MTP-09') {
    p.targetPenyelesaian = '2027-12-31';
    if (!p.notes) p.notes = 'Proyek masih dalam tahap perencanaan untuk tahun 2027.';
  }
  else if (p.kodeProject === 'MTPP26-MTP-11') {
    p.targetPenyelesaian = '2026-12-31';
    if (!p.notes) p.notes = 'Menunggu inisiasi trial di tahun 2026.';
  }
  else if (['MTPP26-MTP-10', 'MTPP26-MTP-12', 'MTPP26-MTP-13', 'MTPP26-MTP-14', 'MTPP26-MTP-15', 'MTPP26-MTP-16'].includes(p.kodeProject)) {
    p.targetPenyelesaian = '2026-12-31';
    if (!p.notes) p.notes = 'Data jadwal menyusul, proyek masih Hold/Cancel sementara menunggu arahan lebih lanjut.';
  }
  else if (p.kodeProject === 'MTPP26-MTP-17' && !p.notes) {
    p.notes = 'Tahap literasi blast chilling telah selesai secara keseluruhan.';
  }
});

let output = `import { Project } from './types';\n\nexport const mockProjects: Project[] = [\n`;
for (let i = 0; i < projects.length; i++) {
  const p = projects[i];
  output += `  {\n`;
  output += `    "id": ${JSON.stringify(p.id)},\n`;
  output += `    "kodeProject": ${JSON.stringify(p.kodeProject)},\n`;
  output += `    "namaProject": ${JSON.stringify(p.namaProject)},\n`;
  output += `    "section": ${JSON.stringify(p.section)},\n`;
  output += `    "kategori": ${JSON.stringify(p.kategori)},\n`;
  output += `    "requestBy": ${JSON.stringify(p.requestBy)},\n`;
  output += `    "pic": ${JSON.stringify(p.pic)},\n`;
  output += `    "targetPenyelesaian": ${JSON.stringify(p.targetPenyelesaian)},\n`;
  output += `    "progress": ${p.progress},\n`;
  output += `    "status": ${JSON.stringify(p.status)},\n`;
  output += `    "delayDays": ${p.delayDays},\n`;
  output += `    "notes": ${JSON.stringify(p.notes || "")},\n`;
  output += `    "steps": ${JSON.stringify(p.steps || [])},\n`;
  output += `    "actualDates": ${JSON.stringify(p.actualDates || [])},\n`;
  if (p.skippedSteps) {
      output += `    "skippedSteps": ${JSON.stringify(p.skippedSteps)},\n`;
  }
  if (p.targetDates) {
      output += `    "targetDates": ${JSON.stringify(p.targetDates)},\n`;
  }
  output += `  }${i < projects.length - 1 ? ',' : ''}\n`;
}
output += `];\n`;

fs.writeFileSync('src/data.ts', output);
