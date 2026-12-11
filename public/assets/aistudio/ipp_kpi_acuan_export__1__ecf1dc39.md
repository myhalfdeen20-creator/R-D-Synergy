# IPP KPI — Acuan Export Excel (ACHIEVEMENT PERFORMANCE)

> Sumber: `IPP_2140670_-_YUDI_TRI_WICAKSONO_-_PR_-_SR_STAFF_-_NOVEMBER_2026.xlsx` (IPP Juni 2026 yang dilengkapi sampai November 2026 dari `TIMELINE SLA PROKER MTPP RSC IMP 2026`, update 16 November 2026).
> Cakupan MD ini: **hanya 5 sheet**: `Sr Staff`, `1. Quality of MTRI`, `2. Productivity & Imp. Level`, `3. Maintaining MTRI System Std.`, dan `Cost Trial`. Sheet lain di workbook tidak dikonversi.
> Tujuan: menjadi acuan agar aplikasi portal RND dapat meng-export Excel KPI yang tampilan, rumus, dan hasil hitungnya sama dengan IPP ini.
> Pasangan dokumen: `timeline_sla_mtpp_2026.md` (data project dari Timeline). Kolom `Kode Timeline` di sini menunjuk ke `Kode` di dokumen itu.
> Format: tanggal ISO `YYYY-MM-DD`; sel kosong berarti belum ada data (jangan diisi 0); status sinkron aplikasi ada di bagian 9, perbaikan di bagian 10.

## 0. Ringkasan untuk AI

- IPP adalah satu workbook per karyawan. Skor bulanan = jumlah kolom `Value` semua indikator pada baris TOTAL sheet `Sr Staff`.
- `Value = %Ach × Bobot indikator × Bobot kategori Goals (0,8) × 100`, dengan `%Ach = Actual ÷ Target` dan Target = 100% untuk semua indikator.
- `Actual` di `Sr Staff` bukan nilai bulan itu saja, melainkan **rata-rata kumulatif tahun berjalan** (kolom `L` / *Act Performance* di sheet detail). Kolom `J` (*Achievement per bulan*) adalah rata-rata bulan tersebut.
- Ada 10 indikator: 1A–1D (Quality), 2A–2C (Productivity & Improvement), 3A–3C (Maintaining System Std.). Bobot totalnya 1,0; kelompok Goals berbobot 80%. Kelompok Behavior Review (20%) tidak memiliki nilai di file ini.
- Sumber data: **1A, 1D, 2A, 3A** diturunkan dari Timeline/Projects Hub; **1B, 1C, 2B, 2C, 3B, 3C** adalah data pendukung (dari aplikasi nanti atau manual); **Cost Trial** manual.
- Sebuah project dihitung pada **bulan tanggal aktual selesai**, hanya jika berstatus CLOSED dan YUDI (PIC pemilik IPP) termasuk salah satu PIC-nya. Periode Jan–Nov berisi 53 project (31 Jan–Jun, 22 Jul–Nov).
- Baris yang menunggu data diisi rumus penjaga yang menghasilkan sel kosong (bukan 0) sampai data masuk. Total `Value` Jul–Nov pada file contoh baru memuat 1A, 1D, 2A, 3A (sekitar 27–31 dari 100), sehingga tidak sebanding dengan Jan–Jun (sekitar 74–80).
- Aplikasi saat ini baru menyediakan sebagian field yang dibutuhkan; ringkasnya ada di bagian 9, dan daftar perbaikan berurutan prioritas di bagian 10.

## 1. Cakupan dan hal yang diabaikan

| Sheet | Dikonversi | Isi |
|---|---|---|
| Sr Staff | Ya, kolom A–Z | Tabel skor: bobot, target, Actual, % Ach, Value per bulan (Jan–Jun baris 9–31, Jul–Des baris 34–56). |
| Sr Staff | Tidak, kolom AC–AN | Salinan lama tabel detail. Tidak dirujuk rumus mana pun dan nilainya berbeda dari sheet detail (contoh: Productivity Januari 3 vs 4 di sheet 2). Jangan diekspor. |
| 1. Quality of MTRI | Ya | Indikator 1A–1D. |
| 2. Productivity & Imp. Level | Ya | Indikator 2A–2C. |
| 3. Maintaining MTRI System Std. | Ya | Indikator 3A–3C. |
| Cost Trial | Ya | Biaya trial per project per bulan + ringkasan dan grafik. |

## 2. Identitas dokumen dan parameter export

| Parameter | Sel di Sr Staff | Nilai pada file contoh | Dipakai untuk |
|---|---|---|---|
| Perusahaan | A1 | PT. EKA BOGAINTI | Teks tetap |
| Judul | B3 | ACHIEVEMENT PERFORMANCE | Teks tetap |
| Nama | E5 | : YUDI TRI WICAKSONO | Parameter `nama` |
| Departemen/Jabatan | E6 | : Machine, Tools, Plant, Packaging Sr Staff | Parameter `jabatan` (MTPP = Machine, Tools, Plant, Packaging) |
| NIK | E7 | : 2140670 | Parameter `nik` |
| Cek total bobot | G7 | =SUM(G12:G25) | Harus bernilai 1 (100%) |
| Filter PIC | — | YUDI | Parameter `alias_pic`: project dipilih bila `alias_pic` ada di daftar PIC project |
| Periode | — | Jan–Nov 2026 | Parameter `tahun`, `sampai_bulan` |

Catatan: nilai pada sel E5:E7 diawali `: ` (titik dua dan spasi) pada file asli.

## 3. Peta sheet dan sumber data

| Sheet | Bagian | Indikator | Sumber data | Sebelum ke Sr Staff |
|---|---|---|---|---|
| 1. Quality of MTRI | A. TIMELINE ACCURACY | 1A | Timeline/Projects Hub (tanggal target awal dan tanggal aktual selesai) | L bulan |
| 1. Quality of MTRI | B. BENEFIT OF MACHINE & TOOLS RESEARCH IMPROVEMENT | 1B | Data pendukung (aplikasi nanti) | L bulan |
| 1. Quality of MTRI | C. SENSORY TEST LEVEL | 1C | Data pendukung (aplikasi nanti) | L bulan |
| 1. Quality of MTRI | D. SPEED OF MACHINE & TOOLS RESEARCH IMPROVEMENT | 1D | Timeline/Projects Hub (durasi standar dan durasi aktual) | L bulan |
| 2. Productivity & Imp. Level | A. PRODUCTIVITY LEVEL | 2A | Turunan dari 1A (jumlah project closed per bulan) | L bulan |
| 2. Productivity & Imp. Level | B. IMPROVEMENT LEVEL (Kaizen) | 2B | Manual / aplikasi nanti; gambar bukti dimasukkan manual | L bulan |
| 2. Productivity & Imp. Level | C. SLA | 2C | Data pendukung (aplikasi nanti) | L bulan |
| 3. Maintaining MTRI System Std. | A. SISTEM COMPLIANCE | 3A | Timeline/Projects Hub (14 tahap: tanggal rencana dan aktual) | L project terakhir tiap bulan |
| 3. Maintaining MTRI System Std. | B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE — Report Accuracy | 3B | Data pendukung (aplikasi nanti) | L bulan |
| 3. Maintaining MTRI System Std. | C. DOCUMENTATION & FILLING | 3C | Data pendukung (aplikasi nanti): hasil audit dokumen per kuartal | L baris audit |
| Cost Trial | COSTING LAB TRIAL DAN PROD TRIAL <BULAN> 2026 | — | Manual (bahan baku dan nominal) | Tidak dirujuk Sr Staff; ringkasan + grafik di I13:J24 |

## 4. Kamus data (model yang dibutuhkan export)

### 4.1 Project dan tahap (sumber: Timeline / Projects Hub)

| Field | Tipe | Sumber di `timeline_sla_mtpp_2026.md` | Dipakai di | Keterangan |
|---|---|---|---|---|
| kode | teks | Tabel A `Kode` | semua | Timeline `IMP26-…`; Projects Hub menampilkan `MTPP26-…` (lihat bagian 9) |
| grup | enum | Tabel A `Grup` | filter | MTP, PACK, MTADD, PACKADD, NUTFACTS |
| kategori | enum | Tabel A `Kategori` | informasi | HEAVY / MEDIUM / EASY |
| nama | teks multi-baris | Tabel A `Nama Project` | semua | Baris baru dipertahankan di sheet 1 dan 2; di sheet 3 baris digabung dengan spasi |
| pic[] | daftar | Tabel A `PIC` | filter | Contoh `YUDI, NAUFAL, MELIA`. Project dipilih bila alias PIC pemilik IPP ada di daftar |
| status | enum | Tabel A `Status` | filter | `CLOSED` / `ON GOING` / `HOLD/CANCEL`. Hanya `CLOSED` dihitung |
| target_awal | tanggal | Tabel B `Target Awal (X)` baris `Rencana` | 1A Std, 1D Std | Target sebelum perubahan |
| target_perubahan | tanggal | Tabel B `Target Perubahan (Y)` | pembanding | Bukan tanggal aktual; sering tidak diperbarui saat project selesai lebih cepat |
| tgl_briefing_prf | tanggal | Tabel B `S1` | 1D | Titik awal durasi |
| durasi_standar | hari | Tabel B `Durasi Awal (Z)` | 1D Std | = target_awal − tgl_briefing_prf |
| tgl_aktual_selesai | tanggal | **Tidak ada kolom.** Hanya tersirat di narasi (Tabel C) dan komentar sel (Tabel D) | 1A Ach, 1D Actual, 2A | Dibuat menjadi field terstruktur (aturan 5.3) |
| tahap[] | daftar | Tabel B `S1`–`S14` | 3A | Tanggal rencana per tahap; `S6a`/`S6b` = PT1/PT2 |
| tahap_aktual[] | daftar | **Tidak ada**; hanya komentar sel `S10`/`S13` | 3A Ach | Perlu field tanggal aktual per tahap |
| revisi[] | daftar | Tabel B baris `Extend-n` | 3A Ach, info kemunduran | 11 baris Extend pada Timeline |

### 4.2 Pemetaan tahap Timeline ke baris 3A

| Tahap Timeline | Label baris 3A | Dipakai? | Keterangan |
|---|---|---|---|
| S1 | Briefing PRF & Timeline | Ya |  |
| S2 | Review PRF, Process & Planning | Ya |  |
| S3 | Pemenuhan Bahan Baku & Alat | Ya | Hanya bila bertanggal |
| S4 | Trial Produk | Ya |  |
| S5 | Benchtop Produksi | Ya | Pada IPP Jan–Jun tertulis `Becnhtop Produksi` (salah ketik) |
| S6a / S6b | PT (atau PT 1 dan PT 2 bila keduanya ada) | Ya |  |
| S7 | Evaluasi Produk | Ya | Dilewati bila sel berisi teks (jadwal shelf life), bukan tanggal |
| S8 | Benchtop Store | Ya | Hanya bila bertanggal |
| S9 | — | Tidak | Update komposisi/cost control |
| S10 | Surat Informasi/LHP/Resume Internal | Ya |  |
| S11 | — | Tidak | Pengajuan kode barang |
| S12 | — | Tidak | Rancangan mutu |
| S13 | Serah Terima Dok LHP ke req | Ya |  |
| S14 | — | Tidak | Koordinasi ONT |

Label diberi awalan huruf berurutan `a.`, `b.`, `c.` … sesuai urutan tahap yang bertanggal pada project tersebut.

### 4.3 Data pendukung (tidak ada di Timeline)

| Entitas | Indikator | Field | Kosakata / aturan yang tampak di Jan–Jun |
|---|---|---|---|
| HasilBenefit | 1B | project, hasil_analisa, indeks | hasil_analisa: `Hasil analisa : Need Improvement` (15); `Hasil analisa : Accepted` (11); `NSD` (2); `Hasil analisa: Applicable` (1); `Belum diaplikasikan` (1); `Hasil analisa : Not Applicable` (1). Standar selalu `sama` |
| HasilSensory | 1C | project, standar, hasil, indeks | standar: `-` (19); `sesuai target sensory` (11); `applicable` (1). hasil: `-` (19); `NSD` (9); `Pahit` (1); `Hasil analisa: Applicable` (1); `Need Improvement` (1) |
| Kaizen | 2B | bulan, judul, uraian, gambar_bukti | Target 1 kaizen per bulan; satu baris per kaizen; gambar bukti di kolom K (manual) |
| TugasSLA | 2C | bulan, uraian, peminta | Target 1 per tugas; uraian memuat peminta, mis. `- By Bu Tanti` |
| AkurasiLaporan | 3B | project, dokumen, jumlah_revisi, indeks | dokumen: `LHP`, `IK`, `Rancangan Mutu …`, `LHP Panel Test`; standar `<2 revisi` |
| AuditDokumen | 3C | periode, hasil | Satu baris per kuartal (`JAN - MAR`, `APR - JUNI`, `JUL - SEP`, `OKT - DES`); hasil 1 = lulus |
| CostTrial | — | bulan, project, bahan[] (nama, jumlah, satuan, harga_satuan, harga, keterangan) | Diisi manual; total per project dan per bulan memakai rumus |

## 5. Aturan perhitungan

### 5.1 Prinsip umum

