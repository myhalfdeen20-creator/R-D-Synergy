import React, { useState, useMemo } from 'react';
import { Project } from '../types';
import { cn, calculateEmployeeKPI, extractPICs, MonthData, EmployeeSupportData, MONTHS } from '../utils';

interface PerformanceKPIProps {
  projects: Project[];
  manualKPIs?: Record<string, EmployeeSupportData>;
}

export function PerformanceKPI({ projects, manualKPIs = {} }: PerformanceKPIProps) {
  const employees = useMemo(() => {
    const allPICs = new Set<string>();
    projects.forEach(p => {
      extractPICs(p.pic).forEach(individualPic => allPICs.add(individualPic));
    });
    return Array.from(allPICs).sort();
  }, [projects]);
  
  const [selectedEmployee, setSelectedEmployee] = useState(employees[0] || '');

  const dataByMonth = useMemo(() => {
    const record: Record<string, ReturnType<typeof calculateEmployeeKPI>> = {};
    MONTHS.forEach(month => {
      record[month] = calculateEmployeeKPI(projects, selectedEmployee, manualKPIs[selectedEmployee]?.[month], month);
    });

    const cumulativeRecord: Record<string, any> = {};
    let sumRecord: any = null;

    MONTHS.forEach((month, idx) => {
      const current = record[month];
      if (idx === 0) {
        sumRecord = JSON.parse(JSON.stringify(current));
        const formatted: any = {};
        for (const key of Object.keys(current)) {
          if (key === 'totalScore') {
             formatted[key] = current.totalScore.toFixed(1).replace('.', ',');
             continue;
          }
          const metric = current[key as keyof typeof current] as any;
          formatted[key] = {
             act: metric.isRawAct ? Math.round(metric.act).toString() : `${Math.round(metric.act)}%`,
             ach: `${Math.round(metric.ach)}%`,
             val: metric.val.toFixed(1).replace('.', ',')
          };
        }
        cumulativeRecord[month] = formatted;
      } else {
        const count = idx + 1;
        const newCumulative: any = {};
        let totalVal = 0;
        
        for (const key of Object.keys(current)) {
          if (key === 'totalScore') continue;
          const metric = current[key as keyof typeof current] as any;
          sumRecord[key].act += metric.act;
          sumRecord[key].ach += metric.ach;
          sumRecord[key].val += metric.val;
          
          const avgAct = sumRecord[key].act / count;
          const avgAch = sumRecord[key].ach / count;
          const avgVal = sumRecord[key].val / count;
          
          totalVal += avgVal;
          
          newCumulative[key] = {
             act: metric.isRawAct ? Math.round(avgAct).toString() : `${Math.round(avgAct)}%`,
             ach: `${Math.round(avgAch)}%`,
             val: avgVal.toFixed(1).replace('.', ',')
          };
        }
        newCumulative.totalScore = totalVal.toFixed(1).replace('.', ',');
        cumulativeRecord[month] = newCumulative;
      }
    });

    return cumulativeRecord;
  }, [projects, selectedEmployee, manualKPIs]);

  const totalWeighted = useMemo(() => {
    const total = calculateEmployeeKPI(projects, selectedEmployee, undefined).totalScore;
    return total.toFixed(1).replace('.', ',');
  }, [projects, selectedEmployee]);

  return (
    <div className="flex-1 p-4 md:p-6 overflow-hidden flex flex-col min-h-0 w-full bg-slate-50">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm flex flex-col flex-1 h-full w-full overflow-hidden">
        
        {/* Header */}
        <div className="p-4 md:p-6 border-b border-slate-100 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center shrink-0">
          <div>
            <h2 className="text-lg md:text-xl font-bold text-slate-800">Individual Performance Dashboard</h2>
            <p className="text-xs text-slate-500 mt-1">Key Performance Indicator Matrix</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 items-end sm:items-center">
            
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-500 uppercase">Employee</label>
              <select 
                value={selectedEmployee}
                onChange={(e) => setSelectedEmployee(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 bg-white shadow-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              >
                {employees.map(emp => (
                  <option key={emp} value={emp}>{emp}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Table Container */}
        <div className="flex-1 overflow-x-auto overflow-y-auto">
          <table className="w-full text-xs text-left whitespace-nowrap min-w-max border-collapse">
            <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0 z-10 shadow-[0_1px_0_0_#e2e8f0]">
              <tr>
                <th rowSpan={2} className="px-4 py-3 border-r border-b border-slate-200 sticky left-0 z-20 bg-slate-100 min-w-[250px]">Category & Indicators</th>
                <th rowSpan={2} className="px-3 py-3 border-r border-b border-slate-200 text-center">Weight</th>
                {MONTHS.map(month => (
                  <th key={month} colSpan={3} className="px-4 py-2 border-r border-b border-slate-200 text-center">{month}</th>
                ))}
              </tr>
              <tr>
                {MONTHS.map((month, i) => (
                  <React.Fragment key={month + i}>
                    <th className="px-3 py-2 border-r border-b border-slate-200 text-center bg-slate-50">Actual</th>
                    <th className="px-3 py-2 border-r border-b border-slate-200 text-center bg-slate-50">% Ach</th>
                    <th className="px-3 py-2 border-r border-b border-slate-200 text-center bg-slate-50">Value</th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {/* Category 1: Goals */}
              <tr className="bg-indigo-50/50">
                <td className="px-4 py-2 font-bold text-indigo-900 border-r border-slate-100 sticky left-0 z-10 bg-indigo-50/50" colSpan={38}>
                  Goals (80%)
                </td>
              </tr>
              <tr className="bg-slate-50">
                <td className="px-4 py-1.5 font-bold text-slate-700 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50" colSpan={38}>Business Result (50%)</td>
              </tr>
              {[
                { label: 'Timeline Accuracy', weight: '15%', k: 'timeline' },
                { label: 'Benefit', weight: '15%', k: 'benefit' },
                { label: 'Sensoric Test level', weight: '10%', k: 'sensoric' },
                { label: 'Speed', weight: '10%', k: 'speed' },
              ].map(item => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white">{item.label}</td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium">{item.weight}</td>
                  {MONTHS.map(month => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].act}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].ach}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].val}</td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}

              <tr className="bg-slate-50">
                <td className="px-4 py-1.5 font-bold text-slate-700 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50" colSpan={38}>Productivity (20%)</td>
              </tr>
              {[
                { label: 'Productivity level', weight: '10%', k: 'prod' },
                { label: 'Improvement level', weight: '5%', k: 'imp' },
                { label: 'SLA', weight: '5%', k: 'sla' },
              ].map(item => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white">{item.label}</td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium">{item.weight}</td>
                  {MONTHS.map(month => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].act}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].ach}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].val}</td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}

              <tr className="bg-slate-50">
                <td className="px-4 py-1.5 font-bold text-slate-700 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-slate-50" colSpan={38}>Business Process (30%)</td>
              </tr>
              {[
                { label: 'Sistem Compliance', weight: '10%', k: 'comp' },
                { label: 'Basic Principle', weight: '10%', k: 'basic' },
                { label: 'Documentation', weight: '10%', k: 'doc' },
              ].map(item => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-10 border-r border-slate-100 sticky left-0 z-10 bg-white">{item.label}</td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium">{item.weight}</td>
                  {MONTHS.map(month => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].act}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].ach}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].val}</td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}

              {/* Category 2: Behavior */}
              <tr className="bg-amber-50/50">
                <td className="px-4 py-2 font-bold text-amber-900 border-r border-slate-100 sticky left-0 z-10 bg-amber-50/50" colSpan={38}>
                  Behavior Review (20%)
                </td>
              </tr>
              {[
                { label: 'Responsiveness', weight: '20%', k: 'resp' },
                { label: 'Positivity', weight: '20%', k: 'pos' },
                { label: 'Excellence', weight: '20%', k: 'exc' },
                { label: 'Compassion', weight: '20%', k: 'compas' },
                { label: 'Teamwork', weight: '20%', k: 'team' },
              ].map(item => (
                <tr key={item.label} className="hover:bg-slate-50/50">
                  <td className="px-4 py-2 pl-6 border-r border-slate-100 sticky left-0 z-10 bg-white">{item.label}</td>
                  <td className="px-3 py-2 text-center border-r border-slate-100 font-medium text-slate-500">{item.weight} (of 20%)</td>
                  {MONTHS.map(month => (
                    <React.Fragment key={month}>
                      <td className="px-3 py-2 text-center border-r border-slate-100">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].act}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 text-emerald-600 font-medium">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].ach}</td>
                      <td className="px-3 py-2 text-center border-r border-slate-100 font-bold">{dataByMonth[month][item.k as keyof typeof dataByMonth[string]].val}</td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-900 text-white font-bold sticky bottom-0 z-20">
              <tr>
                <td className="px-4 py-3 border-r border-slate-700 sticky left-0 bg-slate-900 text-right uppercase tracking-wider">Total Final Score</td>
                <td className="px-3 py-3 text-center border-r border-slate-700">100%</td>
                {MONTHS.map(month => (
                  <React.Fragment key={month}>
                    <td colSpan={2} className="px-3 py-3 text-right border-r border-slate-700 bg-slate-800 text-slate-400">Total</td>
                    <td className="px-3 py-3 text-center border-r border-slate-700 text-emerald-400 text-sm">{totalWeighted}</td>
                  </React.Fragment>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
