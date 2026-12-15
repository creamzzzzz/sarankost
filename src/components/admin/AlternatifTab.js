'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import IlustrasiKamar from '@/components/IlustrasiKamar';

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

  const dariDbItem = parseDaftarItem(k.daftar_item);
  if (dariDbItem) return dariDbItem;

  if (isKriteriaFasilitasBawaan(k)) {
    const dariDbFas = parseDaftarItem(k.daftar_fasilitas);
    if (dariDbFas) return dariDbFas;
  }

  // Jika kolom daftar_item di database eksplisit null untuk kriteria tambahan (mode angka), jangan pakai cache lama
  const hasDbDaftarItemCol = Object.prototype.hasOwnProperty.call(k, 'daftar_item');
  if (
    hasDbDaftarItemCol &&
    k.daftar_item === null &&
    !isKriteriaFasilitasBawaan(k) &&
    !isKriteriaKeamananBawaan(k)
  ) {
    return null;
  }

  const kodeKey = String(k.kode || k.id || '').trim().toUpperCase();
  if (kodeKey && Array.isArray(localMap[kodeKey]) && localMap[kodeKey].length > 0) {
    return localMap[kodeKey];
  }

  if (isKriteriaFasilitasBawaan(k)) return DEFAULT_FASILITAS;
  if (isKriteriaKeamananBawaan(k)) return DEFAULT_KEAMANAN;

  return null;
}

function normalisasiPilihanAktif(selectedList, masterList) {
  if (!Array.isArray(selectedList) || !Array.isArray(masterList)) return [];
  const lowerMap = new Map(
    masterList.map((item) => [String(item).trim().toLowerCase(), item])
  );
  const hasil = [];
  selectedList.forEach((raw) => {
    const matched = lowerMap.get(String(raw || '').trim().toLowerCase());
    if (matched && !hasil.includes(matched)) {
      hasil.push(matched);
    }
  });
  return hasil;
}

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function normalisasiJenisKost(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'putri') return 'Putri';
  if (val === 'putra') return 'Putra';
  if (val === 'campur' || val === 'putra/campur' || val === 'putra / campur') {
    return 'Campur';
  }
  return 'Putri';
}

function generateKodeBerikutnya(listAlternatif) {
  if (!listAlternatif || listAlternatif.length === 0) return 'A1';
  const maxNum = listAlternatif.reduce((max, item) => {
    const num = parseInt(String(item.kode || '').replace(/\D/g, ''), 10);
    return !isNaN(num) && num > max ? num : max;
  }, 0);
  return `A${maxNum + 1}`;
}