1. Setiap indikator punya baris data dengan kolom `Std/Target`, `Bulan`, `Actual`, `%-Ach`, `Indeks`.
2. `Achievement per bulan` (kolom J) = rata-rata `Indeks` baris pada bulan itu. `Act Performance` (kolom L) = **rata-rata semua nilai J dari bulan pertama sampai bulan itu** (setiap bulan berbobot sama, bukan rata-rata seluruh baris).
3. `Sr Staff` mengambil kolom L, sehingga skor bulanan bersifat kumulatif.
4. Bulan sebuah project = bulan **tanggal aktual selesai**, bukan bulan target.
5. `%-Ach` dan `Indeks` bernilai 1 atau 0 pada indikator berbasis ketepatan (1A, 1D, 3A, 3B); `%-Ach` pada 2A = Actual ÷ Std dan dapat melebihi 100%.
6. Sel yang belum punya data dibiarkan kosong. Rumus rata-rata memakai penjaga agar hasilnya kosong (bukan #DIV/0! atau 0).

### 5.2 Aturan per indikator

| Kode | Unit baris | Std / Target | Actual | `%-Ach` dan `Indeks` | Sumber |
|---|---|---|---|---|---|
| 1A Timeline Accuracy | 1 baris per project CLOSED pada bulan tanggal aktual selesai | Hari dari `target_awal`. Bila bulan target ≠ bulan aktual, ditulis tanggal penuh berformat `d-mmm` | Hari dari `tgl_aktual_selesai` | 1 bila `tgl_aktual_selesai` ≤ `target_awal`, selain itu 0 | Timeline |
| 1B Benefit | 1 baris per project (daftar sama dengan 1A) | `sama` | `hasil_analisa` (teks) | 1 bila hasil tersedia; lihat catatan NSD di bagian 10 | Aplikasi nanti |
| 1C Sensory Test Level | 1 baris per project (daftar sama dengan 1A) | `-` atau `sesuai target sensory` | hasil uji (teks) | 1 bila hasil tersedia | Aplikasi nanti |
| 1D Speed | 1 baris per project (daftar sama dengan 1A) | `durasi_standar` (hari) | `tgl_aktual_selesai` − `tgl_briefing_prf` (hari) | 1 bila Actual ≤ Std | Timeline |
| 2A Productivity | 1 baris per bulan | 3 project per bulan | Jumlah baris 1A pada bulan itu | `%-Ach` = Actual ÷ Std; `Indeks` = 1 bila Actual ≥ Std | Turunan 1A |
| 2B Improvement (Kaizen) | 1 baris per kaizen | 1 kaizen per bulan | 1 bila ada | 1 bila ada | Manual / aplikasi nanti |
| 2C SLA | 1 baris per tugas SLA | 1 | 1 bila selesai | 1 bila selesai | Aplikasi nanti |
| 3A Sistem Compliance | 1 blok per project; 1 baris per tahap (bagian 4.2) | Hari dari tanggal rencana tahap; `Bulan` = bulan rencana | Hari dari tanggal aktual tahap; tanggal penuh (`d-mmm`) bila bulannya berbeda | Per tahap: 1 bila aktual ≤ rencana. `J` project = rata-rata tahap | Timeline |
| 3B Report Accuracy | 1 baris dokumen per project (project dapat punya lebih dari satu dokumen) | `<2 revisi` | jumlah revisi | 1 bila revisi < 2 (lihat bagian 10: 3 baris data bernilai 2 revisi tetapi Indeks 1) | Aplikasi nanti |
| 3C Documentation & Filing | 1 baris per kuartal | 1 | hasil audit | `L` = `%-Ach` baris audit | Aplikasi nanti |

### 5.3 Tanggal aktual selesai (hasil kajian pada pengisian Jul–Nov)

- Timeline tidak punya kolom tanggal aktual, sehingga tanggal diturunkan dengan urutan: (1) tanggal LHP/SI yang tertulis di narasi progres; (2) bila narasi tidak memuat tanggal, `target_perubahan` (Y); (3) bila Y kosong, `target_awal`.
- Pada Jan–Jun, urutan ini cocok dengan isian IPP untuk 28 dari 31 project. Tiga selisih: `IMP26-PACKADD-04` (narasi 27 Jan, IPP 26), `IMP26-MTP-19` (Y 27 Feb, IPP 20), `IMP26-MTADD-14` (Y 10 Apr, IPP 6). Ketiganya tanggal yang diketik manual tanpa jejak di Timeline; ini alasan utama `tgl_aktual_selesai` harus disimpan terstruktur di aplikasi.
- Tiga kasus pada Jul–Nov yang memakai asumsi: `IMP26-MTP-17` (tanpa narasi, diasumsikan selesai 31 Jul sesuai target); `IMP26-MTP-25` s.d. `-29` (Y Timeline 18 Sep dipakai, padahal narasi menyebut summary report 11 Sep); `IMP26-MTP-15` (SI hasil pengujian 5 Okt dipakai, meski narasi masih mencatat tindak lanjut tanpa tanggal).
- Pada 3A, `Ach` sama dengan `Std` untuk semua tahap kecuali `S10` dan `S13`, karena Timeline tidak mencatat tanggal aktual tahap lain. `S10` memakai tanggal LHP; `S13` memakai komentar sel bila ada, selain itu tanggal LHP.
- Pada project yang diperpanjang (baris `Extend`), IPP Jan–Jun memakai tanggal tahap pada baris Extend sebagai `Ach` (mis. `IMPROVEMENT SAUCE ERA`). Tidak ada project Extend pada Jul–Nov yang sudah CLOSED.

### 5.4 Contoh hitung (1A dan 1D)

| Project | Target awal | Tgl aktual | Briefing PRF | Durasi standar | 1A | 1D |
|---|---|---|---|---|---|---|
| `IMP26-MTADD-32` PILOT STORE PAN HARD ANODIZED DI 5 STORE | 2026-08-07 | 2026-08-11 | 2026-06-05 | 63 hari | Std 7, Ach 11 → 0 | Std 63, Actual 67 → 0 |
| `IMP26-MTADD-54` VISIT VENDOR - TRIAL MESIN BREADER | 2026-10-23 | 2026-11-06 (masuk bulan November) | 2026-10-08 | 15 hari | Std `23-Oct`, Ach 6 → 0 | Std 15, Actual 29 → 0 |
| `IMP26-MTADD-49` PAN COATING CERAMIC SIZE 26 CM | 2026-09-09 | 2026-09-04 | 2026-08-21 | 19 hari | Std 9, Ach 4 → 1 | Std 19, Actual 14 → 1 |

## 6. Tabel skor di sheet `Sr Staff`

### 6.1 Bobot dan target

| Kode | Parameter | Bobot indikator (G) | Target (H) | Sheet sumber | Baris di Sr Staff |
|---|---|---|---|---|---|
| 1A | Timeline Accuracy | 15% | 100% | 1. Quality of MTRI | Jan–Jun: baris 13; Jul–Des: baris 38 |
| 1B | Benefit of Machine & Tools Research Improvement | 15% | 100% | 1. Quality of MTRI | Jan–Jun: baris 14; Jul–Des: baris 39 |
| 1C | Sensoric Test Level | 10% | 100% | 1. Quality of MTRI | Jan–Jun: baris 15; Jul–Des: baris 40 |
| 1D | Speed of Machine & Tools Research Improvement | 10% | 100% | 1. Quality of MTRI | Jan–Jun: baris 16; Jul–Des: baris 41 |
| 2A | Productivity Level | 10% | 100% | 2. Productivity & Imp. Level | Jan–Jun: baris 18; Jul–Des: baris 43 |
| 2B | Improvement Level (Kaizen) | 5% | 100% | 2. Productivity & Imp. Level | Jan–Jun: baris 19; Jul–Des: baris 44 |
| 2C | SLA | 5% | 100% | 2. Productivity & Imp. Level | Jan–Jun: baris 20; Jul–Des: baris 45 |
| 3A | Sistem Compliance | 10% | 100% | 3. Maintaining MTRI System Std. | Jan–Jun: baris 23; Jul–Des: baris 48 |
| 3B | Basic Principle Operational Compliance (Report Accuracy) | 10% | 100% | 3. Maintaining MTRI System Std. | Jan–Jun: baris 24; Jul–Des: baris 49 |
| 3C | Documentation & Filing | 10% | 100% | 3. Maintaining MTRI System Std. | Jan–Jun: baris 25; Jul–Des: baris 50 |

Bobot kelompok: **Goals** `D11` = 80%, **Behavior Review** = 20% (lima butir @20%: Responsiveness, Positivity, Excellence, Compassion, Teamwork; tidak memiliki nilai). Total bobot indikator Goals = 100% (`G7` = `SUM(G12:G25)`).

### 6.2 Kolom bulan

| Tabel | Baris header | Bulan (kolom Actual / % Ach / Value) |
|---|---|---|
| Tabel 1 (Jan–Jun) | 9–11 | Jan `I:K`, Feb `L:N`, Mar `O:Q`, Apr `R:T`, Mei `U:W`, Juni `X:Z` |
| Tabel 2 (Jul–Des) | 34–36 | Juli `I:K`, Agu `L:N`, Sep `O:Q`, Okt `R:T`, Nov `U:W`, Des `X:Z` |

### 6.3 Rumus

| Sel (contoh) | Rumus pada file | Arti |
|---|---|---|
| I13 (1A, Jan) | `='1. Quality of MTRI'!L7` | Actual = Act Performance bulan Januari |
| J13 | `=I13/H13` | % Ach = Actual ÷ Target |
| K13 | `=J13*G13*D11*100` | Value = % Ach × bobot indikator × bobot Goals × 100 |
| L13 / M13 / N13 (Feb) | `='1. Quality of MTRI'!L12` / `=L13/$H$13` / `=M13*$G$13*$D$11*100` | Bulan berikutnya memakai referensi absolut `$H$13`, `$G$13` |
| K31 (total Jan) | `=SUM(K13:K30)` | Skor total bulan Januari |
| I38 (1A, Jul) | `='1. Quality of MTRI'!L44` | Pola sama untuk Juli–November |
| I39 (1B, Jul) — menunggu data | `=IF('1. Quality of MTRI'!L105="","",'1. Quality of MTRI'!L105)` | Penjaga: kosong sampai L terisi |
| J39 | `=IF(I39="","",I39/$H$39)` | Penjaga % Ach |
| K39 | `=IF(J39="","",J39*$G$39*$D$36*100)` | Penjaga Value |
| K56 (total Jul) | `=SUM(K38:K55)` | Total hanya menjumlahkan sel yang terisi |

### 6.4 Sel sumber `Actual` per indikator dan bulan (file contoh)

| Indikator | Januari | Februari | Maret | April | Mei | Juni | Juli | Agustus | September | Oktober | November |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1A | L7 | L12 | L18 | L25 | L34 | L37 | L44 | L51 | L56 | L63 | L68 |
| 1B | L74 | L78 | L83 | L90 | L97 | L99 | L105 | L111 | L115 | L121 | L125 |
| 1C | L130 | L134 | L139 | L145 | L153 | L155 | L161 | L167 | L171 | L177 | L181 |
| 1D | L187 | L191 | L196 | L202 | L210 | L212 | L218 | L224 | L228 | L234 | L238 |
| 2A | L7 | L8 | L9 | L10 | L11 | L12 | L13 | L14 | L15 | L16 | L17 |
| 2B | L22 | L23 | L24 | L25 | L26 | L29 | L30 | L31 | L32 | L33 | L34 |
| 2C | L38 | L40 | L43 | L47 | L49 | L50 | L51 | L52 | L53 | L54 | L55 |
| 3A | L31 | L74 | L125 | L192 | L200 | L255 | L304 | L333 | L378 | L412 | L429 |
| 3B | L440 | L449 | L460 | L473 | L491 | L496 | L509 | L522 | L531 | L544 | L553 |
| 3C | L561 | L561 | L561 | L561 | L561 | L496 | L563 | L563 | L563 | L564 | L564 |

Aturan memilih sel sumber untuk bulan *m*: 1A–1D dan 3B = `L` pada baris pertama blok bulan *m*; 2A–2C = `L` pada baris bulan *m*; 3A = `L` pada project **terakhir** bulan *m*; 3C = `L` baris audit kuartal yang memuat bulan *m* (lihat bagian 10 untuk penyimpangan pada file asli).

## 7. Spesifikasi layout export

Aturan ini membuat hasil export tampil sama dengan file contoh. Cara paling aman: pakai file IPP sebagai **template** (gambar, grafik, dan gaya ikut terbawa), lalu salin baris template dan isi nilainya. Pustaka yang tidak mendukung gambar WMF/EMF (mis. openpyxl) akan menghapus gambar bukti kaizen dan tanda tangan.

### 7.1 Gaya umum

| Sheet | Font | Judul / header | Data | Lebar kolom (karakter) | Zoom |
|---|---|---|---|---|---|
| Sr Staff | Roboto Light 16 (tabel), 11 tebal (A1) | Header berlatar biru muda ≈ `#8EB4E3` (tema dk2 terang 60%), tebal, rata tengah | Persen format `0%`; `Value` tebal format `0.00`; sel Value baris TOTAL berlatar oranye muda ≈ `#FCD5B5` (tema accent6 terang 60%) | A 5.5, B 6.8, C 27.7, D 16.5, E 5, F 107.5, G 18.7, H 15.8, I 15 | 50% |
| 1. Quality of MTRI | Roboto Light | Judul sheet 16 tebal; judul bagian 11 tebal; header baris tabel berlatar kuning `#FFFF00`, tebal, rata tengah | 11 rata tengah; nama project 12 rata `justify`; `%-Ach`, J, L format `0%` | A 9.2, C 116.8, D 16.8, E 24.3, F 15.8, G 35.3, H 15.8, K 36.3, L 19.3, M 9.2 | 55% |
| 2. Productivity & Imp. Level | Roboto Light | Sama | 11 rata tengah; `%-Ach`, J, L format `0%` | A 9.2, C 100.8, D 16.8, E 21.5, F 15.8, J 19.2, K 27.5, L 21.3, M 9.2 | 66% |
| 3. Maintaining MTRI System Std. | Roboto Light | Sama; judul bagian A 12 tebal | 11 rata tengah; `%-Ach`, J format `0%` | A 9.2, C 109.3, D 16.8, E 21.5, F 15.8, J 19.2, K 18.3, L 20.8, M 9.2 | 55% |
| Cost Trial | Arial 10 (data), 12 (judul) | Judul bulan berlatar hijau `#92D050`, tebal, rata tengah; header tabel berlatar kuning `#FFFF00` | Mata uang `[$Rp-421]#,##0.00`; total bulan berlatar `#FFC000`; tabel ringkasan I13:J24 memakai Calibri 12 | A 5.7, B 29.9, C 19, D 10, E 39, F 19, G 22.4, H 10.3, I 25.3, J 22.5, K 10.3 | 85% |

Tidak ada conditional formatting, freeze panes, atau warna tab. Penanda bulan berjalan: sel `L` (*Act Performance*) berlatar hijau `#00FF00` hanya pada **bulan terbaru** di tiap bagian. Pada file contoh, penanda lama bulan Mei/Juni juga masih hijau; export baru cukup menandai satu bulan terbaru. Tinggi baris data mengikuti jumlah baris teks nama project (±17 pt per baris teks).

### 7.2 Header kolom tiap bagian

| Bagian | B | C | D | E | F | G | H | I | J | K | L |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1A (baris 6) | No | PROJECT | PIC | Standard/Target (Tgl Pelaks) | Bulan | Ach (tgl Pelaks) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 1B (baris 73) | No | PROJECT | PIC | Standard/Target | Bulan | Actual | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 1C (baris 129) | No | INDIKATOR | PIC | Standard/Target | Bulan | Actual | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 1D (baris 186) | No | INDIKATOR | PIC | Standard/Target (Hari) | Bulan | Actual (Hari) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 2A (baris 6) | No | INDIKATOR | PIC | Bulan | Std / Target | Ach (tgl Pelaks) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 2B (baris 21) | No | INDIKATOR | PIC | Bulan | Std / Target | Actual | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 2C (baris 37) | No | INDIKATOR | PIC | Bulan | Std / Target (hari) | Actual (hari) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 3A (baris 5) | No | INDIKATOR | PIC | Bulan | Std / Target | Ach (tgl Pelaks) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 3B (baris 439) | No | INDIKATOR | PIC | Bulan | Std / Target | Ach | %-Ach | Indeks | Act Performance | Keterangan | Achievement per bulan |
| 3C (baris 560) | No | INDIKATOR | PIC | Bulan | Std / Target | Ach | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |

Perhatikan urutan kolom E dan F: pada sheet 1 `E` = Std/Target dan `F` = Bulan; pada sheet 2 dan 3 `E` = Bulan dan `F` = Std/Target.

Catatan: pada 3B judul kolom J dan L tertukar (J tertulis *Act Performance*, L *Achievement per bulan*), padahal rumusnya sama dengan bagian lain (J = rata-rata bulan, L = kumulatif). Export sebaiknya memakai urutan header yang benar.

### 7.3 Struktur blok per sheet

- **Sheet 1 (1A–1D)**. Setiap bagian: baris judul, baris header, baris data. Nomor project (kolom B) berlanjut tanpa mulai ulang sepanjang tahun. Blok bulan pada **1A dipisah 1 baris kosong**; pada 1B–1D blok bulan menyambung tanpa baris kosong. Kolom `J` dan `L` digabung vertikal sepanjang blok bulan; nilai di sel paling atas.
- **Sheet 2**. 2A satu baris per bulan; sel `C` digabung vertikal sepanjang bagian (teks `JUMLAH PROJECT CLOSED PER BULAN`). 2B satu baris per kaizen; kolom K berisi gambar bukti (disisipkan manual). 2C satu baris per tugas SLA; `J` dan `L` digabung per blok bulan.
- **Sheet 3 bagian A**. Satu blok per project: baris judul (No di B, nama di C), lalu baris tahap. Per tahap: `C` label, `E` bulan rencana, `F` hari rencana, `G` hari aktual (tanggal penuh `d-mmm` bila bulannya berbeda), `H`, `I`. `D` (PIC), `J`, dan `L` digabung vertikal sepanjang baris tahap project. `L` hanya berisi nilai pada project **terakhir** tiap bulan. Antar bulan ada 1 baris pemisah yang digabung `B:L` dan diberi latar.
- **Sheet 3 bagian B**. Per bulan: 1 baris kosong, lalu tiap project 2 baris (baris judul project, baris dokumen). `D` digabung 2 baris; `J` dan `L` digabung sepanjang blok bulan.
- **Sheet 3 bagian C**. Satu baris per kuartal. `K` = `AVERAGE(J baris ini : J baris berikutnya)`, `L` = `H` baris yang sama.
- **Cost Trial**. Judul bulan (digabung `A:G`) → baris kosong → blok project: judul `n. NAMA` (digabung `A:G`), header (`No.`, `Bahan Baku`, `Jumlah`, `Satuan`, `Harga/satuan`, `Harga`, `Keterangan`), baris bahan, baris `Total` (`A:E` digabung, `F` = `SUM(F bahan)`), baris kosong → total bulan (`F` = `SUM(F total project …)`). Ringkasan `I13:J24` (`Project` / `Detail`) berisi nama bulan dan `=F<total bulan>`; grafik batang pada `K3:W24` memakai `I14:I24` dan `J14:J24`.

### 7.4 Rumus detail (pola, `{r}` = baris yang sama)

| Bagian | Sel | Rumus data lengkap | Rumus penjaga (baris menunggu data) |
|---|---|---|---|
| 1A, 1D, 2A, 2B (terisi), 3A | `J` (baris pertama blok) | `=AVERAGE(I{a}:I{b})` | — |
| Semua | `L` (baris pertama blok) | `=AVERAGE(J${awal bagian}:J{b})` | `=IF(J{a}="","",AVERAGE(J${awal bagian}:J{b}))` |
| 1B, 1C, 2B, 2C, 3B | `J` | `=AVERAGE(I{a}:I{b})` | `=IF(COUNT(I{a}:I{b})=0,"",AVERAGE(I{a}:I{b}))` |
| 2A | `H`, `I`, `J`, `L` | `=G{r}/F{r}`, `=IF(G{r}>=F{r},1,0)`, `=AVERAGE(I{r})`, `=AVERAGE(J$7:J{r})` | — |
| 2B, 2C | `H` | `=G{r}/F{r}` | `=IF(G{r}="","",G{r}/F{r})` |
| 3C | `L` | `=H{r}` | `=IF(H{r}="","",H{r})` |
| 1A, 1B, 1C, 1D, 3A, 3B (nilai tetap) | `H`, `I` | Nilai tetap 1 atau 0 pada file contoh. Export sebaiknya menghitungnya dari tanggal/jumlah revisi, lalu menulis hasilnya | — |

`awal bagian` = baris data pertama bagian itu (mis. 7 pada 1A, 74 pada 1B). `a` dan `b` = baris pertama dan terakhir blok bulan (atau blok project pada 3A).

## 8. Data referensi Jan–Nov 2026 (untuk pengujian export)

Seluruh nilai dibaca dari file IPP terbaru. Jan–Jun adalah isian asli; Jul–Nov hasil pengisian dari Timeline. Sel kosong = menunggu data.

### 8.1 Project, 1A, 1D, dan 3A

| No | Bulan selesai | Kode Timeline | Project | PIC | 1A Std | 1A Ach | 1A Indeks | 1D Std (hari) | 1D Actual (hari) | 1D Indeks | 3A rata-rata |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Januari | IMP26-MTADD-01 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | YUDI | 15 | 13 | 1 | 20 | 18 | 1 | 1 |
| 2 | Januari | IMP26-PACKADD-02 | ALTERNATIF PAPERBOWL 600ML | YUDI | 19 | 19 | 1 | 34 | 34 | 1 | 1 |
| 3 | Januari | IMP26-PACKADD-04 | ALTERNATIF SEDOTAN KONYAKU | YUDI | 26 | 26 | 1 | 8 | 8 | 1 | 1 |
| 4 | Januari | IMP26-MTADD-02 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | YUDI | 21 | 20 | 1 | 7 | 6 | 1 | 1 |
| 5 | Februari | IMP26-MTP-19 | SUPPORT PROJECT QUALITY — 1. PRODUCT KNOWLEDGE TO ONT & QA (REFRESHMENT MENU EXISTING) — 2. PENDAMPINGAN PRAKTEK — 3. MONITORING & VERIFIKASI PROSES TRAINING AM KE PIC STORE | YUDI | 27 | 20 | 1 | 40 | 40 | 1 | 1 |
| 6 | Februari | IMP26-MTADD-03 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | YUDI | 2026-03-13 | 13 | 1 | 39 | 39 | 1 | 1 |
| 7 | Februari | IMP26-MTADD-05 | TRIAL MESIN STANDING SEALER - GETRA — PLANT 2 | YUDI | 13 | 22 | 0 | 7 | 16 | 0 | 0.857 |
| 8 | Februari | IMP26-MTADD-07 | PAN HARD ANODIZED MAXIM — size 36 cm | YUDI | 2026-03-06 | 24 | 1 | 5 | 5 | 1 | 1 |
| 9 | Februari | IMP26-PACKADD-07 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | YUDI | 19 | 24 | 0 | 10 | 15 | 0 | 0.875 |
| 10 | Maret | IMP26-MTADD-17 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | YUDI | 31 | 31 | 1 | 14 | 14 | 1 | 1 |
| 11 | Maret | IMP26-MTADD-11 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | YUDI | 18 | 18 | 1 | 16 | 16 | 1 | 1 |
| 12 | Maret | IMP26-MTP-05 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | YUDI | 2026-06-30 | 11 | 1 | 173 | 63 | 1 | 1 |
| 13 | Maret | IMP26-PACKADD-13 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA | YUDI | 6 | 5 | 1 | 14 | 13 | 1 | 1 |
| 14 | Maret | IMP26-PACKADD-14 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA | YUDI | 6 | 5 | 1 | 14 | 13 | 1 | 1 |
| 15 | Maret | IMP26-PACKADD-16 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY | YUDI | 18 | 18 | 1 | 5 | 5 | 1 | 1 |
| 16 | April | IMP26-MTADD-04 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | YUDI | 2026-03-31 | 30 | 0 | 56 | 86 | 0 | 0.429 |
| 17 | April | IMP26-MTADD-14 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | YUDI | 10 | 6 | 1 | 31 | 26 | 1 | 1 |
| 18 | April | IMP26-MTADD-16 | PAN HARD ANODIZED MAXIM size 32 cm | YUDI | 2026-03-31 | 17 | 0 | 15 | 32 | 0 | 0.429 |
| 19 | April | IMP26-MTADD-19 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | YUDI | 10 | 10 | 1 | 23 | 23 | 1 | 1 |
| 20 | April | IMP26-MTADD-21 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | YUDI | 30 | 30 | 1 | 16 | 16 | 1 | 0.667 |
| 21 | April | IMP26-PACKADD-17 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS | YUDI | 11 | 17 | 0 | 28 | 35 | 0 | 0.75 |
| 22 | April | IMP26-PACKADD-18 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS | YUDI | 11 | 17 | 0 | 28 | 35 | 0 | 0.75 |
| 23 | April | IMP26-MTADD-20 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | YUDI | 17 | 17 | 1 | 11 | 11 | 1 | 1 |
| 24 | Mei | IMP26-MTADD-13 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED BEFORE MARINASI | YUDI | 29 | 29 | 1 | 80 | 80 | 1 | 1 |
| 25 | Mei | IMP26-PACKADD-26 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | YUDI | 2026-06-02 | 29 | 1 | 6 | 2 | 1 | 1 |
| 26 | Juni | IMP26-MTADD-24 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | YUDI | 5 | 5 | 1 | 32 | 32 | 1 | 1 |
| 27 | Juni | IMP26-MTADD-25 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) |  | 12 | 12 | 1 | 39 | 39 | 1 | 1 |
| 28 | Juni | IMP26-MTADD-29 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT |  | 30 | 30 | 1 | 42 | 42 | 1 | 1 |
| 29 | Juni | IMP26-MTADD-33 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm |  | 26 | 22 | 1 | 11 | 7 | 1 | 1 |
| 30 | Juni | IMP26-PACKADD-24 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE |  | 5 | 9 | 0 | 10 | 14 | 0 | 0.667 |
| 31 | Juni | IMP26-PACKADD-25 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE |  | 5 | 9 | 0 | 10 | 14 | 0 | 0.667 |
| 32 | Juli | IMP26-MTADD-35 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | YUDI | 10 | 6 | 1 | 24 | 20 | 1 | 1 |
| 33 | Juli | IMP26-MTADD-37 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | YUDI | 10 | 7 | 1 | 8 | 5 | 1 | 1 |
| 34 | Juli | IMP26-MTADD-40 | ALT PISAU 19 CM — CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | YUDI | 24 | 24 | 1 | 7 | 7 | 1 | 1 |
| 35 | Juli | IMP26-MTADD-41 | ALT PISAU 22 CM — CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | YUDI | 24 | 24 | 1 | 7 | 7 | 1 | 1 |
| 36 | Juli | IMP26-MTADD-47 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) — EXTEND PROCESS | YUDI | 31 | 31 | 1 | 11 | 11 | 1 | 1 |
| 37 | Juli | IMP26-MTP-17 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | YUDI | 31 | 31 | 1 | 171 | 171 | 1 | 1 |
| 38 | Agustus | IMP26-MTADD-32 | PILOT STORE PAN HARD ANODIZED DI 5 STORE — TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) | YUDI | 7 | 11 | 0 | 63 | 67 | 0 | 0.6 |
| 39 | Agustus | IMP26-MTADD-44 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | 7 | 13 | 0 | 14 | 20 | 0 | 0.714 |
| 40 | Agustus | IMP26-PACKADD-30 | OUTER BOX PREMIUM - PT POLA PAPERINDO | YUDI | 12 | 13 | 0 | 9 | 10 | 0 | 0.714 |
| 41 | Agustus | IMP26-PACKADD-31 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | YUDI | 12 | 13 | 0 | 9 | 10 | 0 | 0.714 |
| 42 | September | IMP26-MTADD-49 | PAN COATING CERAMIC SIZE 26 CM | YUDI | 9 | 4 | 1 | 19 | 14 | 1 | 1 |
| 43 | September | IMP26-MTP-25 | LAB TRIAL INISIASI RETORT — YAKIMESHI FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | YUDI | 2026-07-31 | 18 | 0 | 192 | 241 | 0 | 0.833 |
| 44 | September | IMP26-MTP-26 | LAB TRIAL INISIASI RETORT — NASI UDUK FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | YUDI | 2026-07-31 | 18 | 0 | 192 | 241 | 0 | 0.833 |
| 45 | September | IMP26-MTP-27 | LAB TRIAL INISIASI RETORT — NASI KUNING FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | YUDI | 2026-07-31 | 18 | 0 | 192 | 241 | 0 | 0.833 |
| 46 | September | IMP26-MTP-28 | LAB TRIAL INISIASI RETORT — KETCHUP RICE FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | YUDI | 2026-07-31 | 18 | 0 | 192 | 241 | 0 | 0.833 |
| 47 | September | IMP26-MTP-29 | LAB TRIAL INISIASI RETORT — GARLIC RICE FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | YUDI | 2026-07-31 | 18 | 0 | 192 | 241 | 0 | 0.833 |
| 48 | Oktober | IMP26-MTP-15 | MESIN DEFROST SKALA PRODUKSI — COMISSIONING TRIAL | YUDI | 30 | 5 | 1 | 39 | 14 | 1 | 1 |
| 49 | Oktober | IMP26-MTP-34 | ULTRASONIC TOOLS KIT - PT DJT | YUDI | 9 | 5 | 1 | 72 | 68 | 1 | 1 |
| 50 | Oktober | IMP26-PACKADD-36 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA | YUDI | 9 | 7 | 1 | 32 | 30 | 1 | 0.857 |
| 51 | Oktober | IMP26-MTADD-53 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | 16 | 21 | 0 | 11 | 16 | 0 | 0.714 |
| 52 | November | IMP26-MTADD-54 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | YUDI | 2026-10-23 | 6 | 0 | 15 | 29 | 0 | 0.714 |
| 53 | November | IMP26-PACKADD-38 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | YUDI | 13 | 12 | 1 | 11 | 10 | 1 | 1 |

