# SPESIFIKASI TEKNIS PERBAIKAN SISTEM & MAPPING DATA (SYNERGY)
**Modul:** Export & Perhitungan IPP Section Head — Melia Trirachma (NIK: 2150136)  
**Periode Data:** Januari – Desember 2026 (Cutoff 18 Desember 2026)  
**Target Acuan:** `IPP 2150136 - MELIA TRIRACHMA - PR - SECT HEAD - JAN-DES 2026 - SYNCED_FINAL.xlsx`  
**File Sumber Bug:** `IPP_2150136_-_MELIA_TRIRACHMA_NINGTYAS_-_PR_-_SECT_HEAD_-_JAN-DES_2026.xlsx`

---

## 1. Ringkasan Prioritas Bug & Dampak Skor

| Prioritas | Modul / Parameter | Akar Masalah di Aplikasi Synergy | Dampak Selisih Poin (per Bulan) |
| :---: | :--- | :--- | :---: |
| **P0 (Kritis)** | **1b. Project Cost** *(Excel Exporter & Query)* | Baris tabel *Project Cost* **terpotong di baris 80** karena header seksi `C. IMPROVEMENT BENEFIT LEVEL` dikunci statis di baris 82. Hanya 6 item Sem 1 (Jan–Feb) dan 7 item Sem 2 (Jul–Ags) yang terekspor; data Mar–Jun dan Sep–Des terhapus sehingga skor Scorecard menjadi `0`. | **-8,00 poin** *(Mar–Jun & Sep–Des)* |
| **P0 (Kritis)** | **1c. Improvement Benefit Level** *(Data Sync & Scoring)* | Field hasil analisa Benefit untuk seluruh project ber-PIC **NAUFAL** dan **MELIA** kosong (`NULL`/`""`) di database (35 item Sem 1, 28 item Sem 2), lalu *scoring engine* memberi **Indeks = 0** untuk nilai kosong. | **-3,43 s.d. -4,69 poin** *(Jan–Des)* |
| **P1 (Tinggi)** | **1a. Timeline Accuracy** *(Filter Query & Extend-Row Parser)* | (1) **5 project Yudi Sem 1 tidak masuk ke `_SYNERGY_META` & Timeline**; (2) Baris *extend process* pada **`MTPP26-NUTFACTS-03`** (`MATRIKS ALLERGEN UPDATE 2026`) menimpa tanggal selesai utama (`31 Agu` → `30 Sep`), menggeser `monthKey` ke `2026-09` dan mengubah Indeks `1` → `0`. | **-0,05 s.d. -0,75 poin** |
| **P1 (Tinggi)** | **BP-1a. Sistem Compliance** *(SOP Step Mapping & Sumber Tanggal)* | (1) 10 project *Retort* (`MTPP26-MTP-20..29`) & 3 *Retort Mei* (`MTPP26-MTP-30..32`) menyertakan langkah **`g. Evaluasi Produk`** yang tidak dipakai di IPP staff dan tercatat terlambat; (2) Tanggal langkah SOP beberapa project mengambil tanggal *Timeline* (bukan tanggal aktual IPP staff); (3) 5 project Yudi Sem 1 hilang dan `MATRIKS ALLERGEN` terbaca 40% (2/5). | **-0,14 s.d. +0,28 poin** |
| **P2 (Sedang)** | **2b. Productivity Level** *(Inkonsistensi Sumber Count)* | `Productivity Level` Sem 1 menghitung **67 project** (berdasarkan `_SYNERGY_META`, termasuk item yang tidak masuk tabel Timeline seperti `MTPP26-MTP-16`, `MTPP26-PACKADD-23`, dan 4 item Maret ekstra), tidak sinkron dengan tabel Timeline-nya sendiri (61 project) maupun target (66 project). | **0,00 poin** *(data tidak konsisten)* |
| **P2 (Sedang)** | **Excel Exporter Engine** *(Dynamic Formulas)* | Seluruh tabel detail (`AD:BA`) diekspor sebagai **nilai statis (0 rumus Excel)** dan kolom `Actual` di Scorecard (`I, L, O, R, U, X`) di-*hardcode*. Perubahan manual di Excel tidak memicu kalkulasi ulang. | **Risiko Audit & Maintenance** |

