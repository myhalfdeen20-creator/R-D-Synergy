# IPP 2140670 — YUDI TRI WICAKSONO — PR — SR STAFF — JAN–NOV 2026 (R_01)

> Bagian 2 dari 4: data project (sheet `1. Quality of MTRI`, `2. Productivity & Imp. Level`, `3. Maintaining MTRI System Std.`) dan sheet `Cost Trial`. Tiap sheet ditulis sebagai tabel kisi: kolom `Baris` = nomor baris Excel, kolom berikutnya = huruf kolom Excel; baris yang seluruhnya kosong dilewati; teks tebal = baris judul bagian. Nilai formula ditulis sebagai nilai tersimpan (rumus yang hasilnya kosong ditampilkan kosong); rumusnya ada di tabel pola per sheet. Untuk sel gabungan, nilai ada di sel kiri-atas dan sel lain kosong. Aturan skor ada di bagian 1.

## 1. Sheet `1. Quality of MTRI`

Kolom (baris header 6, 91, 164, 238): `B` No, `C` PROJECT/INDIKATOR, `D` PIC, `E` Standard/Target, `F` Bulan, `G` Ach/Actual, `H` %-Ach, `I` Indeks, `J` Achievement per bulan, `K` Keterangan, `L` Act Performance. Bagian: A. Timeline Accuracy (baris 4–87), B. Benefit of Machine & Tools Research Improvement (90–161), C. Sensory Test Level (163–234), D. Speed of Machine & Tools Research Improvement (237–308).
Rumus `%-Ach` (H7, bagian A) lengkap: `=IF(OR(E7="",G7=""),"",IF(IF(G7>31,G7,DATE(2026,MATCH(F7,{"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"},0),G7))<=IF(E7>31,E7,DATE(2026,MATCH(F7,{"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"},0),E7)),1,0))`. `J` (di baris pertama tiap kelompok bulan) = rata-rata `I` kelompok itu; `L` = rata-rata `J` kumulatif dari baris 7 sampai akhir kelompok; kolom `L` inilah yang dibaca scorecard.
Baris 82–87 (Desember) dan sebagian baris bagian B–D masih kosong (belum diisi).

### 1.1 Isi (A2:L308, 290 baris terisi)

| Baris | A | B | C | D | E | F | G | H | I | J | K | L |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | 1 | Quality of Machine & Tools Research Improvement |  |  |  |  |  |  |  |  |  |  |
| 4 |  | **TOOLS** |  |  |  |  |  |  |  |  |  |  |
| 5 |  | **A. TIMELINE ACCURACY** |  |  |  |  |  |  |  |  |  |  |
| 6 |  | No | PROJECT | PIC | Standard/Target / (Tgl Pelaks) | Bulan | Ach / (tgl Pelaks) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 7 |  | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | YUDI | 15 | Januari | 13 | 1 | 1 | 1 |  | 1 |
| 8 |  | 2 | ALTERNATIF PAPERBOWL 600ML | YUDI | 19 | Januari | 19 | 1 | 1 |  |  |  |
| 9 |  | 3 | ALTERNATIF SEDOTAN KONYAKU | YUDI | 26 | Januari | 26 | 1 | 1 |  |  |  |
| 10 |  | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | YUDI | 21 | Januari | 20 | 1 | 1 |  |  |  |
| 12 |  | 5 | SUPPORT PROJECT QUALITY / 1. PRODUCT KNOWLEDGE TO ONT & QA (REFRESHMENT MENU EXISTING) / 2. PENDAMPINGAN PRAKTEK / 3. MONITORING & VERIFIKASI PROSES TRAINING AM KE PIC STORE | YUDI | 27 | Februari | 20 | 1 | 1 | 0.6 |  | 0.8 |
| 13 |  | 6 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | YUDI | 2026-03-13 | Februari | 13 | 1 | 1 |  |  |  |
| 14 |  | 7 | TRIAL MESIN STANDING SEALER - GETRA / PLANT 2 | YUDI | 13 | Februari | 22 | 0 | 0 |  |  |  |
| 15 |  | 8 | PAN HARD ANODIZED MAXIM / size 36 cm | YUDI | 2026-03-06 | Februari | 24 | 1 | 1 |  |  |  |
| 16 |  | 9 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | YUDI | 19 | Februari | 24 | 0 | 0 |  |  |  |
| 18 |  | 10 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | YUDI | 31 | Maret | 31 | 1 | 1 | 1 |  | 0.866666666666667 |
| 19 |  | 11 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | YUDI | 18 | Maret | 18 | 1 | 1 |  |  |  |
| 20 |  | 12 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | YUDI | 2026-06-30 | Maret | 11 | 1 | 1 |  |  |  |
| 21 |  | 13 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA | YUDI | 6 | Maret | 5 | 1 | 1 |  |  |  |
| 22 |  | 14 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA | YUDI | 6 | Maret | 5 | 1 | 1 |  |  |  |
| 23 |  | 15 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY | YUDI | 18 | Maret | 18 | 1 | 1 |  |  |  |
| 25 |  | 16 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | YUDI | 2026-03-31 | April | 30 | 0 | 0 | 0.5 |  | 0.775 |
| 26 |  | 17 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | YUDI | 10 | April | 6 | 1 | 1 |  |  |  |
| 27 |  | 18 | PAN HARD ANODIZED MAXIM size 32 cm | YUDI | 2026-03-31 | April | 17 | 0 | 0 |  |  |  |
| 28 |  | 19 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | YUDI | 10 | April | 10 | 1 | 1 |  |  |  |
| 29 |  | 20 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | YUDI | 30 | April | 30 | 1 | 1 |  |  |  |
| 30 |  | 21 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS | YUDI | 11 | April | 17 | 0 | 0 |  |  |  |
| 31 |  | 22 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS | YUDI | 11 | April | 17 | 0 | 0 |  |  |  |
| 32 |  | 23 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | YUDI | 17 | April | 17 | 1 | 1 |  |  |  |
| 34 |  | 24 | IMPROVEMENT MENU TERIYAKI / 1. GLAZING SAUCE TERIYAKI / 2. RM BOILED BEFORE MARINASI | YUDI | 29 | Mei | 29 | 1 | 1 | 1 |  | 0.82 |
| 35 |  | 25 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | YUDI | 2026-06-02 | Mei | 29 | 1 | 1 |  |  |  |
| 37 |  | 26 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | YUDI | 5 | Juni | 5 | 1 | 1 | 0.666666666666667 |  | 0.794444444444444 |
| 38 |  | 27 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | YUDI | 12 | Juni | 12 | 1 | 1 |  |  |  |
| 39 |  | 28 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | YUDI | 30 | Juni | 30 | 1 | 1 |  |  |  |
| 40 |  | 29 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | YUDI | 26 | Juni | 22 | 1 | 1 |  |  |  |
| 41 |  | 30 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | YUDI | 5 | Juni | 9 | 0 | 0 |  |  |  |
| 42 |  | 31 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | YUDI | 5 | Juni | 9 | 0 | 0 |  |  |  |
| 44 |  | 32 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | YUDI | 10 | Juli | 6 | 1 | 1 | 1 |  | 0.823809523809524 |
| 45 |  | 33 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | YUDI | 10 | Juli | 7 | 1 | 1 |  |  |  |
| 46 |  | 34 | ALT PISAU 19 CM / CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | YUDI | 24 | Juli | 24 | 1 | 1 |  |  |  |
| 47 |  | 35 | ALT PISAU 22 CM / CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | YUDI | 24 | Juli | 24 | 1 | 1 |  |  |  |
| 48 |  | 36 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) / EXTEND PROCESS | YUDI | 31 | Juli | 31 | 1 | 1 |  |  |  |
| 49 |  | 37 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | YUDI | 31 | Juli | 31 | 1 | 1 |  |  |  |
| 51 |  | 38 | PILOT STORE PAN HARD ANODIZED DI 5 STORE / TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) | YUDI | 7 | Agustus | 11 | 0 | 0 | 0.5 |  | 0.783333333333333 |
| 52 |  | 39 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | 7 | Agustus | 12 | 0 | 0 |  |  |  |
| 53 |  | 40 | OUTER BOX PREMIUM - PT POLA PAPERINDO | YUDI | 12 | Agustus | 12 | 1 | 1 |  |  |  |
| 54 |  | 41 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | YUDI | 12 | Agustus | 12 | 1 | 1 |  |  |  |
| 56 |  | 42 | PAN COATING CERAMIC SIZE 26 CM | YUDI | 9 | September | 4 | 1 | 1 | 1 |  | 0.807407407407407 |
| 57 |  | 43 | LAB TRIAL INISIASI RETORT / YAKIMESHI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 30 | September | 11 | 1 | 1 |  |  |  |
| 58 |  | 44 | LAB TRIAL INISIASI RETORT / NASI UDUK FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 30 | September | 11 | 1 | 1 |  |  |  |
| 59 |  | 45 | LAB TRIAL INISIASI RETORT / NASI KUNING FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 30 | September | 11 | 1 | 1 |  |  |  |
| 60 |  | 46 | LAB TRIAL INISIASI RETORT / KETCHUP RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 30 | September | 11 | 1 | 1 |  |  |  |
| 61 |  | 47 | LAB TRIAL INISIASI RETORT / GARLIC RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 30 | September | 11 | 1 | 1 |  |  |  |
| 63 |  | 48 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL | YUDI | 30 | Oktober | 5 | 1 | 1 | 0.6 |  | 0.786666666666667 |
| 64 |  | 49 | ULTRASONIC TOOLS KIT - PT DJT | YUDI | 9 | Oktober | 5 | 1 | 1 |  |  |  |
| 65 |  | 50 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA | YUDI | 9 | Oktober | 7 | 1 | 1 |  |  |  |
| 66 |  | 51 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | 16 | Oktober | 21 | 0 | 0 |  |  |  |
| 67 |  | 52 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | YUDI | 23 | Oktober | 2026-11-06 | 0 | 0 |  |  |  |
| 69 |  | 53 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | YUDI | 13 | November | 12 | 1 | 1 | 1 |  | 0.806060606060606 |
| 70 |  | 54 | PAN COATING CERAMIC SIZE 36 CM - PT MAXIM | YUDI | 30 | November | 25 | 1 | 1 |  |  |  |
| 71 |  | 55 | PAN COATING PTFE SIZE 36 CM - PT MAXIM | YUDI | 30 | November | 25 | 1 | 1 |  |  |  |
| 72 |  | 56 | PAN COATING CERAMIC SIZE 32 CM - PT MAXIM | YUDI | 30 | November | 25 | 1 | 1 |  |  |  |
| 73 |  | 57 | PAN COATING PTFE SIZE 32 CM - PT MAXIM | YUDI | 30 | November | 25 | 1 | 1 |  |  |  |
| 74 |  | 58 | CETAKAN NASI (4 BENTUK) UNTUK HOKBEN TRIP | YUDI | 30 | November | 27 | 1 | 1 |  |  |  |
| 75 |  | 59 | NEW DINING TOOLS DINE IN | YUDI | 30 | November | 30 | 1 | 1 |  |  |  |
| 76 |  | 60 | LAB TRIAL INISIASI RETORT - BEEF TERIYAKI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan | YUDI | 30 | November | 30 | 1 | 1 |  |  |  |
| 77 |  | 61 | LAB TRIAL INISIASI RETORT - CHICKEN TERIYAKI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan | YUDI | 30 | November | 30 | 1 | 1 |  |  |  |
| 78 |  | 62 | LAB TRIAL INISIASI RETORT - NASI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan | YUDI | 30 | November | 30 | 1 | 1 |  |  |  |
| 79 |  | 63 | LAB TRIAL INISIASI RETORT - BEEF YAKINIKU FINISH PRODUCT tahap 1 - expected shelflife 6 bulan | YUDI | 30 | November | 30 | 1 | 1 |  |  |  |
| 80 |  | 64 | LAB TRIAL INISIASI RETORT - CHICKEN YAKINIKU FINISH PRODUCT tahap 1 - expected shelflife 6 bulan | YUDI | 30 | November | 30 | 1 | 1 |  |  |  |
| 82 |  | 65 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 83 |  | 66 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 84 |  | 67 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 85 |  | 68 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 86 |  | 69 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 87 |  | 70 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 90 |  | **B. BENEFIT OF MACHINE & TOOLS RESEARCH IMPROVEMENT** |  |  |  |  |  |  |  |  |  |  |
| 91 |  | No | PROJECT | PIC | Standard/Target | Bulan | Actual | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 92 |  | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | YUDI | sama | Januari | Hasil analisa : Accepted | 1 | 1 | 1 |  | 1 |
| 93 |  | 2 | ALTERNATIF PAPERBOWL 600ML | YUDI | sama | Januari | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 94 |  | 3 | ALTERNATIF SEDOTAN KONYAKU | YUDI | sama | Januari | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 95 |  | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | YUDI | sama | Januari | NSD | 1 | 1 |  |  |  |
| 96 |  | 5 | SUPPORT PROJECT QUALITY / 1. PRODUCT KNOWLEDGE TO ONT & QA (REFRESHMENT MENU EXISTING) / 2. PENDAMPINGAN PRAKTEK / 3. MONITORING & VERIFIKASI PROSES TRAINING AM KE PIC STORE | YUDI | sama | Februari | Hasil analisa : Need Improvement | 1 | 1 | 1 |  | 1 |
| 97 |  | 6 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | YUDI | sama | Februari | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 98 |  | 7 | TRIAL MESIN STANDING SEALER - GETRA / PLANT 2 | YUDI | sama | Februari | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 99 |  | 8 | PAN HARD ANODIZED MAXIM / size 36 cm | YUDI | sama | Februari | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 100 |  | 9 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | YUDI | sama | Februari | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 101 |  | 10 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | YUDI | sama | Maret | Hasil analisa : Accepted | 1 | 1 | 1 |  | 1 |
| 102 |  | 11 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | YUDI | sama | Maret | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 103 |  | 12 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | YUDI | sama | Maret | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 104 |  | 13 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA | YUDI | sama | Maret | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 105 |  | 14 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA | YUDI | sama | Maret | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 106 |  | 15 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY | YUDI | sama | Maret | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 107 |  | 16 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | YUDI | sama | April | NSD | 1 | 1 | 1 |  | 1 |
| 108 |  | 17 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | YUDI | sama | April | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 109 |  | 18 | PAN HARD ANODIZED MAXIM size 32 cm | YUDI | sama | April | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 110 |  | 19 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | YUDI | sama | April | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 111 |  | 20 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | YUDI | sama | April | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 112 |  | 21 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS | YUDI | sama | April | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 113 |  | 22 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS | YUDI | sama | April | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 114 |  | 23 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | YUDI | applicable | April | Hasil analisa: Applicable | 1 | 1 |  |  |  |
| 115 |  | 24 | IMPROVEMENT MENU TERIYAKI / 1. GLAZING SAUCE TERIYAKI / 2. RM BOILED BEFORE MARINASI / Support Project Improvement Quality & Retort Lab Trial | YUDI | sama | Mei | Hasil analisa : Need Improvement | 1 | 1 | 1 |  | 1 |
| 116 |  | 25 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | YUDI | sama | Mei | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 117 |  | 26 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | YUDI | sama | Juni | Hasil analisa : Need Improvement | 1 | 1 | 1 |  | 1 |
| 118 |  | 27 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | YUDI | Improve | Juni | Belum diaplikasikan | 1 | 1 |  |  |  |
| 119 |  | 28 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | YUDI | sama | Juni | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 120 |  | 29 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | YUDI | NSD | Juni | Hasil analisa : Not Applicable | 1 | 1 |  |  |  |
| 121 |  | 30 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | YUDI | sama | Juni | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 122 |  | 31 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | YUDI | sama | Juni | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 123 |  | 32 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | YUDI | sama | Juli | Hasil analisa : Accepted | 1 | 1 | 1 |  | 1 |
| 124 |  | 33 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | YUDI | sama | Juli | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 125 |  | 34 | ALT PISAU 19 CM / CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | YUDI | sama | Juli | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 126 |  | 35 | ALT PISAU 22 CM / CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | YUDI | sama | Juli | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 127 |  | 36 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) / EXTEND PROCESS | YUDI | sama | Juli | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 128 |  | 37 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | YUDI | sama | Juli | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 129 |  | 38 | PILOT STORE PAN HARD ANODIZED DI 5 STORE / TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) | YUDI | sama | Agustus | Hasil analisa : Need Improvement | 1 | 1 | 1 |  | 1 |
| 130 |  | 39 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | sama | Agustus | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 131 |  | 40 | OUTER BOX PREMIUM - PT POLA PAPERINDO | YUDI | sama | Agustus | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 132 |  | 41 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | YUDI | sama | Agustus | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 133 |  | 42 | PAN COATING CERAMIC SIZE 26 CM | YUDI | sama | September | Hasil analisa : Need Improvement | 1 | 1 | 1 |  | 1 |
| 134 |  | 43 | LAB TRIAL INISIASI RETORT / YAKIMESHI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | Sep | Tersedia database | 1 | 1 |  |  |  |
| 135 |  | 44 | LAB TRIAL INISIASI RETORT / NASI UDUK FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | Sep | Tersedia database | 1 | 1 |  |  |  |
| 136 |  | 45 | LAB TRIAL INISIASI RETORT / NASI KUNING FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | Sep | Tersedia database | 1 | 1 |  |  |  |
| 137 |  | 46 | LAB TRIAL INISIASI RETORT / KETCHUP RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | Sep | Tersedia database | 1 | 1 |  |  |  |
| 138 |  | 47 | LAB TRIAL INISIASI RETORT / GARLIC RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | Sep | Tersedia database | 1 | 1 |  |  |  |
| 139 |  | 48 | MESIN DEFROST SKALA PRODUKSI / COMISSIONING TRIAL | YUDI | sama | Oktober | Hasil analisa : Need Improvement | 1 | 1 | 1 |  | 1 |
| 140 |  | 49 | ULTRASONIC TOOLS KIT - PT DJT | YUDI | sama | Oktober | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 141 |  | 50 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA | YUDI | sama | Oktober | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 142 |  | 51 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | sama | Oktober | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 143 |  | 52 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | YUDI | sama | Oktober | Hasil analisa : Need Improvement | 1 | 1 |  |  |  |
| 144 |  | 53 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | YUDI | sama | November | Hasil analisa : Accepted | 1 | 1 | 1 |  | 1 |
| 145 |  | 54 | PAN COATING CERAMIC SIZE 36 CM - PT MAXIM | YUDI | sama | November | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 146 |  | 55 | PAN COATING PTFE SIZE 36 CM - PT MAXIM | YUDI | sama | November | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 147 |  | 56 | PAN COATING CERAMIC SIZE 32 CM - PT MAXIM | YUDI | sama | November | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 148 |  | 57 | PAN COATING PTFE SIZE 32 CM - PT MAXIM | YUDI | sama | November | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 149 |  | 58 | CETAKAN NASI (4 BENTUK) UNTUK HOKBEN TRIP | YUDI | sama | November | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 150 |  | 59 | NEW DINING TOOLS DINE IN | YUDI | sama | November | Hasil analisa : Accepted | 1 | 1 |  |  |  |
| 151 |  | 60 | LAB TRIAL INISIASI RETORT / BEEF TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | November | Tersedia database | 1 | 1 |  |  |  |
| 152 |  | 61 | LAB TRIAL INISIASI RETORT / CHICKEN TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | November | Tersedia database | 1 | 1 |  |  |  |
| 153 |  | 62 | LAB TRIAL INISIASI RETORT / NASI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | November | Tersedia database | 1 | 1 |  |  |  |
| 154 |  | 63 | LAB TRIAL INISIASI RETORT / BEEF YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | November | Tersedia database | 1 | 1 |  |  |  |
| 155 |  | 64 | LAB TRIAL INISIASI RETORT / CHICKEN YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | Tersedia database | November | Tersedia database | 1 | 1 |  |  |  |
| 156 |  | 65 |  | YUDI | sama | Desember |  |  |  |  |  |  |
| 157 |  | 66 |  | YUDI | sama | Desember |  |  |  |  |  |  |
| 158 |  | 67 |  | YUDI | sama | Desember |  |  |  |  |  |  |
| 159 |  | 68 |  | YUDI | sama | Desember |  |  |  |  |  |  |
| 160 |  | 69 |  | YUDI | sama | Desember |  |  |  |  |  |  |
| 161 |  | 70 |  | YUDI | sama | Desember |  |  |  |  |  |  |
| 163 |  | **C. SENSORY TEST LEVEL** |  |  |  |  |  |  |  |  |  |  |
| 164 |  | No | INDIKATOR | PIC | Standard/Target | Bulan | Actual | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 165 |  | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | YUDI | - | Januari | - | 1 | 1 | 1 |  | 1 |
| 166 |  | 2 | ALTERNATIF PAPERBOWL 600ML | YUDI | - | Januari | - | 1 | 1 |  |  |  |
| 167 |  | 3 | ALTERNATIF SEDOTAN KONYAKU | YUDI | - | Januari | - | 1 | 1 |  |  |  |
| 168 |  | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | YUDI | sesuai target sensory | Januari | NSD | 1 | 1 |  |  |  |
| 169 |  | 5 | SUPPORT PROJECT QUALITY / 1. PRODUCT KNOWLEDGE TO ONT & QA (REFRESHMENT MENU EXISTING) / 2. PENDAMPINGAN PRAKTEK / 3. MONITORING & VERIFIKASI PROSES TRAINING AM KE PIC STORE | YUDI | - | Februari | - | 1 | 1 | 1 |  | 1 |
| 170 |  | 6 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | YUDI | - | Februari | - | 1 | 1 |  |  |  |
| 171 |  | 7 | TRIAL MESIN STANDING SEALER - GETRA / PLANT 2 | YUDI | - | Februari | - | 1 | 1 |  |  |  |
| 172 |  | 8 | PAN HARD ANODIZED MAXIM / size 36 cm | YUDI | sesuai target sensory | Februari | NSD | 1 | 1 |  |  |  |
| 173 |  | 9 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | YUDI | sesuai target sensory | Februari | NSD | 1 | 1 |  |  |  |
| 174 |  | 10 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | YUDI | - | Maret | - | 1 | 1 | 1 |  | 1 |
| 175 |  | 11 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | YUDI | sesuai target sensory | Maret | NSD | 1 | 1 |  |  |  |
| 176 |  | 12 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | YUDI | sesuai target sensory | Maret | Pahit | 1 | 1 |  |  |  |
| 177 |  | 13 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA | YUDI | - | Maret | - | 1 | 1 |  |  |  |
| 178 |  | 14 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA | YUDI | - | Maret | - | 1 | 1 |  |  |  |
| 179 |  | 15 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY | YUDI | - | Maret | - | 1 | 1 |  |  |  |
| 180 |  | 16 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | YUDI | sesuai target sensory | April | NSD | 1 | 1 | 1 |  | 1 |
| 181 |  | 17 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | YUDI | sesuai target sensory | April | NSD | 1 | 1 |  |  |  |
| 182 |  | 18 | PAN HARD ANODIZED MAXIM size 32 cm | YUDI | sesuai target sensory | April | NSD | 1 | 1 |  |  |  |
| 183 |  | 19 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | YUDI | - | April | - | 1 | 1 |  |  |  |
| 184 |  | 20 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | YUDI | - | April | - | 1 | 1 |  |  |  |
| 185 |  | 21 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS | YUDI | - | April | - | 1 | 1 |  |  |  |
| 186 |  | 22 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS | YUDI | - | April | - | 1 | 1 |  |  |  |
| 187 |  | 23 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | YUDI | applicable | April | Hasil analisa: Applicable | 1 | 1 |  |  |  |
| 188 |  | 24 | IMPROVEMENT MENU TERIYAKI / 1. GLAZING SAUCE TERIYAKI / 2. RM BOILED BEFORE MARINASI / Support Project Improvement Quality & Retort Lab Trial | YUDI | sesuai target sensory | Mei | Need Improvement | 1 | 1 | 1 |  | 1 |
| 189 |  | 25 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | YUDI | - | Mei | - | 1 | 1 |  |  |  |
| 190 |  | 26 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | YUDI | - | Juni | - | 1 | 1 | 1 |  | 1 |
| 191 |  | 27 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | YUDI | sesuai target sensory | Juni | NSD | 1 | 1 |  |  |  |
| 192 |  | 28 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | YUDI | sesuai target sensory | Juni | NSD | 1 | 1 |  |  |  |
| 193 |  | 29 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | YUDI | - | Juni | - | 1 | 1 |  |  |  |
| 194 |  | 30 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | YUDI | - | Juni | - | 1 | 1 |  |  |  |
| 195 |  | 31 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | YUDI | - | Juni | - | 1 | 1 |  |  |  |
| 196 |  | 32 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | YUDI | sesuai target sensory | Juli | NSD | 1 | 1 | 1 |  | 1 |
| 197 |  | 33 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | YUDI | sesuai target sensory | Juli | NSD | 1 | 1 |  |  |  |
| 198 |  | 34 | ALT PISAU 19 CM / CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | YUDI | - | Juli | - | 1 | 1 |  |  |  |
| 199 |  | 35 | ALT PISAU 22 CM / CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | YUDI | - | Juli | - | 1 | 1 |  |  |  |
| 200 |  | 36 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) / EXTEND PROCESS | YUDI | sesuai target sensory | Juli | NSD | 1 | 1 |  |  |  |
| 201 |  | 37 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | YUDI | - | Juli | - | 1 | 1 |  |  |  |
| 202 |  | 38 | PILOT STORE PAN HARD ANODIZED DI 5 STORE / TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) | YUDI | sesuai target sensory | Agustus | NSD | 1 | 1 | 1 |  | 1 |
| 203 |  | 39 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | sesuai target sensory | Agustus | NSD | 1 | 1 |  |  |  |
| 204 |  | 40 | OUTER BOX PREMIUM - PT POLA PAPERINDO | YUDI | - | Agustus | - | 1 | 1 |  |  |  |
| 205 |  | 41 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | YUDI | - | Agustus | - | 1 | 1 |  |  |  |
| 206 |  | 42 | PAN COATING CERAMIC SIZE 26 CM | YUDI | sesuai target sensory | September | NSD | 1 | 1 | 1 |  | 1 |
| 207 |  | 43 | LAB TRIAL INISIASI RETORT / YAKIMESHI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | September | NSD | 1 | 1 |  |  |  |
| 208 |  | 44 | LAB TRIAL INISIASI RETORT / NASI UDUK FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | September | NSD | 1 | 1 |  |  |  |
| 209 |  | 45 | LAB TRIAL INISIASI RETORT / NASI KUNING FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | September | NSD | 1 | 1 |  |  |  |
| 210 |  | 46 | LAB TRIAL INISIASI RETORT / KETCHUP RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | September | NSD | 1 | 1 |  |  |  |
| 211 |  | 47 | LAB TRIAL INISIASI RETORT / GARLIC RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | September | NSD | 1 | 1 |  |  |  |
| 212 |  | 48 | MESIN DEFROST SKALA PRODUKSI / COMISSIONING TRIAL | YUDI | sesuai target sensory | Oktober | NSD | 1 | 1 | 1 |  | 1 |
| 213 |  | 49 | ULTRASONIC TOOLS KIT - PT DJT | YUDI | sesuai target sensory | Oktober | NSD | 1 | 1 |  |  |  |
| 214 |  | 50 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA | YUDI | - | Oktober | - | 1 | 1 |  |  |  |
| 215 |  | 51 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | sesuai target sensory | Oktober | NSD | 1 | 1 |  |  |  |
| 216 |  | 52 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | YUDI | - | Oktober | - | 1 | 1 |  |  |  |
| 217 |  | 53 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | YUDI | - | November | - | 1 | 1 | 1 |  | 1 |
| 218 |  | 54 | PAN COATING CERAMIC SIZE 36 CM - PT MAXIM | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 219 |  | 55 | PAN COATING PTFE SIZE 36 CM - PT MAXIM | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 220 |  | 56 | PAN COATING CERAMIC SIZE 32 CM - PT MAXIM | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 221 |  | 57 | PAN COATING PTFE SIZE 32 CM - PT MAXIM | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 222 |  | 58 | CETAKAN NASI (4 BENTUK) UNTUK HOKBEN TRIP | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 223 |  | 59 | NEW DINING TOOLS DINE IN | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 224 |  | 60 | LAB TRIAL INISIASI RETORT / BEEF TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 225 |  | 61 | LAB TRIAL INISIASI RETORT / CHICKEN TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 226 |  | 62 | LAB TRIAL INISIASI RETORT / NASI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 227 |  | 63 | LAB TRIAL INISIASI RETORT / BEEF YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 228 |  | 64 | LAB TRIAL INISIASI RETORT / CHICKEN YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | sesuai target sensory | November | NSD | 1 | 1 |  |  |  |
| 229 |  | 65 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 230 |  | 66 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 231 |  | 67 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 232 |  | 68 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 233 |  | 69 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 234 |  | 70 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 237 |  | **D. SPEED OF MACHINE & TOOLS RESEARCH IMPROVEMENT** |  |  |  |  |  |  |  |  |  |  |
| 238 |  | No | INDIKATOR | PIC | Standard/Target / (Hari) | Bulan | Actual / (Hari) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 239 |  | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | YUDI | 20 | Januari | 18 | 1 | 1 | 1 |  | 1 |
| 240 |  | 2 | ALTERNATIF PAPERBOWL 600ML | YUDI | 34 | Januari | 34 | 1 | 1 |  |  |  |
| 241 |  | 3 | ALTERNATIF SEDOTAN KONYAKU | YUDI | 8 | Januari | 8 | 1 | 1 |  |  |  |
| 242 |  | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | YUDI | 7 | Januari | 6 | 1 | 1 |  |  |  |
| 243 |  | 5 | SUPPORT PROJECT QUALITY / 1. PRODUCT KNOWLEDGE TO ONT & QA (REFRESHMENT MENU EXISTING) / 2. PENDAMPINGAN PRAKTEK / 3. MONITORING & VERIFIKASI PROSES TRAINING AM KE PIC STORE | YUDI | 40 | Februari | 40 | 1 | 1 | 0.6 |  | 0.8 |
| 244 |  | 6 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | YUDI | 1900-02-08 | Februari | 39 | 1 | 1 |  |  |  |
| 245 |  | 7 | TRIAL MESIN STANDING SEALER - GETRA / PLANT 2 | YUDI | 7 | Februari | 16 | 0 | 0 |  |  |  |
| 246 |  | 8 | PAN HARD ANODIZED MAXIM / size 36 cm | YUDI | 1900-01-05 | Februari | 5 | 1 | 1 |  |  |  |
| 247 |  | 9 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | YUDI | 10 | Februari | 15 | 0 | 0 |  |  |  |
| 248 |  | 10 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | YUDI | 14 | Maret | 14 | 1 | 1 | 1 |  | 0.866666666666667 |
| 249 |  | 11 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | YUDI | 16 | Maret | 16 | 1 | 1 |  |  |  |
| 250 |  | 12 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | YUDI | 173 | Maret | 63 | 1 | 1 |  |  |  |
| 251 |  | 13 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA | YUDI | 14 | Maret | 13 | 1 | 1 |  |  |  |
| 252 |  | 14 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA | YUDI | 14 | Maret | 13 | 1 | 1 |  |  |  |
| 253 |  | 15 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY | YUDI | 5 | Maret | 5 | 1 | 1 |  |  |  |
| 254 |  | 16 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | YUDI | 56 | April | 86 | 0 | 0 | 0.5 |  | 0.775 |
| 255 |  | 17 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | YUDI | 31 | April | 26 | 1 | 1 |  |  |  |
| 256 |  | 18 | PAN HARD ANODIZED MAXIM size 32 cm | YUDI | 15 | April | 32 | 0 | 0 |  |  |  |
| 257 |  | 19 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | YUDI | 23 | April | 23 | 1 | 1 |  |  |  |
| 258 |  | 20 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | YUDI | 16 | April | 16 | 1 | 1 |  |  |  |
| 259 |  | 21 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS | YUDI | 28 | April | 35 | 0 | 0 |  |  |  |
| 260 |  | 22 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS | YUDI | 28 | April | 35 | 0 | 0 |  |  |  |
| 261 |  | 23 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | YUDI | 11 | April | 11 | 1 | 1 |  |  |  |
| 262 |  | 24 | IMPROVEMENT MENU TERIYAKI / 1. GLAZING SAUCE TERIYAKI / 2. RM BOILED BEFORE MARINASI / Support Project Improvement Quality & Retort Lab Trial | YUDI | 80 | Mei | 80 | 1 | 1 | 1 |  | 0.82 |
| 263 |  | 25 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | YUDI | 6 | Mei | 2 | 1 | 1 |  |  |  |
| 264 |  | 26 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | YUDI | 32 | Juni | 32 | 1 | 1 | 0.666666666666667 |  | 0.794444444444444 |
| 265 |  | 27 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | YUDI | 39 | Juni | 39 | 1 | 1 |  |  |  |
| 266 |  | 28 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | YUDI | 42 | Juni | 42 | 1 | 1 |  |  |  |
| 267 |  | 29 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | YUDI | 11 | Juni | 7 | 1 | 1 |  |  |  |
| 268 |  | 30 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | YUDI | 10 | Juni | 14 | 0 | 0 |  |  |  |
| 269 |  | 31 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | YUDI | 10 | Juni | 14 | 0 | 0 |  |  |  |
| 270 |  | 32 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | YUDI | 24 | Juli | 20 | 1 | 1 | 1 |  | 0.823809523809524 |
| 271 |  | 33 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | YUDI | 8 | Juli | 5 | 1 | 1 |  |  |  |
| 272 |  | 34 | ALT PISAU 19 CM / CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | YUDI | 7 | Juli | 7 | 1 | 1 |  |  |  |
| 273 |  | 35 | ALT PISAU 22 CM / CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | YUDI | 7 | Juli | 7 | 1 | 1 |  |  |  |
| 274 |  | 36 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) / EXTEND PROCESS | YUDI | 11 | Juli | 11 | 1 | 1 |  |  |  |
| 275 |  | 37 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | YUDI | 171 | Juli | 171 | 1 | 1 |  |  |  |
| 276 |  | 38 | PILOT STORE PAN HARD ANODIZED DI 5 STORE / TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) | YUDI | 63 | Agustus | 67 | 0 | 0 | 0.5 |  | 0.783333333333333 |
| 277 |  | 39 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | 14 | Agustus | 20 | 0 | 0 |  |  |  |
| 278 |  | 40 | OUTER BOX PREMIUM - PT POLA PAPERINDO | YUDI | 9 | Agustus | 9 | 1 | 1 |  |  |  |
| 279 |  | 41 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | YUDI | 9 | Agustus | 9 | 1 | 1 |  |  |  |
| 280 |  | 42 | PAN COATING CERAMIC SIZE 26 CM | YUDI | 19 | September | 14 | 1 | 1 | 1 |  | 0.807407407407407 |
| 281 |  | 43 | LAB TRIAL INISIASI RETORT / YAKIMESHI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 253 | September | 234 | 1 | 1 |  |  |  |
| 282 |  | 44 | LAB TRIAL INISIASI RETORT / NASI UDUK FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 253 | September | 234 | 1 | 1 |  |  |  |
| 283 |  | 45 | LAB TRIAL INISIASI RETORT / NASI KUNING FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 253 | September | 234 | 1 | 1 |  |  |  |
| 284 |  | 46 | LAB TRIAL INISIASI RETORT / KETCHUP RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 253 | September | 234 | 1 | 1 |  |  |  |
| 285 |  | 47 | LAB TRIAL INISIASI RETORT / GARLIC RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 253 | September | 234 | 1 | 1 |  |  |  |
| 286 |  | 48 | MESIN DEFROST SKALA PRODUKSI / COMISSIONING TRIAL | YUDI | 39 | Oktober | 14 | 1 | 1 | 0.6 |  | 0.786666666666667 |
| 287 |  | 49 | ULTRASONIC TOOLS KIT - PT DJT | YUDI | 72 | Oktober | 68 | 1 | 1 |  |  |  |
| 288 |  | 50 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA | YUDI | 32 | Oktober | 30 | 1 | 1 |  |  |  |
| 289 |  | 51 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI | 11 | Oktober | 16 | 0 | 0 |  |  |  |
| 290 |  | 52 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | YUDI | 15 | Oktober | 29 | 0 | 0 |  |  |  |
| 291 |  | 53 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | YUDI | 11 | November | 10 | 1 | 1 | 1 |  | 0.806060606060606 |
| 292 |  | 54 | PAN COATING CERAMIC SIZE 36 CM - PT MAXIM | YUDI | 13 | November | 8 | 1 | 1 |  |  |  |
| 293 |  | 55 | PAN COATING PTFE SIZE 36 CM - PT MAXIM | YUDI | 13 | November | 8 | 1 | 1 |  |  |  |
| 294 |  | 56 | PAN COATING CERAMIC SIZE 32 CM - PT MAXIM | YUDI | 13 | November | 8 | 1 | 1 |  |  |  |
| 295 |  | 57 | PAN COATING PTFE SIZE 32 CM - PT MAXIM | YUDI | 13 | November | 8 | 1 | 1 |  |  |  |
| 296 |  | 58 | CETAKAN NASI (4 BENTUK) UNTUK HOKBEN TRIP | YUDI | 10 | November | 7 | 1 | 1 |  |  |  |
| 297 |  | 59 | NEW DINING TOOLS DINE IN | YUDI | 87 | November | 87 | 1 | 1 |  |  |  |
| 298 |  | 60 | LAB TRIAL INISIASI RETORT / BEEF TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 314 | November | 314 | 1 | 1 |  |  |  |
| 299 |  | 61 | LAB TRIAL INISIASI RETORT / CHICKEN TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 314 | November | 314 | 1 | 1 |  |  |  |
| 300 |  | 62 | LAB TRIAL INISIASI RETORT / NASI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 314 | November | 314 | 1 | 1 |  |  |  |
| 301 |  | 63 | LAB TRIAL INISIASI RETORT / BEEF YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 314 | November | 314 | 1 | 1 |  |  |  |
| 302 |  | 64 | LAB TRIAL INISIASI RETORT / CHICKEN YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI | 314 | November | 314 | 1 | 1 |  |  |  |
| 303 |  | 65 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 304 |  | 66 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 305 |  | 67 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 306 |  | 68 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 307 |  | 69 |  | YUDI |  | Desember |  |  |  |  |  |  |
| 308 |  | 70 |  | YUDI |  | Desember |  |  |  |  |  |  |

