# IPP 2230571 — RUBIYATUN — PR — SR STAFF — JAN–DES 2026 (R_02)

> Bagian 1 dari 2 ekspor `IPP_2230571_-_RUBIYATUN_-_PR_-_SR_STAFF_-_JAN-DES_2026_-_R_02.xlsx`: ringkasan, aturan penilaian, dan scorecard (sheet `IPP Sr Staff 2026`). Bagian 2 = sheet data (`1. Quality of PPRI`, `2. Productivity & Imp. Level`, `3. Maintaining PPRI System Std.`, `Cost Trial`, `Improvement`). Nilai formula ditulis sebagai nilai tersimpan (rumus yang hasilnya kosong ditampilkan kosong); rumusnya didokumentasikan sebagai pola. Spesifikasi layout Excel tiap sheet ada di akhir bagian sheet itu.

## 1. Ringkasan

| Item | Nilai |
|---|---|
| Perusahaan | PT. EKA BOGAINTI |
| Dokumen | ACHIEVEMENT PERFORMANCE 2026 — INDIVIDUAL PERFORMANCE PLAN (IPP) |
| Nama | Rubiyatun |
| Departemen / jabatan | Product Research / Improvement Research Sr. Staff |
| NIK / periode | 2230571  \|  Januari – Desember 2026 |
| Versi | R_02 |
| Disusun / diperiksa / disetujui | Rubiyatun (Improvement Research Sr. Staff) / Sekar Indraswari (Product Improvement Section Head) / Diyah Tantri F. (Manager Product Research) |

### Isi workbook (14 sheet)

| No | Sheet | Status | Isi |
|---:|---|---|---|
| 1 | `IPP Sr Staff 2026` | visible | Scorecard Semester 1 (Jan–Jun) dan Semester 2 (Jul–Des), rumus penilaian, pengesahan |
| 2 | `1. Quality of PPRI` | visible | A. Benefit of PPRI, B. Uji Beda dan Uji Mutu Hedonik Level, C. Speed of PPRI (daftar project per bulan, 2 dropdown) |
| 3 | `2. Productivity & Imp. Level` | visible | A. Productivity Level (otomatis dari sheet 1), B. Improvement Level (Kaizen), C. SLA |
| 4 | `3. Maintaining PPRI System Std.` | visible | A. Sistem Compliance (tahapan SOP per project), B1. Timeline Accuracy, B2. Report Accuracy, C. Documentation & Filling (audit kuartalan) |
| 5 | `Cost Trial` | visible | Rekap cost trial 2026 per bulan dan costing lab trial/prod trial Januari–Desember |
| 6 | `Improvement` | visible | Tabel Kaizen 2026: uraian per bulan dan 13 gambar bukti |
| 7 | `npl.01` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |
| 8 | `SLA` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |
| 9 | `NPD (Section Head)` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |
| 10 | `NPD (Sr. Staff)` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |
| 11 | `Prod. Improvement (Sect. Head)` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |
| 12 | `Prod. Improvement (Sr. Staff)` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |
| 13 | `Laboran (Staff)` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |
| 14 | `Admin` | hidden | Identik dengan sheet yang sama di file IPP Yudi (lihat catatan no. 5) |

### Catatan penting

