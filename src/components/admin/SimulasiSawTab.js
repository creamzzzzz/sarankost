'use client';

import { useState, useMemo, useEffect } from 'react';
import {
  hitungSAW,
  format4Desimal,
  ambilDaftarItemKriteria,
  VALID_FASILITAS,
  VALID_KEAMANAN,
} from '@/lib/saw';

const STORAGE_FASILITAS_KEY = 'pilihkost_daftar_fasilitas_v1';
const STORAGE_ITEM_MAP_KEY = 'pilihkost_daftar_item_kriteria_v1';

// Bobot pengujian pada Jurnal Bab III.B.4 & Tabel 6
const BOBOT_JURNAL_DEFAULT = {
  C1: 30,
  C2: 20,
  C3: 15,
  C4: 15,
  C5: 20,
};

const BOBOT_KUESIONER_DEFAULT = {
  C1: 25,
  C2: 20,
  C3: 15,
  C4: 20,
  C5: 20,
};

const BOBOT_RATA_RATA_DEFAULT = {
  C1: 28,
  C2: 22,
  C3: 12,
  C4: 18,
  C5: 20,
};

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

function hitungBobotPreset(listKriteria, jenisPreset) {
  if (!listKriteria || listKriteria.length === 0) return {};

  const rawValues = listKriteria.map((k) => {
    const kode = String(k.kode || '').toUpperCase();
    if (jenisPreset === 'jurnal') {
      return BOBOT_JURNAL_DEFAULT[kode] ?? 15;
    }
    if (jenisPreset === 'rata_rata') {
      return BOBOT_RATA_RATA_DEFAULT[kode] ?? (Number(k.bobot_default ?? k.bobot) || 20);
    }
    return Number(k.bobot_default ?? k.bobot) || BOBOT_KUESIONER_DEFAULT[kode] || 20;
  });

  const totalRaw = rawValues.reduce((acc, v) => acc + v, 0);
  if (totalRaw <= 0) {
    const rata = Math.floor(100 / listKriteria.length);
    const hasil = {};
    listKriteria.forEach((k, idx) => {
      hasil[k.kode] =
        idx === 0 ? 100 - rata * (listKriteria.length - 1) : rata;
    });
    return hasil;
  }

  const normalized = rawValues.map((v) => Math.round((v / totalRaw) * 100));
  const diff = 100 - normalized.reduce((acc, v) => acc + v, 0);
  if (diff !== 0 && normalized.length > 0) {
    normalized[0] = Math.max(0, normalized[0] + diff);
  }

  const hasil = {};
  listKriteria.forEach((k, idx) => {
    hasil[k.kode] = normalized[idx];
  });
  return hasil;
}