### 1.2 Pola rumus (664 sel rumus, 39 pola)

| Pola (relatif: R[±baris]C[±kolom]) | Contoh | Jml | Sel |
|---|---|---:|---|
| `=IF(R[0]C[-1]="","",R[0]C[-1])` | `I7: =IF(H7="","",H7)` | 140 | I7:I10, I12:I16, I18:I23, I25:I32, I34:I35, I37:I42, I44:I49, I51:I54, I56:I61, I63:I67 (+3 rentang) |
| `=IF(R[0]C[-1]="","",IF(R[0]C[-1]>=1,1,0))` | `I92: =IF(H92="","",IF(H92>=1,1,0))` | 140 | I92:I161, I165:I234 |
| `=IF(R[0]C[-1]="","",1)` | `H92: =IF(G92="","",1)` | 130 | H92:H133, H139:H150, H156:H161, H165:H234 |
| `=IF(OR(R[0]C[-3]="",R[0]C[-1]=""),"",IF(IF(R[0]C[-1]>31,R[0]C[-1],DATE(2026,MATCH(R[0]C[-2],{"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","Septem...` | `H7: =IF(OR(E7="",G7=""),"",IF(IF(G7>31,G7,DATE(2026,MATCH(F7,{"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember...` | 70 | H7:H10, H12:H16, H18:H23, H25:H32, H34:H35, H37:H42, H44:H49, H51:H54, H56:H61, H63:H67 (+2 rentang) |
| `=IF(OR(R[0]C[-3]="",R[0]C[-1]=""),"",IF(R[0]C[-1]<=R[0]C[-3],1,0))` | `H239: =IF(OR(E239="",G239=""),"",IF(G239<=E239,1,0))` | 70 | H239:H308 |
| `=IF(COUNT(R[0]C[-1]:R[5]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[5]C[-1]))` | `J18: =IF(COUNT(I18:I23)=0,"",AVERAGE(I18:I23))` | 20 | J18, J37, J44, J56, J82, J101, J117, J123, J133, J156 (+10 rentang) |
| `=IF(COUNT(R[0]C[-1]:R[3]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[3]C[-1]))` | `J7: =IF(COUNT(I7:I10)=0,"",AVERAGE(I7:I10))` | 8 | J7, J51, J92, J129, J165, J202, J239, J276 |
| `=IF(COUNT(R[0]C[-1]:R[4]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[4]C[-1]))` | `J12: =IF(COUNT(I12:I16)=0,"",AVERAGE(I12:I16))` | 8 | J12, J63, J96, J139, J169, J212, J243, J286 |
| `=IF(R[-74]C[0]="","",R[-74]C[0])` | `C156: =IF(C82="","",C82)` | 6 | C156:C161 |
| `=IF(R[-147]C[0]="","",R[-147]C[0])` | `C229: =IF(C82="","",C82)` | 6 | C229:C234 |
| `=IF(R[-221]C[0]="","",R[-221]C[0])` | `C303: =IF(C82="","",C82)` | 6 | C303:C308 |
| `=IF(R[0]C[-2]="","",AVERAGE(R7C[-2]:R[5]C[-2]))` | `L18: =IF(J18="","",AVERAGE(J$7:J23))` | 5 | L18, L37, L44, L56, L82 |
| `=IF(R[0]C[-2]="","",AVERAGE(R92C[-2]:R[5]C[-2]))` | `L101: =IF(J101="","",AVERAGE(J$92:J106))` | 5 | L101, L117, L123, L133, L156 |
| `=IF(R[0]C[-2]="","",AVERAGE(R165C[-2]:R[5]C[-2]))` | `L174: =IF(J174="","",AVERAGE(J$165:J179))` | 5 | L174, L190, L196, L206, L229 |
| `=IF(R[0]C[-2]="","",AVERAGE(R239C[-2]:R[5]C[-2]))` | `L248: =IF(J248="","",AVERAGE(J$239:J253))` | 5 | L248, L264, L270, L280, L303 |
| `=IF(R[0]C[-2]="","",R[0]C[-2])` | `L7: =IF(J7="","",J7)` | 4 | L7, L92, L165, L239 |
| `=IF(COUNT(R[0]C[-1]:R[7]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[7]C[-1]))` | `J25: =IF(COUNT(I25:I32)=0,"",AVERAGE(I25:I32))` | 4 | J25, J107, J180, J254 |
| `=IF(COUNT(R[0]C[-1]:R[1]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[1]C[-1]))` | `J34: =IF(COUNT(I34:I35)=0,"",AVERAGE(I34:I35))` | 4 | J34, J115, J188, J262 |
| `=IF(COUNT(R[0]C[-1]:R[11]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[11]C[-1]))` | `J69: =IF(COUNT(I69:I80)=0,"",AVERAGE(I69:I80))` | 4 | J69, J144, J217, J291 |
| `=IF(R[0]C[-2]="","",AVERAGE(R7C[-2]:R[4]C[-2]))` | `L12: =IF(J12="","",AVERAGE(J$7:J16))` | 2 | L12, L63 |
| `=IF(R[0]C[-2]="","",AVERAGE(R92C[-2]:R[4]C[-2]))` | `L96: =IF(J96="","",AVERAGE(J$92:J100))` | 2 | L96, L139 |
| `=IF(R[0]C[-2]="","",AVERAGE(R165C[-2]:R[4]C[-2]))` | `L169: =IF(J169="","",AVERAGE(J$165:J173))` | 2 | L169, L212 |
| `=IF(R[0]C[-2]="","",AVERAGE(R239C[-2]:R[4]C[-2]))` | `L243: =IF(J243="","",AVERAGE(J$239:J247))` | 2 | L243, L286 |
| `=IF(R[0]C[-2]="","",AVERAGE(R7C[-2]:R[7]C[-2]))` | `L25: =IF(J25="","",AVERAGE(J$7:J32))` | 1 | L25 |
| `=IF(R[0]C[-2]="","",AVERAGE(R7C[-2]:R[1]C[-2]))` | `L34: =IF(J34="","",AVERAGE(J$7:J35))` | 1 | L34 |
| `=IF(R[0]C[-2]="","",AVERAGE(R7C[-2]:R[3]C[-2]))` | `L51: =IF(J51="","",AVERAGE(J$7:J54))` | 1 | L51 |
| `=IF(R[0]C[-2]="","",AVERAGE(R7C[-2]:R[11]C[-2]))` | `L69: =IF(J69="","",AVERAGE(J$7:J80))` | 1 | L69 |
| `=IF(R[0]C[-2]="","",AVERAGE(R92C[-2]:R[7]C[-2]))` | `L107: =IF(J107="","",AVERAGE(J$92:J114))` | 1 | L107 |
| `=IF(R[0]C[-2]="","",AVERAGE(R92C[-2]:R[1]C[-2]))` | `L115: =IF(J115="","",AVERAGE(J$92:J116))` | 1 | L115 |
| `=IF(R[0]C[-2]="","",AVERAGE(R92C[-2]:R[3]C[-2]))` | `L129: =IF(J129="","",AVERAGE(J$92:J132))` | 1 | L129 |
| `=IF(R[0]C[-2]="","",AVERAGE(R92C[-2]:R[11]C[-2]))` | `L144: =IF(J144="","",AVERAGE(J$92:J155))` | 1 | L144 |
| `=IF(R[0]C[-2]="","",AVERAGE(R165C[-2]:R[7]C[-2]))` | `L180: =IF(J180="","",AVERAGE(J$165:J187))` | 1 | L180 |
| `=IF(R[0]C[-2]="","",AVERAGE(R165C[-2]:R[1]C[-2]))` | `L188: =IF(J188="","",AVERAGE(J$165:J189))` | 1 | L188 |
| `=IF(R[0]C[-2]="","",AVERAGE(R165C[-2]:R[3]C[-2]))` | `L202: =IF(J202="","",AVERAGE(J$165:J205))` | 1 | L202 |
| `=IF(R[0]C[-2]="","",AVERAGE(R165C[-2]:R[11]C[-2]))` | `L217: =IF(J217="","",AVERAGE(J$165:J228))` | 1 | L217 |
| `=IF(R[0]C[-2]="","",AVERAGE(R239C[-2]:R[7]C[-2]))` | `L254: =IF(J254="","",AVERAGE(J$239:J261))` | 1 | L254 |
| `=IF(R[0]C[-2]="","",AVERAGE(R239C[-2]:R[1]C[-2]))` | `L262: =IF(J262="","",AVERAGE(J$239:J263))` | 1 | L262 |
| `=IF(R[0]C[-2]="","",AVERAGE(R239C[-2]:R[3]C[-2]))` | `L276: =IF(J276="","",AVERAGE(J$239:J279))` | 1 | L276 |
| `=IF(R[0]C[-2]="","",AVERAGE(R239C[-2]:R[11]C[-2]))` | `L291: =IF(J291="","",AVERAGE(J$239:J302))` | 1 | L291 |

### 1.3 Layout Excel

| Properti | Nilai |
|---|---|
| Rentang menurut Excel | A1:L308 (nilai terisi sampai L308) |
| Status sheet | visible |
| Zoom | 40% |
| Garis kisi | tampil |
| Default lebar kolom / tinggi baris | 9,16 / 15,5 |
| Print | area (tidak diatur); portrait; kertas 9; skala -; fit-to-page None |
| Freeze pane | tidak ada |
| Autofilter | tidak ada |
| Conditional formatting / data validation / hyperlink / komentar | 0 / 0 / 0 / 0 |
| Baris tersembunyi | 0 |
| Kolom tersembunyi | tidak ada |
| Sel digabung | 96 rentang |

**Lebar kolom:** A–B = 9,16; C = 116,84; D = 16,84; E = 24,34; F = 15,84; G = 35,34; H–J = 15,84; K = 36,34; L = 19,34; M–N = 9,16.

**Tinggi baris (pt):** 2–3 = 23,0; 6 = 35,0; 7–11 = 17,0; 12 = 68,0; 13 = 25,0; 14–15 = 34,0; 16–20 = 17,0; 21 = 34,0; 22–33 = 17,0; 34 = 66,0; 35 = 23,0; 36–45 = 17,0; 46–48 = 34,0; 49–50 = 17,0; 51 = 34,0; 52–56 = 17,0; 57–61 = 51,0; 62–67 = 15,0; 68 = 17,0; 69 = 15,0; 70–93 = 17,0; 94 = 15,0; 97 = 35,0; 98–101 = 17,0; 102 = 68,0; 103 = 17,0; 104–105 = 34,0; 106–109 = 17,0; 110 = 34,0; 111–120 = 17,0; 121 = 85,0; 122–130 = 17,0; 131–133 = 34,0; 134 = 17,0; 135–144 = 51,0; 145 = 34,0; 146–151 = 17,0; 152 = 34,0; 153–167 = 17,0; 170 = 35,0; 171–174 = 17,0; 175 = 68,0; 176 = 17,0; 177–178 = 34,0; 179–182 = 17,0; 183 = 34,0; 184–193 = 17,0; 194 = 85,0; 195–203 = 17,0; 204–206 = 34,0; 207 = 17,0; 208–217 = 51,0; 218 = 34,0; 219–224 = 17,0; 225 = 34,0; 226–241 = 17,0; 244 = 35,0; 245–248 = 17,0; 249 = 68,0; 250 = 17,0; ... (+13 rentang lain).

**Palet isian sel (solid):**

| Hex | Jumlah sel | Contoh |
|---|---:|---|
| `FFFFFF` | 671 | B57, C57, E57, F57 |
| `808080` | 121 | B11, C11, D11, E11 |
| `FFFF00` | 44 | B6, C6, D6, E6 |
| `00FF00` | 3 | L69, L144, L217 |

**Font pada sel terisi (nama, ukuran, bold/italic, warna):** Roboto light 11.0 #000000 ×1090; Roboto Light 11.0 #000000 ×439; Roboto light 12.0 #000000 ×269; Calibri 11.0 #000000 ×194; Roboto Light 11.0 ×99; Roboto light 11.0 ×84; Roboto light 11.0 #FF0000 ×60; Roboto light 11.0 B #000000 ×54.

**Format angka non-General per kolom:** E: `d-mmm` ×9; G: `d-mmm` ×1; H: `0%` ×238; J: `0%` ×45; L: `0%` ×45.

**Border:** 3234 sel memakai border (umumnya tipis pada tabel).

**Sel digabung (96):** J7:J10, L7:L10, J12:J16, L12:L16, J18:J23, L18:L23, J25:J32, L25:L32, J34:J35, L34:L35, J37:J42, L37:L42, J44:J49, L44:L49, J51:J54, L51:L54, J56:J61, L56:L61, J63:J67, L63:L67, J69:J80, L69:L80, J82:J87, L82:L87, J92:J95, L92:L95, J96:J100, L96:L100, J101:J106, L101:L106, J107:J114, L107:L114, J115:J116, L115:L116, J117:J122, L117:L122, J123:J128, L123:L128, J129:J132, L129:L132, J133:J138, L133:L138, J139:J143, L139:L143, J144:J155, L144:L155, J156:J161, L156:L161, J165:J168, L165:L168, J169:J173, L169:L173, J174:J179, L174:L179, J180:J187, L180:L187, J188:J189, L188:L189, J190:J195, L190:L195, J196:J201, L196:L201, J202:J205, L202:L205, J206:J211, L206:L211, J212:J216, L212:L216, J217:J228, L217:L228, J229:J234, L229:L234, J239:J242, L239:L242, J243:J247, L243:L247, J248:J253, L248:L253, J254:J261, L254:L261, J262:J263, L262:L263, J264:J269, L264:L269, J270:J275, L270:L275, J276:J279, L276:L279, J280:J285, L280:L285, J286:J290, L286:L290, J291:J302, L291:L302, J303:J308, L303:L308.


## 2. Sheet `2. Productivity & Imp. Level`

Bagian: A. Productivity Level (baris 5–18), B. Improvement Level (20–34), C. SLA (36–61). Pada B. Improvement Level, kolom K (Keterangan) berisi gambar dokumentasi kaizen (daftar di bagian 2.3).

### 2.1 Isi (A2:L61, 56 baris terisi)

