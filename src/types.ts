export type Role = 'Manager R&D' | 'Section Head R&D' | 'Sr. Staff R&D' | 'Admin Staff & Lab Staff';
export type Section = 'All' | 'NPL' | 'RTL' | 'IMP' | 'MTPP';
export type Complexity = 'Heavy' | 'Medium' | 'Easy';
export type Status = 'Completed' | 'On-Going' | 'Hold/Cancel' | 'Overdue';

export const SLA_STEPS = [
  "Brief PRF & Timeline Planning",
  "Review PRF, Proses & Planning",
  "Pemenuhan Bahan Baku (& Alat)",
  "Trial Intermediate Produk (Lab Scale)",
  "Benchtop Produksi",
  "Production Trial",
  "Evaluasi Produk",
  "Benchtop Store",
  "Informasi Update Komposisi (Cost Control)",
  "Surat Informasi/LHP/Resume Internal",
  "Pengajuan Kode Barang (Logistik)",
  "Rancangan Mutu",
  "Serah Terima Dokumen",
  "Koordinasi dengan LDC"
];

export interface Project {
  id: string;
  kodeProject: string;
  namaProject: string;
  section: Section;
  kategori: Complexity;
  requestBy: string;
  pic: string;
  targetPenyelesaian: string;
  progress: number;
  status: Status;
  delayDays: number;
  notes: string;
  steps: boolean[];
  actualDates?: Record<number, string>;
  targetDates?: Record<number, string>;
  skippedSteps?: Record<number, boolean>;
  extendedSteps?: Record<number, boolean>;
  benefitResult?: string;
  sensoricResult?: string;
  documentRevisions?: number;
}
