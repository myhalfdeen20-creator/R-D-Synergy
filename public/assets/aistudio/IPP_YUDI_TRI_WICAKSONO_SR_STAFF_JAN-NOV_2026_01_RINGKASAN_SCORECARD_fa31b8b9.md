# IPP 2140670 — YUDI TRI WICAKSONO — PR — SR STAFF — JAN–NOV 2026 (R_01)

> Bagian 1 dari 4 ekspor `IPP_2140670_-_YUDI_TRI_WICAKSONO_-_PR_-_SR_STAFF_-_JAN-NOV_2026_-_R_01__1_.xlsx`: ringkasan, aturan penilaian, dan scorecard (sheet `Sr Staff`). Bagian 2 = data project (sheet 1–3 dan `Cost Trial`); bagian 3 = kolom tersembunyi di `Sr Staff` serta sheet `npl.01` dan `SLA`; bagian 4 = enam sheet template jabatan lain (tersembunyi). Nilai formula ditulis sebagai nilai tersimpan; rumusnya didokumentasikan sebagai pola. Spesifikasi layout Excel tiap sheet ada di akhir bagian sheet itu.

## 1. Ringkasan

| Item | Nilai |
|---|---|
| Perusahaan | PT. EKA BOGAINTI |
| Dokumen | ACHIEVEMENT PERFORMANCE (IPP), periode Januari–Desember 2026; data terisi sampai November (Desember sebagian) |
| Nama | YUDI TRI WICAKSONO |
| NIK | 2140670 |
| Departemen/Jabatan | Machine, Tools, Plant, Packaging Sr Staff |
| Disusun / diperiksa / disetujui | Yudi Tri Wicaksono (Product Research) / Melia Trirachma (Sect. Head Product Research) / Diyah Tantri F. (Manager Product Research) |
| Versi | R_01 |

### Isi workbook (13 sheet)