1. **Cara skor dihitung.** `Goals` (Business Result dan Business Process/Initiatives) berbobot 80% dan `Behavior Review (360-Degree)` 20%. Tiap bulan: `%Ach = Actual / Target` (target = 1) dan `Value = %Ach × Bobot indikator × bobot kategori (0,8) × 100`. `Actual` diambil dari kolom `L` (Act Performance YTD) di sheet 1–3 (peta sumber di bagian 3). Bobot sepuluh indikator Goals: 0.1, 0.1, 0.1, 0.15, 0.05, 0.1, 0.15, 0.075, 0.075, 0.1 (jumlah 1).
2. **Total IPP bulanan (nilai tersimpan):** Jan 80.00; Feb 78.67; Mar 78.67; Apr 71.00; Mei 71.20; Jun 71.33; Jul 71.43; Agu 70.67; Sep 70.81; Okt 70.67; Nov 70.55; Des 19.22. Behavior Review belum berisi nilai Actual, jadi total maksimum yang bisa tampil 80.
3. **Catatan di file (B67), dikutip:** Catatan: (1) Seluruh nilai Actual ditarik langsung dari kolom L (Act Performance YTD) pada masing-masing tabel detail di Sheet 1–3 (Opsi A — tanpa tabel rekap terpisah). (2) Skor Goals Apr–Nov mencerminkan 9 dari 10 parameter (maks. 72,00 poin) karena Audit Documentation & Filling Q2–Q4 (8,00 poin) belum terbit — akan otomatis terisi saat nilai audit dimasukkan. Sesuai itu, Documentation & Filling terisi untuk Jan–Mar (8 poin per bulan) dan kosong dari April; Desember baru memuat 3 indikator (b. Uji Beda dan Uji Mutu Hed, b. Improvement Level, c. SLA), sehingga total Desember (19.22) belum bermakna.
4. **Perbedaan struktur dibanding IPP Yudi:** scorecard memakai pendekatan `Opsi A` (tanpa tabel rekap terpisah); sheet data diberi nama `PPRI` (Product & Process Research Improvement); ada sheet `Improvement` (tabel Kaizen dengan gambar); sheet 3 memuat B1 Timeline Accuracy dan B2 Report Accuracy sebagai indikator terpisah; Cost Trial berisi rekap per bulan yang dihitung dari sheet 1 (`COUNTIFS`).
5. **Delapan sheet tersembunyi** (`npl.01`, `SLA`, `NPD (Section Head)`, `NPD (Sr. Staff)`, `Prod. Improvement (Sect. Head)`, `Prod. Improvement (Sr. Staff)`, `Laboran (Staff)`, `Admin`) **identik** dengan sheet bernama sama di file IPP Yudi (isi sel, rumus, dan sel gabungan cocok semua; hanya lebar kolom tersimpan berbeda), sehingga tidak diekspor ulang di sini. Isinya ada di bagian 3 dan 4 ekspor IPP Yudi. Tidak ada sheet yang tampil merujuk ke sheet tersembunyi. Dua sheet `Prod. Improvement` punya tautan ke workbook eksternal (`2023 - IPP PRODUCT RESEARCH.04 (data untuk section). SEKAR.xlsx` dan `2023 - IPP PRODUCT RESEARCH MICHELLE.01xlsx.xlsx`, folder Downloads pengguna `TANTRI`).
6. Tidak ada nilai error (`#REF!`, `#N/A`, dll.) di sheet yang tampil. Area tanda tangan (baris 71–73) kosong; tidak ada gambar di sheet scorecard.

## 2. Scorecard (sheet `IPP Sr Staff 2026`, B2:Z74)

Dua tabel: Semester 1 (baris 9–36) dan Semester 2 (baris 39–66). Kolom `Baris` = nomor baris Excel. `Bobot` = bobot indikator (kolom G), `Target` = kolom H. Per bulan: `Actual`, `%Ach`, `Value`.

### 2.1 Semester 1 — Januari–Juni 2026 (header baris 10–11, data 12–36)

| Baris | Kelompok | Parameter | Bobot | Target | Jan Actual | Jan %Ach | Jan Value | Feb Actual | Feb %Ach | Feb Value | Mar Actual | Mar %Ach | Mar Value | Apr Actual | Apr %Ach | Apr Value | Mei Actual | Mei %Ach | Mei Value | Jun Actual | Jun %Ach | Jun Value |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 14 | Goals (bobot 0.8) › BUSINESS RESULT › 1. Quality of Product & Process Research Improvement | a. Benefit of Product & Process Research Improvement | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |
| 15 | Goals (bobot 0.8) › BUSINESS RESULT › 1. Quality of Product & Process Research Improvement | b. Uji Beda dan Uji Mutu Hedonik Level | 0.1 | 1 | 1 | 1 | 8 | 0.833333333333333 | 0.833333333333333 | 6.66666666666667 | 0.833333333333333 | 0.833333333333333 | 6.66666666666667 | 0.875 | 0.875 | 7 | 0.9 | 0.9 | 7.2 | 0.916666666666667 | 0.916666666666667 | 7.33333333333333 |
| 16 | Goals (bobot 0.8) › BUSINESS RESULT › 1. Quality of Product & Process Research Improvement | c. Speed of Product & Process Research Improvement | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |
| 18 | Goals (bobot 0.8) › BUSINESS RESULT › 2. Productivity & Improvement Level | a. Productivity Level | 0.15 | 1 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 |
| 19 | Goals (bobot 0.8) › BUSINESS RESULT › 2. Productivity & Improvement Level | b. Improvement Level | 0.05 | 1 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 |
| 20 | Goals (bobot 0.8) › BUSINESS RESULT › 2. Productivity & Improvement Level | c. SLA | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |
| 23 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard | a. Sistem Compliance | 0.15 | 1 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 |
| 25 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard › b. Basic Principle Operational Compliance | b1. Timeline Accuracy | 0.075 | 1 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 |
| 26 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard › b. Basic Principle Operational Compliance | b2. Report Accuracy | 0.075 | 1 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 |
| 27 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard | c. Documentation & Filling (Audit Kuartalan) | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |  |  |  |  |  |  |  |  |  |
| 28 | | **SUBTOTAL GOALS (Bobot 80% — Skor Maksimal 80,00)** | 1 | |  |  | **80** |  |  | **78.6666666666667** |  |  | **78.6666666666667** |  |  | **71** |  |  | **71.2** |  |  | **71.3333333333333** |
| 30 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Responsiveness | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 31 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Positivity | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 32 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Excellence | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 33 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Compassion | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 34 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Teamwork | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 35 | | **SUBTOTAL BEHAVIOR REVIEW (Bobot 20% — Skor Maksimal 20,00)** | 1 | |  |  | **** |  |  | **** |  |  | **** |  |  | **** |  |  | **** |  |  | **** |
| 36 | | **TOTAL IPP — SKOR TOTAL (GOALS + BEHAVIOR)** | 1 | |  |  | **80** |  |  | **78.6666666666667** |  |  | **78.6666666666667** |  |  | **71** |  |  | **71.2** |  |  | **71.3333333333333** |

