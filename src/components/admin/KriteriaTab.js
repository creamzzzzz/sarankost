'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';

const DEFAULT_SATUAN = {
  C1: 'Rupiah',
  C2: 'meter',
  C3: 'skor 1–5',
  C4: 'skor 0–8',
  C5: 'skor 0–4',
};

const DEFAULT_FASILITAS = [
  'Kasur',
  'Lemari',
  'Meja',
  'WiFi',
  'KM dalam',
  'AC',
  'Dapur bersama',
  'Parkir',
];

const DEFAULT_KEAMANAN = ['Penjaga', 'CCTV', 'Gerbang', 'Jam malam'];

const STORAGE_FASILITAS_KEY = 'pilihkost_daftar_fasilitas_v1';
const STORAGE_ITEM_MAP_KEY = 'pilihkost_daftar_item_kriteria_v1';

function parseDaftarItem(raw) {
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

function isKriteriaFasilitasBawaan(k) {
  const kode = String(k?.kode || '').trim().toUpperCase();
  const nama = String(k?.nama || k?.nama_kriteria || '').trim();
  return kode === 'C4' || /^fasilitas$/i.test(nama);
}

function isKriteriaKeamananBawaan(k) {
  const kode = String(k?.kode || '').trim().toUpperCase();
  const nama = String(k?.nama || k?.nama_kriteria || '').trim();
  return kode === 'C5' || /^keamanan$/i.test(nama);
}

function ambilDaftarItemKriteria(k, localMap = {}) {
  if (!k) return null;

  // 1. Cek kolom baru daftar_item dari database
  const dariDbItem = parseDaftarItem(k.daftar_item);
  if (dariDbItem) return dariDbItem;

  // 2. Kompatibilitas kolom lama daftar_fasilitas untuk C4
  if (isKriteriaFasilitasBawaan(k)) {
    const dariDbFas = parseDaftarItem(k.daftar_fasilitas);
    if (dariDbFas) return dariDbFas;
  }

  // 3. Cek fallback localStorage jika kolom DB belum dibuat
  const kodeKey = String(k.kode || k.id || '').trim().toUpperCase();
  if (kodeKey && Array.isArray(localMap[kodeKey]) && localMap[kodeKey].length > 0) {
    return localMap[kodeKey];
  }

  // 4. Default bawaan untuk C4 (Fasilitas) & C5 (Keamanan)
  if (isKriteriaFasilitasBawaan(k)) return DEFAULT_FASILITAS;
  if (isKriteriaKeamananBawaan(k)) return DEFAULT_KEAMANAN;

  return null;
}

function generateKodeKriteriaBerikutnya(listKriteria, namaBaru = '') {
  const usedCodes = new Set(
    (listKriteria || []).map((item) => String(item.kode || '').trim().toUpperCase())
  );
  const lower = String(namaBaru || '').toLowerCase();

  if (!usedCodes.has('C1') && /harga|biaya|tarif|sewa/.test(lower)) return 'C1';
  if (!usedCodes.has('C2') && /jarak|dekat|lokasi/.test(lower)) return 'C2';
  if (!usedCodes.has('C3') && /bersih|kebersihan/.test(lower)) return 'C3';
  if (!usedCodes.has('C4') && /fasilitas/.test(lower)) return 'C4';
  if (!usedCodes.has('C5') && /keamanan/.test(lower)) return 'C5';

  if (!listKriteria || listKriteria.length === 0) return 'C1';
  const maxNum = listKriteria.reduce((max, item) => {
    const num = parseInt(String(item.kode || '').replace(/\D/g, ''), 10);
    return !isNaN(num) && num > max ? num : max;
  }, 0);
  const nextNum = Math.max(5, maxNum) + 1;
  return `C${nextNum}`;
}

export default function KriteriaTab({ kriteria = [], onRefresh }) {
  const [editingId, setEditingId] = useState(null);
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('Benefit');
  const [berbasisItem, setBerbasisItem] = useState(false);
  const [itemAwalBaru, setItemAwalBaru] = useState('');
  const [satuan, setSatuan] = useState('');
  const [saving, setSaving] = useState(false);

  // Fallback peta item lokal jika kolom daftar_item belum dijalankan di Supabase
  const [localItemMap, setLocalItemMap] = useState({});
  const [selectedKodeKelola, setSelectedKodeKelola] = useState('');
  const [namaItemBaru, setNamaItemBaru] = useState('');
  const [editingItemIndex, setEditingItemIndex] = useState(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [itemNotif, setItemNotif] = useState('');

  const pengelolaBoxRef = useRef(null);

  useEffect(() => {
    try {
      const savedMapRaw = window.localStorage.getItem(STORAGE_ITEM_MAP_KEY);
      const parsedMap = savedMapRaw ? JSON.parse(savedMapRaw) : {};
      const savedFasRaw = window.localStorage.getItem(STORAGE_FASILITAS_KEY);
      const parsedFas = parseDaftarItem(savedFasRaw);
      if (parsedFas && !parsedMap.C4) {
        parsedMap.C4 = parsedFas;
      }
      setLocalItemMap(parsedMap && typeof parsedMap === 'object' ? parsedMap : {});
    } catch {
      setLocalItemMap({});
    }
  }, []);

  // Daftar semua kriteria yang memakai daftar rincian/item (mis. C4, C5, C6+)
  const kriteriaBerbasisItemList = useMemo(() => {
    return (kriteria || [])
      .map((k, idx) => {
        const items = ambilDaftarItemKriteria(k, localItemMap);
        if (!items) return null;
        return {
          ...k,
          displayKode: `C${idx + 1}`,
          items,
        };
      })
      .filter(Boolean);
  }, [kriteria, localItemMap]);

  // Sinkronkan tab kriteria yang sedang aktif di kotak pengelola bawah
  useEffect(() => {
    if (kriteriaBerbasisItemList.length === 0) {
      setSelectedKodeKelola('');
      return;
    }
    const masihAda = kriteriaBerbasisItemList.some(
      (k) => String(k.kode) === String(selectedKodeKelola)
    );
    if (!masihAda) {
      setSelectedKodeKelola(String(kriteriaBerbasisItemList[0].kode));
    }
  }, [kriteriaBerbasisItemList, selectedKodeKelola]);

  const kriteriaAktifKelola = useMemo(
    () =>
      kriteriaBerbasisItemList.find(
        (k) => String(k.kode) === String(selectedKodeKelola)
      ) ||
      kriteriaBerbasisItemList[0] ||
      null,
    [kriteriaBerbasisItemList, selectedKodeKelola]
  );

  const daftarItemAktif = kriteriaAktifKelola?.items || [];

  const simpanKeLocalMap = (kodeKey, nextList) => {
    try {
      const updatedMap = { ...localItemMap, [kodeKey]: nextList };
      setLocalItemMap(updatedMap);
      window.localStorage.setItem(STORAGE_ITEM_MAP_KEY, JSON.stringify(updatedMap));
      if (kodeKey === 'C4') {
        window.localStorage.setItem(STORAGE_FASILITAS_KEY, JSON.stringify(nextList));
      }
    } catch {
      // abaikan jika storage tidak tersedia
    }
  };

  const simpanDaftarItemKriteria = async (
    targetKriteria,
    nextList,
    pesanSukses = 'Daftar rincian diperbarui.'
  ) => {
    if (!targetKriteria) return;
    const bersih = [
      ...new Set((nextList || []).map((item) => String(item || '').trim()).filter(Boolean)),
    ];
    if (bersih.length === 0) {
      alert('Minimal harus ada 1 rincian aktif.');
      return;
    }

    const kodeKey = String(targetKriteria.kode || targetKriteria.id || '')
      .trim()
      .toUpperCase();
    const namaKriteria = targetKriteria.nama || targetKriteria.nama_kriteria || kodeKey;

    setSavingItem(true);
    setItemNotif('');
    simpanKeLocalMap(kodeKey, bersih);

    const updatePayload = {
      daftar_item: bersih,
      satuan: `skor 0–${bersih.length}`,
    };
    if (isKriteriaFasilitasBawaan(targetKriteria)) {
      updatePayload.daftar_fasilitas = bersih;
    }

    let missingCol = false;
    if (targetKriteria.id) {
      const { error } = await supabase
        .from('kriteria')
        .update(updatePayload)
        .eq('id', targetKriteria.id);

      if (error) {
        const msg = String(error.message || '').toLowerCase();
        if (msg.includes('daftar_item') || msg.includes('daftar_fasilitas')) {
          missingCol = true;
        } else {
          alert('Gagal menyimpan rincian ke Supabase: ' + error.message);
        }
      }
    }

    setSavingItem(false);

    if (missingCol) {
      setItemNotif(
        `${pesanSukses} (Tersimpan di browser; jalankan SQL Langkah 1 di Supabase agar kolom daftar_item tersimpan permanen di database.)`
      );
    } else {
      setItemNotif(
        `${pesanSukses} Total rincian ${namaKriteria} sekarang: ${bersih.length} item (skor 0–${bersih.length}).`
      );
    }

    if (typeof onRefresh === 'function') {
      onRefresh();
    }
  };

  const handleTambahItem = async (e) => {
    e.preventDefault();
    if (!kriteriaAktifKelola) return;
    const kandidat = namaItemBaru.trim();
    if (!kandidat) return;

    const sudahAda = daftarItemAktif.some(
      (item) => item.toLowerCase() === kandidat.toLowerCase()
    );
    if (sudahAda) {
      alert('Nama rincian tersebut sudah ada dalam daftar.');
      return;
    }

    const next = [...daftarItemAktif, kandidat];
    setNamaItemBaru('');
    await simpanDaftarItemKriteria(
      kriteriaAktifKelola,
      next,
      `Rincian "${kandidat}" ditambahkan ke ${kriteriaAktifKelola.nama}.`
    );
  };

  const handleMulaiEditItem = (idx) => {
    setEditingItemIndex(idx);
    setEditingItemText(daftarItemAktif[idx] || '');
  };

  const handleSimpanEditItem = async (idx) => {
    if (!kriteriaAktifKelola) return;
    const kandidat = editingItemText.trim();
    if (!kandidat) {
      alert('Nama rincian tidak boleh kosong.');
      return;
    }

    const duplikat = daftarItemAktif.some(
      (item, i) => i !== idx && item.toLowerCase() === kandidat.toLowerCase()
    );
    if (duplikat) {
      alert('Nama rincian tersebut sudah digunakan.');
      return;
    }

    const next = daftarItemAktif.map((item, i) => (i === idx ? kandidat : item));
    setEditingItemIndex(null);
    setEditingItemText('');
    await simpanDaftarItemKriteria(
      kriteriaAktifKelola,
      next,
      `Rincian diubah menjadi "${kandidat}".`
    );
  };

  const handleHapusItem = async (idx) => {
    if (!kriteriaAktifKelola) return;
    if (daftarItemAktif.length <= 1) {
      alert('Minimal harus tersisa 1 rincian pada kriteria ini.');
      return;
    }
    const target = daftarItemAktif[idx];
    if (!confirm(`Hapus rincian "${target}" dari ${kriteriaAktifKelola.nama}?`)) return;
    const next = daftarItemAktif.filter((_, i) => i !== idx);
    if (editingItemIndex === idx) {
      setEditingItemIndex(null);
      setEditingItemText('');
    }
    await simpanDaftarItemKriteria(
      kriteriaAktifKelola,
      next,
      `Rincian "${target}" dihapus.`
    );
  };

  const handlePilihKelolaRincian = (k) => {
    setSelectedKodeKelola(String(k.kode));
    setEditingItemIndex(null);
    setEditingItemText('');
    setNamaItemBaru('');
    setItemNotif('');
    if (pengelolaBoxRef.current) {
      pengelolaBoxRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleUbah = (k) => {
    setEditingId(k.id);
    setNama(k.nama || k.nama_kriteria || '');
    const attr = (k.atribut || k.jenis || 'benefit').toLowerCase();
    setJenis(attr === 'cost' ? 'Cost' : 'Benefit');

    const existingItems = ambilDaftarItemKriteria(k, localItemMap);
    if (existingItems && existingItems.length > 0) {
      setBerbasisItem(true);
      setSatuan(`skor 0–${existingItems.length}`);
    } else {
      setBerbasisItem(false);
      setSatuan(k.satuan || DEFAULT_SATUAN[k.kode] || '');
    }
    setItemAwalBaru('');
  };

  const resetForm = () => {
    setEditingId(null);
    setNama('');
    setJenis('Benefit');
    setBerbasisItem(false);
    setItemAwalBaru('');
    setSatuan('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nama.trim()) return;

    if (!editingId && berbasisItem && !itemAwalBaru.trim()) {
      alert('Masukkan minimal 1 rincian pertama untuk kriteria ini.');
      return;
    }

    if (!berbasisItem && !satuan.trim()) {
      alert('Masukkan cara ukur atau satuan untuk kriteria angka (mis. Rupiah, meter, skor 1–5).');
      return;
    }

    setSaving(true);

    const existingCrit = editingId
      ? (kriteria || []).find((item) => item.id === editingId)
      : null;
    const existingItems = existingCrit
      ? ambilDaftarItemKriteria(existingCrit, localItemMap)
      : null;

    let daftarItemFinal = null;
    let satuanFinal = satuan.trim() || null;

    if (berbasisItem) {
      if (editingId) {
        daftarItemFinal =
          existingItems && existingItems.length > 0
            ? existingItems
            : [itemAwalBaru.trim() || 'Pilihan 1'];
      } else {
        daftarItemFinal = [itemAwalBaru.trim()];
      }
      satuanFinal = `skor 0–${daftarItemFinal.length}`;
    } else {
      daftarItemFinal = null;
    }

    const basePayload = {
      nama: nama.trim(),
      atribut: jenis.toLowerCase(),
    };
    const fullPayload = {
      ...basePayload,
      satuan: satuanFinal,
      daftar_item: daftarItemFinal,
    };

    let errorResult = null;
    let missingCol = false;

    if (editingId) {
      let { error } = await supabase
        .from('kriteria')
        .update(fullPayload)
        .eq('id', editingId);

      if (
        error &&
        (error.message?.toLowerCase().includes('daftar_item') ||
          error.message?.toLowerCase().includes('satuan'))
      ) {
        missingCol = true;
        const retry = await supabase
          .from('kriteria')
          .update(basePayload)
          .eq('id', editingId);
        error = retry.error;
      }

      errorResult = error;
      if (errorResult) {
        alert('Gagal mengubah kriteria: ' + errorResult.message);
      } else if (existingCrit) {
        const kodeKey = String(existingCrit.kode || '').trim().toUpperCase();
        if (berbasisItem && daftarItemFinal) {
          simpanKeLocalMap(kodeKey, daftarItemFinal);
          setSelectedKodeKelola(kodeKey);
        } else {
          const updatedMap = { ...localItemMap };
          delete updatedMap[kodeKey];
          setLocalItemMap(updatedMap);
          try {
            window.localStorage.setItem(STORAGE_ITEM_MAP_KEY, JSON.stringify(updatedMap));
          } catch {
            // abaikan
          }
        }
      }
    } else {
      const kodeBaru = generateKodeKriteriaBerikutnya(kriteria, nama.trim());
      const insertBase = {
        kode: kodeBaru,
        bobot_default: 0,
        ...basePayload,
      };
      const insertFull = {
        ...insertBase,
        satuan: satuanFinal,
        daftar_item: daftarItemFinal,
      };

      let { error } = await supabase.from('kriteria').insert([insertFull]);

      if (
        error &&
        (error.message?.toLowerCase().includes('daftar_item') ||
          error.message?.toLowerCase().includes('satuan'))
      ) {
        missingCol = true;
        const retry = await supabase.from('kriteria').insert([insertBase]);
        error = retry.error;
      }

      errorResult = error;
      if (errorResult) {
        alert('Gagal menambah kriteria: ' + errorResult.message);
      } else if (berbasisItem && daftarItemFinal) {
        simpanKeLocalMap(kodeBaru, daftarItemFinal);
        setSelectedKodeKelola(kodeBaru);
      }
    }

    setSaving(false);

    if (!errorResult) {
      if (missingCol) {
        alert(
          'Kriteria tersimpan, tetapi kolom "daftar_item" belum ada di Supabase. Jalankan SQL Langkah 1 agar tersimpan permanen di database.'
        );
      }
      resetForm();
      onRefresh();
    }
  };

  const handleHapus = async (k, displayKode) => {
    if (kriteria.length <= 3) {
      alert('Minimal harus tersisa 3 kriteria untuk perhitungan SAW.');
      return;
    }
    if (!confirm(`Hapus kriteria ${displayKode} - ${k.nama || k.kode}?`)) return;
    const { error } = await supabase.from('kriteria').delete().eq('id', k.id);
    if (error) {
      alert('Gagal menghapus: ' + error.message);
    } else {
      const kodeKey = String(k.kode || '').trim().toUpperCase();
      const updatedMap = { ...localItemMap };
      delete updatedMap[kodeKey];
      setLocalItemMap(updatedMap);
      try {
        window.localStorage.setItem(STORAGE_ITEM_MAP_KEY, JSON.stringify(updatedMap));
      } catch {
        // abaikan
      }
      if (editingId === k.id) resetForm();
      onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-[#183626]">Kriteria</h1>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Tabel Daftar Kriteria */}
        <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-4 sm:p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-8">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#183626]">
                <th className="py-2.5 pr-4 pl-0 font-extrabold whitespace-nowrap">Kode</th>
                <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Nama</th>
                <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Jenis</th>
                <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">Satuan</th>
                <th className="py-2.5 pl-3 pr-0 font-extrabold whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
              {kriteria.map((k, index) => {
                const displayKode = `C${index + 1}`;
                const isCost = (k.atribut || k.jenis || '').toLowerCase() === 'cost';
                const daftarItem = ambilDaftarItemKriteria(k, localItemMap);
                const punyaRincian = Boolean(daftarItem && daftarItem.length > 0);
                const satuanTampil = punyaRincian
                  ? `skor 0–${daftarItem.length}`
                  : k.satuan || DEFAULT_SATUAN[k.kode] || '-';

                return (
                  <tr
                    key={k.id}
                    className={editingId === k.id ? 'bg-[#F7D02C]/15' : undefined}
                  >
                    <td className="py-3 pr-4 pl-0 font-extrabold text-[#183626] whitespace-nowrap align-middle">
                      {displayKode}
                    </td>
                    <td className="px-3 py-3 min-w-[160px] font-medium text-[#183626] align-middle">
                      <div className="font-semibold leading-snug">
                        {k.nama || k.nama_kriteria}
                      </div>
                      {punyaRincian && (
                        <span className="mt-0.5 inline-block text-[10px] font-bold text-[#1B5E3A] whitespace-nowrap">
                          {daftarItem.length} rincian item
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap align-middle">
                      <span
                        className={`inline-block rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#183626] ${
                          isCost ? 'bg-[#F7D02C]' : 'bg-[#DCEAD7]'
                        }`}
                      >
                        {isCost ? 'Cost' : 'Benefit'}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap align-middle">
                      {satuanTampil}
                    </td>
                    <td className="py-3 pl-3 pr-0 whitespace-nowrap align-middle">
                      <div className="flex items-center gap-2">
                        {punyaRincian && (
                          <button
                            type="button"
                            onClick={() => handlePilihKelolaRincian(k)}
                            className="rounded-full border border-[#183626] bg-[#DCEAD7] px-3 py-1 text-[11px] font-extrabold text-[#183626] hover:bg-[#F7D02C]"
                          >
                            Rincian
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUbah(k)}
                          className="rounded-full border border-[#183626] bg-white px-3 py-1 text-[11px] font-bold text-[#183626] hover:bg-[#F7D02C]"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHapus(k, displayKode)}
                          className="rounded-full border border-[#183626] bg-white px-3 py-1 text-[11px] font-bold text-[#183626] hover:bg-red-100"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Form Tambah / Ubah Kriteria */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-4"
        >
          <h2 className="text-sm font-extrabold text-[#183626]">
            {editingId ? 'Ubah kriteria' : 'Tambah kriteria'}
          </h2>

          <div className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-extrabold text-[#183626]">Nama kriteria</label>
              <input
                type="text"
                required
                placeholder="mis. Harga per bulan"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">Jenis</label>
              <div className="mt-1.5 flex gap-2">
                {['Benefit', 'Cost'].map((j) => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => setJenis(j)}
                    className={`rounded-full border border-[#183626] px-4 py-1 text-xs font-bold ${
                      jenis === j ? 'bg-[#F7D02C] text-[#183626]' : 'bg-white text-[#183626]'
                    }`}
                  >
                    {j}
                  </button>
                ))}
              </div>
            </div>

            {/* Pilihan apakah kriteria memakai daftar rincian dinamis */}
            <div className="rounded-xl border border-[#183626]/25 bg-[#F6F6EE] p-3">
              <label className="block text-xs font-extrabold text-[#183626]">
                Apakah nilai dihitung dari daftar rincian/item?
              </label>
              <p className="mt-0.5 text-[11px] leading-snug text-[#4A5D52]">
                Pilih <strong>Ya</strong> jika rincian atributnya bisa bertambah/berubah (contoh: Fasilitas, Keamanan).
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBerbasisItem(false);
                    if (/^skor\s*0\s*[-–]\s*\d+$/i.test(satuan)) {
                      setSatuan('');
                    }
                  }}
                  className={`rounded-full border border-[#183626] px-3.5 py-1 text-[11px] font-bold ${
                    !berbasisItem ? 'bg-[#F7D02C] text-[#183626]' : 'bg-white text-[#183626]'
                  }`}
                >
                  Tidak (angka)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBerbasisItem(true);
                    const existingCrit = editingId
                      ? (kriteria || []).find((item) => item.id === editingId)
                      : null;
                    const existingItems = existingCrit
                      ? ambilDaftarItemKriteria(existingCrit, localItemMap)
                      : null;
                    const jumlah = existingItems?.length || 1;
                    setSatuan(`skor 0–${jumlah}`);
                  }}
                  className={`rounded-full border border-[#183626] px-3.5 py-1 text-[11px] font-bold ${
                    berbasisItem ? 'bg-[#F7D02C] text-[#183626]' : 'bg-white text-[#183626]'
                  }`}
                >
                  Ya (daftar rincian)
                </button>
              </div>

              {berbasisItem && !editingId && (
                <div className="mt-2.5">
                  <label className="block text-[11px] font-extrabold text-[#183626]">
                    Rincian pertama
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="mis. Smart door lock, Kantin"
                    value={itemAwalBaru}
                    onChange={(e) => setItemAwalBaru(e.target.value)}
                    className="mt-1 w-full rounded-full border border-[#183626] bg-white px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">
                Cara ukur atau satuan
              </label>
              {berbasisItem ? (
                <p className="mt-1 text-xs font-semibold text-[#1B5E3A]">
                  Otomatis menyesuaikan total item di kotak daftar rincian bawah ({satuan || 'skor 0–1'}).
                </p>
              ) : (
                <input
                  type="text"
                  required
                  placeholder="mis. Rupiah, meter, skor 1–5"
                  value={satuan}
                  onChange={(e) => setSatuan(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#183626] bg-white px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-full border-2 border-[#183626] bg-[#1B5E3A] py-2 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : editingId ? 'Simpan perubahan' : 'Tambah kriteria'}
            </button>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="w-full rounded-full border border-[#183626] bg-white py-1.5 text-xs font-bold text-[#183626]"
              >
                Batal ubah
              </button>
            )}
          </div>

          <p className="mt-3 text-[11px] text-[#5C6F64]">Minimal 3 kriteria.</p>
        </form>
      </div>

      {/* Kotak Bawah: Pengelola Daftar Rincian untuk Semua Kriteria Berbasis Item */}
      {kriteriaAktifKelola && (
        <div
          ref={pengelolaBoxRef}
          className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]"
        >
          {/* Tab Pemilih Kriteria Berbasis Rincian (mis. C4 Fasilitas, C5 Keamanan, C6+) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold text-[#4A5D52]">Pilih kriteria:</span>
              {kriteriaBerbasisItemList.map((k) => {
                const aktif = String(k.kode) === String(kriteriaAktifKelola.kode);
                return (
                  <button
                    key={k.id || k.kode}
                    type="button"
                    onClick={() => handlePilihKelolaRincian(k)}
                    className={`rounded-full border border-[#183626] px-3.5 py-1 text-xs font-extrabold transition ${
                      aktif
                        ? 'bg-[#F7D02C] text-[#183626] shadow-[0_2px_0_#183626]'
                        : 'bg-[#F6F6EE] text-[#183626] hover:bg-[#DCEAD7]'
                    }`}
                  >
                    {k.displayKode} · {k.nama || k.nama_kriteria} ({k.items.length})
                  </button>
                );
              })}
            </div>

            <span className="rounded-full border border-[#183626] bg-[#DCEAD7] px-3.5 py-1 text-xs font-extrabold text-[#183626]">
              Skor maksimal: {daftarItemAktif.length} ({kriteriaAktifKelola.displayKode})
            </span>
          </div>

          <div className="mt-3.5">
            <h2 className="text-sm font-extrabold text-[#183626]">
              Daftar rincian {kriteriaAktifKelola.nama || kriteriaAktifKelola.nama_kriteria} (tambah, ubah, atau hapus)
            </h2>
            <p className="mt-0.5 text-xs text-[#4A5D52]">
              Total skor maksimal kriteria {kriteriaAktifKelola.displayKode} otomatis mengikuti jumlah rincian aktif ({daftarItemAktif.length} item → skor 0–{daftarItemAktif.length}).
            </p>
          </div>

          {itemNotif && (
            <div className="mt-3 rounded-xl border border-[#183626] bg-[#DCEAD7] px-3.5 py-2 text-xs font-bold text-[#183626]">
              {itemNotif}
            </div>
          )}

          <form onSubmit={handleTambahItem} className="mt-4 flex flex-wrap gap-2">
            <input
              type="text"
              placeholder={`Tambah rincian baru untuk ${kriteriaAktifKelola.nama} (mis. Smart door lock, Kantin)`}
              value={namaItemBaru}
              onChange={(e) => setNamaItemBaru(e.target.value)}
              className="min-w-[220px] flex-1 rounded-full border border-[#183626] px-4 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
            />
            <button
              type="submit"
              disabled={savingItem}
              className="rounded-full border-2 border-[#183626] bg-[#1B5E3A] px-5 py-1.5 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-60"
            >
              {savingItem ? 'Menyimpan...' : '+ Tambah rincian'}
            </button>
          </form>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {daftarItemAktif.map((item, idx) => {
              const sedangDiubah = editingItemIndex === idx;
              return (
                <div
                  key={`${kriteriaAktifKelola.kode}-${item}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#183626] bg-[#F6F6EE] px-3.5 py-2 text-xs"
                >
                  {sedangDiubah ? (
                    <div className="flex flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        value={editingItemText}
                        onChange={(e) => setEditingItemText(e.target.value)}
                        className="w-full rounded-full border border-[#183626] bg-white px-2.5 py-1 text-xs font-semibold text-[#183626]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSimpanEditItem(idx)}
                        className="rounded-full border border-[#183626] bg-[#F7D02C] px-2.5 py-1 text-[11px] font-extrabold text-[#183626]"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItemIndex(null);
                          setEditingItemText('');
                        }}
                        className="rounded-full border border-[#183626] bg-white px-2 py-1 text-[11px] font-bold text-[#183626]"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="truncate font-bold text-[#183626]">{item}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMulaiEditItem(idx)}
                          className="rounded-full border border-[#183626] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#183626] hover:bg-[#F7D02C]"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHapusItem(idx)}
                          className="rounded-full border border-[#183626] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#183626] hover:bg-red-100"
                        >
                          Hapus
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
        <h3 className="text-sm font-extrabold text-[#183626]">Bobot tidak diatur di sini</h3>
        <p className="mt-1 text-xs text-[#4A5D52]">
          Setiap pengguna menentukan bobotnya sendiri di halaman Atur prioritas. Kriteria yang ditambah, diubah, atau dihapus di sini otomatis ikut berubah di halaman itu.
        </p>
      </div>
    </div>
  );
}