### 8.2 Hasil 1B dan 1C

| No | Bulan | Project | 1B Std | 1B Actual | 1B Indeks | 1C Std | 1C Actual | 1C Indeks |
|---|---|---|---|---|---|---|---|---|
| 1 | Januari | PAN HARD ANODIZED MAXIM - SIZE 26 CM | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 2 | Januari | ALTERNATIF PAPERBOWL 600ML | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 3 | Januari | ALTERNATIF SEDOTAN KONYAKU | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 4 | Januari | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | sama | NSD |  | sesuai target sensory | NSD | 1 |
| 5 | Februari | SUPPORT PROJECT QUALITY — 1. PRODUCT KNOWLEDGE TO ONT & QA (REFRESHMENT MENU EXISTING) — 2. PENDAMPINGAN PRAKTEK — 3. MONITORING & VERIFIKASI PROSES TRAINING AM KE PIC STORE | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 6 | Februari | TRIAL KEMASAN KECIL SAUCE TERIYAKI | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 7 | Februari | TRIAL MESIN STANDING SEALER - GETRA — PLANT 2 | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 8 | Februari | PAN HARD ANODIZED MAXIM — size 36 cm | sama | Hasil analisa : Need Improvement | 1 | sesuai target sensory | NSD | 1 |
| 9 | Februari | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | sama | Hasil analisa : Need Improvement | 1 | sesuai target sensory | NSD | 1 |
| 10 | Maret | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 11 | Maret | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | sama | Hasil analisa : Accepted | 1 | sesuai target sensory | NSD | 1 |
| 12 | Maret | STUDY/RESEARCH - BROTH EXTRACT MACHINE | sama | Hasil analisa : Need Improvement | 1 | sesuai target sensory | Pahit | 1 |
| 13 | Maret | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 14 | Maret | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 15 | Maret | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 16 | April | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | sama | NSD | 1 | sesuai target sensory | NSD | 1 |
| 17 | April | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | sama | Hasil analisa : Need Improvement | 1 | sesuai target sensory | NSD | 1 |
| 18 | April | PAN HARD ANODIZED MAXIM size 32 cm | sama | Hasil analisa : Accepted | 1 | sesuai target sensory | NSD | 1 |
| 19 | April | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 20 | April | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 21 | April | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 22 | April | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS | sama | Hasil analisa : Accepted | 1 | - | - | 1 |
| 23 | April | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | applicable | Hasil analisa: Applicable | 1 | applicable | Hasil analisa: Applicable | 1 |
| 24 | Mei | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED BEFORE MARINASI — Support Project Improvement Quality & Retort Lab Trial | sama | Hasil analisa : Need Improvement | 1 | sesuai target sensory | Need Improvement | 1 |
| 25 | Mei | ALTERNATIF SUMPIT EXISTING PT KARUNIA | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 26 | Juni | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 27 | Juni | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | Improve | Belum diaplikasikan | 1 | sesuai target sensory | NSD | 1 |
| 28 | Juni | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | sama | Hasil analisa : Need Improvement | 1 | sesuai target sensory | NSD | 1 |
| 29 | June | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | NSD | Hasil analisa : Not Applicable | 1 | - | - | 1 |
| 30 | Juni | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 31 | Juni | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | sama | Hasil analisa : Need Improvement | 1 | - | - | 1 |
| 32 | Juli | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | sama |  |  |  |  |  |
| 33 | Juli | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | sama |  |  |  |  |  |
| 34 | Juli | ALT PISAU 19 CM — CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | sama |  |  |  |  |  |
| 35 | Juli | ALT PISAU 22 CM — CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | sama |  |  |  |  |  |
| 36 | Juli | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) — EXTEND PROCESS | sama |  |  |  |  |  |
| 37 | Juli | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | sama |  |  |  |  |  |
| 38 | Agustus | PILOT STORE PAN HARD ANODIZED DI 5 STORE — TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) | sama |  |  |  |  |  |
| 39 | Agustus | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | sama |  |  |  |  |  |
| 40 | Agustus | OUTER BOX PREMIUM - PT POLA PAPERINDO | sama |  |  |  |  |  |
| 41 | Agustus | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | sama |  |  |  |  |  |
| 42 | September | PAN COATING CERAMIC SIZE 26 CM | sama |  |  |  |  |  |
| 43 | September | LAB TRIAL INISIASI RETORT — YAKIMESHI FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | sama |  |  |  |  |  |
| 44 | September | LAB TRIAL INISIASI RETORT — NASI UDUK FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | sama |  |  |  |  |  |
| 45 | September | LAB TRIAL INISIASI RETORT — NASI KUNING FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | sama |  |  |  |  |  |
| 46 | September | LAB TRIAL INISIASI RETORT — KETCHUP RICE FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | sama |  |  |  |  |  |
| 47 | September | LAB TRIAL INISIASI RETORT — GARLIC RICE FINISH PRODUCT — tahap 1 - expected shelflife 6 bulan | sama |  |  |  |  |  |
| 48 | Oktober | MESIN DEFROST SKALA PRODUKSI — COMISSIONING TRIAL | sama |  |  |  |  |  |
| 49 | Oktober | ULTRASONIC TOOLS KIT - PT DJT | sama |  |  |  |  |  |
| 50 | Oktober | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA | sama |  |  |  |  |  |
| 51 | Oktober | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | sama |  |  |  |  |  |
| 52 | November | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | sama |  |  |  |  |  |
| 53 | November | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | sama |  |  |  |  |  |

