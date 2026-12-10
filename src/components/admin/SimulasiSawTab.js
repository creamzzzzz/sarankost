'use client';

import { useState, useMemo, useEffect } from 'react';
import { hitungSAW, format4Desimal } from '@/lib/saw';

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

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function hitungBobotPreset(listKriteria, jenisPreset) {
  if (!listKriteria || listKriteria.length === 0) return {};

  const rawValues = listKriteria.map((k) => {
    const kode = String(k.kode || '').toUpperCase();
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
  const [preset, setPreset] = useState('kuesioner');
  const [bobotPersen, setBobotPersen] = useState(() =>
    hitungBobotPreset(kriteria, 'kuesioner')
  );

  useEffect(() => {
    if (preset === 'kuesioner' || preset === 'rata_rata') {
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

  const handlePreset = (jenis) => {
    setPreset(jenis);
    if (jenis === 'kuesioner' || jenis === 'rata_rata') {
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

  const hasilSAW = useMemo(() => {
    if (alternatif.length === 0 || kriteria.length === 0) return [];
    return hitungSAW(alternatif, kriteria, bobotDesimal);
  }, [alternatif, kriteria, bobotDesimal]);

  const formatNilaiX = (kode, val) => {
    const k = String(kode || '').toUpperCase();
    const num = Number(val ?? 0);
    if (k === 'C1') return formatRupiah(num);
    if (k === 'C3') return num.toFixed(1).replace('.', ',');
    return num;
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-[#183626]">Simulasi SAW</h1>

      <div className="rounded-2xl border-2 border-[#183626] bg-white px-5 py-3.5 text-xs text-[#4A5D52]">
        Simulasi untuk memeriksa perhitungan (4 angka di belakang koma tanpa pembulatan). Bukan rekomendasi untuk pengguna tertentu.
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Panel Kiri: Bobot Simulasi */}
        <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-5">
          <h2 className="text-sm font-extrabold text-[#183626]">Bobot simulasi</h2>

          <div className="mt-3 flex flex-wrap gap-2">
            {[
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
                  className="mt-1.5 w-full accent-[#1B5E3A] cursor-pointer"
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
          {/* 1. Matriks Keputusan (X) */}
          <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
            <h3 className="text-sm font-extrabold text-[#183626]">1. Matriks keputusan (X)</h3>
            <table className="mt-3 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[#183626]">
                  <th className="py-2 font-extrabold">Alternatif</th>
                  {kriteria.map((c, idx) => (
                    <th
                      key={c.id || c.kode}
                      title={c.nama || c.nama_kriteria}
                      className="py-2 font-extrabold"
                    >
                      C{idx + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                {hasilSAW.map((k) => {
                  const kodeUpperMap = k.nilai || {};
                  return (
                    <tr key={k.id}>
                      <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                      {kriteria.map((c) => {
                        const ku = String(c.kode || '').toUpperCase();
                        return (
                          <td key={c.id || c.kode} className="py-2">
                            {formatNilaiX(ku, kodeUpperMap[ku])}
                          </td>
                        );
                      })}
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
                  {kriteria.map((c, idx) => (
                    <th
                      key={c.id || c.kode}
                      title={c.nama || c.nama_kriteria}
                      className="py-2 font-extrabold"
                    >
                      C{idx + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                {hasilSAW.map((k) => (
                  <tr key={k.id}>
                    <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                    {kriteria.map((c) => {
                      const ku = String(c.kode || '').toUpperCase();
                      return (
                        <td key={c.id || c.kode} className="py-2">
                          {format4Desimal(k.normalisasi?.[ku] ?? 0)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 3. Skor Akhir dan Peringkat (V) */}
          <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
            <h3 className="text-sm font-extrabold text-[#183626]">
              3. Skor akhir dan peringkat (V)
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
        </div>
      </div>
    </div>
  );
}