### 2.2 Semester 2 — Juli–Desember 2026 (header baris 40–41, data 42–66)

| Baris | Kelompok | Parameter | Bobot | Target | Jul Actual | Jul %Ach | Jul Value | Agu Actual | Agu %Ach | Agu Value | Sep Actual | Sep %Ach | Sep Value | Okt Actual | Okt %Ach | Okt Value | Nov Actual | Nov %Ach | Nov Value | Des Actual | Des %Ach | Des Value |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 44 | Goals (bobot 0.8) › BUSINESS RESULT › 1. Quality of Product & Process Research Improvement | a. Benefit of Product & Process Research Improvement | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |  |  |  |
| 45 | Goals (bobot 0.8) › BUSINESS RESULT › 1. Quality of Product & Process Research Improvement | b. Uji Beda dan Uji Mutu Hedonik Level | 0.1 | 1 | 0.928571428571429 | 0.928571428571429 | 7.42857142857143 | 0.895833333333333 | 0.895833333333333 | 7.16666666666667 | 0.907407407407408 | 0.907407407407408 | 7.25925925925926 | 0.916666666666667 | 0.916666666666667 | 7.33333333333333 | 0.893939393939394 | 0.893939393939394 | 7.15151515151515 | 0.902777777777778 | 0.902777777777778 | 7.22222222222222 |
| 46 | Goals (bobot 0.8) › BUSINESS RESULT › 1. Quality of Product & Process Research Improvement | c. Speed of Product & Process Research Improvement | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |  |  |  |
| 48 | Goals (bobot 0.8) › BUSINESS RESULT › 2. Productivity & Improvement Level | a. Productivity Level | 0.15 | 1 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 |  |  |  |
| 49 | Goals (bobot 0.8) › BUSINESS RESULT › 2. Productivity & Improvement Level | b. Improvement Level | 0.05 | 1 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 |
| 50 | Goals (bobot 0.8) › BUSINESS RESULT › 2. Productivity & Improvement Level | c. SLA | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |
| 53 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard | a. Sistem Compliance | 0.15 | 1 | 1 | 1 | 12 | 0.958333333333333 | 0.958333333333333 | 11.5 | 0.962962962962963 | 0.962962962962963 | 11.5555555555556 | 0.944444444444445 | 0.944444444444445 | 11.3333333333333 | 0.94949494949495 | 0.94949494949495 | 11.3939393939394 |  |  |  |
| 55 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard › b. Basic Principle Operational Compliance | b1. Timeline Accuracy | 0.075 | 1 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 |  |  |  |
| 56 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard › b. Basic Principle Operational Compliance | b2. Report Accuracy | 0.075 | 1 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 | 1 | 1 | 6 |  |  |  |
| 57 | Goals (bobot 0.8) › BUSINESS PROCESS / INITIATIVES › 3. Maintaining "Product & Process Research Improvement System" Standard | c. Documentation & Filling (Audit Kuartalan) | 0.1 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 58 | | **SUBTOTAL GOALS (Bobot 80% — Skor Maksimal 80,00)** | 1 | |  |  | **71.4285714285714** |  |  | **70.6666666666667** |  |  | **70.8148148148148** |  |  | **70.6666666666667** |  |  | **70.5454545454546** |  |  | **19.2222222222222** |
| 60 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Responsiveness | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 61 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Positivity | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 62 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Excellence | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 63 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Compassion | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 64 | Behavior Review / (360-Degree) (bobot 0.2) › ATTITUDE / BEHAVIOR COMPETENCY | Teamwork | 0.2 | 1 |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| 65 | | **SUBTOTAL BEHAVIOR REVIEW (Bobot 20% — Skor Maksimal 20,00)** | 1 | |  |  | **** |  |  | **** |  |  | **** |  |  | **** |  |  | **** |  |  | **** |
| 66 | | **TOTAL IPP — SKOR TOTAL (GOALS + BEHAVIOR)** | 1 | |  |  | **71.4285714285714** |  |  | **70.6666666666667** |  |  | **70.8148148148148** |  |  | **70.6666666666667** |  |  | **70.5454545454546** |  |  | **19.2222222222222** |