| No | Sheet | Status | Isi |
|---:|---|---|---|
| 1 | `Sr Staff` | visible | Scorecard bulanan (Jan–Jun dan Jul–Des), rumus penilaian, tanda tangan; kolom AC–AO tersembunyi berisi panel detail; 1 chart |
| 2 | `1. Quality of MTRI` | visible | Daftar project dan indikator: A. Timeline Accuracy, B. Benefit, C. Sensory Test Level, D. Speed (per bulan) |
| 3 | `2. Productivity & Imp. Level` | visible | A. Productivity Level, B. Improvement Level (dengan 15 gambar kaizen), C. SLA |
| 4 | `3. Maintaining MTRI System Std.` | visible | Sistem compliance per project (a–j), basic principle operational compliance, documentation & filing |
| 5 | `Cost Trial` | visible | Tabel biaya trial per project 2026 dan 1 chart batang |
| 6 | `npl.01` | hidden | Data NPL (63 komentar sel; ada kesalahan #REF!) |
| 7 | `SLA` | hidden | Data SLA |
| 8 | `NPD (Section Head)` | hidden | Template skor jabatan lain |
| 9 | `NPD (Sr. Staff)` | hidden | Template skor jabatan lain |
| 10 | `Prod. Improvement (Sect. Head)` | hidden | Template skor jabatan lain (tautan ke workbook eksternal) |
| 11 | `Prod. Improvement (Sr. Staff)` | hidden | Template skor jabatan lain (tautan ke workbook eksternal) |
| 12 | `Laboran (Staff)` | hidden | Template skor jabatan lain |
| 13 | `Admin` | hidden | Template skor jabatan lain |

### Catatan penting

1. **Cara skor dihitung.** Kategori `Goals` (Business Result) berbobot 80% dan `Behavior Review` 20%. Di tiap bulan, `Value = %Ach × Bobot indikator × 0,8 × 100` dan `%Ach = Actual / Target` (target semua indikator = 1 atau 100%). `Actual` tiap bulan diambil dari kolom `L` (Act Performance) sheet 1–3 (peta sumber di bagian 3). Total bulanan = jumlah `Value`; Behavior Review (Responsiveness, Positivity, Excellence, Compassion, Teamwork, masing-masing 20%) tidak punya nilai bulanan terisi, sehingga total maksimum yang bisa dicapai di sheet ini 80.
2. **Total bulanan (nilai tersimpan):** Jan 80.00; Feb 75.76; Mar 77.19; Apr 74.72; Mei 74.08; Juni 73.80; Juli 74.70; Agu 73.85; Sep 74.55; Okt 66.18; Nov 66.75; Des 8.00 (Desember baru memuat 2 indikator, jadi belum bermakna).
3. **Documentation & Filing kosong untuk Oktober dan November.** Selnya tidak berisi angka (`R50:W50`), sehingga total Okt (66.18) dan Nov (66.75) tidak memuat 8 poin yang dimiliki bulan-bulan sebelumnya. Itu sebabnya totalnya turun dibanding September (74.55).
4. **Panel detail tersembunyi di sheet `Sr Staff` (kolom AC–AO)** berisi tabel indikator dengan PIC `NAUFAL` (121 sel) dan tanggal 2025, bukan data Yudi (hanya 0 sel `YUDI` di sana, sedangkan sheet 1–3 memuat 473). Skor di kolom B–Z **tidak** memakai panel ini; semua rumusnya menunjuk ke sheet 1–3. Isinya diekspor di file bagian 3.
5. **Delapan sheet tersembunyi** (`npl.01`, `SLA`, template jabatan lain) tidak dirujuk oleh sheet yang tampil (diekspor di file bagian 3 dan 4). Dua sheet `Prod. Improvement` punya tautan ke workbook eksternal (`2023 - IPP PRODUCT RESEARCH.04 (data untuk section). SEKAR.xlsx` dan `2023 - IPP PRODUCT RESEARCH MICHELLE.01xlsx.xlsx`, di folder Downloads pengguna lain).
6. **Chart** `Cost Trial Project 2026` (batang, sumbu `Project` dan `Biaya (Rp)`) ada di dua tempat: di sheet `Cost Trial` (K3:W24) dan di sheet `Sr Staff` (AQ9:BI32). Keduanya membaca tabel Cost Trial.
7. Pada kolom `Standard/Target` sheet 1 sebagian sel berisi tanggal penuh (mis. `2026-03-13`) dan sebagian berisi angka tanggal (mis. `13`); rumus kolom `%-Ach` (H7) menangani kedua bentuk: angka > 31 dianggap tanggal penuh, angka lain dianggap tanggal di bulan baris itu (lihat bagian 2, file kedua).

## 2. Scorecard (sheet `Sr Staff`, B1:Z63)

Dua tabel: Januari–Juni (baris 9–31) dan Juli–Desember (baris 34–56). Kolom `Baris` berisi nomor baris Excel. `Bobot` adalah bobot indikator di dalam kategori (G); bobot kategori `Goals` = 0.8 (D11 dan D36), `Behavior Review` = 0.2 (D26 dan D51).

### 2.1 Januari–Juni

| Baris | Kategori | Parameter | Bobot | Target | Jan Actual | Jan %Ach | Jan Value | Feb Actual | Feb %Ach | Feb Value | Mar Actual | Mar %Ach | Mar Value | Apr Actual | Apr %Ach | Apr Value | Mei Actual | Mei %Ach | Mei Value | Juni Actual | Juni %Ach | Juni Value |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 13 | Goals / Quality of Machine & Tools Research Improvement | a. Timeline Accuracy | 0.15 | 1 | 1 | 1 | 12 | 0.8 | 0.8 | 9.6 | 0.866666666666667 | 0.866666666666667 | 10.4 | 0.775 | 0.775 | 9.3 | 0.82 | 0.82 | 9.84 | 0.794444444444444 | 0.794444444444444 | 9.53333333333333 |
| 14 | Goals / Quality of Machine & Tools Research Improvement | b. Benefit of Machine & Tools Research Improvement | 0.15 | 1 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 |
| 15 | Goals / Quality of Machine & Tools Research Improvement | c. Sensoric Test level | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |
| 16 | Goals / Quality of Machine & Tools Research Improvement | d. Speed of Machine & Tools Research Improvement | 0.1 | 1 | 1 | 1 | 8 | 0.8 | 0.8 | 6.4 | 0.866666666666667 | 0.866666666666667 | 6.93333333333333 | 0.775 | 0.775 | 6.2 | 0.82 | 0.82 | 6.56 | 0.794444444444444 | 0.794444444444444 | 6.35555555555556 |
| 18 | Goals / Productivity & Improvement Level | a. Productivity level | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 0.8 | 0.8 | 6.4 | 0.833333333333333 | 0.833333333333333 | 6.66666666666667 |
| 19 | Goals / Productivity & Improvement Level | b. Improvement level | 0.05 | 1 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 |
| 20 | Goals / Productivity & Improvement Level | c. SLA | 0.05 | 1 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 |
| 23 | Goals / Business Process/Initiatives / Maintaining 'Machine & Tools Research Improvement System' Standar | a. Sistem Compliance | 0.1 | 1 | 1 | 1 | 8 | 0.970238095238095 | 0.970238095238095 | 7.76190476190476 | 0.982142857142857 | 0.982142857142857 | 7.85714285714286 | 0.902432712215321 | 0.902432712215321 | 7.21946169772257 | 0.910238095238095 | 0.910238095238095 | 7.28190476190476 | 0.90610599078341 | 0.90610599078341 | 7.24884792626728 |
| 24 | Goals / Business Process/Initiatives / Maintaining 'Machine & Tools Research Improvement System' Standar | b. Basic Principle Operational Compliance | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |
| 25 | Goals / Business Process/Initiatives / Maintaining 'Machine & Tools Research Improvement System' Standar | c. Documentation & Filing | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |
| 26 | Behavior Review | Responsiveness | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 27 | Behavior Review | Positivity | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 28 | Behavior Review | Excellence | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 29 | Behavior Review | Compassion | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 30 | Behavior Review | Teamwork | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| **TOTAL** | | | | |  |  | **80** |  |  | **75.7619047619048** |  |  | **77.1904761904762** |  |  | **74.7194616977226** |  |  | **74.0819047619048** |  |  | **73.8044034818228** |

### 2.2 Juli–Desember

| Baris | Kategori | Parameter | Bobot | Target | Juli Actual | Juli %Ach | Juli Value | Aug Actual | Aug %Ach | Aug Value | Sept Actual | Sept %Ach | Sept Value | Okt Actual | Okt %Ach | Okt Value | Nov Actual | Nov %Ach | Nov Value | Des Actual | Des %Ach | Des Value |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 38 | Goals / Quality of Machine & Tools Research Improvement | a. Timeline Accuracy | 0.15 | 1 | 0.823809523809524 | 0.823809523809524 | 9.88571428571428 | 0.783333333333333 | 0.783333333333333 | 9.4 | 0.807407407407407 | 0.807407407407407 | 9.68888888888889 | 0.786666666666667 | 0.786666666666667 | 9.44 | 0.806060606060606 | 0.806060606060606 | 9.67272727272727 |  |  |  |
| 39 | Goals / Quality of Machine & Tools Research Improvement | b. Benefit of Machine & Tools Research Improvement | 0.15 | 1 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 | 1 | 1 | 12 |  |  |  |
| 40 | Goals / Quality of Machine & Tools Research Improvement | c. Sensoric Test level | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |  |  |  |
| 41 | Goals / Quality of Machine & Tools Research Improvement | d. Speed of Machine & Tools Research Improvement | 0.1 | 1 | 0.823809523809524 | 0.823809523809524 | 6.59047619047619 | 0.783333333333333 | 0.783333333333333 | 6.26666666666667 | 0.807407407407407 | 0.807407407407407 | 6.45925925925926 | 0.786666666666667 | 0.786666666666667 | 6.29333333333333 | 0.806060606060606 | 0.806060606060606 | 6.44848484848485 |  |  |  |
| 43 | Goals / Productivity & Improvement Level | a. Productivity level | 0.1 | 1 | 0.857142857142857 | 0.857142857142857 | 6.85714285714286 | 0.875 | 0.875 | 7 | 0.888888888888889 | 0.888888888888889 | 7.11111111111111 | 0.9 | 0.9 | 7.2 | 0.909090909090909 | 0.909090909090909 | 7.27272727272727 |  |  |  |
| 44 | Goals / Productivity & Improvement Level | b. Improvement level | 0.05 | 1 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 |
| 45 | Goals / Productivity & Improvement Level | c. SLA | 0.05 | 1 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 | 1 | 1 | 4 |
| 48 | Goals / Business Process/Initiatives / Maintaining 'Machine & Tools Research Improvement System' Standar | a. Sistem Compliance | 0.1 | 1 | 0.921332046332046 | 0.921332046332046 | 7.37065637065637 | 0.898344947735192 | 0.898344947735192 | 7.18675958188153 | 0.911322188449848 | 0.911322188449848 | 7.29057750759879 | 0.906112637362637 | 0.906112637362637 | 7.2489010989011 | 0.919810267857143 | 0.919810267857143 | 7.35848214285714 |  |  |  |
| 49 | Goals / Business Process/Initiatives / Maintaining 'Machine & Tools Research Improvement System' Standar | b. Basic Principle Operational Compliance | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |  |  |  |
| 50 | Goals / Business Process/Initiatives / Maintaining 'Machine & Tools Research Improvement System' Standar | c. Documentation & Filing | 0.1 | 1 | 1 | 1 | 8 | 1 | 1 | 8 | 1 | 1 | 8 |  |  |  |  |  |  |  |  |  |
| 51 | Behavior Review | Responsiveness | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 52 | Behavior Review | Positivity | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 53 | Behavior Review | Excellence | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 54 | Behavior Review | Compassion | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| 55 | Behavior Review | Teamwork | 0.2 | 1 | | | | | | | | | | | | | | | | | | |
| **TOTAL** | | | | |  |  | **74.7039897039897** |  |  | **73.8534262485482** |  |  | **74.549836766858** |  |  | **66.1822344322344** |  |  | **66.7524215367965** |  |  | **8** |

Catatan: pada `TOTAL`, hanya kolom `Value` yang berisi jumlah (rumus `SUM` baris 13–30 dan 38–55). Total Desember (`Z56`) memakai `IF(COUNT(Z38:Z55)=0,"",SUM(...))`.

## 3. Peta sumber nilai bulanan

Sel `Actual` tiap bulan di scorecard adalah rumus yang membaca satu sel di sheet data. `S1` = `1. Quality of MTRI`, `S2` = `2. Productivity & Imp. Level`, `S3` = `3. Maintaining MTRI System Std.`; semuanya kolom `L` (Act Performance). Dari Juli, rumus dibungkus `IF(sumber="","",sumber)` sehingga bulan yang belum terisi tampil kosong.

| Parameter | Baris | Jan | Feb | Mar | Apr | Mei | Juni | Baris (Jul–Des) | Juli | Agu | Sep | Okt | Nov | Des |
|---|---:|---|---|---|---|---|---|---:|---|---|---|---|---|---|
| a. Timeline Accuracy | 13 | S1!L7 | S1!L12 | S1!L18 | S1!L25 | S1!L34 | S1!L37 | 38 | S1!L44 | S1!L51 | S1!L56 | S1!L63 | S1!L69 | S1!L82 |
| b. Benefit of Machine & Tools Research Improvement | 14 | S1!L92 | S1!L96 | S1!L101 | S1!L107 | S1!L115 | S1!L117 | 39 | S1!L123 | S1!L129 | S1!L133 | S1!L139 | S1!L144 | S1!L156 |
| c. Sensoric Test level | 15 | S1!L165 | S1!L169 | S1!L174 | S1!L180 | S1!L188 | S1!L190 | 40 | S1!L196 | S1!L202 | S1!L206 | S1!L212 | S1!L217 | S1!L229 |
| d. Speed of Machine & Tools Research Improvement | 16 | S1!L239 | S1!L243 | S1!L248 | S1!L254 | S1!L262 | S1!L264 | 41 | S1!L270 | S1!L276 | S1!L280 | S1!L286 | S1!L291 | S1!L303 |
| a. Productivity level | 18 | S2!L7 | S2!L8 | S2!L9 | S2!L10 | S2!L11 | S2!L12 | 43 | S2!L13 | S2!L14 | S2!L15 | S2!L16 | S2!L17 | S2!L18 |
| b. Improvement level | 19 | S2!L22 | S2!L23 | S2!L24 | S2!L25 | S2!L26 | S2!L28 | 44 | S2!L29 | S2!L30 | S2!L31 | S2!L32 | S2!L33 | S2!L34 |
| c. SLA | 20 | S2!L38 | S2!L40 | S2!L43 | S2!L47 | S2!L49 | S2!L50 | 45 | S2!L51 | S2!L54 | S2!L57 | S2!L58 | S2!L59 | S2!L60 |
| a. Sistem Compliance | 23 | S3!L31 | S3!L74 | S3!L125 | S3!L192 | S3!L200 | S3!L255 | 48 | S3!L304 | S3!L333 | S3!L378 | S3!L420 | S3!L514 | S3!L562 |
| b. Basic Principle Operational Compliance | 24 | S3!L573 | S3!L582 | S3!L593 | S3!L606 | S3!L624 | S3!L629 | 49 | S3!L642 | S3!L655 | S3!L664 | S3!L677 | S3!L688 | S3!L713 |
| c. Documentation & Filing | 25 | S3!L729 | S3!L729 | S3!L729 | S3!L730 | S3!L730 | S3!L730 | 50 | S3!L731 | S3!L731 | S3!L731 | S3!L732 | S3!L732 | S3!L732 |

### Pola rumus lain di scorecard

| Pola (relatif: R[±baris]C[±kolom]) | Contoh | Jml | Sel |
|---|---|---:|---|
| `=SUM(R[-18]C[0]:R[-1]C[0])` | `K31: =SUM(K13:K30)` | 11 | K31, K56, N31, N56, Q31, Q56, T31, T56, W31, W56 (+1 rentang) |
| `=R[0]C[-1]/R[0]C[-2]` | `J13: =I13/H13` | 10 | J13:J16, J18:J20, J23:J25 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R39C8)` | `J39: =IF(I39="","",I39/$H$39)` | 6 | J39, M39, P39, S39, V39, Y39 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R39C7*R36C4*100)` | `K39: =IF(J39="","",J39*$G$39*$D$36*100)` | 6 | K39, N39, Q39, T39, W39, Z39 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R40C8)` | `J40: =IF(I40="","",I40/$H$40)` | 6 | J40, M40, P40, S40, V40, Y40 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R40C7*R36C4*100)` | `K40: =IF(J40="","",J40*$G$40*$D$36*100)` | 6 | K40, N40, Q40, T40, W40, Z40 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R44C8)` | `J44: =IF(I44="","",I44/$H$44)` | 6 | J44, M44, P44, S44, V44, Y44 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R44C7*R36C4*100)` | `K44: =IF(J44="","",J44*$G$44*$D$36*100)` | 6 | K44, N44, Q44, T44, W44, Z44 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R45C8)` | `J45: =IF(I45="","",I45/$H$45)` | 6 | J45, M45, P45, S45, V45, Y45 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R45C7*R36C4*100)` | `K45: =IF(J45="","",J45*$G$45*$D$36*100)` | 6 | K45, N45, Q45, T45, W45, Z45 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R49C8)` | `J49: =IF(I49="","",I49/$H$49)` | 6 | J49, M49, P49, S49, V49, Y49 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R49C7*R36C4*100)` | `K49: =IF(J49="","",J49*$G$49*$D$36*100)` | 6 | K49, N49, Q49, T49, W49, Z49 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R50C8)` | `J50: =IF(I50="","",I50/$H$50)` | 6 | J50, M50, P50, S50, V50, Y50 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R50C7*R36C4*100)` | `K50: =IF(J50="","",J50*$G$50*$D$36*100)` | 6 | K50, N50, Q50, T50, W50, Z50 |
| `=R[0]C[-1]/R13C8` | `M13: =L13/$H$13` | 5 | M13, P13, S13, V13, Y13 |
| `=R[0]C[-1]*R13C7*R11C4*100` | `N13: =M13*$G$13*$D$11*100` | 5 | N13, Q13, T13, W13, Z13 |
| `=R[0]C[-1]/R14C8` | `M14: =L14/$H$14` | 5 | M14, P14, S14, V14, Y14 |
| `=R[0]C[-1]*R14C7*R11C4*100` | `N14: =M14*$G$14*$D$11*100` | 5 | N14, Q14, T14, W14, Z14 |
| `=R[0]C[-1]/R15C8` | `M15: =L15/$H$15` | 5 | M15, P15, S15, V15, Y15 |
| `=R[0]C[-1]*R15C7*R11C4*100` | `N15: =M15*$G$15*$D$11*100` | 5 | N15, Q15, T15, W15, Z15 |
| `=R[0]C[-1]/R16C8` | `M16: =L16/$H$16` | 5 | M16, P16, S16, V16, Y16 |
| `=R[0]C[-1]*R16C7*R11C4*100` | `N16: =M16*$G$16*$D$11*100` | 5 | N16, Q16, T16, W16, Z16 |
| `=R[0]C[-1]/R18C8` | `M18: =L18/$H$18` | 5 | M18, P18, S18, V18, Y18 |
| `=R[0]C[-1]*R18C7*R11C4*100` | `N18: =M18*$G$18*$D$11*100` | 5 | N18, Q18, T18, W18, Z18 |
| `=R[0]C[-1]/R19C8` | `M19: =L19/$H$19` | 5 | M19, P19, S19, V19, Y19 |
| `=R[0]C[-1]*R19C7*R11C4*100` | `N19: =M19*$G$19*$D$11*100` | 5 | N19, Q19, T19, W19, Z19 |
| `=R[0]C[-1]/R20C8` | `M20: =L20/$H$20` | 5 | M20, P20, S20, V20, Y20 |
| `=R[0]C[-1]*R20C7*R11C4*100` | `N20: =M20*$G$20*$D$11*100` | 5 | N20, Q20, T20, W20, Z20 |
| `=R[0]C[-1]/R23C8` | `M23: =L23/$H$23` | 5 | M23, P23, S23, V23, Y23 |
| `=R[0]C[-1]*R23C7*R11C4*100` | `N23: =M23*$G$23*$D$11*100` | 5 | N23, Q23, T23, W23, Z23 |
| `=R[0]C[-1]/R24C8` | `M24: =L24/$H$24` | 5 | M24, P24, S24, V24, Y24 |
| `=R[0]C[-1]*R24C7*R11C4*100` | `N24: =M24*$G$24*$D$11*100` | 5 | N24, Q24, T24, W24, Z24 |
| `=R[0]C[-1]/R25C8` | `M25: =L25/$H$25` | 5 | M25, P25, S25, V25, Y25 |
| `=R[0]C[-1]*R25C7*R11C4*100` | `N25: =M25*$G$25*$D$11*100` | 5 | N25, Q25, T25, W25, Z25 |
| `=R[0]C[-1]/R38C8` | `J38: =I38/$H$38` | 5 | J38, M38, P38, S38, V38 |
| `=R[0]C[-1]*R38C7*R36C4*100` | `K38: =J38*$G$38*$D$36*100` | 5 | K38, N38, Q38, T38, W38 |
| `=R[0]C[-1]/R41C8` | `J41: =I41/$H$41` | 5 | J41, M41, P41, S41, V41 |
| `=R[0]C[-1]*R41C7*R36C4*100` | `K41: =J41*$G$41*$D$36*100` | 5 | K41, N41, Q41, T41, W41 |
| `=R[0]C[-1]/R43C8` | `J43: =I43/$H$43` | 5 | J43, M43, P43, S43, V43 |
| `=R[0]C[-1]*R43C7*R36C4*100` | `K43: =J43*$G$43*$D$36*100` | 5 | K43, N43, Q43, T43, W43 |
| `=R[0]C[-1]/R48C8` | `J48: =I48/$H$48` | 5 | J48, M48, P48, S48, V48 |
| `=R[0]C[-1]*R48C7*R36C4*100` | `K48: =J48*$G$48*$D$36*100` | 5 | K48, N48, Q48, T48, W48 |
| `=SUM(R[-20]C[0]:R[-1]C[0])` | `D31: =SUM(D11:D30)` | 2 | D31, D56 |
| `=SUM(R[5]C[0]:R[18]C[0])` | `G7: =SUM(G12:G25)` | 1 | G7 |
| `=R[0]C[-1]*R[0]C[-4]*R[-2]C[-7]*100` | `K13: =J13*G13*D11*100` | 1 | K13 |
| `=R[0]C[-1]*R[0]C[-4]*R[-3]C[-7]*100` | `K14: =J14*G14*D11*100` | 1 | K14 |
| `=R[0]C[-1]*R[0]C[-4]*R[-4]C[-7]*100` | `K15: =J15*G15*D11*100` | 1 | K15 |
| `=R[0]C[-1]*R[0]C[-4]*R[-5]C[-7]*100` | `K16: =J16*G16*D11*100` | 1 | K16 |
| `=R[0]C[-1]*R[0]C[-4]*R[-7]C[-7]*100` | `K18: =J18*G18*D11*100` | 1 | K18 |
| `=R[0]C[-1]*R[0]C[-4]*R[-8]C[-7]*100` | `K19: =J19*G19*D11*100` | 1 | K19 |
| `=R[0]C[-1]*R[0]C[-4]*R[-9]C[-7]*100` | `K20: =J20*G20*D11*100` | 1 | K20 |
| `=R[0]C[-1]*R[0]C[-4]*R[-12]C[-7]*100` | `K23: =J23*G23*D11*100` | 1 | K23 |
| `=R[0]C[-1]*R[0]C[-4]*R[-13]C[-7]*100` | `K24: =J24*G24*D11*100` | 1 | K24 |
| `=R[0]C[-1]*R[0]C[-4]*R[-14]C[-7]*100` | `K25: =J25*G25*D11*100` | 1 | K25 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R38C8)` | `Y38: =IF(X38="","",X38/$H$38)` | 1 | Y38 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R38C7*R36C4*100)` | `Z38: =IF(Y38="","",Y38*$G$38*$D$36*100)` | 1 | Z38 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R41C8)` | `Y41: =IF(X41="","",X41/$H$41)` | 1 | Y41 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R41C7*R36C4*100)` | `Z41: =IF(Y41="","",Y41*$G$41*$D$36*100)` | 1 | Z41 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R43C8)` | `Y43: =IF(X43="","",X43/$H$43)` | 1 | Y43 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]*R43C7*R36C4*100)` | `Z43: =IF(Y43="","",Y43*$G$43*$D$36*100)` | 1 | Z43 |
| *(3 pola lain)* | | 3 | |

