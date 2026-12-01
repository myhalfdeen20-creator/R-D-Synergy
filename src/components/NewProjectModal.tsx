import React, { useState } from 'react';
import { Complexity, Project, Section } from '../types';
import { X } from 'lucide-react';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (project: Project) => void;
}

const PICS = ['Yudi P.', 'Naufal G.', 'Melia S.'];

export function NewProjectModal({ isOpen, onClose, onSave }: NewProjectModalProps) {
  const [kodeProject, setKodeProject] = useState('');
  const [namaProject, setNamaProject] = useState('');
  const [kategori, setKategori] = useState<Complexity>('Medium');
  const [pic, setPic] = useState<string[]>([]);
  const [targetPenyelesaian, setTargetPenyelesaian] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pic.length === 0) { alert("Pilih minimal 1 PIC"); return; }
    
    // Auto-detect section from Kode Project if possible, otherwise default to NPL
    let section: Section = 'NPL';
    const kodeUpper = kodeProject.toUpperCase();
    if (kodeUpper.startsWith('RTL')) section = 'RTL';
    else if (kodeUpper.startsWith('IMP')) section = 'IMP';
    else if (kodeUpper.startsWith('MTPP')) section = 'MTPP';

    const newProject: Project = {
      id: Date.now().toString(),
      kodeProject: kodeUpper,
      namaProject,
      section,
      kategori,
      requestBy: 'Manager R&D', // Default
      pic: pic.length > 0 ? pic.join(', ') : PICS[0],
      targetPenyelesaian,
      progress: 0,
      status: 'On-Going',
      delayDays: 0,
      notes: 'New project created.',
      steps: Array(14).fill(false)
    };

    onSave(newProject);
    
    // Reset form
    setKodeProject('');
    setNamaProject('');
    setKategori('Medium');
    setPic([]);
    setTargetPenyelesaian('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      
      <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <h2 className="text-lg font-bold text-slate-900">Add New Project</h2>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-full transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Kode Project</label>
            <input 
              type="text" 
              required
              value={kodeProject}
              onChange={(e) => setKodeProject(e.target.value)}
              placeholder="e.g., NPL-2024-01"
              className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>
          
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Nama Project</label>
            <input 
              type="text" 
              required
              value={namaProject}
              onChange={(e) => setNamaProject(e.target.value)}
              placeholder="e.g., VEGAN PATTY DEVELOPMENT"
              className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Kategori</label>
            <select 
              value={kategori}
              onChange={(e) => setKategori(e.target.value as Complexity)}
              className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            >
              <option value="Heavy">Heavy</option>
              <option value="Medium">Medium</option>
              <option value="Easy">Easy</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-2">PIC (Bisa pilih lebih dari satu)</label>
            <div className="grid grid-cols-2 gap-2">
              {PICS.map(p => (
                <label key={p} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pic.includes(p)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setPic([...pic, p]);
                      } else {
                        setPic(pic.filter(selected => selected !== p));
                      }
                    }}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  {p}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Target Penyelesaian</label>
            <input 
              type="date" 
              required
              min={new Date().toISOString().split('T')[0]}
              value={targetPenyelesaian}
              onChange={(e) => setTargetPenyelesaian(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors text-slate-700"
            />
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
            <button 
              type="button" 
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors"
            >
              Save Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
