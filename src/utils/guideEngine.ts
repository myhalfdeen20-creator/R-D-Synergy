import { AppView, Role, Section, UserAccount, UserPermissions } from '../types';

export const GUIDE_VERSION = 'v1';

export type GuideCompletionStatus = 'completed' | 'skipped';

export interface GuideCompletionRecord {
  status: GuideCompletionStatus;
  updatedAt: string;
  version: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export type SpotlightPlacement = 'bottom' | 'top' | 'right' | 'left';

export interface SpotlightStep {
  id: string;
  view: AppView;
  anchorDesktop: string;
  anchorMobile?: string;
  category: string;
  title: string;
  description: string;
  tip?: string;
  preferredPlacement?: SpotlightPlacement;
}

export type GuideChapterId =
  | 'workflow'
  | 'projects'
  | 'kpi-support'
  | 'export-import'
  | 'roles-ops';

export type SectionGuideProfileId =
  | 'mtpp-npl'
  | 'imp-staff'
  | 'rtl'
  | 'sh-standard'
  | 'lab-adm-interim';

export interface GuideStepItem {
  id: string;
  title: string;
  summary: string;
  bullets: string[];
  note?: string;
  targetView?: AppView;
  targetViewLabel?: string;
  keywords: string[];
  roles?: Role[];
}

export interface SectionGuideProfile {
  id: SectionGuideProfileId;
  shortLabel: string;
  fullLabel: string;
  statusNote?: string;
  isInterim?: boolean;
  cadence: string;
  autoSyncedMetrics: string[];
  manualInputMetrics: string[];
  ippExportNote: string;
  howToFillSteps: string[];
  keywords: string[];
}

export interface ExportGuideRow {
  id: string;
  formatName: string;
  location: string;
  bestFor: string;
  notes: string;
  targetView: AppView;
  roles?: Role[];
  keywords: string[];
}

export interface QuickGuideSearchHit {
  id: string;
  chapterId: GuideChapterId;
  chapterLabel: string;
  sectionProfileId?: SectionGuideProfileId;
  title: string;
  snippet: string;
  targetView?: AppView;
}

export interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface SpotlightCardLayout {
  mode: 'anchored' | 'centered' | 'mobile-top' | 'mobile-bottom';
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  placement: SpotlightPlacement | 'center';
}

export function getGuideStorageKey(userId: string): string {
  const safeId = (userId || 'guest').trim().toLowerCase();
  return `rd_synergy_guide_${GUIDE_VERSION}_${safeId}`;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readGuideRecord(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): GuideCompletionRecord | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(getGuideStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuideCompletionRecord>;
    if (
      (parsed.status === 'completed' || parsed.status === 'skipped') &&
      parsed.version === GUIDE_VERSION
    ) {
      return {
        status: parsed.status,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        version: parsed.version,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeGuideRecord(
  userId: string,
  status: GuideCompletionStatus,
  storage: StorageLike | null = getDefaultStorage(),
  nowIso: string = new Date().toISOString()
): GuideCompletionRecord | null {
  if (!userId) return null;
  const record: GuideCompletionRecord = {
    status,
    updatedAt: nowIso,
    version: GUIDE_VERSION,
  };
  if (!storage) return record;
  try {
    storage.setItem(getGuideStorageKey(userId), JSON.stringify(record));
  } catch {
    // Ignore storage quota/private-mode errors safely
  }
  return record;
}

export function clearGuideRecord(
  userId: string,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage || !userId) return;
  try {
    storage.removeItem(getGuideStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}

export function shouldAutoLaunchTour(params: {
  user: UserAccount | null;
  record: GuideCompletionRecord | null;
  hasBlockingModal: boolean;
  skipAutostartParam?: boolean;
}): boolean {
  const { user, record, hasBlockingModal, skipAutostartParam = false } = params;
  if (!user) return false;
  if (skipAutostartParam) return false;
  if (hasBlockingModal) return false;
  if (record && record.version === GUIDE_VERSION) return false;
  return true;
}

export function hasSkipTourQueryParam(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search);
    return params.get('autostart') === '1' || params.get('notour') === '1';
  } catch {
    return false;
  }
}

/**
 * Generates concise, role-adapted Spotlight Tour steps (7 steps per role).
 * Menus the user cannot access are automatically omitted.
 */
export function getSpotlightStepsForUser(
  user: UserAccount,
  permissions: UserPermissions
): SpotlightStep[] {
  const isManager = user.role === 'Manager R&D' || permissions.canManageTeam;
  const isAdmin = user.role === 'Admin R&D' || permissions.canManageSystem;
  const isSectionHead = user.role === 'Section Head';

  const sectionLabel =
    user.section === 'All' ? 'seluruh section R&D' : `section ${user.section}`;

  const steps: SpotlightStep[] = [
    {
      id: 'year-selector',
      view: 'dashboard',
      anchorDesktop: 'year-selector',
      anchorMobile: 'year-selector',
      category: 'Langkah Awal',
      title: 'Pemilih Tahun Kerja',
      description:
        'Pilih tahun data (mis. 2026) di sini. Pilihan tahun langsung menyinkronkan angka pada Dashboard, Projects Hub, Support Data, dan Performance KPI secara serentak.',
      tip: isAdmin
        ? 'Anda dapat membuka menu Arsip & Tahun di sidebar untuk menambah tahun baru atau melakukan Backup/Restore JSON.'
        : 'Pastikan tahun yang dipilih sesuai sebelum mulai mengisi atau mengekspor laporan.',
      preferredPlacement: 'bottom',
    },
    {
      id: 'main-nav',
      view: 'dashboard',
      anchorDesktop: 'sidebar-nav',
      anchorMobile: 'mobile-nav',
      category: 'Navigasi Utama',
      title: `Menu Sesuai Peran (${user.role})`,
      description: `Navigasi ini otomatis menyesuaikan hak akses Anda untuk ${sectionLabel}. Berpindah antara Dashboard, Projects Hub, Performance KPI, dan Support Data cukup satu klik.`,
      tip: 'Di desktop, bagian bawah sidebar menampilkan On-Time SLA Rate; di ponsel, tombol Panduan (?) tersedia langsung di bilah atas dan menu Ganti Sandi ada di ikon avatar.',
      preferredPlacement: 'right',
    },
    {
      id: 'dashboard-export',
      view: 'dashboard',
      anchorDesktop: 'dashboard-export',
      anchorMobile: 'dashboard-export',
      category: 'Dashboard & Laporan',
      title: 'Export Slide PPT, Excel & PDF',
      description:
        'Gunakan menu Export ini untuk mengunduh Slide Presentasi PPT rapat manajemen, daftar proyek ke Excel, atau ringkasan PDF. Kartu statistik di Dashboard juga bisa diklik untuk langsung memfilter Projects Hub.',
      tip: 'Export Excel & PDF otomatis mengikuti tahun dan filter section yang sedang aktif di layar.',
      preferredPlacement: 'bottom',
    },
    {
      id: 'tracker-toolbar',
      view: 'tracker',
      anchorDesktop: 'tracker-toolbar',
      anchorMobile: 'tracker-toolbar',
      category: 'Projects Hub',
      title: 'Kelola Proyek, Filter PIC & Import Excel',
      description: permissions.canCreateProject
        ? 'Cari proyek, filter per status atau PIC (sudah dilengkapi penanda section), tambah proyek baru, atau import masal dari Excel. Klik baris proyek mana pun untuk mengisi Target/Actual Date tahapan.'
        : 'Cari proyek milik Anda atau filter per status & PIC (dilengkapi penanda section). Klik baris proyek untuk memperbarui Actual Date tahapan dan catatan progres secara langsung.',
      tip: 'Setiap perubahan tanggal aktual tahapan proyek langsung tersinkron ke perhitungan Timeline, Speed, dan Productivity di KPI.',
      preferredPlacement: 'bottom',
    },
    {
      id: 'support-controls',
      view: 'support',
      anchorDesktop: 'support-controls',
      anchorMobile: 'support-controls',
      category: 'Support Data KPI',
      title: 'Input Data Pendukung Bulanan',
      description:
        'Pilih Section (bila tersedia lebih dari satu), pilih nama PIC, lalu tentukan Bulan penilaian. Form input di bawahnya otomatis menyesuaikan template section masing-masing (MTPP/NPL, IMP, RTL, atau Section Head).',
      tip: 'Jangan lupa menekan tombol Simpan setelah selesai mengisi agar nilai langsung terbaca di Performance KPI.',
      preferredPlacement: 'bottom',
    },
    {
      id: 'kpi-actions',
      view: 'kpi',
      anchorDesktop: 'kpi-actions',
      anchorMobile: 'kpi-actions',
      category: 'Performance KPI & IPP',
      title: 'Pantau Skor KPI & Export/Import IPP',
      description:
        'Skor bulanan dan tahunan dihitung otomatis dari gabungan data proyek dan Support Data. Gunakan tombol Export IPP untuk mengunduh file Excel sesuai template section, atau Import IPP untuk rekonsiliasi cepat.',
      tip: 'Klik angka atau tombol lengkapi Support Data bila masih ada bulan yang belum diisi.',
      preferredPlacement: 'bottom',
    },
  ];

  // Role-specific 7th closing step
  if (isManager) {
    steps.push({
      id: 'team-management',
      view: 'team',
      anchorDesktop: 'team-header',
      anchorMobile: 'team-header',
      category: 'Khusus Manager R&D',
      title: 'Tim & Akun + Riwayat Aktivitas',
      description:
        'Kelola data anggota tim, nomor WhatsApp untuk pengingat, serah terima (handover) proyek saat rotasi/resign, reset sandi, serta pantau tab Riwayat Aktivitas (Read-Only) seluruh perubahan data.',
      tip: 'Tombol Panduan (?) di kanan atas selalu tersedia kapan saja bila ingin membaca panduan detail per section atau mengulang tur ini.',
      preferredPlacement: 'bottom',
    });
  } else if (isAdmin) {
    steps.push({
      id: 'admin-system',
      view: 'system',
      anchorDesktop: 'system-header',
      anchorMobile: 'system-header',
      category: 'Khusus Admin R&D',
      title: 'Sistem, Pengingat WA & Uji Beban',
      description:
        'Di sini Anda mengelola Pengingat Jatuh Tempo ke WhatsApp (jadwal mingguan), memantau Kesehatan Database D1 & menjalankan Uji Beban Aman (Read-Only), serta melihat Riwayat Aktivitas. Arsip & Backup JSON ada di menu samping.',
      tip: 'Anda juga mendapat pengingat otomatis bila cadangan Backup JSON tahun aktif sudah lebih dari 30 hari.',
      preferredPlacement: 'bottom',
    });
  } else if (isSectionHead) {
    steps.push({
      id: 'sh-semester-note',
      view: 'kpi',
      anchorDesktop: 'kpi-score-summary',
      anchorMobile: 'kpi-score-summary',
      category: 'Khusus Section Head',
      title: 'Skor Kumulatif Semester & Sinkronisasi Tim',
      description:
        'Untuk Section Head, evaluasi berjalan kumulatif per semester (H1 Jan–Jun, reset di H2 Jul–Des). Metrik proyek, Kaizen, SLA, dan Dokumentasi tim tersinkron otomatis; metrik khusus seperti Budget, Disiplin, dan Reporting diisi manual di Support Data.',
      tip: 'Buka tombol Panduan (?) di kanan atas kapan saja untuk melihat daftar lengkap metrik otomatis vs manual Section Head.',
      preferredPlacement: 'top',
    });
  } else {
    steps.push({
      id: 'help-replay',
      view: 'kpi',
      anchorDesktop: 'header-help-btn',
      anchorMobile: 'mobile-help-btn',
      category: 'Pusat Panduan',
      title: 'Buka Panduan Ringkas Kapan Saja',
      description:
        'Perlu melihat rincian cara mengisi Support Data khusus section Anda atau perbedaan tiap tombol Export? Klik tombol Panduan (?) ini kapan saja untuk membuka Panduan Ringkas atau mengulang Tur Sorot.',
      tip: 'Anda juga bisa mencari kata kunci seperti "PPT", "RTL", "IMP", atau "IPP" di dalam Panduan Ringkas.',
      preferredPlacement: 'bottom',
    });
  }

  return steps;
}

export const GUIDE_CHAPTERS: {
  id: GuideChapterId;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'workflow',
    label: 'Alur Kerja Cepat',
    shortLabel: 'Alur Kerja',
    description: 'Urutan langkah kerja harian & bulanan dari update proyek hingga export laporan.',
  },
  {
    id: 'projects',
    label: 'Cara Isi Projects Hub',
    shortLabel: 'Projects',
    description: 'Panduan menambah proyek, mengisi tanggal aktual tahapan, filter PIC, dan import Excel.',
  },
  {
    id: 'kpi-support',
    label: 'Support Data & KPI per Section',
    shortLabel: 'Support & KPI',
    description: 'Panduan pengisian spesifik untuk MTPP/NPL, IMP, RTL, Section Head, serta catatan LAB/ADM.',
  },
  {
    id: 'export-import',
    label: 'Panduan Export & Import',
    shortLabel: 'Export',
    description: 'Kapan memakai Slide PPT, Projects Excel/PDF, Excel IPP, serta Backup JSON.',
  },
  {
    id: 'roles-ops',
    label: 'Peran Khusus & Sistem',
    shortLabel: 'Peran',
    description: 'Panduan khusus Manager R&D, Admin R&D (WA & Monitoring), keamanan sandi, dan PWA.',
  },
];

export const WORKFLOW_STEPS: GuideStepItem[] = [
  {
    id: 'wf-1',
    title: '1. Pastikan Tahun Kerja Sesuai',
    summary: 'Periksa pemilih tahun di bilah Header sebelum mulai mengisi atau mengekspor data.',
    bullets: [
      'Tahun yang dipilih (mis. 2026) berlaku serentak untuk Dashboard, Projects Hub, Support Data, dan Performance KPI.',
      'Jika ingin melihat arsip tahun sebelumnya, cukup ganti pilihan tahun tanpa perlu login ulang.',
    ],
    targetView: 'dashboard',
    targetViewLabel: 'Buka Dashboard',
    keywords: ['tahun', 'filter', 'awal', 'header', 'dashboard'],
  },
  {
    id: 'wf-2',
    title: '2. Perbarui Progres Tahapan di Projects Hub',
    summary: 'Update Target Date dan Actual Date secara rutin setiap kali tahapan proyek selesai.',
    bullets: [
      'Buka Projects Hub lalu klik proyek yang ingin diperbarui.',
      'Isi Actual Date pada tahapan yang sudah selesai — sistem otomatis menghitung status On-Going, Overdue, atau Completed.',
      'Data timeline proyek ini otomatis menyuplai nilai Timeline, Speed, dan Productivity pada KPI tanpa perlu input ulang.',
    ],
    targetView: 'tracker',
    targetViewLabel: 'Buka Projects Hub',
    keywords: ['proyek', 'project', 'tahapan', 'actual date', 'timeline', 'sla', 'overdue'],
  },
  {
    id: 'wf-3',
    title: '3. Lengkapi Support Data KPI Akhir Bulan',
    summary: 'Isi metrik pendukung bulanan yang tidak berasal dari timeline proyek.',
    bullets: [
      'Masuk ke menu Support Data KPI, pilih Section (jika tersedia), pilih nama PIC, lalu pilih Bulan.',
      'Isi angka/status pada form sesuai template section masing-masing (MTPP/NPL, IMP, RTL, atau Section Head).',
      'Wajib klik tombol Simpan agar perubahan tersimpan ke database dan langsung masuk ke skor KPI.',
    ],
    note: 'Untuk Section Head, beberapa metrik kumulatif tim sudah otomatis ditarik; cukup lengkapi metrik manual khusus Section Head.',
    targetView: 'support',
    targetViewLabel: 'Buka Support Data KPI',
    keywords: ['support data', 'bulanan', 'simpan', 'input', 'manual', 'section head'],
  },
  {
    id: 'wf-4',
    title: '4. Evaluasi Skor KPI & Export Laporan',
    summary: 'Verifikasi hasil akhir skor di Performance KPI dan unduh laporan sesuai kebutuhan rapat.',
    bullets: [
      'Buka Performance KPI untuk meninjau rincian skor bulanan, rata-rata tahunan, atau kumulatif semester (Section Head).',
      'Gunakan Export Excel IPP di Performance KPI untuk dokumen penilaian individu.',
      'Gunakan Export Slide PPT / Excel / PDF di Dashboard untuk bahan presentasi rapat manajemen.',
    ],
    targetView: 'kpi',
    targetViewLabel: 'Buka Performance KPI',
    keywords: ['kpi', 'ipp', 'export', 'ppt', 'excel', 'pdf', 'skor', 'rapat'],
  },
];

export const PROJECTS_GUIDE_ITEMS: GuideStepItem[] = [
  {
    id: 'prj-add-edit',
    title: 'Menambah & Mengedit Tahapan Proyek',
    summary: 'Cara membuat proyek baru dan memperbarui tanggal tahapan agar SLA tetap akurat.',
    bullets: [
      'Klik tombol "Tambah Proyek" (tersedia untuk Manager, Section Head, dan Admin) untuk membuat proyek baru lengkap dengan Kode, Nama, Section, Kategori Kompleksitas (Heavy/Medium/Easy), dan PIC.',
      'Klik baris proyek untuk membuka detail 14 tahapan SLA, lalu isi Target Date dan Actual Date sesuai realisasi.',
      'Bila terjadi perubahan jadwal resmi, gunakan fitur Extend / Revisi Target agar riwayat keterlambatan tercatat rapi.',
    ],
    note: 'Proteksi Anti-Timpa (Optimistic Locking): Jika dua orang membuka proyek yang sama bersamaan, sistem otomatis memperingatkan bila ada versi lebih baru agar data tidak saling menimpa.',
    targetView: 'tracker',
    targetViewLabel: 'Buka Projects Hub',
    keywords: ['tambah proyek', 'edit', 'tahapan', 'sla', 'target date', 'actual date', 'extend', 'konflik'],
  },
  {
    id: 'prj-filter-pic',
    title: 'Filter Status, Section & Penanda PIC Lintas Section',
    summary: 'Memudahkan pencarian proyek milik PIC tertentu sekaligus mengenali kolaborasi antar-section.',
    bullets: [
      'Gunakan kotak pencarian di Header (atau filter di toolbar Projects Hub) untuk menyaring proyek berdasarkan kode, nama, status, atau PIC.',
      'Daftar pilihan PIC sudah menampilkan penanda section (contoh: "NAMA · MTPP") agar tidak tertukar.',
      'Di tabel desktop maupun kartu mobile, nama PIC menampilkan lencana section ringkas — warna amber menandakan penugasan lintas-section.',
    ],
    targetView: 'tracker',
    targetViewLabel: 'Coba Filter Proyek',
    keywords: ['filter', 'cari', 'pic', 'section', 'lintas section', 'status', 'overdue', 'hold'],
  },
  {
    id: 'prj-import-excel',
    title: 'Import Proyek dari Excel',
    summary: 'Memasukkan banyak proyek sekaligus dari file spreadsheet kerja.',
    bullets: [
      'Klik tombol "Import Excel" di toolbar Projects Hub lalu pilih file .xlsx sesuai format.',
      'Mode Tambah/Gabung (Merge) menambah proyek baru tanpa menghapus proyek yang sudah ada.',
      'Mode Ganti (Replace, khusus hak akses tinggi) mengganti data proyek pada tahun aktif — selalu lakukan Backup JSON terlebih dahulu sebelum memakai mode ini.',
    ],
    targetView: 'tracker',
    targetViewLabel: 'Buka Projects Hub',
    keywords: ['import', 'excel', 'xlsx', 'merge', 'replace', 'upload', 'proyek'],
  },
];

/**
 * Modular Section-Specific KPI & Support Data Guide Profiles.
 * When LAB Staff & ADM standards are finalized later, only the `lab-adm-interim`
 * entry here needs to be updated — no Spotlight Tour or view components need changes.
 */
export const SECTION_GUIDE_PROFILES: SectionGuideProfile[] = [
  {
    id: 'mtpp-npl',
    shortLabel: 'MTPP & NPL (Staff)',
    fullLabel: 'PIC / Staff — Section MTPP & NPL',
    cadence: 'Evaluasi Bulanan (Jan–Des) + Rata-rata Tahunan',
    autoSyncedMetrics: [
      'Timeline / On-Time Delivery (otomatis dari Actual vs Target Date proyek)',
      'Speed / Kecepatan Penyelesaian Proyek',
      'Productivity / Jumlah & bobot kompleksitas proyek selesai',
    ],
    manualInputMetrics: [
      'Benefit & Sensoric Evaluation',
      'Kaizen / Improvement & On-Time SLA Support',
      'Sistem Compliance, Basic Principle, Documentation & Cost Trial',
      'Behavior Score (diisi oleh atasan/penilai yang berwenang)',
    ],
    ippExportNote:
      'Export IPP menghasilkan workbook Excel format standar MTPP/NPL lengkap dengan bobot dan perhitungan skor otomatis.',
    howToFillSteps: [
      'Buka Support Data KPI → pilih Section (MTPP atau NPL) → pilih nama PIC → pilih Bulan.',
      'Periksa ringkasan proyek otomatis di bagian atas untuk memastikan proyek bulan tersebut sudah tercatat.',
      'Isi seluruh kolom input manual (Benefit, Sensoric, Kaizen, Compliance, Documentation, Cost Trial) lalu tekan Simpan.',
      'Buka Performance KPI untuk memastikan total skor sudah terbarui dan gunakan Export IPP bila diperlukan.',
    ],
    keywords: ['mtpp', 'npl', 'staff', 'pic', 'benefit', 'sensoric', 'kaizen', 'cost trial', 'ipp'],
  },
  {
    id: 'imp-staff',
    shortLabel: 'IMP (Staff)',
    fullLabel: 'PIC / Staff — Section IMP',
    cadence: 'Evaluasi Bulanan (Jan–Des) dengan Panel Khusus IMP Staff',
    autoSyncedMetrics: [
      'Progres & ketepatan timeline proyek IMP dari Projects Hub',
      'Ringkasan penyelesaian tugas lintas proyek aktif',
    ],
    manualInputMetrics: [
      'Parameter khusus Uji Sensori & Validasi Panel IMP',
      'Akurasi Laporan & Ketepatan Dokumentasi Hasil Uji',
      'Kaizen, Kepatuhan Sistem, Basic Principle & Behavior',
    ],
    ippExportNote:
      'Export & Import IPP otomatis mendeteksi akun IMP Staff dan memakai template khusus IPP IMP Staff.',
    howToFillSteps: [
      'Buka Support Data KPI → pilih Section IMP → pilih nama PIC IMP → pilih Bulan.',
      'Form khusus IMP Staff akan tampil otomatis (fokus pada uji sensori, akurasi laporan, dan parameter operasional IMP).',
      'Lengkapi seluruh field yang aktif pada bulan berjalan, lalu klik tombol Simpan.',
      'Buka Performance KPI untuk meninjau tampilan skor khusus IMP Staff dan mengekspor Excel IPP IMP.',
    ],
    keywords: ['imp', 'staff', 'sensori', 'akurasi laporan', 'uji', 'ipp imp'],
  },
  {
    id: 'rtl',
    shortLabel: 'RTL (Staff & SH)',
    fullLabel: 'Section RTL — PIC / Staff & Section Head',
    cadence: 'Evaluasi Bulanan & Semesteran dengan Panel Khusus RTL',
    autoSyncedMetrics: [
      'Data proyek & ketepatan jadwal proyek section RTL dari Projects Hub',
      'Agregasi kinerja proyek tim (untuk tampilan Section Head RTL)',
    ],
    manualInputMetrics: [
      'Parameter operasional khusus RTL (diinput pada panel Support Data RTL)',
      'Kepatuhan prosedur, ketepatan pelaporan, Kaizen & dokumentasi RTL',
      'Behavior & evaluasi kepemimpinan (khusus Section Head RTL)',
    ],
    ippExportNote:
      'Export & Import IPP otomatis memakai format khusus RTL Staff atau RTL Section Head sesuai jabatan akun.',
    howToFillSteps: [
      'Buka Support Data KPI → pilih Section RTL → pilih PIC atau Section Head RTL → pilih Bulan.',
      'Lengkapi panel khusus RTL yang muncul otomatis sesuai jabatan (Staff vs Section Head).',
      'Klik Simpan, lalu buka Performance KPI untuk memverifikasi skor pada tampilan khusus RTL dan Export IPP RTL.',
    ],
    keywords: ['rtl', 'section head rtl', 'staff rtl', 'panel rtl', 'ipp rtl'],
  },
  {
    id: 'sh-standard',
    shortLabel: 'Section Head',
    fullLabel: 'Section Head (MTPP, NPL, IMP, LAB)',
    cadence: 'Kumulatif per Semester — H1 (Jan–Jun) & Reset pada H2 (Jul–Des)',
    autoSyncedMetrics: [
      'Metrik Proyek Section (Timeline, Speed, Productivity kumulatif proyek satu section)',
      'Agregasi Tim: Kaizen, SLA, dan Documentation otomatis ditarik dari Support Data bawahan satu section',
    ],
    manualInputMetrics: [
      'Project Cost vs Budget (realisasi biaya terhadap anggaran)',
      'Disciplinary & Absenteeism (kedisiplinan & kehadiran tim)',
      'Reporting Skill & Penyelarasan Performance',
      'Behavior Score (diisi oleh Manager R&D)',
    ],
    ippExportNote:
      'Export IPP Section Head otomatis menyusun lembar penilaian kumulatif semester (H1/H2) sesuai standar jabatan Section Head.',
    howToFillSteps: [
      'Pastikan seluruh bawahan di section Anda sudah memperbarui proyek dan menyimpan Support Data bulan berjalan terlebih dahulu.',
      'Buka Support Data KPI → pilih Section Anda → pilih akun Section Head → pilih Bulan.',
      'Panel khusus Section Head menampilkan angka yang sudah tersinkron otomatis dari tim; cukup isi kolom manual (Budget, Disiplin, Reporting Skill, Penyelarasan).',
      'Klik Simpan lalu tinjau hasil kumulatif semester H1/H2 di Performance KPI.',
    ],
    keywords: [
      'section head',
      'sh',
      'semester',
      'h1',
      'h2',
      'juli',
      'kumulatif',
      'budget',
      'disiplin',
      'reporting',
      'otomatis',
    ],
  },
  {
    id: 'lab-adm-interim',
    shortLabel: 'LAB & ADM (Sementara)',
    fullLabel: 'LAB Staff & ADM — Format Standar Sementara',
    isInterim: true,
    statusNote:
      'Indikator baku khusus LAB Staff dan ADM sedang dalam tahap pembakuan internal. Sementara ini keduanya memakai template standar dan panduan ini disiapkan modular agar mudah diperbarui kapan saja.',
    cadence: 'Evaluasi Bulanan (mengikuti format standar sementara)',
    autoSyncedMetrics: [
      'Ketepatan jadwal proyek yang ditugaskan pada PIC terkait (jika ada proyek di Projects Hub)',
    ],
    manualInputMetrics: [
      'Mengikuti kolom Support Data standar yang aktif pada form saat akun LAB Staff atau ADM dipilih',
      'Akan disesuaikan otomatis setelah daftar indikator final LAB & ADM ditetapkan',
    ],
    ippExportNote:
      'Export IPP sementara menggunakan format standar; output akan diperbarui menyusul pembakuan template LAB & ADM.',
    howToFillSteps: [
      'Buka Support Data KPI → pilih Section LAB atau ADM → pilih nama anggota → pilih Bulan.',
      'Isi kolom yang relevan sesuai pencatatan bulanan saat ini, lalu klik Simpan.',
      'Khusus Section Head LAB, penilaian sudah memakai panel Section Head kumulatif semester (lihat tab "Section Head").',
    ],
    keywords: ['lab', 'adm', 'admin', 'sementara', 'belum baku', 'standar'],
  },
];

export const EXPORT_GUIDE_ROWS: ExportGuideRow[] = [
  {
    id: 'exp-ppt',
    formatName: 'Export Slide PPT (.pptx)',
    location: 'Dashboard → Tombol Export',
    bestFor: 'Presentasi rapat manajemen bulanan / mingguan',
    notes: 'Menghasilkan slide siap pakai berisi ringkasan KPI proyek, distribusi status, dan grafik per section.',
    targetView: 'dashboard',
    keywords: ['ppt', 'pptx', 'powerpoint', 'slide', 'presentasi', 'rapat', 'dashboard'],
  },
  {
    id: 'exp-projects-xlsx',
    formatName: 'Export Projects Excel (.xlsx)',
    location: 'Dashboard atau Projects Hub → Export',
    bestFor: 'Olah data lanjutan, filter mentah, dan rekap jadwal tahapan',
    notes: 'Isi file mengikuti filter Tahun, Section, Status, dan PIC yang sedang aktif di layar 1:1.',
    targetView: 'tracker',
    keywords: ['excel', 'xlsx', 'projects', 'proyek', 'rekap', 'tabel'],
  },
  {
    id: 'exp-projects-pdf',
    formatName: 'Export Projects PDF (.pdf)',
    location: 'Dashboard atau Projects Hub → Export',
    bestFor: 'Dokumen cetak / lampiran laporan resmi yang tidak perlu diedit',
    notes: 'Format tabel ringkas siap cetak mengikuti filter aktif.',
    targetView: 'tracker',
    keywords: ['pdf', 'cetak', 'print', 'laporan', 'projects'],
  },
  {
    id: 'exp-ipp',
    formatName: 'Export & Import Excel IPP (.xlsx)',
    location: 'Performance KPI → Export IPP / Import IPP',
    bestFor: 'Dokumen penilaian kinerja individu (IPP) per karyawan',
    notes: 'Otomatis menyesuaikan template section & jabatan (MTPP/NPL, IMP Staff, RTL Staff/SH, Section Head). Import IPP mendukung rekonsiliasi data langsung ke Support Data.',
    targetView: 'kpi',
    keywords: ['ipp', 'kpi', 'penilaian', 'import ipp', 'export ipp', 'karyawan'],
  },
  {
    id: 'exp-backup-json',
    formatName: 'Backup & Restore JSON (.json)',
    location: 'Sidebar → Arsip & Tahun (Admin & Manager)',
    bestFor: 'Cadangan penuh 1 tahun data proyek + KPI + profil tim',
    notes: 'Disarankan melakukan Backup JSON minimal sebulan sekali (Admin mendapat pengingat otomatis jika >30 hari belum backup).',
    targetView: 'system',
    roles: ['Manager R&D', 'Admin R&D'],
    keywords: ['backup', 'restore', 'json', 'arsip', 'tahun', 'cadangan'],
  },
];

export const ROLE_OPS_GUIDE_ITEMS: GuideStepItem[] = [
  {
    id: 'ops-manager',
    title: 'Manager R&D — Tim & Akun serta Riwayat Aktivitas (Read-Only)',
    summary: 'Fokus mengawasi kinerja seluruh bawahan dan struktur tim tanpa dibebani pemeliharaan teknis server.',
    bullets: [
      'Gunakan menu Tim & Akun untuk menambah/edit anggota, mengatur nomor WhatsApp, reset kata sandi, dan menonaktifkan akun disertai Handover proyek.',
      'Buka tab Riwayat Aktivitas di dalam menu Tim & Akun untuk memantau catatan perubahan penting (mode Read-Only).',
      'Dapat melihat seluruh section di Dashboard, Projects Hub, Support Data, dan Performance KPI serta mengisi Behavior Score.',
    ],
    targetView: 'team',
    targetViewLabel: 'Buka Tim & Akun',
    roles: ['Manager R&D'],
    keywords: ['manager', 'tim', 'akun', 'handover', 'resign', 'audit', 'riwayat', 'behavior'],
  },
  {
    id: 'ops-admin',
    title: 'Admin R&D — Pengingat WA, Kesehatan Sistem & Arsip',
    summary: 'Mendukung operasional harian sistem agar tetap sehat, cepat, dan aman.',
    bullets: [
      'Pengingat WA Mingguan: Cek daftar proyek mendekati jatuh tempo / overdue di menu Sistem & Monitoring, lalu kirim pengingat langsung ke WhatsApp PIC & tandai sudah dikirim minggu ini.',
      'Kesehatan Database & Uji Beban Aman: Pantau latensi & kapasitas Cloudflare D1 serta jalankan uji beban Read-Only kapan saja (tidak mengubah data).',
      'Arsip & Tahun: Tambah tahun kerja baru, lakukan Backup JSON berkala (pengingat otomatis >30 hari), dan Restore bila diperlukan.',
    ],
    targetView: 'system',
    targetViewLabel: 'Buka Sistem & Monitoring',
    roles: ['Admin R&D'],
    keywords: ['admin', 'whatsapp', 'wa', 'pengingat', 'kesehatan', 'd1', 'uji beban', 'load test', 'backup', 'arsip'],
  },
  {
    id: 'ops-security-pwa',
    title: 'Keamanan Kata Sandi, Mode Offline & Instalasi PWA',
    summary: 'Berlaku untuk seluruh peran agar akun aman dan aplikasi nyaman dibuka di ponsel maupun laptop.',
    bullets: [
      'Ganti Kata Sandi: Klik tombol "Sandi" di Header desktop (atau di menu avatar kanan atas pada ponsel). Pengguna yang masih memakai sandi awal akan melihat penanda titik kuning.',
      'Pasang sebagai Aplikasi (PWA): Klik tombol "Pasang Aplikasi" di sidebar desktop atau menu akun mobile agar R&D Synergy tampil seperti aplikasi native.',
      'Indikator Offline: Bila koneksi internet terputus, spanduk offline muncul otomatis agar Anda tahu sebelum menekan Simpan.',
    ],
    keywords: ['sandi', 'password', 'pwa', 'install', 'offline', 'mobile', 'hp', 'keamanan'],
  },
];

export function getDefaultSectionGuideId(user: UserAccount): SectionGuideProfileId {
  if (user.section === 'RTL') return 'rtl';
  if (user.role === 'Section Head') return 'sh-standard';
  if (user.section === 'IMP') return 'imp-staff';
  if (user.section === 'MTPP' || user.section === 'NPL') return 'mtpp-npl';
  if (user.section === 'LAB' || user.section === 'ADM') return 'lab-adm-interim';
  return 'mtpp-npl';
}

/**
 * Returns the section guide profile owned by the user, or null for cross-section roles (e.g. Manager R&D with section 'All').
 */
export function getOwnedSectionGuideId(user: UserAccount): SectionGuideProfileId | null {
  if (user.section === 'All') return null;
  return getDefaultSectionGuideId(user);
}

export function getRoleDisplayContext(user: UserAccount): {
  roleLabel: string;
  sectionBadge: string;
  focusSummary: string;
} {
  const sectionLabel: Record<Section, string> = {
    All: 'Semua Section',
    NPL: 'Section NPL',
    RTL: 'Section RTL',
    IMP: 'Section IMP',
    MTPP: 'Section MTPP',
    LAB: 'Section LAB',
    ADM: 'Section ADM',
  };

  if (user.role === 'Manager R&D') {
    return {
      roleLabel: 'Manager R&D',
      sectionBadge: sectionLabel[user.section] || 'Semua Section',
      focusSummary: 'Monitoring lintas section, evaluasi KPI & tim, serta export laporan rapat.',
    };
  }
  if (user.role === 'Admin R&D') {
    return {
      roleLabel: 'Admin R&D',
      sectionBadge: sectionLabel[user.section] || 'Semua Section',
      focusSummary: 'Pengingat WA mingguan, kesehatan sistem & uji beban, arsip tahun & backup.',
    };
  }
  if (user.role === 'Section Head') {
    return {
      roleLabel: 'Section Head',
      sectionBadge: sectionLabel[user.section] || user.section,
      focusSummary: 'Kelola proyek section, validasi Support Data tim, dan evaluasi semester H1/H2.',
    };
  }
  return {
    roleLabel: 'PIC / Staff',
    sectionBadge: sectionLabel[user.section] || user.section,
    focusSummary: 'Update progres tahapan proyek harian, isi Support Data bulanan, dan pantau KPI.',
  };
}

export function searchQuickGuide(query: string, userRole?: Role): QuickGuideSearchHit[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const matchesAllTokens = (haystack: string) => {
    const lower = haystack.toLowerCase();
    return tokens.every((token) => lower.includes(token));
  };

  const hits: QuickGuideSearchHit[] = [];

  for (const item of WORKFLOW_STEPS) {
    const text = `${item.title} ${item.summary} ${item.bullets.join(' ')} ${item.note || ''} ${item.keywords.join(' ')}`;
    if (matchesAllTokens(text)) {
      hits.push({
        id: item.id,
        chapterId: 'workflow',
        chapterLabel: 'Alur Kerja Cepat',
        title: item.title,
        snippet: item.summary,
        targetView: item.targetView,
      });
    }
  }

  for (const item of PROJECTS_GUIDE_ITEMS) {
    const text = `${item.title} ${item.summary} ${item.bullets.join(' ')} ${item.note || ''} ${item.keywords.join(' ')}`;
    if (matchesAllTokens(text)) {
      hits.push({
        id: item.id,
        chapterId: 'projects',
        chapterLabel: 'Projects Hub',
        title: item.title,
        snippet: item.summary,
        targetView: item.targetView,
      });
    }
  }

  for (const profile of SECTION_GUIDE_PROFILES) {
    const text = [
      profile.shortLabel,
      profile.fullLabel,
      profile.statusNote || '',
      profile.cadence,
      ...profile.autoSyncedMetrics,
      ...profile.manualInputMetrics,
      profile.ippExportNote,
      ...profile.howToFillSteps,
      ...profile.keywords,
    ].join(' ');
    if (matchesAllTokens(text)) {
      hits.push({
        id: `sec-${profile.id}`,
        chapterId: 'kpi-support',
        chapterLabel: 'Support Data & KPI',
        sectionProfileId: profile.id,
        title: profile.fullLabel,
        snippet: profile.cadence,
        targetView: 'support',
      });
    }
  }

  for (const row of EXPORT_GUIDE_ROWS) {
    if (row.roles && userRole && !row.roles.includes(userRole)) continue;
    const text = `${row.formatName} ${row.location} ${row.bestFor} ${row.notes} ${row.keywords.join(' ')}`;
    if (matchesAllTokens(text)) {
      hits.push({
        id: row.id,
        chapterId: 'export-import',
        chapterLabel: 'Export & Import',
        title: row.formatName,
        snippet: `${row.location} — ${row.bestFor}`,
        targetView: row.targetView,
      });
    }
  }

  for (const item of ROLE_OPS_GUIDE_ITEMS) {
    if (item.roles && userRole && !item.roles.includes(userRole)) continue;
    const text = `${item.title} ${item.summary} ${item.bullets.join(' ')} ${item.keywords.join(' ')}`;
    if (matchesAllTokens(text)) {
      hits.push({
        id: item.id,
        chapterId: 'roles-ops',
        chapterLabel: 'Peran & Sistem',
        title: item.title,
        snippet: item.summary,
        targetView: item.targetView,
      });
    }
  }

  return hits;
}

/**
 * Pure positioning math for the Spotlight Tour popover card.
 * Guarantees zero clipping and zero horizontal overflow on both desktop (1440px) and mobile (390px).
 */
export function computeSpotlightCardLayout(params: {
  viewportWidth: number;
  viewportHeight: number;
  targetRect: SpotlightRect | null;
  cardWidth: number;
  cardHeight: number;
  preferredPlacement?: SpotlightPlacement;
}): SpotlightCardLayout {
  const {
    viewportWidth,
    viewportHeight,
    targetRect,
    cardWidth,
    cardHeight,
    preferredPlacement = 'bottom',
  } = params;

  const EDGE_MARGIN = 16;
  const TARGET_GAP = 14;
  const safeWidth = Math.min(cardWidth, Math.max(260, viewportWidth - EDGE_MARGIN * 2));

  // Mobile layout (< 640px): full-width safe card anchored top or bottom away from target
  if (viewportWidth < 640) {
    const mobileWidth = Math.max(260, viewportWidth - EDGE_MARGIN * 2);
    if (!targetRect) {
      return {
        mode: 'centered',
        top: Math.max(EDGE_MARGIN, Math.round((viewportHeight - cardHeight) / 2)),
        left: EDGE_MARGIN,
        width: mobileWidth,
        placement: 'center',
      };
    }

    const targetCenterY = targetRect.top + targetRect.height / 2;
    const isTargetInLowerHalf = targetCenterY > viewportHeight * 0.55;

    if (isTargetInLowerHalf) {
      return {
        mode: 'mobile-top',
        top: EDGE_MARGIN,
        left: EDGE_MARGIN,
        width: mobileWidth,
        placement: 'top',
      };
    }

    return {
      mode: 'mobile-bottom',
      bottom: EDGE_MARGIN,
      left: EDGE_MARGIN,
      width: mobileWidth,
      placement: 'bottom',
    };
  }

  // Desktop / Tablet centered fallback when target isn't mounted
  if (!targetRect) {
    return {
      mode: 'centered',
      top: Math.max(EDGE_MARGIN, Math.round((viewportHeight - cardHeight) / 2)),
      left: Math.max(EDGE_MARGIN, Math.round((viewportWidth - safeWidth) / 2)),
      width: safeWidth,
      placement: 'center',
    };
  }

  const clamp = (val: number, min: number, max: number) =>
    Math.min(Math.max(val, min), Math.max(min, max));

  const order: SpotlightPlacement[] = Array.from(
    new Set<SpotlightPlacement>([preferredPlacement, 'bottom', 'right', 'top', 'left'])
  );

  const spaceBottom = viewportHeight - (targetRect.top + targetRect.height) - EDGE_MARGIN;
  const spaceTop = targetRect.top - EDGE_MARGIN;
  const spaceRight = viewportWidth - (targetRect.left + targetRect.width) - EDGE_MARGIN;
  const spaceLeft = targetRect.left - EDGE_MARGIN;

  const fits = (placement: SpotlightPlacement): boolean => {
    if (placement === 'bottom') return spaceBottom >= cardHeight + TARGET_GAP;
    if (placement === 'top') return spaceTop >= cardHeight + TARGET_GAP;
    if (placement === 'right') return spaceRight >= safeWidth + TARGET_GAP;
    return spaceLeft >= safeWidth + TARGET_GAP;
  };

  const chosen = order.find(fits) || preferredPlacement;

  let rawTop = targetRect.top + targetRect.height + TARGET_GAP;
  let rawLeft = targetRect.left + targetRect.width / 2 - safeWidth / 2;

  if (chosen === 'top') {
    rawTop = targetRect.top - cardHeight - TARGET_GAP;
    rawLeft = targetRect.left + targetRect.width / 2 - safeWidth / 2;
  } else if (chosen === 'right') {
    rawTop = targetRect.top + Math.min(24, targetRect.height / 4);
    rawLeft = targetRect.left + targetRect.width + TARGET_GAP;
  } else if (chosen === 'left') {
    rawTop = targetRect.top + Math.min(24, targetRect.height / 4);
    rawLeft = targetRect.left - safeWidth - TARGET_GAP;
  }

  const clampedLeft = clamp(rawLeft, EDGE_MARGIN, viewportWidth - safeWidth - EDGE_MARGIN);
  const clampedTop = clamp(rawTop, EDGE_MARGIN, viewportHeight - cardHeight - EDGE_MARGIN);

  return {
    mode: 'anchored',
    top: Math.round(clampedTop),
    left: Math.round(clampedLeft),
    width: Math.round(safeWidth),
    placement: chosen,
  };
}
