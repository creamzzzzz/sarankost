'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  hitungSAW,
  format4Desimal,
  VALID_FASILITAS,
  VALID_KEAMANAN,
} from '@/lib/saw';
import { supabase } from '@/lib/supabase';
import IlustrasiKamar from '@/components/IlustrasiKamar';

const DEFAULT_SKOR_USER = { C1: 5, C2: 4, C3: 3, C4: 4, C5: 4 };
const ADMIN_WA_NUMBER = '6285849041099';

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function getDaftarFoto(kost) {
  if (Array.isArray(kost?.foto_urls) && kost.foto_urls.length > 0) {
    return kost.foto_urls.filter(Boolean);
  }
  return kost?.foto_url ? [kost.foto_url] : [];
}

function getFotoUtama(kost) {
  const daftar = getDaftarFoto(kost);
  return daftar.length > 0 ? daftar[0] : null;
}

function getFasilitasValid(kost) {
  if (!Array.isArray(kost?.checklist_fasilitas)) return [];
  return [...new Set(kost.checklist_fasilitas)].filter((item) =>
    VALID_FASILITAS.includes(item)
  );
}

function getKeamananValid(kost) {
  if (!Array.isArray(kost?.checklist_keamanan)) return [];
  return [...new Set(kost.checklist_keamanan)].filter((item) =>
    VALID_KEAMANAN.includes(item)
  );
}

