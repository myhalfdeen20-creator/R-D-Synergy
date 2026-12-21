import { Project, UserAccount } from '../types';
import { extractPICs, getEffectiveProjectStatus, getWibTodayISO } from '../utils';
import { isUserActive, normalizeWhatsappNumber } from '../auth/users';

export type DueUrgencyBucket = 'overdue' | 'h1' | 'h3' | 'h7';

export interface DueProjectItem {
  project: Project;
  daysUntilDue: number;
  bucket: DueUrgencyBucket;
}

export interface DueProjectBuckets {
  overdue: DueProjectItem[];
  h1: DueProjectItem[];
  h3: DueProjectItem[];
  h7: DueProjectItem[];
  all: DueProjectItem[];
}

export interface PicWhatsappDigest {
  recipientType: 'pic' | 'section-head';
  key: string;
  displayName: string;
  roleLabel: string;
  section: string;
  whatsappNumber?: string;
  items: DueProjectItem[];
  message: string;
  waUrl: string;
}

export interface BackupAgeStatus {
  status: 'fresh' | 'stale' | 'never';
  daysSince: number | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseISODate(isoDate?: string): Date | null {
  if (!isoDate) return null;
  const clean = isoDate.trim().slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const yr = Number(match[1]);
  const mo = Number(match[2]) - 1;
  const dy = Number(match[3]);
  const dt = new Date(Date.UTC(yr, mo, dy));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== yr ||
    dt.getUTCMonth() !== mo ||
    dt.getUTCDate() !== dy
  ) {
    return null;
  }
  return dt;
}

function parseDateToUtcDay(isoDate: string): number | null {
  const parsed = parseISODate(isoDate);
  if (!parsed) return null;
  return parsed.getTime();
}

/**
 * Computes ISO 8601 week key (`YYYY-Www`) from a `YYYY-MM-DD` WIB date string.
 */
