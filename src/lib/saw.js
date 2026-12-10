export const VALID_FASILITAS = [
  'Kasur',
  'Lemari',
  'Meja',
  'WiFi',
  'KM dalam',
  'AC',
  'Dapur bersama',
  'Parkir',
];

export const VALID_KEAMANAN = ['Penjaga', 'CCTV', 'Gerbang', 'Jam malam'];

// Memotong angka menjadi tepat 4 desimal TANPA pembulatan (truncation)
export function potong4Desimal(angka) {
  const num = Number(angka || 0);
  return Math.trunc((num + 1e-12) * 10000) / 10000;
}

// Memformat angka 4 desimal dengan koma (mis. 0,8725) tanpa pembulatan
export function format4Desimal(angka) {
  const terpotong = potong4Desimal(angka);
  return terpotong.toFixed(4).replace('.', ',');
}

function parseDaftarItemRaw(raw) {
  if (Array.isArray(raw)) {
    const bersih = [...new Set(raw.map((item) => String(item || '').trim()).filter(Boolean))];
    return bersih.length > 0 ? bersih : null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const bersih = [...new Set(parsed.map((item) => String(item || '').trim()).filter(Boolean))];
        return bersih.length > 0 ? bersih : null;
      }
    } catch {
      const bersih = [
        ...new Set(
          raw
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
        ),
      ];
      return bersih.length > 0 ? bersih : null;
    }
  }
  return null;
}