---

## 2. Spesifikasi Perbaikan & Mapping Data per Modul

### Modul A — Sinkronisasi Master Project (`_SYNERGY_META` & `1a. Timeline Accuracy`)

#### 1. Tambahkan 5 Project Yudi Semester 1 yang Hilang dari Database/Query
Kelima project berikut wajib masuk ke `_SYNERGY_META`, `1a. Timeline Accuracy`, `1c. Benefit`, `BP-1a. Sistem Compliance`, dan `BP-1b. Basic Principle` (dan pastikan `MTPP26-MTP-16`, `MTPP26-PACKADD-23`, serta 4 item *Plastik Roll Salad Sauce* `MTPP26-PACKADD-08..11` **tidak** dihitung dalam `Productivity` SH bila memang di luar cakupan IPP SH):

| Kode Timeline | Mapping `projectId` Synergy | Nama Project | PIC | `monthKey` | Target | Actual | Indeks |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `IMP26-MTADD-11` | `MTPP26-MTADD-11` | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | `YUDI` | `2026-03` | `2026-03-18` | `2026-03-18` | `1` |
| `IMP26-MTP-05` | `MTPP26-MTP-05` | STUDY/RESEARCH - BROTH EXTRACT MACHINE | `YUDI` | `2026-03` | `2026-06-30` | `2026-03-11` | `1` |
| `IMP26-MTADD-04` | `MTPP26-MTADD-04` | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | `YUDI` | `2026-04` | `2026-03-31` | `2026-04-30` | `0` |
| `IMP26-MTADD-14` | `MTPP26-MTADD-14` | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | `YUDI` | `2026-04` | `2026-04-10` | `2026-04-06` | `1` |
| `IMP26-MTADD-24` | `MTPP26-MTADD-24` | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | `YUDI` | `2026-06` | `2026-06-05` | `2026-06-05` | `1` |

#### 2. Perbaiki Parser Baris *Extend Process* pada `MATRIKS ALLERGEN UPDATE 2026`
* **Penyebab Bug:** Pada file sumber `TIMELINE_SLA_2026_MTPP` sheet `ADDITIONAL PROJECT`, baris `R137` adalah project utama (`IMP26-NUTFACTS-03`, Target `2026-08-31`, Actual `2026-08-31`), sedangkan baris `R138` (kode kosong) adalah baris *extend process* (`Actual = 2026-09-30`). Parser Synergy menimpa record utama dengan baris `R138`.
* **Aturan Perbaikan:**
  * Jika baris anak (*extend process*) memiliki `kodeProject = NULL` dan `targetDate = NULL`, **jangan menimpa** `actualDate` maupun `monthKey` pada record induk (`MTPP26-NUTFACTS-03`).
  * Nilai yang benar untuk `MTPP26-NUTFACTS-03`: `monthKey = "2026-08"`, `targetDate = "2026-08-31"`, `actualDate = "2026-08-31"`, `timelineIndex = 1`.

#### 3. Penyelarasan Jumlah Project Closed per Bulan (*Single Source of Truth*)
Pastikan query `1a. Timeline Accuracy`, `1c. Benefit`, `2b. Productivity`, `BP-1a. Sistem Compliance`, dan `BP-1b. Basic Principle` menggunakan **1 view/query master project closed yang sama** agar jumlah project per bulan tidak pernah berselisih:
* **Semester 1 (Total 66):** Jan `7`, Feb `12`, Mar `12`, Apr `15`, Mei `9`, Jun `11`.
* **Semester 2 (Total 60 Closed + 8 On Going Des):** Jul `12`, Ags `10`, Sep `8`, Okt `13`, Nov `15`, Des `2` *(per cutoff 18 Des 2026)*.
* **Aturan `2b. Productivity Level`:** Hitung langsung dari jumlah record *closed* di tabel `1a. Timeline Accuracy` bulan bersangkutan dibagi `2,5` (`COUNT(closed_projects_in_month) / 2.5`), target `>= 2,4` → `Indeks = 1`, else `0`.

---

### Modul B — Perbaikan Layout & Kapasitas `1b. Machine & Tools Project Cost`