export function getIsoWeekKey(todayIso: string = getWibTodayISO()): string {
  const parsed = parseISODate(todayIso) || new Date();
  const d = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function formatShortIndonesianDate(isoDate: string): string {
  const parsed = parseISODate(isoDate);
  if (!parsed) return isoDate || '-';
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function buildSafeWhatsappUrl(message: string, rawPhone?: string): string {
  const encodedText = encodeURIComponent(message);
  const cleanPhone = normalizeWhatsappNumber(rawPhone);
  if (cleanPhone) {
    return `https://wa.me/${cleanPhone}?text=${encodedText}`;
  }
  return `https://api.whatsapp.com/send?text=${encodedText}`;
}

export function classifyDueProjects(
  projects: Project[],
  todayIso: string = getWibTodayISO()
): DueProjectBuckets {
  const todayUtc = parseDateToUtcDay(todayIso);
  const buckets: DueProjectBuckets = {
    overdue: [],
    h1: [],
    h3: [],
    h7: [],
    all: [],
  };

  if (todayUtc === null) return buckets;

  for (const project of projects) {
    const effStatus = getEffectiveProjectStatus(project);
    if (effStatus === 'Completed' || effStatus === 'Hold/Cancel') {
      continue;
    }
    const targetUtc = parseDateToUtcDay(project.targetPenyelesaian);
    if (targetUtc === null) continue;

    const daysUntilDue = Math.round((targetUtc - todayUtc) / MS_PER_DAY);
    if (daysUntilDue > 7) continue;

    let bucket: DueUrgencyBucket;
    if (daysUntilDue < 0) {
      bucket = 'overdue';
    } else if (daysUntilDue <= 1) {
      bucket = 'h1';
    } else if (daysUntilDue <= 3) {
      bucket = 'h3';
    } else {
      bucket = 'h7';
    }

    const item: DueProjectItem = { project, daysUntilDue, bucket };
    buckets[bucket].push(item);
    buckets.all.push(item);
  }

  const sortByUrgency = (a: DueProjectItem, b: DueProjectItem) => {
    if (a.daysUntilDue !== b.daysUntilDue) return a.daysUntilDue - b.daysUntilDue;
    return a.project.kodeProject.localeCompare(b.project.kodeProject, 'id', { numeric: true });
  };

  buckets.overdue.sort(sortByUrgency);
  buckets.h1.sort(sortByUrgency);
  buckets.h3.sort(sortByUrgency);
  buckets.h7.sort(sortByUrgency);
  buckets.all.sort(sortByUrgency);

  return buckets;
}

function formatDueBadgeText(daysUntilDue: number): string {
  if (daysUntilDue < 0) return `Terlambat ${Math.abs(daysUntilDue)} hari`;
  if (daysUntilDue === 0) return 'Jatuh tempo HARI INI';
  return `H-${daysUntilDue}`;
}

export function buildGroupWhatsappDigest(
  buckets: DueProjectBuckets,
  todayIso: string = getWibTodayISO(),
  selectedYear?: string
): string {
  const dateLabel = formatShortIndonesianDate(todayIso);
  const periodLabel = selectedYear && selectedYear !== 'All' ? ` (${selectedYear})` : '';
  const lines: string[] = [
    `*Pengingat Mingguan Proyek R&D Synergy${periodLabel}*`,
    `Tanggal: ${dateLabel}`,
    `Ringkasan: ${buckets.overdue.length} Terlambat · ${buckets.h1.length} H-1/Hari Ini · ${buckets.h3.length} H-3 · ${buckets.h7.length} H-7`,
    '',
  ];

  if (buckets.all.length === 0) {
    lines.push('Seluruh proyek aktif berjalan sesuai jadwal. Tidak ada tenggat dalam 7 hari ke depan.');
    return lines.join('\n');
  }

  const appendSection = (title: string, items: DueProjectItem[], maxItems = 10) => {
    if (items.length === 0) return;
    lines.push(`*${title} (${items.length}):*`);
    items.slice(0, maxItems).forEach((item, idx) => {
      const p = item.project;
      lines.push(
        `${idx + 1}. [${p.section}] ${p.kodeProject} — ${p.namaProject} | PIC: ${p.pic || '-'} | ${formatDueBadgeText(item.daysUntilDue)} (${formatShortIndonesianDate(p.targetPenyelesaian)}) | Progress ${p.progress}%`
      );
    });
    if (items.length > maxItems) {
      lines.push(`...dan ${items.length - maxItems} proyek lainnya di R&D Synergy.`);
    }
    lines.push('');
  };

  appendSection('TERLAMBAT (OVERDUE)', buckets.overdue, 12);
  appendSection('JATUH TEMPO H-1 / HARI INI', buckets.h1, 10);
  appendSection('MENDEKATI TENGGAT (H-3)', buckets.h3, 8);
  appendSection('PERSIAPAN TENGGAT (H-7)', buckets.h7, 8);

  lines.push('Mohon seluruh PIC & Section Head memperbarui progres terbaru di R&D Synergy.');
  return lines.join('\n').trim();
}

export function buildPicWhatsappDigests(
  buckets: DueProjectBuckets,
  users: UserAccount[],
  todayIso: string = getWibTodayISO()
): PicWhatsappDigest[] {
  const userByPic = new Map<string, UserAccount>();
  users.forEach((u) => {
    userByPic.set(u.picKey.trim().toUpperCase(), u);
  });

  // 1. Group by individual PIC
  const picMap = new Map<string, DueProjectItem[]>();
  buckets.all.forEach((item) => {
    const pics = extractPICs(item.project.pic);
    pics.forEach((rawPic) => {
      const key = rawPic.trim().toUpperCase();
      if (!key || key === 'TBD') return;
      const list = picMap.get(key) || [];
      if (!list.some((x) => x.project.id === item.project.id)) {
        list.push(item);
      }
      picMap.set(key, list);
    });
  });

  const digests: PicWhatsappDigest[] = [];
  const dateLabel = formatShortIndonesianDate(todayIso);

  picMap.forEach((items, picKey) => {
    const account = userByPic.get(picKey);
    const displayName = account?.fullName || picKey;
    const whatsappNumber = normalizeWhatsappNumber(account?.whatsappNumber);
    const section = account?.section || items[0]?.project.section || '-';

    const lines = [
      `Halo *${displayName}*,`,
      `Berikut pengingat proyek R&D Synergy yang perlu diperhatikan per ${dateLabel}:`,
      '',
    ];
    items.forEach((item, idx) => {
      const p = item.project;
      lines.push(
        `${idx + 1}. ${p.kodeProject} — ${p.namaProject} (${formatDueBadgeText(item.daysUntilDue)}, target ${formatShortIndonesianDate(p.targetPenyelesaian)}, progres ${p.progress}%)`
      );
    });
    lines.push('', 'Mohon update progres atau rencana penyelesaian terbaru di R&D Synergy. Terima kasih.');

    const message = lines.join('\n');
    digests.push({
      recipientType: 'pic',
      key: `pic:${picKey}`,
      displayName,
      roleLabel: account?.role || 'PIC / Staff',
      section,
      whatsappNumber,
      items,
      message,
      waUrl: buildSafeWhatsappUrl(message, whatsappNumber),
    });
  });

  // 2. Section Head escalations (overdue & H-3 within their section)
  const urgentItems = [...buckets.overdue, ...buckets.h1, ...buckets.h3];
  const activeSectionHeads = users.filter((u) => u.role === 'Section Head' && isUserActive(u));

  activeSectionHeads.forEach((sh) => {
    const secUrgent = urgentItems.filter((item) => item.project.section === sh.section);
    if (secUrgent.length === 0) return;
    const whatsappNumber = normalizeWhatsappNumber(sh.whatsappNumber);
    const lines = [
      `Halo *${sh.fullName}* (Section Head ${sh.section}),`,
      `Ringkasan eskalasi proyek prioritas Section ${sh.section} per ${dateLabel} (Overdue & H-3):`,
      '',
    ];
    secUrgent.slice(0, 12).forEach((item, idx) => {
      const p = item.project;
      lines.push(
        `${idx + 1}. ${p.kodeProject} — ${p.namaProject} | PIC: ${p.pic || '-'} | ${formatDueBadgeText(item.daysUntilDue)} (${p.progress}%)`
      );
    });
    if (secUrgent.length > 12) {
      lines.push(`...dan ${secUrgent.length - 12} proyek prioritas lainnya.`);
    }
    lines.push('', 'Mohon bantu review dan tindak lanjut bersama PIC terkait. Terima kasih.');

    const message = lines.join('\n');
    digests.push({
      recipientType: 'section-head',
      key: `sh:${sh.id}`,
      displayName: sh.fullName,
      roleLabel: `Section Head · ${sh.section}`,
      section: sh.section,
      whatsappNumber,
      items: secUrgent,
      message,
      waUrl: buildSafeWhatsappUrl(message, whatsappNumber),
    });
  });

  // Sort: PICs with overdue first, then count desc, then Section Heads
  return digests.sort((a, b) => {
    if (a.recipientType !== b.recipientType) {
      return a.recipientType === 'pic' ? -1 : 1;
    }
    const overdueA = a.items.filter((i) => i.bucket === 'overdue').length;
    const overdueB = b.items.filter((i) => i.bucket === 'overdue').length;
    if (overdueA !== overdueB) return overdueB - overdueA;
    if (a.items.length !== b.items.length) return b.items.length - a.items.length;
    return a.displayName.localeCompare(b.displayName, 'id');
  });
}

export function getBackupAgeStatus(
  lastBackupIso: string | undefined,
  todayIso: string = getWibTodayISO(),
  staleDays = 30
): BackupAgeStatus {
  if (!lastBackupIso) {
    return { status: 'never', daysSince: null };
  }
  const backupTime = new Date(lastBackupIso).getTime();
  const todayUtc = parseDateToUtcDay(todayIso);
  if (Number.isNaN(backupTime) || todayUtc === null) {
    return { status: 'never', daysSince: null };
  }
  const diffDays = Math.max(0, Math.floor((todayUtc + MS_PER_DAY - backupTime) / MS_PER_DAY));
  return {
    status: diffDays > staleDays ? 'stale' : 'fresh',
    daysSince: diffDays,
  };
}

export function buildAdminHealthWhatsappAlert(params: {
  storagePercentUsed: number;
  staleBackupYears: Array<{ year: string; status: 'never' | 'stale'; daysSince: number | null }>;
  defaultPasswordConfigured?: boolean;
  adminPhone?: string;
  todayIso?: string;
}): { hasAlert: boolean; reasons: string[]; message: string; waUrl: string } {
  const reasons: string[] = [];
  if (params.storagePercentUsed >= 70) {
    reasons.push(
      `Kapasitas Cloudflare D1 mencapai ${params.storagePercentUsed.toFixed(1)}% (batas peringatan 70%).`
    );
  }
  if (params.staleBackupYears.length > 0) {
    const labels = params.staleBackupYears
      .map((item) =>
        item.status === 'never'
          ? `Tahun ${item.year} (belum pernah di-backup)`
          : `Tahun ${item.year} (${item.daysSince} hari sejak backup terakhir)`
      )
      .join(', ');
    reasons.push(`Backup JSON perlu diperbarui: ${labels}.`);
  }
  if (params.defaultPasswordConfigured === false) {
    reasons.push('Konfigurasi DEFAULT_USER_PASSWORD belum disetel di environment server.');
  }

  const todayLabel = formatShortIndonesianDate(params.todayIso || getWibTodayISO());
  const message = [
    `*Peringatan Pemeliharaan Sistem — R&D Synergy*`,
    `Tanggal: ${todayLabel}`,
    '',
    ...reasons.map((r, i) => `${i + 1}. ${r}`),
    '',
    'Silakan buka menu Sistem & Monitoring atau Arsip & Tahun di R&D Synergy untuk tindak lanjut.',
  ].join('\n');

  return {
    hasAlert: reasons.length > 0,
    reasons,
    message,
    waUrl: buildSafeWhatsappUrl(message, params.adminPhone),
  };
}