## 4. Tanda tangan

| | Disusun oleh | Diperiksa oleh | Disetujui |
|---|---|---|---|
| NAMA (G60) | Yudi Tri Wicaksono | Melia Trirachma | Diyah Tantri F. |
| JABATAN (G63) | Product Research | Sect. Head Product Research | Manager Product Research |

Baris 62 (`TANDA TANGAN`, tinggi 79 pt) berisi tiga gambar tanda tangan (JPEG/PNG) yang ditempel di area I62:K62, L62:N62, dan O62:Q62. Gambar tanda tangan tidak disertakan di ekspor ini.

## 5. Layout Excel sheet `Sr Staff` (area terlihat B1:Z63)

| Properti | Nilai |
|---|---|
| Rentang menurut Excel | A1:AN379 (nilai terisi sampai Z63) |
| Status sheet | visible |
| Zoom | 50% |
| Garis kisi | tampil |
| Default lebar kolom / tinggi baris | 9,16 / 15,5 |
| Print | area (tidak diatur); portrait; kertas 9; skala -; fit-to-page None |
| Freeze pane | tidak ada |
| Autofilter | tidak ada |
| Conditional formatting / data validation / hyperlink / komentar | 0 / 0 / 0 / 0 |
| Baris tersembunyi | 0 |
| Kolom tersembunyi | AC, AD, AE, AF, AG, AH, AI, AJ, AK, AL, AM, AN, AO |
| Sel digabung | 206 rentang |