* **Penyebab Bug:** Di generator Excel saat ini, koordinat baris seksi `C. IMPROVEMENT BENEFIT LEVEL` dipasang *hardcoded* di baris `R82` (untuk Sem 1 maupun Sem 2), sementara *Project Cost* dimulai di `R74` (Sem 1) dan `R73` (Sem 2). Akibatnya *loop* penulisan item biaya hanya mendapat ruang **6 baris (Sem 1)** dan **7 baris (Sem 2)** lalu terhenti/tertimpa.
* **Spesifikasi Perbaikan:**
  1. **Ubah menjadi *Dynamic Row Cursor*:** Setiap seksi di kolom Sem 1 (`AD:AN`) dan Sem 2 (`AQ:BA`) wajib menghitung `startRow = prevSectionEndRow + 2` secara dinamis — **dilarang menaruh konstanta baris tetap** (`R82`, `R146`, dst.) untuk header seksi berikutnya.
  2. **Sumber Data:** Tarik seluruh daftar *cash advance/reimburse* Melia lengkap per semester:
     * **Semester 1:** **18 item** (Jan: 5, Feb: 3, Mar: 1, Apr: 2, Mei: 2, Jun: 5) — bukan 6 item.
     * **Semester 2:** **23 item** (Jul: 4, Ags: 3, Sep: 4, Okt: 5, Nov: 6, Des: 1) — bukan 7 item.
  3. **Aturan Skor & Kumulatif:**
     * Per item: `indeks = 1` jika `actualCost <= budgetTarget`, else `0`.
     * Per bulan (`monthlyAvg`): rata-rata indeks bulan tersebut.
     * `Act Performance` (Reset per Semester): `AVERAGE(monthlyAvg[month_1 .. current_month])` — Jan–Jun kumulatif dari Jan; Jul–Des reset mulai dari Jul.

---

### Modul C — Perbaikan Mapping & Scoring `1c. Improvement Benefit Level`

* **Penyebab Bug:** Sistem hanya mengisi field `benefitActual` untuk data yang berasal dari form/import Yudi (`Hasil analisa : Accepted`, `Need Improvement`, `NSD`, `Tersedia database`), sedangkan **33 project Naufal + 2 Melia (Sem 1)** dan **26 project Naufal + 1 Melia + 1 New Dining Tools (Sem 2)** bernilai `NULL/""`, lalu fungsi scoring mengeksekusi `benefitActual ? 1 : 0` sehingga menghasilkan `0`.
* **Spesifikasi Perbaikan:**
  1. **Mapping Field Sumber (IPP Naufal & Melia):**
     * Tarik field `Actual Benefit` dari sheet `1. Quality of MTRI` (Tabel `B. BENEFIT`) milik Naufal (`Hasil analisa: Applicable` / `Acceptable`) dan status *closed* milik Melia (`Acceptable`).
     * Untuk project kolaborasi (`YUDI, NAUFAL` / `YUDI, NAUFAL, MELIA` seperti `MTPP26-PACK-01..10` *New Dining Tools*), isi `benefitActual` dengan status hasil analisa gabungan (`Acceptable` / `Tersedia database`) agar tidak kosong.
  2. **Aturan Scoring Benefit (`1c`):**
     * Jika project berstatus **`CLOSED`** dan memiliki hasil analisa/LHP (termasuk `Accepted`, `Applicable`, `Acceptable`, `Need Improvement`, `NSD`, `Tersedia database`, `Belum diaplikasikan`), maka `%-Ach = 100%` dan `Indeks = 1`.
     * Jika project berstatus **`ON GOING`** (`actualDate == NULL`), maka `%-Ach = ""` dan `Indeks = ""` (**abaikan dari `AVERAGE`**, jangan diberi nilai `0`).

---

### Modul D — Penyelarasan SOP & Scoring `BP-1a. Sistem Compliance`

