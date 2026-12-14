import test from 'node:test';
import assert from 'node:assert/strict';
import {
  employeeHasManualKPIDataForYear,
  getQuarterForMonthIndex,
  selectDefaultEmployeeWithData,
} from './kpiViewHelpers';
import { EmployeeSupportData, Project } from '../types';

function makeProject(partial: Partial<Project>): Project {
  return {
    id: partial.id || 'p1',
    kodeProject: partial.kodeProject || 'MTPP26-01',
    namaProject: partial.namaProject || 'Test Project',
    section: partial.section || 'MTPP',
    kategori: partial.kategori || 'Medium',
    requestBy: partial.requestBy || 'R&D',
    pic: partial.pic || 'YUDI',
    picKeys: partial.picKeys || ['YUDI'],
    year: partial.year || '2026',
    status: partial.status || 'On-Going',
    targetPenyelesaian: partial.targetPenyelesaian || '2026-06-30',
    steps: partial.steps || Array(15).fill(false),
    actualDates: partial.actualDates || {},
    targetDates: partial.targetDates || {},
    skippedSteps: partial.skippedSteps || [],
    progress: partial.progress ?? 50,
    delayDays: partial.delayDays ?? 0,
    benefitResult: partial.benefitResult || '',
    sensoricResult: partial.sensoricResult || '',
    notes: partial.notes || '',
  };
}

test('selectDefaultEmployeeWithData prioritizes employee with projects in active section and year', () => {
  const employees = ['ANDI', 'BUDI', 'YUDI'];
  const projects = [makeProject({ pic: 'YUDI', picKeys: ['YUDI'], section: 'MTPP', year: '2026' })];

  const picked = selectDefaultEmployeeWithData({
    employees,
    projects,
    manualKPIs: {},
    selectedYear: '2026',
    currentSection: 'All',
  });
  assert.equal(picked, 'YUDI');
});

test('selectDefaultEmployeeWithData picks employee with manual KPI support data when no projects exist', () => {
  const employees = ['ANDI', 'CITRA', 'DEDI'];
  const manualKPIs: Record<string, EmployeeSupportData> = {
    CITRA: {
      '2026-Feb': {
        kaizenEntries: [{ id: 'k1', desc: 'Optimasi jadwal lab', impact: 'Hemat 2 jam' }],
        slaEntries: [],
        docScore: 90,
        behavior: { resp: 85, pos: 85, exc: 85, compas: 85, team: 85 },
      },
    },
  };

  assert.equal(employeeHasManualKPIDataForYear(manualKPIs, 'CITRA', '2026'), true);
  assert.equal(employeeHasManualKPIDataForYear(manualKPIs, 'ANDI', '2026'), false);

  const picked = selectDefaultEmployeeWithData({
    employees,
    projects: [],
    manualKPIs,
    selectedYear: '2026',
    currentSection: 'LAB',
  });
  assert.equal(picked, 'CITRA');
});

test('selectDefaultEmployeeWithData falls back to cross-section project then first employee', () => {
  const employees = ['ANDI', 'YUDI'];
  const projects = [makeProject({ pic: 'YUDI', picKeys: ['YUDI'], section: 'MTPP', year: '2026' })];

  const pickedCrossSection = selectDefaultEmployeeWithData({
    employees,
    projects,
    manualKPIs: {},
    selectedYear: '2026',
    currentSection: 'NPL',
  });
  assert.equal(pickedCrossSection, 'YUDI');

  const pickedEmpty = selectDefaultEmployeeWithData({
    employees,
    projects: [],
    manualKPIs: {},
    selectedYear: '2027',
    currentSection: 'All',
  });
  assert.equal(pickedEmpty, 'ANDI');
});

test('getQuarterForMonthIndex maps 0..11 cleanly to Q1..Q4', () => {
  assert.equal(getQuarterForMonthIndex(0), 'Q1');
  assert.equal(getQuarterForMonthIndex(2), 'Q1');
  assert.equal(getQuarterForMonthIndex(3), 'Q2');
  assert.equal(getQuarterForMonthIndex(6), 'Q3');
  assert.equal(getQuarterForMonthIndex(11), 'Q4');
});

test('selectDefaultEmployeeWithData prefers employee with completed projects over alphabetically earlier employee with 0 completed', () => {
  const employees = ['MELIA', 'NAUFAL', 'YUDI'];
  const projects = [
    makeProject({ id: 'p-m', pic: 'MELIA', picKeys: ['MELIA'], status: 'On-Going', progress: 20 }),
    makeProject({ id: 'p-y1', pic: 'YUDI', picKeys: ['YUDI'], status: 'Completed', progress: 100 }),
    makeProject({ id: 'p-y2', pic: 'YUDI', picKeys: ['YUDI'], status: 'Completed', progress: 100 }),
  ];

  const picked = selectDefaultEmployeeWithData({
    employees,
    projects,
    manualKPIs: {},
    selectedYear: '2026',
    currentSection: 'All',
  });
  assert.equal(picked, 'YUDI');
});

