'use client';

const VALID_FASILITAS = [
  'Kasur',
  'Lemari',
  'Meja',
  'WiFi',
  'KM dalam',
  'AC',
  'Dapur bersama',
  'Parkir',
];

const VALID_KEAMANAN = ['Penjaga', 'CCTV', 'Gerbang', 'Jam malam'];

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function parseNilaiKriteria(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

export default function MatriksNilaiTab({ alternatif = [], kriteria = [] }) {
  const getSkorC4 = (k) => {
    const fasValid = Array.isArray(k.checklist_fasilitas)
      ? [...new Set(k.checklist_fasilitas)].filter((item) => VALID_FASILITAS.includes(item))
      : [];
    return fasValid.length > 0
      ? fasValid.length
      : Math.min(8, Array.isArray(k.checklist_fasilitas) ? k.checklist_fasilitas.length : 0);
  };

  const getSkorC5 = (k) => {
    const amanValid = Array.isArray(k.checklist_keamanan)
      ? [...new Set(k.checklist_keamanan)].filter((item) => VALID_KEAMANAN.includes(item))
      : [];
    return amanValid.length > 0
      ? amanValid.length
      : Math.min(4, Array.isArray(k.checklist_keamanan) ? k.checklist_keamanan.length : 0);
  };

  const getNilaiNumerik = (kost, kode) => {
    const k = String(kode || '').toUpperCase();
    if (k === 'C1') return Number(kost.harga_bulanan || 0);
    if (k === 'C2') return Number(kost.jarak_meter || 0);
    if (k === 'C3') return Number(kost.skor_kebersihan || 0);
    if (k === 'C4') return getSkorC4(kost);
    if (k === 'C5') return getSkorC5(kost);
    const extra = parseNilaiKriteria(kost.nilai_kriteria);
    return Number(extra?.[k] ?? extra?.[kode] ?? 0);
  };

  const formatTampilanSel = (kost, crit) => {
    const k = String(crit.kode || '').toUpperCase();
    const val = getNilaiNumerik(kost, k);
    if (k === 'C1') return formatRupiah(val);
    if (k === 'C2') return `${val} m`;
    if (k === 'C3') return val.toFixed(1).replace('.', ',');
    if (k === 'C4') return `${val} / 8`;
    if (k === 'C5') return `${val} / 4`;
    return `${val} ${crit.satuan || ''}`.trim();
  };

  const isKriteriaCost = (c) => {
    const attrRaw = String(c.atribut || c.jenis || c.tipe || '').toLowerCase();
    return attrRaw
      ? attrRaw === 'cost'
      : ['C1', 'C2'].includes(String(c.kode || '').toUpperCase());
  };

  const totalCells = alternatif.length * kriteria.length;
  const costKriteria = kriteria.filter(isKriteriaCost);
  const adaNol = alternatif.some((kost) =>
    costKriteria.some((c) => getNilaiNumerik(kost, c.kode) <= 0)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#183626]">Matriks nilai</h1>
          <p className="text-xs text-[#4A5D52]">
            Matriks keputusan awal (X) otomatis diambil dari data tab Alternatif.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#183626]">
              <th className="py-2.5 font-extrabold">Alternatif</th>
              {kriteria.map((c, idx) => (
                <th key={c.id || c.kode} className="py-2.5 font-extrabold">
                  C{idx + 1} {c.nama || c.nama_kriteria}
                  <span className="block font-normal text-[#4A5D52]">
                    {isKriteriaCost(c) ? 'Cost' : 'Benefit'}
                    {c.satuan ? `, ${c.satuan}` : ''}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[#183626]">
            {alternatif.map((kost) => (
              <tr key={kost.id}>
                <td className="py-3 font-extrabold">{kost.nama_kost}</td>
                {kriteria.map((c) => (
                  <td key={c.id || c.kode} className="py-3 font-semibold">
                    {formatTampilanSel(kost, c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
        <h3 className="text-sm font-extrabold text-[#183626]">Status</h3>
        <p className="mt-1 text-xs text-[#4A5D52]">
          {alternatif.length} alternatif × {kriteria.length} kriteria (untuk mengubah nilai, gunakan tombol <b>Ubah</b> di tab <b>Alternatif</b>)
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