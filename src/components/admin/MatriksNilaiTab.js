'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  ambilDaftarItemKriteria,
  ambilNilaiMentahAlternatif,
  ambilNilaiAlternatif,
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

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

export default function MatriksNilaiTab({ alternatif = [], kriteria = [] }) {
  const [localItemMap, setLocalItemMap] = useState({});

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

  const kriteriaEnriched = useMemo(() => {
    return (kriteria || []).map((c, idx) => {
      const kodeUpper = String(c.kode || '').trim().toUpperCase();
      const dariDb =
        parseDaftarItem(c.daftar_item) ||
        (kodeUpper === 'C4' ? parseDaftarItem(c.daftar_fasilitas) : null);
      const dariLocal =
        Array.isArray(localItemMap[kodeUpper]) && localItemMap[kodeUpper].length > 0
          ? localItemMap[kodeUpper]
          : null;
      const daftarItem =
        dariDb ||
        dariLocal ||
        ambilDaftarItemKriteria(c) ||
        (kodeUpper === 'C4'
          ? VALID_FASILITAS
          : kodeUpper === 'C5'
          ? VALID_KEAMANAN
          : null);

      const attrRaw = String(c.atribut || c.jenis || c.tipe || '').toLowerCase();
      const isCost = attrRaw ? attrRaw === 'cost' : ['C1', 'C2'].includes(kodeUpper);

      return {
        ...c,
        kodeUpper,
        displayKode: `C${idx + 1}`,
        namaTampil: c.nama || c.nama_kriteria || `C${idx + 1}`,
        isCost,
        daftar_item: daftarItem,
        daftarItem,
        satuanTampil:
          daftarItem && daftarItem.length > 0
            ? `skor 0–${daftarItem.length}`
            : c.satuan || '',
      };
    });
  }, [kriteria, localItemMap]);

  const formatTampilanMentah = (kost, crit) => {
    const val = ambilNilaiMentahAlternatif(kost, crit.kodeUpper, crit);
    if (crit.kodeUpper === 'C1') return formatRupiah(val);
    if (crit.kodeUpper === 'C2') return `${val} m`;
    if (crit.kodeUpper === 'C3') return Number(val).toFixed(1).replace('.', ',');
    if (crit.daftarItem && crit.daftarItem.length > 0) {
      return `${val} / ${crit.daftarItem.length}`;
    }
    return `${val} ${crit.satuanTampil || ''}`.trim();
  };

  // Hitung nilai acuan Min (Cost) dan Max (Benefit) dari Matriks Keputusan X (skala 1–5)
  const acuanKolomX = useMemo(() => {
    const map = {};
    kriteriaEnriched.forEach((c) => {
      const semuaX = alternatif.map((kost) =>
        Number(ambilNilaiAlternatif(kost, c.kodeUpper, c) || 0)
      );
      if (c.isCost) {
        const positif = semuaX.filter((v) => v > 0);
        map[c.kodeUpper] = positif.length > 0 ? `Min = ${Math.min(...positif)}` : 'Min = 0';
      } else {
        map[c.kodeUpper] = semuaX.length > 0 ? `Max = ${Math.max(...semuaX)}` : 'Max = 0';
      }
    });
    return map;
  }, [alternatif, kriteriaEnriched]);

  const totalCells = alternatif.length * kriteriaEnriched.length;
  const costKriteria = kriteriaEnriched.filter((c) => c.isCost);
  const adaNol = alternatif.some((kost) =>
    costKriteria.some((c) => ambilNilaiMentahAlternatif(kost, c.kodeUpper, c) <= 0)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#183626]">Matriks nilai</h1>
          <p className="text-xs text-[#4A5D52]">
            Data mentah alternatif beserta hasil konversi ke rating kecocokan (skala 1–5) sesuai metode SAW pada jurnal.
          </p>
        </div>
      </div>

      {/* Tabel 1: Data Mentah Alternatif */}
      <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-4 sm:p-5 shadow-[0_4px_0_#1B5E3A]">
        <div className="mb-3">
          <h2 className="text-sm font-extrabold text-[#183626]">
            1. Data mentah alternatif
          </h2>
          <p className="text-[11px] text-[#4A5D52]">
            Nilai asli tiap kost sebelum dikonversi ke skala tingkat kepentingan 1–5.
          </p>
        </div>

        <table className="w-full min-w-[680px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#183626]">
              <th className="py-2.5 pr-4 pl-0 font-extrabold whitespace-nowrap align-top">
                Alternatif
              </th>
              <th className="px-3 py-2.5 font-extrabold whitespace-nowrap align-top">
                Tipe
              </th>
              {kriteriaEnriched.map((c) => (
                <th
                  key={c.id || c.kode}
                  className="px-3 py-2.5 font-extrabold whitespace-nowrap align-top last:pr-0"
                >
                  {c.displayKode} {c.namaTampil}
                  <span className="mt-0.5 block font-normal text-[#4A5D52]">
                    {c.isCost ? 'Cost' : 'Benefit'}
                    {c.satuanTampil ? `, ${c.satuanTampil}` : ''}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[#183626]">
            {alternatif.map((kost) => (
              <tr key={kost.id}>
                <td className="py-3 pr-4 pl-0 min-w-[150px] font-extrabold whitespace-nowrap">
                  {kost.nama_kost}
                </td>
                <td className="px-3 py-3 text-[#4A5D52] whitespace-nowrap">
                  {kost.jenis_kost || '-'}
                </td>
                {kriteriaEnriched.map((c) => (
                  <td
                    key={c.id || c.kode}
                    className="px-3 py-3 font-semibold whitespace-nowrap last:pr-0"
                  >
                    {formatTampilanMentah(kost, c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tabel 2: Matriks Keputusan (X) Skala 1–5 */}
      <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-4 sm:p-5 shadow-[0_4px_0_#1B5E3A]">
        <div className="mb-3">
          <h2 className="text-sm font-extrabold text-[#183626]">
            2. Matriks keputusan / rating kecocokan (X) — skala 1–5
          </h2>
          <p className="text-[11px] text-[#4A5D52]">
            Hasil konversi berdasarkan tabel nilai kepentingan (1 = terendah / termurah / terdekat, 5 = tertinggi / termahal / terjauh).
          </p>
        </div>

        <table className="w-full min-w-[600px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#183626]">
              <th className="py-2.5 pr-4 pl-0 font-extrabold whitespace-nowrap align-top">
                Alternatif
              </th>
              {kriteriaEnriched.map((c) => (
                <th
                  key={c.id || c.kode}
                  className="px-3 py-2.5 font-extrabold whitespace-nowrap align-top last:pr-0"
                >
                  {c.displayKode} ({c.isCost ? 'Cost' : 'Benefit'})
                  <span className="mt-0.5 block font-semibold text-[#1B5E3A]">
                    {acuanKolomX[c.kodeUpper]}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[#183626]">
            {alternatif.map((kost) => (
              <tr key={kost.id}>
                <td className="py-3 pr-4 pl-0 min-w-[150px] font-extrabold whitespace-nowrap">
                  {kost.nama_kost}
                </td>
                {kriteriaEnriched.map((c) => (
                  <td
                    key={c.id || c.kode}
                    className="px-3 py-3 font-bold whitespace-nowrap last:pr-0"
                  >
                    {ambilNilaiAlternatif(kost, c.kodeUpper, c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Kartu Status */}
      <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
        <h3 className="text-sm font-extrabold text-[#183626]">Status</h3>
        <p className="mt-1 text-xs text-[#4A5D52]">
          {alternatif.length} alternatif × {kriteriaEnriched.length} kriteria (untuk mengubah nilai, gunakan tombol <b>Ubah</b> di tab <b>Alternatif</b>)
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="rounded-full bg-[#1B5E3A] px-3.5 py-1 text-[11px] font-bold text-white">
            {totalCells} dari {totalCells} terisi
          </span>
          <span
            className={`rounded-full px-3.5 py-1 text-[11px] font-bold text-white ${
              !adaNol ? 'bg-[#1B5E3A]' : 'bg-red-600'
            }`}
          >
            {!adaNol ? 'Nilai cost tidak 0' : 'Ada nilai cost bernilai 0'}
          </span>
        </div>
      </div>
    </div>
  );
}