function parseJsonObject(raw) {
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

export default function AlternatifTab({ alternatif = [], kriteria = [], onRefresh }) {
  const fileInputRef = useRef(null);
  const formRef = useRef(null);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notif, setNotif] = useState('');
  const [localItemMap, setLocalItemMap] = useState({});

  const kriteriaSignature = useMemo(
    () =>
      Array.isArray(kriteria)
        ? kriteria.map((k) => `${k?.id ?? ''}:${k?.kode ?? ''}`).join('|')
        : '',
    [kriteria]
  );

  useEffect(() => {
    try {
      const savedMapRaw = window.localStorage.getItem(STORAGE_ITEM_MAP_KEY);
      const parsedMap = savedMapRaw ? JSON.parse(savedMapRaw) : {};
      const savedFasRaw = window.localStorage.getItem(STORAGE_FASILITAS_KEY);
      const parsedFas = parseDaftarItem(savedFasRaw);
      if (parsedFas && !parsedMap.C4) {
        parsedMap.C4 = parsedFas;
      }
      const nextMap =
        parsedMap && typeof parsedMap === 'object' && !Array.isArray(parsedMap)
          ? parsedMap
          : {};
      setLocalItemMap((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextMap) ? prev : nextMap
      );
    } catch {
      setLocalItemMap((prev) => (Object.keys(prev).length === 0 ? prev : {}));
    }
  }, [kriteriaSignature]);

  const hasKriteriaData = kriteria.length > 0;
  const getKriteria = (kode) =>
    kriteria.find((k) => String(k.kode || '').toUpperCase() === kode);

  const kritC1 = getKriteria('C1');
  const kritC2 = getKriteria('C2');
  const kritC3 = getKriteria('C3');
  const kritC4 = getKriteria('C4');
  const kritC5 = getKriteria('C5');

  const showC1 = !hasKriteriaData || Boolean(kritC1);
  const showC2 = !hasKriteriaData || Boolean(kritC2);
  const showC3 = !hasKriteriaData || Boolean(kritC3);
  const showC4 = !hasKriteriaData || Boolean(kritC4);
  const showC5 = !hasKriteriaData || Boolean(kritC5);

  const labelC1 = kritC1?.nama || kritC1?.nama_kriteria || 'Harga per bulan';
  const labelC2 = kritC2?.nama || kritC2?.nama_kriteria || 'Jarak ke kampus';
  const labelC3 = kritC3?.nama || kritC3?.nama_kriteria || 'Kebersihan Lingkungan';
  const labelC4 = kritC4?.nama || kritC4?.nama_kriteria || 'Fasilitas';
  const labelC5 = kritC5?.nama || kritC5?.nama_kriteria || 'Keamanan';

  const daftarItemC4 = useMemo(() => {
    if (!kritC4) return DEFAULT_FASILITAS;
    return ambilDaftarItemKriteria(kritC4, localItemMap) || DEFAULT_FASILITAS;
  }, [kritC4, localItemMap]);

  const daftarItemC5 = useMemo(() => {
    if (!kritC5) return DEFAULT_KEAMANAN;
    return ambilDaftarItemKriteria(kritC5, localItemMap) || DEFAULT_KEAMANAN;
  }, [kritC5, localItemMap]);

  const kriteriaTambahan = useMemo(
    () =>
      kriteria.filter(
        (k) => !['C1', 'C2', 'C3', 'C4', 'C5'].includes(String(k.kode || '').toUpperCase())
      ),
    [kriteria]
  );

  const kriteriaTambahanAngka = useMemo(
    () =>
      kriteriaTambahan.filter((k) => {
        const items = ambilDaftarItemKriteria(k, localItemMap);
        return !items || items.length === 0;
      }),
    [kriteriaTambahan, localItemMap]
  );

  const kriteriaTambahanItem = useMemo(
    () =>
      kriteriaTambahan
        .map((k) => {
          const items = ambilDaftarItemKriteria(k, localItemMap);
          if (!items || items.length === 0) return null;
          return { ...k, items };
        })
        .filter(Boolean),
    [kriteriaTambahan, localItemMap]
  );

  const [namaKost, setNamaKost] = useState('');
  const [hargaInput, setHargaInput] = useState('');
  const [jarakMeter, setJarakMeter] = useState('');
  const [skorKebersihan, setSkorKebersihan] = useState('4.0');
  const [alamat, setAlamat] = useState('');
  const [linkGmaps, setLinkGmaps] = useState('');
  const [tipePenghuni, setTipePenghuni] = useState('Putri');
  const [kontakWa, setKontakWa] = useState('');
  const [fasilitas, setFasilitas] = useState(['Kasur', 'Lemari', 'Meja', 'WiFi']);
  const [keamanan, setKeamanan] = useState(['Penjaga', 'Gerbang']);
  const [nilaiTambahan, setNilaiTambahan] = useState({});
  const [itemTambahan, setItemTambahan] = useState({});
  const [fotoPreviews, setFotoPreviews] = useState([]);

  const resetForm = () => {
    setEditingId(null);
    setNamaKost('');
    setHargaInput('');
    setJarakMeter('');
    setSkorKebersihan('4.0');
    setAlamat('');
    setLinkGmaps('');
    setTipePenghuni('Putri');
    setKontakWa('');
    setFasilitas(
      normalisasiPilihanAktif(['Kasur', 'Lemari', 'Meja', 'WiFi'], daftarItemC4)
    );
    setKeamanan(normalisasiPilihanAktif(['Penjaga', 'Gerbang'], daftarItemC5));
    setNilaiTambahan({});
    setItemTambahan({});
    setFotoPreviews([]);
  };

  const handleUbahClick = (kost) => {
    setEditingId(kost.id);
    setNamaKost(kost.nama_kost || '');
    setHargaInput(
      kost.harga_bulanan !== null && kost.harga_bulanan !== undefined
        ? String(kost.harga_bulanan)
        : ''
    );
    setJarakMeter(
      kost.jarak_meter !== null && kost.jarak_meter !== undefined
        ? String(kost.jarak_meter)
        : ''
    );
    setSkorKebersihan(
      kost.skor_kebersihan !== null && kost.skor_kebersihan !== undefined
        ? String(kost.skor_kebersihan)
        : '4.0'
    );
    setAlamat(kost.alamat || '');
    setLinkGmaps(kost.link_gmaps || '');
    setTipePenghuni(normalisasiJenisKost(kost.jenis_kost));
    setKontakWa(kost.kontak_wa || '');
    setFasilitas(normalisasiPilihanAktif(kost.checklist_fasilitas, daftarItemC4));
    setKeamanan(normalisasiPilihanAktif(kost.checklist_keamanan, daftarItemC5));
    setNilaiTambahan(parseJsonObject(kost.nilai_kriteria));

    const parsedItemKrit = parseJsonObject(kost.item_kriteria);
    const normalizedItemKrit = {};
    kriteriaTambahanItem.forEach((kt) => {
      const kodeUpper = String(kt.kode || '').toUpperCase();
      const rawSelected = parsedItemKrit[kodeUpper] ?? parsedItemKrit[kt.kode] ?? [];
      normalizedItemKrit[kodeUpper] = normalisasiPilihanAktif(rawSelected, kt.items);
    });
    setItemTambahan(normalizedItemKrit);

    setFotoPreviews(
      Array.isArray(kost.foto_urls)
        ? kost.foto_urls
        : kost.foto_url
        ? [kost.foto_url]
        : []
    );
    setNotif('');
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const toggleItem = (list, setList, item) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const toggleItemTambahan = (kodeUpper, item) => {
    setItemTambahan((prev) => {
      const current = Array.isArray(prev[kodeUpper]) ? prev[kodeUpper] : [];
      const next = current.includes(item)
        ? current.filter((i) => i !== item)
        : [...current, item];
      return { ...prev, [kodeUpper]: next };
    });
  };

  const compressImage = (file) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 800;
          const scale = img.width > maxW ? maxW / img.width : 1;
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    });

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const sisaSlot = 5 - fotoPreviews.length;
    const filesDipakai = files.slice(0, sisaSlot);

    for (const file of filesDipakai) {
      if (file.size > 2 * 1024 * 1024) {
        alert(`File ${file.name} melebihi batas 2 MB.`);
        continue;
      }
      const compressedDataUrl = await compressImage(file);
      setFotoPreviews((prev) => [...prev, compressedDataUrl]);
    }
    e.target.value = '';
  };

  const jadikanUtama = (index) => {
    if (index === 0) return;
    const updated = [...fotoPreviews];
    const [selected] = updated.splice(index, 1);
    updated.unshift(selected);
    setFotoPreviews(updated);
  };

  const hapusFoto = (index) => {
    setFotoPreviews(fotoPreviews.filter((_, idx) => idx !== index));
  };

  const handleSimpan = async (e) => {
    e.preventDefault();
    const angkaHarga = Number(hargaInput);
    const angkaJarak = Number(jarakMeter);

    if (!namaKost.trim()) {
      alert('Nama kost wajib diisi.');
      return;
    }
    if (showC1 && angkaHarga <= 0) {
      alert(`${labelC1} wajib diisi dan tidak boleh 0.`);
      return;
    }
    if (showC2 && angkaJarak <= 0) {
      alert(`${labelC2} wajib diisi dan tidak boleh 0.`);
      return;
    }

    const hargaFinal =
      angkaHarga > 0 ? (angkaHarga < 10000 ? angkaHarga * 1000 : angkaHarga) : 0;

    setSaving(true);
    setNotif('');

    const fasilitasClean = normalisasiPilihanAktif(fasilitas, daftarItemC4);
    const keamananClean = normalisasiPilihanAktif(keamanan, daftarItemC5);

    // Sinkronkan skor numerik hanya untuk kriteria tambahan yang masih aktif
    const nilaiTambahanFinal = {};
    const itemTambahanFinal = {};

    kriteriaTambahanAngka.forEach((kt) => {
      const kodeUpper = String(kt.kode || '').toUpperCase();
      const rawVal = nilaiTambahan[kodeUpper] ?? nilaiTambahan[kt.kode];
      nilaiTambahanFinal[kodeUpper] = rawVal === '' || rawVal === undefined ? 0 : Number(rawVal);
    });

    kriteriaTambahanItem.forEach((kt) => {
      const kodeUpper = String(kt.kode || '').toUpperCase();
      const dipilih = normalisasiPilihanAktif(itemTambahan[kodeUpper], kt.items);
      itemTambahanFinal[kodeUpper] = dipilih;
      nilaiTambahanFinal[kodeUpper] = dipilih.length;
    });

    const corePayload = {
      nama_kost: namaKost.trim(),
      harga_bulanan: hargaFinal,
      jarak_meter: angkaJarak > 0 ? angkaJarak : 0,
      skor_kebersihan: Number(skorKebersihan) || 0,
      alamat: alamat.trim() || 'Sekitar Unika De La Salle Manado',
      jenis_kost: normalisasiJenisKost(tipePenghuni),
      kontak_wa: kontakWa.trim(),
      checklist_fasilitas: fasilitasClean,
      checklist_keamanan: keamananClean,
      foto_urls: fotoPreviews,
    };

    const gmapsClean = linkGmaps.trim() || null;
    const fullPayload = {
      ...corePayload,
      link_gmaps: gmapsClean,
      ...(kriteriaTambahan.length > 0 ? { nilai_kriteria: nilaiTambahanFinal } : {}),
      ...(kriteriaTambahanItem.length > 0 ? { item_kriteria: itemTambahanFinal } : {}),
    };

    let error;
    let missingExtraCol = false;
    let missingItemCol = false;
    let missingGmapsCol = false;

    const kirimDenganFallback = async (mode, targetId = null, kodeBaru = null) => {
      let res =
        mode === 'update'
          ? await supabase.from('alternatif').update(fullPayload).eq('id', targetId)
          : await supabase.from('alternatif').insert([{ kode: kodeBaru, ...fullPayload }]);

      if (res.error) {
        const msg = String(res.error.message || '').toLowerCase();
        const fallbackPayload = { ...corePayload };

        if (msg.includes('nilai_kriteria')) {
          missingExtraCol = true;
        } else if (kriteriaTambahan.length > 0) {
          fallbackPayload.nilai_kriteria = nilaiTambahanFinal;
        }

        if (msg.includes('item_kriteria')) {
          missingItemCol = true;
        } else if (kriteriaTambahanItem.length > 0) {
          fallbackPayload.item_kriteria = itemTambahanFinal;
        }

        if (msg.includes('link_gmaps')) {
          missingGmapsCol = true;
        } else {
          fallbackPayload.link_gmaps = gmapsClean;
        }

        if (missingExtraCol || missingItemCol || missingGmapsCol) {
          res =
            mode === 'update'
              ? await supabase.from('alternatif').update(fallbackPayload).eq('id', targetId)
              : await supabase
                  .from('alternatif')
                  .insert([{ kode: kodeBaru, ...fallbackPayload }]);
        }
      }
      return res;
    };

    if (editingId) {
      const res = await kirimDenganFallback('update', editingId);
      error = res.error;
    } else {
      const kodeBaru = generateKodeBerikutnya(alternatif);
      const res = await kirimDenganFallback('insert', null, kodeBaru);
      error = res.error;
    }

    setSaving(false);
    if (error) {
      alert('Gagal menyimpan data ke Supabase: ' + error.message);
    } else {
      const pesanUtama = editingId
        ? 'Data kost dan foto berhasil diperbarui!'
        : 'Alternatif kost baru dan foto berhasil ditambahkan!';
      const catatan = [];
      if (missingItemCol) {
        catatan.push(
          'jalankan SQL Langkah 1 untuk menambah kolom item_kriteria tipe jsonb di tabel alternatif Supabase'
        );
      }
      if (missingExtraCol) {
        catatan.push(
          'tambahkan kolom nilai_kriteria tipe jsonb di tabel alternatif Supabase agar nilai kriteria baru tersimpan permanen'
        );
      }
      if (missingGmapsCol) {
        catatan.push(
          'pastikan kolom link_gmaps tipe text sudah ada di tabel alternatif Supabase'
        );
      }
      const pesanTambahan =
        catatan.length > 0 ? ` (Catatan: ${catatan.join('; ')}.)` : '';
      setNotif(pesanUtama + pesanTambahan);
      resetForm();
      onRefresh();
    }
  };

  const handleHapus = async (kost) => {
    if (alternatif.length <= 8) {
      alert('Minimal harus tersisa 8 alternatif kost untuk perhitungan SAW.');
      return;
    }
    if (!confirm(`Yakin ingin menghapus ${kost.nama_kost}?`)) return;

    const { error } = await supabase.from('alternatif').delete().eq('id', kost.id);
    if (error) {
      alert('Gagal menghapus: ' + error.message);
    } else {
      if (editingId === kost.id) resetForm();
      onRefresh();
    }
  };

  const hasChecklistSection = showC4 || showC5 || kriteriaTambahanItem.length > 0;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-[#183626]">Alternatif</h1>

      {notif && (
        <div className="rounded-2xl border-2 border-[#183626] bg-[#DCEAD7] px-4 py-2.5 text-xs font-extrabold text-[#183626]">
          {notif}
        </div>
      )}

      {/* Tabel Daftar Alternatif */}
      <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-4 sm:p-5 shadow-[0_4px_0_#1B5E3A]">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#183626]">
              <th className="py-3 pr-4 pl-0 font-extrabold whitespace-nowrap">Foto</th>
              <th className="px-3 py-3 font-extrabold whitespace-nowrap">Nama</th>
              {showC1 && <th className="px-3 py-3 font-extrabold whitespace-nowrap">{labelC1}</th>}
              {showC2 && <th className="px-3 py-3 font-extrabold whitespace-nowrap">{labelC2}</th>}
              {showC3 && <th className="px-3 py-3 font-extrabold whitespace-nowrap">{labelC3}</th>}
              {showC4 && <th className="px-3 py-3 font-extrabold whitespace-nowrap">{labelC4}</th>}
              {showC5 && <th className="px-3 py-3 font-extrabold whitespace-nowrap">{labelC5}</th>}
              {kriteriaTambahan.map((kt) => (
                <th key={kt.kode} className="px-3 py-3 font-extrabold whitespace-nowrap">
                  {kt.nama || kt.nama_kriteria}
                </th>
              ))}
              <th className="px-3 py-3 font-extrabold whitespace-nowrap">Tipe</th>
              <th className="py-3 pl-3 pr-0 font-extrabold whitespace-nowrap">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
            {alternatif.map((kost) => {
              const fotoUtama =
                Array.isArray(kost.foto_urls) && kost.foto_urls.length > 0
                  ? kost.foto_urls[0]
                  : kost.foto_url;
              const extraMap = parseJsonObject(kost.nilai_kriteria);
              const itemMap = parseJsonObject(kost.item_kriteria);
              const skorC4 = normalisasiPilihanAktif(
                kost.checklist_fasilitas,
                daftarItemC4
              ).length;
              const skorC5 = normalisasiPilihanAktif(
                kost.checklist_keamanan,
                daftarItemC5
              ).length;

              return (
                <tr
                  key={kost.id}
                  className={editingId === kost.id ? 'bg-[#F7D02C]/15' : undefined}
                >
                  <td className="py-3 pr-4 pl-0 align-middle">
                    {fotoUtama ? (
                      <img
                        src={fotoUtama}
                        alt={kost.nama_kost}
                        className="h-14 w-24 min-w-[96px] shrink-0 rounded-xl border-2 border-[#183626] object-cover"
                      />
                    ) : (
                      <IlustrasiKamar className="h-14 w-24 min-w-[96px] shrink-0" />
                    )}
                  </td>
                  <td className="px-3 py-3 min-w-[150px] font-extrabold text-[#183626] whitespace-nowrap align-middle">
                    {kost.nama_kost}
                  </td>
                  {showC1 && (
                    <td className="px-3 py-3 whitespace-nowrap align-middle">
                      {formatRupiah(kost.harga_bulanan)}
                    </td>
                  )}
                  {showC2 && (
                    <td className="px-3 py-3 whitespace-nowrap align-middle">
                      {kost.jarak_meter} m
                    </td>
                  )}
                  {showC3 && (
                    <td className="px-3 py-3 whitespace-nowrap align-middle">
                      {Number(kost.skor_kebersihan || 0).toFixed(1).replace('.', ',')}
                    </td>
                  )}
                  {showC4 && (
                    <td className="px-3 py-3 whitespace-nowrap align-middle">
                      {skorC4}/{daftarItemC4.length}
                    </td>
                  )}
                  {showC5 && (
                    <td className="px-3 py-3 whitespace-nowrap align-middle">
                      {skorC5}/{daftarItemC5.length}
                    </td>
                  )}
                  {kriteriaTambahan.map((kt) => {
                    const kodeUpper = String(kt.kode || '').toUpperCase();
                    const itemsKt = ambilDaftarItemKriteria(kt, localItemMap);
                    if (itemsKt && itemsKt.length > 0) {
                      const rawSelected = itemMap[kodeUpper] ?? itemMap[kt.kode] ?? [];
                      const skorKt = normalisasiPilihanAktif(rawSelected, itemsKt).length;
                      return (
                        <td key={kt.kode} className="px-3 py-3 whitespace-nowrap align-middle">
                          {skorKt}/{itemsKt.length}
                        </td>
                      );
                    }
                    return (
                      <td key={kt.kode} className="px-3 py-3 whitespace-nowrap align-middle">
                        {extraMap?.[kodeUpper] ?? extraMap?.[kt.kode] ?? '-'}
                      </td>
                    );
                  })}
                  <td className="px-3 py-3 whitespace-nowrap align-middle">
                    {normalisasiJenisKost(kost.jenis_kost)}
                  </td>
                  <td className="py-3 pl-3 pr-0 whitespace-nowrap align-middle">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUbahClick(kost)}
                        className="rounded-full border border-[#183626] bg-white px-3.5 py-1 text-[11px] font-bold text-[#183626] hover:bg-[#F7D02C]"
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => handleHapus(kost)}
                        className="rounded-full border border-[#183626] bg-white px-3.5 py-1 text-[11px] font-bold text-[#183626] hover:bg-red-100"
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
        <p className="mt-3 text-[11px] text-[#5C6F64]">Minimal 8 alternatif.</p>
      </div>

      {/* Form Tambah / Ubah Alternatif */}
      <form
        ref={formRef}
        onSubmit={handleSimpan}
        className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#183626]">
              {editingId ? `Ubah alternatif: ${namaKost}` : 'Tambah alternatif'}
            </h2>
            <p className="text-xs text-[#4A5D52]">
              Tombol Ubah di tabel membuka formulir yang sama, sudah terisi data kost itu.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="rounded-full border-2 border-[#183626] bg-white px-4 py-1.5 text-xs font-bold text-[#183626] hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full border-2 border-[#183626] bg-[#1B5E3A] px-5 py-1.5 text-xs font-extrabold text-white hover:brightness-110"
            >
              {saving ? 'Menyimpan...' : 'Simpan alternatif'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Kolom 1: Foto Kost */}
          <div className="space-y-3 lg:col-span-4">
            <div>
              <h3 className="text-xs font-extrabold text-[#183626]">Foto kost</h3>
              <p className="text-[11px] text-[#4A5D52]">
                Minimal 1 foto. Foto pertama menjadi foto utama.
              </p>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-2xl border-2 border-dashed border-[#183626] bg-[#F6F6EE] p-5 text-center transition hover:bg-[#DCEAD7]/50"
            >
              <p className="text-xs text-[#4A5D52]">Seret foto ke sini</p>
              <button
                type="button"
                className="mt-2 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-4 py-1 text-xs font-extrabold text-[#183626]"
              >
                Pilih foto
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png, image/jpeg"
                multiple
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>

            {/* Thumbnail Preview */}
            <div className="grid grid-cols-3 gap-2">
              {fotoPreviews.length === 0 ? (
                <div>
                  <span className="mb-1 inline-block rounded-full bg-[#F7D02C] px-2 py-0.5 text-[10px] font-extrabold text-[#183626]">
                    Foto utama
                  </span>
                  <IlustrasiKamar className="h-14 w-full" />
                </div>
              ) : (
                fotoPreviews.map((src, idx) => (
                  <div key={idx} className="space-y-1 text-center">
                    {idx === 0 ? (
                      <span className="inline-block rounded-full bg-[#F7D02C] px-2 py-0.5 text-[10px] font-extrabold text-[#183626]">
                        Foto utama
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => jadikanUtama(idx)}
                        className="rounded-full border border-[#183626] bg-white px-2 py-0.5 text-[9px] font-bold text-[#183626]"
                      >
                        Jadikan utama
                      </button>
                    )}
                    <img
                      src={src}
                      alt={`Preview ${idx + 1}`}
                      className="h-14 w-full rounded-lg border border-[#183626] object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => hapusFoto(idx)}
                      className="rounded-full border border-[#183626] bg-white px-2 py-0.5 text-[9px] font-bold text-[#183626] hover:bg-red-50"
                    >
                      Hapus
                    </button>
                  </div>
                ))
              )}
            </div>

            <p className="text-[10px] leading-relaxed text-[#5C6F64]">
              JPG atau PNG, maksimal 5 foto, tiap foto maksimal 2 MB. Foto tampil di daftar peringkat dan halaman Bandingkan.
            </p>
          </div>

          {/* Kolom 2: Input Teks & Angka */}
          <div className="space-y-3 lg:col-span-4">
            <div>
              <label className="block text-xs font-extrabold text-[#183626]">Nama kos</label>
              <input
                type="text"
                required
                placeholder="mis. Rumah Kost Mulia"
                value={namaKost}
                onChange={(e) => setNamaKost(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
            </div>

            {showC1 && (
              <div>
                <label className="block text-xs font-extrabold text-[#183626]">
                  {labelC1} ({kritC1?.satuan || 'Rp'})
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="mis. 1100000"
                  value={hargaInput}
                  onChange={(e) => setHargaInput(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                />
              </div>
            )}

            {showC2 && (
              <div>
                <label className="block text-xs font-extrabold text-[#183626]">
                  {labelC2} ({kritC2?.satuan || 'meter'})
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="mis. 650"
                  value={jarakMeter}
                  onChange={(e) => setJarakMeter(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                />
              </div>
            )}

            {showC3 && (
              <div>
                <label className="block text-xs font-extrabold text-[#183626]">
                  {labelC3} ({kritC3?.satuan || 'skor 1–5'})
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="5"
                  required
                  value={skorKebersihan}
                  onChange={(e) => setSkorKebersihan(e.target.value)}
                  className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                />
                <p className="mt-0.5 text-[10px] text-[#5C6F64]">Nilai cost tidak boleh 0.</p>
              </div>
            )}

            {kriteriaTambahanAngka.map((kt) => {
              const kodeUpper = String(kt.kode || '').toUpperCase();
              const urutanIndex = kriteria.findIndex((item) => item.id === kt.id);
              const displayKode = urutanIndex >= 0 ? `C${urutanIndex + 1}` : kt.kode;
              return (
                <div key={kt.kode}>
                  <label className="block text-xs font-extrabold text-[#183626]">
                    {kt.nama || kt.nama_kriteria} ({kt.satuan || 'skor'})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder={`Masukkan nilai ${displayKode}`}
                    value={nilaiTambahan[kodeUpper] ?? nilaiTambahan[kt.kode] ?? ''}
                    onChange={(e) =>
                      setNilaiTambahan((prev) => ({
                        ...prev,
                        [kodeUpper]: e.target.value === '' ? '' : Number(e.target.value),
                      }))
                    }
                    className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                  />
                </div>
              );
            })}

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">Alamat</label>
              <input
                type="text"
                placeholder="mis. Jl. Soputan, Kairagi Satu"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">
                Link Google Maps (opsional)
              </label>
              <input
                type="url"
                placeholder="https://maps.google.com/..."
                value={linkGmaps}
                onChange={(e) => setLinkGmaps(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">
                Tipe penghuni
              </label>
              <select
                value={tipePenghuni}
                onChange={(e) => setTipePenghuni(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              >
                <option value="Putri">Putri</option>
                <option value="Putra">Putra</option>
                <option value="Campur">Campur</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">
                Kontak WhatsApp (opsional)
              </label>
              <input
                type="text"
                placeholder="mis. 081234567890"
                value={kontakWa}
                onChange={(e) => setKontakWa(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
            </div>
          </div>

          {/* Kolom 3: Checklist Rincian Kriteria (C4, C5, & Tambahan) */}
          {hasChecklistSection && (
            <div className="space-y-4 lg:col-span-4">
              {showC4 && (
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-[#183626]">
                      {labelC4} ({fasilitas.length}/{daftarItemC4.length})
                    </h3>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {daftarItemC4.map((item) => {
                      const aktif = fasilitas.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(fasilitas, setFasilitas, item)}
                          className={`rounded-full border border-[#183626] px-3 py-1 text-[11px] font-bold transition ${
                            aktif
                              ? 'bg-[#1B5E3A] text-white'
                              : 'bg-white text-[#183626] hover:bg-[#DCEAD7]'
                          }`}
                        >
                          {aktif ? `✓ ${item}` : item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {showC5 && (
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-[#183626]">
                      {labelC5} ({keamanan.length}/{daftarItemC5.length})
                    </h3>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {daftarItemC5.map((item) => {
                      const aktif = keamanan.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(keamanan, setKeamanan, item)}
                          className={`rounded-full border border-[#183626] px-3 py-1 text-[11px] font-bold transition ${
                            aktif
                              ? 'bg-[#1B5E3A] text-white'
                              : 'bg-white text-[#183626] hover:bg-[#DCEAD7]'
                          }`}
                        >
                          {aktif ? `✓ ${item}` : item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {kriteriaTambahanItem.map((kt) => {
                const kodeUpper = String(kt.kode || '').toUpperCase();
                const selectedList = Array.isArray(itemTambahan[kodeUpper])
                  ? itemTambahan[kodeUpper]
                  : [];
                return (
                  <div key={kt.kode}>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold text-[#183626]">
                        {kt.nama || kt.nama_kriteria} ({selectedList.length}/{kt.items.length})
                      </h3>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {kt.items.map((item) => {
                        const aktif = selectedList.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => toggleItemTambahan(kodeUpper, item)}
                            className={`rounded-full border border-[#183626] px-3 py-1 text-[11px] font-bold transition ${
                              aktif
                                ? 'bg-[#1B5E3A] text-white'
                                : 'bg-white text-[#183626] hover:bg-[#DCEAD7]'
                            }`}
                          >
                            {aktif ? `✓ ${item}` : item}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}