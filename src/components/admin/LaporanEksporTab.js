'use client';

import { useMemo } from 'react';
import { hitungSAW, format4Desimal } from '@/lib/saw';

const DEFAULT_BOBOT_PERSEN = {
  C1: 25,
  C2: 20,
  C3: 15,
  C4: 20,
  C5: 20,
};

const DEFAULT_SATUAN = {
  C1: 'Rupiah',
  C2: 'meter',
  C3: 'skor 1–5',
  C4: 'skor 0–8',
  C5: 'skor 0–4',
};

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
  bobot = null,
}) {
  // Daftar kriteria aktif yang urut C1, C2, C3... dan sinkron dengan database
  const daftarKriteriaAktif = useMemo(() => {
    const sorted = [...(kriteria || [])].sort((a, b) => {
      const numA = parseInt(String(a.kode || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(String(b.kode || '').replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });

    if (sorted.length > 0) {
      return sorted.map((k, idx) => {
        const kodeUpper = String(k.kode || '').toUpperCase();
        const displayKode = `C${idx + 1}`;
        const attrRaw = String(k.atribut || k.jenis || k.tipe || '').toLowerCase();
        const isCost = attrRaw
          ? attrRaw === 'cost'
          : ['C1', 'C2'].includes(kodeUpper);
        return {
          ...k,
          kode: kodeUpper,
          displayKode,
          namaTampil: k.nama || k.nama_kriteria || displayKode,
          satuanTampil: k.satuan || DEFAULT_SATUAN[kodeUpper] || '',
          isCost,
        };
      });
    }

    return [
      { kode: 'C1', displayKode: 'C1', namaTampil: 'Harga per bulan', satuanTampil: 'Rupiah', isCost: true },
      { kode: 'C2', displayKode: 'C2', namaTampil: 'Jarak ke kampus', satuanTampil: 'meter', isCost: true },
      { kode: 'C3', displayKode: 'C3', namaTampil: 'Kebersihan Lingkungan', satuanTampil: 'skor 1–5', isCost: false },
      { kode: 'C4', displayKode: 'C4', namaTampil: 'Fasilitas', satuanTampil: 'skor 0–8', isCost: false },
      { kode: 'C5', displayKode: 'C5', namaTampil: 'Keamanan', satuanTampil: 'skor 0–4', isCost: false },
    ];
  }, [kriteria]);

  // Bobot simulasi (otomatis dinormalisasi agar total selalu 100%)
  const bobotPersen = useMemo(() => {
    if (daftarKriteriaAktif.length === 0) return {};

    const rawWeights = daftarKriteriaAktif.map((c) => {
      if (bobot && bobot[c.kode] !== undefined && bobot[c.kode] !== null) {
        return { kode: c.kode, val: Number(bobot[c.kode]) || 0 };
      }
      if (Number(c.bobot_default) > 0) {
        return { kode: c.kode, val: Number(c.bobot_default) };
      }
      return { kode: c.kode, val: DEFAULT_BOBOT_PERSEN[c.kode] ?? 20 };
    });

    const total = rawWeights.reduce((sum, item) => sum + item.val, 0) || 1;
    const hasil = {};
    let sumPct = 0;

    rawWeights.forEach((item) => {
      const pct = Math.round((item.val / total) * 100);
      hasil[item.kode] = pct;
      sumPct += pct;
    });

    const firstKode = rawWeights[0].kode;
    hasil[firstKode] = Math.max(0, hasil[firstKode] + (100 - sumPct));
    return hasil;
  }, [daftarKriteriaAktif, bobot]);

  const bobotDesimal = useMemo(() => {
    const obj = {};
    daftarKriteriaAktif.forEach((c) => {
      obj[c.kode] = Number(bobotPersen[c.kode] || 0) / 100;
    });
    return obj;
  }, [daftarKriteriaAktif, bobotPersen]);

  const hasilRanking = useMemo(() => {
    return hitungSAW(alternatif, daftarKriteriaAktif, bobotDesimal);
  }, [alternatif, daftarKriteriaAktif, bobotDesimal]);

  const formatNilaiKriteria = (kost, crit) => {
    const val = Number(kost?.nilai?.[crit.kode] ?? 0);
    const satuanLower = String(crit.satuanTampil || '').toLowerCase();

    if (crit.kode === 'C1' || satuanLower.includes('rupiah') || satuanLower === 'rp') {
      return Number(val).toLocaleString('id-ID');
    }
    if (crit.kode === 'C2' || satuanLower === 'meter') {
      return `${val} m`;
    }
    if (crit.kode === 'C3') {
      return val.toFixed(1).replace('.', ',');
    }
    if (crit.kode === 'C4') {
      return `${val}/8`;
    }
    if (crit.kode === 'C5') {
      return `${val}/4`;
    }
    return `${val}${crit.satuanTampil ? ` ${crit.satuanTampil}` : ''}`;
  };

  const tanggalPeriode = useMemo(() => {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, []);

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
    ];

    const rows = hasilRanking.map((k) => [
      k.kode || '-',
      k.nama_kost || '-',
      k.jenis_kost || '-',
      ...daftarKriteriaAktif.map((c) => Number(k.nilai?.[c.kode] ?? 0)),
    ]);

    downloadCsvFile('sarankost-matriks-nilai.csv', headers, rows);
  };

  const handleUnduhCsvRanking = () => {
    const headers = [
      'Peringkat',
      'Kode',
      'Nama Kost',
      'Tipe',
      ...daftarKriteriaAktif.map(
        (c) => `${c.displayKode} - ${c.namaTampil} (${bobotPersen[c.kode] ?? 0}%)`
      ),
      'Skor Akhir (SAW)',
    ];

    const rows = hasilRanking.map((k, idx) => [
      idx + 1,
      k.kode || '-',
      k.nama_kost || '-',
      k.jenis_kost || '-',
      ...daftarKriteriaAktif.map((c) => formatNilaiKriteria(k, c)),
      format4Desimal(k.skor_akhir),
    ]);

    downloadCsvFile('sarankost-hasil-peringkat-saw.csv', headers, rows);
  };

  const handleCetakPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#183626] print:hidden">
        Laporan &amp; ekspor
      </h1>

      {/* Kartu Aksi Unduh & Cetak */}
      <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] print:hidden">
        <h2 className="text-sm font-extrabold text-[#183626]">Unduh laporan</h2>
        <p className="mt-1 text-xs text-[#4A5D52]">
          Semua laporan mengikuti data kost, kriteria, dan urutan perhitungan saat ini.
        </p>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleUnduhCsvMatriks}
            disabled={hasilRanking.length === 0}
            className="rounded-full border-2 border-[#183626] bg-[#1B5E3A] px-5 py-2 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-50"
          >
            Unduh CSV matriks nilai
          </button>
          <button
            type="button"
            onClick={handleUnduhCsvRanking}
            disabled={hasilRanking.length === 0}
            className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-5 py-2 text-xs font-extrabold text-[#183626] hover:brightness-95 disabled:opacity-50"
          >
            Unduh CSV hasil peringkat SAW
          </button>
          <button
            type="button"
            onClick={handleCetakPdf}
            disabled={hasilRanking.length === 0}
            className="rounded-full border-2 border-[#183626] bg-white px-5 py-2 text-xs font-extrabold text-[#183626] hover:bg-slate-100 disabled:opacity-50"
          >
            Cetak / simpan PDF
          </button>
        </div>
      </div>

      {/* Kartu Pratinjau Laporan */}
      <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] print:border-0 print:p-0 print:shadow-none">
        <p className="text-xs font-extrabold text-[#183626] print:hidden">
          Pratinjau laporan yang akan dicetak
        </p>

        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-5 print:mt-0 print:border-0 print:p-0">
          <h2 className="text-base font-extrabold text-[#183626]">
            SaranKost — Laporan Pemeringkatan Kost (Metode SAW)
          </h2>
          <p className="mt-1 text-xs text-[#4A5D52]">
            Periode: {tanggalPeriode} · Total alternatif: {hasilRanking.length}
          </p>

          {/* Keterangan Nama Kriteria & Bobot Simulasi */}
          <div className="mt-3 rounded-xl border border-slate-200 bg-[#F6F6EE] p-3">
            <p className="text-[11px] font-extrabold text-[#183626]">
              Keterangan Kriteria &amp; Bobot Simulasi (Total 100%)
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {daftarKriteriaAktif.map((c) => (
                <span
                  key={c.kode}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#183626]/30 bg-white px-3 py-1 text-[11px] text-[#183626]"
                >
                  <b className="font-extrabold">{c.displayKode}</b>
                  <span>{c.namaTampil}</span>
                  <span className="text-[#5C6F64]">
                    ({c.isCost ? 'Cost' : 'Benefit'} · {bobotPersen[c.kode] ?? 0}%)
                  </span>
                </span>
              ))}
            </div>
          </div>

          {/* Tabel Peringkat */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-200 text-[#183626]">
                  <th className="py-2.5 pr-3 font-extrabold align-top">Peringkat</th>
                  <th className="py-2.5 pr-3 font-extrabold align-top">Nama kost</th>
                  <th className="py-2.5 pr-3 font-extrabold align-top">Tipe</th>
                  {daftarKriteriaAktif.map((c) => (
                    <th key={c.kode} className="py-2.5 pr-3 font-extrabold align-top">
                      <div>{c.displayKode}</div>
                      <div className="text-[10px] font-semibold text-[#5C6F64] leading-tight">
                        {c.namaTampil}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 font-extrabold align-top text-right">
                    Skor akhir
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                {hasilRanking.length === 0 ? (
                  <tr>
                    <td
                      colSpan={daftarKriteriaAktif.length + 4}
                      className="py-6 text-center text-xs text-[#5C6F64]"
                    >
                      Belum ada data kost untuk ditampilkan pada laporan.
                    </td>
                  </tr>
                ) : (
                  hasilRanking.map((kost, idx) => (
                    <tr key={kost.id}>
                      <td className="py-2.5 pr-3 font-extrabold text-[#183626]">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#183626]">
                        {kost.nama_kost}
                      </td>
                      <td className="py-2.5 pr-3">{kost.jenis_kost}</td>
                      {daftarKriteriaAktif.map((c) => (
                        <td key={c.kode} className="py-2.5 pr-3">
                          {formatNilaiKriteria(kost, c)}
                        </td>
                      ))}
                      <td className="py-2.5 text-right font-extrabold text-[#183626]">
                        {format4Desimal(kost.skor_akhir)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}