function parseJsonObj(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

// Mengambil daftar rincian aktif untuk kriteria berbasis item (C4, C5, maupun C6+)
export function ambilDaftarItemKriteria(kriteriaObj) {
  if (!kriteriaObj) return null;
  const kode = String(kriteriaObj.kode || '').trim().toUpperCase();
  const nama = String(kriteriaObj.nama || kriteriaObj.nama_kriteria || '');

  const dariItem = parseDaftarItemRaw(kriteriaObj.daftar_item);
  if (dariItem) return dariItem;

  if (kode === 'C4' || /fasilitas/i.test(nama)) {
    const dariFas = parseDaftarItemRaw(kriteriaObj.daftar_fasilitas);
    if (dariFas) return dariFas;
    return VALID_FASILITAS;
  }

  if (kode === 'C5' || /aman|keamanan/i.test(nama)) {
    return VALID_KEAMANAN;
  }

  return null;
}

function hitungItemAktif(checklist, daftarValid) {
  if (!Array.isArray(checklist)) return 0;
  const master = Array.isArray(daftarValid) && daftarValid.length > 0 ? daftarValid : null;
  if (!master) {
    return [...new Set(checklist.map((i) => String(i || '').trim()).filter(Boolean))].length;
  }
  const validLower = new Set(master.map((i) => String(i).trim().toLowerCase()));
  const unik = new Set(
    checklist
      .map((i) => String(i || '').trim().toLowerCase())
      .filter((i) => i && validLower.has(i))
  );
  return unik.size;
}

export function hitungSkorFasilitas(checklist, daftarItem = null) {
  const master = Array.isArray(daftarItem) && daftarItem.length > 0 ? daftarItem : VALID_FASILITAS;
  return hitungItemAktif(checklist, master);
}

export function hitungSkorKeamanan(checklist, daftarItem = null) {
  const master = Array.isArray(daftarItem) && daftarItem.length > 0 ? daftarItem : VALID_KEAMANAN;
  return hitungItemAktif(checklist, master);
}

// Konversi jumlah item terpilih ke rating kecocokan skala 1–5 (Tabel 4 & Tabel 5 Jurnal + dinamis)
export function konversiJumlahItemKeSkala(jumlahDipilih, totalItem) {
  const count = Math.max(0, Number(jumlahDipilih || 0));
  const total = Math.max(1, Number(totalItem || 1));

  // Sesuai Tabel 4 Jurnal untuk Fasilitas (8 indikator)
  if (total === 8) {
    if (count <= 2) return 1;
    if (count === 3) return 2;
    if (count === 4) return 3;
    if (count <= 6) return 4;
    return 5;
  }

  // Sesuai Tabel 5 Jurnal untuk Keamanan (4 indikator)
  if (total === 4) {
    if (count === 0) return 1;
    if (count === 1) return 2;
    if (count === 2) return 3;
    if (count === 3) return 4;
    return 5;
  }

  // Skala proporsional 1–5 apabila total rincian diubah admin (mis. 5, 6, 7, 9, dst.)
  if (count === 0) return 1;
  const terukur = Math.min(count, total);
  return Math.min(5, Math.max(1, Math.round(1 + (terukur / total) * 4)));
}

// Konversi nilai mentah alternatif ke Rating Kecocokan skala 1–5 sesuai Tabel 1–5 Jurnal
export function konversiKeSkalaKepentingan(kode, nilaiMentah, jumlahTotalItem = null) {
  const k = String(kode || '').trim().toUpperCase();
  const val = Number(nilaiMentah || 0);

  // Tabel 1: Kriteria Harga (C1 - Cost)
  if (k === 'C1') {
    if (val < 600000) return 1;
    if (val < 800000) return 2;
    if (val < 1000000) return 3;
    if (val < 1200000) return 4;
    return 5;
  }

  // Tabel 2: Kriteria Jarak ke Kampus (C2 - Cost)
  if (k === 'C2') {
    if (val <= 300) return 1;
    if (val <= 400) return 2;
    if (val <= 500) return 3;
    if (val <= 600) return 4;
    return 5;
  }

  // Tabel 3: Kriteria Kebersihan Lingkungan (C3 - Benefit, sudah skala 1–5)
  if (k === 'C3') {
    return Math.min(5, Math.max(1, val || 1));
  }

  // Tabel 4: Kriteria Fasilitas (C4 - Benefit)
  if (k === 'C4') {
    const total = jumlahTotalItem || VALID_FASILITAS.length;
    return konversiJumlahItemKeSkala(val, total);
  }

  // Tabel 5: Kriteria Keamanan (C5 - Benefit)
  if (k === 'C5') {
    const total = jumlahTotalItem || VALID_KEAMANAN.length;
    return konversiJumlahItemKeSkala(val, total);
  }

  // Kriteria tambahan (C6+): jika berbasis daftar item, konversi ke skala 1–5
  if (jumlahTotalItem && jumlahTotalItem > 0) {
    return konversiJumlahItemKeSkala(val, jumlahTotalItem);
  }

  return val;
}

// Mengambil data mentah sebelum dikonversi (mis. harga Rupiah, jarak meter, jumlah item 0..N)
export function ambilNilaiMentahAlternatif(kost, kode, kriteriaObj = null) {
  const k = String(kode || '').trim().toUpperCase();
  if (k === 'C1') return Number(kost?.harga_bulanan || 0);
  if (k === 'C2') return Number(kost?.jarak_meter || 0);
  if (k === 'C3') return Number(kost?.skor_kebersihan || 0);

  if (k === 'C4') {
    const master = ambilDaftarItemKriteria(kriteriaObj) || VALID_FASILITAS;
    return hitungSkorFasilitas(kost?.checklist_fasilitas, master);
  }

  if (k === 'C5') {
    const master = ambilDaftarItemKriteria(kriteriaObj) || VALID_KEAMANAN;
    return hitungSkorKeamanan(kost?.checklist_keamanan, master);
  }

  // Kriteria tambahan (C6+)
  const daftarItemTambahan = ambilDaftarItemKriteria(kriteriaObj);
  if (daftarItemTambahan && daftarItemTambahan.length > 0) {
    const itemMap = parseJsonObj(kost?.item_kriteria);
    const dipilih = itemMap[k] ?? itemMap[kode] ?? [];
    return hitungItemAktif(dipilih, daftarItemTambahan);
  }

  const nilaiMap = parseJsonObj(kost?.nilai_kriteria);
  return Number(nilaiMap[k] ?? nilaiMap[kode] ?? 0);
}

// Mengambil nilai Rating Kecocokan (Matriks Keputusan X, skala 1–5) sesuai Jurnal
export function ambilNilaiAlternatif(kost, kode, kriteriaObj = null) {
  const k = String(kode || '').trim().toUpperCase();
  const mentah = ambilNilaiMentahAlternatif(kost, k, kriteriaObj);

  if (k === 'C4') {
    const master = ambilDaftarItemKriteria(kriteriaObj) || VALID_FASILITAS;
    return konversiKeSkalaKepentingan('C4', mentah, master.length);
  }
  if (k === 'C5') {
    const master = ambilDaftarItemKriteria(kriteriaObj) || VALID_KEAMANAN;
    return konversiKeSkalaKepentingan('C5', mentah, master.length);
  }

  const daftarItemTambahan = ambilDaftarItemKriteria(kriteriaObj);
  if (daftarItemTambahan && daftarItemTambahan.length > 0) {
    return konversiKeSkalaKepentingan(k, mentah, daftarItemTambahan.length);
  }

  return konversiKeSkalaKepentingan(k, mentah, null);
}

export function hitungSAW(alternatifList, kriteriaList = [], bobotUser = {}) {
  if (!alternatifList || alternatifList.length === 0) return [];

  const daftarKriteria =
    Array.isArray(kriteriaList) && kriteriaList.length > 0
      ? kriteriaList
      : [
          { kode: 'C1', atribut: 'cost' },
          { kode: 'C2', atribut: 'cost' },
          { kode: 'C3', atribut: 'benefit' },
          { kode: 'C4', atribut: 'benefit' },
          { kode: 'C5', atribut: 'benefit' },
        ];

  const dataMentah = alternatifList.map((k) => {
    const nilai = {};
    const nilaiMentah = {};
    daftarKriteria.forEach((c) => {
      const kode = String(c.kode || '').trim().toUpperCase();
      nilaiMentah[kode] = ambilNilaiMentahAlternatif(k, kode, c);
      nilai[kode] = ambilNilaiAlternatif(k, kode, c);
    });
    return {
      ...k,
      nilai,
      nilai_mentah: nilaiMentah,
    };
  });

  // Hitung nilai acuan pembagi (Min xij untuk Cost, Max xij untuk Benefit)
  const pembagi = {};
  daftarKriteria.forEach((c) => {
    const kode = String(c.kode || '').trim().toUpperCase();
    const attrRaw = String(c.atribut || c.jenis || c.tipe || '').toLowerCase();
    const isCost = attrRaw ? attrRaw === 'cost' : kode === 'C1' || kode === 'C2';

    const semuaNilai = dataMentah.map((d) => Number(d.nilai[kode] || 0));
    if (isCost) {
      const positif = semuaNilai.filter((v) => v > 0);
      pembagi[kode] = {
        isCost: true,
        ref: positif.length > 0 ? Math.min(...positif) : 1,
      };
    } else {
      pembagi[kode] = {
        isCost: false,
        ref: semuaNilai.length > 0 ? Math.max(...semuaNilai) || 1 : 1,
      };
    }
  });

  const hasil = dataMentah.map((d) => {
    const r = {};
    let skorMentah = 0;

    daftarKriteria.forEach((c) => {
      const kode = String(c.kode || '').trim().toUpperCase();
      const val = Number(d.nilai[kode] || 0);
      const { isCost, ref } = pembagi[kode];

      const norm = isCost
        ? val > 0
          ? potong4Desimal(ref / val)
          : 0
        : ref > 0
        ? potong4Desimal(val / ref)
        : 0;

      r[kode] = norm;

      const bobot = Number(bobotUser?.[kode] ?? bobotUser?.[c.kode] ?? 0);
      skorMentah += norm * bobot;
    });

    const skorAkhir = potong4Desimal(skorMentah);

    return {
      ...d,
      normalisasi: r,
      skor_akhir: skorAkhir,
    };
  });

  return hasil.sort((a, b) => b.skor_akhir - a.skor_akhir);
}