**Lebar kolom:** A = 5,53; B = 6,84; C = 27,66; D = 16,52; E = 5,0; F = 107,52; G = 18,66; H = 15,84; I–N = 15,0; O–Y = 15,34; Z = 18,16; AA = 9,16; AB = 2,84.

**Tinggi baris (pt):** 3–6 = 23,0; 7 = 31,0; 8–9 = 23,0; 10 = 32,25; 11 = 27,0; 12–20 = 23,0; 21 = 24,0; 22–28 = 23,0; 29 = 20,0; 30–31 = 23,0; 32 = 25,5; 33–36 = 23,0; 37 = 21,75; 38 = 23,0; 39–40 = 22,0; 41–43 = 21,0; 44 = 23,0; 45 = 31,0; 46 = 39,0; 47–57 = 23,0; 58 = 24,0; 59–61 = 23,0; 62 = 79,0; 63 = 23,0.

**Palet isian sel (solid):**

| Hex | Jumlah sel | Contoh |
|---|---:|---|
| `FFFFFF` | 246 | A3, B3, G3, H3 |
| `8EB4E3` | 60 | B9, C9, D9, E9 |
| `FCD5B5` | 12 | K31, N31, Q31, T31 |

**Font pada sel terisi (nama, ukuran, bold/italic, warna):** Roboto Light 16.0 #000000 ×367; Roboto Light 16.0 B #000000 ×145; Roboto Light 16.0 B ×60; Roboto Light 14.0 #000000 ×12; Roboto Light 11.0 B #000000 ×1.