export default function SaranKostPage() {
  const [step, setStep] = useState('landing');
  const [alternatif, setAlternatif] = useState([]);
  const [kriteria, setKriteria] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [tipeKost, setTipeKost] = useState('Putra/Campur');
  const [skorInput, setSkorInput] = useState(DEFAULT_SKOR_USER);
  const [selectedCompareIds, setSelectedCompareIds] = useState([]);

  // State untuk menampilkan/menyembunyikan 3 tahap detail perhitungan SAW
  const [showDetailSaw, setShowDetailSaw] = useState(false);

  // State untuk Lightbox Galeri Foto
  const [lightbox, setLightbox] = useState({
    open: false,
    namaKost: '',
    photos: [],
    index: 0,
  });

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const [resAlt, resKrit] = await Promise.all([
        supabase.from('alternatif').select('*').order('kode', { ascending: true }),
        supabase.from('kriteria').select('*').order('kode', { ascending: true }),
      ]);

      if (resAlt.error || resKrit.error) {
        setErrorMsg(resAlt.error?.message || resKrit.error?.message);
      } else {
        const sortedKrit = [...(resKrit.data || [])].sort((a, b) => {
          const numA = parseInt(String(a.kode || '').replace(/\D/g, ''), 10) || 0;
          const numB = parseInt(String(b.kode || '').replace(/\D/g, ''), 10) || 0;
          return numA - numB;
        });
        setAlternatif(resAlt.data || []);
        setKriteria(sortedKrit);
      }
      setLoading(false);
    }
    fetchData();
  }, []);

  // Navigasi keyboard (Esc, Panah Kiri/Kanan) saat galeri foto terbuka
  useEffect(() => {
    if (!lightbox.open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightbox((prev) => ({ ...prev, open: false }));
      } else if (e.key === 'ArrowRight' && lightbox.photos.length > 1) {
        setLightbox((prev) => ({
          ...prev,
          index: (prev.index + 1) % lightbox.photos.length,
        }));
      } else if (e.key === 'ArrowLeft' && lightbox.photos.length > 1) {
        setLightbox((prev) => ({
          ...prev,
          index: (prev.index - 1 + lightbox.photos.length) % lightbox.photos.length,
        }));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox.open, lightbox.photos.length]);

  const openLightbox = (kost, startIndex = 0) => {
    const photos = getDaftarFoto(kost);
    if (photos.length === 0) return;
    setLightbox({
      open: true,
      namaKost: kost.nama_kost,
      photos,
      index: startIndex,
    });
  };

  // Daftar kriteria aktif yang disinkronkan langsung dengan database
  // kode = kode asli DB (untuk ambil nilai), displayKode = selalu urut C1, C2, C3...
  const daftarKriteriaAktif = useMemo(() => {
    if (Array.isArray(kriteria) && kriteria.length > 0) {
      return kriteria.map((k, idx) => {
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
          isCost,
        };
      });
    }
    return [
      { kode: 'C1', displayKode: 'C1', namaTampil: 'Harga sewa per bulan', isCost: true, satuan: 'Rp' },
      { kode: 'C2', displayKode: 'C2', namaTampil: 'Jarak ke kampus', isCost: true, satuan: 'meter' },
      { kode: 'C3', displayKode: 'C3', namaTampil: 'Kebersihan Lingkungan', isCost: false, satuan: 'skor 1-5' },
      { kode: 'C4', displayKode: 'C4', namaTampil: 'Fasilitas', isCost: false, satuan: 'skor 0-8' },
      { kode: 'C5', displayKode: 'C5', namaTampil: 'Keamanan', isCost: false, satuan: 'skor 0-4' },
    ];
  }, [kriteria]);

  const isKriteriaAktif = (kode) =>
    daftarKriteriaAktif.some((c) => c.kode === String(kode || '').toUpperCase());

  const getDeskripsiKriteria = (crit) => {
    if (crit.kode === 'C1') return 'Makin murah makin penting';
    if (crit.kode === 'C2') return 'Makin dekat makin penting';
    if (crit.kode === 'C3') return 'Makin bersih lingkungannya makin penting';
    if (crit.kode === 'C4') return 'Fasilitas lengkap lebih penting';
    if (crit.kode === 'C5') return 'Keamanan lebih penting';
    return crit.isCost
      ? 'Makin rendah nilainya makin penting'
      : 'Makin tinggi nilainya makin penting';
  };

  const formatNilaiKriteria = (kost, crit) => {
    const val = Number(kost?.nilai?.[crit.kode] ?? 0);
    if (crit.kode === 'C1') return formatRupiah(val);
    if (crit.kode === 'C2') return `${val} m`;
    if (crit.kode === 'C3') return val.toFixed(1).replace('.', ',');
    if (crit.kode === 'C4') return `${val}/8`;
    if (crit.kode === 'C5') return `${val}/4`;
    return `${val}${crit.satuan ? ` ${crit.satuan}` : ''}`;
  };

  const bobotPersen = useMemo(() => {
    if (daftarKriteriaAktif.length === 0) return {};
    const skorAktif = daftarKriteriaAktif.map((c) => ({
      kode: c.kode,
      skor: Number(skorInput[c.kode] ?? DEFAULT_SKOR_USER[c.kode] ?? 3),
    }));
    const total = skorAktif.reduce((sum, item) => sum + item.skor, 0) || 1;
    const raw = {};
    let sumPct = 0;
    skorAktif.forEach((item) => {
      const pct = Math.round((item.skor / total) * 100);
      raw[item.kode] = pct;
      sumPct += pct;
    });
    const firstKode = skorAktif[0].kode;
    raw[firstKode] = Math.max(0, raw[firstKode] + (100 - sumPct));
    return raw;
  }, [daftarKriteriaAktif, skorInput]);

  const bobotDesimal = useMemo(() => {
    const obj = {};
    daftarKriteriaAktif.forEach((c) => {
      obj[c.kode] = Number(bobotPersen[c.kode] || 0) / 100;
    });
    return obj;
  }, [daftarKriteriaAktif, bobotPersen]);

  const hasKostPutra = useMemo(
    () =>
      alternatif.some(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putra'
      ),
    [alternatif]
  );

  // Sinkronkan tipeKost jika hasKostPutra berubah antara mode 2 tombol dan 3 tombol
  useEffect(() => {
    if (!hasKostPutra && (tipeKost === 'Putra' || tipeKost === 'Campur')) {
      setTipeKost('Putra/Campur');
    } else if (hasKostPutra && tipeKost === 'Putra/Campur') {
      setTipeKost('Campur');
    }
  }, [hasKostPutra, tipeKost]);

  // Filter ketat sesuai tipe kost yang dipilih
  const dataTersaring = useMemo(() => {
    const normalized = String(tipeKost || '').trim().toLowerCase();
    if (tipeKost === 'Putri' || normalized === 'putri') {
      return alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putri'
      );
    }
    if (tipeKost === 'Putra' || normalized === 'putra') {
      return alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putra'
      );
    }
    if (tipeKost === 'Campur' || normalized === 'campur') {
      return alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'campur'
      );
    }
    if (normalized === 'putra/campur' || normalized === 'putra / campur') {
      if (hasKostPutra) {
        return alternatif.filter(
          (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putra'
        );
      }
      return alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'campur'
      );
    }
    return alternatif;
  }, [alternatif, tipeKost, hasKostPutra]);

  const hasilRanking = useMemo(() => {
    return hitungSAW(dataTersaring, daftarKriteriaAktif, bobotDesimal);
  }, [dataTersaring, daftarKriteriaAktif, bobotDesimal]);

  // Uji bobot lain: kriteria pertama 40%, sisanya dibagi rata (total 100%)
  const hasilUjiBobot = useMemo(() => {
    if (daftarKriteriaAktif.length === 0) return [];
    const bobotSimulasi = {};
    if (daftarKriteriaAktif.length === 1) {
      bobotSimulasi[daftarKriteriaAktif[0].kode] = 1;
    } else {
      const sisa = 0.6 / (daftarKriteriaAktif.length - 1);
      daftarKriteriaAktif.forEach((c, idx) => {
        bobotSimulasi[c.kode] = idx === 0 ? 0.4 : sisa;
      });
    }
    return hitungSAW(dataTersaring, daftarKriteriaAktif, bobotSimulasi);
  }, [dataTersaring, daftarKriteriaAktif]);

  useEffect(() => {
    if (hasilRanking.length >= 2) {
      setSelectedCompareIds((prev) => {
        const validPrev = prev.filter((id) => hasilRanking.some((k) => k.id === id));
        if (validPrev.length === 2) return validPrev;
        return [hasilRanking[0].id, hasilRanking[1].id];
      });
    } else if (hasilRanking.length === 1) {
      setSelectedCompareIds([hasilRanking[0].id]);
    } else {
      setSelectedCompareIds([]);
    }
  }, [hasilRanking]);

  const toggleCompare = (id) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const hasValidWhatsApp = (kost) => {
    const nomorRaw = String(kost?.kontak_wa || '').replace(/[^0-9]/g, '');
    return nomorRaw.length >= 9 && nomorRaw !== '6281234567890';
  };

  const makeWhatsAppUrl = (kost) => {
    const nomorRaw = String(kost?.kontak_wa || '').replace(/[^0-9]/g, '');
    const nomor = nomorRaw.startsWith('0') ? '62' + nomorRaw.slice(1) : nomorRaw;
    const pesan = `Halo pemilik ${kost.nama_kost}, saya mahasiswa Unika De La Salle Manado. Saya menemukan info kost ini lewat SaranKost dan ingin menanyakan ketersediaan kamar.`;
    return `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`;
  };

  const makeAdminWhatsAppUrl = () => {
    const pesan =
      'Halo Admin SaranKost, saya pemilik kost di sekitar Unika De La Salle Manado dan ingin mendaftarkan/memperbarui data kost saya ke sistem SaranKost.';
    return `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(pesan)}`;
  };

  const getAlasanJuara = (juara, semua) => {
    if (!juara) return '';
    const unggul = [];

    daftarKriteriaAktif.forEach((c) => {
      const valJuara = Number(juara.nilai?.[c.kode] ?? 0);
      const semuaNilai = semua.map((k) => Number(k.nilai?.[c.kode] ?? 0));

      if (c.kode === 'C1') {
        const minHarga = Math.min(...semuaNilai.filter((v) => v > 0));
        if (valJuara === minHarga) {
          unggul.push(`harga paling terjangkau (${formatRupiah(valJuara)}/bulan)`);
        }
      } else if (c.kode === 'C2') {
        const minJarak = Math.min(...semuaNilai.filter((v) => v > 0));
        if (valJuara === minJarak) {
          unggul.push(`jarak paling dekat ke kampus (${valJuara} m)`);
        }
      } else if (c.kode === 'C3') {
        const maxBersih = Math.max(...semuaNilai);
        if (valJuara === maxBersih && maxBersih > 0) {
          const skorFormatted = valJuara.toFixed(1).replace('.', ',');
          unggul.push(
            `${c.namaTampil.toLowerCase()} tertinggi (skor ${skorFormatted} dari 5)`
          );
        }
      } else if (c.kode === 'C4') {
        const maxFas = Math.max(...semuaNilai);
        if (valJuara === maxFas && maxFas > 0) {
          unggul.push(
            `${c.namaTampil.toLowerCase()} paling lengkap (${maxFas} dari 8 fasilitas)`
          );
        }
      } else if (c.kode === 'C5') {
        const maxAman = Math.max(...semuaNilai);
        if (valJuara === maxAman && maxAman > 0) {
          unggul.push(
            `${c.namaTampil.toLowerCase()} paling lengkap (${maxAman} dari 4 fitur keamanan)`
          );
        }
      } else if (c.isCost) {
        const positif = semuaNilai.filter((v) => v > 0);
        if (positif.length > 0 && valJuara === Math.min(...positif)) {
          unggul.push(
            `${c.namaTampil.toLowerCase()} terendah (${formatNilaiKriteria(juara, c)})`
          );
        }
      } else {
        const maxVal = Math.max(...semuaNilai);
        if (valJuara === maxVal && maxVal > 0) {
          unggul.push(
            `${c.namaTampil.toLowerCase()} tertinggi (${formatNilaiKriteria(juara, c)})`
          );
        }
      }
    });

    const teksUnggul =
      unggul.length > 0
        ? `Paling direkomendasikan karena memiliki ${unggul.join(', ')} sesuai prioritas yang kamu pilih.`
        : `Memiliki nilai kecocokan keseluruhan tertinggi (${format4Desimal(
            juara.skor_akhir
          )}) berdasarkan prioritas yang kamu pilih.`;

    const maxHarga = Math.max(...semua.map((k) => Number(k.harga_bulanan || 0)));
    const catatanHarga =
      isKriteriaAktif('C1') &&
      Number(juara.harga_bulanan) === maxHarga &&
      semua.length > 1
        ? ' Meski begitu, harganya paling tinggi dibanding pilihan lain.'
        : '';

    return teksUnggul + catatanHarga;
  };

  const juara = hasilRanking[0];
  const comparePair = selectedCompareIds
    .map((id) => hasilRanking.find((k) => k.id === id))
    .filter(Boolean);

  const kriteriaTambahan = daftarKriteriaAktif.filter(
    (c) => !['C1', 'C2', 'C3', 'C4', 'C5'].includes(c.kode)
  );

  return (
    <div className="min-h-screen bg-[#F6F6EE] text-[#183626] font-sans">
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">
        <header className="flex items-center justify-between">
          <button
            onClick={() => setStep('landing')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <img
              src="/logo-sarankost.png"
              alt="Logo SaranKost"
              className="h-24 w-20 rounded-xl object-contain"
            />
            <span className="text-xl font-extrabold tracking-tight text-[#183626]">
              SaranKost
            </span>
          </button>

          {step === 'landing' ? (
            <Link
              href="/admin"
              className="rounded-full border-2 border-[#183626] bg-white px-5 py-2 text-xs font-bold text-[#183626] hover:bg-[#183626] hover:text-white transition"
            >
              Masuk admin
            </Link>
          ) : step === 'hasil' ? (
            <span className="rounded-full bg-[#F7D02C] px-3.5 py-1 text-xs font-bold text-[#183626]">
              {loading ? 'Memuat data...' : `${dataTersaring.length} kost aktif`}
            </span>
          ) : null}
        </header>

        {step !== 'landing' && (
          <nav className="mt-5 flex flex-wrap items-center gap-2.5">
            {[
              { id: 'prioritas', label: '1. Prioritas' },
              { id: 'hasil', label: '2. Hasil' },
              { id: 'bandingkan', label: '3. Bandingkan' },
            ].map((tab) => {
              const aktif = step === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setStep(tab.id)}
                  className={`rounded-full border-2 border-[#183626] px-5 py-1.5 text-xs font-bold transition ${
                    aktif
                      ? 'bg-[#F7D02C] text-[#183626]'
                      : 'bg-white text-[#183626] hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        )}

        {errorMsg && (
          <div className="mt-6 rounded-2xl border-2 border-red-600 bg-red-50 p-4 text-xs font-medium text-red-800">
            Gagal memuat data Supabase: {errorMsg}
          </div>
        )}

        {step === 'landing' && (
          <div className="mt-10 md:mt-14">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-[#183626] sm:text-5xl md:text-[54px]">
                  Cari kost sekitar De La Salle Manado, tanpa pusing.
                </h1>
                <p className="mt-5 max-w-lg text-base text-[#4A5D52] leading-relaxed">
                  Pilih apa yang paling penting buatmu, lalu lihat kos mana yang paling cocok dan kenapa.
                </p>
                <button
                  onClick={() => setStep('prioritas')}
                  className="mt-7 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-7 py-3 text-sm font-extrabold text-[#183626] shadow-[0_3px_0_#1B5E3A] hover:translate-y-[1px] transition"
                >
                  Mulai cari kost
                </button>
              </div>

              <div className="lg:col-span-5 relative">
                <span className="absolute -top-3.5 right-4 z-10 rotate-3 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-1 text-xs font-extrabold text-[#183626]">
                  Paling cocok
                </span>
                <div className="rounded-3xl border-2 border-[#183626] bg-white p-5 shadow-[0_5px_0_#1B5E3A]">
                  <IlustrasiKamar className="h-36 w-full" />
                  <p className="mt-4 text-xs font-bold text-[#183626]">Contoh hasil</p>
                  <div className="mt-2.5 space-y-2.5">
                    {[
                      { nama: 'Kos C', skor: '0,8750', lebar: '92%' },
                      { nama: 'Kos A', skor: '0,7020', lebar: '76%' },
                      { nama: 'Kos B', skor: '0,5850', lebar: '64%' },
                      { nama: 'Kos D', skor: '0,5700', lebar: '61%' },
                    ].map((item) => (
                      <div key={item.nama} className="flex items-center gap-3 text-xs">
                        <span className="w-12 font-semibold text-[#4A5D52]">{item.nama}</span>
                        <div className="flex-1">
                          <div
                            className="h-3 rounded-full bg-[#1B5E3A]"
                            style={{ width: item.lebar }}
                          />
                        </div>
                        <span className="w-12 text-right font-extrabold text-[#183626]">
                          {item.skor}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <section className="mt-12">
              <h2 className="text-lg font-extrabold text-[#183626]">Cara kerjanya</h2>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  {
                    no: '1',
                    judul: 'Atur prioritas',
                    desc: 'Pilih tipe kost, lalu beri skor 1–5 tiap kriteria.',
                  },
                  {
                    no: '2',
                    judul: 'Lihat peringkat',
                    desc: 'Kos diurutkan sesuai prioritasmu, lengkap dengan alasannya.',
                  },
                  {
                    no: '3',
                    judul: 'Bandingkan',
                    desc: 'Adu dua kos berdampingan.',
                  },
                ].map((card) => (
                  <div
                    key={card.no}
                    className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F7D02C] text-xs font-extrabold text-[#183626]">
                      {card.no}
                    </span>
                    <h3 className="mt-3 text-sm font-extrabold text-[#183626]">{card.judul}</h3>
                    <p className="mt-1 text-xs text-[#4A5D52] leading-relaxed">{card.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-12 rounded-3xl border-2 border-[#183626] bg-[#DCEAD7] p-6 shadow-[0_5px_0_#1B5E3A] md:p-7">
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                <div className="max-w-xl">
                  <span className="inline-block rounded-full border border-[#183626] bg-white px-3 py-0.5 text-[11px] font-extrabold text-[#183626]">
                    Untuk Pemilik Kost
                  </span>
                  <h2 className="mt-2 text-lg font-extrabold text-[#183626]">
                    Punya kost di sekitar Unika De La Salle Manado?
                  </h2>
                  <p className="mt-1 text-xs text-[#183626]/85 leading-relaxed">
                    Daftarkan atau perbarui informasi kost Anda agar dapat masuk ke daftar alternatif penilaian SaranKost. Hubungi admin untuk verifikasi data dan fasilitas kost.
                  </p>
                </div>
                <div className="shrink-0">
                  <a
                    href={makeAdminWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border-2 border-[#183626] bg-[#22C55E] px-5 py-2.5 text-xs font-extrabold text-[#183626] shadow-[0_3px_0_#183626] hover:brightness-95 transition"
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-white" />
                    Hubungi Admin via WhatsApp
                  </a>
                </div>
              </div>
            </section>

            <footer className="mt-16 text-center text-[11px] text-[#5C6F64]">
              Hasil adalah alat bantu, bukan keputusan mutlak. Pilihanmu disimpan tanpa nama untuk statistik.
            </footer>
          </div>
        )}

        {step === 'prioritas' && (
          <div className="mt-6 space-y-5">
            <div className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] md:flex-row md:items-center">
              <div>
                <h2 className="text-sm font-extrabold text-[#183626]">
                  Kamu mencari kost untuk siapa?
                </h2>
                <p className="mt-1 text-xs text-[#4A5D52] leading-relaxed">
                  {hasKostPutra
                    ? 'Putri hanya menampilkan kost khusus putri. Putra hanya menampilkan kost khusus putra. Campur hanya menampilkan kost campur.'
                    : 'Putri hanya menampilkan kost khusus putri. Putra/Campur saat ini menampilkan kost campur karena kost khusus putra belum tersedia.'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {(hasKostPutra
                  ? ['Putri', 'Putra', 'Campur']
                  : ['Putri', 'Putra/Campur']
                ).map((opsi) => (
                  <button
                    key={opsi}
                    type="button"
                    onClick={() => setTipeKost(opsi)}
                    className={`rounded-full border-2 border-[#183626] px-5 py-1.5 text-xs font-bold transition ${
                      tipeKost === opsi
                        ? 'bg-[#F7D02C] text-[#183626]'
                        : 'bg-white text-[#183626] hover:bg-slate-100'
                    }`}
                  >
                    {opsi}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#183626] bg-[#DCEAD7] px-5 py-3 text-xs text-[#183626]">
              <b>Seberapa penting kriteria berikut buatmu?</b> Pilih skor <b>1</b> (tidak penting) hingga <b>5</b> (sangat prioritas).
            </div>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="space-y-3.5 lg:col-span-8">
                {daftarKriteriaAktif.map((item) => {
                  const nilaiSkor =
                    skorInput[item.kode] ?? DEFAULT_SKOR_USER[item.kode] ?? 3;
                  return (
                    <div
                      key={item.kode}
                      className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#183626] bg-white px-5 py-4 shadow-[0_4px_0_#1B5E3A] sm:flex-row sm:items-center"
                    >
                      <div>
                        <h3 className="text-sm font-extrabold text-[#183626]">
                          {item.namaTampil}
                        </h3>
                        <p className="text-xs text-[#4A5D52]">
                          {getDeskripsiKriteria(item)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((angka) => {
                          const terpilih = nilaiSkor === angka;
                          return (
                            <button
                              key={angka}
                              onClick={() =>
                                setSkorInput((prev) => ({ ...prev, [item.kode]: angka }))
                              }
                              className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#183626] text-xs font-extrabold transition ${
                                terpilih
                                  ? 'bg-[#F7D02C] text-[#183626]'
                                  : 'bg-white text-[#183626] hover:bg-slate-100'
                              }`}
                            >
                              {angka}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-4">
                <h3 className="text-sm font-extrabold text-[#183626]">Prioritas kamu</h3>
                <p className="text-xs text-[#4A5D52]">Persentase otomatis dibagi (total 100%)</p>
                <div className="mt-4 space-y-2.5 text-xs">
                  {daftarKriteriaAktif.map((c) => (
                    <div key={c.kode} className="flex justify-between gap-2">
                      <span className="text-[#4A5D52]">{c.namaTampil}</span>
                      <span className="font-extrabold text-[#183626]">
                        {bobotPersen[c.kode] ?? 0}%
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-4">
                  <span className="inline-block rounded-full bg-[#1B5E3A] px-3 py-1 text-[11px] font-bold text-white">
                    Total 100%
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3">
              <button
                onClick={() => setStep('landing')}
                className="rounded-full border-2 border-[#183626] bg-white px-6 py-2 text-xs font-bold text-[#183626] hover:bg-slate-100"
              >
                Kembali
              </button>
              <button
                onClick={() => setStep('hasil')}
                className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-7 py-2.5 text-xs font-extrabold text-[#183626] shadow-[0_3px_0_#1B5E3A]"
              >
                Lihat hasil
              </button>
            </div>
          </div>
        )}

        {step === 'hasil' && (
          <div className="mt-5 space-y-6">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="rounded-full bg-[#F7D02C] px-3.5 py-1 font-extrabold text-[#183626]">
                Tipe kost: {tipeKost}
              </span>
              <span className="text-[#4A5D52]">
                {hasilRanking.length} kost sesuai. Peringkat dihitung hanya dari kategori{' '}
                {tipeKost === 'Putra/Campur' && !hasKostPutra
                  ? 'campur (kost khusus putra belum tersedia)'
                  : tipeKost.toLowerCase()}
                .
              </span>
            </div>

            {hasilRanking.length === 0 ? (
              <div className="rounded-2xl border-2 border-[#183626] bg-white p-8 text-center text-sm font-medium text-[#4A5D52]">
                Belum ada data kost khusus <b>{tipeKost}</b>. Silakan ubah pilihan tipe kost di langkah <b>1. Prioritas</b>.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                  <div className="relative rounded-3xl border-2 border-[#183626] bg-white p-5 shadow-[0_5px_0_#1B5E3A] lg:col-span-8">
                    <span className="absolute -top-3.5 right-4 rotate-3 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-0.5 text-xs font-extrabold text-[#183626]">
                      Paling cocok
                    </span>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
                      <div className="md:col-span-4">
                        {(() => {
                          const daftarFotoJuara = getDaftarFoto(juara);
                          const fotoUtamaJuara = daftarFotoJuara[0] || null;
                          return fotoUtamaJuara ? (
                            <div className="space-y-2">
                              <button
                                type="button"
                                onClick={() => openLightbox(juara, 0)}
                                className="group relative block w-full overflow-hidden rounded-xl border-2 border-[#1B5E3A] focus:outline-none"
                                title="Klik untuk memperbesar & geser foto lainnya"
                              >
                                <img
                                  src={fotoUtamaJuara}
                                  alt={juara.nama_kost}
                                  className="h-36 w-full object-cover transition duration-200 group-hover:scale-105"
                                />
                                <span className="absolute bottom-2 right-2 rounded-full bg-[#183626]/85 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                  {daftarFotoJuara.length > 1
                                    ? `Lihat ${daftarFotoJuara.length} foto`
                                    : 'Perbesar foto'}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <IlustrasiKamar className="h-36 w-full" />
                          );
                        })()}
                      </div>

                      <div className="md:col-span-8">
                        <h2 className="text-2xl font-extrabold text-[#183626]">
                          {juara.nama_kost} — {format4Desimal(juara.skor_akhir)}
                        </h2>
                        <p className="mt-1 text-xs text-[#4A5D52] leading-relaxed">
                          {getAlasanJuara(juara, hasilRanking)}
                        </p>

                        <div className="mt-3 grid grid-cols-2 gap-y-1 text-xs">
                          <span className="text-[#5C6F64]">Alamat</span>
                          <span className="font-bold text-[#183626]">{juara.alamat}</span>

                          <span className="text-[#5C6F64]">Tipe penghuni</span>
                          <span className="font-bold text-[#183626]">{juara.jenis_kost}</span>

                          <span className="text-[#5C6F64]">Harga</span>
                          <span className="font-bold text-[#183626]">
                            {formatRupiah(juara.harga_bulanan)} per bulan
                          </span>

                          <span className="text-[#5C6F64]">Jarak ke kampus</span>
                          <span className="font-bold text-[#183626]">{juara.jarak_meter} m</span>

                          {kriteriaTambahan.map((kt) => (
                            <div key={kt.kode} className="contents">
                              <span className="text-[#5C6F64]">{kt.namaTampil}</span>
                              <span className="font-bold text-[#183626]">
                                {formatNilaiKriteria(juara, kt)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {isKriteriaAktif('C4') && (
                          <div className="mt-3">
                            <span className="block text-[11px] font-semibold text-[#5C6F64]">
                              {daftarKriteriaAktif.find((c) => c.kode === 'C4')?.namaTampil ||
                                'Fasilitas'}
                            </span>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {getFasilitasValid(juara).map((fas) => (
                                <span
                                  key={fas}
                                  className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-bold text-[#183626]"
                                >
                                  {fas}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {isKriteriaAktif('C5') && (
                          <div className="mt-2.5">
                            <span className="block text-[11px] font-semibold text-[#5C6F64]">
                              {daftarKriteriaAktif.find((c) => c.kode === 'C5')?.namaTampil ||
                                'Keamanan'}
                            </span>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {getKeamananValid(juara).map((amn) => (
                                <span
                                  key={amn}
                                  className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-bold text-[#183626]"
                                >
                                  {amn}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          {hasValidWhatsApp(juara) ? (
                            <>
                              <a
                                href={makeWhatsAppUrl(juara)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 rounded-full border-2 border-[#183626] bg-[#22C55E] px-4 py-1.5 text-xs font-extrabold text-[#183626] hover:brightness-95 transition"
                              >
                                <span className="h-2.5 w-2.5 rounded-full bg-white" />
                                Hubungi pemilik via WhatsApp
                              </a>
                              <span className="text-[11px] text-[#5C6F64]">
                                Membuka WhatsApp dengan pesan yang sudah terisi.
                              </span>
                            </>
                          ) : (
                            <span className="rounded-full border border-[#183626]/40 bg-slate-100 px-3.5 py-1 text-[11px] font-semibold text-[#5C6F64]">
                              Kontak WhatsApp pemilik belum tersedia
                            </span>
                          )}
                        </div>

                        <p className="mt-2.5 text-[10px] text-[#5C6F64]">
                          Ketersediaan kamar dan harga bisa berubah. Konfirmasi ke pemilik sebelum memutuskan.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-4">
                    <h3 className="text-sm font-extrabold text-[#183626]">Prioritas kamu</h3>
                    <p className="text-xs text-[#4A5D52]">Persentase otomatis dibagi (total 100%)</p>
                    <div className="mt-4 space-y-2.5 text-xs">
                      {daftarKriteriaAktif.map((c) => (
                        <div key={c.kode} className="flex justify-between gap-2">
                          <span className="text-[#4A5D52]">{c.namaTampil}</span>
                          <span className="font-extrabold text-[#183626]">
                            {bobotPersen[c.kode] ?? 0}%
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4">
                      <span className="inline-block rounded-full bg-[#1B5E3A] px-3 py-1 text-[11px] font-bold text-white">
                        Total 100%
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border-2 border-[#183626] bg-white p-5 shadow-[0_5px_0_#1B5E3A]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#183626]">Peringkat kos</h3>
                      <p className="text-xs text-[#4A5D52]">
                        Centang 2 kos untuk dibandingkan ({selectedCompareIds.length}/2 dipilih).
                      </p>
                    </div>
                    {selectedCompareIds.length === 2 && (
                      <button
                        onClick={() => setStep('bandingkan')}
                        className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-4 py-1 text-xs font-extrabold text-[#183626]"
                      >
                        Lihat Perbandingan →
                      </button>
                    )}
                  </div>

                  <div className="mt-4 space-y-3">
                    {hasilRanking.map((kost, idx) => {
                      const dicentang = selectedCompareIds.includes(kost.id);
                      const lebarBar = Math.max(15, Math.round(kost.skor_akhir * 100));
                      const fotoKost = getFotoUtama(kost);
                      const kriteriaBadge = daftarKriteriaAktif.filter(
                        (c) => c.kode !== 'C1' && c.kode !== 'C2'
                      );

                      return (
                        <div
                          key={kost.id}
                          className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#183626] bg-white p-3.5 md:flex-row md:items-center"
                        >
                          <div className="flex items-center gap-3.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1B5E3A] text-xs font-extrabold text-white">
                              {idx + 1}
                            </span>
                            {fotoKost ? (
                              <button
                                type="button"
                                onClick={() => openLightbox(kost, 0)}
                                className="hidden shrink-0 overflow-hidden rounded-xl border border-[#183626] sm:block"
                                title="Klik untuk memperbesar foto"
                              >
                                <img
                                  src={fotoKost}
                                  alt={kost.nama_kost}
                                  className="h-12 w-20 object-cover transition hover:scale-105"
                                />
                              </button>
                            ) : (
                              <IlustrasiKamar className="hidden h-12 w-20 sm:block" />
                            )}
                            <div>
                              <h4 className="text-sm font-extrabold text-[#183626]">
                                {kost.nama_kost}
                              </h4>
                              <p className="text-[11px] text-[#4A5D52]">
                                {formatRupiah(kost.harga_bulanan)}/bulan · {kost.jarak_meter} m ke kampus
                              </p>
                              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                                <span className="rounded-full bg-[#F7D02C] px-2.5 py-0.5 text-[#183626]">
                                  {kost.jenis_kost}
                                </span>
                                {kriteriaBadge.map((c) => (
                                  <span
                                    key={c.kode}
                                    className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[#183626]"
                                  >
                                    {c.namaTampil} {formatNilaiKriteria(kost, c)}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 md:justify-end">
                            <div className="w-28 bg-slate-100 rounded-full h-2.5 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#1B5E3A]"
                                style={{ width: `${lebarBar}%` }}
                              />
                            </div>
                            <span className="w-14 text-right text-xs font-extrabold text-[#183626]">
                              {format4Desimal(kost.skor_akhir)}
                            </span>

                            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#183626]">
                              <input
                                type="checkbox"
                                checked={dicentang}
                                onChange={() => toggleCompare(kost.id)}
                                className="h-4 w-4 accent-[#1B5E3A]"
                              />
                              Bandingkan
                            </label>

                            {hasValidWhatsApp(kost) ? (
                              <a
                                href={makeWhatsAppUrl(kost)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#183626] bg-[#22C55E] px-3.5 py-1 text-xs font-extrabold text-[#183626]"
                              >
                                <span className="h-2 w-2 rounded-full bg-white" />
                                WhatsApp
                              </a>
                            ) : (
                              <span className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-500">
                                Belum ada WA
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                    <h3 className="text-sm font-extrabold text-[#183626]">
                      Kenapa {juara.nama_kost} menang?
                    </h3>
                    <p className="text-xs text-[#4A5D52]">Sumbangan tiap kriteria (bobot × nilai)</p>
                    <div className="mt-4 space-y-2.5 text-xs">
                      {daftarKriteriaAktif.map((c) => {
                        const kontribusi =
                          (juara.normalisasi?.[c.kode] ?? 0) * (bobotDesimal[c.kode] ?? 0);
                        return (
                          <div key={c.kode} className="flex items-center gap-3">
                            <span className="w-28 truncate font-semibold text-[#183626]">
                              {c.namaTampil}
                            </span>
                            <div className="flex-1">
                              <div
                                className="h-2.5 rounded-full bg-[#1B5E3A]"
                                style={{
                                  width: `${Math.min(100, Math.round(kontribusi * 320))}%`,
                                }}
                              />
                            </div>
                            <span className="w-14 text-right font-extrabold text-[#183626]">
                              {format4Desimal(kontribusi)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                    <h3 className="text-sm font-extrabold text-[#183626]">Uji bobot lain</h3>
                    <p className="text-xs text-[#4A5D52]">
                      {daftarKriteriaAktif[0]?.namaTampil || 'Kriteria 1'} 40%, lainnya dibagi rata
                    </p>
                    <div className="mt-4 space-y-2.5 text-xs">
                      {hasilUjiBobot.map((k) => (
                        <div key={k.id} className="flex items-center gap-3">
                          <span className="w-28 truncate font-semibold text-[#183626]">
                            {k.nama_kost}
                          </span>
                          <div className="flex-1">
                            <div
                              className="h-2.5 rounded-full bg-[#1B5E3A]"
                              style={{ width: `${Math.round(k.skor_akhir * 100)}%` }}
                            />
                          </div>
                          <span className="w-14 text-right font-extrabold text-[#183626]">
                            {format4Desimal(k.skor_akhir)}
                          </span>
                        </div>
                      ))}
                    </div>
                    {hasilUjiBobot[0] && (
                      <p className="mt-3 text-[11px] text-[#4A5D52]">
                        {hasilUjiBobot[0].id === juara.id
                          ? `${juara.nama_kost} tetap peringkat 1 meski prioritas ${
                              daftarKriteriaAktif[0]?.namaTampil.toLowerCase() || 'utama'
                            } dinaikkan ke 40%.`
                          : `Jika ${
                              daftarKriteriaAktif[0]?.namaTampil.toLowerCase() || 'kriteria utama'
                            } dinaikkan ke 40%, ${hasilUjiBobot[0].nama_kost} naik ke peringkat 1.`}
                      </p>
                    )}
                  </div>
                </div>

                {/* Transparansi Perhitungan SAW Lengkap */}
                <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="max-w-2xl">
                      <h3 className="text-sm font-extrabold text-[#183626]">
                        Bagaimana peringkat ini dihitung?
                      </h3>
                      <p className="mt-1 text-xs text-[#4A5D52] leading-relaxed">
                        Rekomendasi di atas dihitung secara otomatis menggunakan metode{' '}
                        <i>Simple Additive Weighting</i> (SAW) dari data awal hingga skor akhir berdasarkan prioritas yang kamu pilih. Jika ingin melihat rincian langkah perhitungannya, kamu bisa membuka tabel di bawah ini.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDetailSaw((prev) => !prev)}
                      className="shrink-0 rounded-full border-2 border-[#183626] bg-[#F6F6EE] px-4 py-1.5 text-xs font-extrabold text-[#183626] hover:bg-[#F7D02C] transition"
                    >
                      {showDetailSaw
                        ? 'Sembunyikan detail perhitungan ▴'
                        : 'Lihat detail perhitungan SAW ▾'}
                    </button>
                  </div>

                  {showDetailSaw && (
                    <div className="mt-5 space-y-6 border-t border-slate-200 pt-5">
                      {/* Tahap 1: Matriks Keputusan (X) */}
                      <div className="overflow-x-auto">
                        <h4 className="text-xs font-extrabold text-[#183626]">
                          1. Matriks Keputusan (X) — Data Awal Tiap Kost
                        </h4>
                        <p className="mb-2 text-[11px] text-[#5C6F64]">
                          Nilai mentah masing-masing kost sebelum dinormalisasi.
                        </p>
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[#183626]">
                              <th className="py-2 font-extrabold">Alternatif</th>
                              {daftarKriteriaAktif.map((c) => (
                                <th key={c.kode} className="py-2 font-extrabold">
                                  {c.displayKode} {c.namaTampil} ({c.isCost ? 'Cost' : 'Benefit'})
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                            {hasilRanking.map((k) => (
                              <tr key={k.id}>
                                <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                                {daftarKriteriaAktif.map((c) => (
                                  <td key={c.kode} className="py-2">
                                    {formatNilaiKriteria(k, c)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Tahap 2: Matriks Ternormalisasi (R) */}
                      <div className="overflow-x-auto border-t border-slate-100 pt-4">
                        <h4 className="text-xs font-extrabold text-[#183626]">
                          2. Matriks Ternormalisasi (R) — Skala 0 sampai 1
                        </h4>
                        <p className="mb-2 text-[11px] text-[#5C6F64]">
                          Rumus Cost: nilai terendah ÷ nilai kost. Rumus Benefit: nilai kost ÷ nilai tertinggi (4 desimal tanpa pembulatan).
                        </p>
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[#183626]">
                              <th className="py-2 font-extrabold">Alternatif</th>
                              {daftarKriteriaAktif.map((c) => (
                                <th key={c.kode} className="py-2 font-extrabold">
                                  {c.displayKode} {c.namaTampil}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                            {hasilRanking.map((k) => (
                              <tr key={k.id}>
                                <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                                {daftarKriteriaAktif.map((c) => (
                                  <td key={c.kode} className="py-2">
                                    {format4Desimal(k.normalisasi?.[c.kode] ?? 0)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Tahap 3: Perkalian Bobot & Hasil Akhir (V) */}
                      <div className="overflow-x-auto border-t border-slate-100 pt-4">
                        <h4 className="text-xs font-extrabold text-[#183626]">
                          3. Perhitungan Skor Akhir (V) — Perkalian Bobot Prioritas × Nilai Normalisasi
                        </h4>
                        <p className="mb-2 text-[11px] text-[#5C6F64]">
                          Setiap nilai R dikalikan bobot prioritasmu (
                          {daftarKriteriaAktif
                            .map((c) => `${c.displayKode}: ${bobotPersen[c.kode] ?? 0}%`)
                            .join(', ')}
                          ), lalu dijumlahkan menjadi Nilai Akhir (V).
                        </p>
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[#183626]">
                              <th className="py-2 font-extrabold">Alternatif</th>
                              {daftarKriteriaAktif.map((c) => (
                                <th key={c.kode} className="py-2 font-extrabold">
                                  {c.displayKode} ({bobotPersen[c.kode] ?? 0}%)
                                </th>
                              ))}
                              <th className="py-2 font-extrabold text-[#1B5E3A]">
                                Skor Akhir (V)
                              </th>
                              <th className="py-2 font-extrabold">Peringkat</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                            {hasilRanking.map((k, idx) => (
                              <tr key={k.id} className={idx === 0 ? 'bg-[#DCEAD7]/40' : ''}>
                                <td className="py-2 font-semibold text-[#183626]">{k.nama_kost}</td>
                                {daftarKriteriaAktif.map((c) => (
                                  <td key={c.kode} className="py-2">
                                    {format4Desimal(
                                      (k.normalisasi?.[c.kode] ?? 0) *
                                        (bobotDesimal[c.kode] ?? 0)
                                    )}
                                  </td>
                                ))}
                                <td className="py-2 font-extrabold text-[#183626]">
                                  {format4Desimal(k.skor_akhir)}
                                </td>
                                <td className="py-2 font-extrabold text-[#183626]">#{idx + 1}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {step === 'bandingkan' && (
          <div className="mt-6 space-y-6">
            {comparePair.length < 2 ? (
              <div className="rounded-2xl border-2 border-[#183626] bg-white p-8 text-center text-sm">
                Pilih 2 kost terlebih dahulu di halaman <b>2. Hasil</b> untuk dibandingkan.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  {comparePair.map((kost) => {
                    const rank = hasilRanking.findIndex((item) => item.id === kost.id) + 1;
                    const fotoKost = getFotoUtama(kost);
                    return (
                      <div
                        key={kost.id}
                        className="rounded-3xl border-2 border-[#183626] bg-white p-5 shadow-[0_5px_0_#1B5E3A]"
                      >
                        {fotoKost ? (
                          <button
                            type="button"
                            onClick={() => openLightbox(kost, 0)}
                            className="group relative block w-full overflow-hidden rounded-xl border-2 border-[#1B5E3A]"
                          >
                            <img
                              src={fotoKost}
                              alt={kost.nama_kost}
                              className="h-36 w-full object-cover transition group-hover:scale-105"
                            />
                          </button>
                        ) : (
                          <IlustrasiKamar className="h-36 w-full" />
                        )}
                        <h2 className="mt-4 text-xl font-extrabold text-[#183626]">
                          {kost.nama_kost} — {format4Desimal(kost.skor_akhir)}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#4A5D52]">
                          Peringkat {rank} · {formatRupiah(kost.harga_bulanan)}/bulan
                        </p>
                        {hasValidWhatsApp(kost) ? (
                          <a
                            href={makeWhatsAppUrl(kost)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-4 inline-flex items-center gap-2 rounded-full border-2 border-[#183626] bg-[#22C55E] px-4 py-1.5 text-xs font-extrabold text-[#183626]"
                          >
                            <span className="h-2.5 w-2.5 rounded-full bg-white" />
                            Hubungi via WhatsApp
                          </a>
                        ) : (
                          <span className="mt-4 inline-block rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1 text-[11px] font-semibold text-slate-500">
                            Kontak WhatsApp belum tersedia
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {(() => {
                  const [k1, k2] = comparePair;
                  const rows = daftarKriteriaAktif.map((c) => {
                    const n1 = Number(k1.nilai?.[c.kode] ?? 0);
                    const n2 = Number(k2.nilai?.[c.kode] ?? 0);
                    let win = 'Seimbang';
                    if (c.isCost) {
                      if (n1 < n2) win = k1.nama_kost;
                      else if (n2 < n1) win = k2.nama_kost;
                    } else {
                      if (n1 > n2) win = k1.nama_kost;
                      else if (n2 > n1) win = k2.nama_kost;
                    }
                    return {
                      kode: c.kode,
                      label: c.namaTampil,
                      v1: formatNilaiKriteria(k1, c),
                      v2: formatNilaiKriteria(k2, c),
                      win,
                    };
                  });

                  const unggulK1 = rows.filter((r) => r.win === k1.nama_kost).length;
                  const unggulK2 = rows.filter((r) => r.win === k2.nama_kost).length;
                  const selisihHarga = Math.abs(
                    Number(k1.harga_bulanan) - Number(k2.harga_bulanan)
                  );
                  const lebihMurah =
                    Number(k1.harga_bulanan) < Number(k2.harga_bulanan)
                      ? k1.nama_kost
                      : Number(k2.harga_bulanan) < Number(k1.harga_bulanan)
                      ? k2.nama_kost
                      : null;

                  return (
                    <>
                      <div className="overflow-x-auto rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[#183626]">
                              <th className="py-2.5 font-extrabold">Kriteria</th>
                              <th className="py-2.5 font-extrabold">{k1.nama_kost}</th>
                              <th className="py-2.5 font-extrabold">{k2.nama_kost}</th>
                              <th className="py-2.5 font-extrabold">Lebih baik</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                            {rows.map((r) => (
                              <tr key={r.kode}>
                                <td className="py-2.5">{r.label}</td>
                                <td className="py-2.5">{r.v1}</td>
                                <td className="py-2.5">{r.v2}</td>
                                <td className="py-2.5 font-extrabold text-[#183626]">{r.win}</td>
                              </tr>
                            ))}
                            <tr className="font-extrabold text-[#183626]">
                              <td className="py-2.5">Nilai akhir</td>
                              <td className="py-2.5">{format4Desimal(k1.skor_akhir)}</td>
                              <td className="py-2.5">{format4Desimal(k2.skor_akhir)}</td>
                              <td className="py-2.5">
                                {k1.skor_akhir >= k2.skor_akhir ? k1.nama_kost : k2.nama_kost}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="rounded-2xl border-2 border-[#183626] bg-[#DCEAD7] px-5 py-3.5 text-xs text-[#183626] shadow-[0_4px_0_#1B5E3A]">
                        <b>Ringkasan:</b>{' '}
                        {unggulK1 >= unggulK2
                          ? `${k1.nama_kost} unggul di ${unggulK1} dari ${daftarKriteriaAktif.length} kriteria.`
                          : `${k2.nama_kost} unggul di ${unggulK2} dari ${daftarKriteriaAktif.length} kriteria.`}{' '}
                        {lebihMurah && selisihHarga > 0
                          ? `${lebihMurah} lebih murah ${formatRupiah(selisihHarga)} per bulan. `
                          : ''}
                        Hasil ini alat bantu, bukan keputusan mutlak.
                      </div>
                    </>
                  );
                })()}

                <div>
                  <button
                    onClick={() => setStep('prioritas')}
                    className="rounded-full border-2 border-[#183626] bg-white px-6 py-2 text-xs font-bold text-[#183626] hover:bg-slate-100"
                  >
                    Ubah prioritas
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Modal Lightbox Galeri Foto Kost */}
      {lightbox.open && (
        <div
          onClick={() => setLightbox((prev) => ({ ...prev, open: false }))}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-3xl border-2 border-[#183626] bg-white p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#183626]">{lightbox.namaKost}</h3>
                <p className="text-[11px] text-[#5C6F64]">
                  Foto {lightbox.index + 1} dari {lightbox.photos.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightbox((prev) => ({ ...prev, open: false }))}
                className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-1 text-xs font-extrabold text-[#183626]"
              >
                Tutup ✕
              </button>
            </div>

            <div className="relative flex items-center justify-center overflow-hidden rounded-2xl bg-slate-900">
              <img
                src={lightbox.photos[lightbox.index]}
                alt={`${lightbox.namaKost} - Foto ${lightbox.index + 1}`}
                className="max-h-[68vh] w-auto object-contain"
              />

              {lightbox.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) => ({
                        ...prev,
                        index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
                      }))
                    }
                    className="absolute left-3 rounded-full border-2 border-[#183626] bg-white/95 px-3.5 py-2 text-sm font-extrabold text-[#183626] shadow hover:bg-[#F7D02C]"
                    aria-label="Foto sebelumnya"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) => ({
                        ...prev,
                        index: (prev.index + 1) % prev.photos.length,
                      }))
                    }
                    className="absolute right-3 rounded-full border-2 border-[#183626] bg-white/95 px-3.5 py-2 text-sm font-extrabold text-[#183626] shadow hover:bg-[#F7D02C]"
                    aria-label="Foto berikutnya"
                  >
                    ›
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail strip untuk pindah cepat antar foto */}
            {lightbox.photos.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {lightbox.photos.map((src, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightbox((prev) => ({ ...prev, index: idx }))}
                    className={`shrink-0 overflow-hidden rounded-xl border-2 transition ${
                      lightbox.index === idx
                        ? 'border-[#F7D02C] ring-2 ring-[#183626]'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={src}
                      alt={`Thumbnail ${idx + 1}`}
                      className="h-14 w-20 object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}