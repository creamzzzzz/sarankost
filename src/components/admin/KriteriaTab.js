'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

const DEFAULT_SATUAN = {
  C1: 'Rupiah',
  C2: 'meter',
  C3: 'skor 1–5',
  C4: 'skor 0–8',
  C5: 'skor 0–4',
};

function generateKodeKriteriaBerikutnya(listKriteria, namaBaru = '') {
  const usedCodes = new Set(
    (listKriteria || []).map((item) => String(item.kode || '').trim().toUpperCase())
  );
  const lower = String(namaBaru || '').toLowerCase();

  // Jika kriteria bawaan sempat dihapus lalu ditambahkan ulang, hubungkan kembali ke slot aslinya
  if (!usedCodes.has('C1') && /harga|biaya|tarif|sewa/.test(lower)) return 'C1';
  if (!usedCodes.has('C2') && /jarak|dekat|lokasi/.test(lower)) return 'C2';
  if (!usedCodes.has('C3') && /bersih|kebersihan/.test(lower)) return 'C3';
  if (!usedCodes.has('C4') && /fasilitas/.test(lower)) return 'C4';
  if (!usedCodes.has('C5') && /aman|keamanan/.test(lower)) return 'C5';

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
  const [satuan, setSatuan] = useState('');
  const [saving, setSaving] = useState(false);

  const handleUbah = (k) => {
    setEditingId(k.id);
    setNama(k.nama || k.nama_kriteria || '');
    const attr = (k.atribut || k.jenis || 'benefit').toLowerCase();
    setJenis(attr === 'cost' ? 'Cost' : 'Benefit');
    setSatuan(k.satuan || DEFAULT_SATUAN[k.kode] || '');
  };

  const resetForm = () => {
    setEditingId(null);
    setNama('');
    setJenis('Benefit');
    setSatuan('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nama.trim()) return;
    setSaving(true);

    const basePayload = {
      nama: nama.trim(),
      atribut: jenis.toLowerCase(),
    };
    const payloadWithSatuan = {
      ...basePayload,
      satuan: satuan.trim() || null,
    };

    let errorResult = null;
    let missingSatuanCol = false;

    if (editingId) {
      let { error } = await supabase
        .from('kriteria')
        .update(payloadWithSatuan)
        .eq('id', editingId);

      if (error && error.message?.toLowerCase().includes('satuan')) {
        missingSatuanCol = true;
        const retry = await supabase
          .from('kriteria')
          .update(basePayload)
          .eq('id', editingId);
        error = retry.error;
      }

      errorResult = error;
      if (errorResult) {
        alert('Gagal mengubah kriteria: ' + errorResult.message);
      }
    } else {
      const kodeBaru = generateKodeKriteriaBerikutnya(kriteria, nama.trim());
      const insertBase = {
        kode: kodeBaru,
        bobot_default: 0,
        ...basePayload,
      };
      const insertWithSatuan = {
        ...insertBase,
        satuan: satuan.trim() || null,
      };

      let { error } = await supabase.from('kriteria').insert([insertWithSatuan]);

      if (error && error.message?.toLowerCase().includes('satuan')) {
        missingSatuanCol = true;
        const retry = await supabase.from('kriteria').insert([insertBase]);
        error = retry.error;
      }

      errorResult = error;
      if (errorResult) {
        alert('Gagal menambah kriteria: ' + errorResult.message);
      }
    }

    setSaving(false);

    if (!errorResult) {
      if (missingSatuanCol && satuan.trim()) {
        alert(
          'Kriteria tersimpan, tetapi kolom "satuan" belum ada di tabel kriteria Supabase. Jalankan SQL: ALTER TABLE kriteria ADD COLUMN IF NOT EXISTS satuan text;'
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
      if (editingId === k.id) resetForm();
      onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-[#183626]">Kriteria</h1>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-8">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[#183626]">
                <th className="py-2.5 font-extrabold">Kode</th>
                <th className="py-2.5 font-extrabold">Nama</th>
                <th className="py-2.5 font-extrabold">Jenis</th>
                <th className="py-2.5 font-extrabold">Satuan</th>
                <th className="py-2.5 font-extrabold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
              {kriteria.map((k, index) => {
                const displayKode = `C${index + 1}`;
                const isCost = (k.atribut || k.jenis || '').toLowerCase() === 'cost';
                return (
                  <tr
                    key={k.id}
                    className={editingId === k.id ? 'bg-[#F7D02C]/15' : undefined}
                  >
                    <td className="py-3 font-extrabold text-[#183626]">{displayKode}</td>
                    <td className="py-3 font-medium text-[#183626]">
                      {k.nama || k.nama_kriteria}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold text-[#183626] ${
                          isCost ? 'bg-[#F7D02C]' : 'bg-[#DCEAD7]'
                        }`}
                      >
                        {isCost ? 'Cost' : 'Benefit'}
                      </span>
                    </td>
                    <td className="py-3">{k.satuan || DEFAULT_SATUAN[k.kode] || '-'}</td>
                    <td className="py-3">
                      <div className="flex items-center gap-1.5">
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

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">
                Cara ukur atau satuan
              </label>
              <input
                type="text"
                placeholder="mis. Rupiah, meter, skor 1–5"
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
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

      <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
        <h3 className="text-sm font-extrabold text-[#183626]">Bobot tidak diatur di sini</h3>
        <p className="mt-1 text-xs text-[#4A5D52]">
          Setiap pengguna menentukan bobotnya sendiri di halaman Atur prioritas. Kriteria yang ditambah, diubah, atau dihapus di sini otomatis ikut berubah di halaman itu.
        </p>
      </div>
    </div>
  );
}