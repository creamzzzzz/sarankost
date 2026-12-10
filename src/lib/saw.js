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
  // Menambah epsilon kecil (1e-12) mencegah error presisi floating-point biner JS
  return Math.trunc((num + 1e-12) * 10000) / 10000;
}

// Memformat angka 4 desimal dengan koma (mis. 0,8750) tanpa pembulatan
export function format4Desimal(angka) {
  const terpotong = potong4Desimal(angka);
  return terpotong.toFixed(4).replace('.', ',');
}

export function hitungSkorFasilitas(checklist) {
  if (!Array.isArray(checklist)) return 0;
  const valid = [...new Set(checklist)].filter((item) => VALID_FASILITAS.includes(item));
  return valid.length > 0 ? valid.length : Math.min(8, checklist.length);
}

export function hitungSkorKeamanan(checklist) {
  if (!Array.isArray(checklist)) return 0;
  const valid = [...new Set(checklist)].filter((item) => VALID_KEAMANAN.includes(item));
  return valid.length > 0 ? valid.length : Math.min(4, checklist.length);
}

export function ambilNilaiAlternatif(kost, kode) {
  const k = String(kode || '').toUpperCase();
  if (k === 'C1') return Number(kost?.harga_bulanan || 0);
  if (k === 'C2') return Number(kost?.jarak_meter || 0);
  if (k === 'C3') return Number(kost?.skor_kebersihan || 0);
  if (k === 'C4') return hitungSkorFasilitas(kost?.checklist_fasilitas);
  if (k === 'C5') return hitungSkorKeamanan(kost?.checklist_keamanan);
  return Number(kost?.nilai_kriteria?.[k] ?? kost?.nilai_kriteria?.[kode] ?? 0);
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
    daftarKriteria.forEach((c) => {
      const kode = String(c.kode || '').toUpperCase();
      nilai[kode] = ambilNilaiAlternatif(k, kode);
    });
    return {
      ...k,
      nilai,
    };
  });

  // Hitung nilai pembagi (min untuk cost, max untuk benefit) tiap kriteria aktif
  const pembagi = {};
  daftarKriteria.forEach((c) => {
    const kode = String(c.kode || '').toUpperCase();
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
      const kode = String(c.kode || '').toUpperCase();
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