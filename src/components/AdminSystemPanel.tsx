import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Gauge,
  MessageCircle,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ActivityLogEntry,
  Project,
  SystemHealthStatus,
  UserAccount,
  WaReminderAckInfo,
  YearsMetadataDoc,
} from '../types';
import { CLOUDFLARE_D1_FREE_LIMIT_BYTES, formatBytes, getWibTodayISO } from '../utils';
import {
  buildAdminHealthWhatsappAlert,
  buildGroupWhatsappDigest,
  buildPicWhatsappDigests,
  classifyDueProjects,
  getBackupAgeStatus,
  getIsoWeekKey,
} from '../utils/whatsappReminder';
import { ActivityLogPanel } from './ActivityLogPanel';

interface AdminSystemPanelProps {
  currentUser: UserAccount;
  projects: Project[];
  teamUsers: UserAccount[];
  selectedYear: string;
  availableYears: string[];
  backupHistory: Record<string, string>;
  yearsMetadata: YearsMetadataDoc | null;
  onFetchSystemStatus: () => Promise<SystemHealthStatus>;
  onRecordWaReminderAck: (weekKey: string, note?: string) => Promise<WaReminderAckInfo>;
  onFetchActivityLogs: (limit?: number) => Promise<ActivityLogEntry[]>;
  onRunSyncPing: () => Promise<void>;
  onOpenYearManager: () => void;
}

type AdminTab = 'whatsapp' | 'health' | 'activity';

interface LoadTestSummary {
  concurrency: number;
  totalRequests: number;
  succeeded: number;
  failed: number;
  minMs: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  ranAt: string;
}

