'use client';

export default function DashboardTab({ alternatif = [], kriteria = [], statistik = {} }) {
  const jumlahAlt = alternatif.length;
  const jumlahKrit = kriteria.length;
  const totalSel = jumlahAlt * jumlahKrit;

  const totalSesi = statistik?.totalSesi ?? 0;
  const bobotRataRata = Array.isArray(statistik?.bobotRataRata)
    ? statistik.bobotRataRata
    : [];
  const peringkatSatu = Array.isArray(statistik?.peringkatSatu)
    ? statistik.peringkatSatu
    : [];

  const isKriteriaCost = (c) => {
    const attrRaw = String(c.atribut || c.jenis || c.tipe || '').toLowerCase();
    return attrRaw
      ? attrRaw === 'cost'
      : ['C1', 'C2'].includes(String(c.kode || '').toUpperCase());
  };

  const getNilaiNumerik = (kost, kode) => {
    const k = String(kode || '').toUpperCase();
    if (k === 'C1') return Number(kost.harga_bulanan || 0);
    if (k === 'C2') return Number(kost.jarak_meter || 0);
    if (k === 'C3') return Number(kost.skor_kebersihan || 0);
    if (k === 'C4')
      return Array.isArray(kost.checklist_fasilitas) ? kost.checklist_fasilitas.length : 0;
    if (k === 'C5')
      return Array.isArray(kost.checklist_keamanan) ? kost.checklist_keamanan.length : 0;
    return Number(kost.nilai_kriteria?.[k] ?? kost.nilai_kriteria?.[kode] ?? 0);
  };

  const costKriteria = kriteria.filter(isKriteriaCost);
  const adaCostNol = alternatif.some((a) =>
    costKriteria.some((c) => getNilaiNumerik(a, c.kode) <= 0)
  );
  const dataSiap = jumlahAlt >= 3 && jumlahKrit >= 3 && !adaCostNol;

  const handleUnduhStatistik = () => {
    const rows = [
      ['Metrik', 'Nilai'],
      ['Jumlah Alternatif', jumlahAlt],
      ['Jumlah Kriteria', jumlahKrit],
      ['Total Sesi Pengguna', totalSesi],
      ['Status Kesiapan Data', dataSiap ? 'Siap' : 'Perlu dilengkapi'],
      ...bobotRataRata.map((b) => [
        `"Rata-rata Bobot ${b.nama}"`,
        `${b.persen ?? b.rata ?? 0}%`,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'statistik-sarankost.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[#183626]">Dashboard</h1>
        <button
          onClick={handleUnduhStatistik}
          className="rounded-full border-2 border-[#183626] bg-white px-4 py-1.5 text-xs font-extrabold text-[#183626] hover:bg-[#F7D02C] transition"
        >
          Unduh statistik
        </button>
      </div>

      {/* 4 Kartu Ringkasan Atas */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border-2 border-[#183626] bg-white p-4 shadow-[0_4px_0_#1B5E3A]">
          <p className="text-xs font-bold text-[#4A5D52]">Alternatif kost</p>
          <p className="mt-1 text-2xl font-extrabold text-[#183626]">{jumlahAlt}</p>
          <p className="mt-0.5 text-[11px] text-[#5C6F64]">Minimal 3 alternatif</p>
        </div>

        <div className="rounded-2xl border-2 border-[#183626] bg-white p-4 shadow-[0_4px_0_#1B5E3A]">
          <p className="text-xs font-bold text-[#4A5D52]">Kriteria aktif</p>
          <p className="mt-1 text-2xl font-extrabold text-[#183626]">{jumlahKrit}</p>
          <p className="mt-0.5 text-[11px] text-[#5C6F64]">Minimal 3 kriteria</p>
        </div>

        <div className="rounded-2xl border-2 border-[#183626] bg-white p-4 shadow-[0_4px_0_#1B5E3A]">
          <p className="text-xs font-bold text-[#4A5D52]">Sesi pengguna</p>
          <p className="mt-1 text-2xl font-extrabold text-[#183626]">{totalSesi}</p>
          <p className="mt-0.5 text-[11px] text-[#5C6F64]">Pencarian tersimpan</p>
        </div>

        <div className="rounded-2xl border-2 border-[#183626] bg-white p-4 shadow-[0_4px_0_#1B5E3A]">
          <p className="text-xs font-bold text-[#4A5D52]">Status data SAW</p>
          <p className="mt-1 text-2xl font-extrabold text-[#183626]">
            {dataSiap ? 'Siap' : 'Perlu cek'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5C6F64]">{totalSel} sel matriks</p>
        </div>
      </div>

      {/* Grafik Statistik Bawah */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
          <h2 className="text-sm font-extrabold text-[#183626]">Rata-rata bobot pengguna</h2>
          <p className="text-xs text-[#4A5D52]">Dari {totalSesi} sesi pencarian</p>
          <div className="mt-4 space-y-2.5 text-xs">
            {bobotRataRata.length === 0 ? (
              <p className="text-[#5C6F64]">Belum ada data kriteria.</p>
            ) : (
              bobotRataRata.map((b, idx) => {
                const persen = Number(b.persen ?? b.rata ?? 0);
                return (
                  <div key={`${b.kode || b.nama}-${idx}`} className="flex items-center gap-3">
                    <span className="w-24 font-semibold text-[#183626]">{b.nama}</span>
                    <div className="flex-1 rounded-full bg-slate-100 h-2.5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1B5E3A]"
                        style={{ width: `${Math.min(100, persen * 2.5)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-extrabold text-[#183626]">
                      {persen}%
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
          <h2 className="text-sm font-extrabold text-[#183626]">Kost paling sering peringkat 1</h2>
          <p className="text-xs text-[#4A5D52]">Berdasarkan preferensi pengguna</p>
          <div className="mt-4 space-y-2.5 text-xs">
            {peringkatSatu.length === 0 ? (
              <p className="text-[#5C6F64]">Belum ada riwayat pencarian pengguna.</p>
            ) : (
              peringkatSatu.map((p, idx) => {
                const sesi = Number(p.sesi ?? p.jumlah ?? 0);
                const persen = Number(p.persen ?? 0);
                return (
                  <div key={`${p.nama}-${idx}`} className="flex items-center gap-3">
                    <span className="w-36 truncate font-semibold text-[#183626]">{p.nama}</span>
                    <div className="flex-1 rounded-full bg-slate-100 h-2.5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F7D02C] border border-[#183626]"
                        style={{ width: `${persen}%` }}
                      />
                    </div>
                    <span className="w-14 text-right font-extrabold text-[#183626]">
                      {sesi} ({persen}%)
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}