import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Eye,
  RefreshCw,
  Search,
} from 'lucide-react';
import { ActivityLogEntry } from '../types';

interface ActivityLogPanelProps {
  onFetchLogs: (limit?: number) => Promise<ActivityLogEntry[]>;
  readOnlyNotice?: boolean;
}

const ACTION_META: Record<
  string,
  { label: string; badgeClass: string; category: string }
> = {
  excel_import: {
    label: 'Impor Excel',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    category: 'import',
  },
  ipp_import: {
    label: 'Impor IPP',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    category: 'import',
  },
  project_delete: {
    label: 'Hapus Proyek',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    category: 'project',
  },
  project_handover: {
    label: 'Handover PIC',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    category: 'team',
  },
  backup_restore: {
    label: 'Restore Backup',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    category: 'backup',
  },
  year_delete: {
    label: 'Hapus Tahun',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    category: 'backup',
  },
  wa_reminder: {
    label: 'Pengingat WA',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    category: 'system',
  },
};

const FILTER_OPTIONS = [
  { id: 'all', label: 'Semua Aktivitas' },
  { id: 'import', label: 'Impor Excel & IPP' },
  { id: 'project', label: 'Hapus Proyek' },
  { id: 'team', label: 'Handover PIC' },
  { id: 'backup', label: 'Backup & Tahun' },
  { id: 'system', label: 'Pengingat WA' },
];

function formatWibTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return (
    dt.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' WIB'
  );
}

function formatActivitySummary(entry: ActivityLogEntry): string {
  const s = entry.summary || {};
  switch (entry.actionType) {
    case 'excel_import': {
      const modeLabel =
        s.mode === 'replace' ? 'Ganti Semua Project (Reset)' : 'Update Timeline';
      const added = Number(s.added ?? 0);
      const updated = Number(s.updated ?? 0);
      return `Mode ${modeLabel}: ${added} proyek baru, ${updated} diperbarui.`;
    }
    case 'ipp_import': {
      const pic = typeof s.picKey === 'string' ? s.picKey : '-';
      const months = Number(s.monthsUpdated ?? 0);
      const added = Number(s.projectsAdded ?? 0);
      const updated = Number(s.projectsUpdated ?? 0);
      return `Impor IPP ${pic} (${months} bulan KPI, ${added} proyek baru, ${updated} diperbarui).`;
    }
    case 'project_delete': {
      const kode = typeof s.kodeProject === 'string' ? s.kodeProject : '-';
      const nama = typeof s.namaProject === 'string' && s.namaProject ? ` — ${s.namaProject}` : '';
      return `Menghapus proyek ${kode}${nama}.`;
    }
    case 'project_handover': {
      const fromPic = typeof s.fromPicKey === 'string' ? s.fromPicKey : '-';
      const toPic = typeof s.toPicKey === 'string' ? s.toPicKey : '-';
      const count = Number(s.updatedCount ?? 0);
      return `Serah terima ${count} proyek aktif dari ${fromPic} ke ${toPic}.`;
    }
    case 'backup_restore': {
      const modeLabel = s.mode === 'replace' ? 'Ganti Tahun' : 'Gabungkan (Merge)';
      const proj = Number(s.projectCount ?? 0);
      const kpi = Number(s.kpiMonthEntryCount ?? 0);
      return `Restore JSON (${modeLabel}): ${proj} proyek, ${kpi} record KPI.`;
    }
    case 'year_delete': {
      const proj = Number(s.removedProjects ?? 0);
      const kpi = Number(s.removedKPIEntries ?? 0);
      return `Menghapus arsip tahun ${entry.year || '-'}: ${proj} proyek & ${kpi} record KPI.`;
    }
    case 'wa_reminder': {
      const week = typeof s.weekKey === 'string' ? s.weekKey : '-';
      const note = typeof s.note === 'string' && s.note ? ` · ${s.note}` : '';
      return `Pengingat jatuh tempo WhatsApp minggu ${week} ditandai terkirim${note}.`;
    }
    default: {
      const parts = Object.entries(s)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .slice(0, 4)
        .map(([k, v]) => `${k}: ${String(v)}`);
      return parts.length > 0 ? parts.join(' · ') : 'Aktivitas tercatat pada sistem.';
    }
  }
}

export function ActivityLogPanel({
  onFetchLogs,
  readOnlyNotice = false,
}: ActivityLogPanelProps) {
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const items = await onFetchLogs(60);
      setLogs(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat aktivitas.');
    } finally {
      setIsLoading(false);
    }
  }, [onFetchLogs]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return logs.filter((entry) => {
      const meta = ACTION_META[entry.actionType];
      if (categoryFilter !== 'all') {
        const cat = meta?.category || 'other';
        if (cat !== categoryFilter) return false;
      }
      if (!q) return true;
      const summaryText = formatActivitySummary(entry).toLowerCase();
      return (
        entry.actorName.toLowerCase().includes(q) ||
        (entry.section || '').toLowerCase().includes(q) ||
        (entry.year || '').toLowerCase().includes(q) ||
        (meta?.label || entry.actionType).toLowerCase().includes(q) ||
        summaryText.includes(q)
      );
    });
  }, [logs, categoryFilter, searchTerm]);

  return (
    <div className="space-y-4" data-testid="activity-log-panel">
      {readOnlyNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
          <Eye className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            <strong>Mode Pengawasan (Read-Only):</strong> Menampilkan jejak aktivitas penting
            perubahan data, impor, handover, dan pengingat mingguan di seluruh section.
          </span>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border border-slate-200/80 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              aria-label="Cari riwayat aktivitas"
              placeholder="Cari pelaku, section, kode..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 focus:border-[#D9232E]"
            />
          </div>
          <select
            aria-label="Filter jenis aktivitas"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#D9232E]/15 cursor-pointer"
          >
            {FILTER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-60 transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Muat Ulang
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white border border-slate-200/80 rounded-xl p-8 flex flex-col items-center justify-center gap-2 text-slate-500">
          <div className="w-6 h-6 rounded-full border-2 border-[#D9232E]/25 border-t-[#D9232E] animate-spin" />
          <p className="text-xs font-medium">Memuat riwayat aktivitas...</p>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-xl p-8 text-center">
          <Activity className="w-7 h-7 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-700">Belum ada catatan aktivitas</p>
          <p className="text-xs text-slate-500 mt-1">
            Aktivitas seperti impor Excel/IPP, hapus proyek, handover PIC, restore backup, dan
            pengingat WA akan tercatat otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filteredLogs.map((entry) => {
              const meta = ACTION_META[entry.actionType] || {
                label: entry.actionType,
                badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
              };
              return (
                <div
                  key={entry.id}
                  className="px-4 py-3 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-800">
                        {entry.actorName}
                      </span>
                      {(entry.section || entry.year) && (
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {[entry.section ? `Section ${entry.section}` : '', entry.year ? `Tahun ${entry.year}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {formatActivitySummary(entry)}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                    {formatWibTimestamp(entry.createdAt)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
