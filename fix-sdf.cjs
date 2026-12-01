const fs = require('fs');
let content = fs.readFileSync('src/components/SupportDataForm.tsx', 'utf8');

content = content.replace(
`empProjects = empProjects.filter(p => p.targetPenyelesaian.split('-')[1] === mStr);`,
`empProjects = empProjects.filter(p => p.targetPenyelesaian.includes('-') && p.targetPenyelesaian.split('-')[1] === mStr);`
);

fs.writeFileSync('src/components/SupportDataForm.tsx', content);