### 8.3 Rata-rata bulanan (J) dan kumulatif (L) — bagian 1A–1D

| Indikator | Bulan | Achievement per bulan (J) | Act Performance (L) |
|---|---|---|---|
| 1A | Januari | 1 | 1 |
| 1A | Februari | 0.6 | 0.8 |
| 1A | Maret | 1 | 0.8667 |
| 1A | April | 0.5 | 0.775 |
| 1A | Mei | 1 | 0.82 |
| 1A | Juni | 0.6667 | 0.7944 |
| 1A | Juli | 1 | 0.8238 |
| 1A | Agustus | 0 | 0.7208 |
| 1A | September | 0.1667 | 0.6593 |
| 1A | Oktober | 0.75 | 0.6683 |
| 1A | November | 0.5 | 0.653 |
| 1B | Januari | 1 | 1 |
| 1B | Februari | 1 | 1 |
| 1B | Maret | 1 | 1 |
| 1B | April |  |  |
| 1B | Mei | 1 | 1 |
| 1B | Juni | 1 | 1 |
| 1B | Juli |  |  |
| 1B | Agustus |  |  |
| 1B | September |  |  |
| 1B | Oktober |  |  |
| 1B | November |  |  |
| 1C | Januari | 1 | 1 |
| 1C | Februari | 1 | 1 |
| 1C | Maret | 1 | 1 |
| 1C | April | 1 | 1 |
| 1C | Mei | 1 | 1 |
| 1C | Juni | 1 | 1 |
| 1C | Juli |  |  |
| 1C | Agustus |  |  |
| 1C | September |  |  |
| 1C | Oktober |  |  |
| 1C | November |  |  |
| 1D | Januari | 1 | 1 |
| 1D | Februari | 0.6 | 0.8 |
| 1D | Maret | 1 | 0.8667 |
| 1D | April | 0.5 | 0.775 |
| 1D | Mei | 1 | 0.82 |
| 1D | Juni | 0.6667 | 0.7944 |
| 1D | Juli | 1 | 0.8238 |
| 1D | Agustus | 0 | 0.7208 |
| 1D | September | 0.1667 | 0.6593 |
| 1D | Oktober | 0.75 | 0.6683 |
| 1D | November | 0.5 | 0.653 |

### 8.4 Sheet 2: 2A, 2B, 2C

**2A Productivity**

| No | Bulan | Std | Actual | %-Ach | Indeks | J | L |
|---|---|---|---|---|---|---|---|
| 1 | Januari | 3 | 4 | 133.3% | 1 | 1 | 1 |
| 2 | Februari | 3 | 5 | 166.7% | 1 | 1 | 1 |
| 3 | Maret | 3 | 6 | 200% | 1 | 1 | 1 |
| 4 | April | 3 | 8 | 266.7% | 1 | 1 | 1 |
| 5 | Mei | 3 | 2 | 66.7% | 0 | 0 | 0.8 |
| 6 | Juni | 3 | 6 | 200% | 1 | 1 | 0.8333 |
| 7 | Juli | 3 | 6 | 200% | 1 | 1 | 0.8571 |
| 8 | Agustus | 3 | 4 | 133.3% | 1 | 1 | 0.875 |
| 9 | September | 3 | 6 | 200% | 1 | 1 | 0.8889 |
| 10 | Oktober | 3 | 4 | 133.3% | 1 | 1 | 0.9 |
| 11 | November | 3 | 2 | 66.7% | 0 | 0 | 0.8182 |

**2B Improvement Level (Kaizen)** — kolom `Gambar` menandai baris yang punya gambar bukti di kolom K.

| No | Bulan | Judul | Uraian (ringkas) | Std | Actual | Indeks | Gambar | J | L |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Januari | PEMBUATAN COVER MATRIX PACKAGING DAN IK MESIN | Pembuatan cover page dengan AI, memudahkan saya untuk membuat cover sesuai dengan tema dengan cepat | 1 | 1 | 1 | ya | 1 | 1 |
| 2 | Februari | PEMBUATAN REKAP TRIAL RETORT NASI DAN MENU BASAH | Pembuatan rekap untuk memudahkan penulusuran trial dan pembuatan rancangan percobaan trial | 1 | 1 | 1 | ya | 1 | 1 |
| 3 | Maret | EDIT FOTO DENGAN PEMANFAATAN AI | Memudahkan teknis dalam pembuatan Rancangan mutu booth ramen PRJ. Jika ada item atau ada warna yang kurang pas bisa langsung diperbaiki oleh AI atanpa perlu tak | 1 | 1 | 1 | ya | 1 | 1 |
| 4 | April | PEMBUATAN VIDIO COVER LAGU UNTUK YEL-YEL AKK | Vidio dibuat untuk menunjang performance AKK. Vidio dibuat dengan lagu dan lirik yang sudah disesuaikan dengan lirik AKK Walkin. Hasilnya meraih yel yel AKK ter | 1 | 1 | 1 | ya | 1 | 1 |
| 5 | Mei | PEMBUATAN APLIKASI WALKIN-WEB 2.0 | Apilkasi ini dibuat untuk menggantikan pencatatan keluar dan masuk barang di frozen dan chiller walkin. Aplikasi ini dibuat dengan desain interaktif, dapat menc | 1 | 1 | 1 | ya | 1 | 1 |
| 6 | Mei | TRIAL RTH DENGAN BERBAGAI METODE | Produk BT ditambahkan perlakuan WHC lahu di steam / steam & grill / Boil. Hasilnya menghilangkan proses urai dan meningkatkan susut bobot dari 40% ke 11%. | 1 | 1 | 1 | ya | 1 |  |
| 7 | Juni | PEMBUATAN REKAP TRIAL / RANCOB RTH | Pembuatan rekap untuk memudahkan penulusuran trial dan pembuatan rancangan percobaan trial | 1 | 1 | 1 | ya | 1 | 1 |
| 8 | Juli | PEMBUATAN APLIKASI WEB SPSS | Apilkasi ini dibuat untuk membantu analisis panelis untuk uji deskriptif dan uji hedonik. Aplikasi ini dapat menampilkan semua analisa yang sering digunakan tim | 1 | 1 | 1 | ya | 1 | 1 |
| 9 | Juli |  |  | 1 |  |  | tidak |  |  |
| 10 | Agustus |  |  | 1 |  |  | tidak |  |  |
| 11 | September |  |  | 1 |  |  | tidak |  |  |
| 12 | Oktober |  |  | 1 |  |  | tidak |  |  |
| 13 | November |  |  | 1 |  |  | tidak |  |  |

**2C SLA**

| No | Bulan | Uraian | Std | Actual | Indeks | J | L |
|---|---|---|---|---|---|---|---|
| 1 | Januari | Monitoring Transfer Knowledge oleh ONT dan QA kepada Manager Area dan Wilayah | 1 | 1 | 1 | 1 | 1 |
| 2 | Januari | Pembuatan SI kemasan beras PT Intikemas | 1 | 1 | 1 |  |  |
| 3 | Februari | Update rekap retort tahap 1, 2 dan 3 - Bu Tantri | 1 | 1 | 1 | 1 | 1 |
| 4 | Februari | Pembuatan SI Update Flow Chart Produksi Acar - Perubahan Waktu Mixing | 1 | 1 | 1 |  |  |
| 5 | Februari | Rekap retort nasi dan menu basah | 1 | 1 | 1 |  |  |
| 6 | Maret | Membuat rekap retort - By Bu Tantri | 1 | 1 | 1 | 1 | 1 |
| 7 | Maret | Visit mesin tumis bombay (Fomac) - By PE | 1 | 1 | 1 |  |  |
| 8 | Maret | Monitoring Store - By QA | 1 | 1 | 1 |  |  |
| 9 | Maret | Update timeline MTPP - By Mba Melia | 1 | 1 | 1 |  |  |
| 10 | April | Membuat rekap improvement Yakiniku - By Bu Tantri | 1 | 1 | 1 | 1 | 1 |
| 11 | April | Simulasi training flow process penyajian Ramen untuk Booth Ramen di HB Kota Bintang | 1 | 1 | 1 |  |  |
| 12 | Mei | Membuatkan aplikasi rating presentasi - by Bu Tantri | 1 | 1 | 1 | 1 | 1 |
| 13 | Juni | Membuatakan analisa perbandingan terbaru - by Bu Tantri | 1 | 1 | 1 | 1 | 1 |
| 14 | Juli |  | 1 |  |  |  |  |
| 15 | Agustus |  | 1 |  |  |  |  |
| 16 | September |  | 1 |  |  |  |  |
| 17 | Oktober |  | 1 |  |  |  |  |
| 18 | November |  | 1 |  |  |  |  |

### 8.5 Sheet 3 bagian A (Sistem Compliance): baris tahap

