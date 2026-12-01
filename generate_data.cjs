const raw = [
    { id: "IMP26-MTADD-01", name: "PAN HARD ANODIZED MAXIM  size 26 cm", category: "Medium", pic: "YUDI", target: "15 Jan 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-02", name: "TRIAL SIMPLIFIKASI SMALLWARE/TOOLS", category: "Easy", pic: "YUDI-NAUFAL", target: "21 Jan 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-03", name: "TRIAL KEMASAN KECIL SAUCE TERIYAKI", category: "Heavy", pic: "YUDI", target: "13 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-04", name: "IMPROVEMENT SAUCE ERA - PENAMBAHAN PURITY (EMULSIFIER)  Previous project tim PPR", category: "Heavy", pic: "YUDI", target: "31 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-05", name: "TRIAL MESIN STANDING SEALER - GETRA PLANT 2", category: "Easy", pic: "YUDI", target: "13 Feb 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-06", name: "PILOT STORE BERAS 3 KG (PLANT CAKUNG) KE STORE WILAYAH", category: "Easy", pic: "NAUFAL", target: "13 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-07", name: "PAN HARD ANODIZED MAXIM  size 36 cm", category: "Medium", pic: "YUDI", target: "06 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-08", name: "IDEATION - TRIAL MESIN ICE SHAVED BINGSU VOMAC", category: "Medium", pic: "NAUFAL", target: "23 Feb 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-09", name: "TRIAL SOUP KETTLE  Support Project Improvement Kecepatan Ramen", category: "Medium", pic: "NAUFAL", target: "13 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-10", name: "PAN CETAK TELUR 7 LUBANG - SUGGO", category: "Easy", pic: "NAUFAL", target: "13 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-11", name: "MESIN NOODLE COOKER ELECTRIC 4 LUBANG  Support Project Ramen Booth PRJ", category: "Medium", pic: "YUDI", target: "18 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-12", name: "ALT SAMPEL SOUP LADLE 100 CC TANICA", category: "Easy", pic: "NAUFAL", target: "13 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-13", name: "IMPROVEMENT MENU TERIYAKI  1. GLAZING SAUCE TERIYAKI 2. RM BOILED BEFORE MARINASI  Support Project Improvement Quality & Retort Lab Trial", category: "Heavy", pic: "YUDI", target: "29 May 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-14", name: "TRIAL PACKING SAUCE TERIYAKI @500 GRAM Previous PRF IMP26-MTADD-03  Support Project Improvement Quality", category: "Medium", pic: "YUDI", target: "10 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-15", name: "VERIFIKASI TRIAL THERMOS UNTUK HOLDING / STOCK SOUP RAMEN  Support Project Improvement Kecepatan Ramen", category: "Medium", pic: "NAUFAL", target: "27 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-16", name: "PAN HARD ANODIZED MAXIM  size 32 cm", category: "Medium", pic: "YUDI", target: "31 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-17", name: "TRIAL FLOW PROCESS PENYAJIAN RAMEN UNTUK BOOTH RAMEN PRJ", category: "Heavy", pic: "YUDI-NAUFAL", target: "31 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-18", name: "INSTRUKSI KERJA SOUP KETTLE - BOOTH RAMEN", category: "Heavy", pic: "NAUFAL", target: "10 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-19", name: "INSTRUKSI KERJA NOODLE COOKER 4 LUBANG - BOOTH RAMEN", category: "Heavy", pic: "YUDI", target: "10 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-20", name: "SUPPORT BOOTH RAMEN PRJ TAHAP KE-2", category: "Heavy", pic: "YUDI - NAUFAL", target: "17 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-21", name: "TEST KIT - PENGECEKAN MINYAK SEMI DFO STORE", category: "Medium", pic: "YUDI", target: "30 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-22", name: "TRIAL MESIN SLICER GETRA UNTUK SLICING BEEF KNUCKLE", category: "Medium", pic: "NAUFAL", target: "24 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-23", name: "MESIN KOMPOR LISTRIK NON INDUKSI - MASPION", category: "Medium", pic: "NAUFAL", target: "15 May 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-24", name: "PILOT STORE PAN HARD ANODIZED DI 5 STORE", category: "Medium", pic: "YUDI", target: "05 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-25", name: "IMPROVEMENT SAUCE ERA - TAHAP 2 (LAB TRIAL SUBSITUSI TEPUNG)", category: "Medium", pic: "YUDI", target: "12 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-26", name: "PENGUJIAN LANJUTAN TEST KIT (2 SIKLUS PEMAKAIAN MINYAK)", category: "Medium", pic: "NAUFAL", target: "29 May 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-27", name: "PENGUJIAN UMUR SIMPAN BERAS NI DAN NON NI PLANT 5 - TARGET > 6 BULAN", category: "Medium", pic: "NAUFAL", target: "31 Dec 2026", progress: 50.0, status: "On Going" },
    { id: "IMP26-MTADD-28", name: "TRIAL MESIN WATANABE (ALT MESIN SLICING BEEF) NEW", category: "Easy", pic: "NAUFAL", target: "29 May 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-29", name: "BACK-UP LAB TRIAL SCALE MENU TERIYAKI READY TO HEAT", category: "Medium", pic: "YUDI", target: "30 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-30", name: "MESIN ELECTRIC STIR FRY GETRA", category: "Medium", pic: "NAUFAL", target: "05 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-31", name: "TRIAL PEMASAKAN BEEF KARUBI DI COMBI OVEN", category: "Heavy", pic: "NAUFAL", target: "30 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-32", name: "PILOT STORE PAN HARD ANODIZED DI 5 STORE TAHAP 2 (EXTEND PILOT RUN MENJADI 3 BULAN)", category: "Medium", pic: "YUDI", target: "07 Aug 2026", progress: 33.33, status: "On Going" },
    { id: "IMP26-MTADD-33", name: "ALT PAN CARBON STEEL PREMIUM OPEN MARKET size 30 cm", category: "Medium", pic: "YUDI", target: "26 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-34", name: "REDUCE COGS MILO - PENYAJIAN CUP 10 OZ", category: "Medium", pic: "NAUFAL", target: "30 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-35", name: "CONSISTENCY - IMPROVEMENT SAUCE ERA DI PLANT 2 (PENAMBAHAN PURITY)", category: "Heavy", pic: "YUDI", target: "10 Jul 2026", progress: 62.5, status: "On Going" },
    { id: "IMP26-MTADD-36", name: "TRIAL PEMASAKAN BEEF KARUBI DI COMBI OVEN (extend process)", category: "Heavy", pic: "NAUFAL", target: "10 Jul 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-MTADD-37", name: "TRIAL MESIN COMBI OVEN UNOX CHEFTOP UNTUK PLANT 8", category: "Medium", pic: "YUDI", target: "10 Jul 2026", progress: 57.14, status: "On Going" },
    { id: "IMP26-PACKADD-01", name: "ALTERNATIF SENDOK MAKAN", category: "Easy", pic: "NAUFAL", target: "19 Jan 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-02", name: "ALTERNATIF PAPERBOWL 600ML", category: "Easy", pic: "YUDI", target: "19 Jan 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-03", name: "ALTERNATIF TAKEAWAY BAG KECIL DAN BESAR PT POLITAMA", category: "Easy", pic: "NAUFAL", target: "09 Jan 2025", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-04", name: "ALTERNATIF SEDOTAN KONYAKU", category: "Easy", pic: "YUDI", target: "26 Jan 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-05", name: "ALTERNATIF TAKEAWAY BAG KECIL DAN BESAR PT POLITAMA (Improvement 1)", category: "Easy", pic: "NAUFAL", target: "27 Jan 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-06", name: "ALTERNATIF TAKEAWAY BAG PT CATUR PILAR SEJAHTERA", category: "Easy", pic: "NAUFAL", target: "06 Feb 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-07", name: "ALTERNATIF PAPERBOWL 600ML - IMPROVEMENT", category: "Easy", pic: "YUDI", target: "19 Feb 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-08", name: "ALTERNATIF PLASTIK ROLL PRIMER SALAD SAUCE 480 PET 12 LLDPE 40 碌   - PT INTIKEMAS", category: "Medium", pic: "NAUFAL", target: "13 Mar 2026", progress: 0.0, status: "Cancel" },
    { id: "IMP26-PACKADD-09", name: "ALTERNATIF PLASTIK ROLL PRIMER SALAD SAUCE 960 PET 12 LLDPE 40 碌 - PT INTIKEMAS", category: "Medium", pic: "NAUFAL", target: "13 Mar 2026", progress: 0.0, status: "Cancel" },
    { id: "IMP26-PACKADD-10", name: "ALTERNATIF PLASTIK ROLL PRIMER SALAD SAUCE 480 PET 12 LLDPE 50 碌   - PT INTIKEMAS", category: "Medium", pic: "NAUFAL", target: "13 Mar 2026", progress: 0.0, status: "Cancel" },
    { id: "IMP26-PACKADD-11", name: "ALTERNATIF PLASTIK ROLL PRIMER SALAD SAUCE 960 PET 12 LLDPE 50 碌 - PT INTIKEMAS", category: "Medium", pic: "NAUFAL", target: "13 Mar 2026", progress: 0.0, status: "Cancel" },
    { id: "IMP26-PACKADD-12", name: "ALTERNATIF PLASTIK SEKUNDER SALAD SAUCE 520 PET 12 LLDPE 40 碌 - PT INTIKEMAS", category: "Medium", pic: "YUDI", target: "13 Mar 2026", progress: 0.0, status: "Cancel" },
    { id: "IMP26-PACKADD-13", name: "ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT PURA BARUTAMA", category: "Medium", pic: "YUDI", target: "06 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-14", name: "ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT PURA BARUTAMA", category: "Medium", pic: "YUDI", target: "06 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-15", name: "ALTERNATIF IMPROVEMENT 1 TAKEAWAY BAG PT CATUR PILAR SEJAHTERA", category: "Easy", pic: "NAUFAL", target: "13 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-16", name: "CONTINGENCY PENGGANTI PLASTIK KLIP ACAR KE CUP 50 ML UNTUK PENYAJIAN ACAR TAKE AWAY", category: "Easy", pic: "YUDI", target: "18 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-17", name: "ALTERNATIF PLASTIK KEMASAN PRIMER ACAR EXISTING PET 12 LLDPE 25 DIMENSI 24 X 30 CM - PT INTIKEMAS", category: "Medium", pic: "YUDI", target: "10 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-18", name: "ALTERNATIF PLASTIK KEMASAN PRIMER ACAR VAKUM PET 12 LLDPE 60 DIMENSI 23 X 34 CM - PT INTI KEMAS", category: "Medium", pic: "YUDI", target: "10 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-19", name: "TRIAL CONTINGENCY CUP 50 ML UTK PENYAJIAN TA PLASTIK KLIP ACAR  (PRODUK SELAIN ACAR)", category: "Easy", pic: "NAUFAL", target: "07 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-20", name: "OUTER BOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN", category: "Easy", pic: "NAUFAL", target: "13 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-21", name: "PLASTIK TAKE AWAY BAG   a. SMALL b. MEDIUM  c. LARGE", category: "Easy", pic: "NAUFAL", target: "22 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-22", name: "ALTERNATIF IMPROVEMENT 2 TAKEAWAY BAG SIZE M PT CATUR PILAR SEJAHTERA", category: "Easy", pic: "NAUFAL", target: "28 Apr 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-23", name: "IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN", category: "Easy", pic: "NAUFAL", target: "29 May 2026", progress: 57.14, status: "Cancel" },
    { id: "IMP26-PACKADD-24", name: "ALTERNATIF LUNCH BOX VALUE MATERIAL PP+OXIUM ADDITIVE", category: "Easy", pic: "YUDI", target: "05 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-25", name: "ALTERNATIF LUNCH BOX PREMIUM MATERIAL PP+OXIUM ADDITIVE", category: "Easy", pic: "YUDI", target: "05 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-26", name: "ALTERNATIF SUMPIT EXISTING PT KARUNIA", category: "Easy", pic: "YUDI", target: "02 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-PACKADD-27", name: "IMPROVEMENT OUTERBOX PREMIUM - WATERBASE & LAMINASI GLOSSY 1/2 BAGIAN", category: "Easy", pic: "NAUFAL", target: "23 Jun 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-NUTFACTS-01", name: "PERHITUNGAN NUTRITION FACTS ALL MENU BEVERAGE - DATA NUTRI GRADE", category: "Heavy", pic: "MELIA", target: "31 Mar 2026", progress: 100.0, status: "Closed" },
    { id: "IMP26-NUTFACTS-02", name: "LANJUTAN - PERHITUNGAN NUTRITION FACTS MENU BEVERAGE", category: "Heavy", pic: "MELIA", target: "29 May 2026", progress: 100.0, status: "Closed" }
];

const months = { "Jan": "01", "Feb": "02", "Mar": "03", "Apr": "04", "May": "05", "Jun": "06", "Jul": "07", "Aug": "08", "Sep": "09", "Oct": "10", "Nov": "11", "Dec": "12" };

const parseDate = (dStr) => {
  const parts = dStr.split(" ");
  return `${parts[2]}-${months[parts[1]]}-${parts[0].padStart(2, '0')}`;
};

const mapStatus = (status) => {
    if (status === "Closed") return "Completed";
    if (status === "On Going") return "On-Going";
    if (status === "Cancel") return "Hold/Cancel";
    return status;
}

const mapSection = (id) => {
    if (id.includes('IMP')) return 'IMP';
    if (id.includes('PACK')) return 'RTL'; // No packaging section in types, assuming RTL/IMP
    return 'All';
}

const mapped = raw.map(r => {
    const stepsCount = Math.round(r.progress / 100 * 14);
    const steps = Array(14).fill(false);
    for (let i = 0; i < stepsCount; i++) steps[i] = true;
    
    return {
        id: r.id,
        kodeProject: r.id,
        namaProject: r.name,
        section: "IMP", // all seem to start with IMP26
        kategori: r.category,
        requestBy: "Management",
        pic: r.pic,
        targetPenyelesaian: parseDate(r.target),
        progress: r.progress,
        status: mapStatus(r.status),
        delayDays: 0, // mock delay
        notes: "",
        steps: steps
    };
});

const fs = require('fs');
fs.writeFileSync('src/data.ts', `import { Project } from './types';\n\nexport const mockProjects: Project[] = ${JSON.stringify(mapped, null, 2)};`);