| Baris | A | B | C | D | E | F | G | H | I | J | K | L |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | 2 | Productivity & Improvement Level |  |  |  |  |  |  |  |  |  |  |
| 5 |  | **A. PRODUCTIVITY LEVEL** |  |  |  |  |  |  |  |  |  |  |
| 6 |  | No | INDIKATOR | PIC | Bulan | Std / Target | Ach / (tgl Pelaks) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 7 |  | 1 | JUMLAH PROJECT CLOSED PER BULAN | YUDI | Januari | 3 | 4 | 1.33333333333333 | 1 | 1 |  | 1 |
| 8 |  | 2 |  | YUDI | Februari | 3 | 5 | 1.66666666666667 | 1 | 1 |  | 1 |
| 9 |  | 3 |  | YUDI | Maret | 3 | 6 | 2 | 1 | 1 |  | 1 |
| 10 |  | 4 |  | YUDI | April | 3 | 8 | 2.66666666666667 | 1 | 1 |  | 1 |
| 11 |  | 5 |  | YUDI | Mei | 3 | 2 | 0.666666666666667 | 0 | 0 |  | 0.8 |
| 12 |  | 6 |  | YUDI | Juni | 3 | 6 | 2 | 1 | 1 |  | 0.833333333333333 |
| 13 |  | 7 |  | YUDI | Juli | 3 | 6 | 2 | 1 | 1 |  | 0.857142857142857 |
| 14 |  | 8 |  | YUDI | Agustus | 3 | 4 | 1.33333333333333 | 1 | 1 |  | 0.875 |
| 15 |  | 9 |  | YUDI | September | 3 | 6 | 2 | 1 | 1 |  | 0.888888888888889 |
| 16 |  | 10 |  | YUDI | Oktober | 3 | 5 | 1.66666666666667 | 1 | 1 |  | 0.9 |
| 17 |  | 11 |  | YUDI | November | 3 | 12 | 4 | 1 | 1 |  | 0.909090909090909 |
| 18 |  | 12 |  | YUDI | Desember | 3 |  |  |  |  |  |  |
| 20 |  | **B. IMPROVEMENT LEVEL** |  |  |  |  |  |  |  |  |  |  |
| 21 |  | No | INDIKATOR | PIC | Bulan | Std / Target | Actual | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 22 |  | 1 | PEMBUATAN COVER MATRIX PACKAGING DAN IK MESIN / Pembuatan cover page dengan AI, memudahkan saya untuk membuat cover sesuai dengan tema dengan cepat | YUDI | Januari | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 23 |  | 2 | PEMBUATAN REKAP TRIAL RETORT NASI DAN MENU BASAH / Pembuatan rekap untuk memudahkan penulusuran trial dan pembuatan rancangan percobaan trial | YUDI | Februari | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 24 |  | 3 | EDIT FOTO DENGAN PEMANFAATAN AI / Memudahkan teknis dalam pembuatan Rancangan mutu booth ramen PRJ. Jika ada item atau ada warna yang kurang pas bisa langsung diperbaiki oleh AI atanpa perlu take foto ulang. | YUDI | Maret | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 25 |  | 4 | PEMBUATAN VIDIO COVER LAGU UNTUK YEL-YEL AKK / Vidio dibuat untuk menunjang performance AKK. Vidio dibuat dengan lagu dan lirik yang sudah disesuaikan dengan lirik AKK Walkin. Hasilnya meraih yel yel AKK terbaik | YUDI | April | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 26 |  | 5 | PEMBUATAN APLIKASI WALKIN-WEB 2.0 / Apilkasi ini dibuat untuk menggantikan pencatatan keluar dan masuk barang di frozen dan chiller walkin. Aplikasi ini dibuat dengan desain interaktif, dapat mencari langsung barang sesuai dengan posisi keranjang dan dapat notif jika ada barang yang exp atau sudah harus dikeluarkan. | YUDI | Mei | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 27 |  | 6 | TRIAL RTH DENGAN BERBAGAI METODE / Produk BT ditambahkan perlakuan WHC lahu di steam / steam & grill / Boil. Hasilnya menghilangkan proses urai dan meningkatkan susut bobot dari 40% ke 11%. | YUDI | Mei | 1 | 1 | 1 | 1 | 1 |  |  |
| 28 |  | 7 | PEMBUATAN REKAP TRIAL / RANCOB RTH / Pembuatan rekap untuk memudahkan penulusuran trial dan pembuatan rancangan percobaan trial | YUDI | Juni | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 29 |  | 8 | PEMBUATAN APLIKASI WEB SPSS / Apilkasi ini dibuat untuk membantu analisis panelis untuk uji deskriptif dan uji hedonik. Aplikasi ini dapat menampilkan semua analisa yang sering digunakan tim PR dengan kesimpulan, rekomendasi dan tindak lanjut. Semua ini bisa langsung didownload dalam bentuk excel dengan format yang rapih / https://webspss-v3-2b.ai.studio/ | YUDI | Juli | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 30 |  | 9 | MEMBUAT SISTEM PLU OTOMATIS / Sistem ini dibuat pada excel, user tinggal memasukan menunya maka langsung muncul BOM PLUnya. ini juga berlaku penggabungan menu dengan akumulasi dan penambahan bahan otomatis. | YUDI | Agustus | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 31 |  | 10 | PEMBUATAN MOCK UP LUNCH BOX (DIY) / Pembuatan mock up biasanya dilakukan di vendor untuk meminta sampel baru dengan konsep. Dengan pembuatan mock up secara DIY memudahkan proses trial menu dan memudahkan vendor membuatkan sample LB | YUDI | September | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 32 |  | 11 | INISIASI TRIAL RTH DENGAN MESIN SHINAGAWA / Sebelumnya RTH dilakukan manual dengan ketel plant 1 dimana hasilnya hancur dan gosong. Maka staff mengajukan ke atasan dan diskusi dengan divisi lain sperti produksi, PE, QA, dan QC untuk dilakukan penguraian dan pemasakan beef di mesin shinagawa untuk dijadikan RTH. Hasilnya beef terurai tidak ada yang gosong namun sebagian besar hasilnya masih agak hancur. | YUDI | Oktober | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 33 |  | 12 | PENGGUNAAN AI UNTUK EDIT GAMBAR PROJECT DINE IN TOOLS / Pada kemasan dine in tool yang sudah fix sebagian besar gambar bertanda tangan sedangkan di SI tidak mungkin dilampirkan tools dengan tampilan seperti itu. Maka dengan AI memudahkan untuk menghapus tampilan tanda tangan tanpa merubah bentuknya. Pembuatan SI jadi lebih mudah. | YUDI | November | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 34 |  | 13 | PEMBUATAN MASTER PLU OTOMATIS / Pembuatan master PLU saat ini diinput manual dari dokumen PLU penyajian, 1 menu harus dijabarkan 5-7 kategori seperti DI, TA, Express, dll. Hal ini menyita waktu karena bisa menghasilkan lebiha dari 2000 baris Excel, dengan bantuan AI diminta untuk menyelesaikan tugas ini lalu divalidasi hasilnya jika sudah sesuai, dijadikan skill untuk PLU penyajian lain yang ingin dibuat template master data PLU lagi. | YUDI | Desember | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 36 |  | **C. SLA** |  |  |  |  |  |  |  |  |  |  |
| 37 |  | No | INDIKATOR | PIC | Bulan | Std / Target / (hari) | Actual / (hari) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 38 |  | 1 | Monitoring Transfer Knowledge oleh ONT dan QA kepada Manager Area dan Wilayah | YUDI | Januari | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 39 |  | 2 | Pembuatan SI kemasan beras PT Intikemas | YUDI | Januari | 1 | 1 | 1 | 1 |  |  |  |
| 40 |  | 3 | Update rekap retort tahap 1, 2 dan 3 - Bu Tantri | YUDI | Februari | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 41 |  | 4 | Pembuatan SI Update Flow Chart Produksi Acar - Perubahan Waktu Mixing | YUDI | Februari | 1 | 1 | 1 | 1 |  |  |  |
| 42 |  | 5 | Rekap retort nasi dan menu basah | YUDI | Februari | 1 | 1 | 1 | 1 |  |  |  |
| 43 |  | 6 | Membuat rekap retort - By Bu Tantri | YUDI | Maret | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 44 |  | 7 | Visit mesin tumis bombay (Fomac) - By PE | YUDI | Maret | 1 | 1 | 1 | 1 |  |  |  |
| 45 |  | 8 | Monitoring Store - By QA | YUDI | Maret | 1 | 1 | 1 | 1 |  |  |  |
| 46 |  | 9 | Update timeline MTPP - By Mba Melia | YUDI | Maret | 1 | 1 | 1 | 1 |  |  |  |
| 47 |  | 10 | Membuat rekap improvement Yakiniku - By Bu Tantri | YUDI | April | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 48 |  | 11 | Simulasi training flow process penyajian Ramen untuk Booth Ramen di HB Kota Bintang | YUDI | April | 1 | 1 | 1 | 1 |  |  |  |
| 49 |  | 12 | Membuatkan aplikasi rating presentasi - by Bu Tantri | YUDI | Mei | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 50 |  | 13 | Membuatakan analisa perbandingan terbaru - by Bu Tantri | YUDI | Juni | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 51 |  | 14 | Update weekly MTPP - by Bu tantri | YUDI | Juli | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 52 |  | 15 | Resume mesin coocking robot untuk di store - by Bu Tantri | YUDI | Juli | 1 | 1 | 1 | 1 |  |  |  |
| 53 |  | 16 | BOM PLU - by Bu Tantri | YUDI | Juli | 1 | 1 | 1 | 1 |  |  |  |
| 54 |  | 17 | BOM PLU - by Mba Sekar | YUDI | Agustus | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 55 |  | 18 | PPT Liquid nitrogen VS Retort - By Bu Tantri | YUDI | Agustus | 1 | 1 | 1 | 1 |  |  |  |
| 56 |  | 19 | Update summary trial pan dan buat ppt - By Bu Tantri | YUDI | Agustus | 1 | 1 | 1 | 1 |  |  |  |
| 57 |  | 20 | Membuat mock up LB - By Bu Tantri | YUDI | September | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 58 |  | 21 | Membuat rekap tabel alternatif LB - By Bu Tantri | YUDI | Oktober | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 59 |  | 22 | Pelatiha TOT Lv3 - By Bu Tantri | YUDI | November | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 60 |  | 23 | Pelatihan AI - By Bu Tantri | YUDI | Desember | 1 | 1 | 1 | 1 | 1 |  | 1 |
| 61 |  | 24 | Membantu SI dan PLU - by Mba Rini | YUDI | Desember | 1 | 1 | 1 | 1 |  |  |  |

### 2.2 Pola rumus (183 sel rumus, 29 pola)