| Bulan project | No | Project | Tahap | Bulan tahap | Std (hari) | Ach | Indeks |
|---|---|---|---|---|---|---|---|
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | a. Briefing PRF & Timeline | Desember | 26 | 26 | 1 |
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | b. Review PRF, Process & Planning | Desember | 26 | 26 | 1 |
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | c. Pemenuhan Bahan Baku & Alat | Desember | 29 | 29 | 1 |
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | d. Trial Produk | Januari | 6 | 6 | 1 |
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | e. Evaluasi Produk | Januari | 9 | 8 | 1 |
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | f. Surat Informasi/LHP/Resume Internal | Januari | 19 | 13 | 1 |
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | g. Serah Terima Dok LHP ke req | Januari | 19 | 13 | 1 |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | a. Briefing PRF & Timeline | Desember | 16 | 16 | 1 |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | b. Review PRF, Process & Planning | Desember | 16 | 16 | 1 |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | c. Pemenuhan Bahan Baku & Alat | Januari | 12 | 12 | 1 |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | d. Trial Produk | Januari | 13 | 13 | 1 |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | e. Evaluasi Produk | Januari | 15 | 14 | 1 |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | f. Surat Informasi/LHP/Resume Internal | Januari | 19 | 19 | 1 |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | g. Serah Terima Dok LHP ke req | Januari | 19 | 19 | 1 |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | a. Briefing PRF & Timeline | Januari | 20 | 20 | 1 |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | b. Review PRF, Process & Planning | Januari | 20 | 20 | 1 |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | c. Pemenuhan Bahan Baku & Alat | Januari | 22 | 22 | 1 |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | d. Trial Produk | Januari | 22 | 22 | 1 |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | e. Evaluasi Produk | Januari | 23 | 23 | 1 |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | f. Surat Informasi/LHP/Resume Internal | Januari | 26 | 26 | 1 |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | g. Serah Terima Dok LHP ke req | Januari | 26 | 26 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | a. Briefing PRF & Timeline | Januari | 12 | 12 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | b. Review PRF, Process & Planning | Januari | 12 | 12 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | c. Pemenuhan Bahan Baku & Alat | Januari | 13 | 13 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | d. Trial Produk | Januari | 14 | 14 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | e. Evaluasi Produk | Januari | 14 | 14 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | f. Benchtop Store | Januari | 14 | 14 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | g. Surat Informasi/LHP/Resume Internal | Januari | 21 | 20 | 1 |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | h. Serah Terima Dok LHP ke req | Januari | 21 | 20 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | a. Briefing PRF & Timeline | Januari | 9 | 9 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | b. Review PRF, Process & Planning | Januari | 9 | 9 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | c. Pemenuhan Bahan Baku & Alat | Januari | 12 | 12 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | d. Trial Produk | Januari | 15 | 15 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | e. Evaluasi Produk | Januari | 27 | 27 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | f. Surat Informasi/LHP/Resume Internal | Februari | 20 | 20 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | g. Serah Terima Dok LHP ke req | Februari | 20 | 20 | 1 |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | a. Briefing PRF & Timeline | Februari | 2 | 2 | 1 |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | b. Review PRF, Process & Planning | Februari | 3 | 3 | 1 |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | c. Pemenuhan Bahan Baku & Alat | Februari | 4 | 4 | 1 |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | d. Trial Produk | Februari | 2 | 2 | 1 |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | e. Evaluasi Produk | Februari | 6 | 6 | 1 |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | f. Surat Informasi/LHP/Resume Internal | Februari | 6 | 6 | 1 |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | g. Serah Terima Dok LHP ke req | Februari | 13 | 13 | 1 |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | a. Briefing PRF & Timeline | Februari | 6 | 6 | 1 |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | b. Review PRF, Process & Planning | Februari | 6 | 6 | 1 |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | c. Pemenuhan Bahan Baku & Alat | Februari | 6 | 6 | 1 |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | d. Trial Produk | Februari | 6 | 6 | 1 |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | e. Evaluasi Produk | Februari | 11 | 11 | 1 |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | f. Surat Informasi/LHP/Resume Internal | Februari | 13 | 13 | 1 |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | g. Serah Terima Dok LHP ke req | Februari | 13 | 20 | 0 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | a. Briefing PRF & Timeline | Februari | 19 | 19 | 1 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | b. Review PRF, Process & Planning | Februari | 19 | 19 | 1 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | c. Pemenuhan Bahan Baku & Alat | Februari | 24 | 24 | 1 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | d. Trial Produk | Februari | 27 | 27 | 1 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | e. Evaluasi Produk | Februari | 27 | 27 | 1 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | f. Benchtop Store | Februari | 27 | 27 | 1 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | g. Surat Informasi/LHP/Resume Internal | Februari | 24 | 24 | 1 |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | h. Serah Terima Dok LHP ke req | Februari | 24 | 24 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | a. Briefing PRF & Timeline | Februari | 9 | 9 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | b. Review PRF, Process & Planning | Februari | 9 | 9 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | c. Pemenuhan Bahan Baku & Alat | Februari | 12 | 12 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | d. Trial Produk | Februari | 13 | 13 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | e. Evaluasi Produk | Februari | 16 | 16 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | f. Benchtop Store | Februari | 18 | 18 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | g. Surat Informasi/LHP/Resume Internal | Februari | 19 | 19 | 1 |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | h. Serah Terima Dok LHP ke req | Februari | 19 | 24 | 0 |
| Maret | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | a. Briefing PRF & Timeline | Maret | 17 | 17 | 1 |
| Maret | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | b. Review PRF, Process & Planning | Maret | 17 | 17 | 1 |
| Maret | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | c. Pemenuhan Bahan Baku & Alat | Maret | 18 | 18 | 1 |
| Maret | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | d. Trial Produk | Maret | 26 | 26 | 1 |
| Maret | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | e. Evaluasi Produk | Maret | 27 | 27 | 1 |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | a. Briefing PRF & Timeline | Maret | 2 | 2 | 1 |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | b. Review PRF, Process & Planning | Maret | 4 | 4 | 1 |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | c. Pemenuhan Bahan Baku & Alat | Maret | 6 | 6 | 1 |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | d. Trial Produk | Maret | 10 | 10 | 1 |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | e. Evaluasi Produk | Maret | 13 | 13 | 1 |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | f. Surat Informasi/LHP/Resume Internal | Maret | 18 | 18 | 1 |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | g. Serah Terima Dok LHP ke req | Maret | 18 | 18 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | a. Briefing PRF & Timeline | Januari | 8 | 8 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | b. Review PRF, Process & Planning | Januari | 8 | 8 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | c. Pemenuhan Bahan Baku & Alat | Maret | 6 | 2026-01-08 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | d. Becnhtop Produksi | Maret | 6 | 2026-01-08 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | e. Trial Produk | April | 3 | 2026-01-20 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | f. Evaluasi Produk | Mei | 22 | 2026-01-20 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | g. Surat Informasi/LHP/Resume Internal | Juni | 2 | 2026-03-11 | 1 |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | h. Serah Terima Dok LHP ke req | Juni | 30 | 2026-03-11 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | a. Briefing PRF & Timeline | Februari | 20 | 20 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | b. Review PRF, Process & Planning | Februari | 20 | 20 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | c. Pemenuhan Bahan Baku & Alat | Februari | 20 | 20 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | d. Trial Produk | Februari | 6 | 6 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | e. Evaluasi Produk | Maret | 4 | 4 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | f. Benchtop Store | Maret | 6 | 5 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | g. Surat Informasi/LHP/Resume Internal | Maret | 6 | 5 | 1 |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | h. Serah Terima Dok LHP ke req | Maret | 6 | 5 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | a. Briefing PRF & Timeline | Februari | 20 | 20 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | b. Review PRF, Process & Planning | Februari | 20 | 20 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | c. Pemenuhan Bahan Baku & Alat | Februari | 20 | 20 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | d. Trial Produk | Februari | 6 | 6 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | e. Evaluasi Produk | Maret | 4 | 4 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | f. Benchtop Store | Maret | 6 | 5 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | g. Surat Informasi/LHP/Resume Internal | Maret | 6 | 5 | 1 |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | h. Serah Terima Dok LHP ke req | Maret | 6 | 5 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | a. Briefing PRF & Timeline | Maret | 13 | 13 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | b. Review PRF, Process & Planning | Maret | 13 | 13 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | c. Pemenuhan Bahan Baku & Alat | Maret | 13 | 13 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | d. Trial Produk | Maret | 13 | 13 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | e. Evaluasi Produk | Maret | 16 | 16 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | f. Benchtop Store | Maret | 16 | 16 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | g. Surat Informasi/LHP/Resume Internal | Maret | 18 | 18 | 1 |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN A | h. Serah Terima Dok LHP ke req | Maret | 18 | 18 | 1 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | a. Briefing PRF & Timeline | Februari | 3 | 3 | 1 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | b. Review PRF, Process & Planning | Februari | 3 | 3 | 1 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | c. Pemenuhan Bahan Baku & Alat | Februari | 3 | 3 | 1 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | d. Becnhtop Produksi | Februari | 27 | 2026-04-07 | 0 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | e. PT | Maret | 6 | 2026-04-09 | 0 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | f. Surat Informasi/LHP/Resume Internal | Maret | 27 | 2026-04-30 | 0 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | g. Serah Terima Dok LHP ke req | Maret | 30 | 2026-04-30 | 0 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | a. Briefing PRF & Timeline | Maret | 10 | 10 | 1 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | b. Review PRF, Process & Planning | Maret | 10 | 10 | 1 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | c. Pemenuhan Bahan Baku & Alat | Maret | 23 | 20 | 1 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | d. Becnhtop Produksi | Maret | 23 | 20 | 1 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | e. PT | Maret | 27 | 24 | 1 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | f. Evaluasi Produk | Maret | 30 | 30 | 1 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | g. Surat Informasi/LHP/Resume Internal | April | 10 | 10 | 1 |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | h. Serah Terima Dok LHP ke req | April | 10 | 10 | 1 |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | a. Briefing PRF & Timeline | Maret | 16 | 16 | 1 |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | b. Review PRF, Process & Planning | Maret | 16 | 16 | 1 |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | c. Pemenuhan Bahan Baku & Alat | Maret | 25 | 25 | 1 |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | d. Trial Produk | Maret | 27 | 2026-04-06 | 0 |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | e. Evaluasi Produk | Maret | 27 | 2026-04-06 | 0 |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | f. Surat Informasi/LHP/Resume Internal | Maret | 31 | 2026-04-17 | 0 |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | g. Serah Terima Dok LHP ke req | Maret | 13 | 2026-04-17 | 0 |
| April | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | a. Briefing PRF & Timeline | Maret | 18 | 18 | 1 |
| April | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | b. Review PRF, Process & Planning | Maret | 18 | 18 | 1 |
| April | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | c. Pemenuhan Bahan Baku & Alat | Maret | 25 | 25 | 1 |
| April | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | d. Trial Produk | Maret | 30 | 25-30 | 1 |
| April | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | g. Surat Informasi/LHP/Resume Internal | April | 10 | 10 | 1 |
| April | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | h. Serah Terima Dok LHP ke req | April | 10 | 10 | 1 |
| April | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | a. Briefing PRF & Timeline | April | 14 | 14 | 1 |
| April | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | b. Review PRF, Process & Planning | April | 16 | 16 | 1 |
| April | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | d. Trial Produk | April | 24 | 28 | 0 |
| April | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | f. Benchtop Store | April | 24 | 28 | 0 |
| April | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | g. Surat Informasi/LHP/Resume Internal | April | 30 | 30 | 1 |
| April | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | h. Serah Terima Dok LHP ke req | April | 30 | 30 | 1 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | a. Briefing PRF & Timeline | Maret | 13 | 13 | 1 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | b. Review PRF, Process & Planning | Maret | 16 | 16 | 1 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | c. Pemenuhan Bahan Baku & Alat | Maret | 16 | 16 | 1 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | d. benchtop produksi | Maret | 13 | 13 | 1 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | e. PT | Maret | 16 | 16 | 1 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | e. Evaluasi Produk | Maret | 31 | 31 | 1 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | g. Surat Informasi/LHP/Resume Internal | April | 10 | 17 | 0 |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENS | h. Serah Terima Dok LHP ke req | April | 10 | 17 | 0 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | a. Briefing PRF & Timeline | Maret | 13 | 13 | 1 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | b. Review PRF, Process & Planning | Maret | 16 | 16 | 1 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | c. Pemenuhan Bahan Baku & Alat | Maret | 16 | 16 | 1 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | d. benchtop produksi | Maret | 13 | 13 | 1 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | e. PT | Maret | 16 | 16 | 1 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | e. Evaluasi Produk | Maret | 31 | 31 | 1 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | g. Surat Informasi/LHP/Resume Internal | April | 10 | 17 | 0 |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 2 | h. Serah Terima Dok LHP ke req | April | 10 | 17 | 0 |
| April | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | a. Briefing PRF & Timeline | April | 6 | 6 | 1 |
| April | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | b. Review PRF, Process & Planning | April | 6 | 6 | 1 |
| April | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | c. Pemenuhan Bahan Baku & Alat | April | 8 | 8 | 1 |
| April | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | d. Benchtop Store | April | 14 | 14 | 1 |
| April | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | g. Surat Informasi/LHP/Resume Internal | April | 17 | 17 | 1 |
| April | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | f. Serah Terima Dok Mutu ke QA | April | 17 | 17 | 1 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED B | a. Briefing PRF & Timeline | Maret | 10 | 10 | 1 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED B | b. Review PRF, Process & Planning | Maret | 10 | 10 | 1 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED B | c. Pemenuhan Bahan Baku & Alat | Maret | 11 | 10 | 1 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED B | d. Trial Produk | Maret | 13 | 12 dan 13 | 1 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED B | e. Evaluasi Produk | Mei | 8 | 2026-04-08 | 1 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED B | f. Surat Informasi/LHP/Resume Internal | Mei | 29 | 13-19 | 1 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. RM BOILED B | g. Serah Terima Dok LHP ke req | Mei | 29 | 13-19 | 1 |
| Mei | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | a. Briefing PRF & Timeline | Mei | 27 | 27 | 1 |
| Mei | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | b. Review PRF, Process & Planning | Mei | 27 | 27 | 1 |
| Mei | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | d. Trial Produk | Mei | 29 | 28 | 1 |
| Mei | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | f. Benchtop Store | Mei | 29 | 28 | 1 |
| Mei | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | g. Surat Informasi/LHP/Resume Internal | Juni | 2 | 2026-06-29 | 1 |
| Mei | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | h. Serah Terima Dok LHP ke req | Juni | 2 | 2026-06-29 | 1 |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | a. Briefing PRF & Timeline | Mei | 4 | 4 | 1 |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | b. Review PRF, Process & Planning | Mei | 5 | 5 | 1 |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | c. Pemenuhan Bahan Baku & Alat | Mei | 8 | 8 | 1 |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | d. Evaluasi | Mei | 22 | 22 | 1 |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | e. Benchtop Store | Mei | 22 | 22 | 1 |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | f. Surat Informasi/LHP/Resume Internal | Juni | 5 | 5 | 1 |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | g. Serah Terima Dok LHP ke req | Juni | 5 | 5 | 1 |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | a. Briefing PRF & Timeline | Mei | 4 | 4 | 1 |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | b. Review PRF, Process & Planning | Mei | 4 | 4 | 1 |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | c. Pemenuhan Bahan Baku & Alat | Mei | 8 | 8 | 1 |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | d. Becnhtop Produksi | Mei | 13 | 6 | 1 |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | f. Evaluasi Produk | Mei | 29 | 29 | 1 |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | g. Surat Informasi/LHP/Resume Internal | Juni | 12 | 12 | 1 |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | h. Serah Terima Dok LHP ke req | Juni | 12 | 12 | 1 |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | a. Briefing PRF & Timeline | Mei | 19 | 19 | 1 |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | b. Review PRF, Process & Planning | Mei | 19 | 19 | 1 |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | c. Pemenuhan Bahan Baku & Alat | Mei | 19 | 19 | 1 |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | d. Trial Produk | Juni | 2 | 2-9 | 1 |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | e. Evaluasi Produk | Juni | 12 | 12 | 1 |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | f. Surat Informasi/LHP/Resume Internal | Juni | 30 | 30 | 1 |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | g. Serah Terima Dok LHP ke req | Juni | 30 | 30 | 1 |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | a. Briefing PRF & Timeline | Juni | 15 | 15 | 1 |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | b. Review PRF, Process & Planning | Juni | 15 | 15 | 1 |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | c. Pemenuhan Bahan Baku & Alat | Juni | 19 | 19 | 1 |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | d. Trial Produk | Juni | 19 | 19 | 1 |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | f. Evaluasi Produk | Juni | 21 | 21 | 1 |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | g. Surat Informasi/LHP/Resume Internal | Juni | 26 | 22 | 1 |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | h. Serah Terima Dok LHP ke req | Juni | 26 | 22 | 1 |
| Juni | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | a. Briefing PRF & Timeline | Mei | 26 | 26 | 1 |
| Juni | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | b. Review PRF, Process & Planning | Mei | 26 | 26 | 1 |
| Juni | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | d. Trial Produk | Mei | 29 | 29 | 1 |
| Juni | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | f. Evaluasi Produk | Juni | 4 | 4 | 1 |
| Juni | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | g. Surat Informasi/LHP/Resume Internal | Juni | 5 | 9 | 0 |
| Juni | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | h. Serah Terima Dok LHP ke req | Juni | 5 | 9 | 0 |
| Juni | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | a. Briefing PRF & Timeline | Mei | 26 | 26 | 1 |
| Juni | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | b. Review PRF, Process & Planning | Mei | 26 | 26 | 1 |
| Juni | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | d. Trial Produk | Mei | 29 | 29 | 1 |
| Juni | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | f. Evaluasi Produk | Juni | 4 | 4 | 1 |
| Juni | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | g. Surat Informasi/LHP/Resume Internal | Juni | 5 | 9 | 0 |
| Juni | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | h. Serah Terima Dok LHP ke req | Juni | 5 | 9 | 0 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | a. Briefing PRF & Timeline | Juni | 16 | 16 | 1 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | b. Review PRF, Process & Planning | Juni | 16 | 16 | 1 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | c. Benchtop Produksi | Juni | 17 | 17 | 1 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | d. PT | Juni | 25 | 25 | 1 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | e. Evaluasi Produk | Juni | 29 | 29 | 1 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | f. Surat Informasi/LHP/Resume Internal | Juli | 10 | 6 | 1 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | g. Serah Terima Dok LHP ke req | Juli | 10 | 6 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | a. Briefing PRF & Timeline | Juli | 2 | 2 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | b. Review PRF, Process & Planning | Juli | 2 | 2 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | c. Pemenuhan Bahan Baku & Alat | Juli | 3 | 3 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | d. Trial Produk | Juli | 3 | 3 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | e. Benchtop Produksi | Juli | 3 | 3 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | f. Evaluasi Produk | Juli | 7 | 7 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | g. Surat Informasi/LHP/Resume Internal | Juli | 10 | 7 | 1 |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | h. Serah Terima Dok LHP ke req | Juli | 10 | 7 | 1 |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | a. Briefing PRF & Timeline | Juli | 17 | 17 | 1 |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | b. Review PRF, Process & Planning | Juli | 17 | 17 | 1 |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | c. Pemenuhan Bahan Baku & Alat | Juli | 21 | 21 | 1 |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | d. Trial Produk | Juli | 21 | 21 | 1 |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | e. Evaluasi Produk | Juli | 21 | 21 | 1 |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | f. Surat Informasi/LHP/Resume Internal | Juli | 24 | 24 | 1 |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | g. Serah Terima Dok LHP ke req | Juli | 24 | 24 | 1 |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | a. Briefing PRF & Timeline | Juli | 17 | 17 | 1 |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | b. Review PRF, Process & Planning | Juli | 17 | 17 | 1 |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | c. Pemenuhan Bahan Baku & Alat | Juli | 21 | 21 | 1 |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | d. Trial Produk | Juli | 21 | 21 | 1 |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | e. Evaluasi Produk | Juli | 21 | 21 | 1 |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | f. Surat Informasi/LHP/Resume Internal | Juli | 24 | 24 | 1 |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | g. Serah Terima Dok LHP ke req | Juli | 24 | 24 | 1 |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXT | a. Briefing PRF & Timeline | Juli | 20 | 20 | 1 |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXT | b. Review PRF, Process & Planning | Juli | 20 | 20 | 1 |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXT | c. Benchtop Produksi | Juli | 22 | 22 | 1 |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXT | d. PT | Juli | 24 | 24 | 1 |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXT | e. Evaluasi Produk | Juli | 28 | 28 | 1 |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXT | f. Surat Informasi/LHP/Resume Internal | Juli | 31 | 31 | 1 |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXT | g. Serah Terima Dok LHP ke req | Juli | 31 | 31 | 1 |
| Juli | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | a. Briefing PRF & Timeline | Februari | 10 | 10 | 1 |
| Juli | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | b. Review PRF, Process & Planning | Februari | 10 | 10 | 1 |
| Juli | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | c. Pemenuhan Bahan Baku & Alat | Maret | 6 | 6 | 1 |
| Juli | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | d. Surat Informasi/LHP/Resume Internal | Juni | 2 | 2 | 1 |
| Juli | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | e. Serah Terima Dok LHP ke req | Juli | 31 | 31 | 1 |
| Agustus | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MEN | a. Briefing PRF & Timeline | Juni | 5 | 5 | 1 |
| Agustus | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MEN | b. Review PRF, Process & Planning | Juni | 5 | 5 | 1 |
| Agustus | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MEN | c. Evaluasi Produk | Juli | 29 | 29 | 1 |
| Agustus | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MEN | d. Surat Informasi/LHP/Resume Internal | Agustus | 7 | 11 | 0 |
| Agustus | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MEN | e. Serah Terima Dok LHP ke req | Agustus | 7 | 10 | 0 |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | a. Briefing PRF & Timeline | Juli | 24 | 24 | 1 |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | b. Review PRF, Process & Planning | Juli | 24 | 24 | 1 |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | c. Pemenuhan Bahan Baku & Alat | Agustus | 3 | 3 | 1 |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | d. Trial Produk | Agustus | 4 | 4 | 1 |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | e. Evaluasi Produk | Agustus | 5 | 5 | 1 |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | f. Surat Informasi/LHP/Resume Internal | Agustus | 7 | 13 | 0 |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | g. Serah Terima Dok LHP ke req | Agustus | 7 | 13 | 0 |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | a. Briefing PRF & Timeline | Agustus | 3 | 3 | 1 |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | b. Review PRF, Process & Planning | Agustus | 4 | 4 | 1 |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | c. Pemenuhan Bahan Baku & Alat | Agustus | 7 | 7 | 1 |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | d. Trial Produk | Agustus | 7 | 7 | 1 |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | e. Evaluasi Produk | Agustus | 10 | 10 | 1 |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | f. Surat Informasi/LHP/Resume Internal | Agustus | 12 | 13 | 0 |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | g. Serah Terima Dok LHP ke req | Agustus | 12 | 13 | 0 |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | a. Briefing PRF & Timeline | Agustus | 3 | 3 | 1 |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | b. Review PRF, Process & Planning | Agustus | 4 | 4 | 1 |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | c. Pemenuhan Bahan Baku & Alat | Agustus | 7 | 7 | 1 |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | d. Trial Produk | Agustus | 7 | 7 | 1 |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | e. Evaluasi Produk | Agustus | 10 | 10 | 1 |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | f. Surat Informasi/LHP/Resume Internal | Agustus | 12 | 13 | 0 |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | g. Serah Terima Dok LHP ke req | Agustus | 12 | 13 | 0 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | a. Briefing PRF & Timeline | Agustus | 21 | 21 | 1 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | b. Review PRF, Process & Planning | Agustus | 25 | 25 | 1 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | c. Pemenuhan Bahan Baku & Alat | Agustus | 28 | 28 | 1 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | d. Trial Produk | Agustus | 28 | 28 | 1 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | e. Evaluasi Produk | September | 3 | 3 | 1 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | f. Surat Informasi/LHP/Resume Internal | September | 9 | 4 | 1 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | g. Serah Terima Dok LHP ke req | September | 9 | 4 | 1 |
| September | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected | a. Briefing PRF & Timeline | Januari | 20 | 20 | 1 |
| September | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected | b. Review PRF, Process & Planning | Januari | 21 | 21 | 1 |
| September | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected | c. Pemenuhan Bahan Baku & Alat | Januari | 22 | 22 | 1 |
| September | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected | d. Trial Produk | Januari | 23 | 23 | 1 |
| September | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected | e. Surat Informasi/LHP/Resume Internal | September | 18 | 18 | 1 |
| September | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected | f. Serah Terima Dok LHP ke req | Juli | 31 | 2026-09-18 | 0 |
| September | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected | a. Briefing PRF & Timeline | Januari | 20 | 20 | 1 |
| September | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected | b. Review PRF, Process & Planning | Januari | 21 | 21 | 1 |
| September | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected | c. Pemenuhan Bahan Baku & Alat | Januari | 22 | 22 | 1 |
| September | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected | d. Trial Produk | Januari | 23 | 23 | 1 |
| September | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected | e. Surat Informasi/LHP/Resume Internal | September | 18 | 18 | 1 |
| September | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected | f. Serah Terima Dok LHP ke req | Juli | 31 | 2026-09-18 | 0 |
| September | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expecte | a. Briefing PRF & Timeline | Januari | 20 | 20 | 1 |
| September | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expecte | b. Review PRF, Process & Planning | Januari | 21 | 21 | 1 |
| September | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expecte | c. Pemenuhan Bahan Baku & Alat | Januari | 22 | 22 | 1 |
| September | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expecte | d. Trial Produk | Januari | 23 | 23 | 1 |
| September | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expecte | e. Surat Informasi/LHP/Resume Internal | September | 18 | 18 | 1 |
| September | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expecte | f. Serah Terima Dok LHP ke req | Juli | 31 | 2026-09-18 | 0 |
| September | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expect | a. Briefing PRF & Timeline | Januari | 20 | 20 | 1 |
| September | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expect | b. Review PRF, Process & Planning | Januari | 21 | 21 | 1 |
| September | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expect | c. Pemenuhan Bahan Baku & Alat | Januari | 22 | 22 | 1 |
| September | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expect | d. Trial Produk | Januari | 23 | 23 | 1 |
| September | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expect | e. Surat Informasi/LHP/Resume Internal | September | 18 | 18 | 1 |
| September | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expect | f. Serah Terima Dok LHP ke req | Juli | 31 | 2026-09-18 | 0 |
| September | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expecte | a. Briefing PRF & Timeline | Januari | 20 | 20 | 1 |
| September | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expecte | b. Review PRF, Process & Planning | Januari | 21 | 21 | 1 |
| September | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expecte | c. Pemenuhan Bahan Baku & Alat | Januari | 22 | 22 | 1 |
| September | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expecte | d. Trial Produk | Januari | 23 | 23 | 1 |
| September | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expecte | e. Surat Informasi/LHP/Resume Internal | September | 18 | 18 | 1 |
| September | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expecte | f. Serah Terima Dok LHP ke req | Juli | 31 | 2026-09-18 | 0 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | a. Briefing PRF & Timeline | September | 21 | 21 | 1 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | b. Review PRF, Process & Planning | September | 21 | 21 | 1 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | c. Pemenuhan Bahan Baku & Alat | September | 21 | 21 | 1 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | d. Benchtop Produksi | September | 21 | 21 | 1 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | e. PT | September | 30 | 30 | 1 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | f. Evaluasi Produk | Oktober | 15 | 15 | 1 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | g. Surat Informasi/LHP/Resume Internal | Oktober | 30 | 5 | 1 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | h. Serah Terima Dok LHP ke req | Oktober | 30 | 5 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | a. Briefing PRF & Timeline | Juli | 29 | 29 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | b. Review PRF, Process & Planning | Agustus | 4 | 4 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | c. Pemenuhan Bahan Baku & Alat | Agustus | 25 | 25 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | d. PT | Agustus | 25 | 25 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | e. Evaluasi Produk | September | 30 | 30 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | f. Benchtop Store | Agustus | 31 | 31 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | g. Surat Informasi/LHP/Resume Internal | Oktober | 9 | 5 | 1 |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | h. Serah Terima Dok LHP ke req | Oktober | 9 | 5 | 1 |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN | a. Briefing PRF & Timeline | September | 7 | 7 | 1 |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN | b. Review PRF, Process & Planning | September | 7 | 7 | 1 |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN | c. Pemenuhan Bahan Baku & Alat | September | 11 | 11 | 1 |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN | d. Trial Produk | September | 11 | 11 | 1 |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN | e. Evaluasi Produk | September | 15 | 15 | 1 |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN | f. Surat Informasi/LHP/Resume Internal | Oktober | 6 | 7 | 0 |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN | g. Serah Terima Dok LHP ke req | Oktober | 9 | 7 | 1 |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA | a. Briefing PRF & Timeline | Oktober | 5 | 5 | 1 |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA | b. Review PRF, Process & Planning | Oktober | 5 | 5 | 1 |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA | c. Pemenuhan Bahan Baku & Alat | Oktober | 9 | 9 | 1 |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA | d. Trial Produk | Oktober | 9 | 9 | 1 |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA | e. Evaluasi Produk | Oktober | 14 | 14 | 1 |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA | f. Surat Informasi/LHP/Resume Internal | Oktober | 16 | 21 | 0 |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA | g. Serah Terima Dok LHP ke req | Oktober | 16 | 22 | 0 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | a. Briefing PRF & Timeline | Oktober | 8 | 8 | 1 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | b. Review PRF, Process & Planning | Oktober | 8 | 8 | 1 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | c. Pemenuhan Bahan Baku & Alat | Oktober | 9 | 9 | 1 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | d. Trial Produk | Oktober | 9 | 9 | 1 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | e. Evaluasi Produk | Oktober | 15 | 15 | 1 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | f. Surat Informasi/LHP/Resume Internal | Oktober | 23 | 2026-11-06 | 0 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | g. Serah Terima Dok LHP ke req | Oktober | 23 | 2026-11-06 | 0 |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | a. Briefing PRF & Timeline | November | 2 | 2 | 1 |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | b. Review PRF, Process & Planning | November | 2 | 2 | 1 |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | c. Pemenuhan Bahan Baku & Alat | November | 9 | 9 | 1 |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | d. Trial Produk | November | 11 | 11 | 1 |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | e. Evaluasi Produk | November | 11 | 11 | 1 |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | f. Surat Informasi/LHP/Resume Internal | November | 13 | 12 | 1 |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | g. Serah Terima Dok LHP ke req | November | 13 | 12 | 1 |

