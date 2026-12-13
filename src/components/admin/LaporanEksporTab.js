'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  ambilDaftarItemKriteria,
  VALID_FASILITAS,
  VALID_KEAMANAN,
} from '@/lib/saw';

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

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function formatTanggalInput(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isDataLama(isoString, batasHari = 180) {
  if (!isoString) return false;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return false;
  const selisihHari = (Date.now() - date.getTime()) / (1000 * 60 * 60 * 24);
  return selisihHari > batasHari;
}

function hasValidWhatsApp(kost) {
  const nomorRaw = String(kost?.kontak_wa || '').replace(/[^0-9]/g, '');
  return nomorRaw.length >= 9 && nomorRaw !== '6281234567890';
}

function hasValidMaps(kost) {
  const trimmed = String(kost?.link_gmaps || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getJumlahFoto(kost) {
  if (Array.isArray(kost?.foto_urls) && kost.foto_urls.length > 0) {
    return kost.foto_urls.filter(Boolean).length;
  }
  return kost?.foto_url ? 1 : 0;
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename, headers, rows) {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function LaporanEksporTab({
  alternatif = [],
  kriteria = [],
}) {
  const [totalSesiPengguna, setTotalSesiPengguna] = useState(0);
  const [kelompokFilter, setKelompokFilter] = useState('Semua');
  const [urutan, setUrutan] = useState('kode'); // 'kode' | 'terbaru' | 'harga_termurah' | 'jarak_terdekat'
  const [localItemMap, setLocalItemMap] = useState({});

  const fetchJumlahSesi = useCallback(async () => {
    try {
      const { count, error } = await supabase
        .from('sesi_pengguna')
        .select('id', { count: 'exact', head: true });

      if (!error && typeof count === 'number') {
        setTotalSesiPengguna(count);
      }
    } catch {
      // Abaikan jika gagal mengambil jumlah sesi
    }
  }, []);

  useEffect(() => {
    fetchJumlahSesi();
  }, [fetchJumlahSesi]);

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
  }, [kriteria]);

  // Daftar kriteria aktif terurut C1, C2, C3... lengkap dengan daftar item dinamis
  const daftarKriteriaAktif = useMemo(() => {
    const sorted = [...(kriteria || [])].sort((a, b) => {
      const numA = parseInt(String(a.kode || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(String(b.kode || '').replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });

    const baseList =
      sorted.length > 0
        ? sorted
        : [
            { kode: 'C1', nama: 'Harga', atribut: 'cost', satuan: 'Rupiah' },
            { kode: 'C2', nama: 'Jarak', atribut: 'cost', satuan: 'meter' },
            { kode: 'C3', nama: 'Kebersihan Lingkungan', atribut: 'benefit', satuan: 'skor 1–5' },
            { kode: 'C4', nama: 'Fasilitas', atribut: 'benefit' },
            { kode: 'C5', nama: 'Keamanan', atribut: 'benefit' },
          ];

    return baseList.map((k, idx) => {
      const kodeUpper = String(k.kode || '').trim().toUpperCase();
      const displayKode = `C${idx + 1}`;

      const dariDb =
        parseDaftarItem(k.daftar_item) ||
        (kodeUpper === 'C4' ? parseDaftarItem(k.daftar_fasilitas) : null);
      const dariLocal =
        Array.isArray(localItemMap[kodeUpper]) && localItemMap[kodeUpper].length > 0
          ? localItemMap[kodeUpper]
          : null;
      const daftarItem =
        dariDb ||
        dariLocal ||
        ambilDaftarItemKriteria(k) ||
        (kodeUpper === 'C4'
          ? VALID_FASILITAS
          : kodeUpper === 'C5'
          ? VALID_KEAMANAN
          : null);

      const satuanTampil =
        kodeUpper === 'C1'
          ? 'Rupiah'
          : kodeUpper === 'C2'
          ? 'meter'
          : kodeUpper === 'C3'
          ? 'skor 1–5'
          : daftarItem && daftarItem.length > 0
          ? `0–${daftarItem.length} item`
          : k.satuan || '';

      return {
        ...k,
        kode: kodeUpper,
        displayKode,
        namaTampil: k.nama || k.nama_kriteria || displayKode,
        satuanTampil,
        daftarItem,
      };
    });
  }, [kriteria, localItemMap]);

  const getItemAktifKost = useCallback((kost, crit) => {
    if (!crit?.daftarItem || crit.daftarItem.length === 0) return [];
    let rawList = [];
    if (crit.kode === 'C4') {
      rawList = Array.isArray(kost?.checklist_fasilitas) ? kost.checklist_fasilitas : [];
    } else if (crit.kode === 'C5') {
      rawList = Array.isArray(kost?.checklist_keamanan) ? kost.checklist_keamanan : [];
    } else {
      const itemMap = parseJsonObject(kost?.item_kriteria);
      rawList = Array.isArray(itemMap[crit.kode]) ? itemMap[crit.kode] : [];
    }

    const lowerMaster = new Map(
      crit.daftarItem.map((item) => [String(item).trim().toLowerCase(), item])
    );
    const hasil = [];
    rawList.forEach((raw) => {
      const matched = lowerMaster.get(String(raw || '').trim().toLowerCase());
      if (matched && !hasil.includes(matched)) {
        hasil.push(matched);
      }
    });
    return hasil;
  }, []);

  const getNilaiNumerik = useCallback(
    (kost, crit) => {
      if (crit.kode === 'C1') return Number(kost?.harga_bulanan || 0);
      if (crit.kode === 'C2') return Number(kost?.jarak_meter || 0);
      if (crit.kode === 'C3') return Number(kost?.skor_kebersihan || 0);
      if (crit.daftarItem && crit.daftarItem.length > 0) {
        return getItemAktifKost(kost, crit).length;
      }
      const nilaiMap = parseJsonObject(kost?.nilai_kriteria);
      return Number(nilaiMap[crit.kode] ?? nilaiMap[crit.kode.toLowerCase()] ?? 0);
    },
    [getItemAktifKost]
  );

  const formatNilaiTampil = useCallback(
    (kost, crit) => {
      const val = getNilaiNumerik(kost, crit);
      if (crit.kode === 'C1') return formatRupiah(val);
      if (crit.kode === 'C2') return `${val} m`;
      if (crit.kode === 'C3') return val.toFixed(1).replace('.', ',');
      if (crit.daftarItem && crit.daftarItem.length > 0) {
        return `${val}/${crit.daftarItem.length}`;
      }
      return `${val}${crit.satuanTampil ? ` ${crit.satuanTampil}` : ''}`;
    },
    [getNilaiNumerik]
  );

  // Filter kelompok penghuni & urutkan data
  const dataLaporan = useMemo(() => {
    const tersaring = (Array.isArray(alternatif) ? alternatif : []).filter((k) => {
      if (kelompokFilter === 'Semua') return true;
      const jenis = String(k.jenis_kost || '').trim().toLowerCase();
      if (kelompokFilter === 'Putri') return jenis === 'putri';
      if (kelompokFilter === 'Putra') return jenis === 'putra';
      if (kelompokFilter === 'Campur') return jenis === 'campur';
      return true;
    });

    return [...tersaring].sort((a, b) => {
      if (urutan === 'terbaru') {
        const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return tB - tA;
      }
      if (urutan === 'harga_termurah') {
        return Number(a.harga_bulanan || 0) - Number(b.harga_bulanan || 0);
      }
      if (urutan === 'jarak_terdekat') {
        return Number(a.jarak_meter || 0) - Number(b.jarak_meter || 0);
      }
      const numA = parseInt(String(a.kode || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(String(b.kode || '').replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });
  }, [alternatif, kelompokFilter, urutan]);

  // Ringkasan eksekutif untuk tujuan bisnis & audit data
  const ringkasan = useMemo(() => {
    const total = dataLaporan.length;
    const jumlahPutri = dataLaporan.filter(
      (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putri'
    ).length;
    const jumlahPutra = dataLaporan.filter(
      (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putra'
    ).length;
    const jumlahCampur = dataLaporan.filter(
      (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'campur'
    ).length;

    const daftarHarga = dataLaporan
      .map((k) => Number(k.harga_bulanan || 0))
      .filter((v) => v > 0);
    const rataHarga =
      daftarHarga.length > 0
        ? Math.round(daftarHarga.reduce((s, v) => s + v, 0) / daftarHarga.length)
        : 0;
    const minHarga = daftarHarga.length > 0 ? Math.min(...daftarHarga) : 0;
    const maxHarga = daftarHarga.length > 0 ? Math.max(...daftarHarga) : 0;

    const daftarJarak = dataLaporan
      .map((k) => Number(k.jarak_meter || 0))
      .filter((v) => v > 0);
    const rataJarak =
      daftarJarak.length > 0
        ? Math.round(daftarJarak.reduce((s, v) => s + v, 0) / daftarJarak.length)
        : 0;
    const minJarak = daftarJarak.length > 0 ? Math.min(...daftarJarak) : 0;
    const maxJarak = daftarJarak.length > 0 ? Math.max(...daftarJarak) : 0;

    let lengkapSemua = 0;
    let tanpaWa = 0;
    let tanpaMaps = 0;
    let tanpaFoto = 0;
    let perluCekUlang = 0;

    dataLaporan.forEach((k) => {
      const adaWa = hasValidWhatsApp(k);
      const adaMaps = hasValidMaps(k);
      const adaFoto = getJumlahFoto(k) > 0;
      if (adaWa && adaMaps && adaFoto) lengkapSemua += 1;
      if (!adaWa) tanpaWa += 1;
      if (!adaMaps) tanpaMaps += 1;
      if (!adaFoto) tanpaFoto += 1;
      if (isDataLama(k.created_at)) perluCekUlang += 1;
    });

    return {
      total,
      jumlahPutri,
      jumlahPutra,
      jumlahCampur,
      rataHarga,
      minHarga,
      maxHarga,
      rataJarak,
      minJarak,
      maxJarak,
      lengkapSemua,
      tanpaWa,
      tanpaMaps,
      tanpaFoto,
      perluCekUlang,
    };
  }, [dataLaporan]);

  const tanggalCetak = useMemo(() => {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, []);

  // Ekspor 1: CSV Data Lengkap Kost (untuk operasional, audit, & arsip bisnis)
  const handleUnduhCsvLengkap = () => {
    const headers = [
      'Kode',
      'Nama Kost',
      'Tipe Penghuni',
      'Alamat',
      'Kontak WhatsApp',
      'Link Google Maps',
      'Jumlah Foto',
      ...daftarKriteriaAktif.flatMap((c) =>
        c.daftarItem && c.daftarItem.length > 0
          ? [`${c.displayKode} - ${c.namaTampil} (Jumlah)`, `Detail ${c.namaTampil}`]
          : [`${c.displayKode} - ${c.namaTampil}${c.satuanTampil ? ` (${c.satuanTampil})` : ''}`]
      ),
      'Status Kelengkapan',
      'Tanggal Input',
    ];

    const rows = dataLaporan.map((k) => {
      const adaWa = hasValidWhatsApp(k);
      const adaMaps = hasValidMaps(k);
      const jmlFoto = getJumlahFoto(k);
      const kurang = [];
      if (!adaWa) kurang.push('WA');
      if (!adaMaps) kurang.push('Maps');
      if (jmlFoto === 0) kurang.push('Foto');

      return [
        k.kode || '-',
        k.nama_kost || '-',
        k.jenis_kost || '-',
        k.alamat || '-',
        adaWa ? k.kontak_wa : 'Belum tersedia',
        adaMaps ? k.link_gmaps : 'Belum tersedia',
        jmlFoto,
        ...daftarKriteriaAktif.flatMap((c) => {
          if (c.daftarItem && c.daftarItem.length > 0) {
            const aktifItems = getItemAktifKost(k, c);
            return [
              `${aktifItems.length}/${c.daftarItem.length}`,
              aktifItems.length > 0 ? aktifItems.join('; ') : '-',
            ];
          }
          return [formatNilaiTampil(k, c)];
        }),
        kurang.length === 0 ? 'Lengkap' : `Belum ada: ${kurang.join(', ')}`,
        formatTanggalInput(k.created_at),
      ];
    });

    downloadCsvFile('sarankost-data-lengkap-kost.csv', headers, rows);
  };

  // Ekspor 2: CSV Matriks Numerik Kriteria (siap olah di Excel/SPSS/SAW)
  const handleUnduhCsvMatriks = () => {
    const headers = [
      'Kode',
      'Nama Kost',
      'Tipe',
      ...daftarKriteriaAktif.map(
        (c) =>
          `${c.displayKode} - ${c.namaTampil}${
            c.satuanTampil ? ` (${c.satuanTampil})` : ''
          }`
      ),
      'Tanggal Input',
    ];

    const rows = dataLaporan.map((k) => [
      k.kode || '-',
      k.nama_kost || '-',
      k.jenis_kost || '-',
      ...daftarKriteriaAktif.map((c) => getNilaiNumerik(k, c)),
      formatTanggalInput(k.created_at),
    ]);

    downloadCsvFile('sarankost-matriks-kriteria.csv', headers, rows);
  };

  const handleCetakPdf = () => {
    window.print();
  };

  const opsiKelompok = useMemo(() => {
    const adaPutra = alternatif.some(
      (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putra'
    );
    return adaPutra ? ['Semua', 'Putri', 'Putra', 'Campur'] : ['Semua', 'Putri', 'Campur'];
  }, [alternatif]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#183626] print:hidden">
        Laporan &amp; ekspor
      </h1>

      {/* Panel Pengaturan & Tombol Ekspor (disembunyikan saat cetak PDF) */}
      <div className="space-y-4 rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] print:hidden">
        <div>
          <h2 className="text-sm font-extrabold text-[#183626]">
            Filter &amp; unduh laporan data kost
          </h2>
          <p className="mt-1 text-xs text-[#4A5D52]">
            Rekap seluruh data kost yang aktif beserta kelengkapan informasi dan tanggal penginputan untuk kebutuhan audit, arsip, atau laporan berkala.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Filter Kelompok */}
          <div className="rounded-xl border border-slate-200 bg-[#F8F9F4] p-3.5">
            <p className="text-xs font-extrabold text-[#183626]">Kelompok penghuni</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {opsiKelompok.map((opsi) => (
                <button
                  key={opsi}
                  type="button"
                  onClick={() => setKelompokFilter(opsi)}
                  className={`rounded-full border border-[#183626] px-3.5 py-1 text-[11px] font-bold transition ${
                    kelompokFilter === opsi
                      ? 'bg-[#F7D02C] text-[#183626]'
                      : 'bg-white text-[#183626] hover:bg-slate-100'
                  }`}
                >
                  {opsi}
                </button>
              ))}
            </div>
          </div>

          {/* Pilihan Urutan */}
          <div className="rounded-xl border border-slate-200 bg-[#F8F9F4] p-3.5">
            <p className="text-xs font-extrabold text-[#183626]">Urutkan daftar berdasarkan</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                { id: 'kode', label: 'Kode (A1–An)' },
                { id: 'terbaru', label: 'Terbaru diinput' },
                { id: 'harga_termurah', label: 'Harga termurah' },
                { id: 'jarak_terdekat', label: 'Jarak terdekat' },
              ].map((opsi) => (
                <button
                  key={opsi.id}
                  type="button"
                  onClick={() => setUrutan(opsi.id)}
                  className={`rounded-full border border-[#183626] px-3 py-1 text-[11px] font-bold transition ${
                    urutan === opsi.id
                      ? 'bg-[#F7D02C] text-[#183626]'
                      : 'bg-white text-[#183626] hover:bg-slate-100'
                  }`}
                >
                  {opsi.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleUnduhCsvLengkap}
            disabled={dataLaporan.length === 0}
            className="rounded-full border-2 border-[#183626] bg-[#1B5E3A] px-5 py-2 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-50"
          >
            Unduh CSV data lengkap kost
          </button>
          <button
            type="button"
            onClick={handleUnduhCsvMatriks}
            disabled={dataLaporan.length === 0}
            className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-5 py-2 text-xs font-extrabold text-[#183626] hover:brightness-95 disabled:opacity-50"
          >
            Unduh CSV matriks kriteria
          </button>
          <button
            type="button"
            onClick={handleCetakPdf}
            disabled={dataLaporan.length === 0}
            className="rounded-full border-2 border-[#183626] bg-white px-5 py-2 text-xs font-extrabold text-[#183626] hover:bg-slate-100 disabled:opacity-50"
          >
            Cetak / simpan PDF
          </button>
        </div>
      </div>

      {/* Pratinjau Dokumen Laporan */}
      <div className="rounded-2xl border-2 border-[#183626] bg-white p-4 sm:p-5 shadow-[0_4px_0_#1B5E3A] print:border-0 print:p-0 print:shadow-none">
        <p className="text-xs font-extrabold text-[#183626] print:hidden">
          Pratinjau laporan yang akan dicetak
        </p>

        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 print:mt-0 print:border-0 print:p-0">
          {/* Kop Laporan */}
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-extrabold text-[#183626]">
              SaranKost — Laporan Rekapitulasi Data Alternatif Kost
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5D52]">
              Tanggal cetak: <b>{tanggalCetak}</b> · Kelompok: <b>{kelompokFilter}</b> · Total kost:{' '}
              <b>{ringkasan.total}</b> · Total pencarian mahasiswa: <b>{totalSesiPengguna} sesi</b>
            </p>
          </div>

          {/* Ringkasan Eksekutif */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-slate-200 bg-[#F6F6EE] p-3.5">
              <p className="text-[11px] font-bold text-[#4A5D52]">Komposisi kost</p>
              <p className="mt-0.5 break-words text-sm font-extrabold leading-snug text-[#183626]">
                {ringkasan.total} kost aktif
              </p>
              <p className="mt-1 break-words text-[10px] leading-snug text-[#5C6F64]">
                Putri: {ringkasan.jumlahPutri} · Campur: {ringkasan.jumlahCampur}
                {ringkasan.jumlahPutra > 0 ? ` · Putra: ${ringkasan.jumlahPutra}` : ''}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200 bg-[#F6F6EE] p-3.5">
              <p className="text-[11px] font-bold text-[#4A5D52]">Rata-rata harga sewa</p>
              <p className="mt-0.5 break-words text-sm font-extrabold leading-snug text-[#183626]">
                {ringkasan.rataHarga > 0 ? `${formatRupiah(ringkasan.rataHarga)}/bln` : '-'}
              </p>
              <p className="mt-1 break-words text-[10px] leading-snug text-[#5C6F64]">
                {ringkasan.minHarga > 0
                  ? `${formatRupiah(ringkasan.minHarga)} – ${formatRupiah(ringkasan.maxHarga)}`
                  : 'Belum ada data harga'}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200 bg-[#F6F6EE] p-3.5">
              <p className="text-[11px] font-bold text-[#4A5D52]">Rata-rata jarak kampus</p>
              <p className="mt-0.5 break-words text-sm font-extrabold leading-snug text-[#183626]">
                {ringkasan.rataJarak > 0 ? `${ringkasan.rataJarak} meter` : '-'}
              </p>
              <p className="mt-1 break-words text-[10px] leading-snug text-[#5C6F64]">
                {ringkasan.minJarak > 0
                  ? `Terdekat ${ringkasan.minJarak} m · Terjauh ${ringkasan.maxJarak} m`
                  : 'Belum ada data jarak'}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200 bg-[#F6F6EE] p-3.5">
              <p className="text-[11px] font-bold text-[#4A5D52]">Kelengkapan profil kost</p>
              <p className="mt-0.5 break-words text-sm font-extrabold leading-snug text-[#183626]">
                {ringkasan.lengkapSemua} dari {ringkasan.total} lengkap
              </p>
              <p className="mt-1 break-words text-[10px] leading-snug text-[#5C6F64]">
                WA, Google Maps, &amp; foto kamar
              </p>
            </div>
          </div>

          {/* Tabel Rekapitulasi Data Lengkap */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-200 text-[#183626]">
                  <th className="py-2.5 pr-3 font-extrabold align-top">Kode</th>
                  <th className="py-2.5 pr-3 font-extrabold align-top">Nama kost &amp; alamat</th>
                  <th className="py-2.5 pr-3 font-extrabold align-top">Tipe</th>
                  {daftarKriteriaAktif.map((c) => (
                    <th key={c.kode} className="py-2.5 pr-3 font-extrabold align-top">
                      <div>{c.displayKode}</div>
                      <div className="text-[10px] font-semibold text-[#5C6F64] leading-tight">
                        {c.namaTampil}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 pr-3 font-extrabold align-top">Kelengkapan</th>
                  <th className="py-2.5 font-extrabold align-top whitespace-nowrap">
                    Tanggal input
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                {dataLaporan.length === 0 ? (
                  <tr>
                    <td
                      colSpan={daftarKriteriaAktif.length + 5}
                      className="py-6 text-center text-xs text-[#5C6F64]"
                    >
                      Belum ada data kost untuk ditampilkan pada laporan.
                    </td>
                  </tr>
                ) : (
                  dataLaporan.map((kost) => {
                    const adaWa = hasValidWhatsApp(kost);
                    const adaMaps = hasValidMaps(kost);
                    const jmlFoto = getJumlahFoto(kost);
                    const lama = isDataLama(kost.created_at);

                    return (
                      <tr key={kost.id} className="align-top">
                        <td className="py-3 pr-3 font-extrabold text-[#183626] whitespace-nowrap">
                          {kost.kode || '-'}
                        </td>

                        <td className="py-3 pr-3 min-w-[160px]">
                          <div className="font-bold text-[#183626]">{kost.nama_kost}</div>
                          <div className="mt-0.5 text-[10px] text-[#5C6F64] leading-snug">
                            {kost.alamat || 'Alamat belum diisi'}
                          </div>
                        </td>

                        <td className="py-3 pr-3 whitespace-nowrap">{kost.jenis_kost || '-'}</td>

                        {daftarKriteriaAktif.map((c) => {
                          const hasItems = c.daftarItem && c.daftarItem.length > 0;
                          const aktifItems = hasItems ? getItemAktifKost(kost, c) : [];
                          return (
                            <td key={c.kode} className="py-3 pr-3">
                              <div className="font-semibold text-[#183626] whitespace-nowrap">
                                {formatNilaiTampil(kost, c)}
                              </div>
                              {hasItems && aktifItems.length > 0 && (
                                <div className="mt-0.5 max-w-[160px] text-[10px] leading-snug text-[#5C6F64]">
                                  {aktifItems.join(', ')}
                                </div>
                              )}
                            </td>
                          );
                        })}

                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap gap-1">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                adaWa
                                  ? 'bg-[#DCEAD7] text-[#183626]'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {adaWa ? '✓ WA' : '✕ WA'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                adaMaps
                                  ? 'bg-[#DCEAD7] text-[#183626]'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {adaMaps ? '✓ Maps' : '✕ Maps'}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                jmlFoto > 0
                                  ? 'bg-[#DCEAD7] text-[#183626]'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {jmlFoto > 0 ? `✓ ${jmlFoto} Foto` : '✕ Foto'}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 whitespace-nowrap">
                          <div className="font-semibold text-[#183626]">
                            {formatTanggalInput(kost.created_at)}
                          </div>
                          {lama && (
                            <div className="mt-0.5 text-[10px] font-bold text-amber-700">
                              &gt;6 bln (perlu cek)
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Catatan Audit Data di Bawah Tabel */}
          {ringkasan.total > 0 &&
            (ringkasan.tanpaWa > 0 ||
              ringkasan.tanpaMaps > 0 ||
              ringkasan.tanpaFoto > 0 ||
              ringkasan.perluCekUlang > 0) && (
              <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-[11px] text-[#183626]">
                <b>Catatan audit kelengkapan data:</b>{' '}
                {[
                  ringkasan.tanpaWa > 0 && `${ringkasan.tanpaWa} kost belum ada kontak WhatsApp`,
                  ringkasan.tanpaMaps > 0 && `${ringkasan.tanpaMaps} kost belum ada link Google Maps`,
                  ringkasan.tanpaFoto > 0 && `${ringkasan.tanpaFoto} kost belum memiliki foto kamar`,
                  ringkasan.perluCekUlang > 0 &&
                    `${ringkasan.perluCekUlang} data kost berusia lebih dari 6 bulan dan disarankan untuk diverifikasi ulang`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                .
              </div>
            )}
        </div>
      </div>
    </div>
  );
}