**Format angka non-General per kolom:** D: `0%` ×6; G: `0%` ×31; H: `0%` ×30; I: `0%` ×20; J: `0%` ×20; K: `0.00` ×22; L: `0%` ×20; M: `0%` ×20; N: `0.00` ×22; O: `0%` ×20; P: `0%` ×20; Q: `0.00` ×22; R: `0%` ×20; S: `0%` ×20; T: `0.00` ×22; U: `0%` ×20; V: `0%` ×20; W: `0.00` ×22; X: `0%` ×20; Y: `0%` ×20; Z: `0.00` ×22.

**Border:** 1188 sel memakai border (umumnya tipis pada tabel).

**Sel digabung (206):** A1:C1, B2:C2, B3:F3, B4:C4, B5:D5, E5:F5, B6:D6, E6:F6, B7:D7, E7:F7, B8:C8, AL8:AL10, AN8:AN10, B9:B10, C9:C10, D9:D10, E9:F10, G9:G10, H9:H10, I9:K9, L9:N9, O9:Q9, R9:T9, U9:W9, X9:Z9, B11:B25, C11:C25, D11:D25, E11:F11, AL11:AL14, AN11:AN14, AL15:AL19, AN15:AN19, AL20:AL23, AN20:AN23, E21:F21, AL24:AL26, AN24:AN26, B26:B30, C26:C30, D26:D30, B31:C31, B34:B35, C34:C35, D34:D35, E34:F35, G34:G35, H34:H35, I34:K34, L34:N34, O34:Q34, R34:T34, U34:W34, X34:Z34, B36:B50, C36:C50, D36:D50, E36:F36, E46:F46, B51:B55, C51:C55, D51:D55, AL54:AL56, AN54:AN56, B56:C56, AL57:AL60, AN57:AN60, G60:H61, I60:K60, L60:N60, O60:Q60, I61:K61, L61:N61, O61:Q61, AL61:AL65, AN61:AN65, G62:H62, I62:K62, L62:N62, O62:Q62, G63:H63, I63:K63, L63:N63, O63:Q63, AL66:AL69, AN66:AN69, AL70:AL74, AN70:AN74, AL99:AL100, AN99:AN100, AD101:AN101, AL102:AL103, AN102:AN103, AD104:AN104, AD106:AN106, AL107:AL110, AN107:AN110, AD111:AN111, AL112:AL114, AN112:AN114, AF121:AF130, AL122:AL130, AN122:AN130, AF132:AF138, AL132:AL138, AN132:AN138, AF140:AF148, AL140:AL148, AN140:AN148, AD149:AN149, AF151:AF159, AL151:AL159, AN151:AN159, AF161:AF169, AL161:AL169, AN161:AN169, AF171:AF179, AL171:AL179, AM171:AM179, AN171:AN179, AF181:AF189, AL181:AL189, AN181:AN189, AD190:AN190, AF192:AF200, AL192:AL200, AM192:AM200, AN192:AN200, AF202:AF210, AL202:AL210, AN202:AN210, AF212:AF220, AL212:AL220, AN212:AN220, AF222:AF230, AL222:AL230, AN222:AN230, AF232:AF238, AL232:AL238, AN232:AN238, AD239:AN239, AF241:AF247, AL241:AL247, AM241:AM247, AN241:AN247, AF249:AF254, AL249:AL254, AN249:AN254, AF256:AF262, AL256:AL262, AN256:AN262, AF264:AF266, AL264:AL266, AN264:AN266, AD267:AN267, AF269:AF275, AL269:AL275, AM269:AM275, AN269:AN275, AF277:AF283, AL277:AL283, AN277:AN283, AF285:AF293, AL285:AL293, AN285:AN293, AF295:AF302, AL295:AL302, AN295:AN302, AF304:AF310, AL304:AL310, AN304:AN310, AF316:AF318, AL316:AL323, AN316:AN323, AF319:AF320, AF321:AF323, AD324:AN324, AF325:AF329, AL325:AL336, AN325:AN336, AF330:AF331, AF332:AF334, AF335:AF336, AD337:AN337, AF338:AF340, AL338:AL348, AN338:AN348, AF341:AF342, AF343:AF344, AF345:AF346, AF347:AF348, AD349:AN349, AF350:AF351, AL350:AL358, AN350:AN358, AF352:AF354, AF355:AF356, AF357:AF358, AD359:AN359, AF360:AF361, AL360:AL373, AN360:AN373, AF362:AF363, AF364:AF367, AF368:AF371, AF372:AF373.

**Chart (di sheet ini):** batang (`barChart`) berjudul `Cost Trial Project 2026`, judul sumbu `Project` dan `Biaya (Rp)`; anchor dari kolom AQ baris 9 sampai kolom BI baris 32. Data: kategori `'Cost Trial'!$I$14:$I$24`, nilai `'Cost Trial'!$J$14:$J$24`, nama seri `'Cost Trial'!$J$13`.
**Gambar:** 3 gambar tanda tangan di baris 62 (lihat bagian 4).