Rata-rata per project (kolom J) dan kumulatif bulanan (L, pada project terakhir tiap bulan):

| Bulan project | No | Project | J project | L bulan |
|---|---|---|---|---|
| Januari | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | 1 |  |
| Januari | 2 | ALTERNATIF PAPERBOWL 600ML | 1 |  |
| Januari | 3 | ALTERNATIF SEDOTAN KONYAKU | 1 |  |
| Januari | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | 1 | 1 |
| Februari | 1 | SUPPORT PROJECT QUALITY | 1 |  |
| Februari | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | 1 |  |
| Februari | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | 0.8571 |  |
| Februari | 4 | PAN HARD ANODIZED MAXIM size 36 cm | 1 |  |
| Februari | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | 0.875 | 0.9702 |
| Maret | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | 1 |  |
| Maret | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | 1 |  |
| Maret | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | 1 |  |
| Maret | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE | 1 |  |
| Maret | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 | 1 |  |
| Maret | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK P | 1 | 0.9821 |
| April | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | 0.4286 |  |
| April | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | 1 |  |
| April | 3 | PAN HARD ANODIZED MAXIM size 32 cm | 0.4286 |  |
| April | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | 1 |  |
| April | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | 0.6667 |  |
| April | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE | 0.75 |  |
| April | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 | 0.75 |  |
| April | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | 1 | 0.9024 |
| Mei | 1 | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. R | 1 |  |
| Mei | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | 1 |  |
| Juni | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | 1 |  |
| Juni | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | 1 |  |
| Juni | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | 1 |  |
| Juni | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | 1 |  |
| Juni | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | 0.6667 |  |
| Juni | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | 0.6667 | 0.9061 |
| Juli | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN P | 1 |  |
| Juli | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | 1 |  |
| Juli | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDL | 1 |  |
| Juli | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HAND | 1 |  |
| Juli | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN P | 1 |  |
| Juli | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | 1 | 0.9213 |
| Agustus | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PIL | 0.6 |  |
| Agustus | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - | 0.7143 |  |
| Agustus | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | 0.7143 |  |
| Agustus | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | 0.7143 | 0.8983 |
| September | 1 | PAN COATING CERAMIC SIZE 26 CM | 1 |  |
| September | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - | 0.8333 |  |
| September | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - | 0.8333 |  |
| September | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 | 0.8333 |  |
| September | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap | 0.8333 |  |
| September | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 | 0.8333 | 0.8936 |
| Oktober | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | 1 |  |
| Oktober | 2 | ULTRASONIC TOOLS KIT - PT DJT | 1 |  |
| Oktober | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1 | 0.8571 |  |
| Oktober | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APL | 0.7143 | 0.8935 |
| November | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | 0.7143 |  |
| November | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | 1 | 0.8922 |

### 8.6 Sheet 3 bagian B dan C

**3B Report Accuracy**

