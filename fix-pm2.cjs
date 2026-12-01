const fs = require('fs');
let content = fs.readFileSync('src/components/ProjectModal.tsx', 'utf8');

content = content.replace(
`    const finalDate = new Date(project.targetPenyelesaian);
    const dates: string[] = [];
    for (let i = 13; i >= 0; i--) { 
       const d = new Date(finalDate);
       d.setDate(d.getDate() - (13 - i) * 3); // Approx 3 days per step
       dates[i] = d.toISOString().split('T')[0];
    }`,
`    const finalDate = new Date(project.targetPenyelesaian);
    const dates: string[] = [];
    const isValid = !Number.isNaN(finalDate.getTime());
    for (let i = 13; i >= 0; i--) { 
      if (isValid) {
         const d = new Date(finalDate);
         d.setDate(d.getDate() - (13 - i) * 3); // Approx 3 days per step
         dates[i] = d.toISOString().split('T')[0];
      } else {
         dates[i] = '';
      }
    }`
);

fs.writeFileSync('src/components/ProjectModal.tsx', content);