Baris `TOTAL IPP` berisi `Bobot` = `D12+D29` (= 1) dan hanya kolom `Value` bulanan yang terisi. Teks kolom E baris 29 dan 59: `ATTITUDE / BEHAVIOR COMPETENCY (Input nilai 0%–100% pada kolom Actual saat penilaian 360°)`.

## 3. Peta sumber nilai bulanan

Sel `Actual` tiap bulan adalah rumus `IF(sumber="","",sumber)` yang membaca satu sel di sheet data. `S1` = `1. Quality of PPRI`, `S2` = `2. Productivity & Imp. Level`, `S3` = `3. Maintaining PPRI System Std.`; semua kolom `L` (Act Performance YTD). Baris Behavior Review tidak punya rumus sumber (input manual 0–100%).

| Parameter | Baris | Jan | Feb | Mar | Apr | Mei | Jun | Baris (Jul–Des) | Jul | Agu | Sep | Okt | Nov | Des |
|---|---:|---|---|---|---|---|---|---:|---|---|---|---|---|---|
| a. Benefit of Product & Process Research Improvement | 14 | S1!L8 | S1!L10 | S1!L15 | S1!L20 | S1!L27 | S1!L32 | 44 | S1!L34 | S1!L36 | S1!L37 | S1!L39 | S1!L40 | S1!L41 |
| b. Uji Beda dan Uji Mutu Hedonik Level | 15 | S1!L49 | S1!L51 | S1!L54 | S1!L60 | S1!L64 | S1!L67 | 45 | S1!L69 | S1!L71 | S1!L74 | S1!L75 | S1!L76 | S1!L79 |
| c. Speed of Product & Process Research Improvement | 16 | S1!L87 | S1!L89 | S1!L94 | S1!L99 | S1!L106 | S1!L111 | 46 | S1!L113 | S1!L115 | S1!L116 | S1!L118 | S1!L119 | S1!L120 |
| a. Productivity Level | 18 | S2!L8 | S2!L9 | S2!L10 | S2!L11 | S2!L12 | S2!L13 | 48 | S2!L14 | S2!L15 | S2!L16 | S2!L17 | S2!L18 | S2!L19 |
| b. Improvement Level | 19 | S2!L25 | S2!L26 | S2!L27 | S2!L28 | S2!L29 | S2!L30 | 49 | S2!L31 | S2!L32 | S2!L33 | S2!L34 | S2!L35 | S2!L36 |
| c. SLA | 20 | S2!L42 | S2!L44 | S2!L45 | S2!L47 | S2!L49 | S2!L51 | 50 | S2!L52 | S2!L53 | S2!L54 | S2!L55 | S2!L56 | S2!L57 |
| a. Sistem Compliance | 23 | S3!L8 | S3!L34 | S3!L99 | S3!L164 | S3!L255 | S3!L320 | 53 | S3!L346 | S3!L372 | S3!L385 | S3!L411 | S3!L424 | S3!L437 |
| b1. Timeline Accuracy | 25 | S3!L481 | S3!L483 | S3!L488 | S3!L493 | S3!L500 | S3!L505 | 55 | S3!L507 | S3!L509 | S3!L510 | S3!L512 | S3!L513 | S3!L514 |
| b2. Report Accuracy | 26 | S3!L522 | S3!L526 | S3!L532 | S3!L538 | S3!L544 | S3!L549 | 56 | S3!L553 | S3!L560 | S3!L561 | S3!L565 | S3!L568 | S3!L570 |
| c. Documentation & Filling (Audit Kuartalan) | 27 | S3!L578 | S3!L578 | S3!L578 | S3!L579 | S3!L579 | S3!L579 | 57 | S3!L580 | S3!L580 | S3!L580 | S3!L581 | S3!L581 | S3!L581 |

### Pola rumus lain di scorecard (402 sel, 66 pola)