export function AdminSystemPanel({
  currentUser,
  projects,
  teamUsers,
  selectedYear,
  availableYears,
  backupHistory,
  yearsMetadata,
  onFetchSystemStatus,
  onRecordWaReminderAck,
  onFetchActivityLogs,
  onRunSyncPing,
  onOpenYearManager,
}: AdminSystemPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('whatsapp');
  const [systemStatus, setSystemStatus] = useState<SystemHealthStatus | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isMarkingSent, setIsMarkingSent] = useState(false);
  const [ackFeedback, setAckFeedback] = useState<string | null>(null);

  // Controlled Read-Only Load Test state
  const [loadConcurrency, setLoadConcurrency] = useState<5 | 10 | 20>(10);
  const [isRunningLoadTest, setIsRunningLoadTest] = useState(false);
  const [loadTestResult, setLoadTestResult] = useState<LoadTestSummary | null>(null);

  const todayIso = getWibTodayISO();
  const currentWeekKey = useMemo(() => getIsoWeekKey(todayIso), [todayIso]);

  const loadSystemStatus = useCallback(async () => {
    setIsLoadingStatus(true);
    setStatusError(null);
    try {
      const status = await onFetchSystemStatus();
      setSystemStatus(status);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Gagal memeriksa status sistem.');
    } finally {
      setIsLoadingStatus(false);
    }
  }, [onFetchSystemStatus]);

  useEffect(() => {
    void loadSystemStatus();
  }, [loadSystemStatus]);

  const dueBuckets = useMemo(() => classifyDueProjects(projects, todayIso), [projects, todayIso]);

  const groupMessage = useMemo(
    () => buildGroupWhatsappDigest(dueBuckets, todayIso, selectedYear),
    [dueBuckets, todayIso, selectedYear]
  );

  const groupWaUrl = useMemo(
    () => `https://api.whatsapp.com/send?text=${encodeURIComponent(groupMessage)}`,
    [groupMessage]
  );

  const picDigests = useMemo(
    () => buildPicWhatsappDigests(dueBuckets, teamUsers, todayIso),
    [dueBuckets, teamUsers, todayIso]
  );

  const storagePercentUsed = useMemo(() => {
    const used = systemStatus?.databaseBytes || yearsMetadata?.databaseBytes || 0;
    const limit =
      systemStatus?.storageLimitBytes ||
      yearsMetadata?.storageLimitBytes ||
      CLOUDFLARE_D1_FREE_LIMIT_BYTES;
    return limit > 0 ? (used / limit) * 100 : 0;
  }, [systemStatus, yearsMetadata]);

  const staleBackupYears = useMemo(() => {
    const targets =
      selectedYear === 'All'
        ? availableYears
        : availableYears.includes(selectedYear)
        ? [selectedYear]
        : availableYears.slice(-1);

    const list: Array<{ year: string; status: 'never' | 'stale'; daysSince: number | null }> = [];
    targets.forEach((yr) => {
      const stat = yearsMetadata?.yearStats?.[yr];
      const hasData = stat ? stat.projectCount > 0 || stat.kpiEntryCount > 0 : projects.length > 0;
      if (!hasData) return;
      const age = getBackupAgeStatus(backupHistory[yr], todayIso, 30);
      if (age.status === 'never' || age.status === 'stale') {
        list.push({ year: yr, status: age.status, daysSince: age.daysSince });
      }
    });
    return list;
  }, [availableYears, selectedYear, yearsMetadata, projects.length, backupHistory, todayIso]);

  const adminAlert = useMemo(
    () =>
      buildAdminHealthWhatsappAlert({
        storagePercentUsed,
        staleBackupYears,
        defaultPasswordConfigured: systemStatus?.defaultPasswordConfigured,
        adminPhone: currentUser.whatsappNumber,
        todayIso,
      }),
    [storagePercentUsed, staleBackupYears, systemStatus?.defaultPasswordConfigured, currentUser.whatsappNumber, todayIso]
  );

  const isSentThisWeek = systemStatus?.waReminderAck?.weekKey === currentWeekKey;

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleMarkWeeklySent = async () => {
    if (isMarkingSent) return;
    setIsMarkingSent(true);
    setAckFeedback(null);
    try {
      const note = `${dueBuckets.all.length} proyek dipantau (${dueBuckets.overdue.length} terlambat)`;
      const ack = await onRecordWaReminderAck(currentWeekKey, note);
      setSystemStatus((prev) => (prev ? { ...prev, waReminderAck: ack } : prev));
      setAckFeedback(`Pengingat mingguan ${currentWeekKey} berhasil ditandai sudah dikirim.`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Gagal mencatat status pengingat WA.');
    } finally {
      setIsMarkingSent(false);
    }
  };

  const handleRunLoadTest = async () => {
    if (isRunningLoadTest) return;
    setIsRunningLoadTest(true);
    setStatusError(null);
    try {
      const durations: number[] = [];
      let succeeded = 0;
      let failed = 0;

      await Promise.all(
        Array.from({ length: loadConcurrency }, async () => {
          const t0 = performance.now();
          try {
            await onRunSyncPing();
            succeeded += 1;
          } catch {
            failed += 1;
          } finally {
            durations.push(Math.max(1, Math.round(performance.now() - t0)));
          }
        })
      );

      durations.sort((a, b) => a - b);
      const sum = durations.reduce((acc, v) => acc + v, 0);
      const p95Idx = Math.min(durations.length - 1, Math.floor(durations.length * 0.95));

      setLoadTestResult({
        concurrency: loadConcurrency,
        totalRequests: loadConcurrency,
        succeeded,
        failed,
        minMs: durations[0] || 0,
        avgMs: durations.length > 0 ? Math.round(sum / durations.length) : 0,
        p95Ms: durations[p95Idx] || 0,
        maxMs: durations[durations.length - 1] || 0,
        ranAt: new Date().toLocaleTimeString('id-ID', {
          timeZone: 'Asia/Jakarta',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) + ' WIB',
      });
    } finally {
      setIsRunningLoadTest(false);
    }
  };

  return (
    <div
      className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5"
      data-testid="admin-system-panel"
    >
      {/* Top Header & Sub-Tabs */}
      <div
        data-tour="system-header"
        className="flex flex-col md:flex-row md:items-center justify-between gap-3"
      >
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Sistem &amp; Monitoring
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pusat kendali khusus Admin R&amp;D: pengingat jatuh tempo WhatsApp, pemantauan
            kesehatan Cloudflare D1, uji beban ringan, dan riwayat aktivitas.
          </p>
        </div>
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 sm:gap-1.5 bg-white border border-slate-200/80 rounded-xl p-1 w-full sm:w-auto sm:self-start">
          {(
            [
              { id: 'whatsapp', label: 'Pengingat WA', shortLabel: 'Pengingat WA', icon: MessageCircle },
              { id: 'health', label: 'Kesehatan & Uji Beban', shortLabel: 'Kesehatan', icon: Gauge },
              { id: 'activity', label: 'Riwayat Aktivitas', shortLabel: 'Aktivitas', icon: Activity },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#D9232E] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {statusError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-center justify-between gap-2">
          <span>{statusError}</span>
          <button
            type="button"
            onClick={() => setStatusError(null)}
            className="font-semibold hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* TAB 1: PENGINGAT WHATSAPP */}
      {activeTab === 'whatsapp' && (
        <div className="space-y-5" data-testid="admin-wa-tab">
          {/* Weekly Status + Action Bar */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Jadwal Mingguan ({currentWeekKey})
                </span>
                {isSentThisWeek ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" /> Sudah Dikirim Minggu Ini
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                    <Clock className="w-3 h-3" /> Belum Dikirim Minggu Ini
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {systemStatus?.waReminderAck
                  ? `Terakhir dikirim oleh ${systemStatus.waReminderAck.sentBy} pada ${new Date(
                      systemStatus.waReminderAck.sentAt
                    ).toLocaleString('id-ID', {
                      timeZone: 'Asia/Jakarta',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })} WIB (${systemStatus.waReminderAck.weekKey})`
                  : 'Pengingat jatuh tempo mencakup proyek Overdue, H-1, H-3, dan H-7 (dikirim 1x seminggu).'}
              </p>
            </div>
            <button
              type="button"
              disabled={isMarkingSent}
              onClick={handleMarkWeeklySent}
              data-testid="mark-wa-sent-btn"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isMarkingSent
                ? 'Menyimpan...'
                : isSentThisWeek
                ? 'Perbarui Catatan Minggu Ini'
                : 'Tandai Sudah Dikirim Minggu Ini'}
            </button>
          </div>

          {ackFeedback && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{ackFeedback}</span>
            </div>
          )}

          {/* Admin System Alert Card (D1 > 70% or Backup > 30d) */}
          {adminAlert.hasAlert && (
            <div
              data-testid="admin-maintenance-wa-alert"
              className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-amber-900">
                      Peringatan Pemeliharaan Sistem (Admin R&amp;D)
                    </h3>
                    <ul className="text-xs text-amber-800 space-y-0.5 list-disc pl-4">
                      {adminAlert.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenYearManager}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/60 text-xs font-semibold text-amber-900 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" /> Buka Arsip &amp; Backup
                  </button>
                  <a
                    href={adminAlert.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" /> Kirim Notifikasi ke WA Admin
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* Urgency Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-rose-200/80 rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-rose-700">Terlambat (Overdue)</p>
              <p className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">
                {dueBuckets.overdue.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Lewat target penyelesaian</p>
            </div>
            <div className="bg-white border border-amber-200/80 rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-amber-700">H-1 / Hari Ini</p>
              <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                {dueBuckets.h1.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Jatuh tempo 0–1 hari</p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-slate-600">Mendekati (H-3)</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {dueBuckets.h3.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Jatuh tempo 2–3 hari</p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-3.5">
              <p className="text-[11px] font-semibold text-slate-600">Persiapan (H-7)</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {dueBuckets.h7.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Jatuh tempo 4–7 hari</p>
            </div>
          </div>

          {/* 1. Group WhatsApp R&D Digest */}
          <section className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  1. Rangkuman Grup WhatsApp R&amp;D
                </h3>
                <p className="text-xs text-slate-500">
                  Satu pesan ringkas berisi seluruh proyek jatuh tempo untuk dibagikan ke Grup WA
                  R&amp;D (tanpa biaya API).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyText('group', groupMessage)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {copiedKey === 'group' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" /> Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Salin Teks
                    </>
                  )}
                </button>
                <a
                  href={groupWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors"
                >
                  <Send className="w-3.5 h-3.5" /> Kirim ke Grup WA
                </a>
              </div>
            </div>
            <pre className="w-full max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
              {groupMessage}
            </pre>
          </section>

          {/* 2. Per-PIC & Section Head Individual WhatsApp Reminders */}
          <section className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                2. Pengingat Pribadi ke PIC &amp; Section Head ({picDigests.length})
              </h3>
              <p className="text-xs text-slate-500">
                Jika nomor WhatsApp sudah diisi oleh Manager R&amp;D di menu Tim &amp; Akun, tombol
                di bawah langsung membuka obrolan pribadi PIC/Section Head tersebut.
              </p>
            </div>

            {picDigests.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Tidak ada proyek yang terlambat atau mendekati tenggat 7 hari pada periode ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {picDigests.map((digest) => {
                  const overdueCount = digest.items.filter((i) => i.bucket === 'overdue').length;
                  return (
                    <div
                      key={digest.key}
                      className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {digest.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {digest.roleLabel} · Section {digest.section}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border shrink-0 tabular-nums ${
                              overdueCount > 0
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {digest.items.length} proyek
                            {overdueCount > 0 ? ` (${overdueCount} terlambat)` : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {digest.whatsappNumber ? (
                            <span className="text-emerald-700 font-medium tabular-nums">
                              WA: +{digest.whatsappNumber}
                            </span>
                          ) : (
                            <span className="text-amber-700">
                              Nomor WA belum diisi di Tim &amp; Akun (pilih kontak manual saat buka
                              WA)
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyText(digest.key, digest.message)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          {copiedKey === digest.key ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" /> Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Salin
                            </>
                          )}
                        </button>
                        <a
                          href={digest.waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-[11px] font-semibold text-white transition-colors"
                        >
                          <Send className="w-3 h-3" /> Kirim WA
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: KESEHATAN & UJI BEBAN */}
      {activeTab === 'health' && (
        <div className="space-y-5" data-testid="admin-health-tab">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Pemantauan Kesehatan Server &amp; Database
            </h3>
            <button
              type="button"
              onClick={() => void loadSystemStatus()}
              disabled={isLoadingStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStatus ? 'animate-spin' : ''}`} />
              Periksa Ulang
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">Status Database</span>
                <Database className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-base font-bold text-emerald-700">
                {isLoadingStatus ? 'Memeriksa...' : systemStatus?.ok ? 'Terhubung (D1)' : 'Gangguan'}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Latensi ping: {systemStatus ? `${systemStatus.dbLatencyMs} ms` : '-'}
              </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">Kapasitas D1</span>
                <Archive className="w-4 h-4 text-[#D9232E]" />
              </div>
              <p className="text-base font-bold text-slate-900 tabular-nums">
                {formatBytes(systemStatus?.databaseBytes || 0)}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {storagePercentUsed < 0.01 && storagePercentUsed > 0
                  ? '<0.01%'
                  : `${storagePercentUsed.toFixed(2)}%`}{' '}
                dari {formatBytes(systemStatus?.storageLimitBytes || CLOUDFLARE_D1_FREE_LIMIT_BYTES)}
              </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">Rekam Data D1</span>
                <Activity className="w-4 h-4 text-slate-500" />
              </div>
              <p className="text-base font-bold text-slate-900 tabular-nums">
                {systemStatus ? `${systemStatus.totalProjects} Proyek` : '-'}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {systemStatus
                  ? `${systemStatus.totalKpiDocs} Dok KPI · ${systemStatus.activeUsers} Akun Aktif`
                  : '-'}
              </p>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">Sandi Bawaan Server</span>
                {systemStatus?.defaultPasswordConfigured ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                )}
              </div>
              <p
                className={`text-base font-bold ${
                  systemStatus?.defaultPasswordConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {systemStatus === null
                  ? '-'
                  : systemStatus.defaultPasswordConfigured
                  ? 'Terkonfigurasi'
                  : 'Belum Disetel'}
              </p>
              <p className="text-[11px] text-slate-500">
                {systemStatus?.defaultPasswordConfigured
                  ? 'Secret produksi aktif'
                  : 'Setel DEFAULT_USER_PASSWORD di Cloudflare'}
              </p>
            </div>
          </div>

          {/* Controlled Safe Read-Only Load Test */}
          <section className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Uji Beban Terkendali (Read-Only &amp; Aman)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mensimulasikan beberapa permintaan baca ringan secara bersamaan ke server untuk
                  mengukur responsivitas tanpa menulis atau mengubah data proyek.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Jumlah permintaan uji beban"
                  value={loadConcurrency}
                  onChange={(e) => setLoadConcurrency(Number(e.target.value) as 5 | 10 | 20)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <option value={5}>5 Permintaan Paralel</option>
                  <option value={10}>10 Permintaan Paralel</option>
                  <option value={20}>20 Permintaan Paralel</option>
                </select>
                <button
                  type="button"
                  disabled={isRunningLoadTest}
                  onClick={() => void handleRunLoadTest()}
                  data-testid="run-load-test-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D9232E] hover:bg-[#B91C26] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {isRunningLoadTest ? 'Menguji...' : 'Jalankan Uji Beban'}
                </button>
              </div>
            </div>

            {loadTestResult && (
              <div
                data-testid="load-test-result"
                className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800">
                    Hasil Uji ({loadTestResult.concurrency} Permintaan Paralel)
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Dijalankan pukul {loadTestResult.ranAt}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                    <p className="text-[11px] text-slate-500">Keberhasilan</p>
                    <p
                      className={`font-bold mt-0.5 tabular-nums ${
                        loadTestResult.failed === 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {loadTestResult.succeeded} / {loadTestResult.totalRequests} sukses
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                    <p className="text-[11px] text-slate-500">Rata-rata Latensi</p>
                    <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                      {loadTestResult.avgMs} ms
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                    <p className="text-[11px] text-slate-500">P95 Latensi</p>
                    <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                      {loadTestResult.p95Ms} ms
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-lg px-3 py-2">
                    <p className="text-[11px] text-slate-500">Min / Maks</p>
                    <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                      {loadTestResult.minMs} / {loadTestResult.maxMs} ms
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: RIWAYAT AKTIVITAS */}
      {activeTab === 'activity' && <ActivityLogPanel onFetchLogs={onFetchActivityLogs} />}
    </div>
  );
}
