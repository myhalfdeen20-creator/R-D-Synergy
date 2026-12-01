import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

import { Project, SLA_STEPS } from './types';

export function getProjectKPI(project: Project) {
  // Target Dates generation
  const finalDate = new Date(project.targetPenyelesaian);
  const isValidDate = !Number.isNaN(finalDate.getTime());
  const targetDates: string[] = [];
  for (let i = 13; i >= 0; i--) {
      if (isValidDate) {
        const d = new Date(finalDate);
        d.setDate(d.getDate() - (13 - i) * 3);
        targetDates[i] = d.toISOString().split('T')[0];
      } else {
        targetDates[i] = '';
      }
  }

  // 1. Timeline Accuracy
  let timelineScore = 0;
  let lastActual = '';
  for (let i = 13; i >= 0; i--) {
      if (project.actualDates?.[i]) {
        lastActual = project.actualDates[i];
        break;
      }
  }
  if (lastActual && new Date(lastActual) <= new Date(project.targetPenyelesaian)) {
    timelineScore = 100;
  }

  // 2. Benefit
  const benefitScore = project.benefitResult ? 100 : 0;

  // 3. Sensoric Test level
  const sensoricScore = project.sensoricResult ? 100 : 0;

  // 4. Speed
  const speedScore = project.delayDays <= 0 ? 100 : 0;

  // 5. Sistem Compliance
  let complianceSum = 0;
  let complianceCount = 0;
  for (let i = 0; i < 14; i++) {
    if (!project.skippedSteps?.[i] && project.steps[i]) {
      const tDate = project.targetDates?.[i] || targetDates[i];
      const aDate = project.actualDates?.[i];
      if (aDate && tDate) {
        complianceSum += new Date(aDate) <= new Date(tDate) ? 100 : 0;
        complianceCount++;
      }
    }
  }
  const complianceScore = complianceCount > 0 ? Math.round(complianceSum / complianceCount) : 0;

  // 6. Basic Principle
  const basicScore = (project.documentRevisions || 0) < 2 ? 100 : 0;

  return {
    timeline: timelineScore,
    benefit: benefitScore,
    sensoric: sensoricScore,
    speed: speedScore,
    comp: complianceScore,
    basic: basicScore,
    // these are not implemented so return 0
    prod: 0,
    imp: 0,
    sla: 0,
    doc: 0,
    resp: 0,
    pos: 0,
    exc: 0,
    compas: 0,
    team: 0,
  };
}

export function extractPICs(picString: string): string[] {
  return picString.split(/[-;,]+/).map(s => s.trim()).filter(Boolean);
}

export interface KaizenEntry {
  id: string;
  desc: string;
  impact: string;
}

export interface SLAEntry {
  id: string;
  desc: string;
}

export interface MonthData {
  kaizenEntries: KaizenEntry[];
  slaEntries: SLAEntry[];
  docScore: number;
}

export type EmployeeSupportData = Record<string, MonthData>;

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function calculateEmployeeKPI(projects: Project[], empName: string, monthData?: MonthData, targetMonth?: string) {
  let empProjects = projects.filter(p => extractPICs(p.pic).includes(empName));
  
  if (targetMonth) {
     const mIdx = MONTHS.indexOf(targetMonth) + 1;
     const mStr = mIdx.toString().padStart(2, '0');
     empProjects = empProjects.filter(p => {
       if (p.targetPenyelesaian.includes('-')) {
         return p.targetPenyelesaian.split('-')[1] === mStr;
       }
       return false;
     });
  }
  
  if (empProjects.length === 0 && !monthData) {
    const emptyMetric = { act: 0, ach: 0, val: 0, isRawAct: false };
    return {
      timeline: emptyMetric,
      benefit: emptyMetric,
      sensoric: emptyMetric,
      speed: emptyMetric,
      prod: emptyMetric,
      imp: emptyMetric,
      sla: emptyMetric,
      comp: emptyMetric,
      basic: emptyMetric,
      doc: emptyMetric,
      resp: emptyMetric,
      pos: emptyMetric,
      exc: emptyMetric,
      compas: emptyMetric,
      team: emptyMetric,
      totalScore: 0
    };
  }

  const avg = (key: keyof ReturnType<typeof getProjectKPI>) => {
    if (empProjects.length === 0) return 0;
    const sum = empProjects.reduce((acc, p) => acc + getProjectKPI(p)[key], 0);
    return Math.round(sum / empProjects.length);
  };

  const getMetric = (val: number, weight: number, isBehavior = false, rawAct?: number, isRawAct = false) => {
    const act = rawAct !== undefined ? rawAct : val;
    const ach = val; 
    const multiplier = isBehavior ? 1.0 : 0.80;
    const value = (ach / 100) * weight * multiplier * 100;
    return {
      act,
      ach,
      val: value,
      isRawAct
    };
  };

  const timeline = getMetric(avg('timeline'), 0.15);
  const benefit = getMetric(avg('benefit'), 0.15);
  const sensoric = getMetric(avg('sensoric'), 0.10);
  const speed = getMetric(avg('speed'), 0.10);
  
  // 1. Productivity: target 3 closed projects per month (using total completed for now)
  const completedProjects = empProjects.filter(p => p.status === 'Completed' || p.status === 'Hold/Cancel').length;
  const prodAct = completedProjects >= 3 ? 100 : (completedProjects / 3) * 100;
  const prod = getMetric(prodAct, 0.10, false, completedProjects, true);
  
  // 2. Improvement: kaizen individu
  const kaizenCount = monthData?.kaizenEntries?.length || 0;
  const impAct = kaizenCount > 0 ? 100 : 0;
  const imp = getMetric(impAct, 0.05, false, kaizenCount, true);
  
  // 3. SLA: tugas tambahan di luar project
  const slaCount = monthData?.slaEntries?.length || 0;
  const slaAct = slaCount >= 1 ? 100 : 0;
  const sla = getMetric(slaAct, 0.05, false, slaCount, true);
  
  const comp = getMetric(avg('comp'), 0.10);
  const basic = getMetric(avg('basic'), 0.10);
  
  // 4. Documentation: audit score
  const docScore = monthData?.docScore || 0;
  const doc = getMetric(docScore, 0.10, false, docScore, true);
  
  const resp = getMetric(avg('resp'), 0.04, true);
  const pos = getMetric(avg('pos'), 0.04, true);
  const exc = getMetric(avg('exc'), 0.04, true);
  const compas = getMetric(avg('compas'), 0.04, true);
  const team = getMetric(avg('team'), 0.04, true);

  const totalScore = (
    timeline.val + benefit.val + sensoric.val + speed.val +
    prod.val + imp.val + sla.val +
    comp.val + basic.val + doc.val +
    resp.val + pos.val + exc.val + compas.val + team.val
  );

  return {
    timeline, benefit, sensoric, speed, prod, imp, sla, comp, basic, doc, resp, pos, exc, compas, team, totalScore
  };
}