| No | Bulan | Project | Dokumen | Std | Revisi | Indeks |
|---|---|---|---|---|---|---|
| 1 | Januari | PAN HARD ANODIZED MAXIM - SIZE 26 CM | LHP | <2 revisi | 1 | 1 |
| 2 | Januari | ALTERNATIF PAPERBOWL 600ML | LHP | <2 revisi | 1 | 1 |
| 3 | Januari | ALTERNATIF SEDOTAN KONYAKU | LHP | <2 revisi | 1 | 1 |
| 4 | Januari | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | LHP | <2 revisi | 1 | 1 |
| 1 | Februari | SUPPORT PROJECT QUALITY | LHP | <2 revisi | 1 | 1 |
| 2 | Februari | TRIAL KEMASAN KECIL SAUCE TERIYAKI | LHP | <2 revisi | 1 | 1 |
| 3 | Februari | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | LHP | <2 revisi | 1 | 1 |
| 4 | Februari | PAN HARD ANODIZED MAXIM size 36 cm | LHP | <2 revisi | 1 | 1 |
| 5 | Februari | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | LHP | <2 revisi | 1 | 1 |
| 1 | Maret | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | Rancangan Mutu | <2 revisi | 1 | 1 |
| 2 | Maret | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | LHP | <2 revisi | 1 | 1 |
| 3 | Maret | STUDY/RESEARCH - BROTH EXTRACT MACHINE | LHP | <2 revisi | 1 | 1 |
| 4 | Maret | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE | LHP | <2 revisi | 1 | 1 |
| 5 | Maret | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 | LHP | <2 revisi | 1 | 1 |
| 6 | Maret | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK P | LHP | <2 revisi | 1 | 1 |
| 1 | April | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | LHP | <2 revisi | 1 | 1 |
| 2 | April | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | LHP | <2 revisi | 1 | 1 |
| 3 | April | PAN HARD ANODIZED MAXIM size 32 cm | LHP | <2 revisi | 1 | 1 |
| 4 | April | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | IK | <2 revisi | 1 | 1 |
| 5 | April | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | LHP | <2 revisi | 1 | 1 |
| 6 | April | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE | LHP | <2 revisi | 1 | 1 |
| 7 | April | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 | LHP | <2 revisi | 1 | 1 |
| 8 |  | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | Rancangan Mutu Gerobak Ramen Spicy Ramen | <2 revisi | 2 | 1 |
| 8 | April | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | Rancangan Mutu Gerobak Ramen Hokkaido Miso Ramen | <2 revisi | 2 | 1 |
| 1 | Mei | IMPROVEMENT MENU TERIYAKI — 1. GLAZING SAUCE TERIYAKI — 2. R | LHP | <2 revisi | 1 | 1 |
| 2 | Mei | ALTERNATIF SUMPIT EXISTING PT KARUNIA | LHP | <2 revisi | 2 | 1 |
| 1 | Juni | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | LHP | <2 revisi | 1 | 1 |
| 2 | Juni | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | LHP | <2 revisi | 1 | 1 |
| 3 | Juni | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | LHP Panel Test | <2 revisi | 1 | 1 |
| 4 | Juni | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | LHP | <2 revisi | 1 | 1 |
| 5 | Juni | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | LHP | <2 revisi | 1 | 1 |
| 6 | Juni | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | LHP | <2 revisi | 1 | 1 |
| 1 | Juli | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN P | LHP | <2 revisi |  |  |
| 2 | Juli | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | LHP | <2 revisi |  |  |
| 3 | Juli | ALT PISAU 19 CM — CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HAN | LHP | <2 revisi |  |  |
| 4 | Juli | ALT PISAU 22 CM — CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HA | LHP | <2 revisi |  |  |
| 5 | Juli | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN P | LHP | <2 revisi |  |  |
| 6 | Juli | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | LHP | <2 revisi |  |  |
| 1 | Agustus | PILOT STORE PAN HARD ANODIZED DI 5 STORE — TAHAP 2 (EXTEND P | LHP | <2 revisi |  |  |
| 2 | Agustus | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - | LHP | <2 revisi |  |  |
| 3 | Agustus | OUTER BOX PREMIUM - PT POLA PAPERINDO | LHP | <2 revisi |  |  |
| 4 | Agustus | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | LHP | <2 revisi |  |  |
| 1 | September | PAN COATING CERAMIC SIZE 26 CM | LHP | <2 revisi |  |  |
| 2 | September | LAB TRIAL INISIASI RETORT — YAKIMESHI FINISH PRODUCT — tahap | LHP | <2 revisi |  |  |
| 3 | September | LAB TRIAL INISIASI RETORT — NASI UDUK FINISH PRODUCT — tahap | LHP | <2 revisi |  |  |
| 4 | September | LAB TRIAL INISIASI RETORT — NASI KUNING FINISH PRODUCT — tah | LHP | <2 revisi |  |  |
| 5 | September | LAB TRIAL INISIASI RETORT — KETCHUP RICE FINISH PRODUCT — ta | LHP | <2 revisi |  |  |
| 6 | September | LAB TRIAL INISIASI RETORT — GARLIC RICE FINISH PRODUCT — tah | LHP | <2 revisi |  |  |
| 1 | Oktober | MESIN DEFROST SKALA PRODUKSI — COMISSIONING TRIAL | LHP | <2 revisi |  |  |
| 2 | Oktober | ULTRASONIC TOOLS KIT - PT DJT | LHP | <2 revisi |  |  |
| 3 | Oktober | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1 | LHP | <2 revisi |  |  |
| 4 | Oktober | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APL | LHP | <2 revisi |  |  |
| 1 | November | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | LHP | <2 revisi |  |  |
| 2 | November | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | LHP | <2 revisi |  |  |

**3C Documentation & Filling**

| No | Uraian | Periode | Std | Actual | %-Ach | Indeks | J | K | L |
|---|---|---|---|---|---|---|---|---|---|
| 1 | AUDIT DOKUMEN - PERIODE JANUARI - MARET | JAN - MAR | 1 | 1 | 100% | 1 | 1 | 1 | 100% |
| 2 | AUDIT DOKUMEN - PERIODE APRIL - JUNI | APR - JUNI | 1 | 1 | 100% | 1 | 1 | 1 | 100% |
| 3 | AUDIT DOKUMEN - PERIODE JULI - SEPTEMBER | JUL - SEP | 1 |  |  |  |  |  |  |
| 4 | AUDIT DOKUMEN - PERIODE OKTOBER - DESEMBER | OKT - DES | 1 |  |  |  |  |  |  |

### 8.7 Cost Trial

Ringkasan bulanan (`I13:J24`):

| Bulan | Total (Rp) | Rumus |
|---|---|---|
| Januari | 92185 | =F46 |
| Februari | 0 | =F74 |
| Maret | 237500 | =F114 |
| April | 0 | =F159 |
| Mei | 88910 | =F178 |
| Juni | 0 | =F214 |
| Juli | 0 | =F254 |
| Agustus | 0 | =F283 |
| September | 0 | =F324 |
| Oktober | 0 | =F353 |
| November | 0 | =F370 |

Blok bulan, jumlah project, dan total per project:

| Bulan | Jumlah project | Jumlah baris bahan | Total bulan (Rp) | Rumus total bulan |
|---|---|---|---|---|
| JANUARI | 7 | 13 | 92185 | =SUM(F11,F16,F22,F28,F33,F38,F44) |
| FEBRUARI | 4 | 7 | 0 | =SUM(F53,F58,F66,F71) |
| MARET | 6 | 12 | 237500 | =SUM(F91,F96,F101,F106,F83,F112) |
| APRIL | 7 | 13 | 0 | =SUM(F126,F134,F142,F147,F121,F152,F157) |
| MEI | 2 | 6 | 88910 | =SUM(F169,F176) |
| JUNI | 6 | 9 | 0 | =SUM(F185,F212,F197,F207) |
| JULI | 6 | 12 | 0 | =SUM(F222,F228,F234,F240,F246,F252) |
| AGUSTUS | 4 | 8 | 0 | =SUM(F263,F269,F275,F281) |
| SEPTEMBER | 6 | 12 | 0 | =SUM(F292,F298,F304,F310,F316,F322) |
| OKTOBER | 4 | 8 | 0 | =SUM(F333,F339,F345,F351) |
| NOVEMBER | 2 | 4 | 0 | =SUM(F362,F368) |

Daftar project per bulan (total per project dari baris `Total`; Jul–Nov menunggu isian manual):

| Bulan | No | Project | Baris bahan | Total (Rp) | Rumus total |
|---|---|---|---|---|---|
| JANUARI | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | 4 | 0 | =SUM(F7:F9) |
| JANUARI | 2 | ALTERNATIF PAPERBOWL 600ML | 1 | 0 | =SUM(F15:F15) |
| JANUARI | 3 | ALTERNATIF SEDOTAN KONYAKU | 2 | 53185 | =SUM(F20:F20) |
| JANUARI | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | 2 | 0 | =SUM(F26:F27) |
| JANUARI | 5 | SLA - SI Kemasan Beras PT Intikemas | 1 | 0 | =SUM(F32:F32) |
| JANUARI | 6 | SLA - MONITORING TARANSFER KNOWLEDGE ONT DAN QA KEPADA MANAGER AREA/WILAYAH | 1 | 24000 | =SUM(F37:F37) |
| JANUARI | 7 | TRIAL RETORT NASI KUNING DAN NASI UDUK | 2 | 15000 | =SUM(F42:F43) |
| FEBRUARI | 1 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | 1 | 0 | =SUM(F52:F52) |
| FEBRUARI | 2 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | 1 | 0 | =SUM(F57:F57) |
| FEBRUARI | 3 | PAN HARD ANODIZED MAXIM - SIZE 36 CM | 4 | 0 | =SUM(F62:F64) |
| FEBRUARI | 4 | ALTERNATIF PAPERBOWL 600ML | 1 | 0 | =SUM(F70:F70) |
| MARET | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | 3 | 237500 | 237500 |
| MARET | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | 4 | 0 | =SUM(F87:F87) |
| MARET | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | 1 | 0 | =SUM(F95:F95) |
| MARET | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 | 1 | 0 | =SUM(F100:F100) |
| MARET | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM | 1 | 0 | =SUM(F105:F105) |
| MARET | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE A | 2 | 0 | =SUM(F110:F110) |
| APRIL | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | 1 | 0 | =SUM(F120:F120) |
| APRIL | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | 1 | 0 | =SUM(F125:F125) |
| APRIL | 3 | PAN HARD ANODIZED MAXIM size 32 cm | 4 | 0 | =SUM(F130:F132) |
| APRIL | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | 4 | 0 | =SUM(F138:F138) |
| APRIL | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | 1 | 0 | =SUM(F146:F146) |
| APRIL | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 | 1 | 0 | =SUM(F151:F151) |
| APRIL | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM | 1 | 0 | =SUM(F156:F156) |
| MEI | 1 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | 3 | 88910 | 88910 |
| MEI | 2 | IMPROVEMENT MENU TERIYAKI | 3 | 0 | =SUM(F173:F173) |
| JUNI | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | 1 |  |  |
| JUNI | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | 2 |  |  |
| JUNI | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | 3 | 0 | =SUM(F194:F194) |
| JUNI | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | 1 | 0 | =SUM(F201:F201) |
| JUNI | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | 1 | 0 | =SUM(F206:F206) |
| JUNI | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | 1 | 0 | =SUM(F211:F211) |
| JULI | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | 2 | 0 | =SUM(F220:F221) |
| JULI | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | 2 | 0 | =SUM(F226:F227) |
| JULI | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | 2 | 0 | =SUM(F232:F233) |
| JULI | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | 2 | 0 | =SUM(F238:F239) |
| JULI | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXTEND PROCES | 2 | 0 | =SUM(F244:F245) |
| JULI | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | 2 | 0 | =SUM(F250:F251) |
| AGUSTUS | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BUL | 2 | 0 | =SUM(F261:F262) |
| AGUSTUS | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | 2 | 0 | =SUM(F267:F268) |
| AGUSTUS | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | 2 | 0 | =SUM(F273:F274) |
| AGUSTUS | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | 2 | 0 | =SUM(F279:F280) |
| SEPTEMBER | 1 | PAN COATING CERAMIC SIZE 26 CM | 2 | 0 | =SUM(F290:F291) |
| SEPTEMBER | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected shelflife | 2 | 0 | =SUM(F296:F297) |
| SEPTEMBER | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected shelflife | 2 | 0 | =SUM(F302:F303) |
| SEPTEMBER | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expected shelflif | 2 | 0 | =SUM(F308:F309) |
| SEPTEMBER | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expected shelfli | 2 | 0 | =SUM(F314:F315) |
| SEPTEMBER | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expected shelflif | 2 | 0 | =SUM(F320:F321) |
| OKTOBER | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | 2 | 0 | =SUM(F331:F332) |
| OKTOBER | 2 | ULTRASONIC TOOLS KIT - PT DJT | 2 | 0 | =SUM(F337:F338) |
| OKTOBER | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA C | 2 | 0 | =SUM(F343:F344) |
| OKTOBER | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | 2 | 0 | =SUM(F349:F350) |
| NOVEMBER | 1 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | 2 | 0 | =SUM(F360:F361) |
| NOVEMBER | 2 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | 2 | 0 | =SUM(F366:F367) |

### 8.8 Hasil di sheet Sr Staff

| Indikator | Bulan | Actual | % Ach | Value |
|---|---|---|---|---|
| 1A | Januari | 100% | 100% | 12 |
| 1A | Februari | 80% | 80% | 9.6 |
| 1A | Maret | 86.7% | 86.7% | 10.4 |
| 1A | April | 77.5% | 77.5% | 9.3 |
| 1A | Mei | 82% | 82% | 9.84 |
| 1A | Juni | 79.4% | 79.4% | 9.53 |
| 1A | Juli | 82.4% | 82.4% | 9.89 |
| 1A | Agustus | 72.1% | 72.1% | 8.65 |
| 1A | September | 65.9% | 65.9% | 7.91 |
| 1A | Oktober | 66.8% | 66.8% | 8.02 |
| 1A | November | 65.3% | 65.3% | 7.84 |
| 1B | Januari | 100% | 100% | 12 |
| 1B | Februari | 100% | 100% | 12 |
| 1B | Maret | 100% | 100% | 12 |
| 1B | April | 100% | 100% | 12 |
| 1B | Mei | 100% | 100% | 12 |
| 1B | Juni | 100% | 100% | 12 |
| 1C | Januari | 100% | 100% | 8 |
| 1C | Februari | 100% | 100% | 8 |
| 1C | Maret | 100% | 100% | 8 |
| 1C | April | 100% | 100% | 8 |
| 1C | Mei | 100% | 100% | 8 |
| 1C | Juni | 100% | 100% | 8 |
| 1D | Januari | 100% | 100% | 8 |
| 1D | Februari | 80% | 80% | 6.4 |
| 1D | Maret | 86.7% | 86.7% | 6.93 |
| 1D | April | 77.5% | 77.5% | 6.2 |
| 1D | Mei | 82% | 82% | 6.56 |
| 1D | Juni | 79.4% | 79.4% | 6.36 |
| 1D | Juli | 82.4% | 82.4% | 6.59 |
| 1D | Agustus | 72.1% | 72.1% | 5.77 |
| 1D | September | 65.9% | 65.9% | 5.27 |
| 1D | Oktober | 66.8% | 66.8% | 5.35 |
| 1D | November | 65.3% | 65.3% | 5.22 |
| 2A | Januari | 100% | 100% | 8 |
| 2A | Februari | 100% | 100% | 8 |
| 2A | Maret | 100% | 100% | 8 |
| 2A | April | 100% | 100% | 8 |
| 2A | Mei | 80% | 80% | 6.4 |
| 2A | Juni | 83.3% | 83.3% | 6.67 |
| 2A | Juli | 85.7% | 85.7% | 6.86 |
| 2A | Agustus | 87.5% | 87.5% | 7 |
| 2A | September | 88.9% | 88.9% | 7.11 |
| 2A | Oktober | 90% | 90% | 7.2 |
| 2A | November | 81.8% | 81.8% | 6.55 |
| 2B | Januari | 100% | 100% | 4 |
| 2B | Februari | 100% | 100% | 4 |
| 2B | Maret | 100% | 100% | 4 |
| 2B | April | 100% | 100% | 4 |
| 2B | Mei | 100% | 100% | 4 |
| 2B | Juni | 100% | 100% | 4 |
| 2C | Januari | 100% | 100% | 4 |
| 2C | Februari | 100% | 100% | 4 |
| 2C | Maret | 100% | 100% | 4 |
| 2C | April | 100% | 100% | 4 |
| 2C | Mei | 100% | 100% | 4 |
| 2C | Juni | 100% | 100% | 4 |
| 3A | Januari | 100% | 100% | 8 |
| 3A | Februari | 97% | 97% | 7.76 |
| 3A | Maret | 98.2% | 98.2% | 7.86 |
| 3A | April | 90.2% | 90.2% | 7.22 |
| 3A | Mei | 91% | 91% | 7.28 |
| 3A | Juni | 90.6% | 90.6% | 7.25 |
| 3A | Juli | 92.1% | 92.1% | 7.37 |
| 3A | Agustus | 89.8% | 89.8% | 7.19 |
| 3A | September | 89.4% | 89.4% | 7.15 |
| 3A | Oktober | 89.4% | 89.4% | 7.15 |
| 3A | November | 89.2% | 89.2% | 7.14 |
| 3B | Januari | 100% | 100% | 8 |
| 3B | Februari | 100% | 100% | 8 |
| 3B | Maret | 100% | 100% | 8 |
| 3B | April | 100% | 100% | 8 |
| 3B | Mei | 100% | 100% | 8 |
| 3B | Juni | 100% | 100% | 8 |
| 3C | Januari | 100% | 100% | 8 |
| 3C | Februari | 100% | 100% | 8 |
| 3C | Maret | 100% | 100% | 8 |
| 3C | April | 100% | 100% | 8 |
| 3C | Mei | 100% | 100% | 8 |
| 3C | Juni | 100% | 100% | 8 |

Total `Value` per bulan (baris TOTAL):

| Bulan | Januari | Februari | Maret | April | Mei | Juni | Juli | Agustus | September | Oktober | November |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Total Value | 80 | 75.76 | 77.19 | 74.72 | 74.08 | 73.8 | 30.7 | 28.6 | 27.45 | 27.71 | 26.74 |

## 9. Sinkron dengan aplikasi

### 9.1 Dasar penilaian

- Bukti aplikasi hanya dua screenshot yang Anda berikan (Dashboard dan Projects Hub, filter Year 2026, Section MTPP). Menu `Performance KPI` dan `Support Data KPI` terlihat di sidebar tetapi isinya **belum terlihat**; status 'belum terlihat' bukan berarti 'tidak ada'.
- Yang terlihat di Projects Hub: kolom `Kode`, `Nama Project`, `Request By`, `PIC`, `Target Selesai`, `Progress Selesai (x/14 tahap)`, `Progress`, `Status` (Closed / Hold-Cancel / tombol Aktifkan); filter status, PIC, kategori; tampilan List dan Gantt; tab section All, NPL, RTL, IMP, MTPP, LAB, ADM; tombol Add Project, Export, dan `Tahun & JSON`.
- Yang terlihat di Dashboard: Total Project 113, Closed 80, On Going 18, Cancel/Hold 15, Akumulasi Kemunduran 0 hari (Overdue 0), On-Time SLA Rate 100%.

Legenda status: **SINKRON** = field ada dan nilainya cocok; **SEBAGIAN** = ada tetapi tidak lengkap atau tidak identik; **BELUM ADA** = tidak terlihat dan tidak ada di Timeline sebagai kolom; **PERLU PERBAIKAN** = ada tetapi nilainya keliru; **MENUNGGU DATA** = data pendukung yang nanti berasal dari aplikasi; **MANUAL** = diisi tangan.

### 9.2 Matriks sinkron

| No | Komponen IPP | Data yang dibutuhkan | Di Timeline | Di aplikasi (screenshot) | Status | Tindakan |
|---|---|---|---|---|---|---|
| 1 | Daftar project (semua indikator) | kode, nama, kategori, request by | Ada (Tabel A) | Ada. Kode berawalan `MTPP26-`, di Timeline `IMP26-` | SEBAGIAN | Samakan awalan kode atau sediakan kolom `kode_timeline` |
| 2 | Filter PIC pemilik IPP | pic[] (multi PIC) | Ada: `YUDI, NAUFAL` | Kolom PIC menampilkan satu inisial per baris; dukungan multi-PIC belum terlihat | SEBAGIAN | Pastikan project multi-PIC muncul pada filter tiap PIC |
| 3 | Status project | CLOSED / ON GOING / HOLD-CANCEL | Ada (diturunkan dari warna baris) | Ada, tetapi `MTPP26-MTP-06` berstatus Hold/Cancel di aplikasi dan CLOSED di Timeline | SEBAGIAN | Rekonsiliasi; tetapkan satu sumber kebenaran |
| 4 | 1A, 1D Std | target_awal dan target_perubahan | Ada (X dan Y) | Hanya satu `Target Selesai`; untuk `MTPP26-MTP-06` aplikasi 30 Jun 2026, Timeline 30 Okt 2026 | BELUM ADA | Tambah dua field target dan riwayat perubahan |
| 5 | 1A Ach, 1D Actual, 2A | tgl_aktual_selesai | Tidak ada kolom (tersirat di narasi) | Tidak terlihat | BELUM ADA | Tambah field tanggal aktual selesai |
| 6 | 1D Std | tgl_briefing_prf dan durasi_standar | Ada (S1, Z) | Tidak terlihat (mungkin di tampilan Gantt) | BELUM ADA | Tampilkan dan simpan S1; hitung durasi standar |
| 7 | 3A Std | tanggal rencana 14 tahap | Ada (S1–S14) | Hanya jumlah tahap `x/14` yang terlihat; cocok untuk MTP-01 s.d. MTP-08 (8, 8, 8, 8, 10, 10, 9, 10) | SEBAGIAN | Simpan tanggal rencana per tahap |
| 8 | 3A Ach | tanggal aktual per tahap | Tidak ada (hanya 25 komentar sel) | Tidak terlihat | BELUM ADA | Tambah tanggal aktual per tahap |
| 9 | 3A project diperpanjang | riwayat Extend | Ada (11 baris Extend) | Tidak terlihat; Dashboard menampilkan Akumulasi Kemunduran 0 hari | BELUM ADA | Simpan riwayat perpanjangan dan hitung kemunduran |
| 10 | Progres project | Actual Proses ÷ Total Proses | Ada (kolom Progress) | Semua baris yang terlihat menampilkan 100%, termasuk Hold dengan 0/14 tahap (`MTPP26-MTP-10`) dan `MTPP26-MTP-08` (Timeline: 4 dari 11 tahap) | PERLU PERBAIKAN | Hitung ulang dari tahap selesai |
| 11 | Overdue, On-Time SLA | definisi ketepatan | Ada (Kemunduran AB) | Overdue 0 dan On-Time SLA 100% sementara 1A kumulatif berkisar 65–100% | PERLU PERBAIKAN | Samakan definisi dengan 1A (bagian 5.2) |
| 12 | Cakupan project | grup MTP, PACK, MTADD, PACKADD, NUTFACTS | 142 project (37 MAIN + 105 ADDITIONAL); 43 dari 53 project IPP berasal dari ADDITIONAL | Pada Section MTPP hanya grup `MTPP — Machine Tools Main · 33 Project` yang terlihat | PERLU PERBAIKAN | Pastikan semua grup ADDITIONAL ada di aplikasi (belum bisa dipastikan dari screenshot) |
| 13 | 1B Benefit | hasil_analisa per project | Tidak ada | Belum terlihat (kandidat: Support Data KPI) | MENUNGGU DATA | Bangun modul dengan kosakata baku (bagian 4.3) |
| 14 | 1C Sensory Test Level | hasil uji per project | Tidak ada | Belum terlihat | MENUNGGU DATA | Idem |
| 15 | 2B Kaizen | judul, uraian, gambar | Tidak ada | Belum terlihat | MENUNGGU DATA | Isi dari aplikasi; gambar bukti diunggah/dimasukkan manual |
| 16 | 2C SLA | tugas SLA per bulan | Tidak ada | Belum terlihat | MENUNGGU DATA | Idem |
| 17 | 3B Report Accuracy | jumlah revisi per dokumen | Tidak ada | Belum terlihat | MENUNGGU DATA | Idem |
| 18 | 3C Documentation & Filling | hasil audit per kuartal | Tidak ada | Belum terlihat | MENUNGGU DATA | Idem |
| 19 | Cost Trial | bahan baku dan nominal | Tidak ada | Tidak ada | MANUAL | Diisi manual; aplikasi cukup menyediakan blok project per bulan |
| 20 | Identitas karyawan | nama, NIK, jabatan, alias PIC | Tidak ada | Belum terlihat (login: Radit, Admin R&D) | BELUM ADA | Tambah master karyawan dan petakan alias PIC |
| 21 | Export Excel KPI | IPP lengkap | — | Ada tombol Export dan `Tahun & JSON`; format IPP belum terlihat | BELUM ADA | Tambah export mengikuti bagian 7 dan 11 |

### 9.3 Ringkasan

| Kelompok | Indikator | Kesiapan data di aplikasi |
|---|---|---|
| Dapat diturunkan dari Timeline/aplikasi setelah field ditambah | 1A, 1D, 2A, 3A | Terhalang field `tgl_aktual_selesai`, `target_awal`, `tgl_briefing_prf`, dan tanggal aktual per tahap |
| Menunggu data pendukung | 1B, 1C, 2B, 2C, 3B, 3C | Bergantung pada modul data pendukung (diperkirakan menu Support Data KPI) |
| Manual | Cost Trial, gambar kaizen | Tidak perlu sinkron |

## 10. Yang perlu diperbaiki

### 10.1 Aplikasi dan data sumber (prioritas)

| Prioritas | Perbaikan | Alasan | Dampak ke IPP |
|---|---|---|---|
| P1 | Tambah field `tgl_aktual_selesai` (terstruktur, bukan di narasi) | Dasar bulan project, 1A, 1D, 2A | Tanpa ini export 1A/1D/2A tidak dapat otomatis |
| P1 | Simpan `target_awal`, `target_perubahan`, dan riwayat Extend | Std 1A/1D berasal dari target awal | 1A, 1D, kemunduran |
| P1 | Simpan `tgl_briefing_prf` (S1) dan hitung `durasi_standar` | Titik awal durasi 1D | 1D |
| P1 | Simpan tanggal rencana dan **aktual** per tahap (S1–S14, PT1/PT2) | Timeline hanya punya komentar sel untuk S10 dan S13 | 3A |
| P1 | Pastikan semua grup (MTP, PACK, MTADD, PACKADD, NUTFACTS) ada dan kode seragam | 43 dari 53 project IPP berasal dari grup ADDITIONAL | Semua |
| P1 | Rekonsiliasi status dan target (contoh `MTPP26-MTP-06`) | Dua sumber berbeda | Daftar project yang dihitung |
| P2 | Perbaiki `Progress` (100% pada semua baris), `Akumulasi Kemunduran`, `Overdue`, `On-Time SLA` | Angka Dashboard tidak mencerminkan Timeline | Validasi silang |
| P2 | Master karyawan (nama, NIK, jabatan, alias PIC) dan dukungan multi-PIC | Parameter header dan filter IPP | Header, filter |
| P2 | Modul data pendukung dengan kosakata baku dan indeks otomatis (bagian 4.3) | Hilangkan variasi teks dan aturan NSD yang tidak seragam | 1B, 1C, 2B, 2C, 3B, 3C |
| P3 | Fitur export IPP berdasarkan bagian 7 dan 11 | Sasaran akhir | Seluruh workbook |

### 10.2 Dokumen IPP (temuan pada file contoh)

| No | Lokasi | Temuan | Saran untuk export |
|---|---|---|---|
| 1 | Sr Staff `X25` (3C Juni) | Tertaut ke `'3. Maintaining MTRI System Std.'!L496` yang sama dengan 3B Juni (`X24`); Januari–Mei tertaut ke `L561` | Tautkan 3C ke baris audit kuartalnya |
| 2 | Sr Staff `R25`, `U25` (3C April–Mei) | Masih menaut audit kuartal 1 (`L561`) padahal baris audit kuartal 2 (`L562`) ada | Pilih baris audit sesuai kuartal bulan tersebut |
| 3 | 2. Productivity `E29` | Item `PEMBUATAN APLIKASI WEB SPSS` berlabel `Juli`, tetapi tautan Juni (`Sr Staff X19`) menuju `L29`. Baris kaizen Juli yang baru ada terpisah di bawahnya | Satu item hanya di satu bulan; perlu konfirmasi bulan sebenarnya |
| 4 | Cost Trial `I21` | Semula berisi `September` tepat di bawah `Juli`; pada versi ini diganti `Agustus` | Tulis nama bulan berurutan dari data |
| 5 | Cost Trial `Total` project | 9 dari 50 rumus total memakai rentang yang tidak mencakup semua baris bahan (mis. `=SUM(F7:F9)` untuk bahan di baris 7–10). Belum berdampak nilai karena baris terlewat kosong; 2 total lain berupa angka tetap (Maret dan Mei) | Total = `SUM` seluruh baris bahan project |
| 6 | Cost Trial ringkasan | Total bulan Februari, April, dan Juni bernilai 0 padahal blok bulannya memuat project | Periksa apakah nominal belum diisi |
| 7 | 3B Report Accuracy | 3 dokumen dengan 2 revisi tetap berIndeks 1 padahal standar `<2 revisi`; judul kolom J dan L tertukar | Hitung Indeks dari jumlah revisi; perbaiki judul kolom |
| 8 | 1B Benefit (`NSD`) | `NSD` diperlakukan berbeda: satu baris tanpa Indeks (tidak masuk rata-rata), satu baris berIndeks 1 | Tetapkan satu aturan baku untuk `NSD` |
| 9 | Std dan Ach (1A, 3A) | Ditulis sebagai hari dalam bulan, kadang tanggal penuh; `%-Ach` dan `Indeks` berupa angka tetap | Simpan tanggal penuh dan hitung 1/0 dengan rumus |
| 10 | Sr Staff `AC:AN` | Salinan lama, tidak dirujuk, nilainya berbeda dari sheet 2 | Jangan diekspor |
| 11 | Sr Staff total | Behavior Review (20%) tidak punya nilai; total maksimum file ini 80 | Tentukan sumber nilai Behavior Review atau tampilkan total Goals saja |
| 12 | Penulisan | `Becnhtop Produksi` (tahap 3A Jan–Jun); `Sensoric` di Sr Staff vs `SENSORY` di sheet 1 | Seragamkan ejaan |

### 10.3 Hal yang perlu dikonfirmasi

1. Apakah `Ach` tahap selain `S10` dan `S13` boleh sama dengan rencana bila tanggal aktual tidak tercatat (asumsi pengisian Jul–Nov)?
2. Tanggal aktual `IMP26-MTP-25` s.d. `-29`: 18 Sep (Y Timeline, dipakai) atau 11 Sep (narasi)? Hasil 1A/1D tidak berubah (keduanya terlambat), tetapi angka `Ach` dan `Actual` berbeda.
3. Apakah `IMP26-MTP-17` memang selesai 31 Jul (tidak ada narasi)?
4. Bulan sebenarnya item kaizen `PEMBUATAN APLIKASI WEB SPSS` (Juni atau Juli).
5. Apakah 3C untuk April–Mei harus memakai audit kuartal 2.
6. Apakah Behavior Review akan dinilai dan oleh siapa.

## 11. Algoritma export dan validasi

### 11.1 Langkah

1. Terima parameter: karyawan (`nama`, `nik`, `jabatan`, `alias_pic`), `tahun`, `sampai_bulan`.
2. Pilih project: status CLOSED, `alias_pic` ada di `pic[]`, `tgl_aktual_selesai` pada `tahun` dan ≤ `sampai_bulan`. Tentukan bulan dari `tgl_aktual_selesai`; urutkan bulan, lalu `tgl_aktual_selesai`, lalu kode. Penomoran berlanjut sepanjang tahun (kecuali 3A dan 3B yang mulai dari 1 tiap bulan).
3. Hitung 1A dan 1D per project (bagian 5.2), 2A per bulan, dan 3A per tahap (bagian 4.2 dan 5.3).
4. Ambil data pendukung 1B, 1C, 2B, 2C, 3B, 3C. Untuk bagian yang belum ada datanya, tetap buat baris (daftar project atau 1 baris per bulan) dan pakai rumus penjaga (bagian 7.4).
5. Bangun sheet 1–3 dengan blok bulan, sel digabung, dan rumus `J`/`L` (bagian 7). Tandai hijau hanya `L` bulan terbaru.
6. Isi `Sr Staff`: tabel 1 (Jan–Jun) dan tabel 2 (Jul–Des) dengan tautan ke sel `L` sesuai bagian 6.4; bulan setelah `sampai_bulan` dikosongkan. Baris indikator yang menunggu data memakai rumus penjaga.
7. Bangun `Cost Trial`: satu blok per bulan berisi project bulan itu (bahan baku dan nominal kosong untuk diisi manual), ringkasan `I13:J(13+jumlah bulan)`, dan perpanjang rentang grafik.
8. Simpan, hitung ulang rumus, lalu jalankan checklist 11.2.

### 11.2 Checklist validasi (nilai pada file contoh)

| Pemeriksaan | Nilai yang diharapkan |
|---|---|
| Jumlah project per bulan (Jan–Nov) | Jan 4, Feb 5, Mar 6, Apr 8, Mei 2, Jun 6, Jul 6, Agu 4, Sep 6, Okt 4, Nov 2 (total 53) |
| `Act Performance` 1A per bulan (Jan–Nov) | Jan 100%, Feb 80%, Mar 86.7%, Apr 77.5%, Mei 82%, Jun 79.4%, Jul 82.4%, Agu 72.1%, Sep 65.9%, Okt 66.8%, Nov 65.3% |
| Total `Value` per bulan (Jan–Nov) | Jan 80, Feb 75.76, Mar 77.19, Apr 74.72, Mei 74.08, Jun 73.8, Jul 30.7, Agu 28.6, Sep 27.45, Okt 27.71, Nov 26.74 |
| Total bobot indikator | `G7` = 1 (100%) |
| Error rumus | 0 di semua sheet (`#DIV/0!`, `#REF!`, `#VALUE!`) |
| Baris menunggu data | Sel `J`, `L`, dan baris terkait di `Sr Staff` kosong, bukan 0 |
| Gambar kaizen | Gambar pada baris kaizen yang sama setelah penyisipan baris; tidak ada gambar ganda |
| Grafik Cost Trial | Seri memuat 11 titik (Jan–Nov) dan merujuk `I14:J24` |
| Perbandingan dengan Timeline MD | Setiap `Kode Timeline` pada tabel 8.1 ada di Tabel A MD Timeline dengan status `CLOSED` |

---
_Dihasilkan otomatis dari file IPP. Bagian 8 adalah salinan nilai file contoh; bagian 4–7 dan 9–11 adalah spesifikasi dan penilaian._