| Pola (relatif: R[±baris]C[±kolom]) | Contoh | Jml | Sel |
|---|---|---:|---|
| `=IF(COUNT(R[-14]C[0]:R[-1]C[0])=0,"",SUM(R[-14]C[0]:R[-1]C[0]))` | `K28: =IF(COUNT(K14:K27)=0,"",SUM(K14:K27))` | 12 | K28, K58, N28, N58, Q28, Q58, T28, T58, W28, W58 (+2 rentang) |
| `=IF(COUNT(R[-5]C[0]:R[-1]C[0])=0,"",SUM(R[-5]C[0]:R[-1]C[0]))` | `K35: =IF(COUNT(K30:K34)=0,"",SUM(K30:K34))` | 12 | K35, K65, N35, N65, Q35, Q65, T35, T65, W35, W65 (+2 rentang) |
| `=IF(AND(R[-8]C[0]="",R[-1]C[0]=""),"",SUM(R[-8]C[0],R[-1]C[0]))` | `K36: =IF(AND(K28="",K35=""),"",SUM(K28,K35))` | 12 | K36, K66, N36, N66, Q36, Q66, T36, T66, W36, W66 (+2 rentang) |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R14C8)` | `J14: =IF(I14="","",I14/$H$14)` | 6 | J14, M14, P14, S14, V14, Y14 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R14C7*R12C4*100)` | `K14: =IF(J14="","",J14*$G$14*$D$12*100)` | 6 | K14, N14, Q14, T14, W14, Z14 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R15C8)` | `J15: =IF(I15="","",I15/$H$15)` | 6 | J15, M15, P15, S15, V15, Y15 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R15C7*R12C4*100)` | `K15: =IF(J15="","",J15*$G$15*$D$12*100)` | 6 | K15, N15, Q15, T15, W15, Z15 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R16C8)` | `J16: =IF(I16="","",I16/$H$16)` | 6 | J16, M16, P16, S16, V16, Y16 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R16C7*R12C4*100)` | `K16: =IF(J16="","",J16*$G$16*$D$12*100)` | 6 | K16, N16, Q16, T16, W16, Z16 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R18C8)` | `J18: =IF(I18="","",I18/$H$18)` | 6 | J18, M18, P18, S18, V18, Y18 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R18C7*R12C4*100)` | `K18: =IF(J18="","",J18*$G$18*$D$12*100)` | 6 | K18, N18, Q18, T18, W18, Z18 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R19C8)` | `J19: =IF(I19="","",I19/$H$19)` | 6 | J19, M19, P19, S19, V19, Y19 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R19C7*R12C4*100)` | `K19: =IF(J19="","",J19*$G$19*$D$12*100)` | 6 | K19, N19, Q19, T19, W19, Z19 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R20C8)` | `J20: =IF(I20="","",I20/$H$20)` | 6 | J20, M20, P20, S20, V20, Y20 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R20C7*R12C4*100)` | `K20: =IF(J20="","",J20*$G$20*$D$12*100)` | 6 | K20, N20, Q20, T20, W20, Z20 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R23C8)` | `J23: =IF(I23="","",I23/$H$23)` | 6 | J23, M23, P23, S23, V23, Y23 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R23C7*R12C4*100)` | `K23: =IF(J23="","",J23*$G$23*$D$12*100)` | 6 | K23, N23, Q23, T23, W23, Z23 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R25C8)` | `J25: =IF(I25="","",I25/$H$25)` | 6 | J25, M25, P25, S25, V25, Y25 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R25C7*R12C4*100)` | `K25: =IF(J25="","",J25*$G$25*$D$12*100)` | 6 | K25, N25, Q25, T25, W25, Z25 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R26C8)` | `J26: =IF(I26="","",I26/$H$26)` | 6 | J26, M26, P26, S26, V26, Y26 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R26C7*R12C4*100)` | `K26: =IF(J26="","",J26*$G$26*$D$12*100)` | 6 | K26, N26, Q26, T26, W26, Z26 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R27C8)` | `J27: =IF(I27="","",I27/$H$27)` | 6 | J27, M27, P27, S27, V27, Y27 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R27C7*R12C4*100)` | `K27: =IF(J27="","",J27*$G$27*$D$12*100)` | 6 | K27, N27, Q27, T27, W27, Z27 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R30C8)` | `J30: =IF(I30="","",I30/$H$30)` | 6 | J30, M30, P30, S30, V30, Y30 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R30C7*R29C4*100)` | `K30: =IF(J30="","",J30*$G$30*$D$29*100)` | 6 | K30, N30, Q30, T30, W30, Z30 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R31C8)` | `J31: =IF(I31="","",I31/$H$31)` | 6 | J31, M31, P31, S31, V31, Y31 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R31C7*R29C4*100)` | `K31: =IF(J31="","",J31*$G$31*$D$29*100)` | 6 | K31, N31, Q31, T31, W31, Z31 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R32C8)` | `J32: =IF(I32="","",I32/$H$32)` | 6 | J32, M32, P32, S32, V32, Y32 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R32C7*R29C4*100)` | `K32: =IF(J32="","",J32*$G$32*$D$29*100)` | 6 | K32, N32, Q32, T32, W32, Z32 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R33C8)` | `J33: =IF(I33="","",I33/$H$33)` | 6 | J33, M33, P33, S33, V33, Y33 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R33C7*R29C4*100)` | `K33: =IF(J33="","",J33*$G$33*$D$29*100)` | 6 | K33, N33, Q33, T33, W33, Z33 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R34C8)` | `J34: =IF(I34="","",I34/$H$34)` | 6 | J34, M34, P34, S34, V34, Y34 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R34C7*R29C4*100)` | `K34: =IF(J34="","",J34*$G$34*$D$29*100)` | 6 | K34, N34, Q34, T34, W34, Z34 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R44C8)` | `J44: =IF(I44="","",I44/$H$44)` | 6 | J44, M44, P44, S44, V44, Y44 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R44C7*R42C4*100)` | `K44: =IF(J44="","",J44*$G$44*$D$42*100)` | 6 | K44, N44, Q44, T44, W44, Z44 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R45C8)` | `J45: =IF(I45="","",I45/$H$45)` | 6 | J45, M45, P45, S45, V45, Y45 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R45C7*R42C4*100)` | `K45: =IF(J45="","",J45*$G$45*$D$42*100)` | 6 | K45, N45, Q45, T45, W45, Z45 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R46C8)` | `J46: =IF(I46="","",I46/$H$46)` | 6 | J46, M46, P46, S46, V46, Y46 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R46C7*R42C4*100)` | `K46: =IF(J46="","",J46*$G$46*$D$42*100)` | 6 | K46, N46, Q46, T46, W46, Z46 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R48C8)` | `J48: =IF(I48="","",I48/$H$48)` | 6 | J48, M48, P48, S48, V48, Y48 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R48C7*R42C4*100)` | `K48: =IF(J48="","",J48*$G$48*$D$42*100)` | 6 | K48, N48, Q48, T48, W48, Z48 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R49C8)` | `J49: =IF(I49="","",I49/$H$49)` | 6 | J49, M49, P49, S49, V49, Y49 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R49C7*R42C4*100)` | `K49: =IF(J49="","",J49*$G$49*$D$42*100)` | 6 | K49, N49, Q49, T49, W49, Z49 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R50C8)` | `J50: =IF(I50="","",I50/$H$50)` | 6 | J50, M50, P50, S50, V50, Y50 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R50C7*R42C4*100)` | `K50: =IF(J50="","",J50*$G$50*$D$42*100)` | 6 | K50, N50, Q50, T50, W50, Z50 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R53C8)` | `J53: =IF(I53="","",I53/$H$53)` | 6 | J53, M53, P53, S53, V53, Y53 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R53C7*R42C4*100)` | `K53: =IF(J53="","",J53*$G$53*$D$42*100)` | 6 | K53, N53, Q53, T53, W53, Z53 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R55C8)` | `J55: =IF(I55="","",I55/$H$55)` | 6 | J55, M55, P55, S55, V55, Y55 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R55C7*R42C4*100)` | `K55: =IF(J55="","",J55*$G$55*$D$42*100)` | 6 | K55, N55, Q55, T55, W55, Z55 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R56C8)` | `J56: =IF(I56="","",I56/$H$56)` | 6 | J56, M56, P56, S56, V56, Y56 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R56C7*R42C4*100)` | `K56: =IF(J56="","",J56*$G$56*$D$42*100)` | 6 | K56, N56, Q56, T56, W56, Z56 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R57C8)` | `J57: =IF(I57="","",I57/$H$57)` | 6 | J57, M57, P57, S57, V57, Y57 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R57C7*R42C4*100)` | `K57: =IF(J57="","",J57*$G$57*$D$42*100)` | 6 | K57, N57, Q57, T57, W57, Z57 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R60C8)` | `J60: =IF(I60="","",I60/$H$60)` | 6 | J60, M60, P60, S60, V60, Y60 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R60C7*R59C4*100)` | `K60: =IF(J60="","",J60*$G$60*$D$59*100)` | 6 | K60, N60, Q60, T60, W60, Z60 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R61C8)` | `J61: =IF(I61="","",I61/$H$61)` | 6 | J61, M61, P61, S61, V61, Y61 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R61C7*R59C4*100)` | `K61: =IF(J61="","",J61*$G$61*$D$59*100)` | 6 | K61, N61, Q61, T61, W61, Z61 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R62C8)` | `J62: =IF(I62="","",I62/$H$62)` | 6 | J62, M62, P62, S62, V62, Y62 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R62C7*R59C4*100)` | `K62: =IF(J62="","",J62*$G$62*$D$59*100)` | 6 | K62, N62, Q62, T62, W62, Z62 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R63C8)` | `J63: =IF(I63="","",I63/$H$63)` | 6 | J63, M63, P63, S63, V63, Y63 |
| *(6 pola lain)* | | 24 | |

## 4. Pengesahan

| | Disusun oleh | Diperiksa oleh | Disetujui oleh |
|---|---|---|---|
| NAMA (B70) | Rubiyatun | Sekar Indraswari | Diyah Tantri F. |
| JABATAN (B74) | Improvement Research Sr. Staff | Product Improvement Section Head | Manager Product Research |

Baris 71–73 (`TANDA TANGAN`) kosong.

## 5. Layout Excel sheet `IPP Sr Staff 2026`

| Properti | Nilai |
|---|---|
| Rentang menurut Excel | A1:Z74 (nilai terisi sampai Z74) |
| Status sheet | visible |
| Zoom | 85% |
| Garis kisi | tampil |
| Default lebar kolom / tinggi baris | 9,0 / 15,0 |
| Print | area (tidak diatur); landscape; kertas 9; skala -; fit-to-page True |
| Freeze pane | tidak ada |
| Autofilter | tidak ada |
| Conditional formatting / data validation / hyperlink / komentar | 12 / 0 / 0 / 0 |
| Baris tersembunyi | 0 |
| Kolom tersembunyi | tidak ada |
| Sel digabung | 77 rentang |

**Lebar kolom:** A = 2,5; B = 5,0; C = 15,0; D = 9,0; E = 4,5; F = 46,0; G = 9,0; H = 8,0; I–J = 8,5; K = 8,0; L–M = 8,5; N = 8,0; O–P = 8,5; Q = 8,0; R–S = 8,5; T = 8,0; U–V = 8,5; W = 8,0; X–Y = 8,5; Z = 8,0.

**Tinggi baris (pt):** 2 = 22,0; 3 = 26,0; 5–7 = 19,0; 9 = 22,0; 10 = 20,0; 11–12 = 19,0; 13 = 20,0; 14–16 = 21,0; 17 = 20,0; 18–20 = 21,0; 21 = 19,0; 22 = 20,0; 23 = 21,0; 24 = 20,0; 25–27 = 21,0; 28 = 22,0; 29–34 = 19,0; 35 = 21,0; 36 = 24,0; 37 = 15,75; 39 = 22,0; 40 = 20,0; 41–42 = 19,0; 43 = 20,0; 44–46 = 21,0; 47 = 20,0; 48–50 = 21,0; 51 = 19,0; 52 = 20,0; 53 = 21,0; 54 = 20,0; 55–57 = 21,0; 58 = 22,0; 59–64 = 19,0; 65 = 21,0; 66 = 24,0; 67 = 26,0; 68 = 15,75; 69 = 22,0; 70 = 20,0; 71–73 = 18,0; 74 = 20,0.

**Palet isian sel (solid):**

| Hex | Jumlah sel | Contoh |
|---|---:|---|
| `FFFFFF` | 334 | B12, C12, D12, E14 |
| `F7FAFC` | 287 | E15, F15, G15, H15 |
| `EBF3FA` | 176 | E13, F13, G13, H13 |
| `1B365D` | 106 | B3, B10, C10, D10 |
| `DCE8F5` | 84 | B28, G28, H28, I28 |
| `FFFBEB` | 60 | I30, L30, O30, R30 |
| `F1F5F9` | 9 | B5, F5, B6, F6 |
| `D6E4F0` | 6 | E12, E21, E29, E42 |
| `2C5282` | 3 | B9, B39, B69 |

**Font pada sel terisi (nama, ukuran, bold/italic, warna):** Calibri 9.0 #1A202C ×463; Calibri 9.0 B #1A202C ×152; Calibri 9.0 B #FFFFFF ×63; Calibri 9.0 B #1B365D ×38; Calibri 10.0 B #FFFFFF ×18; Calibri 8.0 I #4A5568 ×4; Calibri 9.0 B #2D3748 ×3; Calibri 11.0 B #FFFFFF ×3.

**Format angka non-General per kolom:** D: `0%` ×6; G: `0.0%` ×20 / `0%` ×14; H: `0%` ×30; I: `0.0%` ×20; J: `0.0%` ×30; K: `0.00` ×36; L: `0.0%` ×20; M: `0.0%` ×30; N: `0.00` ×36; O: `0.0%` ×20; P: `0.0%` ×30; Q: `0.00` ×36; R: `0.0%` ×20; S: `0.0%` ×30; T: `0.00` ×36; U: `0.0%` ×20; V: `0.0%` ×30; W: `0.00` ×36; X: `0.0%` ×20; Y: `0.0%` ×30; Z: `0.00` ×36.

**Border:** 1492 sel memakai border (umumnya tipis pada tabel).

**Sel digabung (77):** B2:Z2, B3:Z3, B5:E5, F5:N5, B6:E6, F6:N6, B7:E7, F7:N7, B9:Z9, B10:B11, C10:C11, D10:D11, E10:F11, G10:G11, H10:H11, I10:K10, L10:N10, O10:Q10, R10:T10, U10:W10, X10:Z10, B12:B27, C12:C27, D12:D27, E12:Z12, E21:Z21, B28:F28, B29:B34, C29:C34, D29:D34, E29:Z29, B35:F35, B36:C36, E36:H36, B39:Z39, B40:B41, C40:C41, D40:D41, E40:F41, G40:G41, H40:H41, I40:K40, L40:N40, O40:Q40, R40:T40, U40:W40, X40:Z40, B42:B57, C42:C57, D42:D57, E42:Z42, E51:Z51, B58:F58, B59:B64, C59:C64, D59:D64, E59:Z59, B65:F65, B66:C66, E66:H66, B67:Z67, B69:F69, G69:K69, L69:P69, Q69:U69, B70:F70, G70:K70, L70:P70, Q70:U70, B71:F73, G71:K73, L71:P73, Q71:U73, B74:F74, G74:K74, L74:P74, Q74:U74.

**Conditional formatting:**

| Rentang | Jenis | Operator | Rumus | Isian | Font |
|---|---|---|---|---|---|
| J14:J27 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| J14:J27 | cellIs | between | `0.8` | `000000` | `B06000` |
| J14:J27 | cellIs | between | `0` | `000000` | `C5221F` |
| J44:J57 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| J44:J57 | cellIs | between | `0.8` | `000000` | `B06000` |
| J44:J57 | cellIs | between | `0` | `000000` | `C5221F` |
| M14:M27 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| M14:M27 | cellIs | between | `0.8` | `000000` | `B06000` |
| M14:M27 | cellIs | between | `0` | `000000` | `C5221F` |
| M44:M57 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| M44:M57 | cellIs | between | `0.8` | `000000` | `B06000` |
| M44:M57 | cellIs | between | `0` | `000000` | `C5221F` |
| P14:P27 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| P14:P27 | cellIs | between | `0.8` | `000000` | `B06000` |
| P14:P27 | cellIs | between | `0` | `000000` | `C5221F` |
| P44:P57 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| P44:P57 | cellIs | between | `0.8` | `000000` | `B06000` |
| P44:P57 | cellIs | between | `0` | `000000` | `C5221F` |
| S14:S27 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| S14:S27 | cellIs | between | `0.8` | `000000` | `B06000` |
| S14:S27 | cellIs | between | `0` | `000000` | `C5221F` |
| S44:S57 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| S44:S57 | cellIs | between | `0.8` | `000000` | `B06000` |
| S44:S57 | cellIs | between | `0` | `000000` | `C5221F` |
| V14:V27 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| V14:V27 | cellIs | between | `0.8` | `000000` | `B06000` |
| V14:V27 | cellIs | between | `0` | `000000` | `C5221F` |
| V44:V57 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| V44:V57 | cellIs | between | `0.8` | `000000` | `B06000` |
| V44:V57 | cellIs | between | `0` | `000000` | `C5221F` |
| Y14:Y27 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| Y14:Y27 | cellIs | between | `0.8` | `000000` | `B06000` |
| Y14:Y27 | cellIs | between | `0` | `000000` | `C5221F` |
| Y44:Y57 | cellIs | greaterThanOrEqual | `1` | `000000` | `137333` |
| Y44:Y57 | cellIs | between | `0.8` | `000000` | `B06000` |
| Y44:Y57 | cellIs | between | `0` | `000000` | `C5221F` |