| Pola (relatif: R[±baris]C[±kolom]) | Contoh | Jml | Sel |
|---|---|---:|---|
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R[0]C[-2])` | `H7: =IF(G7="","",G7/F7)` | 25 | H7:H18, H22:H34 |
| `=IF(R[0]C[-2]="","",IF(R[0]C[-2]>=R[0]C[-3],1,0))` | `I7: =IF(G7="","",IF(G7>=F7,1,0))` | 25 | I7:I18, I22:I34 |
| `=IF(R[0]C[-1]="","",AVERAGE(R[0]C[-1]))` | `J7: =IF(I7="","",AVERAGE(I7))` | 25 | J7:J18, J22:J34 |
| `=IF(R[0]C[-1]="","",IF(R[0]C[-1]<=R[0]C[-2],1,0))` | `H38: =IF(G38="","",IF(G38<=F38,1,0))` | 24 | H38:H61 |
| `=IF(R[0]C[-1]="","",R[0]C[-1])` | `I38: =IF(H38="","",H38)` | 24 | I38:I61 |
| `=IF(R[0]C[-2]="","",AVERAGE(R7C[-2]:R[0]C[-2]))` | `L8: =IF(J8="","",AVERAGE(J$7:J8))` | 11 | L8:L18 |
| `=IF(R[0]C[-2]="","",AVERAGE(R22C[-2]:R[0]C[-2]))` | `L23: =IF(J23="","",AVERAGE(J$22:J23))` | 10 | L23:L25, L28:L34 |
| `=IF(COUNT(R[0]C[-1]:R[0]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[0]C[-1]))` | `J49: =IF(COUNT(I49:I49)=0,"",AVERAGE(I49:I49))` | 5 | J49:J50, J57:J59 |
| `=IF(R[0]C[-2]="","",AVERAGE(R38C[-2]:R[0]C[-2]))` | `L49: =IF(J49="","",AVERAGE(J$38:J49))` | 5 | L49:L50, L57:L59 |
| `=IF(R[0]C[-2]="","",R[0]C[-2])` | `L7: =IF(J7="","",J7)` | 3 | L7, L22, L38 |
| `=IF(COUNT(R[0]C[-1]:R[1]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[1]C[-1]))` | `J38: =IF(COUNT(I38:I39)=0,"",AVERAGE(I38:I39))` | 3 | J38, J47, J60 |
| `=IF(COUNT(R[0]C[-1]:R[2]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[2]C[-1]))` | `J40: =IF(COUNT(I40:I42)=0,"",AVERAGE(I40:I42))` | 3 | J40, J51, J54 |
| `=IF(R[0]C[-2]="","",AVERAGE(R38C[-2]:R[2]C[-2]))` | `L40: =IF(J40="","",AVERAGE(J$38:J42))` | 3 | L40, L51, L54 |
| `=IF(R[0]C[-2]="","",AVERAGE(R38C[-2]:R[1]C[-2]))` | `L47: =IF(J47="","",AVERAGE(J$38:J48))` | 2 | L47, L60 |
| `=IF(COUNT('1. Quality of MTRI'!R[0]C[2]:R[3]C[2])=0,"",COUNT('1. Quality of MTRI'!R[0]C[2]:R[3]C[2]))` | `G7: =IF(COUNT('1. Quality of MTRI'!I7:I10)=0,"",COUNT('1. Quality of MTRI'!I7:I10))` | 1 | G7 |
| `=IF(COUNT('1. Quality of MTRI'!R[4]C[2]:R[8]C[2])=0,"",COUNT('1. Quality of MTRI'!R[4]C[2]:R[8]C[2]))` | `G8: =IF(COUNT('1. Quality of MTRI'!I12:I16)=0,"",COUNT('1. Quality of MTRI'!I12:I16))` | 1 | G8 |
| `=IF(COUNT('1. Quality of MTRI'!R[9]C[2]:R[14]C[2])=0,"",COUNT('1. Quality of MTRI'!R[9]C[2]:R[14]C[2]))` | `G9: =IF(COUNT('1. Quality of MTRI'!I18:I23)=0,"",COUNT('1. Quality of MTRI'!I18:I23))` | 1 | G9 |
| `=IF(COUNT('1. Quality of MTRI'!R[15]C[2]:R[22]C[2])=0,"",COUNT('1. Quality of MTRI'!R[15]C[2]:R[22]C[2]))` | `G10: =IF(COUNT('1. Quality of MTRI'!I25:I32)=0,"",COUNT('1. Quality of MTRI'!I25:I32))` | 1 | G10 |
| `=IF(COUNT('1. Quality of MTRI'!R[23]C[2]:R[24]C[2])=0,"",COUNT('1. Quality of MTRI'!R[23]C[2]:R[24]C[2]))` | `G11: =IF(COUNT('1. Quality of MTRI'!I34:I35)=0,"",COUNT('1. Quality of MTRI'!I34:I35))` | 1 | G11 |
| `=IF(COUNT('1. Quality of MTRI'!R[25]C[2]:R[30]C[2])=0,"",COUNT('1. Quality of MTRI'!R[25]C[2]:R[30]C[2]))` | `G12: =IF(COUNT('1. Quality of MTRI'!I37:I42)=0,"",COUNT('1. Quality of MTRI'!I37:I42))` | 1 | G12 |
| `=IF(COUNT('1. Quality of MTRI'!R[31]C[2]:R[36]C[2])=0,"",COUNT('1. Quality of MTRI'!R[31]C[2]:R[36]C[2]))` | `G13: =IF(COUNT('1. Quality of MTRI'!I44:I49)=0,"",COUNT('1. Quality of MTRI'!I44:I49))` | 1 | G13 |
| `=IF(COUNT('1. Quality of MTRI'!R[37]C[2]:R[40]C[2])=0,"",COUNT('1. Quality of MTRI'!R[37]C[2]:R[40]C[2]))` | `G14: =IF(COUNT('1. Quality of MTRI'!I51:I54)=0,"",COUNT('1. Quality of MTRI'!I51:I54))` | 1 | G14 |
| `=IF(COUNT('1. Quality of MTRI'!R[41]C[2]:R[46]C[2])=0,"",COUNT('1. Quality of MTRI'!R[41]C[2]:R[46]C[2]))` | `G15: =IF(COUNT('1. Quality of MTRI'!I56:I61)=0,"",COUNT('1. Quality of MTRI'!I56:I61))` | 1 | G15 |
| `=IF(COUNT('1. Quality of MTRI'!R[47]C[2]:R[51]C[2])=0,"",COUNT('1. Quality of MTRI'!R[47]C[2]:R[51]C[2]))` | `G16: =IF(COUNT('1. Quality of MTRI'!I63:I67)=0,"",COUNT('1. Quality of MTRI'!I63:I67))` | 1 | G16 |
| `=IF(COUNT('1. Quality of MTRI'!R[52]C[2]:R[63]C[2])=0,"",COUNT('1. Quality of MTRI'!R[52]C[2]:R[63]C[2]))` | `G17: =IF(COUNT('1. Quality of MTRI'!I69:I80)=0,"",COUNT('1. Quality of MTRI'!I69:I80))` | 1 | G17 |
| `=IF(COUNT('1. Quality of MTRI'!R[64]C[2]:R[69]C[2])=0,"",COUNT('1. Quality of MTRI'!R[64]C[2]:R[69]C[2]))` | `G18: =IF(COUNT('1. Quality of MTRI'!I82:I87)=0,"",COUNT('1. Quality of MTRI'!I82:I87))` | 1 | G18 |
| `=IF(R[0]C[-2]="","",AVERAGE(R22C[-2]:R[1]C[-2]))` | `L26: =IF(J26="","",AVERAGE(J$22:J27))` | 1 | L26 |
| `=IF(COUNT(R[0]C[-1]:R[3]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[3]C[-1]))` | `J43: =IF(COUNT(I43:I46)=0,"",AVERAGE(I43:I46))` | 1 | J43 |
| `=IF(R[0]C[-2]="","",AVERAGE(R38C[-2]:R[3]C[-2]))` | `L43: =IF(J43="","",AVERAGE(J$38:J46))` | 1 | L43 |

### 2.3 Layout Excel

| Properti | Nilai |
|---|---|
| Rentang menurut Excel | A1:L61 (nilai terisi sampai L61) |
| Status sheet | visible |
| Zoom | 55% |
| Garis kisi | tampil |
| Default lebar kolom / tinggi baris | 9,16 / 15,5 |
| Print | area (tidak diatur); portrait; kertas 9; skala -; fit-to-page None |
| Freeze pane | tidak ada |
| Autofilter | tidak ada |
| Conditional formatting / data validation / hyperlink / komentar | 0 / 0 / 0 / 0 |
| Baris tersembunyi | 0 |
| Kolom tersembunyi | tidak ada |
| Sel digabung | 16 rentang |

**Lebar kolom:** A–B = 9,16; C = 100,84; D = 16,84; E = 21,52; F–I = 15,84; J = 19,16; K = 27,52; L = 21,34; M–N = 9,16.

**Tinggi baris (pt):** 2 = 23,0; 6 = 35,0; 21 = 36,0; 22 = 115,0; 23–34 = 133,0; 37 = 31,0; 38–40 = 17,0; 49 = 22,0; 50 = 25,0; 51–61 = 15,0.

**Palet isian sel (solid):**

| Hex | Jumlah sel | Contoh |
|---|---:|---|
| `FFFF00` | 33 | B6, C6, D6, E6 |
| `00FF00` | 2 | L17, L59 |

**Font pada sel terisi (nama, ukuran, bold/italic, warna):** Roboto light 11.0 #000000 ×261; Roboto Light 11.0 #000000 ×88; Calibri 11.0 #000000 ×76; Roboto light 11.0 B #000000 ×43; Roboto Light 11.0 B #000000 ×13; Roboto Light 11.0 ×7; Roboto light 16.0 B #000000 ×2; Roboto light 11.0 #FF0000 ×2.

**Format angka non-General per kolom:** H: `0%` ×52; J: `0%` ×37; L: `0%` ×36.

**Border:** 572 sel memakai border (umumnya tipis pada tabel).

**Sel digabung (16):** C7:C18, L26:L27, J38:J39, L38:L39, J40:J42, L40:L42, J43:J46, L43:L46, J47:J48, L47:L48, J51:J53, L51:L53, J54:J56, L54:L56, J60:J61, L60:L61.

**Gambar (15, `twoCellAnchor` `oneCell`, semua di kolom K):** salinan berukuran maksimum 1400 px ada di folder `images/` pada file ZIP (dikonversi ke JPEG; EMF dikonversi lewat LibreOffice).

| No | File gambar | Asal di workbook | Anchor (kolom K, baris) | No dan indikator di baris itu |
|---:|---|---|---|---|
| 1 | `images/kaizen_baris22_01.jpg` | `image4.png` (Picture 1) | K22 (sampai K22) | 1 — PEMBUATAN COVER MATRIX PACKAGING DAN IK MESIN / Pembuatan cover page dengan AI, memudahkan saya untuk membuat  |
| 2 | `images/kaizen_baris22_02.jpg` | `image5.png` (Picture 3) | K22 (sampai K22) | 1 — PEMBUATAN COVER MATRIX PACKAGING DAN IK MESIN / Pembuatan cover page dengan AI, memudahkan saya untuk membuat  |
| 3 | `images/kaizen_baris23_03.jpg` | `image18.emf` (Picture 9) | K23 (sampai K23) | 2 — PEMBUATAN REKAP TRIAL RETORT NASI DAN MENU BASAH / Pembuatan rekap untuk memudahkan penulusuran trial dan pemb |
| 4 | `images/kaizen_baris24_04.jpg` | `image8.png` (Picture 8) | K24 (sampai K24) | 3 — EDIT FOTO DENGAN PEMANFAATAN AI / Memudahkan teknis dalam pembuatan Rancangan mutu booth ramen PRJ. Jika ada i |
| 5 | `images/kaizen_baris25_05.jpg` | `image7.png` (Picture 7) | K25 (sampai K25) | 4 — PEMBUATAN VIDIO COVER LAGU UNTUK YEL-YEL AKK / Vidio dibuat untuk menunjang performance AKK. Vidio dibuat deng |
| 6 | `images/kaizen_baris26_06.jpg` | `image6.png` (Picture 5) | K26 (sampai K26) | 5 — PEMBUATAN APLIKASI WALKIN-WEB 2.0 / Apilkasi ini dibuat untuk menggantikan pencatatan keluar dan masuk barang  |
| 7 | `images/kaizen_baris27_07.jpg` | `image9.png` (Picture 10) | K27 (sampai K27) | 6 — TRIAL RTH DENGAN BERBAGAI METODE / Produk BT ditambahkan perlakuan WHC lahu di steam / steam & grill / Boil. H |
| 8 | `images/kaizen_baris28_08.jpg` | `image17.emf` (Picture 5) | K28 (sampai K28) | 7 — PEMBUATAN REKAP TRIAL / RANCOB RTH / Pembuatan rekap untuk memudahkan penulusuran trial dan pembuatan rancanga |
| 9 | `images/kaizen_baris29_09.jpg` | `image10.png` (Picture 4) | K29 (sampai K29) | 8 — PEMBUATAN APLIKASI WEB SPSS / Apilkasi ini dibuat untuk membantu analisis panelis untuk uji deskriptif dan uji |
| 10 | `images/kaizen_baris30_10.jpg` | `image16.emf` (Picture 2) | K30 (sampai K30) | 9 — MEMBUAT SISTEM PLU OTOMATIS / Sistem ini dibuat pada excel, user tinggal memasukan menunya maka langsung muncu |
| 11 | `images/kaizen_baris31_11.jpg` | `image11.png` (Picture 16) | K31 (sampai K31) | 10 — PEMBUATAN MOCK UP LUNCH BOX (DIY) / Pembuatan mock up biasanya dilakukan di vendor untuk meminta sampel baru d |
| 12 | `images/kaizen_baris32_12.jpg` | `image13.png` (Picture 18) | K32 (sampai K32) | 11 — INISIASI TRIAL RTH DENGAN MESIN SHINAGAWA / Sebelumnya RTH dilakukan manual dengan ketel plant 1 dimana hasiln |
| 13 | `images/kaizen_baris33_13.jpg` | `image14.jpeg` (Picture 19) | K33 (sampai K33) | 12 — PENGGUNAAN AI UNTUK EDIT GAMBAR PROJECT DINE IN TOOLS / Pada kemasan dine in tool yang sudah fix sebagian besa |
| 14 | `images/kaizen_baris33_14.jpg` | `image15.emf` (Picture 1) | K33 (sampai K33) | 12 — PENGGUNAAN AI UNTUK EDIT GAMBAR PROJECT DINE IN TOOLS / Pada kemasan dine in tool yang sudah fix sebagian besa |
| 15 | `images/kaizen_baris34_15.jpg` | `image12.png` (Picture 17) | K34 (sampai K34) | 13 — PEMBUATAN MASTER PLU OTOMATIS / Pembuatan master PLU saat ini diinput manual dari dokumen PLU penyajian, 1 men |


## 3. Sheet `3. Maintaining MTRI System Std.`

Bagian: A. Sistem Compliance (sub-langkah a–j per project), lalu Basic Principle Operational Compliance dan Documentation & Filing. Kolom sama dengan sheet 1 (`B` No, `C` indikator/sub-langkah, `D` PIC, ..., `L` Act Performance).

### 3.1 Isi (A2:L732, 705 baris terisi)

| Baris | A | B | C | D | E | F | G | H | I | J | K | L |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | 3 | Maintaining 'Machine & Tools Research Improvement System' Standar |  |  |  |  |  |  |  |  |  |  |
| 4 |  | **A. SISTEM COMPLIANCE** |  |  |  |  |  |  |  |  |  |  |
| 5 |  | No | INDIKATOR | PIC | Bulan | Std / Target | Ach / (tgl Pelaks) | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 6 |  | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | YUDI |  |  |  |  |  |  |  |  |
| 7 |  |  | a. Briefing PRF & Timeline |  | Desember | 26 | 26 | 1 | 1 | 1 |  |  |
| 8 |  |  | b. Review PRF, Process & Planning |  | Desember | 26 | 26 | 1 | 1 |  |  |  |
| 9 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Desember | 29 | 29 | 1 | 1 |  |  |  |
| 10 |  |  | d. Trial Produk |  | Januari | 6 | 6 | 1 | 1 |  |  |  |
| 11 |  |  | e. Evaluasi Produk |  | Januari | 9 | 8 | 1 | 1 |  |  |  |
| 12 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Januari | 19 | 13 | 1 | 1 |  |  |  |
| 13 |  |  | g. Serah Terima Dok LHP ke req |  | Januari | 19 | 13 | 1 | 1 |  |  |  |
| 14 |  | 2 | ALTERNATIF PAPERBOWL 600ML |  |  |  |  |  |  |  |  |  |
| 15 |  |  | a. Briefing PRF & Timeline | YUDI | Desember | 16 | 16 | 1 | 1 | 1 |  |  |
| 16 |  |  | b. Review PRF, Process & Planning |  | Desember | 16 | 16 | 1 | 1 |  |  |  |
| 17 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 12 | 12 | 1 | 1 |  |  |  |
| 18 |  |  | d. Trial Produk |  | Januari | 13 | 13 | 1 | 1 |  |  |  |
| 19 |  |  | e. Evaluasi Produk |  | Januari | 15 | 14 | 1 | 1 |  |  |  |
| 20 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Januari | 19 | 19 | 1 | 1 |  |  |  |
| 21 |  |  | g. Serah Terima Dok LHP ke req |  | Januari | 19 | 19 | 1 | 1 |  |  |  |
| 22 |  | 3 | ALTERNATIF SEDOTAN KONYAKU |  |  |  |  |  |  |  |  |  |
| 23 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 24 |  |  | b. Review PRF, Process & Planning |  | Januari | 20 | 20 | 1 | 1 |  |  |  |
| 25 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 26 |  |  | d. Trial Produk |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 27 |  |  | e. Evaluasi Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 28 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Januari | 26 | 26 | 1 | 1 |  |  |  |
| 29 |  |  | g. Serah Terima Dok LHP ke req |  | Januari | 26 | 26 | 1 | 1 |  |  |  |
| 30 |  | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS |  |  |  |  |  |  |  |  |  |
| 31 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 12 | 12 | 1 | 1 | 1 |  | 1 |
| 32 |  |  | b. Review PRF, Process & Planning |  | Januari | 12 | 12 | 1 | 1 |  |  |  |
| 33 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 13 | 13 | 1 | 1 |  |  |  |
| 34 |  |  | d. Trial Produk |  | Januari | 14 | 14 | 1 | 1 |  |  |  |
| 35 |  |  | e. Evaluasi Produk |  | Januari | 14 | 14 | 1 | 1 |  |  |  |
| 36 |  |  | f. Benchtop Store |  | Januari | 14 | 14 | 1 | 1 |  |  |  |
| 37 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Januari | 21 | 20 | 1 | 1 |  |  |  |
| 38 |  |  | h. Serah Terima Dok LHP ke req |  | Januari | 21 | 20 | 1 | 1 |  |  |  |
| 40 |  | 1 | SUPPORT PROJECT QUALITY | YUDI |  |  |  |  |  |  |  |  |
| 41 |  |  | a. Briefing PRF & Timeline |  | Januari | 9 | 9 | 1 | 1 | 1 |  |  |
| 42 |  |  | b. Review PRF, Process & Planning |  | Januari | 9 | 9 | 1 | 1 |  |  |  |
| 43 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 12 | 12 | 1 | 1 |  |  |  |
| 44 |  |  | d. Trial Produk |  | Januari | 15 | 15 | 1 | 1 |  |  |  |
| 45 |  |  | e. Evaluasi Produk |  | Januari | 27 | 27 | 1 | 1 |  |  |  |
| 46 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Februari | 20 | 20 | 1 | 1 |  |  |  |
| 47 |  |  | g. Serah Terima Dok LHP ke req |  | Februari | 20 | 20 | 1 | 1 |  |  |  |
| 48 |  | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI |  |  |  |  |  |  |  |  |  |
| 49 |  |  | a. Briefing PRF & Timeline | YUDI | Februari | 2 | 2 | 1 | 1 | 1 |  |  |
| 50 |  |  | b. Review PRF, Process & Planning |  | Februari | 3 | 3 | 1 | 1 |  |  |  |
| 51 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Februari | 4 | 4 | 1 | 1 |  |  |  |
| 52 |  |  | d. Trial Produk |  | Februari | 2 | 2 | 1 | 1 |  |  |  |
| 53 |  |  | e. Evaluasi Produk |  | Februari | 6 | 6 | 1 | 1 |  |  |  |
| 54 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Februari | 6 | 6 | 1 | 1 |  |  |  |
| 55 |  |  | g. Serah Terima Dok LHP ke req |  | Februari | 13 | 13 | 1 | 1 |  |  |  |
| 56 |  | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 |  |  |  |  |  |  |  |  |  |
| 57 |  |  | a. Briefing PRF & Timeline | YUDI | Februari | 6 | 6 | 1 | 1 | 0.857142857142857 |  |  |
| 58 |  |  | b. Review PRF, Process & Planning |  | Februari | 6 | 6 | 1 | 1 |  |  |  |
| 59 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Februari | 6 | 6 | 1 | 1 |  |  |  |
| 60 |  |  | d. Trial Produk |  | Februari | 6 | 6 | 1 | 1 |  |  |  |
| 61 |  |  | e. Evaluasi Produk |  | Februari | 11 | 11 | 1 | 1 |  |  |  |
| 62 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Februari | 13 | 13 | 1 | 1 |  |  |  |
| 63 |  |  | g. Serah Terima Dok LHP ke req |  | Februari | 13 | 20 | 0 | 0 |  |  |  |
| 64 |  | 4 | PAN HARD ANODIZED MAXIM size 36 cm |  |  |  |  |  |  |  |  |  |
| 65 |  |  | a. Briefing PRF & Timeline | YUDI | Februari | 19 | 19 | 1 | 1 | 1 |  |  |
| 66 |  |  | b. Review PRF, Process & Planning |  | Februari | 19 | 19 | 1 | 1 |  |  |  |
| 67 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Februari | 24 | 24 | 1 | 1 |  |  |  |
| 68 |  |  | d. Trial Produk |  | Februari | 27 | 27 | 1 | 1 |  |  |  |
| 69 |  |  | e. Evaluasi Produk |  | Februari | 27 | 27 | 1 | 1 |  |  |  |
| 70 |  |  | f. Benchtop Store |  | Februari | 27 | 27 | 1 | 1 |  |  |  |
| 71 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Februari | 24 | 24 | 1 | 1 |  |  |  |
| 72 |  |  | h. Serah Terima Dok LHP ke req |  | Februari | 24 | 24 | 1 | 1 |  |  |  |
| 73 |  | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT |  |  |  |  |  |  |  |  |  |
| 74 |  |  | a. Briefing PRF & Timeline | YUDI | Februari | 9 | 9 | 1 | 1 | 0.875 |  | 0.970238095238095 |
| 75 |  |  | b. Review PRF, Process & Planning |  | Februari | 9 | 9 | 1 | 1 |  |  |  |
| 76 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Februari | 12 | 12 | 1 | 1 |  |  |  |
| 77 |  |  | d. Trial Produk |  | Februari | 13 | 13 | 1 | 1 |  |  |  |
| 78 |  |  | e. Evaluasi Produk |  | Februari | 16 | 16 | 1 | 1 |  |  |  |
| 79 |  |  | f. Benchtop Store |  | Februari | 18 | 18 | 1 | 1 |  |  |  |
| 80 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Februari | 19 | 19 | 1 | 1 |  |  |  |
| 81 |  |  | h. Serah Terima Dok LHP ke req |  | Februari | 19 | 24 | 0 | 0 |  |  |  |
| 83 |  | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | YUDI |  |  |  |  |  |  |  |  |
| 84 |  |  | a. Briefing PRF & Timeline |  | Maret | 17 | 17 | 1 | 1 | 1 |  |  |
| 85 |  |  | b. Review PRF, Process & Planning |  | Maret | 17 | 17 | 1 | 1 |  |  |  |
| 86 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 18 | 18 | 1 | 1 |  |  |  |
| 87 |  |  | d. Trial Produk |  | Maret | 26 | 26 | 1 | 1 |  |  |  |
| 88 |  |  | e. Evaluasi Produk |  | Maret | 27 | 27 | 1 | 1 |  |  |  |
| 89 |  | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG |  |  |  |  |  |  |  |  |  |
| 90 |  |  | a. Briefing PRF & Timeline | YUDI | Maret | 2 | 2 | 1 | 1 | 1 |  |  |
| 91 |  |  | b. Review PRF, Process & Planning |  | Maret | 4 | 4 | 1 | 1 |  |  |  |
| 92 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 6 | 6 | 1 | 1 |  |  |  |
| 93 |  |  | d. Trial Produk |  | Maret | 10 | 10 | 1 | 1 |  |  |  |
| 94 |  |  | e. Evaluasi Produk |  | Maret | 13 | 13 | 1 | 1 |  |  |  |
| 95 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Maret | 18 | 18 | 1 | 1 |  |  |  |
| 96 |  |  | g. Serah Terima Dok LHP ke req |  | Maret | 18 | 18 | 1 | 1 |  |  |  |
| 97 |  | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE |  |  |  |  |  |  |  |  |  |
| 98 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 8 | 8 | 1 | 1 | 1 |  |  |
| 99 |  |  | b. Review PRF, Process & Planning |  | Januari | 8 | 8 | 1 | 1 |  |  |  |
| 100 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 6 | 2026-01-08 | 1 | 1 |  |  |  |
| 101 |  |  | d. Becnhtop Produksi |  | Maret | 6 | 2026-01-08 | 1 | 1 |  |  |  |
| 102 |  |  | e. Trial Produk |  | April | 3 | 2026-01-20 | 1 | 1 |  |  |  |
| 103 |  |  | f. Evaluasi Produk |  | Mei | 22 | 2026-01-20 | 1 | 1 |  |  |  |
| 104 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Juni | 2 | 2026-03-11 | 1 | 1 |  |  |  |
| 105 |  |  | h. Serah Terima Dok LHP ke req |  | Juni | 30 | 2026-03-11 | 1 | 1 |  |  |  |
| 106 |  | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA |  |  |  |  |  |  |  |  |  |
| 107 |  |  | a. Briefing PRF & Timeline | YUDI | Februari | 20 | 20 | 1 | 1 | 1 |  |  |
| 108 |  |  | b. Review PRF, Process & Planning |  | Februari | 20 | 20 | 1 | 1 |  |  |  |
| 109 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Februari | 20 | 20 | 1 | 1 |  |  |  |
| 110 |  |  | d. Trial Produk |  | Februari | 6 | 6 | 1 | 1 |  |  |  |
| 111 |  |  | e. Evaluasi Produk |  | Maret | 4 | 4 | 1 | 1 |  |  |  |
| 112 |  |  | f. Benchtop Store |  | Maret | 6 | 5 | 1 | 1 |  |  |  |
| 113 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Maret | 6 | 5 | 1 | 1 |  |  |  |
| 114 |  |  | h. Serah Terima Dok LHP ke req |  | Maret | 6 | 5 | 1 | 1 |  |  |  |
| 115 |  | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA |  |  |  |  |  |  |  |  |  |
| 116 |  |  | a. Briefing PRF & Timeline | YUDI | Februari | 20 | 20 | 1 | 1 | 1 |  |  |
| 117 |  |  | b. Review PRF, Process & Planning |  | Februari | 20 | 20 | 1 | 1 |  |  |  |
| 118 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Februari | 20 | 20 | 1 | 1 |  |  |  |
| 119 |  |  | d. Trial Produk |  | Februari | 6 | 6 | 1 | 1 |  |  |  |
| 120 |  |  | e. Evaluasi Produk |  | Maret | 4 | 4 | 1 | 1 |  |  |  |
| 121 |  |  | f. Benchtop Store |  | Maret | 6 | 5 | 1 | 1 |  |  |  |
| 122 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Maret | 6 | 5 | 1 | 1 |  |  |  |
| 123 |  |  | h. Serah Terima Dok LHP ke req |  | Maret | 6 | 5 | 1 | 1 |  |  |  |
| 124 |  | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY |  |  |  |  |  |  |  |  |  |
| 125 |  |  | a. Briefing PRF & Timeline | YUDI | Maret | 13 | 13 | 1 | 1 | 1 |  | 0.982142857142857 |
| 126 |  |  | b. Review PRF, Process & Planning |  | Maret | 13 | 13 | 1 | 1 |  |  |  |
| 127 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 13 | 13 | 1 | 1 |  |  |  |
| 128 |  |  | d. Trial Produk |  | Maret | 13 | 13 | 1 | 1 |  |  |  |
| 129 |  |  | e. Evaluasi Produk |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 130 |  |  | f. Benchtop Store |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 131 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Maret | 18 | 18 | 1 | 1 |  |  |  |
| 132 |  |  | h. Serah Terima Dok LHP ke req |  | Maret | 18 | 18 | 1 | 1 |  |  |  |
| 134 |  | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | YUDI |  |  |  |  |  |  |  |  |
| 135 |  |  | a. Briefing PRF & Timeline |  | Februari | 3 | 3 | 1 | 1 | 0.428571428571429 |  |  |
| 136 |  |  | b. Review PRF, Process & Planning |  | Februari | 3 | 3 | 1 | 1 |  |  |  |
| 137 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Februari | 3 | 3 | 1 | 1 |  |  |  |
| 138 |  |  | d. Becnhtop Produksi |  | Februari | 27 | 2026-04-07 | 0 | 0 |  |  |  |
| 139 |  |  | e. PT |  | Maret | 6 | 2026-04-09 | 0 | 0 |  |  |  |
| 140 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Maret | 27 | 2026-04-30 | 0 | 0 |  |  |  |
| 141 |  |  | g. Serah Terima Dok LHP ke req |  | Maret | 30 | 2026-04-30 | 0 | 0 |  |  |  |
| 142 |  | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM |  |  |  |  |  |  |  |  |  |
| 143 |  |  | a. Briefing PRF & Timeline | YUDI | Maret | 10 | 10 | 1 | 1 | 1 |  |  |
| 144 |  |  | b. Review PRF, Process & Planning |  | Maret | 10 | 10 | 1 | 1 |  |  |  |
| 145 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 23 | 20 | 1 | 1 |  |  |  |
| 146 |  |  | d. Becnhtop Produksi |  | Maret | 23 | 20 | 1 | 1 |  |  |  |
| 147 |  |  | e. PT |  | Maret | 27 | 24 | 1 | 1 |  |  |  |
| 148 |  |  | f. Evaluasi Produk |  | Maret | 30 | 30 | 1 | 1 |  |  |  |
| 149 |  |  | g. Surat Informasi/LHP/Resume Internal |  | April | 10 | 10 | 1 | 1 |  |  |  |
| 150 |  |  | h. Serah Terima Dok LHP ke req |  | April | 10 | 10 | 1 | 1 |  |  |  |
| 151 |  | 3 | PAN HARD ANODIZED MAXIM size 32 cm |  |  |  |  |  |  |  |  |  |
| 152 |  |  | a. Briefing PRF & Timeline | YUDI | Maret | 16 | 16 | 1 | 1 | 0.428571428571429 |  |  |
| 153 |  |  | b. Review PRF, Process & Planning |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 154 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 25 | 25 | 1 | 1 |  |  |  |
| 155 |  |  | d. Trial Produk |  | Maret | 27 | 2026-04-06 | 0 | 0 |  |  |  |
| 156 |  |  | e. Evaluasi Produk |  | Maret | 27 | 2026-04-06 | 0 | 0 |  |  |  |
| 157 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Maret | 31 | 2026-04-17 | 0 | 0 |  |  |  |
| 158 |  |  | g. Serah Terima Dok LHP ke req |  | Maret | 13 | 2026-04-17 | 0 | 0 |  |  |  |
| 159 |  | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN |  |  |  |  |  |  |  |  |  |
| 160 |  |  | a. Briefing PRF & Timeline | YUDI | Maret | 18 | 18 | 1 | 1 | 1 |  |  |
| 161 |  |  | b. Review PRF, Process & Planning |  | Maret | 18 | 18 | 1 | 1 |  |  |  |
| 162 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 25 | 25 | 1 | 1 |  |  |  |
| 163 |  |  | d. Trial Produk |  | Maret | 30 | 25-30 | 1 | 1 |  |  |  |
| 164 |  |  | g. Surat Informasi/LHP/Resume Internal |  | April | 10 | 10 | 1 | 1 |  |  |  |
| 165 |  |  | h. Serah Terima Dok LHP ke req |  | April | 10 | 10 | 1 | 1 |  |  |  |
| 166 |  | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE |  |  |  |  |  |  |  |  |  |
| 167 |  |  | a. Briefing PRF & Timeline | YUDI | April | 14 | 14 | 1 | 1 | 0.666666666666667 |  |  |
| 168 |  |  | b. Review PRF, Process & Planning |  | April | 16 | 16 | 1 | 1 |  |  |  |
| 169 |  |  | d. Trial Produk |  | April | 24 | 28 | 0 | 0 |  |  |  |
| 170 |  |  | f. Benchtop Store |  | April | 24 | 28 | 0 | 0 |  |  |  |
| 171 |  |  | g. Surat Informasi/LHP/Resume Internal |  | April | 30 | 30 | 1 | 1 |  |  |  |
| 172 |  |  | h. Serah Terima Dok LHP ke req |  | April | 30 | 30 | 1 | 1 |  |  |  |
| 173 |  | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS |  |  |  |  |  |  |  |  |  |
| 174 |  |  | a. Briefing PRF & Timeline | YUDI | Maret | 13 | 13 | 1 | 1 | 0.75 |  |  |
| 175 |  |  | b. Review PRF, Process & Planning |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 176 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 177 |  |  | d. benchtop produksi |  | Maret | 13 | 13 | 1 | 1 |  |  |  |
| 178 |  |  | e. PT |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 179 |  |  | e. Evaluasi Produk |  | Maret | 31 | 31 | 1 | 1 |  |  |  |
| 180 |  |  | g. Surat Informasi/LHP/Resume Internal |  | April | 10 | 17 | 0 | 0 |  |  |  |
| 181 |  |  | h. Serah Terima Dok LHP ke req |  | April | 10 | 17 | 0 | 0 |  |  |  |
| 182 |  | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS |  |  |  |  |  |  |  |  |  |
| 183 |  |  | a. Briefing PRF & Timeline | YUDI | Maret | 13 | 13 | 1 | 1 | 0.75 |  |  |
| 184 |  |  | b. Review PRF, Process & Planning |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 185 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 186 |  |  | d. benchtop produksi |  | Maret | 13 | 13 | 1 | 1 |  |  |  |
| 187 |  |  | e. PT |  | Maret | 16 | 16 | 1 | 1 |  |  |  |
| 188 |  |  | e. Evaluasi Produk |  | Maret | 31 | 31 | 1 | 1 |  |  |  |
| 189 |  |  | g. Surat Informasi/LHP/Resume Internal |  | April | 10 | 17 | 0 | 0 |  |  |  |
| 190 |  |  | h. Serah Terima Dok LHP ke req |  | April | 10 | 17 | 0 | 0 |  |  |  |
| 191 |  | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 |  |  |  |  |  |  |  |  |  |
| 192 |  |  | a. Briefing PRF & Timeline | YUDI | April | 6 | 6 | 1 | 1 | 1 |  | 0.902432712215321 |
| 193 |  |  | b. Review PRF, Process & Planning |  | April | 6 | 6 | 1 | 1 |  |  |  |
| 194 |  |  | c. Pemenuhan Bahan Baku & Alat |  | April | 8 | 8 | 1 | 1 |  |  |  |
| 195 |  |  | d. Benchtop Store |  | April | 14 | 14 | 1 | 1 |  |  |  |
| 196 |  |  | g. Surat Informasi/LHP/Resume Internal |  | April | 17 | 17 | 1 | 1 |  |  |  |
| 197 |  |  | f. Serah Terima Dok Mutu ke QA |  | April | 17 | 17 | 1 | 1 |  |  |  |
| 199 |  | 1 | IMPROVEMENT MENU TERIYAKI / 1. GLAZING SAUCE TERIYAKI / 2. RM BOILED BEFORE MARINASI / Support Project Improvement Quality & Retort Lab Trial | YUDI |  |  |  |  |  |  |  |  |
| 200 |  |  | a. Briefing PRF & Timeline |  | Maret | 10 | 10 | 1 | 1 | 1 |  | 0.910238095238095 |
| 201 |  |  | b. Review PRF, Process & Planning |  | Maret | 10 | 10 | 1 | 1 |  |  |  |
| 202 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 11 | 10 | 1 | 1 |  |  |  |
| 203 |  |  | d. Trial Produk |  | Maret | 13 | 12 dan 13 | 1 | 1 |  |  |  |
| 204 |  |  | e. Evaluasi Produk |  | Mei | 8 | 2026-04-08 | 1 | 1 |  |  |  |
| 205 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Mei | 29 | 13-19 | 1 | 1 |  |  |  |
| 206 |  |  | g. Serah Terima Dok LHP ke req |  | Mei | 29 | 13-19 | 1 | 1 |  |  |  |
| 207 |  | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA |  |  |  |  |  |  |  |  |  |
| 208 |  |  | a. Briefing PRF & Timeline | YUDI | Mei | 27 | 27 | 1 | 1 | 1 |  |  |
| 209 |  |  | b. Review PRF, Process & Planning |  | Mei | 27 | 27 | 1 | 1 |  |  |  |
| 210 |  |  | d. Trial Produk |  | Mei | 29 | 28 | 1 | 1 |  |  |  |
| 211 |  |  | f. Benchtop Store |  | Mei | 29 | 28 | 1 | 1 |  |  |  |
| 212 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Juni | 2 | 2026-06-29 | 1 | 1 |  |  |  |
| 213 |  |  | h. Serah Terima Dok LHP ke req |  | Juni | 2 | 2026-06-29 | 1 | 1 |  |  |  |
| 215 |  | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | YUDI |  |  |  |  |  |  |  |  |
| 216 |  |  | a. Briefing PRF & Timeline |  | Mei | 4 | 4 | 1 | 1 | 1 |  |  |
| 217 |  |  | b. Review PRF, Process & Planning |  | Mei | 5 | 5 | 1 | 1 |  |  |  |
| 218 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Mei | 8 | 8 | 1 | 1 |  |  |  |
| 219 |  |  | d. Evaluasi |  | Mei | 22 | 22 | 1 | 1 |  |  |  |
| 220 |  |  | e. Benchtop Store |  | Mei | 22 | 22 | 1 | 1 |  |  |  |
| 221 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Juni | 5 | 5 | 1 | 1 |  |  |  |
| 222 |  |  | g. Serah Terima Dok LHP ke req |  | Juni | 5 | 5 | 1 | 1 |  |  |  |
| 223 |  | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) |  |  |  |  |  |  |  |  |  |
| 224 |  |  | a. Briefing PRF & Timeline | YUDI | Mei | 4 | 4 | 1 | 1 | 1 |  |  |
| 225 |  |  | b. Review PRF, Process & Planning |  | Mei | 4 | 4 | 1 | 1 |  |  |  |
| 226 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Mei | 8 | 8 | 1 | 1 |  |  |  |
| 227 |  |  | d. Becnhtop Produksi |  | Mei | 13 | 6 | 1 | 1 |  |  |  |
| 228 |  |  | f. Evaluasi Produk |  | Mei | 29 | 29 | 1 | 1 |  |  |  |
| 229 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Juni | 12 | 12 | 1 | 1 |  |  |  |
| 230 |  |  | h. Serah Terima Dok LHP ke req |  | Juni | 12 | 12 | 1 | 1 |  |  |  |
| 231 |  | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT |  |  |  |  |  |  |  |  |  |
| 232 |  |  | a. Briefing PRF & Timeline | YUDI | Mei | 19 | 19 | 1 | 1 | 1 |  |  |
| 233 |  |  | b. Review PRF, Process & Planning |  | Mei | 19 | 19 | 1 | 1 |  |  |  |
| 234 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Mei | 19 | 19 | 1 | 1 |  |  |  |
| 235 |  |  | d. Trial Produk |  | Juni | 2 | 2-9 | 1 | 1 |  |  |  |
| 236 |  |  | e. Evaluasi Produk |  | Juni | 12 | 12 | 1 | 1 |  |  |  |
| 237 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Juni | 30 | 30 | 1 | 1 |  |  |  |
| 238 |  |  | g. Serah Terima Dok LHP ke req |  | Juni | 30 | 30 | 1 | 1 |  |  |  |
| 239 |  | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm |  |  |  |  |  |  |  |  |  |
| 240 |  |  | a. Briefing PRF & Timeline | YUDI | Juni | 15 | 15 | 1 | 1 | 1 |  |  |
| 241 |  |  | b. Review PRF, Process & Planning |  | Juni | 15 | 15 | 1 | 1 |  |  |  |
| 242 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Juni | 19 | 19 | 1 | 1 |  |  |  |
| 243 |  |  | d. Trial Produk |  | Juni | 19 | 19 | 1 | 1 |  |  |  |
| 244 |  |  | f. Evaluasi Produk |  | Juni | 21 | 21 | 1 | 1 |  |  |  |
| 245 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Juni | 26 | 22 | 1 | 1 |  |  |  |
| 246 |  |  | h. Serah Terima Dok LHP ke req |  | Juni | 26 | 22 | 1 | 1 |  |  |  |
| 247 |  | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE |  |  |  |  |  |  |  |  |  |
| 248 |  |  | a. Briefing PRF & Timeline | YUDI | Mei | 26 | 26 | 1 | 1 | 0.666666666666667 |  |  |
| 249 |  |  | b. Review PRF, Process & Planning |  | Mei | 26 | 26 | 1 | 1 |  |  |  |
| 250 |  |  | d. Trial Produk |  | Mei | 29 | 29 | 1 | 1 |  |  |  |
| 251 |  |  | f. Evaluasi Produk |  | Juni | 4 | 4 | 1 | 1 |  |  |  |
| 252 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Juni | 5 | 9 | 0 | 0 |  |  |  |
| 253 |  |  | h. Serah Terima Dok LHP ke req |  | Juni | 5 | 9 | 0 | 0 |  |  |  |
| 254 |  | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE |  |  |  |  |  |  |  |  |  |
| 255 |  |  | a. Briefing PRF & Timeline | YUDI | Mei | 26 | 26 | 1 | 1 | 0.666666666666667 |  | 0.90610599078341 |
| 256 |  |  | b. Review PRF, Process & Planning |  | Mei | 26 | 26 | 1 | 1 |  |  |  |
| 257 |  |  | d. Trial Produk |  | Mei | 29 | 29 | 1 | 1 |  |  |  |
| 258 |  |  | f. Evaluasi Produk |  | Juni | 4 | 4 | 1 | 1 |  |  |  |
| 259 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Juni | 5 | 9 | 0 | 0 |  |  |  |
| 260 |  |  | h. Serah Terima Dok LHP ke req |  | Juni | 5 | 9 | 0 | 0 |  |  |  |
| 262 |  | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) |  |  |  |  |  |  |  |  |  |
| 263 |  |  | a. Briefing PRF & Timeline | YUDI | Juni | 16 | 16 | 1 | 1 | 1 |  |  |
| 264 |  |  | b. Review PRF, Process & Planning |  | Juni | 16 | 16 | 1 | 1 |  |  |  |
| 265 |  |  | c. Benchtop Produksi |  | Juni | 17 | 17 | 1 | 1 |  |  |  |
| 266 |  |  | d. PT |  | Juni | 25 | 25 | 1 | 1 |  |  |  |
| 267 |  |  | e. Evaluasi Produk |  | Juni | 29 | 29 | 1 | 1 |  |  |  |
| 268 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Juli | 10 | 6 | 1 | 1 |  |  |  |
| 269 |  |  | g. Serah Terima Dok LHP ke req |  | Juli | 10 | 6 | 1 | 1 |  |  |  |
| 270 |  | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 |  |  |  |  |  |  |  |  |  |
| 271 |  |  | a. Briefing PRF & Timeline | YUDI | Juli | 2 | 2 | 1 | 1 | 1 |  |  |
| 272 |  |  | b. Review PRF, Process & Planning |  | Juli | 2 | 2 | 1 | 1 |  |  |  |
| 273 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Juli | 3 | 3 | 1 | 1 |  |  |  |
| 274 |  |  | d. Trial Produk |  | Juli | 3 | 3 | 1 | 1 |  |  |  |
| 275 |  |  | e. Benchtop Produksi |  | Juli | 3 | 3 | 1 | 1 |  |  |  |
| 276 |  |  | f. Evaluasi Produk |  | Juli | 7 | 7 | 1 | 1 |  |  |  |
| 277 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Juli | 10 | 7 | 1 | 1 |  |  |  |
| 278 |  |  | h. Serah Terima Dok LHP ke req |  | Juli | 10 | 7 | 1 | 1 |  |  |  |
| 279 |  | 3 | ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE |  |  |  |  |  |  |  |  |  |
| 280 |  |  | a. Briefing PRF & Timeline | YUDI | Juli | 17 | 17 | 1 | 1 | 1 |  |  |
| 281 |  |  | b. Review PRF, Process & Planning |  | Juli | 17 | 17 | 1 | 1 |  |  |  |
| 282 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Juli | 21 | 21 | 1 | 1 |  |  |  |
| 283 |  |  | d. Trial Produk |  | Juli | 21 | 21 | 1 | 1 |  |  |  |
| 284 |  |  | e. Evaluasi Produk |  | Juli | 21 | 21 | 1 | 1 |  |  |  |
| 285 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Juli | 24 | 24 | 1 | 1 |  |  |  |
| 286 |  |  | g. Serah Terima Dok LHP ke req |  | Juli | 24 | 24 | 1 | 1 |  |  |  |
| 287 |  | 4 | ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE |  |  |  |  |  |  |  |  |  |
| 288 |  |  | a. Briefing PRF & Timeline | YUDI | Juli | 17 | 17 | 1 | 1 | 1 |  |  |
| 289 |  |  | b. Review PRF, Process & Planning |  | Juli | 17 | 17 | 1 | 1 |  |  |  |
| 290 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Juli | 21 | 21 | 1 | 1 |  |  |  |
| 291 |  |  | d. Trial Produk |  | Juli | 21 | 21 | 1 | 1 |  |  |  |
| 292 |  |  | e. Evaluasi Produk |  | Juli | 21 | 21 | 1 | 1 |  |  |  |
| 293 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Juli | 24 | 24 | 1 | 1 |  |  |  |
| 294 |  |  | g. Serah Terima Dok LHP ke req |  | Juli | 24 | 24 | 1 | 1 |  |  |  |
| 295 |  | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXTEND PROCESS |  |  |  |  |  |  |  |  |  |
| 296 |  |  | a. Briefing PRF & Timeline | YUDI | Juli | 20 | 20 | 1 | 1 | 1 |  |  |
| 297 |  |  | b. Review PRF, Process & Planning |  | Juli | 20 | 20 | 1 | 1 |  |  |  |
| 298 |  |  | c. Benchtop Produksi |  | Juli | 22 | 22 | 1 | 1 |  |  |  |
| 299 |  |  | d. PT |  | Juli | 24 | 24 | 1 | 1 |  |  |  |
| 300 |  |  | e. Evaluasi Produk |  | Juli | 28 | 28 | 1 | 1 |  |  |  |
| 301 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Juli | 31 | 31 | 1 | 1 |  |  |  |
| 302 |  |  | g. Serah Terima Dok LHP ke req |  | Juli | 31 | 31 | 1 | 1 |  |  |  |
| 303 |  | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI |  |  |  |  |  |  |  |  |  |
| 304 |  |  | a. Briefing PRF & Timeline | YUDI | Februari | 10 | 10 | 1 | 1 | 1 |  | 0.921332046332046 |
| 305 |  |  | b. Review PRF, Process & Planning |  | Februari | 10 | 10 | 1 | 1 |  |  |  |
| 306 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Maret | 6 | 6 | 1 | 1 |  |  |  |
| 307 |  |  | d. Surat Informasi/LHP/Resume Internal |  | Juni | 2 | 2 | 1 | 1 |  |  |  |
| 308 |  |  | e. Serah Terima Dok LHP ke req |  | Juli | 31 | 31 | 1 | 1 |  |  |  |
| 310 |  | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) |  |  |  |  |  |  |  |  |  |
| 311 |  |  | a. Briefing PRF & Timeline | YUDI | Juni | 5 | 5 | 1 | 1 | 0.6 |  |  |
| 312 |  |  | b. Review PRF, Process & Planning |  | Juni | 5 | 5 | 1 | 1 |  |  |  |
| 313 |  |  | c. Evaluasi Produk |  | Juli | 29 | 29 | 1 | 1 |  |  |  |
| 314 |  |  | d. Surat Informasi/LHP/Resume Internal |  | Agustus | 7 | 11 | 0 | 0 |  |  |  |
| 315 |  |  | e. Serah Terima Dok LHP ke req |  | Agustus | 7 | 10 | 0 | 0 |  |  |  |
| 316 |  | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG |  |  |  |  |  |  |  |  |  |
| 317 |  |  | a. Briefing PRF & Timeline | YUDI | Juli | 24 | 24 | 1 | 1 | 0.714285714285714 |  |  |
| 318 |  |  | b. Review PRF, Process & Planning |  | Juli | 24 | 24 | 1 | 1 |  |  |  |
| 319 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Agustus | 3 | 3 | 1 | 1 |  |  |  |
| 320 |  |  | d. Trial Produk |  | Agustus | 4 | 4 | 1 | 1 |  |  |  |
| 321 |  |  | e. Evaluasi Produk |  | Agustus | 5 | 5 | 1 | 1 |  |  |  |
| 322 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Agustus | 7 | 13 | 0 | 0 |  |  |  |
| 323 |  |  | g. Serah Terima Dok LHP ke req |  | Agustus | 7 | 13 | 0 | 0 |  |  |  |
| 324 |  | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO |  |  |  |  |  |  |  |  |  |
| 325 |  |  | a. Briefing PRF & Timeline | YUDI | Agustus | 3 | 3 | 1 | 1 | 0.714285714285714 |  |  |
| 326 |  |  | b. Review PRF, Process & Planning |  | Agustus | 4 | 4 | 1 | 1 |  |  |  |
| 327 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Agustus | 7 | 7 | 1 | 1 |  |  |  |
| 328 |  |  | d. Trial Produk |  | Agustus | 7 | 7 | 1 | 1 |  |  |  |
| 329 |  |  | e. Evaluasi Produk |  | Agustus | 10 | 10 | 1 | 1 |  |  |  |
| 330 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Agustus | 12 | 13 | 0 | 0 |  |  |  |
| 331 |  |  | g. Serah Terima Dok LHP ke req |  | Agustus | 12 | 13 | 0 | 0 |  |  |  |
| 332 |  | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA |  |  |  |  |  |  |  |  |  |
| 333 |  |  | a. Briefing PRF & Timeline | YUDI | Agustus | 3 | 3 | 1 | 1 | 0.714285714285714 |  | 0.898344947735192 |
| 334 |  |  | b. Review PRF, Process & Planning |  | Agustus | 4 | 4 | 1 | 1 |  |  |  |
| 335 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Agustus | 7 | 7 | 1 | 1 |  |  |  |
| 336 |  |  | d. Trial Produk |  | Agustus | 7 | 7 | 1 | 1 |  |  |  |
| 337 |  |  | e. Evaluasi Produk |  | Agustus | 10 | 10 | 1 | 1 |  |  |  |
| 338 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Agustus | 12 | 13 | 0 | 0 |  |  |  |
| 339 |  |  | g. Serah Terima Dok LHP ke req |  | Agustus | 12 | 13 | 0 | 0 |  |  |  |
| 341 |  | 1 | PAN COATING CERAMIC SIZE 26 CM |  |  |  |  |  |  |  |  |  |
| 342 |  |  | a. Briefing PRF & Timeline | YUDI | Agustus | 21 | 21 | 1 | 1 | 1 |  |  |
| 343 |  |  | b. Review PRF, Process & Planning |  | Agustus | 25 | 25 | 1 | 1 |  |  |  |
| 344 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Agustus | 28 | 28 | 1 | 1 |  |  |  |
| 345 |  |  | d. Trial Produk |  | Agustus | 28 | 28 | 1 | 1 |  |  |  |
| 346 |  |  | e. Evaluasi Produk |  | September | 3 | 3 | 1 | 1 |  |  |  |
| 347 |  |  | f. Surat Informasi/LHP/Resume Internal |  | September | 9 | 4 | 1 | 1 |  |  |  |
| 348 |  |  | g. Serah Terima Dok LHP ke req |  | September | 9 | 4 | 1 | 1 |  |  |  |
| 349 |  | 2 | LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 350 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 351 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 352 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 353 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 354 |  |  | e. Surat Informasi/LHP/Resume Internal |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 355 |  |  | f. Serah Terima Dok LHP ke req |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 356 |  | 3 | LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 357 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 358 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 359 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 360 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 361 |  |  | e. Surat Informasi/LHP/Resume Internal |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 362 |  |  | f. Serah Terima Dok LHP ke req |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 363 |  | 4 | LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 364 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 365 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 366 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 367 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 368 |  |  | e. Surat Informasi/LHP/Resume Internal |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 369 |  |  | f. Serah Terima Dok LHP ke req |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 370 |  | 5 | LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 371 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 372 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 373 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 374 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 375 |  |  | e. Surat Informasi/LHP/Resume Internal |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 376 |  |  | f. Serah Terima Dok LHP ke req |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 377 |  | 6 | LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 378 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  | 0.911322188449848 |
| 379 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 380 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 381 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 382 |  |  | e. Surat Informasi/LHP/Resume Internal |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 383 |  |  | f. Serah Terima Dok LHP ke req |  | September | 30 | 11 | 1 | 1 |  |  |  |
| 385 |  | 1 | MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL |  |  |  |  |  |  |  |  |  |
| 386 |  |  | a. Briefing PRF & Timeline | YUDI | September | 21 | 21 | 1 | 1 | 1 |  |  |
| 387 |  |  | b. Review PRF, Process & Planning |  | September | 21 | 21 | 1 | 1 |  |  |  |
| 388 |  |  | c. Pemenuhan Bahan Baku & Alat |  | September | 21 | 21 | 1 | 1 |  |  |  |
| 389 |  |  | d. Benchtop Produksi |  | September | 21 | 21 | 1 | 1 |  |  |  |
| 390 |  |  | e. PT |  | September | 30 | 30 | 1 | 1 |  |  |  |
| 391 |  |  | f. Evaluasi Produk |  | Oktober | 15 | 15 | 1 | 1 |  |  |  |
| 392 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Oktober | 30 | 5 | 1 | 1 |  |  |  |
| 393 |  |  | h. Serah Terima Dok LHP ke req |  | Oktober | 30 | 5 | 1 | 1 |  |  |  |
| 394 |  | 2 | ULTRASONIC TOOLS KIT - PT DJT |  |  |  |  |  |  |  |  |  |
| 395 |  |  | a. Briefing PRF & Timeline | YUDI | Juli | 29 | 29 | 1 | 1 | 1 |  |  |
| 396 |  |  | b. Review PRF, Process & Planning |  | Agustus | 4 | 4 | 1 | 1 |  |  |  |
| 397 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Agustus | 25 | 25 | 1 | 1 |  |  |  |
| 398 |  |  | d. PT |  | Agustus | 25 | 25 | 1 | 1 |  |  |  |
| 399 |  |  | e. Evaluasi Produk |  | September | 30 | 30 | 1 | 1 |  |  |  |
| 400 |  |  | f. Benchtop Store |  | Agustus | 31 | 31 | 1 | 1 |  |  |  |
| 401 |  |  | g. Surat Informasi/LHP/Resume Internal |  | Oktober | 9 | 5 | 1 | 1 |  |  |  |
| 402 |  |  | h. Serah Terima Dok LHP ke req |  | Oktober | 9 | 5 | 1 | 1 |  |  |  |
| 403 |  | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA |  |  |  |  |  |  |  |  |  |
| 404 |  |  | a. Briefing PRF & Timeline | YUDI | September | 7 | 7 | 1 | 1 | 0.857142857142857 |  |  |
| 405 |  |  | b. Review PRF, Process & Planning |  | September | 7 | 7 | 1 | 1 |  |  |  |
| 406 |  |  | c. Pemenuhan Bahan Baku & Alat |  | September | 11 | 11 | 1 | 1 |  |  |  |
| 407 |  |  | d. Trial Produk |  | September | 11 | 11 | 1 | 1 |  |  |  |
| 408 |  |  | e. Evaluasi Produk |  | September | 15 | 15 | 1 | 1 |  |  |  |
| 409 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Oktober | 6 | 7 | 0 | 0 |  |  |  |
| 410 |  |  | g. Serah Terima Dok LHP ke req |  | Oktober | 9 | 7 | 1 | 1 |  |  |  |
| 411 |  | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG |  |  |  |  |  |  |  |  |  |
| 412 |  |  | a. Briefing PRF & Timeline | YUDI | Oktober | 5 | 5 | 1 | 1 | 0.714285714285714 |  |  |
| 413 |  |  | b. Review PRF, Process & Planning |  | Oktober | 5 | 5 | 1 | 1 |  |  |  |
| 414 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Oktober | 9 | 9 | 1 | 1 |  |  |  |
| 415 |  |  | d. Trial Produk |  | Oktober | 9 | 9 | 1 | 1 |  |  |  |
| 416 |  |  | e. Evaluasi Produk |  | Oktober | 14 | 14 | 1 | 1 |  |  |  |
| 417 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Oktober | 16 | 21 | 0 | 0 |  |  |  |
| 418 |  |  | g. Serah Terima Dok LHP ke req |  | Oktober | 16 | 22 | 0 | 0 |  |  |  |
| 419 |  | 5 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) |  |  |  |  |  |  |  |  |  |
| 420 |  |  | a. Briefing PRF & Timeline | YUDI | Oktober | 8 | 8 | 1 | 1 | 0.714285714285714 |  | 0.906112637362637 |
| 421 |  |  | b. Review PRF, Process & Planning |  | Oktober | 8 | 8 | 1 | 1 |  |  |  |
| 422 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Oktober | 9 | 9 | 1 | 1 |  |  |  |
| 423 |  |  | d. Trial Produk |  | Oktober | 9 | 9 | 1 | 1 |  |  |  |
| 424 |  |  | e. Evaluasi Produk |  | Oktober | 15 | 15 | 1 | 1 |  |  |  |
| 425 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Oktober | 23 | 2026-11-06 | 0 | 0 |  |  |  |
| 426 |  |  | g. Serah Terima Dok LHP ke req |  | Oktober | 23 | 2026-11-06 | 0 | 0 |  |  |  |
| 428 |  | 1 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO |  |  |  |  |  |  |  |  |  |
| 429 |  |  | a. Briefing PRF & Timeline | YUDI | November | 2 | 2 | 1 | 1 | 1 |  |  |
| 430 |  |  | b. Review PRF, Process & Planning |  | November | 2 | 2 | 1 | 1 |  |  |  |
| 431 |  |  | c. Pemenuhan Bahan Baku & Alat |  | November | 9 | 9 | 1 | 1 |  |  |  |
| 432 |  |  | d. Trial Produk |  | November | 11 | 11 | 1 | 1 |  |  |  |
| 433 |  |  | e. Evaluasi Produk |  | November | 11 | 11 | 1 | 1 |  |  |  |
| 434 |  |  | f. Surat Informasi/LHP/Resume Internal |  | November | 13 | 12 | 1 | 1 |  |  |  |
| 435 |  |  | g. Serah Terima Dok LHP ke req |  | November | 13 | 12 | 1 | 1 |  |  |  |
| 436 |  | 2 | PAN COATING CERAMIC SIZE 36 CM - PT MAXIM |  |  |  |  |  |  |  |  |  |
| 437 |  |  | a. Briefing PRF & Timeline | YUDI | November | 17 | 17 | 1 | 1 | 1 |  |  |
| 438 |  |  | b. Review PRF, Process & Planning |  | November | 17 | 17 | 1 | 1 |  |  |  |
| 439 |  |  | c. Pemenuhan Bahan Baku & Alat |  | November | 18 | 18 | 1 | 1 |  |  |  |
| 440 |  |  | d. Trial Produk |  | November | 19 | 18 | 1 | 1 |  |  |  |
| 441 |  |  | e. Evaluasi Produk |  | November | 20 | 20 | 1 | 1 |  |  |  |
| 442 |  |  | f. Surat Informasi/LHP/Resume Internal |  | November | 27 | 25 | 1 | 1 |  |  |  |
| 443 |  |  | g. Serah Terima Dok LHP ke req |  | November | 30 | 25 | 1 | 1 |  |  |  |
| 444 |  | 3 | PAN COATING PTFE SIZE 36 CM - PT MAXIM |  |  |  |  |  |  |  |  |  |
| 445 |  |  | a. Briefing PRF & Timeline | YUDI | November | 17 | 17 | 1 | 1 | 1 |  |  |
| 446 |  |  | b. Review PRF, Process & Planning |  | November | 17 | 17 | 1 | 1 |  |  |  |
| 447 |  |  | c. Pemenuhan Bahan Baku & Alat |  | November | 18 | 18 | 1 | 1 |  |  |  |
| 448 |  |  | d. Trial Produk |  | November | 19 | 18 | 1 | 1 |  |  |  |
| 449 |  |  | e. Evaluasi Produk |  | November | 20 | 20 | 1 | 1 |  |  |  |
| 450 |  |  | f. Surat Informasi/LHP/Resume Internal |  | November | 27 | 25 | 1 | 1 |  |  |  |
| 451 |  |  | g. Serah Terima Dok LHP ke req |  | November | 30 | 25 | 1 | 1 |  |  |  |
| 452 |  | 4 | PAN COATING CERAMIC SIZE 32 CM - PT MAXIM |  |  |  |  |  |  |  |  |  |
| 453 |  |  | a. Briefing PRF & Timeline | YUDI | November | 17 | 17 | 1 | 1 | 1 |  |  |
| 454 |  |  | b. Review PRF, Process & Planning |  | November | 17 | 17 | 1 | 1 |  |  |  |
| 455 |  |  | c. Pemenuhan Bahan Baku & Alat |  | November | 18 | 18 | 1 | 1 |  |  |  |
| 456 |  |  | d. Trial Produk |  | November | 19 | 18 | 1 | 1 |  |  |  |
| 457 |  |  | e. Evaluasi Produk |  | November | 20 | 20 | 1 | 1 |  |  |  |
| 458 |  |  | f. Surat Informasi/LHP/Resume Internal |  | November | 27 | 25 | 1 | 1 |  |  |  |
| 459 |  |  | g. Serah Terima Dok LHP ke req |  | November | 30 | 25 | 1 | 1 |  |  |  |
| 460 |  | 5 | PAN COATING PTFE SIZE 32 CM - PT MAXIM |  |  |  |  |  |  |  |  |  |
| 461 |  |  | a. Briefing PRF & Timeline | YUDI | November | 17 | 17 | 1 | 1 | 1 |  |  |
| 462 |  |  | b. Review PRF, Process & Planning |  | November | 17 | 17 | 1 | 1 |  |  |  |
| 463 |  |  | c. Pemenuhan Bahan Baku & Alat |  | November | 18 | 18 | 1 | 1 |  |  |  |
| 464 |  |  | d. Trial Produk |  | November | 19 | 18 | 1 | 1 |  |  |  |
| 465 |  |  | e. Evaluasi Produk |  | November | 20 | 20 | 1 | 1 |  |  |  |
| 466 |  |  | f. Surat Informasi/LHP/Resume Internal |  | November | 27 | 25 | 1 | 1 |  |  |  |
| 467 |  |  | g. Serah Terima Dok LHP ke req |  | November | 30 | 25 | 1 | 1 |  |  |  |
| 468 |  | 6 | CETAKAN NASI (4 BENTUK) UNTUK HOKBEN TRIP |  |  |  |  |  |  |  |  |  |
| 469 |  |  | a. Briefing PRF & Timeline | YUDI | November | 20 | 20 | 1 | 1 | 1 |  |  |
| 470 |  |  | b. Review PRF, Process & Planning |  | November | 23 | 23 | 1 | 1 |  |  |  |
| 471 |  |  | c. Pemenuhan Bahan Baku & Alat |  | November | 25 | 25 | 1 | 1 |  |  |  |
| 472 |  |  | d. Trial Produk |  | November | 27 | 27 | 1 | 1 |  |  |  |
| 473 |  |  | e. Evaluasi Produk |  | November | 27 | 27 | 1 | 1 |  |  |  |
| 474 |  |  | f. Surat Informasi/LHP/Resume Internal |  | November | 27 | 27 | 1 | 1 |  |  |  |
| 475 |  |  | g. Serah Terima Dok LHP ke req |  | November | 27 | 27 | 1 | 1 |  |  |  |
| 476 |  | 7 | NEW DINING TOOLS DINE IN |  |  |  |  |  |  |  |  |  |
| 477 |  |  | a. Briefing PRF & Timeline | YUDI | September | 4 | 4 | 1 | 1 | 0.75 |  |  |
| 478 |  |  | b. Review PRF, Process & Planning |  | September | 7 | 7 | 1 | 1 |  |  |  |
| 479 |  |  | c. Pemenuhan Bahan Baku & Alat |  | September | 8 | 8 | 1 | 1 |  |  |  |
| 480 |  |  | d. Trial Produk |  | September | 8 | 8 | 1 | 1 |  |  |  |
| 481 |  |  | e. Evaluasi Produk |  | September | 25 | 25 | 1 | 1 |  |  |  |
| 482 |  |  | f. Benchtop Store |  | Oktober | 30 | 2026-11-16 | 0 | 0 |  |  |  |
| 483 |  |  | g. Surat Informasi/LHP/Resume Internal |  | November | 13 | 27 | 0 | 0 |  |  |  |
| 484 |  |  | h. Serah Terima Dok LHP ke req |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 485 |  | 8 | LAB TRIAL INISIASI RETORT BEEF TERIYAKI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 486 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 487 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 488 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 489 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 490 |  |  | e. Surat Informasi/LHP/Resume Internal |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 491 |  |  | f. Serah Terima Dok LHP ke req |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 492 |  | 9 | LAB TRIAL INISIASI RETORT CHICKEN TERIYAKI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 493 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 494 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 495 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 496 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 497 |  |  | e. Surat Informasi/LHP/Resume Internal |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 498 |  |  | f. Serah Terima Dok LHP ke req |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 499 |  | 10 | LAB TRIAL INISIASI RETORT NASI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 500 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 501 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 502 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 503 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 504 |  |  | e. Surat Informasi/LHP/Resume Internal |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 505 |  |  | f. Serah Terima Dok LHP ke req |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 506 |  | 11 | LAB TRIAL INISIASI RETORT BEEF YAKINIKU FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 507 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  |  |
| 508 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 509 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 510 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 511 |  |  | e. Surat Informasi/LHP/Resume Internal |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 512 |  |  | f. Serah Terima Dok LHP ke req |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 513 |  | 12 | LAB TRIAL INISIASI RETORT CHICKEN YAKINIKU FINISH PRODUCT tahap 1 - expected shelflife 6 bulan |  |  |  |  |  |  |  |  |  |
| 514 |  |  | a. Briefing PRF & Timeline | YUDI | Januari | 20 | 20 | 1 | 1 | 1 |  | 0.919810267857143 |
| 515 |  |  | b. Review PRF, Process & Planning |  | Januari | 21 | 21 | 1 | 1 |  |  |  |
| 516 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Januari | 22 | 22 | 1 | 1 |  |  |  |
| 517 |  |  | d. Trial Produk |  | Januari | 23 | 23 | 1 | 1 |  |  |  |
| 518 |  |  | e. Surat Informasi/LHP/Resume Internal |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 519 |  |  | f. Serah Terima Dok LHP ke req |  | November | 30 | 30 | 1 | 1 |  |  |  |
| 521 |  | 1 |  |  |  |  |  |  |  |  |  |  |
| 522 |  |  | a. Briefing PRF & Timeline | YUDI | Desember |  |  |  |  |  |  |  |
| 523 |  |  | b. Review PRF, Process & Planning |  | Desember |  |  |  |  |  |  |  |
| 524 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Desember |  |  |  |  |  |  |  |
| 525 |  |  | d. Trial Produk |  | Desember |  |  |  |  |  |  |  |
| 526 |  |  | e. Evaluasi Produk |  | Desember |  |  |  |  |  |  |  |
| 527 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Desember |  |  |  |  |  |  |  |
| 528 |  |  | g. Serah Terima Dok LHP ke req |  | Desember |  |  |  |  |  |  |  |
| 529 |  | 2 |  |  |  |  |  |  |  |  |  |  |
| 530 |  |  | a. Briefing PRF & Timeline | YUDI | Desember |  |  |  |  |  |  |  |
| 531 |  |  | b. Review PRF, Process & Planning |  | Desember |  |  |  |  |  |  |  |
| 532 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Desember |  |  |  |  |  |  |  |
| 533 |  |  | d. Trial Produk |  | Desember |  |  |  |  |  |  |  |
| 534 |  |  | e. Evaluasi Produk |  | Desember |  |  |  |  |  |  |  |
| 535 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Desember |  |  |  |  |  |  |  |
| 536 |  |  | g. Serah Terima Dok LHP ke req |  | Desember |  |  |  |  |  |  |  |
| 537 |  | 3 |  |  |  |  |  |  |  |  |  |  |
| 538 |  |  | a. Briefing PRF & Timeline | YUDI | Desember |  |  |  |  |  |  |  |
| 539 |  |  | b. Review PRF, Process & Planning |  | Desember |  |  |  |  |  |  |  |
| 540 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Desember |  |  |  |  |  |  |  |
| 541 |  |  | d. Trial Produk |  | Desember |  |  |  |  |  |  |  |
| 542 |  |  | e. Evaluasi Produk |  | Desember |  |  |  |  |  |  |  |
| 543 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Desember |  |  |  |  |  |  |  |
| 544 |  |  | g. Serah Terima Dok LHP ke req |  | Desember |  |  |  |  |  |  |  |
| 545 |  | 4 |  |  |  |  |  |  |  |  |  |  |
| 546 |  |  | a. Briefing PRF & Timeline | YUDI | Desember |  |  |  |  |  |  |  |
| 547 |  |  | b. Review PRF, Process & Planning |  | Desember |  |  |  |  |  |  |  |
| 548 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Desember |  |  |  |  |  |  |  |
| 549 |  |  | d. Trial Produk |  | Desember |  |  |  |  |  |  |  |
| 550 |  |  | e. Evaluasi Produk |  | Desember |  |  |  |  |  |  |  |
| 551 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Desember |  |  |  |  |  |  |  |
| 552 |  |  | g. Serah Terima Dok LHP ke req |  | Desember |  |  |  |  |  |  |  |
| 553 |  | 5 |  |  |  |  |  |  |  |  |  |  |
| 554 |  |  | a. Briefing PRF & Timeline | YUDI | Desember |  |  |  |  |  |  |  |
| 555 |  |  | b. Review PRF, Process & Planning |  | Desember |  |  |  |  |  |  |  |
| 556 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Desember |  |  |  |  |  |  |  |
| 557 |  |  | d. Trial Produk |  | Desember |  |  |  |  |  |  |  |
| 558 |  |  | e. Evaluasi Produk |  | Desember |  |  |  |  |  |  |  |
| 559 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Desember |  |  |  |  |  |  |  |
| 560 |  |  | g. Serah Terima Dok LHP ke req |  | Desember |  |  |  |  |  |  |  |
| 561 |  | 6 |  |  |  |  |  |  |  |  |  |  |
| 562 |  |  | a. Briefing PRF & Timeline | YUDI | Desember |  |  |  |  |  |  |  |
| 563 |  |  | b. Review PRF, Process & Planning |  | Desember |  |  |  |  |  |  |  |
| 564 |  |  | c. Pemenuhan Bahan Baku & Alat |  | Desember |  |  |  |  |  |  |  |
| 565 |  |  | d. Trial Produk |  | Desember |  |  |  |  |  |  |  |
| 566 |  |  | e. Evaluasi Produk |  | Desember |  |  |  |  |  |  |  |
| 567 |  |  | f. Surat Informasi/LHP/Resume Internal |  | Desember |  |  |  |  |  |  |  |
| 568 |  |  | g. Serah Terima Dok LHP ke req |  | Desember |  |  |  |  |  |  |  |
| 570 |  | **B. BASIC PRINCIPLE OPERATIONAL COMPLIANCE** |  |  |  |  |  |  |  |  |  |  |
| 571 |  | **Report Accuracy** |  |  |  |  |  |  |  |  |  |  |
| 572 |  | No | INDIKATOR | PIC | Bulan | Std / Target | Ach | %-Ach | Indeks | Act Performance | Keterangan | Achievement per bulan |
| 573 |  | 1 | PAN HARD ANODIZED MAXIM - SIZE 26 CM | YUDI |  |  |  |  |  | 1 |  | 1 |
| 574 |  |  | LHP |  | Januari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 575 |  | 2 | ALTERNATIF PAPERBOWL 600ML | YUDI |  |  |  |  |  |  |  |  |
| 576 |  |  | LHP |  | Januari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 577 |  | 3 | ALTERNATIF SEDOTAN KONYAKU | YUDI |  |  |  |  |  |  |  |  |
| 578 |  |  | LHP |  | Januari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 579 |  | 4 | TRIAL SIMPLIFIKASI SMALLWARE/TOOLS | YUDI |  |  |  |  |  |  |  |  |
| 580 |  |  | LHP |  | Januari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 582 |  | 1 | SUPPORT PROJECT QUALITY | YUDI |  |  |  |  |  | 1 |  | 1 |
| 583 |  |  | LHP |  | Februari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 584 |  | 2 | TRIAL KEMASAN KECIL SAUCE TERIYAKI | YUDI |  |  |  |  |  |  |  |  |
| 585 |  |  | LHP |  | Februari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 586 |  | 3 | TRIAL MESIN STANDING SEALER - GETRA PLANT 2 | YUDI |  |  |  |  |  |  |  |  |
| 587 |  |  | LHP |  | Februari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 588 |  | 4 | PAN HARD ANODIZED MAXIM size 36 cm | YUDI |  |  |  |  |  |  |  |  |
| 589 |  |  | LHP |  | Februari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 590 |  | 5 | ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT | YUDI |  |  |  |  |  |  |  |  |
| 591 |  |  | LHP |  | Februari | <2 revisi | 1 | 1 | 1 |  |  |  |
| 593 |  | 1 | TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ | YUDI |  |  |  |  |  | 1 |  | 1 |
| 594 |  |  | Rancangan Mutu |  | Maret | <2 revisi | 1 | 1 | 1 |  |  |  |
| 595 |  | 2 | MESIN NOODLE COOKER ELECTRIC 4 LUBANG | YUDI |  |  |  |  |  |  |  |  |
| 596 |  |  | LHP |  | Maret | <2 revisi | 1 | 1 | 1 |  |  |  |
| 597 |  | 3 | STUDY/RESEARCH - BROTH EXTRACT MACHINE | YUDI |  |  |  |  |  |  |  |  |
| 598 |  |  | LHP |  | Maret | <2 revisi | 1 | 1 | 1 |  |  |  |
| 599 |  | 4 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA | YUDI |  |  |  |  |  |  |  |  |
| 600 |  |  | LHP |  | Maret | <2 revisi | 1 | 1 | 1 |  |  |  |
| 601 |  | 5 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA | YUDI |  |  |  |  |  |  |  |  |
| 602 |  |  | LHP |  | Maret | <2 revisi | 1 | 1 | 1 |  |  |  |
| 603 |  | 6 | CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY | YUDI |  |  |  |  |  |  |  |  |
| 604 |  |  | LHP |  | Maret | <2 revisi | 1 | 1 | 1 |  |  |  |
| 606 |  | 1 | IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER) | YUDI |  |  |  |  |  | 1 |  | 1 |
| 607 |  |  | LHP |  | April | <2 revisi | 1 | 1 | 1 |  |  |  |
| 608 |  | 2 | TRIAL PACKING SAUCE TERIYAKI @500 GRAM | YUDI |  |  |  |  |  |  |  |  |
| 609 |  |  | LHP |  | April | <2 revisi | 1 | 1 | 1 |  |  |  |
| 610 |  | 3 | PAN HARD ANODIZED MAXIM size 32 cm | YUDI |  |  |  |  |  |  |  |  |
| 611 |  |  | LHP |  | April | <2 revisi | 1 | 1 | 1 |  |  |  |
| 612 |  | 4 | INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN | YUDI |  |  |  |  |  |  |  |  |
| 613 |  |  | IK |  | April | <2 revisi | 1 | 1 | 1 |  |  |  |
| 614 |  | 5 | TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE | YUDI |  |  |  |  |  |  |  |  |
| 615 |  |  | LHP |  | April | <2 revisi | 1 | 1 | 1 |  |  |  |
| 616 |  | 6 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS | YUDI |  |  |  |  |  |  |  |  |
| 617 |  |  | LHP |  | April | <2 revisi | 1 | 1 | 1 |  |  |  |
| 618 |  | 7 | ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS | YUDI |  |  |  |  |  |  |  |  |
| 619 |  |  | LHP |  | April | <2 revisi | 1 | 1 | 1 |  |  |  |
| 620 |  | 8 | SUPPORT BOOTH RAMEN PRJ TAHAP KE-2 | YUDI |  |  |  |  |  |  |  |  |
| 621 |  |  | Rancangan Mutu Gerobak Ramen Spicy Ramen |  | April | <2 revisi | 2 | 1 | 1 |  |  |  |
| 622 |  |  | Rancangan Mutu Gerobak Ramen Hokkaido Miso Ramen |  | April | <2 revisi | 2 | 1 | 1 |  |  |  |
| 624 |  | 1 | IMPROVEMENT MENU TERIYAKI / 1. GLAZING SAUCE TERIYAKI / 2. RM BOILED BEFORE MARINASI / Support Project Improvement Quality & Retort Lab Trial | YUDI |  |  |  |  |  | 1 |  | 1 |
| 625 |  |  | LHP |  | Mei | <2 revisi | 1 | 1 | 1 |  |  |  |
| 626 |  | 2 | ALTERNATIF SUMPIT EXISTING PT KARUNIA | YUDI |  |  |  |  |  |  |  |  |
| 627 |  |  | LHP |  | Mei | <2 revisi | 2 | 1 | 1 |  |  |  |
| 629 |  | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN | YUDI |  |  |  |  |  | 1 |  | 1 |
| 630 |  |  | LHP |  | Juni | <2 revisi | 1 | 1 | 1 |  |  |  |
| 631 |  | 2 | IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG) | YUDI |  |  |  |  |  |  |  |  |
| 632 |  |  | LHP |  | Juni | <2 revisi | 1 | 1 | 1 |  |  |  |
| 633 |  | 3 | BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT | YUDI |  |  |  |  |  |  |  |  |
| 634 |  |  | LHP Panel Test |  | Juni | <2 revisi | 1 | 1 | 1 |  |  |  |
| 635 |  | 4 | ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm | YUDI |  |  |  |  |  |  |  |  |
| 636 |  |  | LHP |  | Juni | <2 revisi | 1 | 1 | 1 |  |  |  |
| 637 |  | 5 | ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE | YUDI |  |  |  |  |  |  |  |  |
| 638 |  |  | LHP |  | Juni | <2 revisi | 1 | 1 | 1 |  |  |  |
| 639 |  | 6 | ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE | YUDI |  |  |  |  |  |  |  |  |
| 640 |  |  | LHP |  | Juni | <2 revisi | 1 | 1 | 1 |  |  |  |
| 642 |  | 1 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) | YUDI |  |  |  |  |  | 1 |  | 1 |
| 643 |  |  | LHP |  | Juli | <2 revisi | 1 | 1 | 1 |  |  |  |
| 644 |  | 2 | TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8 | YUDI |  |  |  |  |  |  |  |  |
| 645 |  |  | LHP |  | Juli | <2 revisi | 1 | 1 | 1 |  |  |  |
| 646 |  | 3 | ALT PISAU 19 CM / CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE | YUDI |  |  |  |  |  |  |  |  |
| 647 |  |  | LHP |  | Juli | <2 revisi | 1 | 1 | 1 |  |  |  |
| 648 |  | 4 | ALT PISAU 22 CM / CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE | YUDI |  |  |  |  |  |  |  |  |
| 649 |  |  | LHP |  | Juli | <2 revisi | 1 | 1 | 1 |  |  |  |
| 650 |  | 5 | CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) / EXTEND PROCESS | YUDI |  |  |  |  |  |  |  |  |
| 651 |  |  | LHP |  | Juli | <2 revisi | 1 | 1 | 1 |  |  |  |
| 652 |  | 6 | LITERASI BLAST CHILLING BEFORE PROSES STERILISASI | YUDI |  |  |  |  |  |  |  |  |
| 653 |  |  | LHP |  | Juli | <2 revisi | 1 | 1 | 1 |  |  |  |
| 655 |  | 1 | PILOT STORE PAN HARD ANODIZED DI 5 STORE / TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN) | YUDI |  |  |  |  |  | 1 |  | 1 |
| 656 |  |  | LHP |  | Agustus | <2 revisi | 1 | 1 | 1 |  |  |  |
| 657 |  | 2 | VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI |  |  |  |  |  |  |  |  |
| 658 |  |  | LHP |  | Agustus | <2 revisi | 1 | 1 | 1 |  |  |  |
| 659 |  | 3 | OUTER BOX PREMIUM - PT POLA PAPERINDO | YUDI |  |  |  |  |  |  |  |  |
| 660 |  |  | LHP |  | Agustus | <2 revisi | 1 | 1 | 1 |  |  |  |
| 661 |  | 4 | OUTER BOX PREMIUM - PT TRIMITRA KENCANA | YUDI |  |  |  |  |  |  |  |  |
| 662 |  |  | LHP |  | Agustus | <2 revisi | 1 | 1 | 1 |  |  |  |
| 664 |  | 1 | PAN COATING CERAMIC SIZE 26 CM | YUDI |  |  |  |  |  | 1 |  | 1 |
| 665 |  |  | LHP |  | September | <2 revisi | 1 | 1 | 1 |  |  |  |
| 666 |  | 2 | LAB TRIAL INISIASI RETORT / YAKIMESHI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 667 |  |  | Summary shelf life |  | September | <2 revisi | 1 | 1 | 1 |  |  |  |
| 668 |  | 3 | LAB TRIAL INISIASI RETORT / NASI UDUK FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 669 |  |  | Summary shelf life |  | September | <2 revisi | 1 | 1 | 1 |  |  |  |
| 670 |  | 4 | LAB TRIAL INISIASI RETORT / NASI KUNING FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 671 |  |  | Summary shelf life |  | September | <2 revisi | 1 | 1 | 1 |  |  |  |
| 672 |  | 5 | LAB TRIAL INISIASI RETORT / KETCHUP RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 673 |  |  | Summary shelf life |  | September | <2 revisi | 1 | 1 | 1 |  |  |  |
| 674 |  | 6 | LAB TRIAL INISIASI RETORT / GARLIC RICE FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 675 |  |  | Summary shelf life |  | September | <2 revisi | 1 | 1 | 1 |  |  |  |
| 677 |  | 1 | MESIN DEFROST SKALA PRODUKSI / COMISSIONING TRIAL | YUDI |  |  |  |  |  | 1 |  | 1 |
| 678 |  |  | LHP |  | Oktober | <2 revisi | 1 | 1 | 1 |  |  |  |
| 679 |  | 2 | ULTRASONIC TOOLS KIT - PT DJT | YUDI |  |  |  |  |  |  |  |  |
| 680 |  |  | LHP |  | Oktober | <2 revisi | 1 | 1 | 1 |  |  |  |
| 681 |  | 3 | IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA | YUDI |  |  |  |  |  |  |  |  |
| 682 |  |  | LHP |  | Oktober | <2 revisi | 1 | 1 | 1 |  |  |  |
| 683 |  | 4 | VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG | YUDI |  |  |  |  |  |  |  |  |
| 684 |  |  | LHP |  | Oktober | <2 revisi | 1 | 1 | 1 |  |  |  |
| 685 |  | 5 | VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY) | YUDI |  |  |  |  |  |  |  |  |
| 686 |  |  | LHP |  | Oktober | <2 revisi | 1 | 1 | 1 |  |  |  |
| 688 |  | 1 | ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO | YUDI |  |  |  |  |  | 1 |  | 1 |
| 689 |  |  | LHP |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 690 |  | 2 | PAN COATING CERAMIC SIZE 36 CM - PT MAXIM | YUDI |  |  |  |  |  |  |  |  |
| 691 |  |  | LHP |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 692 |  | 3 | PAN COATING PTFE SIZE 36 CM - PT MAXIM | YUDI |  |  |  |  |  |  |  |  |
| 693 |  |  | LHP |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 694 |  | 4 | PAN COATING CERAMIC SIZE 32 CM - PT MAXIM | YUDI |  |  |  |  |  |  |  |  |
| 695 |  |  | LHP |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 696 |  | 5 | PAN COATING PTFE SIZE 32 CM - PT MAXIM | YUDI |  |  |  |  |  |  |  |  |
| 697 |  |  | LHP |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 698 |  | 6 | CETAKAN NASI (4 BENTUK) UNTUK HOKBEN TRIP | YUDI |  |  |  |  |  |  |  |  |
| 699 |  |  | LHP |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 700 |  | 7 | NEW DINING TOOLS DINE IN | YUDI |  |  |  |  |  |  |  |  |
| 701 |  |  | LHP / SI |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 702 |  | 8 | LAB TRIAL INISIASI RETORT / BEEF TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 703 |  |  | Summary shelf life |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 704 |  | 9 | LAB TRIAL INISIASI RETORT / CHICKEN TERIYAKI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 705 |  |  | Summary shelf life |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 706 |  | 10 | LAB TRIAL INISIASI RETORT / NASI FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 707 |  |  | Summary shelf life |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 708 |  | 11 | LAB TRIAL INISIASI RETORT / BEEF YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 709 |  |  | Summary shelf life |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 710 |  | 12 | LAB TRIAL INISIASI RETORT / CHICKEN YAKINIKU FINISH PRODUCT / tahap 1 - expected shelflife 6 bulan | YUDI |  |  |  |  |  |  |  |  |
| 711 |  |  | Summary shelf life |  | November | <2 revisi | 1 | 1 | 1 |  |  |  |
| 713 |  | 1 |  | YUDI |  |  |  |  |  |  |  |  |
| 714 |  |  | LHP |  | Desember | <2 revisi |  |  |  |  |  |  |
| 715 |  | 2 |  | YUDI |  |  |  |  |  |  |  |  |
| 716 |  |  | LHP |  | Desember | <2 revisi |  |  |  |  |  |  |
| 717 |  | 3 |  | YUDI |  |  |  |  |  |  |  |  |
| 718 |  |  | LHP |  | Desember | <2 revisi |  |  |  |  |  |  |
| 719 |  | 4 |  | YUDI |  |  |  |  |  |  |  |  |
| 720 |  |  | LHP |  | Desember | <2 revisi |  |  |  |  |  |  |
| 721 |  | 5 |  | YUDI |  |  |  |  |  |  |  |  |
| 722 |  |  | LHP |  | Desember | <2 revisi |  |  |  |  |  |  |
| 723 |  | 6 |  | YUDI |  |  |  |  |  |  |  |  |
| 724 |  |  | LHP |  | Desember | <2 revisi |  |  |  |  |  |  |
| 727 |  | **C. DOCUMENTATION & FILLING** |  |  |  |  |  |  |  |  |  |  |
| 728 |  | No | INDIKATOR | PIC | Bulan | Std / Target | Ach | %-Ach | Indeks | Achievement per bulan | Keterangan | Act Performance |
| 729 |  | 1 | AUDIT DOKUMEN - PERIODE JANUARI - MARET | YUDI | JAN - MAR | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| 730 |  | 2 | AUDIT DOKUMEN - PERIODE APRIL - JUNI | YUDI | APR - JUNI | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| 731 |  | 3 | AUDIT DOKUMEN - PERIODE JULI - SEPTEMBER | YUDI | JUL - SEP | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| 732 |  | 4 | AUDIT DOKUMEN - PERIODE OKTOBER - DESEMBER | YUDI | OKT - DES | 1 |  |  |  |  |  |  |

### 3.2 Pola rumus (796 sel rumus, 54 pola)

| Pola (relatif: R[±baris]C[±kolom]) | Contoh | Jml | Sel |
|---|---|---:|---|
| `=IF(R[0]C[-1]="","",R[0]C[-1])` | `I263: =IF(H263="","",H263)` | 335 | I263:I269, I271:I278, I280:I286, I288:I294, I296:I302, I304:I308, I311:I315, I317:I323, I325:I331, I333:I339 (+100 rentang) |
| `=IF(OR(R[0]C[-2]="",R[0]C[-1]=""),"",IF(IF(R[0]C[-1]>31,R[0]C[-1],DATE(2026,MATCH(R[0]C[-3],{"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","Septem...` | `H263: =IF(OR(F263="",G263=""),"",IF(IF(G263>31,G263,DATE(2026,MATCH(E263,{"Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November"...` | 263 | H263:H269, H271:H278, H280:H286, H288:H294, H296:H302, H304:H308, H311:H315, H317:H323, H325:H331, H333:H339 (+29 rentang) |
| `=IF(R[0]C[-1]="","",IF(R[0]C[-1]<=2,1,0))` | `H574: =IF(G574="","",IF(G574<=2,1,0))` | 71 | H574, H576, H578, H580, H583, H585, H587, H589, H591, H594 (+60 rentang) |
| `=AVERAGE(R[0]C[-1]:R[6]C[-1])` | `J7: =AVERAGE(I7:I13)` | 21 | J7, J15, J23, J41, J49, J57, J90, J135, J152, J200 (+11 rentang) |
| `=IF(COUNT(R[0]C[-1]:R[6]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[6]C[-1]))` | `J342: =IF(COUNT(I342:I348)=0,"",AVERAGE(I342:I348))` | 16 | J342, J404, J412, J420, J429, J437, J445, J453, J461, J469 (+6 rentang) |
| `=AVERAGE(R[0]C[-1]:R[7]C[-1])` | `J31: =AVERAGE(I31:I38)` | 11 | J31, J65, J74, J98, J107, J116, J125, J143, J174, J183 (+1 rentang) |
| `=IF(COUNT(R[0]C[-1]:R[5]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[5]C[-1]))` | `J350: =IF(COUNT(I350:I355)=0,"",AVERAGE(I350:I355))` | 10 | J350, J357, J364, J371, J378, J486, J493, J500, J507, J514 |
| `=AVERAGE(R[0]C[-1]:R[5]C[-1])` | `J160: =AVERAGE(I160:I165)` | 6 | J160, J167, J192, J208, J248, J255 |
| `=IF(COUNT(R[0]C[-1]:R[7]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[7]C[-1]))` | `J386: =IF(COUNT(I386:I393)=0,"",AVERAGE(I386:I393))` | 4 | J386, J395, J477, J655 |
| `=AVERAGE(R[0]C[-1]:R[4]C[-1])` | `J84: =AVERAGE(I84:I88)` | 3 | J84, J304, J311 |
| `=IF(COUNT(R[0]C[-1]:R[11]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[11]C[-1]))` | `J642: =IF(COUNT(I642:I653)=0,"",AVERAGE(I642:I653))` | 3 | J642, J664, J713 |
| `=IF(R[0]C[-2]="","",AVERAGE(R573C[-2]:R[11]C[-2]))` | `L642: =IF(J642="","",AVERAGE(J$573:J653))` | 3 | L642, L664, L713 |
| `=AVERAGE(R[0]C[-1]:R[1]C[-1])` | `K729: =AVERAGE(J729:J730)` | 3 | K729:K731 |
| `=R[0]C[-4]` | `L729: =H729` | 3 | L729:L731 |
| `=AVERAGE(R7C[-2]:R[6]C[-2])` | `L333: =AVERAGE(J$7:J339)` | 2 | L333, L420 |
| `=AVERAGE(R7C[-2]:R[5]C[-2])` | `L378: =AVERAGE(J$7:J383)` | 2 | L378, L514 |
| `=AVERAGE(R[0]C[-1]:R[11]C[-1])` | `J593: =AVERAGE(I593:I604)` | 2 | J593, J629 |
| `=AVERAGE(R573C[-2]:R[11]C[-2])` | `L593: =AVERAGE(J$573:J604)` | 2 | L593, L629 |
| `=AVERAGE(R[-24]C[-2],R[-16]C[-2],R[-8]C[-2],R[0]C[-2])` | `L31: =AVERAGE(J7,J15,J23,J31)` | 1 | L31 |
| `=AVERAGE(R[-33]C[-2],R[-25]C[-2],R[-17]C[-2],R[-9]C[-2],R[0]C[-2],R[-67]C[-2],R[-59]C[-2],R[-51]C[-2],R[-43]C[-2])` | `L74: =AVERAGE(J41,J49,J57,J65,J74,J7,J15,J23,J31)` | 1 | L74 |
| `=AVERAGE(R[-35]C[-2],R[-27]C[-2],R[-18]C[-2],R[-9]C[-2],R[0]C[-2],R[-41]C[-2],R[-118]C[-2],R[-110]C[-2],R[-102]C[-2],R[-94]C[-2],R[-84]C[-2],R[-76]C[-2],R[-68]C[-2],R[...` | `L125: =AVERAGE(J90,J98,J107,J116,J125,J84,J7,J15,J23,J31,J41,J49,J57,J65,J74)` | 1 | L125 |
| `=AVERAGE(R[-185]C[-2]:R[5]C[-2])` | `L192: =AVERAGE(J7:J197)` | 1 | L192 |
| `=AVERAGE(R[-193]C[-2]:R[13]C[-2])` | `L200: =AVERAGE(J7:J213)` | 1 | L200 |
| `=AVERAGE(R[-248]C[-2]:R[5]C[-2])` | `L255: =AVERAGE(J7:J260)` | 1 | L255 |
| `=AVERAGE(R7C[-2]:R[4]C[-2])` | `L304: =AVERAGE(J$7:J308)` | 1 | L304 |
| `=IF('1. Quality of MTRI'!R[-439]C[0]="","",'1. Quality of MTRI'!R[-439]C[0])` | `C521: =IF('1. Quality of MTRI'!C82="","",'1. Quality of MTRI'!C82)` | 1 | C521 |
| `=IF('1. Quality of MTRI'!R[-446]C[0]="","",'1. Quality of MTRI'!R[-446]C[0])` | `C529: =IF('1. Quality of MTRI'!C83="","",'1. Quality of MTRI'!C83)` | 1 | C529 |
| `=IF('1. Quality of MTRI'!R[-453]C[0]="","",'1. Quality of MTRI'!R[-453]C[0])` | `C537: =IF('1. Quality of MTRI'!C84="","",'1. Quality of MTRI'!C84)` | 1 | C537 |
| `=IF('1. Quality of MTRI'!R[-460]C[0]="","",'1. Quality of MTRI'!R[-460]C[0])` | `C545: =IF('1. Quality of MTRI'!C85="","",'1. Quality of MTRI'!C85)` | 1 | C545 |
| `=IF('1. Quality of MTRI'!R[-467]C[0]="","",'1. Quality of MTRI'!R[-467]C[0])` | `C553: =IF('1. Quality of MTRI'!C86="","",'1. Quality of MTRI'!C86)` | 1 | C553 |
| `=IF('1. Quality of MTRI'!R[-474]C[0]="","",'1. Quality of MTRI'!R[-474]C[0])` | `C561: =IF('1. Quality of MTRI'!C87="","",'1. Quality of MTRI'!C87)` | 1 | C561 |
| `=IF(COUNT(R[-40]C[-2]:R[6]C[-2])=0,"",AVERAGE(R7C[-2]:R[6]C[-2]))` | `L562: =IF(COUNT(J522:J568)=0,"",AVERAGE(J$7:J568))` | 1 | L562 |
| `=AVERAGE(R[1]C[-1]:R[7]C[-1])` | `J573: =AVERAGE(I574:I580)` | 1 | J573 |
| `=R[0]C[-2]` | `L573: =J573` | 1 | L573 |
| `=AVERAGE(R[0]C[-1]:R[9]C[-1])` | `J582: =AVERAGE(I582:I591)` | 1 | J582 |
| `=AVERAGE(R573C[-2]:R[9]C[-2])` | `L582: =AVERAGE(J$573:J591)` | 1 | L582 |
| `=AVERAGE(R[0]C[-1]:R[16]C[-1])` | `J606: =AVERAGE(I606:I622)` | 1 | J606 |
| `=AVERAGE(R573C[-2]:R[16]C[-2])` | `L606: =AVERAGE(J$573:J622)` | 1 | L606 |
| `=AVERAGE(R[0]C[-1]:R[3]C[-1])` | `J624: =AVERAGE(I624:I627)` | 1 | J624 |
| `=AVERAGE(R573C[-2]:R[3]C[-2])` | `L624: =AVERAGE(J$573:J627)` | 1 | L624 |
| `=IF(R[0]C[-2]="","",AVERAGE(R573C[-2]:R[7]C[-2]))` | `L655: =IF(J655="","",AVERAGE(J$573:J662))` | 1 | L655 |
| `=IF(COUNT(R[0]C[-1]:R[9]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[9]C[-1]))` | `J677: =IF(COUNT(I677:I686)=0,"",AVERAGE(I677:I686))` | 1 | J677 |
| `=IF(R[0]C[-2]="","",AVERAGE(R573C[-2]:R[9]C[-2]))` | `L677: =IF(J677="","",AVERAGE(J$573:J686))` | 1 | L677 |
| `=IF(COUNT(R[0]C[-1]:R[23]C[-1])=0,"",AVERAGE(R[0]C[-1]:R[23]C[-1]))` | `J688: =IF(COUNT(I688:I711)=0,"",AVERAGE(I688:I711))` | 1 | J688 |
| `=IF(R[0]C[-2]="","",AVERAGE(R573C[-2]:R[23]C[-2]))` | `L688: =IF(J688="","",AVERAGE(J$573:J711))` | 1 | L688 |
| `=IF('1. Quality of MTRI'!R[-631]C[0]="","",'1. Quality of MTRI'!R[-631]C[0])` | `C713: =IF('1. Quality of MTRI'!C82="","",'1. Quality of MTRI'!C82)` | 1 | C713 |
| `=IF('1. Quality of MTRI'!R[-632]C[0]="","",'1. Quality of MTRI'!R[-632]C[0])` | `C715: =IF('1. Quality of MTRI'!C83="","",'1. Quality of MTRI'!C83)` | 1 | C715 |
| `=IF('1. Quality of MTRI'!R[-633]C[0]="","",'1. Quality of MTRI'!R[-633]C[0])` | `C717: =IF('1. Quality of MTRI'!C84="","",'1. Quality of MTRI'!C84)` | 1 | C717 |
| `=IF('1. Quality of MTRI'!R[-634]C[0]="","",'1. Quality of MTRI'!R[-634]C[0])` | `C719: =IF('1. Quality of MTRI'!C85="","",'1. Quality of MTRI'!C85)` | 1 | C719 |
| `=IF('1. Quality of MTRI'!R[-635]C[0]="","",'1. Quality of MTRI'!R[-635]C[0])` | `C721: =IF('1. Quality of MTRI'!C86="","",'1. Quality of MTRI'!C86)` | 1 | C721 |
| `=IF('1. Quality of MTRI'!R[-636]C[0]="","",'1. Quality of MTRI'!R[-636]C[0])` | `C723: =IF('1. Quality of MTRI'!C87="","",'1. Quality of MTRI'!C87)` | 1 | C723 |
| `=IF(R[0]C[-1]="","",R[0]C[-1]/R[0]C[-2])` | `H732: =IF(G732="","",G732/F732)` | 1 | H732 |
| `=IF(R[0]C[-1]="","",IF(R[0]C[-1]>=1,1,R[0]C[-1]))` | `I732: =IF(H732="","",IF(H732>=1,1,H732))` | 1 | I732 |
| `=IF(R[0]C[-4]="","",R[0]C[-4])` | `L732: =IF(H732="","",H732)` | 1 | L732 |

### 3.3 Layout Excel

| Properti | Nilai |
|---|---|
| Rentang menurut Excel | A1:L773 (nilai terisi sampai L732) |
| Status sheet | visible |
| Zoom | 55% |
| Garis kisi | tampil |
| Default lebar kolom / tinggi baris | 9,16 / 15,5 |
| Print | area (tidak diatur); portrait; kertas 9; skala -; fit-to-page None |
| Freeze pane | tidak ada |
| Autofilter | tidak ada |
| Conditional formatting / data validation / hyperlink / komentar | 0 / 0 / 0 / 0 |
| Baris tersembunyi | 0 |
| Kolom tersembunyi | tidak ada |
| Sel digabung | 313 rentang |

**Lebar kolom:** A–B = 9,16; C = 109,35; D = 16,84; E = 21,52; F–I = 15,84; J = 19,16; K = 18,35; L = 20,84; M–N = 9,16.

**Tinggi baris (pt):** 2 = 23,0; 4 = 17,0; 5 = 31,0; 83 = 17,0; 89 = 17,0; 97 = 17,0; 106 = 34,0; 115 = 34,0; 124 = 17,0; 134 = 17,0; 142 = 17,0; 151 = 17,0; 159 = 17,0; 166 = 17,0; 173 = 34,0; 182 = 34,0; 199 = 17,0; 207–213 = 17,0; 262 = 17,0; 270 = 17,0; 279 = 17,0; 287 = 17,0; 295 = 17,0; 303 = 17,0; 310 = 17,0; 316 = 17,0; 324 = 17,0; 332 = 17,0; 341 = 17,0; 349 = 17,0; 356 = 17,0; 363 = 17,0; 370 = 17,0; 377 = 17,0; 385 = 17,0; 394 = 17,0; 403 = 17,0; 411 = 17,0; 419 = 17,0; 428 = 17,0; 436 = 17,0; 444 = 17,0; 452 = 17,0; 460 = 17,0; 468 = 17,0; 476 = 17,0; 485 = 17,0; 492 = 17,0; 499 = 17,0; 506 = 17,0; 513 = 17,0; 521 = 17,0; 529 = 17,0; 537 = 17,0; 545 = 17,0; 553 = 17,0; 561 = 17,0; 569–571 = 17,0; 572 = 31,0; 574 = 35,0; ... (+52 rentang lain).

**Palet isian sel (solid):**

| Hex | Jumlah sel | Contoh |
|---|---:|---|
| `808080` | 121 | B39, B82, B133, B198 |
| `FFFF00` | 33 | B5, C5, D5, E5 |
| `FFFFFF` | 23 | B207, B208, B209, B210 |
| `00FF00` | 2 | L477, L688 |

**Font pada sel terisi (nama, ukuran, bold/italic, warna):** Roboto Light 11.0 #000000 ×1755; Roboto light 11.0 #000000 ×1478; Roboto light 11.0 B #000000 ×120; Calibri 11.0 #000000 ×112; Roboto Light 11.0 #FF0000 ×81; Roboto light 11.0 ×57; Roboto Light 11.0 B #000000 ×52; Calibri 12.0 B #000000 ×51.

**Format angka non-General per kolom:** F: `0%` ×4; G: `d-mmm` ×19 / `[$-409]d\-mmm` ×3 / `0%` ×3; H: `0%` ×560; I: `0%` ×4; J: `0%` ×81; K: `0%` ×3; L: `0%` ×27.

**Border:** 7931 sel memakai border (umumnya tipis pada tabel).

**Sel digabung (313):** D6:D13, J7:J13, L7:L13, D15:D21, J15:J21, L15:L21, D23:D29, J23:J29, L23:L29, D31:D38, J31:J38, L31:L38, B39:L39, D40:D47, J41:J47, L41:L47, D49:D55, J49:J55, L49:L55, D57:D63, J57:J63, L57:L63, D65:D72, J65:J72, L65:L72, D74:D81, J74:J81, L74:L81, B82:L82, D83:D88, J84:J88, L84:L88, D90:D96, J90:J96, L90:L96, D98:D105, J98:J105, L98:L105, D107:D114, J107:J114, L107:L114, D116:D123, J116:J123, L116:L123, D125:D132, J125:J132, L125:L132, B133:L133, D134:D141, J135:J141, L135:L141, D143:D150, J143:J150, L143:L150, D152:D158, J152:J158, L152:L158, D160:D165, J160:J165, L160:L165, D167:D172, J167:J172, L167:L172, D174:D181, J174:J181, L174:L181, D183:D190, J183:J190, L183:L190, D192:D197, J192:J197, L192:L197, B198:L198, D199:D206, J200:J206, L200:L213, D208:D213, J208:J213, B214:L214, D215:D222, J216:J222, L216:L222, D224:D230, J224:J230, L224:L230, D232:D238, J232:J238, L232:L238, D240:D246, J240:J246, L240:L246, D248:D253, J248:J253, L248:L253, D255:D260, J255:J260, L255:L260, B261:L261, D263:D269, J263:J269, L263:L269, D271:D278, J271:J278, L271:L278, D280:D286, J280:J286, L280:L286, D288:D294, J288:J294, L288:L294, D296:D302, J296:J302, L296:L302, D304:D308, J304:J308, L304:L308, B309:L309, D311:D315, J311:J315, L311:L315, D317:D323, J317:J323, L317:L323, D325:D331, J325:J331, L325:L331, D333:D339, J333:J339, L333:L339, B340:L340, D342:D348, J342:J348, L342:L348, D350:D355, J350:J355, L350:L355, D357:D362, J357:J362, L357:L362, D364:D369, J364:J369, L364:L369, D371:D376, J371:J376, L371:L376, D378:D383, J378:J383, L378:L383, B384:L384, D386:D393, J386:J393, L386:L393, D395:D402, J395:J402, L395:L402, D404:D410, J404:J410, L404:L410, D412:D418, J412:J418, L412:L418, D420:D426, J420:J426, L420:L426, B427:L427, D429:D435, J429:J435, L429:L435, D437:D443, J437:J443, L437:L443, D445:D451, J445:J451, L445:L451, D453:D459, J453:J459, L453:L459, D461:D467, J461:J467, L461:L467, D469:D475, J469:J475, L469:L475, D477:D484, J477:J484, L477:L484, D486:D491, J486:J491, L486:L491, D493:D498, J493:J498, L493:L498, D500:D505, J500:J505, L500:L505, D507:D512, J507:J512, L507:L512, D514:D519, J514:J519, L514:L519, B520:L520, D522:D528, J522:J528, L522:L528, D530:D536, J530:J536, L530:L536, D538:D544, J538:J544, L538:L544, D546:D552, J546:J552, L546:L552, D554:D560, J554:J560, L554:L560, D562:D568, J562:J568, L562:L568, D573:D574, J573:J580, L573:L580, D575:D576, D577:D578, D579:D580, D582:D583, J582:J591, L582:L591, D584:D585, D586:D587, D588:D589, D590:D591, D593:D594, J593:J604, L593:L604, D595:D596, D597:D598, D599:D600, D601:D602, D603:D604, D606:D607, J606:J622, L606:L622, D608:D609, D610:D611, D612:D613, D614:D615, D616:D617, D618:D619, D620:D622, D624:D625, J624:J627, L624:L627, D629:D630, J629:J640, L629:L640, D631:D632, D633:D634, D635:D636, D637:D638, D639:D640, D642:D643, J642:J653, L642:L653, D644:D645, D646:D647, D648:D649, D650:D651, D652:D653, D655:D656, J655:J662, L655:L662, D657:D658, D659:D660, D661:D662, D664:D665, J664:J675, L664:L675, D666:D667, D668:D669, D670:D671, D672:D673, D674:D675, D677:D678, J677:J686, L677:L686, D679:D680, D681:D682, D683:D684, D685:D686, D688:D689, J688:J711, L688:L711, D690:D691, D692:D693, D694:D695, D696:D697, D698:D699, D700:D701, D702:D703, D704:D705, D706:D707, D708:D709, D710:D711, D713:D714, J713:J724, L713:L724, D715:D716, D717:D718, D719:D720, D721:D722, D723:D724.


## 4. Sheet `Cost Trial`

Tabel biaya trial per project. Sheet ini juga dirujuk satu kali dari sheet 1 (6 sel).

### 4.1 Isi (A1:J556, 444 baris terisi)

| Baris | A | B | C | D | E | F | G | I | J |
|---:|---|---|---|---|---|---|---|---|---|
| 3 | **COSTING LAB TRIAL DAN PROD TRIAL JANUARI 2026** |  |  |  |  |  |  |  |  |
| 5 | **1. PAN HARD ANODIZED MAXIM - SIZE 26 CM** |  |  |  |  |  |  |  |  |
| 6 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 7 | 1 | Beef Teriyaki | 1 | pack |  | 0 | Logistik Frozen |  |  |
| 8 | 2 | Beef Yakiniku | 1 | pack |  |  | Logistik Frozen |  |  |
| 9 | 3 | Chicken Teriyaki | 2 | pack |  |  | Logistik Frozen |  |  |
| 10 | 4 | Chicken Yakiniku | 1 | pack |  |  | Logistik Frozen |  |  |
| 11 | Total |  |  |  |  | 0 |  |  |  |
| 13 | 2. ALTERNATIF PAPERBOWL 600ML |  |  |  |  |  |  | Project | Detail |
| 14 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan | Januari | 92185 |
| 15 | 1 | Kemasan Paper Bowl |  |  |  | 0 | Dari Vendor | Februari | 0 |
| 16 | Total |  |  |  |  | 0 |  | Maret | 237500 |
| 17 |  |  |  |  |  |  |  | April | 20000 |
| 18 | 3. ALTERNATIF SEDOTAN KONYAKU |  |  |  |  |  |  | Mei | 112910 |
| 19 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan | Juni | 129865 |
| 20 | 1 | Konyaku Strawberi | 4 | pcs |  | 53185 | Store HTC | Juli | 20000 |
| 21 | 2 | Sedotan | 58 pcs |  |  | 0 | dari Vendor | Agustus | 55000 |
| 22 | Total |  |  |  |  | 53185 |  | September | 135000 |
| 23 |  |  |  |  |  |  |  | Oktober | 7267728 |
| 24 | 4. TRIAL SIMPLIFIKASI SMALLWARE/TOOLS |  |  |  |  |  |  | November | 7562960 |
| 25 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan | Desember | 355096 |
| 26 | 1 | Beef Teriyaki | 1 | pack |  | 0 | Disiapkan produksi P2 | TOTAL 2026 | 15988244 |
| 27 | 2 | Beef Yakiniku | 1 | pack |  | 0 | Disiapkan produksi P2 |  |  |
| 28 | Total |  |  |  |  | 0 |  |  |  |
| 30 | **5. SLA - SI Kemasan Beras PT Intikemas** |  |  |  |  |  |  |  |  |
| 31 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 32 | 1 | Beras | 1 | alacarte |  | 0 |  |  |  |
| 33 | Total |  |  |  |  | 0 |  |  |  |
| 35 | **6. SLA - MONITORING TARANSFER KNOWLEDGE ONT DAN QA KEPADA MANAGER AREA/WILAYAH** |  |  |  |  |  |  |  |  |
| 36 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 37 | 1 | Makan Siang | 1 | menu |  | 24000 |  |  |  |
| 38 | Total |  |  |  |  | 24000 |  |  |  |
| 40 | **7. TRIAL RETORT NASI KUNING DAN NASI UDUK** |  |  |  |  |  |  |  |  |
| 41 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 42 | 1 | Bumbu nasi uduk | 1 | pack |  | 7500 | Indomaret |  |  |
| 43 | 2 | Bumbu nasi kuning | 1 | pack |  | 7500 |  |  |  |
| 44 | Total |  |  |  |  | 15000 |  |  |  |
| 46 |  |  |  |  |  | 92185 |  |  |  |
| 48 | **COSTING LAB TRIAL DAN PROD TRIAL FEBRUARI 2026** |  |  |  |  |  |  |  |  |
| 50 | **1. TRIAL KEMASAN KECIL SAUCE TERIYAKI** |  |  |  |  |  |  |  |  |
| 51 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 52 | 1 | Saus Teriyaki | 20 | pack |  | 0 | Disiapkan produksi P2 |  |  |
| 53 | Total |  |  |  |  | 0 |  |  |  |
| 55 | **2. TRIAL MESIN STANDING SEALER - GETRA / PLANT 2** |  |  |  |  |  |  |  |  |
| 56 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 57 | 1 | Kemasan Acar | 3 | pack |  | 0 | Dari Vendor |  |  |
| 58 | Total |  |  |  |  | 0 |  |  |  |
| 60 | **3. PAN HARD ANODIZED MAXIM - SIZE 36 CM** |  |  |  |  |  |  |  |  |
| 61 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 62 | 1 | Beef Teriyaki | 1 | pack |  | 0 | Logistik Frozen |  |  |
| 63 | 2 | Beef Yakiniku | 1 | pack |  |  | Logistik Frozen |  |  |
| 64 | 3 | Chicken Teriyaki | 2 | pack |  |  | Logistik Frozen |  |  |
| 65 | 4 | Chicken Yakiniku | 1 | pack |  |  | Logistik Frozen |  |  |
| 66 | Total |  |  |  |  | 0 |  |  |  |
| 68 | **4. ALTERNATIF PAPERBOWL 600ML** |  |  |  |  |  |  |  |  |
| 69 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 70 | 1 | Kemasan Paper Bowl |  |  |  | 0 | Dari Vendor |  |  |
| 71 | Total |  |  |  |  | 0 |  |  |  |
| 74 |  |  |  |  |  | 0 |  |  |  |
| 76 | **COSTING LAB TRIAL DAN PROD TRIAL MARET 2026** |  |  |  |  |  |  |  |  |
| 78 | **1. TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ** |  |  |  |  |  |  |  |  |
| 79 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 80 | 1 | Hokkaido miso ramen | 4 | porsi |  | 0 | HHB Bina marga |  |  |
| 81 | 2 | Tori paitan ramen | 3 |  |  |  |  |  |  |
| 82 | 3 | Spicy ramen | 3 |  |  |  |  |  |  |
| 83 | Total |  |  |  |  | 237500 |  |  |  |
| 85 | **2. MESIN NOODLE COOKER ELECTRIC 4 LUBANG** |  |  |  |  |  |  |  |  |
| 86 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 87 | 1 | MIe ramen 50 g | 1 | crt |  | 0 | Logistik Frozen |  |  |
| 88 | 2 | HMR | 1 |  |  |  |  |  |  |
| 89 | 3 | SPC | 1 |  |  |  |  |  |  |
| 90 | 4 | TPR | 1 |  |  |  |  |  |  |
| 91 | Total |  |  |  |  | 0 |  |  |  |
| 93 | **3. STUDY/RESEARCH - BROTH EXTRACT MACHINE** |  |  |  |  |  |  |  |  |
| 94 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 95 | 1 | Kerongkongan | 25 | kg |  | 0 | Disiapkan produksi P2 |  |  |
| 96 | Total |  |  |  |  | 0 |  |  |  |
| 98 | **4. ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA** |  |  |  |  |  |  |  |  |
| 99 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 100 | 1 | Acar | 20 | pack |  | 0 | Disiapkan produksi P2 |  |  |
| 101 | Total |  |  |  |  | 0 |  |  |  |
| 103 | **5. ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA** |  |  |  |  |  |  |  |  |
| 104 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 105 | 1 | Acar | 20 | pack |  | 0 | Disiapkan produksi P2 |  |  |
| 106 | Total |  |  |  |  | 0 |  |  |  |
| 108 | **6. CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY** |  |  |  |  |  |  |  |  |
| 109 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 110 | 1 | Acar | 1 | pack |  | 0 | Stok dapur |  |  |
| 111 | 2 | Kemasan cup | 5 | pcs |  |  | Dari Vendor |  |  |
| 112 | Total |  |  |  |  | 0 |  |  |  |
| 114 |  |  |  |  |  | 237500 |  |  |  |
| 116 | **COSTING LAB TRIAL DAN PROD TRIAL APRIL 2026** |  |  |  |  |  |  |  |  |
| 118 | **1. IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER)** |  |  |  |  |  |  |  |  |
| 119 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 120 | 1 | Saus Era | 83 | pack |  | 0 | Disiapkan produksi P1 |  |  |
| 121 | Total |  |  |  |  | 0 |  |  |  |
| 123 | **2. TRIAL PACKING SAUCE TERIYAKI @500 GRAM** |  |  |  |  |  |  |  |  |
| 124 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 125 | 1 | Saus Teriyaki | 20 | kg |  | 0 | Disiapkan produksi P2 |  |  |
| 126 | Total |  |  |  |  | 0 |  |  |  |
| 128 | **3. PAN HARD ANODIZED MAXIM size 32 cm** |  |  |  |  |  |  |  |  |
| 129 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 130 | 1 | Beef Teriyaki | 1 | pack |  | 0 | Logistik Frozen |  |  |
| 131 | 2 | Beef Yakiniku | 1 | pack |  |  | Logistik Frozen |  |  |
| 132 | 3 | Chicken Teriyaki | 2 | pack |  |  | Logistik Frozen |  |  |
| 133 | 4 | Chicken Yakiniku | 1 | pack |  |  | Logistik Frozen |  |  |
| 134 | Total |  |  |  |  | 0 |  |  |  |
| 136 | **4. INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN** |  |  |  |  |  |  |  |  |
| 137 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 138 | 1 | MIe ramen 50 g | 1 | crt |  | 0 | Logistik Frozen |  |  |
| 139 | 2 | HMR | 1 |  |  |  |  |  |  |
| 140 | 3 | SPC | 1 |  |  |  |  |  |  |
| 141 | 4 | TPR | 1 |  |  |  |  |  |  |
| 142 | Total |  |  |  |  | 0 |  |  |  |
| 144 | **5. TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE** |  |  |  |  |  |  |  |  |
| 145 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 146 | 1 | Tes kit |  |  |  | 0 | Dari Vendor |  |  |
| 147 | Total |  |  |  |  | 0 |  |  |  |
| 149 | **6. ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS** |  |  |  |  |  |  |  |  |
| 150 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 151 | 1 | Acar | 20 | pack |  | 0 | Dari Vendor |  |  |
| 152 | Total |  |  |  |  | 0 |  |  |  |
| 154 | **7. ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS** |  |  |  |  |  |  |  |  |
| 155 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 156 | 1 | Acar | 20 | pack |  | 0 | Dari Vendor |  |  |
| 157 | Total |  |  |  |  | 0 |  |  |  |
| 159 | **9. MAKAN SIANG MONITORING STORE (KOTA BINTANG)** |  |  |  |  |  |  |  |  |
| 160 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 161 | 1 | Makan Siang |  |  |  | 20000 |  |  |  |
| 162 | Total |  |  |  |  | 20000 |  |  |  |
| 164 |  |  |  |  |  | 20000 |  |  |  |
| 166 | **COSTING LAB TRIAL DAN PROD TRIAL MEI 2026** |  |  |  |  |  |  |  |  |
| 168 | **1. ALTERNATIF SUMPIT EXISTING PT KARUNIA** |  |  |  |  |  |  |  |  |
| 169 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 170 | 1 | Premium set beef |  |  |  | 0 | HTC |  |  |
| 171 | 2 | Tori no teba alacarte |  |  |  |  |  |  |  |
| 172 |  | **Shrimp Dumpling alacarte** |  |  |  |  |  |  |  |
| 173 | 3 | Hokkaido miso ramen (reg) |  |  |  |  |  |  |  |
| 174 | Total |  |  |  |  | 88910 |  |  |  |
| 176 | **2. IMPROVEMENT MENU TERIYAKI** |  |  |  |  |  |  |  |  |
| 177 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 178 | 1 | BT |  |  |  | 0 | Logistik Frozen |  |  |
| 179 | 2 | S. Teriyaki |  |  |  |  | Logistik Frozen |  |  |
| 180 | 3 | Bombay |  |  |  |  | Logistik Frozen |  |  |
| 181 | Total |  |  |  |  | 0 |  |  |  |
| 183 | **3. MONITORING PAN HA (LAPTEM DAN HTC)** |  |  |  |  |  |  |  |  |
| 184 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 185 | 1 | BT |  |  |  | 24000 | Store |  |  |
| 186 | Total |  |  |  |  | 24000 |  |  |  |
| 188 |  |  |  |  |  | 112910 |  |  |  |
| 190 | **COSTING LAB TRIAL DAN PROD TRIAL JUNI 2026** |  |  |  |  |  |  |  |  |
| 192 | **1. PILOT STORE PAN HARD ANODIZED DI 5 STORE - 1 BULAN** |  |  |  |  |  |  |  |  |
| 193 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 194 | 1 | Pan | 10 | pcs |  | 0 | Proc |  |  |
| 195 | Total |  |  |  |  | 0 |  |  |  |
| 197 | **2. IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG)** |  |  |  |  |  |  |  |  |
| 198 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 199 | 1 | Purity |  |  |  | 0 | Produksi |  |  |
| 200 | 2 | Bumbu marinasi |  |  |  |  |  |  |  |
| 201 | 3 | Bahan Saus Era |  |  |  |  |  |  |  |
| 202 | Total |  |  |  |  | 0 |  |  |  |
| 204 | **3. BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT** |  |  |  |  |  |  |  |  |
| 205 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 206 | 1 | IP BT |  |  |  | 0 | Produksi |  |  |
| 207 | 2 | S. Teriyaki |  |  |  |  |  |  |  |
| 208 | 3 | Bombay |  |  |  |  |  |  |  |
| 209 | 4 | BT |  |  |  | 50000 | HTC |  |  |
| 210 | Total |  |  |  |  | 50000 |  |  |  |
| 212 | **4. ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm** |  |  |  |  |  |  |  |  |
| 213 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 214 | 1 | Pan |  |  |  | 0 | Proc |  |  |
| 215 | 2 | BT, CT, BY, CY |  |  |  |  | Logistik |  |  |
| 216 | Total |  |  |  |  | 0 |  |  |  |
| 218 | **5. ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE** |  |  |  |  |  |  |  |  |
| 219 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 220 | 1 | Lunch box value |  |  |  | 0 | Proc |  |  |
| 221 | 2 | SST |  |  |  | 24932.5 |  |  |  |
| 222 | 3 | Hoka Hemat 1 |  |  |  | 24932.5 |  |  |  |
| 223 | Total |  |  |  |  | 49865 |  |  |  |
| 225 | **6. ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE** |  |  |  |  |  |  |  |  |
| 226 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 227 | 1 | Lunch box premium |  |  |  | 0 | Proc |  |  |
| 228 | 2 | Bento spesial 3 |  |  |  | 30000 |  |  |  |
| 229 | Total |  |  |  |  | 30000 |  |  |  |
| 231 |  |  |  |  |  | 129865 |  |  |  |
| 233 | **COSTING LAB TRIAL DAN PROD TRIAL JULI 2026** |  |  |  |  |  |  |  |  |
| 235 | **1. CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY)** |  |  |  |  |  |  |  |  |
| 236 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 237 | 1 | Bahan Saus Era |  |  |  |  | Produksi |  |  |
| 238 | 2 |  |  |  |  |  |  |  |  |
| 239 | Total |  |  |  |  | 0 |  |  |  |
| 241 | **2. TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8** |  |  |  |  |  |  |  |  |
| 242 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 243 | 1 | Bahan Baku |  |  |  |  | Produksi |  |  |
| 244 | 2 |  |  |  |  |  |  |  |  |
| 245 | Total |  |  |  |  | 0 |  |  |  |
| 247 | **3. ALT PISAU 19 CM CONTINGENCY CHEF KNIFE ICEL 18CM BLACK HANDLE** |  |  |  |  |  |  |  |  |
| 248 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 249 | 1 | Pisau |  |  |  |  | Proc |  |  |
| 250 | 2 | Kani roll, ch katsu, teba |  |  |  |  | Logistik |  |  |
| 251 | Total |  |  |  |  | 0 |  |  |  |
| 253 | **4. ALT PISAU 22 CM CONTINGENCY CHEF KNIFE ICEL 20CM YELLOW HANDLE** |  |  |  |  |  |  |  |  |
| 254 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 255 | 1 | Pisau |  |  |  |  | Proc |  |  |
| 256 | 2 | Kani roll, ch katsu, teba |  |  |  |  | Logistik |  |  |
| 257 | Total |  |  |  |  | 0 |  |  |  |
| 259 | **5. CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY) EXTEND PROCESS** |  |  |  |  |  |  |  |  |
| 260 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 261 | 1 | Pisau |  |  |  |  | Proc |  |  |
| 262 | 2 | Kani roll, ch katsu, teba |  |  |  |  | Logistik |  |  |
| 263 | Total |  |  |  |  | 0 |  |  |  |
| 265 | **6. LITERASI BLAST CHILLING BEFORE PROSES STERILISASI** |  |  |  |  |  |  |  |  |
| 266 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 267 | 1 |  |  |  |  |  |  |  |  |
| 268 | 2 |  |  |  |  |  |  |  |  |
| 269 | Total |  |  |  |  | 0 |  |  |  |
| 271 | **7. KUNJUNGAN FHI** |  |  |  |  |  |  |  |  |
| 272 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 273 | 1 | Makan Siang |  |  |  | 20000 | Proc |  |  |
| 274 | Total |  |  |  |  | 20000 |  |  |  |
| 277 |  |  |  |  |  | 20000 |  |  |  |
| 280 | **COSTING LAB TRIAL DAN PROD TRIAL AGUSTUS 2026** |  |  |  |  |  |  |  |  |
| 282 | **1. PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN)** |  |  |  |  |  |  |  |  |
| 283 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 284 | 1 | Pan |  |  |  |  | PROC |  |  |
| 285 | 2 |  |  |  |  |  |  |  |  |
| 286 | Total |  |  |  |  | 0 |  |  |  |
| 288 | **2. VERIFIKASI TRIAL MESIN JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG** |  |  |  |  |  |  |  |  |
| 289 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 290 | 1 | Mesin Juice dispencer |  |  |  |  | vendor |  |  |
| 291 | 2 | Teh 2tang |  |  |  |  | vendor |  |  |
| 292 | 3 | Air |  |  |  |  | dapur |  |  |
| 293 | Total |  |  |  |  | 0 |  |  |  |
| 295 | **3. OUTER BOX PREMIUM - PT POLA PAPERINDO** |  |  |  |  |  |  |  |  |
| 296 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 297 | 1 | BT, kaniroll, teba |  |  |  |  | Logistik |  |  |
| 298 | 2 |  |  |  |  |  |  |  |  |
| 299 | Total |  |  |  |  | 0 |  |  |  |
| 301 | **4. OUTER BOX PREMIUM - PT TRIMITRA KENCANA** |  |  |  |  |  |  |  |  |
| 302 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 303 | 1 | BT, kaniroll, teba |  |  |  |  | Logistik |  |  |
| 304 | 2 |  |  |  |  |  |  |  |  |
| 305 | Total |  |  |  |  | 0 |  |  |  |
| 307 | **5. MONITORING MINYAK (ULTRASONIC KIT)** |  |  |  |  |  |  |  |  |
| 308 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 309 | 1 | Gosend |  |  |  | 14500 |  |  |  |
| 310 | 2 | Gosend |  |  |  | 14500 |  |  |  |
| 311 | 3 | Gosend |  |  |  | 11500 |  |  |  |
| 312 |  |  |  |  |  | 14500 |  |  |  |
| 313 | Total |  |  |  |  | 55000 |  |  |  |
| 315 |  |  |  |  |  | 55000 |  |  |  |
| 318 | **COSTING LAB TRIAL DAN PROD TRIAL SEPTEMBER 2026** |  |  |  |  |  |  |  |  |
| 320 | **1. PAN COATING CERAMIC SIZE 26 CM** |  |  |  |  |  |  |  |  |
| 321 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 322 | 1 | Pan |  |  |  | 0 | Proc |  |  |
| 323 | 2 | BT, CT, BY, CY |  |  |  |  | Logistik |  |  |
| 324 | Total |  |  |  |  | 0 |  |  |  |
| 326 | **2. LAB TRIAL INISIASI RETORT YAKIMESHI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 327 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 328 | 1 |  |  |  |  |  |  |  |  |
| 329 | 2 |  |  |  |  |  |  |  |  |
| 330 | Total |  |  |  |  | 0 |  |  |  |
| 332 | **3. LAB TRIAL INISIASI RETORT NASI UDUK FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 333 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 334 | 1 |  |  |  |  |  |  |  |  |
| 335 | 2 |  |  |  |  |  |  |  |  |
| 336 | Total |  |  |  |  | 0 |  |  |  |
| 338 | **4. LAB TRIAL INISIASI RETORT NASI KUNING FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 339 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 340 | 1 |  |  |  |  |  |  |  |  |
| 341 | 2 |  |  |  |  |  |  |  |  |
| 342 | Total |  |  |  |  | 0 |  |  |  |
| 344 | **5. LAB TRIAL INISIASI RETORT KETCHUP RICE FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 345 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 346 | 1 |  |  |  |  |  |  |  |  |
| 347 | 2 |  |  |  |  |  |  |  |  |
| 348 | Total |  |  |  |  | 0 |  |  |  |
| 350 | **6. LAB TRIAL INISIASI RETORT GARLIC RICE FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 351 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 352 | 1 |  |  |  |  |  |  |  |  |
| 353 | 2 |  |  |  |  |  |  |  |  |
| 354 | Total |  |  |  |  | 0 |  |  |  |
| 356 | **7. MONITORING MINYAK (ULTRASONIC KIT)** |  |  |  |  |  |  |  |  |
| 357 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 358 | 1 | Gosend |  |  |  | 26000 |  |  |  |
| 359 | 2 | Gosend |  |  |  | 26000 |  |  |  |
| 360 | 3 | Gosend |  |  |  | 14500 |  |  |  |
| 361 | Total |  |  |  |  | 66500 |  |  |  |
| 363 | **8. PENGIRIMAN PAK SW (MENU TRIAL MESIN DEFROST)** |  |  |  |  |  |  |  |  |
| 364 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 365 | 1 | Gosend |  |  |  | 68500 |  |  |  |
| 366 | Total |  |  |  |  | 68500 |  |  |  |
| 368 |  |  |  |  |  | 135000 |  |  |  |
| 371 | **COSTING LAB TRIAL DAN PROD TRIAL OKTOBER 2026** |  |  |  |  |  |  |  |  |
| 373 | **1. MESIN DEFROST SKALA PRODUKSI COMISSIONING TRIAL** |  |  |  |  |  |  |  |  |
| 374 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 375 | 1 | Knukcle |  |  |  |  | Logistik |  |  |
| 376 | 2 | BSL |  |  |  |  |  |  |  |
| 377 | Total |  |  |  |  | 0 |  |  |  |
| 379 | **2. ULTRASONIC TOOLS KIT - PT DJT** |  |  |  |  |  |  |  |  |
| 380 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 381 | 1 | Ultrasonic kit |  |  |  |  | vendor |  |  |
| 382 | 2 |  |  |  |  |  |  |  |  |
| 383 | Total |  |  |  |  | 0 |  |  |  |
| 385 | **3. IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN CV KEZIA CIPTA** |  |  |  |  |  |  |  |  |
| 386 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 387 | 1 | Bahan Baku |  |  |  |  |  |  |  |
| 388 | 2 |  |  |  |  |  |  |  |  |
| 389 | Total |  |  |  |  | 0 |  |  |  |
| 391 | **4. VERIFIKASI TRIAL MESIN IMPROVEMENT JUICE DISPENCER UNTUK APLIKASI OCHA - 2 TANG** |  |  |  |  |  |  |  |  |
| 392 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 393 | 1 | Mesin Juice dispencer |  |  |  |  | vendor |  |  |
| 394 | 2 | Teh 2tang |  |  |  |  | vendor |  |  |
| 395 | 3 | Air |  |  |  |  | dapur |  |  |
| 396 | Total |  |  |  |  | 0 |  |  |  |
| 398 | **5. VISIT VENDOR - TRIAL MESIN BREADER (HEAVYPRO MACHINERY)** |  |  |  |  |  |  |  |  |
| 399 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 400 | 1 | Bahan Baku |  |  |  |  | Produksi |  |  |
| 401 | 2 |  |  |  |  |  |  |  |  |
| 402 | Total |  |  |  |  | 0 |  |  |  |
| 404 | **6. MONITORING MINYAK (ULTRASONIC KIT)** |  |  |  |  |  |  |  |  |
| 405 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 406 | 1 | Gosend |  |  |  | 13500 |  |  |  |
| 407 | Total |  |  |  |  | 13500 |  |  |  |
| 409 | **7. TRIAL LUNCH BOX IMPROVEMENT (LAB TRIAL)** |  |  |  |  |  |  |  |  |
| 410 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 411 | 1 | BY | 2 |  |  |  |  |  |  |
| 412 | Total |  |  |  |  | 54228 |  |  |  |
| 414 | **8. TRIAL PRODUKSI BT RTH (KE-1)** |  |  |  |  |  |  |  |  |
| 415 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 416 | 1 | Knuckle | 2 | karton | 3600000 | 7200000 | vendor |  |  |
| 417 | 2 |  |  |  |  |  |  |  |  |
| 418 | Total |  |  |  |  | 7200000 |  |  |  |
| 420 |  |  |  |  |  | 7267728 |  |  |  |
| 423 | **COSTING LAB TRIAL DAN PROD TRIAL NOVEMBER 2026** |  |  |  |  |  |  |  |  |
| 425 | **1. ALTERNATIF IMPROVEMENT OUTERBOX PREMIUM PT POLA PAPERINDO** |  |  |  |  |  |  |  |  |
| 426 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 427 | 1 |  |  |  |  |  |  |  |  |
| 428 | 2 |  |  |  |  |  |  |  |  |
| 429 | Total |  |  |  |  | 0 |  |  |  |
| 431 | **2. PAN COATING CERAMIC SIZE 36 CM - PT MAXIM** |  |  |  |  |  |  |  |  |
| 432 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 433 | 1 | Pan |  |  |  | 0 | Proc |  |  |
| 434 | 2 | BT, CT, BY, CY |  |  |  |  | Logistik |  |  |
| 435 | Total |  |  |  |  | 0 |  |  |  |
| 437 | **3. PAN COATING PTFE SIZE 36 CM - PT MAXIM** |  |  |  |  |  |  |  |  |
| 438 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 439 | 1 | Pan |  |  |  | 0 | Proc |  |  |
| 440 | 2 | BT, CT, BY, CY |  |  |  |  | Logistik |  |  |
| 441 | Total |  |  |  |  | 0 |  |  |  |
| 443 | **4. PAN COATING CERAMIC SIZE 32 CM - PT MAXIM** |  |  |  |  |  |  |  |  |
| 444 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 445 | 1 | Pan |  |  |  | 0 | Proc |  |  |
| 446 | 2 | BT, CT, BY, CY |  |  |  |  | Logistik |  |  |
| 447 | Total |  |  |  |  | 0 |  |  |  |
| 449 | **5. PAN COATING PTFE SIZE 32 CM - PT MAXIM** |  |  |  |  |  |  |  |  |
| 450 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 451 | 1 | Pan |  |  |  | 0 | Proc |  |  |
| 452 | 2 | BT, CT, BY, CY |  |  |  |  | Logistik |  |  |
| 453 | Total |  |  |  |  | 0 |  |  |  |
| 455 | **6. CETAKAN NASI (4 BENTUK) UNTUK HOKBEN TRIP** |  |  |  |  |  |  |  |  |
| 456 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 457 | 1 | Beras |  |  |  |  | Logistik |  |  |
| 458 | 2 |  |  |  |  |  |  |  |  |
| 459 | Total |  |  |  |  | 0 |  |  |  |
| 461 | **7. NEW DINING TOOLS DINE IN** |  |  |  |  |  |  |  |  |
| 462 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 463 | 1 | Menu paket |  |  |  |  |  |  |  |
| 464 | 2 |  |  |  |  |  |  |  |  |
| 465 | Total |  |  |  |  | 290960 |  |  |  |
| 467 | **8. LAB TRIAL INISIASI RETORT BEEF TERIYAKI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 468 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 469 | 1 |  |  |  |  |  |  |  |  |
| 470 | 2 |  |  |  |  |  |  |  |  |
| 471 | Total |  |  |  |  | 0 |  |  |  |
| 473 | **9. LAB TRIAL INISIASI RETORT CHICKEN TERIYAKI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 474 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 475 | 1 |  |  |  |  |  |  |  |  |
| 476 | 2 |  |  |  |  |  |  |  |  |
| 477 | Total |  |  |  |  | 0 |  |  |  |
| 479 | **10. LAB TRIAL INISIASI RETORT NASI FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 480 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 481 | 1 |  |  |  |  |  |  |  |  |
| 482 | 2 |  |  |  |  |  |  |  |  |
| 483 | Total |  |  |  |  | 0 |  |  |  |
| 485 | **11. LAB TRIAL INISIASI RETORT BEEF YAKINIKU FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 486 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 487 | 1 |  |  |  |  |  |  |  |  |
| 488 | 2 |  |  |  |  |  |  |  |  |
| 489 | Total |  |  |  |  | 0 |  |  |  |
| 491 | **12. LAB TRIAL INISIASI RETORT CHICKEN YAKINIKU FINISH PRODUCT tahap 1 - expected shelflife 6 bulan** |  |  |  |  |  |  |  |  |
| 492 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 493 | 1 |  |  |  |  |  |  |  |  |
| 494 | 2 |  |  |  |  |  |  |  |  |
| 495 | Total |  |  |  |  | 0 |  |  |  |
| 497 | **13. BT RTH KIRIM BOD (PA dan MW)** |  |  |  |  |  |  |  |  |
| 498 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 499 | 1 | BT alacarte | 2 |  |  | 72000 | HTC |  |  |
| 500 | 2 |  |  |  |  |  |  |  |  |
| 501 | Total |  |  |  |  | 72000 |  |  |  |
| 503 | **14. TRIAL PRODUKSI BT RTH (KE-2)** |  |  |  |  |  |  |  |  |
| 504 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 505 | 1 | Knuckle | 2 | karton | 3600000 | 7200000 | vendor |  |  |
| 506 | 2 |  |  |  |  |  |  |  |  |
| 507 | Total |  |  |  |  | 7200000 |  |  |  |
| 509 |  |  |  |  |  | 7562960 |  |  |  |
| 512 | **COSTING LAB TRIAL DAN PROD TRIAL DESEMBER 2026** |  |  |  |  |  |  |  |  |
| 514 | **1. (Slot Project Desember 1)** |  |  |  |  |  |  |  |  |
| 515 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 516 | 1 |  |  |  |  |  |  |  |  |
| 517 | 2 |  |  |  |  |  |  |  |  |
| 518 | Total |  |  |  |  | 0 |  |  |  |
| 520 | **2. (Slot Project Desember 2)** |  |  |  |  |  |  |  |  |
| 521 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 522 | 1 |  |  |  |  |  |  |  |  |
| 523 | 2 |  |  |  |  |  |  |  |  |
| 524 | Total |  |  |  |  | 0 |  |  |  |
| 526 | **3. (Slot Project Desember 3)** |  |  |  |  |  |  |  |  |
| 527 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 528 | 1 |  |  |  |  |  |  |  |  |
| 529 | 2 |  |  |  |  |  |  |  |  |
| 530 | Total |  |  |  |  | 0 |  |  |  |
| 532 | **4. TRIAL LUNCH BOX IMPROVEMENT (LAB TRIAL)** |  |  |  |  |  |  |  |  |
| 533 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 534 | 1 | BT |  |  |  |  |  |  |  |
| 535 | 2 | CY |  |  |  |  |  |  |  |
| 536 | 3 | Katsu |  |  |  |  |  |  |  |
| 537 | 4 | Teba |  |  |  |  |  |  |  |
| 538 | Total |  |  |  |  | 139185 |  |  |  |
| 540 | **5. TRIAL SUMPIT** |  |  |  |  |  |  |  |  |
| 541 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 542 | 1 | Bento spesial BY 5 |  |  |  |  |  |  |  |
| 543 |  | **Sh Dumpling** |  |  |  |  |  |  |  |
| 544 |  | **Creamy dry ramen** |  |  |  |  |  |  |  |
| 545 | 2 | Merdel |  |  |  |  |  |  |  |
| 546 | Total |  |  |  |  | 82046 |  |  |  |
| 548 | **6. LUNCH BOX IMPROVEMENT (PRESENT BOD)** |  |  |  |  |  |  |  |  |
| 549 | No. | Bahan Baku | Jumlah | Satuan | Harga/satuan | Harga | Keterangan |  |  |
| 550 | 1 | Premium seafood BT |  |  |  |  |  |  |  |
| 551 | 2 | Premium mix BY |  |  |  |  |  |  |  |
| 552 | 3 | Premium Katsu CT |  |  |  |  |  |  |  |
| 553 | 4 | Alacarte CY |  |  |  |  |  |  |  |
| 554 | Total |  |  |  |  | 133865 |  |  |  |
| 556 |  |  |  |  |  | 355096 |  |  |  |

### 4.2 Pola rumus (178 sel rumus, 39 pola)

| Pola (relatif: R[±baris]C[±kolom]) | Contoh | Jml | Sel |
|---|---|---:|---|
| `=IF(AND(R[0]C[-3]<>"",R[0]C[-1]<>""),R[0]C[-3]*R[0]C[-1],"")` | `F237: =IF(AND(C237<>"",E237<>""),C237*E237,"")` | 72 | F237:F238, F243:F244, F249:F250, F255:F256, F261:F262, F267:F268, F284:F285, F290, F292, F297:F298 (+32 rentang) |
| `=SUM(R[-2]C[0]:R[-1]C[0])` | `F28: =SUM(F26:F27)` | 40 | F28, F44, F216, F229, F239, F245, F251, F257, F263, F269 (+30 rentang) |
| `=SUM(R[-1]C[0]:R[-1]C[0])` | `F16: =SUM(F15:F15)` | 19 | F16, F33, F38, F53, F58, F71, F96, F101, F106, F121 (+9 rentang) |
| `=SUM(R[-3]C[0]:R[-1]C[0])` | `F202: =SUM(F199:F201)` | 5 | F202, F223, F293, F361, F396 |
| `=SUM(R[-4]C[0]:R[-1]C[0])` | `F11: =SUM(F7:F10)` | 4 | F11, F66, F210, F313 |
| `=R[0]C[-1]*R[0]C[-3]` | `F194: =E194*C194` | 3 | F194, F416, F505 |
| `=SUM(R[-2]C[0]:R[-2]C[0])` | `F22: =SUM(F20:F20)` | 2 | F22, F112 |
| `=SUM(R[-4]C[0]:R[-4]C[0])` | `F91: =SUM(F87:F87)` | 2 | F91, F142 |
| `=R[32]C[-4]` | `J14: =F46` | 1 | J14 |
| `=R[59]C[-4]` | `J15: =F74` | 1 | J15 |
| `=R[98]C[-4]` | `J16: =F114` | 1 | J16 |
| `=R[147]C[-4]` | `J17: =F164` | 1 | J17 |
| `=R[170]C[-4]` | `J18: =F188` | 1 | J18 |
| `=R[212]C[-4]` | `J19: =F231` | 1 | J19 |
| `=R[257]C[-4]` | `J20: =F277` | 1 | J20 |
| `=R[294]C[-4]` | `J21: =F315` | 1 | J21 |
| `=R[346]C[-4]` | `J22: =F368` | 1 | J22 |
| `=R[397]C[-4]` | `J23: =F420` | 1 | J23 |
| `=R[485]C[-4]` | `J24: =F509` | 1 | J24 |
| `=R[531]C[-4]` | `J25: =F556` | 1 | J25 |
| `=SUM(R[-12]C[0]:R[-1]C[0])` | `J26: =SUM(J14:J25)` | 1 | J26 |
| `=SUM(R[-35]C[0],R[-30]C[0],R[-24]C[0],R[-18]C[0],R[-13]C[0],R[-8]C[0],R[-2]C[0])` | `F46: =SUM(F11,F16,F22,F28,F33,F38,F44)` | 1 | F46 |
| `=SUM(R[-21]C[0],R[-16]C[0],R[-8]C[0],R[-3]C[0])` | `F74: =SUM(F53,F58,F66,F71)` | 1 | F74 |
| `=SUM(R[-23]C[0],R[-18]C[0],R[-13]C[0],R[-8]C[0],R[-31]C[0],R[-2]C[0])` | `F114: =SUM(F91,F96,F101,F106,F83,F112)` | 1 | F114 |
| `=SUM(R[-4]C[0]:R[-2]C[0])` | `F134: =SUM(F130:F132)` | 1 | F134 |
| `=SUM(R[-38]C[0],R[-30]C[0],R[-22]C[0],R[-17]C[0],R[-43]C[0],R[-12]C[0],R[-7]C[0],R[-2]C[0])` | `F164: =SUM(F126,F134,F142,F147,F121,F152,F157,F162)` | 1 | F164 |
| `=SUM(R[-3]C[0]:R[-3]C[0])` | `F181: =SUM(F178:F178)` | 1 | F181 |
| `=SUM(R[-14]C[0],R[-7]C[0],R[-2]C[0])` | `F188: =SUM(F174,F181,F186)` | 1 | F188 |
| `=SUM(R[-1]C[0])` | `F195: =SUM(F194)` | 1 | F195 |
| `=SUM(R[-36]C[0],R[-29]C[0],R[-21]C[0],R[-15]C[0],R[-8]C[0],R[-2]C[0])` | `F231: =SUM(F195,F202,F210,F216,F223,F229)` | 1 | F231 |
| `=SUM(R[-38]C[0],R[-32]C[0],R[-26]C[0],R[-20]C[0],R[-14]C[0],R[-8]C[0],R[-3]C[0])` | `F277: =SUM(F239,F245,F251,F257,F263,F269,F274)` | 1 | F277 |
| `=SUM(R[-29]C[0],R[-22]C[0],R[-16]C[0],R[-10]C[0],R[-2]C[0])` | `F315: =SUM(F286,F293,F299,F305,F313)` | 1 | F315 |
| `=SUM(R[-44]C[0],R[-38]C[0],R[-32]C[0],R[-26]C[0],R[-20]C[0],R[-14]C[0],R[-7]C[0],R[-2]C[0])` | `F368: =SUM(F324,F330,F336,F342,F348,F354,F361,F366)` | 1 | F368 |
| `=SUM(R[-43]C[0],R[-37]C[0],R[-31]C[0],R[-24]C[0],R[-18]C[0],R[-13]C[0],R[-8]C[0],R[-2]C[0])` | `F420: =SUM(F377,F383,F389,F396,F402,F407,F412,F418)` | 1 | F420 |
| `=SUM(R[-80]C[0],R[-74]C[0],R[-68]C[0],R[-62]C[0],R[-56]C[0],R[-50]C[0],R[-44]C[0],R[-38]C[0],R[-32]C[0],R[-26]C[0],R[-20]C[0],R[-14]C[0],R[-8]C[0],R[-2]C[0])` | `F509: =SUM(F429,F435,F441,F447,F453,F459,F465,F471,F477,F483,F489,F495,F501,F507)` | 1 | F509 |
| `=IF('1. Quality of MTRI'!R[-432]C[2]="","1. (Slot Project Desember 1)","1. "&'1. Quality of MTRI'!R[-432]C[2])` | `A514: =IF('1. Quality of MTRI'!C82="","1. (Slot Project Desember 1)","1. "&'1. Quality of MTRI'!C82)` | 1 | A514 |
| `=IF('1. Quality of MTRI'!R[-437]C[2]="","2. (Slot Project Desember 2)","2. "&'1. Quality of MTRI'!R[-437]C[2])` | `A520: =IF('1. Quality of MTRI'!C83="","2. (Slot Project Desember 2)","2. "&'1. Quality of MTRI'!C83)` | 1 | A520 |
| `=IF('1. Quality of MTRI'!R[-442]C[2]="","3. (Slot Project Desember 3)","3. "&'1. Quality of MTRI'!R[-442]C[2])` | `A526: =IF('1. Quality of MTRI'!C84="","3. (Slot Project Desember 3)","3. "&'1. Quality of MTRI'!C84)` | 1 | A526 |
| `=SUM(R[-38]C[0],R[-32]C[0],R[-26]C[0],R[-18]C[0],R[-10]C[0],R[-2]C[0])` | `F556: =SUM(F518,F524,F530,F538,F546,F554)` | 1 | F556 |

### 4.3 Layout Excel

| Properti | Nilai |
|---|---|
| Rentang menurut Excel | A1:IV556 (nilai terisi sampai J556) |
| Status sheet | visible |
| Zoom | 55% |
| Garis kisi | tampil |
| Default lebar kolom / tinggi baris | 10,34 / 15,5 |
| Print | area 'Cost Trial'!$A$1:$H$274; portrait; kertas 9; skala 31; fit-to-page None |
| Freeze pane | tidak ada |
| Autofilter | tidak ada |
| Conditional formatting / data validation / hyperlink / komentar | 0 / 0 / 0 / 0 |
| Baris tersembunyi | 0 |
| Kolom tersembunyi | tidak ada |
| Sel digabung | 186 rentang |

**Lebar kolom:** A = 5,65; B = 29,87; C = 19,0; D = 10,0; E = 39,0; F = 19,0; G = 22,43; H = 10,34; I = 25,34; J = 22,52; K–L = 10,34.

**Tinggi baris (pt):** default semua.

**Palet isian sel (solid):**

| Hex | Jumlah sel | Contoh |
|---|---:|---|
| `FFFF00` | 574 | A6, B6, C6, D6 |
| `92D050` | 12 | A3, A48, A76, A116 |
| `FFC000` | 12 | F46, F74, F114, F164 |
| `F7F9FC` | 8 | F309, F310, F311, F312 |
| `FFFFFF` | 1 | F365 |

**Font pada sel terisi (nama, ukuran, bold/italic, warna):** Arial 10.0 ×1282; Arial 12.0 B ×94; Calibri 12.0 #000000 ×51; Calibri 12.0 ×24; Calibri 10.0 #1E293B ×9; Calibri 12.0 B ×4; Calibri 11.0 #000000 ×2.

**Format angka non-General per kolom:** F: `[$Rp-421]#,##0.00;\-[$Rp-421]#,##0.00` ×96 / `"Rp "#,##0` ×9; J: `[$Rp-421]#,##0.00;\-[$Rp-421]#,##0.00` ×13.

**Border:** 2369 sel memakai border (umumnya tipis pada tabel).

**Sel digabung (186):** A3:G3, A5:G5, F7:F10, A11:E11, A13:G13, A16:E16, A18:G18, A22:E22, A24:G24, A28:E28, A30:G30, A33:E33, A35:G35, A38:E38, A40:G40, A44:E44, A48:G48, A50:G50, A53:E53, A55:G55, A58:E58, A60:G60, F62:F65, A66:E66, A68:G68, A71:E71, A76:G76, A78:G78, G80:G82, A83:E83, A85:G85, G87:G90, A91:E91, A93:G93, A96:E96, A98:G98, A101:E101, A103:G103, A106:E106, A108:G108, A112:E112, A116:G116, A118:G118, A121:E121, A123:G123, A126:E126, A128:G128, F130:F133, A134:E134, A136:G136, G138:G141, A142:E142, A144:G144, A147:E147, A149:G149, A152:E152, A154:G154, A157:E157, A159:G159, A162:E162, A166:G166, A168:G168, G170:G173, A174:E174, A176:G176, A181:E181, A183:G183, A186:E186, A190:G190, A192:G192, A195:E195, A197:G197, G199:G201, A202:E202, A204:G204, G206:G208, A210:E210, A212:G212, A216:E216, A218:G218, A223:E223, A225:G225, A229:E229, A233:G233, A235:G235, A239:E239, A241:G241, A245:E245, A247:G247, A251:E251, A253:G253, A257:E257, A259:G259, A263:E263, A265:G265, A269:E269, A271:G271, A274:E274, A280:G280, A282:G282, A286:E286, A288:G288, A293:E293, A295:G295, A299:E299, A301:G301, A305:E305, A307:G307, A313:E313, A318:G318, A320:G320, A324:E324, A326:G326, A330:E330, A332:G332, A336:E336, A338:G338, A342:E342, A344:G344, A348:E348, A350:G350, A354:E354, A356:G356, A361:E361, A363:G363, A366:E366, A371:G371, A373:G373, G375:G376, A377:E377, A379:G379, A383:E383, A385:G385, A389:E389, A391:G391, A396:E396, A398:G398, A402:E402, A404:G404, A407:E407, A409:G409, A412:E412, A414:G414, A418:E418, A423:G423, A425:G425, A429:E429, A431:G431, A435:E435, A437:G437, A441:E441, A443:G443, A447:E447, A449:G449, A453:E453, A455:G455, A459:E459, A461:G461, A465:E465, A467:G467, A471:E471, A473:G473, A477:E477, A479:G479, A483:E483, A485:G485, A489:E489, A491:G491, A495:E495, A497:G497, A501:E501, A503:G503, A507:E507, A512:G512, A514:G514, A518:E518, A520:G520, A524:E524, A526:G526, A530:E530, A532:G532, A538:E538, A540:G540, A546:E546, A548:G548, A554:E554.

**Chart:** batang (`barChart`) `Cost Trial Project 2026`, sumbu `Project` dan `Biaya (Rp)`; anchor K3 sampai W24 (kolom 10–22, baris 2–23 berbasis 0). Data: kategori `'Cost Trial'!$I$14:$I$25`, nilai `'Cost Trial'!$J$14:$J$25`, nama seri `'Cost Trial'!$J$13`.

