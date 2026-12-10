'use client';

import { useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import IlustrasiKamar from '@/components/IlustrasiKamar';

const DAFTAR_FASILITAS = [
  'Kasur',
  'Lemari',
  'Meja',
  'WiFi',
  'KM dalam',
  'AC',
  'Dapur bersama',
  'Parkir',
];

const DAFTAR_KEAMANAN = ['Penjaga', 'CCTV', 'Gerbang', 'Jam malam'];

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function generateKodeBerikutnya(listAlternatif) {
  if (!listAlternatif || listAlternatif.length === 0) return 'A1';
  const maxNum = listAlternatif.reduce((max, item) => {
    const num = parseInt(String(item.kode || '').replace(/\D/g, ''), 10);
    return !isNaN(num) && num > max ? num : max;
  }, 0);
  return `A${maxNum + 1}`;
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

export default function AlternatifTab({ alternatif = [], kriteria = [], onRefresh }) {
  const fileInputRef = useRef(null);
  const formRef = useRef(null);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notif, setNotif] = useState('');

  // Cek kriteria aktif dari database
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

  const kriteriaTambahan = kriteria.filter(
    (k) => !['C1', 'C2', 'C3', 'C4', 'C5'].includes(String(k.kode || '').toUpperCase())
  );

  // Form State
  const [namaKost, setNamaKost] = useState('');
  const [hargaInput, setHargaInput] = useState('');
  const [jarakMeter, setJarakMeter] = useState('');
  const [skorKebersihan, setSkorKebersihan] = useState('4.0');
  const [alamat, setAlamat] = useState('');
  const [tipePenghuni, setTipePenghuni] = useState('Putri');
  const [kontakWa, setKontakWa] = useState('');
  const [fasilitas, setFasilitas] = useState(['Kasur', 'Lemari', 'Meja', 'WiFi']);
  const [keamanan, setKeamanan] = useState(['Penjaga', 'Gerbang']);
  const [nilaiTambahan, setNilaiTambahan] = useState({});
  const [fotoPreviews, setFotoPreviews] = useState([]);

  const resetForm = () => {
    setEditingId(null);
    setNamaKost('');
    setHargaInput('');
    setJarakMeter('');
    setSkorKebersihan('4.0');
    setAlamat('');
    setTipePenghuni('Putri');
    setKontakWa('');
    setFasilitas(['Kasur', 'Lemari', 'Meja', 'WiFi']);
    setKeamanan(['Penjaga', 'Gerbang']);
    setNilaiTambahan({});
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
    setTipePenghuni(kost.jenis_kost || 'Putri');
    setKontakWa(kost.kontak_wa || '');
    setFasilitas(Array.isArray(kost.checklist_fasilitas) ? kost.checklist_fasilitas : []);
    setKeamanan(Array.isArray(kost.checklist_keamanan) ? kost.checklist_keamanan : []);
    setNilaiTambahan(parseNilaiKriteria(kost.nilai_kriteria));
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

    const basePayload = {
      nama_kost: namaKost.trim(),
      harga_bulanan: hargaFinal,
      jarak_meter: angkaJarak > 0 ? angkaJarak : 0,
      skor_kebersihan: Number(skorKebersihan) || 0,
      alamat: alamat.trim() || 'Sekitar Unika De La Salle Manado',
      jenis_kost: tipePenghuni,
      kontak_wa: kontakWa.trim(),
      checklist_fasilitas: fasilitas,
      checklist_keamanan: keamanan,
      foto_urls: fotoPreviews,
    };

    const payloadWithExtra =
      kriteriaTambahan.length > 0
        ? { ...basePayload, nilai_kriteria: nilaiTambahan }
        : basePayload;

    let error;
    let missingExtraCol = false;

    if (editingId) {
      let res = await supabase.from('alternatif').update(payloadWithExtra).eq('id', editingId);
      if (res.error && res.error.message?.toLowerCase().includes('nilai_kriteria')) {
        missingExtraCol = true;
        res = await supabase.from('alternatif').update(basePayload).eq('id', editingId);
      }
      error = res.error;
    } else {
      const kodeBaru = generateKodeBerikutnya(alternatif);
      let res = await supabase
        .from('alternatif')
        .insert([{ kode: kodeBaru, ...payloadWithExtra }]);
      if (res.error && res.error.message?.toLowerCase().includes('nilai_kriteria')) {
        missingExtraCol = true;
        res = await supabase.from('alternatif').insert([{ kode: kodeBaru, ...basePayload }]);
      }
      error = res.error;
    }

    setSaving(false);
    if (error) {
      alert('Gagal menyimpan data ke Supabase: ' + error.message);
    } else {
      const pesanUtama = editingId
        ? 'Data kost dan foto berhasil diperbarui!'
        : 'Alternatif kost baru dan foto berhasil ditambahkan!';
      const pesanKolom = missingExtraCol
        ? ' (Catatan: tambahkan kolom nilai_kriteria tipe jsonb di tabel alternatif Supabase agar nilai kriteria baru tersimpan permanen.)'
        : '';
      setNotif(pesanUtama + pesanKolom);
      resetForm();
      onRefresh();
    }
  };

  const handleHapus = async (kost) => {
    if (alternatif.length <= 3) {
      alert('Minimal harus tersisa 3 alternatif kost untuk perhitungan SAW.');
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

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-[#183626]">Alternatif</h1>

      {notif && (
        <div className="rounded-2xl border-2 border-[#183626] bg-[#DCEAD7] px-4 py-2.5 text-xs font-extrabold text-[#183626]">
          {notif}
        </div>
      )}

      {/* Tabel Daftar Alternatif */}
      <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[#183626]">
              <th className="py-2.5 font-extrabold">Foto</th>
              <th className="py-2.5 font-extrabold">Nama</th>
              {showC1 && <th className="py-2.5 font-extrabold">{labelC1}</th>}
              {showC2 && <th className="py-2.5 font-extrabold">{labelC2}</th>}
              {showC3 && <th className="py-2.5 font-extrabold">{labelC3}</th>}
              {showC4 && <th className="py-2.5 font-extrabold">{labelC4}</th>}
              {showC5 && <th className="py-2.5 font-extrabold">{labelC5}</th>}
              {kriteriaTambahan.map((kt) => (
                <th key={kt.kode} className="py-2.5 font-extrabold">
                  {kt.nama || kt.nama_kriteria}
                </th>
              ))}
              <th className="py-2.5 font-extrabold">Tipe</th>
              <th className="py-2.5 font-extrabold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
            {alternatif.map((kost) => {
              const fotoUtama =
                Array.isArray(kost.foto_urls) && kost.foto_urls.length > 0
                  ? kost.foto_urls[0]
                  : kost.foto_url;
              const extraMap = parseNilaiKriteria(kost.nilai_kriteria);
              return (
                <tr
                  key={kost.id}
                  className={editingId === kost.id ? 'bg-[#F7D02C]/15' : undefined}
                >
                  <td className="py-2.5">
                    {fotoUtama ? (
                      <img
                        src={fotoUtama}
                        alt={kost.nama_kost}
                        className="h-12 w-20 rounded-xl border-2 border-[#183626] object-cover"
                      />
                    ) : (
                      <IlustrasiKamar className="h-12 w-20" />
                    )}
                  </td>
                  <td className="py-2.5 font-extrabold text-[#183626]">{kost.nama_kost}</td>
                  {showC1 && <td className="py-2.5">{formatRupiah(kost.harga_bulanan)}</td>}
                  {showC2 && <td className="py-2.5">{kost.jarak_meter} m</td>}
                  {showC3 && (
                    <td className="py-2.5">
                      {Number(kost.skor_kebersihan || 0).toFixed(1).replace('.', ',')}
                    </td>
                  )}
                  {showC4 && <td className="py-2.5">{kost.checklist_fasilitas?.length || 0}/8</td>}
                  {showC5 && <td className="py-2.5">{kost.checklist_keamanan?.length || 0}/4</td>}
                  {kriteriaTambahan.map((kt) => (
                    <td key={kt.kode} className="py-2.5">
                      {extraMap?.[String(kt.kode).toUpperCase()] ??
                        extraMap?.[kt.kode] ??
                        '-'}
                    </td>
                  ))}
                  <td className="py-2.5">{kost.jenis_kost}</td>
                  <td className="py-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleUbahClick(kost)}
                        className="rounded-full border border-[#183626] bg-white px-3 py-1 text-[11px] font-bold text-[#183626] hover:bg-[#F7D02C]"
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={() => handleHapus(kost)}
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
        <p className="mt-3 text-[11px] text-[#5C6F64]">Minimal 3 alternatif.</p>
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
              className="cursor-pointer rounded-2xl border-2 border-dashed border-[#183626] bg-[#F6F6EE] p-5 text-center hover:bg-[#DCEAD7]/50 transition"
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

            <p className="text-[10px] text-[#5C6F64] leading-relaxed">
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

            {kriteriaTambahan.map((kt) => {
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
              <label className="block text-xs font-extrabold text-[#183626]">
                Alamat atau patokan
              </label>
              <input
                type="text"
                placeholder="mis. Jl. Soputan, Kairagi Satu"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">Tipe penghuni</label>
              <div className="mt-1.5 flex gap-2">
                {['Putra', 'Putri', 'Campur'].map((tipe) => (
                  <button
                    key={tipe}
                    type="button"
                    onClick={() => setTipePenghuni(tipe)}
                    className={`rounded-full border border-[#183626] px-4 py-1 text-xs font-bold transition ${
                      tipePenghuni === tipe
                        ? 'bg-[#F7D02C] text-[#183626]'
                        : 'bg-white text-[#183626]'
                    }`}
                  >
                    {tipe}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#183626]">
                Nomor WhatsApp pemilik atau penjaga (opsional)
              </label>
              <input
                type="text"
                placeholder="mis. 628123456789 (boleh dikosongkan)"
                value={kontakWa}
                onChange={(e) => setKontakWa(e.target.value)}
                className="mt-1 w-full rounded-full border border-[#183626] px-3.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
              />
              <p className="mt-0.5 text-[10px] text-[#5C6F64]">
                Format 62..., tanpa spasi atau tanda +. Nomor hanya ditampilkan dengan izin pemilik.
              </p>
            </div>
          </div>

          {/* Kolom 3: Fasilitas & Keamanan (hanya tampil jika kriterianya aktif) */}
          {(showC4 || showC5) && (
            <div className="space-y-4 lg:col-span-4">
              {showC4 && (
                <div>
                  <label className="block text-xs font-extrabold text-[#183626]">
                    {labelC4} (skor = jumlah dipilih)
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {DAFTAR_FASILITAS.map((item) => {
                      const aktif = fasilitas.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(fasilitas, setFasilitas, item)}
                          className={`rounded-full border border-[#183626] px-3 py-1.5 text-xs font-bold transition ${
                            aktif ? 'bg-[#F7D02C] text-[#183626]' : 'bg-white text-[#183626]'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {showC5 && (
                <div>
                  <label className="block text-xs font-extrabold text-[#183626]">
                    {labelC5} (skor = jumlah dipilih)
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {DAFTAR_KEAMANAN.map((item) => {
                      const aktif = keamanan.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(keamanan, setKeamanan, item)}
                          className={`rounded-full border border-[#183626] px-3 py-1.5 text-xs font-bold transition ${
                            aktif ? 'bg-[#F7D02C] text-[#183626]' : 'bg-white text-[#183626]'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </form>
    </div>
  );
}