#### 1. Hapus Langkah `g. Evaluasi Produk` yang Tidak Berlaku pada Project Retort
Pada **10 project *Lab Trial Inisiasi Retort*** (`MTPP26-MTP-20..24` Nov & `MTPP26-MTP-25..29` Sep) dan **3 project *Retort Mei*** (`MTPP26-MTP-30..32`), aplikasi menambahkan langkah `g. Evaluasi Produk` yang tanggalnya berasal dari kolom evaluasi lintas bulan sehingga diberi `Indeks = 0`:
* **Aturan Mapping SOP Retort (Tahap 1 — 6 Langkah Aktif):**
  Hanya masukkan langkah yang memang aktif di IPP Staff (abaikan langkah kosong/N/A):
  1. `a. Briefing PRF & Timeline`
  2. `b. Review PRF, Process & Planning`
  3. `c. Pemenuhan Bahan Baku & Alat`
  4. `d. Trial Produk`
  5. `f. Surat Informasi/LHP/Resume Internal`
  6. `g. Serah Terima Dok LHP ke Req`
  *(Hasil: 6/6 = **100%**, bukan 6/7 = 85,7%).*

#### 2. Perbaiki Mapping Langkah `MTPP26-NUTFACTS-03` (`MATRIKS ALLERGEN UPDATE 2026`)
Gunakan 5 langkah dari baris utama `R137` Timeline (bukan baris *extend* `R138`):
* `a. Briefing` (14 Agu / 14 Agu)
* `b. Review` (19 Agu / 19 Agu)
* `c. Evaluasi` (28 Agu / 28 Agu)
* `d. Surat Informasi/LHP` (31 Agu / 31 Agu)
* `e. Serah Terima` (31 Agu / 31 Agu)  
*(Hasil: **5/5 = 100%**, bukan 2/5 = 40%).*

#### 3. Aturan Prioritas Sumber Tanggal SOP & Resolusi Project Kolaborasi
* **Prioritas Sumber Tanggal Langkah SOP:** Gunakan **data aktual SOP dari IPP masing-masing Staff (Yudi/Naufal)** sebagai sumber primer untuk `BP-1a. Sistem Compliance` (bukan tanggal rencana di sheet Timeline), sehingga keterlambatan tahapan internal pada project seperti *Outer Box Pola Paperindo* (`71,4%`), *Outer Box Trimitra* (`71,4%`), *Outerbox Kezia* (`85,7%`), *TA Bag Mega Indo* (`85,7%`), dan *Pilot Store Pan HA Tahap 2* (`60%`) tercatat sesuai fakta IPP staff.
* **Resolusi Project Kolaborasi (`YUDI, NAUFAL` / `YUDI, NAUFAL, MELIA`):**
  * **Jangan diduplikasi** menjadi 2 blok project di IPP Section Head (hitung sebagai 1 project).
  * Jika terdapat perbedaan tanggal/indeks antar PIC pada langkah SOP yang sama, terapkan aturan **`MAX(indeks_pic_1, indeks_pic_2)` (Nilai Terbaik per Langkah SOP)**.
* **Aturan Perbandingan Tanggal Lintas Bulan:**
  * Simpan `targetDate` dan `actualDate` di backend sebagai **tipe `DATE` penuh (`YYYY-MM-DD`)**, bukan integer hari `1..31` terpisah dari string bulan.
  * Perhitungan tepat waktu wajib membandingkan tanggal penuh (`actualDate <= targetDate ? 1 : 0`). Hindari bug perbandingan angka hari saja (misal Target `21 Agustus` vs Actual `11 September` yang angka harinya `11 <= 21`, tetapi secara tanggal sebenarnya terlambat).
* **Aturan Agregasi `Act Performance` Sistem Compliance (Reset per Semester):**
  * **Level Project (`projectScore`):** `AVERAGE(step_index)` dari seluruh langkah SOP aktif pada project tersebut.
  * **Level Kumulatif Semester (`actPerformance`):** Rata-rata dari seluruh `projectScore` (rata-rata tertimbang per project) sejak awal semester (`Jan..bulan` untuk Sem 1; `Jul..bulan` untuk Sem 2).

---

### Modul E — Aturan Formula Scorecard & Ekspor Excel Dinamis

Agar file `.xlsx` hasil ekspor Synergy **hidup (otomatis terhitung ulang jika diedit)** dan tidak lagi berupa angka statis:

1. **Formula Scorecard (`Cols I:Z` — Sem 1 `R13:R27`, Sem 2 `R39:R53`):**
   * **`Actual` (`I, L, O, R, U, X`):** Wajib berupa **cell reference formula** ke kolom `Act Performance` pada tabel detail (bukan angka *hardcoded*), contoh:
     ```excel
     =IF(AM11="","",AM11)
     ```
   * **`% Ach` (`J, M, P, S, V, Y`):** Wajib menggunakan pembatasan maksimal 100% (*capping*):
     ```excel
     =IF(I13="","",MIN(1,I13/$H$13))
     ```
   * **`Value` (`K, N, Q, T, W, Z`):**
     ```excel
     =IF(J13="","",J13*$G13*$D$11*100)
     ```
   * **`TOTAL GOALS` (`R33` Sem 1 & `R59` Sem 2):**
     ```excel
     =IF(COUNT(K13:K27)=0,"",SUM(K13:K27))
     ```
2. **Formula Tabel Detail (`AD:AN` Sem 1 & `AQ:BA` Sem 2):**
   * Ekspor kolom `%-Ach`, `Indeks`, `Achievement per bulan`, dan `Act Performance` sebagai **rumus Excel standar** (`IF`, `COUNT`, `AVERAGE`, `MIN`) — bukan nilai statis.
   * Hindari `#DIV/0!` pada bulan/slot kosong dengan membungkus:
     ```excel
     =IF(COUNT(range)=0,"",AVERAGE(range))
     ```
3. **Aturan Cutoff Desember (Data Parsial / Belum Diisi):**
   * Untuk parameter yang belum ada realisasinya di bulan Desember (`BP-3. Penyelarasan Performance` Des), biarkan `Actual`, `% Ach`, dan `Value` **kosong (`""`)** agar tidak menurunkan pembagi rata-rata maupun menampilkan `0%` palsu.
   * Untuk `BP-1c. Documentation & Filing` Okt–Des, jika Audit Q4 masih kosong, gunakan *fallback* nilai Q3:
     ```excel
     =IF(BC_Q4="",BC_Q3,BC_Q4)
     ```

---

## 3. Target Validasi (Acceptance Criteria / UAT)

Setelah seluruh perbaikan di atas diterapkan, hasil ekspor Excel dari aplikasi Synergy wajib menghasilkan angka **TOTAL GOALS (Max 80,00)** yang sama persis dengan tabel acuan **`SYNCED_FINAL`** berikut (toleransi pembulatan maksimal `±0,01`):

| Semester | Bulan 1 | Bulan 2 | Bulan 3 | Bulan 4 | Bulan 5 | Bulan 6 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Semester 1 (Jan–Jun)** | **78,81** | **78,60** | **78,84** | **77,55** | **78,21** | **77,70** |
| **Semester 2 (Jul–Des)** | **80,00** | **78,70** | **79,38** | **78,26** | **78,50** | **74,17** |

### Checklist Verifikasi Unit Test untuk QA / Developer
- [ ] Jumlah baris data `1b. Project Cost`: Sem 1 = **18 baris**, Sem 2 = **23 baris**, nilai Scorecard `1b` = **`8,00`** di seluruh 12 bulan.
- [ ] Jumlah baris `Indeks = 0` akibat `Actual` kosong pada `1c. Benefit Level`: **0 baris** (nilai Scorecard `1c` = **`8,00`** di seluruh 12 bulan).
- [ ] Jumlah project *closed* di `1a. Timeline` = `1c. Benefit` = `BP-1a` = `BP-1b` = input `2b. Productivity`: **66 project (Sem 1)** dan **60 project (Sem 2)** per cutoff 18 Des 2026.
- [ ] `MTPP26-NUTFACTS-03` (`MATRIKS ALLERGEN UPDATE 2026`) tercatat di `2026-08` dengan Timeline `100%` dan Sistem Compliance `100%` (5/5).
- [ ] Seluruh 10 project *Retort* Sem 2 (`MTPP26-MTP-20..29`) memiliki 6 langkah SOP dengan skor Sistem Compliance `100%` (6/6).
- [ ] Jumlah formula Excel pada sheet `SH` > 0 di area detail (`AD:BA`), tanpa error `#REF!`, `#DIV/0!`, `#VALUE!`, atau `#NAME?`.