export default function SimulasiSawTab({ alternatif = [], kriteria = [] }) {
  const [mounted, setMounted] = useState(false);
  const [kelompokFilter, setKelompokFilter] = useState('Putri');
  const [preset, setPreset] = useState('jurnal');
  const [localItemMap, setLocalItemMap] = useState({});
  const [bobotPersen, setBobotPersen] = useState(() =>
    hitungBobotPreset(kriteria, 'jurnal')
  );

  useEffect(() => {
    setMounted(true);
  }, []);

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

  useEffect(() => {
    if (preset === 'jurnal' || preset === 'kuesioner' || preset === 'rata_rata') {
      setBobotPersen(hitungBobotPreset(kriteria, preset));
    } else {
      setBobotPersen((prev) => {
        const updated = {};
        kriteria.forEach((k) => {
          updated[k.kode] = prev[k.kode] ?? 0;
        });
        return updated;
      });
    }
  }, [kriteria, preset]);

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

      return {
        ...c,
        kodeUpper,
        displayKode: `C${idx + 1}`,
        daftar_item: daftarItem,
        daftarItem,
      };
    });
  }, [kriteria, localItemMap]);

  const handlePreset = (jenis) => {
    setPreset(jenis);
    if (jenis === 'jurnal' || jenis === 'kuesioner' || jenis === 'rata_rata') {
      setBobotPersen(hitungBobotPreset(kriteria, jenis));
    }
  };

  const handleSliderChange = (kode, val) => {
    setPreset('kustom');
    setBobotPersen((prev) => ({ ...prev, [kode]: Number(val) }));
  };

  const totalPersen = useMemo(() => {
    return kriteria.reduce((sum, k) => sum + Number(bobotPersen[k.kode] || 0), 0);
  }, [kriteria, bobotPersen]);

  const bobotDesimal = useMemo(() => {
    const obj = {};
    kriteria.forEach((k) => {
      const kodeUpper = String(k.kode || '').toUpperCase();
      obj[kodeUpper] = Number(bobotPersen[k.kode] || 0) / 100;
    });
    return obj;
  }, [kriteria, bobotPersen]);

  const alternatifKelompok = useMemo(() => {
    if (kelompokFilter === 'Putri') {
      return alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putri'
      );
    }
    if (kelompokFilter === 'Putra/Campur') {
      return alternatif.filter((k) =>
        ['putra', 'campur'].includes(String(k.jenis_kost || '').trim().toLowerCase())
      );
    }
    return alternatif;
  }, [alternatif, kelompokFilter]);

  const hasilSAW = useMemo(() => {
    if (alternatifKelompok.length === 0 || kriteriaEnriched.length === 0) return [];
    return hitungSAW(alternatifKelompok, kriteriaEnriched, bobotDesimal);
  }, [alternatifKelompok, kriteriaEnriched, bobotDesimal]);

  const formatInfoMentah = (crit, valMentah) => {
    const k = crit.kodeUpper;
    const num = Number(valMentah ?? 0);
    if (k === 'C1') return formatRupiah(num);
    if (k === 'C2') return `${num} m`;
    if (k === 'C3') return num.toFixed(1).replace('.', ',');
    if (crit.daftarItem && crit.daftarItem.length > 0) {
      return `${num}/${crit.daftarItem.length}`;
    }
    return String(num);
  };

  if (!mounted) {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold text-[#183626]">Simulasi SAW</h1>
        <div className="rounded-2xl border-2 border-[#183626] bg-white px-5 py-4 text-xs text-[#4A5D52]">
          Memuat simulasi SAW...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-[#183626]">Simulasi SAW</h1>

      <div className="rounded-2xl border-2 border-[#183626] bg-white px-5 py-3.5 text-xs text-[#4A5D52]">
        Simulasi perhitungan SAW (konversi skala 1–5, normalisasi 4 desimal tanpa pembulatan, serta pemisahan kelompok Putri dan Putra/Campur sesuai jurnal).
      </div>

      {/* Pemilih Kelompok Penghuni */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#183626] bg-white px-5 py-3.5 shadow-[0_4px_0_#1B5E3A]">
        <div>
          <h2 className="text-xs font-extrabold text-[#183626]">
            Kelompok penghuni yang dihitung
          </h2>
          <p className="text-[11px] text-[#4A5D52]">
            Pemisahan kelompok menjaga nilai acuan Min dan Max tidak saling memengaruhi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['Putri', 'Putra/Campur', 'Semua'].map((opsi) => (
            <button
              key={opsi}
              type="button"
              onClick={() => setKelompokFilter(opsi)}
              className={`rounded-full border border-[#183626] px-4 py-1 text-xs font-extrabold transition ${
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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Panel Kiri: Bobot Simulasi */}
        <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-5">
          <h2 className="text-sm font-extrabold text-[#183626]">Bobot simulasi</h2>

          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { id: 'jurnal', label: 'Jurnal (30/20/15/15/20)' },
              { id: 'kuesioner', label: 'Kuesioner' },
              { id: 'rata_rata', label: 'Rata-rata pengguna' },
              { id: 'kustom', label: 'Kustom' },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handlePreset(btn.id)}
                className={`rounded-full border border-[#183626] px-3.5 py-1 text-xs font-bold transition ${
                  preset === btn.id
                    ? 'bg-[#F7D02C] text-[#183626]'
                    : 'bg-white text-[#183626]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="mt-5 space-y-4">
            {kriteria.map((item, idx) => (
              <div key={item.id || item.kode}>
                <div className="flex justify-between text-xs font-extrabold text-[#183626]">
                  <span>
                    C{idx + 1} · {item.nama || item.nama_kriteria} —{' '}
                    {bobotPersen[item.kode] ?? 0}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={bobotPersen[item.kode] ?? 0}
                  onChange={(e) => handleSliderChange(item.kode, e.target.value)}
                  className="mt-1.5 w-full cursor-pointer accent-[#1B5E3A]"
                />
              </div>
            ))}
          </div>

          <div className="mt-5">
            <span
              className={`inline-block rounded-full px-4 py-1 text-xs font-extrabold text-white ${
                totalPersen === 100 ? 'bg-[#1B5E3A]' : 'bg-red-600'
              }`}
            >
              Total {totalPersen}% — {totalPersen === 100 ? 'valid' : 'harus 100%'}
            </span>
          </div>
        </div>

        {/* Panel Kanan: 3 Tahap Perhitungan SAW */}
        <div className="space-y-5 lg:col-span-7">
          {hasilSAW.length === 0 ? (
            <div className="rounded-2xl border-2 border-[#183626] bg-white p-6 text-center text-xs font-semibold text-[#4A5D52] shadow-[0_4px_0_#1B5E3A]">
              Belum ada data alternatif pada kelompok <b>{kelompokFilter}</b>.
            </div>
          ) : (
            <>
              {/* 1. Matriks Keputusan (X) — Skala 1–5 */}
              <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                <h3 className="text-sm font-extrabold text-[#183626]">
                  1. Matriks keputusan (X) — rating kecocokan skala 1–5
                </h3>
                <p className="text-[11px] text-[#5C6F64]">
                  Angka utama adalah rating skala 1–5 jurnal; teks kecil di bawahnya adalah data mentah.
                </p>
                <table className="mt-3 w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#183626]">
                      <th className="py-2 font-extrabold">Alternatif</th>
                      {kriteriaEnriched.map((c) => (
                        <th
                          key={c.id || c.kode}
                          title={c.nama || c.nama_kriteria}
                          className="py-2 font-extrabold"
                        >
                          {c.displayKode}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                    {hasilSAW.map((k) => {
                      const skalaMap = k.nilai || {};
                      const mentahMap = k.nilai_mentah || {};
                      return (
                        <tr key={k.id}>
                          <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                          {kriteriaEnriched.map((c) => (
                            <td key={c.id || c.kode} className="py-2">
                              <span className="font-extrabold text-[#183626]">
                                {skalaMap[c.kodeUpper] ?? 0}
                              </span>
                              <span className="block text-[10px] text-[#5C6F64]">
                                ({formatInfoMentah(c, mentahMap[c.kodeUpper])})
                              </span>
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* 2. Normalisasi (R) */}
              <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                <h3 className="text-sm font-extrabold text-[#183626]">2. Normalisasi (R)</h3>
                <p className="text-[11px] text-[#5C6F64]">
                  Benefit: x/max. Cost: min/x (4 desimal tanpa pembulatan).
                </p>
                <table className="mt-3 w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#183626]">
                      <th className="py-2 font-extrabold">Alternatif</th>
                      {kriteriaEnriched.map((c) => (
                        <th
                          key={c.id || c.kode}
                          title={c.nama || c.nama_kriteria}
                          className="py-2 font-extrabold"
                        >
                          {c.displayKode}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                    {hasilSAW.map((k) => (
                      <tr key={k.id}>
                        <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                        {kriteriaEnriched.map((c) => (
                          <td key={c.id || c.kode} className="py-2">
                            {format4Desimal(k.normalisasi?.[c.kodeUpper] ?? 0)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 3. Skor Akhir dan Peringkat (V) */}
              <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                <h3 className="text-sm font-extrabold text-[#183626]">
                  3. Skor akhir dan peringkat (V) — {kelompokFilter}
                </h3>
                <table className="mt-3 w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#183626]">
                      <th className="py-2 font-extrabold">Peringkat</th>
                      <th className="py-2 font-extrabold">Alternatif</th>
                      <th className="py-2 font-extrabold">Skor Akhir (V)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                    {hasilSAW.map((k, idx) => (
                      <tr key={k.id}>
                        <td className="py-2 font-extrabold text-[#183626]">#{idx + 1}</td>
                        <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                        <td className="py-2 font-extrabold text-[#183626]">
                          {format4Desimal(k.skor_akhir ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}