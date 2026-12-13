'use client';

import { useState, useMemo, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import {
  hitungSAW,
  format4Desimal,
  ambilDaftarItemKriteria,
  VALID_FASILITAS,
  VALID_KEAMANAN,
} from '@/lib/saw';

const STORAGE_FASILITAS_KEY = 'pilihkost_daftar_fasilitas_v1';
const STORAGE_ITEM_MAP_KEY = 'pilihkost_daftar_item_kriteria_v1';

// Cadangan bobot rata-rata jika tabel sesi_pengguna belum memiliki data
const BOBOT_RATA_RATA_FALLBACK = {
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

function parseBobotLog(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
}

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function normalisasiKe100(listKriteria, rawValues) {
  const totalRaw = rawValues.reduce((acc, v) => acc + v, 0);
  if (totalRaw <= 0) {
    const rata = Math.floor(100 / listKriteria.length);
    const hasil = {};
    listKriteria.forEach((k, idx) => {
      hasil[k.kode] = idx === 0 ? 100 - rata * (listKriteria.length - 1) : rata;
    });
    return hasil;
  }

  // Pembulatan sisa terbesar agar total bobot selalu tepat 100%
  const exact = rawValues.map((v) => (v / totalRaw) * 100);
  const floored = exact.map((v) => Math.floor(v));
  const sisa = 100 - floored.reduce((acc, v) => acc + v, 0);
  const urutanSisa = exact
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < sisa; i++) {
    floored[urutanSisa[i % urutanSisa.length].idx] += 1;
  }

  const hasil = {};
  listKriteria.forEach((k, idx) => {
    hasil[k.kode] = floored[idx];
  });
  return hasil;
}

function hitungRataRataPengguna(listKriteria, logs = []) {
  if (!listKriteria || listKriteria.length === 0) {
    return { bobot: {}, jumlahSesi: 0 };
  }

  const parsedLogs = (Array.isArray(logs) ? logs : [])
    .map((row) =>
      parseBobotLog(
        row?.preferensi_bobot ?? row?.bobot_preferensi ?? row?.bobot ?? row?.preferensi
      )
    )
    .filter((obj) => {
      if (!obj) return false;
      return listKriteria.some((k) => {
        const kodeUpper = String(k.kode || '').toUpperCase();
        const val = obj[kodeUpper] ?? obj[k.kode] ?? obj[kodeUpper.toLowerCase()];
        return val !== undefined && val !== null && !isNaN(Number(val));
      });
    });

  if (parsedLogs.length > 0) {
    const avgValues = listKriteria.map((k) => {
      const kodeUpper = String(k.kode || '').toUpperCase();
      let total = 0;
      let count = 0;

      parsedLogs.forEach((obj) => {
        const rawVal = obj[kodeUpper] ?? obj[k.kode] ?? obj[kodeUpper.toLowerCase()];
        if (rawVal !== undefined && rawVal !== null && !isNaN(Number(rawVal))) {
          total += Number(rawVal);
          count += 1;
        }
      });

      return count > 0 ? total / count : 0;
    });

    return {
      bobot: normalisasiKe100(listKriteria, avgValues),
      jumlahSesi: parsedLogs.length,
    };
  }

  const fallbackValues = listKriteria.map((k) => {
    const kodeUpper = String(k.kode || '').toUpperCase();
    return BOBOT_RATA_RATA_FALLBACK[kodeUpper] ?? (Number(k.bobot_default ?? k.bobot) || 15);
  });

  return {
    bobot: normalisasiKe100(listKriteria, fallbackValues),
    jumlahSesi: 0,
  };
}

export default function SimulasiSawTab({ alternatif = [], kriteria = [], logPencarian = null }) {
  const [mounted, setMounted] = useState(false);
  const [kelompokFilter, setKelompokFilter] = useState('Putri');
  const [modeBobot, setModeBobot] = useState('rata_rata'); // 'rata_rata' | 'manual'
  const [logsDb, setLogsDb] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [localItemMap, setLocalItemMap] = useState({});
  const [bobotManual, setBobotManual] = useState(() =>
    hitungRataRataPengguna(kriteria, Array.isArray(logPencarian) ? logPencarian : []).bobot
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  // Bangun daftar tombol jenis kost secara dinamis berdasarkan data yang tersedia di alternatif
  const daftarKelompokTersedia = useMemo(() => {
    const urutanBaku = ['Putri', 'Putra', 'Campur'];
    const ditemukan = new Map();

    (alternatif || []).forEach((k) => {
      const raw = String(k.jenis_kost || '').trim();
      if (!raw) return;
      const lower = raw.toLowerCase();
      if (lower === 'putri') ditemukan.set('putri', 'Putri');
      else if (lower === 'putra') ditemukan.set('putra', 'Putra');
      else if (lower === 'campur') ditemukan.set('campur', 'Campur');
      else if (!ditemukan.has(lower)) ditemukan.set(lower, raw);
    });

    const hasil = [];
    urutanBaku.forEach((label) => {
      const key = label.toLowerCase();
      if (ditemukan.has(key)) {
        hasil.push(ditemukan.get(key));
        ditemukan.delete(key);
      }
    });

    ditemukan.forEach((label) => hasil.push(label));

    if (hasil.length > 1) {
      hasil.push('Semua');
    } else if (hasil.length === 0) {
      hasil.push('Semua');
    }

    return hasil;
  }, [alternatif]);

  useEffect(() => {
    if (
      daftarKelompokTersedia.length > 0 &&
      !daftarKelompokTersedia.includes(kelompokFilter)
    ) {
      setKelompokFilter(daftarKelompokTersedia[0]);
    }
  }, [daftarKelompokTersedia, kelompokFilter]);

  const filterAktif = daftarKelompokTersedia.includes(kelompokFilter)
    ? kelompokFilter
    : daftarKelompokTersedia[0] || 'Semua';

  // Ambil riwayat preferensi pengguna dari tabel sesi_pengguna di Supabase jika tidak dikirim via props
  useEffect(() => {
    if (Array.isArray(logPencarian)) {
      setLogsDb(logPencarian);
      return;
    }

    let aktif = true;
    const fetchLogs = async () => {
      setLoadingLogs(true);
      try {
        const { data, error } = await supabase.from('sesi_pengguna').select('*');
        if (!error && Array.isArray(data) && aktif) {
          setLogsDb(data);
        }
      } catch {
        // Tetap gunakan fallback jika tabel belum tersedia atau kosong
      } finally {
        if (aktif) setLoadingLogs(false);
      }
    };

    fetchLogs();
    return () => {
      aktif = false;
    };
  }, [logPencarian]);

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

  const hasilRataRata = useMemo(
    () => hitungRataRataPengguna(kriteria, logsDb),
    [kriteria, logsDb]
  );

  useEffect(() => {
    if (modeBobot === 'rata_rata') {
      setBobotManual(hasilRataRata.bobot);
    } else {
      setBobotManual((prev) => {
        const updated = {};
        kriteria.forEach((k) => {
          updated[k.kode] = prev[k.kode] ?? hasilRataRata.bobot[k.kode] ?? 0;
        });
        return updated;
      });
    }
  }, [kriteria, modeBobot, hasilRataRata]);

  // Pada mode rata-rata, bobot langsung diambil dari hasil perhitungan sistem (terkunci & akurat)
  const bobotAktif = modeBobot === 'rata_rata' ? hasilRataRata.bobot : bobotManual;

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

  const handlePilihMode = (mode) => {
    setModeBobot(mode);
    if (mode === 'rata_rata') {
      setBobotManual(hasilRataRata.bobot);
    } else {
      setBobotManual((prev) => {
        const updated = {};
        kriteria.forEach((k) => {
          updated[k.kode] = prev[k.kode] ?? hasilRataRata.bobot[k.kode] ?? 0;
        });
        return updated;
      });
    }
  };

  const handleSliderChange = (kode, val) => {
    if (modeBobot !== 'manual') return;
    setBobotManual((prev) => ({ ...prev, [kode]: Number(val) }));
  };

  const totalPersen = useMemo(() => {
    return kriteria.reduce((sum, k) => sum + Number(bobotAktif[k.kode] || 0), 0);
  }, [kriteria, bobotAktif]);

  const bobotDesimal = useMemo(() => {
    const obj = {};
    kriteria.forEach((k) => {
      const kodeUpper = String(k.kode || '').toUpperCase();
      obj[kodeUpper] = Number(bobotAktif[k.kode] || 0) / 100;
    });
    return obj;
  }, [kriteria, bobotAktif]);

  const alternatifKelompok = useMemo(() => {
    if (filterAktif === 'Semua') {
      return alternatif;
    }
    const targetLower = String(filterAktif).trim().toLowerCase();
    return alternatif.filter(
      (k) => String(k.jenis_kost || '').trim().toLowerCase() === targetLower
    );
  }, [alternatif, filterAktif]);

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
        Simulasi perhitungan SAW berdasarkan rata-rata preferensi pengguna atau pengaturan bobot manual pada kelompok penghuni yang dipilih.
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
          {daftarKelompokTersedia.map((opsi) => (
            <button
              key={opsi}
              type="button"
              onClick={() => setKelompokFilter(opsi)}
              className={`rounded-full border border-[#183626] px-4 py-1 text-xs font-extrabold transition ${
                filterAktif === opsi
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
              { id: 'rata_rata', label: 'Rata-rata pengguna' },
              { id: 'manual', label: 'Bobot manual' },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handlePilihMode(btn.id)}
                className={`rounded-full border border-[#183626] px-3.5 py-1 text-xs font-bold transition ${
                  modeBobot === btn.id
                    ? 'bg-[#F7D02C] text-[#183626]'
                    : 'bg-white text-[#183626] hover:bg-slate-100'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <p className="mt-2.5 text-[11px] text-[#5C6F64]">
            {modeBobot === 'rata_rata'
              ? loadingLogs
                ? 'Menghitung rata-rata dari riwayat sesi pengguna...'
                : hasilRataRata.jumlahSesi > 0
                ? `Dihitung otomatis oleh sistem dari rata-rata ${hasilRataRata.jumlahSesi} sesi pengguna (tidak dapat digeser). Pilih "Bobot manual" untuk simulasi bebas.`
                : 'Belum ada riwayat sesi pengguna; menampilkan bobot bawaan sistem secara otomatis (tidak dapat digeser). Pilih "Bobot manual" untuk simulasi bebas.'
              : 'Geser slider di bawah untuk mencoba simulasi persentase bobot tiap kriteria secara manual.'}
          </p>

          <div className="mt-4 space-y-4">
            {kriteria.map((item, idx) => {
              const nilaiPersen = bobotAktif[item.kode] ?? 0;
              return (
                <div key={item.id || item.kode}>
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#183626]">
                    <span>
                      C{idx + 1} · {item.nama || item.nama_kriteria} — {nilaiPersen}%
                    </span>
                    {modeBobot === 'rata_rata' && (
                      <span className="shrink-0 rounded-full bg-[#DCEAD7] px-2 py-0.5 text-[10px] font-bold text-[#183626]">
                        Otomatis
                      </span>
                    )}
                  </div>

                  {modeBobot === 'rata_rata' ? (
                    <div
                      aria-readonly="true"
                      className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
                    >
                      <div
                        className="h-full rounded-full bg-[#1B5E3A] transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, nilaiPersen))}%` }}
                      />
                    </div>
                  ) : (
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={nilaiPersen}
                      onChange={(e) => handleSliderChange(item.kode, e.target.value)}
                      className="mt-1.5 w-full cursor-pointer accent-[#1B5E3A]"
                    />
                  )}
                </div>
              );
            })}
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
              Belum ada data alternatif pada kelompok <b>{filterAktif}</b>.
            </div>
          ) : (
            <>
              {/* 1. Matriks Keputusan (X) — Skala 1–5 */}
              <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                <h3 className="text-sm font-extrabold text-[#183626]">
                  1. Matriks keputusan (X) — rating kecocokan skala 1–5
                </h3>
                <p className="text-[11px] text-[#5C6F64]">
                  Angka utama adalah rating skala 1–5; teks kecil di bawahnya adalah data mentah.
                </p>
                <table className="mt-3 w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#183626]">
                      <th className="py-2 pr-4 font-extrabold whitespace-nowrap">Alternatif</th>
                      {kriteriaEnriched.map((c) => (
                        <th
                          key={c.id || c.kode}
                          title={c.nama || c.nama_kriteria}
                          className="py-2 pr-4 font-extrabold whitespace-nowrap"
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
                          <td className="py-2 pr-4 font-semibold text-[#183626] whitespace-nowrap">
                            {k.nama_kost}
                          </td>
                          {kriteriaEnriched.map((c) => (
                            <td key={c.id || c.kode} className="py-2 pr-4 whitespace-nowrap">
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
                      <th className="py-2 pr-4 font-extrabold whitespace-nowrap">Alternatif</th>
                      {kriteriaEnriched.map((c) => (
                        <th
                          key={c.id || c.kode}
                          title={c.nama || c.nama_kriteria}
                          className="py-2 pr-4 font-extrabold whitespace-nowrap"
                        >
                          {c.displayKode}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                    {hasilSAW.map((k) => (
                      <tr key={k.id}>
                        <td className="py-2 pr-4 font-semibold text-[#183626] whitespace-nowrap">
                          {k.nama_kost}
                        </td>
                        {kriteriaEnriched.map((c) => (
                          <td key={c.id || c.kode} className="py-2 pr-4 whitespace-nowrap">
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
                  3. Skor akhir dan peringkat (V) — {filterAktif}
                </h3>
                <table className="mt-3 w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#183626]">
                      <th className="py-2 pr-4 font-extrabold whitespace-nowrap">Peringkat</th>
                      <th className="py-2 pr-4 font-extrabold whitespace-nowrap">Alternatif</th>
                      <th className="py-2 font-extrabold whitespace-nowrap">Skor Akhir (V)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                    {hasilSAW.map((k, idx) => (
                      <tr key={k.id}>
                        <td className="py-2 pr-4 font-extrabold text-[#183626] whitespace-nowrap">
                          #{idx + 1}
                        </td>
                        <td className="py-2 pr-4 font-semibold text-[#183626] whitespace-nowrap">
                          {k.nama_kost}
                        </td>
                        <td className="py-2 font-extrabold text-[#183626] whitespace-nowrap">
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