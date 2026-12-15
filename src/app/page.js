'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  hitungSAW,
  format4Desimal,
  ambilDaftarItemKriteria,
  VALID_FASILITAS as SAW_VALID_FASILITAS,
  VALID_KEAMANAN as SAW_VALID_KEAMANAN,
} from '@/lib/saw';
import { supabase } from '@/lib/supabase';
import IlustrasiKamar from '@/components/IlustrasiKamar';

const DEFAULT_SKOR_USER = { C1: 5, C2: 4, C3: 3, C4: 4, C5: 4 };
const ADMIN_WA_NUMBER = '6285849041099';
const STORAGE_FASILITAS_KEY = 'pilihkost_daftar_fasilitas_v1';
const STORAGE_ITEM_MAP_KEY = 'pilihkost_daftar_item_kriteria_v1';

const SCENE_CANDIDATES = [
  '/beranda-scene.png',
  '/beranda-scene.jpg',
  '/beranda-scene.jpeg',
  '/beranda-scene.webp',
];

const FALLBACK_FASILITAS =
  Array.isArray(SAW_VALID_FASILITAS) && SAW_VALID_FASILITAS.length > 0
    ? [...new Set(SAW_VALID_FASILITAS)]
    : [
        'Kasur',
        'Lemari',
        'Meja',
        'WiFi',
        'KM dalam',
        'AC',
        'Dapur bersama',
        'Parkir',
      ];

const FALLBACK_KEAMANAN =
  Array.isArray(SAW_VALID_KEAMANAN) && SAW_VALID_KEAMANAN.length > 0
    ? [...new Set(SAW_VALID_KEAMANAN)]
    : ['Penjaga', 'CCTV', 'Gerbang', 'Jam malam'];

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

function parseJsonObject(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

function readLocalItemMapFromStorage() {
  if (typeof window === 'undefined') return {};
  try {
    const savedMapRaw = window.localStorage.getItem(STORAGE_ITEM_MAP_KEY);
    const parsedMap = savedMapRaw ? JSON.parse(savedMapRaw) : {};
    const savedFasRaw = window.localStorage.getItem(STORAGE_FASILITAS_KEY);
    const parsedFas = parseDaftarItem(savedFasRaw);
    const normalized =
      parsedMap && typeof parsedMap === 'object' && !Array.isArray(parsedMap)
        ? { ...parsedMap }
        : {};
    if (parsedFas && !normalized.C4) {
      normalized.C4 = parsedFas;
    }
    return normalized;
  } catch {
    return {};
  }
}

function formatRupiah(angka) {
  return `Rp${Number(angka || 0).toLocaleString('id-ID')}`;
}

function formatLabelKebersihan(val) {
  const num = Number(val ?? 0);
  const labelMap = {
    1: 'Sangat buruk',
    2: 'Buruk',
    3: 'Cukup',
    4: 'Baik',
    5: 'Sangat baik',
  };
  if (Number.isInteger(num) && labelMap[num]) {
    return `${labelMap[num]} (${num}/5)`;
  }
  return `${num.toFixed(1).replace('.', ',')}/5`;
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

function getValidMapsUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export default function SaranKostPage() {
  const [step, setStep] = useState('landing');
  const [stepHistory, setStepHistory] = useState([]);
  const [alternatif, setAlternatif] = useState([]);
  const [kriteria, setKriteria] = useState([]);
  const [localItemMap, setLocalItemMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [saveLogError, setSaveLogError] = useState('');
  const [sceneIdx, setSceneIdx] = useState(0);

  const [tipeKost, setTipeKost] = useState('Putra/Campur');
  const [skorInput, setSkorInput] = useState(DEFAULT_SKOR_USER);
  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [showDetailSaw, setShowDetailSaw] = useState(false);

  const lastSavedSignatureRef = useRef('');
  const isSavingLogRef = useRef(false);
  const sceneImgRef = useRef(null);

  const [lightbox, setLightbox] = useState({
    open: false,
    namaKost: '',
    photos: [],
    index: 0,
  });

  const [detailKostModal, setDetailKostModal] = useState({
    open: false,
    kost: null,
    rank: null,
    photoIndex: 0,
  });

  const sceneSrc = sceneIdx < SCENE_CANDIDATES.length ? SCENE_CANDIDATES[sceneIdx] : null;

  const handleSceneError = useCallback((failedIdx) => {
    setSceneIdx((prev) => (prev === failedIdx ? prev + 1 : prev));
  }, []);

  // Tangkap gambar background yang gagal muat sebelum React selesai aktif (hydration)
  useEffect(() => {
    if (step !== 'landing' || !sceneSrc) return;
    const img = sceneImgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      handleSceneError(sceneIdx);
    }
  }, [step, sceneSrc, sceneIdx, handleSceneError]);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const cachedMap = readLocalItemMapFromStorage();

    const [resAlt, resKrit] = await Promise.all([
      supabase.from('alternatif').select('*').order('kode', { ascending: true }),
      supabase.from('kriteria').select('*').order('kode', { ascending: true }),
    ]);

    if (resAlt.error || resKrit.error) {
      setErrorMsg(resAlt.error?.message || resKrit.error?.message || 'Gagal memuat data');
    } else {
      setErrorMsg('');
      const sortedAlt = [...(resAlt.data || [])].sort((a, b) => {
        const numA = parseInt(String(a.kode || '').replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(String(b.kode || '').replace(/\D/g, ''), 10) || 0;
        return numA - numB;
      });
      const sortedKrit = [...(resKrit.data || [])].sort((a, b) => {
        const numA = parseInt(String(a.kode || '').replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(String(b.kode || '').replace(/\D/g, ''), 10) || 0;
        return numA - numB;
      });

      setAlternatif(sortedAlt);
      setKriteria(sortedKrit);

      // Sinkronkan cache lokal dengan daftar_item terbaru dari database
      const nextLocalMap = { ...cachedMap };
      let changed = false;
      sortedKrit.forEach((k) => {
        const kodeUpper = String(k.kode || '').trim().toUpperCase();
        const dariDb =
          parseDaftarItem(k.daftar_item) ||
          (kodeUpper === 'C4' ? parseDaftarItem(k.daftar_fasilitas) : null);
        if (dariDb && dariDb.length > 0) {
          nextLocalMap[kodeUpper] = dariDb;
          changed = true;
          if (kodeUpper === 'C4' && typeof window !== 'undefined') {
            try {
              window.localStorage.setItem(STORAGE_FASILITAS_KEY, JSON.stringify(dariDb));
            } catch {
              // abaikan
            }
          }
        }
      });

      setLocalItemMap(nextLocalMap);
      if (changed && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(STORAGE_ITEM_MAP_KEY, JSON.stringify(nextLocalMap));
        } catch {
          // abaikan
        }
      }
    }

    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    setLocalItemMap(readLocalItemMapFromStorage());
    fetchData(false);
  }, [fetchData]);

  // Ambil ulang data terbaru dari Supabase saat tab kembali aktif atau berpindah langkah
  useEffect(() => {
    const handleFocus = () => fetchData(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchData(true);
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchData]);

  useEffect(() => {
    if (step === 'prioritas' || step === 'hasil') {
      fetchData(true);
    }
  }, [step, fetchData]);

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

  useEffect(() => {
    if (!detailKostModal.open || lightbox.open) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDetailKostModal((prev) => ({ ...prev, open: false }));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [detailKostModal.open, lightbox.open]);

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

  const openDetailKost = (kost, rank) => {
    if (!kost) return;
    setDetailKostModal({
      open: true,
      kost,
      rank,
      photoIndex: 0,
    });
  };

  const daftarKriteriaAktif = useMemo(() => {
    const baseList =
      Array.isArray(kriteria) && kriteria.length > 0
        ? kriteria
        : [
            {
              kode: 'C1',
              nama: 'Harga sewa per bulan',
              atribut: 'cost',
              satuan: 'Rp',
            },
            {
              kode: 'C2',
              nama: 'Jarak ke kampus',
              atribut: 'cost',
              satuan: 'meter',
            },
            {
              kode: 'C3',
              nama: 'Kebersihan Lingkungan',
              atribut: 'benefit',
              satuan: 'skor 1-5',
            },
            {
              kode: 'C4',
              nama: 'Fasilitas',
              atribut: 'benefit',
              daftar_item: FALLBACK_FASILITAS,
            },
            {
              kode: 'C5',
              nama: 'Keamanan',
              atribut: 'benefit',
              daftar_item: FALLBACK_KEAMANAN,
            },
          ];

    return baseList.map((k, idx) => {
      const kodeUpper = String(k.kode || '').trim().toUpperCase();
      const displayKode = `C${idx + 1}`;
      const attrRaw = String(k.atribut || k.jenis || k.tipe || '').toLowerCase();
      const isCost = attrRaw ? attrRaw === 'cost' : ['C1', 'C2'].includes(kodeUpper);

      const dariDb =
        parseDaftarItem(k.daftar_item) ||
        (kodeUpper === 'C4' ? parseDaftarItem(k.daftar_fasilitas) : null);
      const dariLocal =
        Array.isArray(localItemMap[kodeUpper]) && localItemMap[kodeUpper].length > 0
          ? localItemMap[kodeUpper]
          : null;
      const daftarItem = dariDb || dariLocal || ambilDaftarItemKriteria(k);

      return {
        ...k,
        kode: kodeUpper,
        displayKode,
        namaTampil: k.nama || k.nama_kriteria || displayKode,
        isCost,
        daftar_item: daftarItem,
        daftarItem,
        satuan:
          daftarItem && daftarItem.length > 0
            ? `skor 0–${daftarItem.length}`
            : k.satuan || '',
      };
    });
  }, [kriteria, localItemMap]);

  const isKriteriaAktif = (kode) =>
    daftarKriteriaAktif.some((c) => c.kode === String(kode || '').toUpperCase());

  const getItemAktifKost = useCallback((kost, crit) => {
    if (!crit?.daftarItem || crit.daftarItem.length === 0) return [];
    let rawList = [];
    if (crit.kode === 'C4') {
      rawList = Array.isArray(kost?.checklist_fasilitas) ? kost.checklist_fasilitas : [];
    } else if (crit.kode === 'C5') {
      rawList = Array.isArray(kost?.checklist_keamanan) ? kost.checklist_keamanan : [];
    } else {
      const itemMap = parseJsonObject(kost?.item_kriteria);
      rawList = Array.isArray(itemMap[crit.kode]) ? itemMap[crit.kode] : [];
    }

    const lowerMaster = new Map(
      crit.daftarItem.map((item) => [String(item).trim().toLowerCase(), item])
    );
    const hasil = [];
    rawList.forEach((raw) => {
      const matched = lowerMaster.get(String(raw || '').trim().toLowerCase());
      if (matched && !hasil.includes(matched)) {
        hasil.push(matched);
      }
    });
    return hasil;
  }, []);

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

  const formatNilaiMentahKriteria = (kost, crit) => {
    const val = Number(kost?.nilai_mentah?.[crit.kode] ?? 0);
    if (crit.kode === 'C1') return formatRupiah(val);
    if (crit.kode === 'C2') return `${val} m`;
    if (crit.kode === 'C3') return val.toFixed(1).replace('.', ',');
    if (crit.daftarItem && crit.daftarItem.length > 0) {
      return `${val}/${crit.daftarItem.length}`;
    }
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

  useEffect(() => {
    if (!hasKostPutra && (tipeKost === 'Putra' || tipeKost === 'Campur')) {
      setTipeKost('Putra/Campur');
    } else if (hasKostPutra && tipeKost === 'Putra/Campur') {
      setTipeKost('Campur');
    }
  }, [hasKostPutra, tipeKost]);

  const dataTersaring = useMemo(() => {
    const normalized = String(tipeKost || '').trim().toLowerCase();
    let filtered = alternatif;

    if (tipeKost === 'Putri' || normalized === 'putri') {
      filtered = alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putri'
      );
    } else if (tipeKost === 'Putra' || normalized === 'putra') {
      filtered = alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putra'
      );
    } else if (tipeKost === 'Campur' || normalized === 'campur') {
      filtered = alternatif.filter(
        (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'campur'
      );
    } else if (normalized === 'putra/campur' || normalized === 'putra / campur') {
      if (hasKostPutra) {
        filtered = alternatif.filter(
          (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'putra'
        );
      } else {
        filtered = alternatif.filter(
          (k) => String(k.jenis_kost || '').trim().toLowerCase() === 'campur'
        );
      }
    }

    // Pastikan skor nilai_kriteria untuk kriteria tambahan berbasis item (C6+) selalu sinkron
    return filtered.map((kost) => {
      const nilaiKriteriaSync = { ...parseJsonObject(kost.nilai_kriteria) };
      daftarKriteriaAktif.forEach((crit) => {
        if (
          !['C1', 'C2', 'C3', 'C4', 'C5'].includes(crit.kode) &&
          crit.daftarItem &&
          crit.daftarItem.length > 0
        ) {
          nilaiKriteriaSync[crit.kode] = getItemAktifKost(kost, crit).length;
        }
      });
      return {
        ...kost,
        nilai_kriteria: nilaiKriteriaSync,
      };
    });
  }, [alternatif, tipeKost, hasKostPutra, daftarKriteriaAktif, getItemAktifKost]);

  const hasilRanking = useMemo(() => {
    return hitungSAW(dataTersaring, daftarKriteriaAktif, bobotDesimal);
  }, [dataTersaring, daftarKriteriaAktif, bobotDesimal]);

  const juara = hasilRanking[0];

  const simpanSesiPengguna = useCallback(async () => {
    if (isSavingLogRef.current) return;

    const bobotAktif = {};
    daftarKriteriaAktif.forEach((c) => {
      bobotAktif[c.kode] = Number(bobotPersen[c.kode] ?? 0);
    });

    const skorRaw = juara ? Number(juara.skor_akhir ?? 0) : 0;
    const skorTertinggi = Number.isFinite(skorRaw) ? Number(skorRaw.toFixed(4)) : 0;

    const payload = {
      nama_mahasiswa: 'Anonim',
      preferensi_bobot: bobotAktif,
      kost_terpilih_id: juara?.id || null,
      skor_tertinggi: skorTertinggi,
    };

    const signature = JSON.stringify({ tipeKost, ...payload });
    if (lastSavedSignatureRef.current === signature) return;

    lastSavedSignatureRef.current = signature;
    isSavingLogRef.current = true;
    setSaveLogError('');

    try {
      const { error } = await supabase
        .from('sesi_pengguna')
        .insert([payload])
        .select();

      if (error) {
        setSaveLogError(error.message || 'Gagal menyimpan sesi pengguna ke Supabase.');
        lastSavedSignatureRef.current = '';
      } else {
        setSaveLogError('');
      }
    } catch (err) {
      setSaveLogError(err?.message || 'Terjadi error tak terduga saat menyimpan sesi.');
      lastSavedSignatureRef.current = '';
    } finally {
      isSavingLogRef.current = false;
    }
  }, [daftarKriteriaAktif, bobotPersen, tipeKost, juara]);

  const navigateStep = useCallback(
    (nextStep) => {
      if (nextStep === step) return;
      if (nextStep === 'landing') {
        setStepHistory([]);
        setStep('landing');
        return;
      }
      setStepHistory((prev) => [...prev, step]);
      setStep(nextStep);
    },
    [step]
  );

  const handleMundurSatuHalaman = useCallback(() => {
    if (stepHistory.length > 0) {
      const prevStep = stepHistory[stepHistory.length - 1];
      setStepHistory((prev) => prev.slice(0, -1));
      if (prevStep === 'prioritas') {
        lastSavedSignatureRef.current = '';
        setSaveLogError('');
      }
      setStep(prevStep);
      return;
    }
    if (step !== 'landing') {
      setStep('landing');
    }
  }, [stepHistory, step]);

  const handleKePrioritas = () => {
    lastSavedSignatureRef.current = '';
    setSaveLogError('');
    navigateStep('prioritas');
  };

  const handleLihatHasil = () => {
    navigateStep('hasil');
    simpanSesiPengguna();
  };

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
      'Halo Admin SaranKost, saya ingin bertanya / mendaftarkan atau memperbarui data kost di sekitar Unika De La Salle Manado.';
    return `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(pesan)}`;
  };

  const getAlasanJuara = (juaraItem, semua) => {
    if (!juaraItem) return '';
    const unggul = [];

    daftarKriteriaAktif.forEach((c) => {
      const valJuara = Number(juaraItem.nilai_mentah?.[c.kode] ?? 0);
      const semuaNilai = semua.map((k) => Number(k.nilai_mentah?.[c.kode] ?? 0));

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
          unggul.push(
            `${c.namaTampil.toLowerCase()} terbaik (${formatLabelKebersihan(valJuara)})`
          );
        }
      } else if (c.daftarItem && c.daftarItem.length > 0) {
        const maxItem = Math.max(...semuaNilai);
        if (valJuara === maxItem && maxItem > 0) {
          const satuanLabel =
            c.kode === 'C4'
              ? 'fasilitas'
              : c.kode === 'C5'
              ? 'fitur keamanan'
              : 'rincian';
          unggul.push(
            `${c.namaTampil.toLowerCase()} paling lengkap (${maxItem} dari ${c.daftarItem.length} ${satuanLabel})`
          );
        }
      } else if (c.isCost) {
        const positif = semuaNilai.filter((v) => v > 0);
        if (positif.length > 0 && valJuara === Math.min(...positif)) {
          unggul.push(
            `${c.namaTampil.toLowerCase()} terendah (${formatNilaiMentahKriteria(juaraItem, c)})`
          );
        }
      } else {
        const maxVal = Math.max(...semuaNilai);
        if (valJuara === maxVal && maxVal > 0) {
          unggul.push(
            `${c.namaTampil.toLowerCase()} tertinggi (${formatNilaiMentahKriteria(juaraItem, c)})`
          );
        }
      }
    });

    const teksUnggul =
      unggul.length > 0
        ? `Paling direkomendasikan karena memiliki ${unggul.join(', ')} sesuai prioritas yang kamu pilih.`
        : 'Paling direkomendasikan karena memiliki kecocokan keseluruhan terbaik berdasarkan prioritas yang kamu pilih.';

    const maxHarga = Math.max(...semua.map((k) => Number(k.harga_bulanan || 0)));
    const catatanHarga =
      isKriteriaAktif('C1') &&
      Number(juaraItem.harga_bulanan) === maxHarga &&
      semua.length > 1
        ? ' Meski begitu, harganya paling tinggi dibanding pilihan lain.'
        : '';

    return teksUnggul + catatanHarga;
  };

  const comparePair = selectedCompareIds
    .map((id) => hasilRanking.find((k) => k.id === id))
    .filter(Boolean);

  // Semua kriteria aktif selain C1 (Harga) dan C2 (Jarak) yang ditampilkan rinciannya di kartu kost
  const kriteriaDetailKartu = useMemo(
    () => daftarKriteriaAktif.filter((c) => !['C1', 'C2'].includes(c.kode)),
    [daftarKriteriaAktif]
  );

  // Helper dinamis untuk merender rincian lengkap setiap kriteria (Fasilitas, Keamanan, Kebersihan, maupun kriteria baru di masa depan)
  const renderRincianKriteriaKost = (kost, variant = 'compact') => {
    if (!kost || kriteriaDetailKartu.length === 0) return null;

    const rows = kriteriaDetailKartu.map((crit) => {
      if (crit.daftarItem && crit.daftarItem.length > 0) {
        const aktifItems = getItemAktifKost(kost, crit);
        return {
          kode: crit.kode,
          label: `${crit.namaTampil} (${aktifItems.length}/${crit.daftarItem.length})`,
          value: aktifItems.length > 0 ? aktifItems.join(', ') : 'Tidak tersedia',
        };
      }

      if (crit.kode === 'C3') {
        const val = kost?.nilai_mentah?.[crit.kode];
        return {
          kode: crit.kode,
          label: crit.namaTampil,
          value:
            val !== undefined && val !== null
              ? formatLabelKebersihan(val)
              : 'Belum dinilai',
        };
      }

      const val = kost?.nilai_mentah?.[crit.kode];
      return {
        kode: crit.kode,
        label: crit.namaTampil,
        value:
          val !== undefined && val !== null
            ? formatNilaiMentahKriteria(kost, crit)
            : '-',
      };
    });

    if (variant === 'featured') {
      return (
        <div className="mt-3 space-y-1.5 rounded-2xl border border-[#183626]/15 bg-[#F6F8F1] p-3 text-xs text-[#183626]">
          {rows.map((row) => (
            <p key={row.kode} className="leading-relaxed">
              <b className="font-extrabold text-[#183626]">{row.label}:</b>{' '}
              <span className="text-[#4A5D52]">{row.value}</span>
            </p>
          ))}
        </div>
      );
    }

    return (
      <div className="mt-2 space-y-1">
        {rows.map((row) => (
          <p key={row.kode} className="text-[11px] leading-relaxed text-[#4A5D52]">
            <b className="text-[#183626]">{row.label}:</b> {row.value}
          </p>
        ))}
      </div>
    );
  };

  const isLanding = step === 'landing';

  return (
    <div
      className={`min-h-screen font-sans text-[#183626] ${
        isLanding ? 'bg-[#ECE4D3]' : 'bg-[#ECEFE3]'
      }`}
    >
      <style>{`
        @keyframes dialogNaikTurun {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
        @keyframes ilustrasiBernapas {
          0%, 100% { transform: scale(1) translateY(0px); }
          50% { transform: scale(1.015) translateY(-3px); }
        }
        @keyframes awanMelintas {
          0%, 100% { transform: translateX(0px); opacity: 0.55; }
          50% { transform: translateX(28px); opacity: 0.9; }
        }
        @keyframes bintangKelip {
          0%, 100% { transform: scale(0.85) rotate(0deg); opacity: 0.45; }
          50% { transform: scale(1.25) rotate(18deg); opacity: 1; }
        }
        @keyframes badgeGoyang {
          0%, 100% { transform: rotate(3deg) translateY(0px); }
          50% { transform: rotate(3deg) translateY(-5px); }
        }
        .anim-dialog-1 {
          animation: dialogNaikTurun 2.8s ease-in-out infinite;
        }
        .anim-dialog-2 {
          animation: dialogNaikTurun 3.2s ease-in-out 1.1s infinite;
        }
        .anim-ilustrasi-hidup {
          transform-origin: bottom center;
          animation: ilustrasiBernapas 4.8s ease-in-out infinite;
        }
        .anim-awan-1 {
          animation: awanMelintas 10s ease-in-out infinite;
        }
        .anim-bintang {
          animation: bintangKelip 2.6s ease-in-out infinite;
        }
        .anim-badge {
          animation: badgeGoyang 3s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .anim-dialog-1,
          .anim-dialog-2,
          .anim-ilustrasi-hidup,
          .anim-awan-1,
          .anim-bintang,
          .anim-badge {
            animation: none !important;
          }
        }
      `}</style>

      {isLanding ? (
        <main className="w-full overflow-x-hidden bg-[#ECE4D3]">
          {errorMsg && (
            <div className="mx-auto max-w-6xl px-4 pt-4">
              <div className="rounded-2xl border-2 border-red-600 bg-red-50 p-4 text-xs font-medium text-red-800">
                Gagal memuat data Supabase: {errorMsg}
              </div>
            </div>
          )}

          <section className="relative w-full bg-[#D4EDFA]">
            <header className="relative z-30 mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-5 sm:px-8 sm:pt-6">
              <button
                type="button"
                onClick={() => navigateStep('landing')}
                className="flex items-center gap-2.5 text-left focus:outline-none"
              >
                <img
                  src="/logo-sarankost.png"
                  alt="Logo SaranKost"
                  className="h-12 w-auto shrink-0 object-contain sm:h-14"
                />
                <span className="text-lg font-extrabold tracking-tight text-[#183626] sm:text-2xl">
                  SaranKost
                </span>
              </button>

              <Link
                href="/admin"
                className="shrink-0 rounded-full border-2 border-[#183626] bg-white px-4 py-1.5 text-xs font-extrabold text-[#183626] shadow-[0_3px_0_#183626] transition hover:bg-[#183626] hover:text-white active:translate-y-[1px] sm:px-5 sm:py-2"
              >
                Masuk admin
              </Link>
            </header>

            <div className="relative z-20 mx-auto max-w-6xl px-4 pt-6 pb-4 sm:px-8 md:pointer-events-none md:absolute md:inset-x-0 md:top-20 md:pt-4 lg:top-24">
              <div className="md:pointer-events-auto md:max-w-[44%]">
                <h1 className="text-3xl font-extrabold leading-[1.1] tracking-tight text-[#183626] sm:text-4xl lg:text-[48px]">
                  Cari kost sekitar De La Salle Manado, tanpa pusing.
                </h1>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#183626]/90 sm:text-base">
                  Pilih apa yang paling penting buatmu, lalu lihat kos mana yang paling cocok dan kenapa.
                </p>

                <div className="mt-5">
                  <button
                    type="button"
                    onClick={handleKePrioritas}
                    className="cursor-pointer rounded-full border-2 border-[#183626] bg-[#F7D02C] px-7 py-2.5 text-xs font-extrabold text-[#183626] shadow-[0_4px_0_#183626] transition hover:brightness-95 active:translate-y-[2px] active:shadow-[0_2px_0_#183626] sm:px-8 sm:py-3 sm:text-sm"
                  >
                    Mulai cari kost
                  </button>
                </div>
              </div>
            </div>

            <div className="relative w-full min-h-[220px] overflow-hidden bg-[#D4EDFA] sm:min-h-[360px] md:-mt-14 md:min-h-[500px] lg:-mt-16 lg:min-h-[560px]">
              {sceneSrc ? (
                <img
                  key={sceneSrc}
                  ref={sceneImgRef}
                  src={sceneSrc}
                  alt="Ilustrasi mahasiswa mencari kost sekitar Universitas Katolik De La Salle Manado"
                  onError={() => handleSceneError(sceneIdx)}
                  className="anim-ilustrasi-hidup block h-auto w-full select-none"
                />
              ) : (
                <div className="flex h-64 items-center justify-center bg-[#D4EDFA] md:h-[520px]">
                  <IlustrasiKamar className="h-44 w-72" />
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-[#D4EDFA] to-transparent md:hidden" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-[#ECE4D3] sm:h-14" />

              <span
                aria-hidden="true"
                className="anim-awan-1 pointer-events-none absolute top-[14%] left-[44%] h-[3%] w-[7%] rounded-full bg-white/75 blur-[1px]"
              />
              <span
                aria-hidden="true"
                className="anim-bintang pointer-events-none absolute top-[18%] right-[20%] text-sm font-extrabold text-[#F7D02C] sm:text-lg"
              >
                ✦
              </span>

              <div className="anim-dialog-1 pointer-events-none absolute top-[35%] left-[34%] z-10 sm:top-[37%] sm:left-[38%]">
                <div className="relative rounded-2xl border-2 border-[#183626] bg-white px-2.5 py-1 text-[9px] font-extrabold text-[#183626] shadow-[0_3px_0_#183626] sm:px-3.5 sm:py-1.5 sm:text-xs">
                  Cari kost dekat kampus?
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1.5 right-4 h-3 w-3 rotate-45 border-r-2 border-b-2 border-[#183626] bg-white"
                  />
                </div>
              </div>

              <div className="anim-dialog-2 pointer-events-none absolute top-[25%] left-[57%] z-10 sm:top-[30%] sm:left-[58%]">
                <div className="relative rounded-2xl border-2 border-[#183626] bg-[#FFFDF4] px-2.5 py-1 text-[9px] font-extrabold text-[#183626] shadow-[0_3px_0_#183626] sm:px-3.5 sm:py-1.5 sm:text-xs">
                  Cek SaranKost aja!
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1.5 left-5 h-3 w-3 rotate-45 border-r-2 border-b-2 border-[#183626] bg-[#FFFDF4]"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="mx-auto max-w-6xl px-4 pt-4 pb-10 sm:px-8 sm:pt-6">
            <h2 className="text-xl font-extrabold text-[#183626] sm:text-2xl">
              Cara kerjanya
            </h2>

            <div className="mt-4 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
              <div className="space-y-3.5 lg:col-span-7">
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
                    className="flex items-center gap-4 rounded-2xl border-2 border-[#183626] bg-white px-5 py-4 shadow-[0_4px_0_#1B5E3A] transition hover:-translate-y-0.5"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#183626] bg-[#F7D02C] text-xs font-extrabold text-[#183626]">
                      {card.no}
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-[#183626]">
                        {card.judul}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#4A5D52]">{card.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pratinjau kartu rekomendasi yang menyerupai output hasil sistem (tanpa angka skor) */}
              <div className="relative lg:col-span-5">
                <span className="anim-badge absolute -top-3 right-4 z-10 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-0.5 text-xs font-extrabold text-[#183626]">
                  Paling cocok
                </span>
                <div className="rounded-3xl border-2 border-[#183626] bg-white p-5 shadow-[0_5px_0_#1B5E3A]">
                  <div className="relative overflow-hidden rounded-2xl border-2 border-[#1B5E3A]">
                    <IlustrasiKamar className="h-32 w-full" />
                    <span className="absolute bottom-2 left-2 rounded-full bg-[#183626]/85 px-2.5 py-0.5 text-[10px] font-bold text-white">
                      Contoh hasil
                    </span>
                  </div>

                  <div className="mt-3.5">
                    <h3 className="text-base font-extrabold text-[#183626]">
                      Kost Harmoni
                    </h3>
                    <p className="mt-0.5 text-xs font-semibold text-[#4A5D52]">
                      Rp650.000/bulan · 350 m ke kampus · Kairagi I, Manado
                    </p>
                    <p className="mt-2 text-[11px] leading-relaxed text-[#4A5D52]">
                      Paling direkomendasikan karena memiliki harga terjangkau, jarak dekat ke kampus, serta fasilitas dan keamanan lengkap sesuai prioritasmu.
                    </p>

                    <div className="mt-2.5 space-y-1 rounded-2xl border border-[#183626]/15 bg-[#F6F8F1] p-3 text-[11px] text-[#4A5D52]">
                      <p>
                        <b className="text-[#183626]">Kebersihan Lingkungan:</b> Baik (4/5)
                      </p>
                      <p>
                        <b className="text-[#183626]">Fasilitas (6/8):</b> Kasur, Lemari, Meja, WiFi, KM dalam, Dapur bersama
                      </p>
                      <p>
                        <b className="text-[#183626]">Keamanan (4/4):</b> Penjaga, CCTV, Gerbang, Jam malam
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3 py-1 text-[11px] font-extrabold text-[#183626]">
                        <span>Buka di Google Maps</span>
                        <span aria-hidden="true">↗</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#183626] bg-[#22C55E] px-3 py-1 text-[11px] font-extrabold text-[#183626]">
                        <span className="h-2 w-2 rounded-full bg-white" />
                        Hubungi via WhatsApp
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <footer className="mt-8 flex flex-col items-center gap-3 text-center">
              <div className="flex flex-col items-center gap-2.5 rounded-2xl border-2 border-[#183626] bg-white/80 px-5 py-4 shadow-[0_3px_0_#1B5E3A] sm:flex-row sm:gap-4 sm:text-left">
                <p className="text-xs leading-relaxed text-[#183626]">
                  <b>Anda pemilik kost di sekitar De La Salle?</b> Hubungi admin agar kost Anda bisa ditampilkan di SaranKost.
                </p>
                <a
                  href={makeAdminWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 rounded-full border-2 border-[#183626] bg-[#22C55E] px-5 py-2 text-xs font-extrabold text-[#183626] shadow-[0_3px_0_#183626] transition hover:brightness-95 active:translate-y-[1px]"
                >
                  <span className="h-2 w-2 rounded-full bg-white" />
                  Hubungi Admin via WhatsApp (+{ADMIN_WA_NUMBER})
                </a>
              </div>

              <p className="text-[11px] text-[#5C6F64]">
                Hasil adalah alat bantu, bukan keputusan mutlak. Pilihanmu disimpan tanpa nama untuk statistik. Data pada pratinjau halaman ini merupakan contoh.
              </p>
            </footer>
          </section>
        </main>
      ) : (
        <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          <header className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigateStep('landing')}
              className="flex items-center gap-2.5 text-left focus:outline-none"
            >
              <img
                src="/logo-sarankost.png"
                alt="Logo SaranKost"
                className="h-11 w-auto shrink-0 rounded-lg object-contain sm:h-12"
              />
              <span className="text-lg font-extrabold tracking-tight text-[#183626] sm:text-xl">
                SaranKost
              </span>
            </button>

            {step === 'hasil' && (
              <span className="shrink-0 rounded-full bg-[#F7D02C] px-3.5 py-1 text-xs font-bold text-[#183626]">
                {loading ? 'Memuat data...' : `${dataTersaring.length} kost aktif`}
              </span>
            )}
          </header>

          <nav className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleMundurSatuHalaman}
              title="Kembali ke halaman sebelumnya"
              aria-label="Kembali ke halaman sebelumnya"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#183626] bg-white text-[#183626] transition hover:bg-[#F7D02C] active:translate-y-[1px]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
            </button>
            {[
              { id: 'prioritas', label: '1. Prioritas' },
              { id: 'hasil', label: '2. Hasil' },
              { id: 'bandingkan', label: '3. Bandingkan' },
            ].map((tab) => {
              const aktif = step === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    if (tab.id === 'hasil') {
                      handleLihatHasil();
                    } else if (tab.id === 'prioritas') {
                      handleKePrioritas();
                    } else {
                      navigateStep(tab.id);
                    }
                  }}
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

          {errorMsg && (
            <div className="mt-6 rounded-2xl border-2 border-red-600 bg-red-50 p-4 text-xs font-medium text-red-800">
              Gagal memuat data Supabase: {errorMsg}
            </div>
          )}

          {saveLogError && (
            <div className="mt-4 rounded-2xl border-2 border-red-600 bg-red-50 p-4 text-xs font-medium text-red-800">
              Gagal menyimpan sesi ke tabel <b>sesi_pengguna</b>: {saveLogError}
            </div>
          )}

          {step === 'prioritas' && (
            <div className="mt-6 space-y-5">
              <div className="flex flex-col justify-between gap-4 rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] md:flex-row md:items-center">
                <div>
                  <h2 className="text-sm font-extrabold text-[#183626]">
                    Kamu mencari kost untuk siapa?
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A5D52]">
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
                  onClick={() => navigateStep('landing')}
                  className="rounded-full border-2 border-[#183626] bg-white px-6 py-2 text-xs font-bold text-[#183626] hover:bg-slate-100"
                >
                  Kembali
                </button>
                <button
                  onClick={handleLihatHasil}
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
                                    className="h-40 w-full object-cover transition duration-200 group-hover:scale-105"
                                  />
                                  <span className="absolute bottom-2 right-2 rounded-full bg-[#183626]/85 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                    {daftarFotoJuara.length > 1
                                      ? `Lihat ${daftarFotoJuara.length} foto`
                                      : 'Perbesar foto'}
                                  </span>
                                </button>
                              </div>
                            ) : (
                              <IlustrasiKamar className="h-40 w-full" />
                            );
                          })()}
                        </div>

                        <div className="md:col-span-8">
                          <h2 className="text-xl font-extrabold text-[#183626]">
                            {juara.nama_kost}
                          </h2>
                          <p className="mt-1 text-xs font-semibold text-[#4A5D52]">
                            {formatRupiah(juara.harga_bulanan)}/bulan · {juara.jarak_meter} m ke kampus ·{' '}
                            {juara.alamat || 'Sekitar Unika De La Salle Manado'}
                          </p>
                          <p className="mt-2.5 text-xs leading-relaxed text-[#4A5D52]">
                            {getAlasanJuara(juara, hasilRanking)}
                          </p>

                          {/* Rincian lengkap seluruh kriteria (Fasilitas, Keamanan, Kebersihan, & kriteria tambahan di masa depan) */}
                          {renderRincianKriteriaKost(juara, 'featured')}

                          <div className="mt-4 flex flex-wrap items-center gap-2.5">
                            {getValidMapsUrl(juara.link_gmaps) ? (
                              <a
                                href={getValidMapsUrl(juara.link_gmaps)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-4 py-1.5 text-xs font-extrabold text-[#183626] transition hover:brightness-95"
                              >
                                <span>Buka di Google Maps</span>
                                <span aria-hidden="true">↗</span>
                              </a>
                            ) : (
                              <span className="inline-block rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1 text-[11px] font-semibold text-slate-500">
                                Link Google Maps belum tersedia
                              </span>
                            )}

                            {hasValidWhatsApp(juara) ? (
                              <a
                                href={makeWhatsAppUrl(juara)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 rounded-full border-2 border-[#183626] bg-[#22C55E] px-4 py-1.5 text-xs font-extrabold text-[#183626] transition hover:brightness-95"
                              >
                                <span className="h-2.5 w-2.5 rounded-full bg-white" />
                                Hubungi via WhatsApp
                              </a>
                            ) : (
                              <span className="inline-block rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1 text-[11px] font-semibold text-slate-500">
                                Kontak WhatsApp belum tersedia
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A] lg:col-span-4">
                      <h3 className="text-sm font-extrabold text-[#183626]">Prioritas kamu</h3>
                      <p className="text-xs text-[#4A5D52]">Dipakai untuk mengurutkan kos</p>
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
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-[#183626]">
                          Urutan rekomendasi kost
                        </h3>
                        <p className="text-xs text-[#4A5D52]">
                          Pilih maksimal 2 kost untuk dibandingkan berdampingan.
                        </p>
                      </div>
                      {selectedCompareIds.length === 2 && (
                        <button
                          type="button"
                          onClick={() => navigateStep('bandingkan')}
                          className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-4 py-1.5 text-xs font-extrabold text-[#183626]"
                        >
                          Bandingkan 2 kost terpilih →
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {hasilRanking.map((kost, idx) => {
                        const fotoKost = getFotoUtama(kost);
                        const terpilihBanding = selectedCompareIds.includes(kost.id);
                        const mapsUrl = getValidMapsUrl(kost.link_gmaps);

                        return (
                          <div
                            key={kost.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => openDetailKost(kost, idx + 1)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openDetailKost(kost, idx + 1);
                              }
                            }}
                            className="cursor-pointer rounded-2xl border-2 border-[#183626] bg-white p-4 shadow-[0_4px_0_#1B5E3A] transition hover:-translate-y-0.5"
                          >
                            <div className="flex gap-4">
                              <div className="w-28 shrink-0">
                                {fotoKost ? (
                                  <div className="block w-full overflow-hidden rounded-xl border border-[#183626]">
                                    <img
                                      src={fotoKost}
                                      alt={kost.nama_kost}
                                      className="h-24 w-full object-cover"
                                    />
                                  </div>
                                ) : (
                                  <IlustrasiKamar className="h-24 w-full" />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <div>
                                  <span className="inline-block rounded-full bg-[#DCEAD7] px-2.5 py-0.5 text-[10px] font-extrabold text-[#183626]">
                                    Peringkat #{idx + 1}
                                  </span>
                                  <h4 className="mt-1 truncate text-sm font-extrabold text-[#183626]">
                                    {kost.nama_kost}
                                  </h4>
                                </div>

                                <p className="mt-1 text-xs font-semibold text-[#4A5D52]">
                                  {formatRupiah(kost.harga_bulanan)}/bln · {kost.jarak_meter} m
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-[#5C6F64]">
                                  {kost.alamat || 'Sekitar Unika De La Salle Manado'}
                                </p>

                                {renderRincianKriteriaKost(kost, 'compact')}
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                              <div className="flex flex-wrap items-center gap-2">
                                {mapsUrl ? (
                                  <a
                                    href={mapsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#183626] bg-[#F7D02C] px-3 py-1 text-[11px] font-extrabold text-[#183626] transition hover:brightness-95"
                                  >
                                    <span>Google Maps</span>
                                    <span aria-hidden="true">↗</span>
                                  </a>
                                ) : (
                                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-slate-500">
                                    Belum ada link Maps
                                  </span>
                                )}

                                {hasValidWhatsApp(kost) && (
                                  <a
                                    href={makeWhatsAppUrl(kost)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#183626] bg-[#22C55E] px-3 py-1 text-[11px] font-extrabold text-[#183626] transition hover:brightness-95"
                                  >
                                    WhatsApp
                                  </a>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleCompare(kost.id);
                                }}
                                className={`rounded-full border border-[#183626] px-3 py-1 text-[11px] font-bold transition ${
                                  terpilihBanding
                                    ? 'bg-[#183626] text-white'
                                    : 'bg-white text-[#183626] hover:bg-slate-100'
                                }`}
                              >
                                {terpilihBanding ? 'Terpilih banding' : 'Pilih banding'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl border-2 border-[#183626] bg-white p-5 shadow-[0_4px_0_#1B5E3A]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#183626]">
                          Rekomendasi ini dihitung menggunakan metode Simple Additive Weighting.
                          Silahkan tekan tombol di bawah jika kamu ingin lihat detail perhitungan SAW
                        </h3>
                        <p className="text-xs text-[#4A5D52]">
                          Lihat data mentah, konversi skala kecocokan (1–5), serta normalisasi (R) dan nilai akhir (V).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDetailSaw((prev) => !prev)}
                        className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-4 py-1.5 text-xs font-extrabold text-[#183626]"
                      >
                        {showDetailSaw ? 'Sembunyikan detail' : 'Tampilkan detail'}
                      </button>
                    </div>

                    {showDetailSaw && (
                      <div className="mt-4 space-y-6 border-t border-slate-200 pt-4 text-xs">
                        <div>
                          <h4 className="font-extrabold text-[#183626]">
                            1. Data mentah alternatif
                          </h4>
                          <div className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200">
                            <table className="min-w-max w-full border-collapse text-left">
                              <thead>
                                <tr className="border-b border-slate-200 bg-[#F3F5EC] text-[#183626]">
                                  <th className="sticky left-0 z-10 min-w-[140px] border-r border-slate-200 bg-[#F3F5EC] px-4 py-2.5 font-extrabold whitespace-nowrap">
                                    Alternatif
                                  </th>
                                  {daftarKriteriaAktif.map((c) => (
                                    <th
                                      key={c.kode}
                                      className="px-4 py-2.5 font-extrabold whitespace-nowrap"
                                    >
                                      {c.displayKode} ({c.namaTampil})
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                                {hasilRanking.map((kost) => (
                                  <tr key={kost.id} className="hover:bg-slate-50/80">
                                    <td className="sticky left-0 z-10 min-w-[140px] border-r border-slate-200 bg-white px-4 py-2.5 font-bold text-[#183626] whitespace-nowrap">
                                      {kost.nama_kost}
                                    </td>
                                    {daftarKriteriaAktif.map((c) => (
                                      <td
                                        key={c.kode}
                                        className="px-4 py-2.5 whitespace-nowrap tabular-nums"
                                      >
                                        {formatNilaiMentahKriteria(kost, c)}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-extrabold text-[#183626]">
                            2. Matriks keputusan / rating kecocokan (X) — skala 1–5
                          </h4>
                          <div className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200">
                            <table className="min-w-max w-full border-collapse text-left">
                              <thead>
                                <tr className="border-b border-slate-200 bg-[#F3F5EC] text-[#183626]">
                                  <th className="sticky left-0 z-10 min-w-[140px] border-r border-slate-200 bg-[#F3F5EC] px-4 py-2.5 font-extrabold whitespace-nowrap">
                                    Alternatif
                                  </th>
                                  {daftarKriteriaAktif.map((c) => (
                                    <th
                                      key={c.kode}
                                      className="px-4 py-2.5 text-center font-extrabold whitespace-nowrap"
                                    >
                                      {c.displayKode} ({c.isCost ? 'Cost' : 'Benefit'})
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                                {hasilRanking.map((kost) => (
                                  <tr key={kost.id} className="hover:bg-slate-50/80">
                                    <td className="sticky left-0 z-10 min-w-[140px] border-r border-slate-200 bg-white px-4 py-2.5 font-bold text-[#183626] whitespace-nowrap">
                                      {kost.nama_kost}
                                    </td>
                                    {daftarKriteriaAktif.map((c) => (
                                      <td
                                        key={c.kode}
                                        className="px-4 py-2.5 text-center font-semibold whitespace-nowrap tabular-nums"
                                      >
                                        {kost.nilai?.[c.kode] ?? 0}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div>
                          <h4 className="font-extrabold text-[#183626]">
                            3. Matriks ternormalisasi (R) & nilai akhir (V)
                          </h4>
                          <p className="font-extrabold text-[#183626]">
                            (Nilai V = matriks ternormalisasi x bobot kriteria)
                          </p>
                          <div className="mt-2.5 overflow-x-auto rounded-xl border border-slate-200">
                            <table className="min-w-max w-full border-collapse text-left">
                              <thead>
                                <tr className="border-b border-slate-200 bg-[#F3F5EC] text-[#183626]">
                                  <th className="sticky left-0 z-10 min-w-[140px] border-r border-slate-200 bg-[#F3F5EC] px-4 py-2.5 font-extrabold whitespace-nowrap">
                                    Alternatif
                                  </th>
                                  {daftarKriteriaAktif.map((c) => (
                                    <th
                                      key={c.kode}
                                      className="px-4 py-2.5 text-right font-extrabold whitespace-nowrap"
                                    >
                                      R_{c.displayKode}
                                    </th>
                                  ))}
                                  <th className="bg-[#DCEAD7]/60 px-4 py-2.5 text-right font-extrabold whitespace-nowrap">
                                    Nilai V
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                                {hasilRanking.map((kost) => (
                                  <tr key={kost.id} className="hover:bg-slate-50/80">
                                    <td className="sticky left-0 z-10 min-w-[140px] border-r border-slate-200 bg-white px-4 py-2.5 font-bold text-[#183626] whitespace-nowrap">
                                      {kost.nama_kost}
                                    </td>
                                    {daftarKriteriaAktif.map((c) => (
                                      <td
                                        key={c.kode}
                                        className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums"
                                      >
                                        {format4Desimal(kost.normalisasi?.[c.kode] ?? 0)}
                                      </td>
                                    ))}
                                    <td className="bg-[#DCEAD7]/30 px-4 py-2.5 text-right font-extrabold text-[#183626] whitespace-nowrap tabular-nums">
                                      {format4Desimal(kost.skor_akhir)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {juara && (
                          <div className="rounded-xl border border-[#183626] bg-[#DCEAD7] px-4 py-3 text-xs text-[#183626]">
                            <b>Kesimpulan:</b> Berdasarkan prioritas yang kamu pilih,{' '}
                            <b>{juara.nama_kost}</b> menempati peringkat pertama dengan nilai akhir tertinggi sebesar{' '}
                            <b>{format4Desimal(juara.skor_akhir)}</b>.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleKePrioritas}
                      className="rounded-full border-2 border-[#183626] bg-white px-6 py-2 text-xs font-bold text-[#183626] hover:bg-slate-100"
                    >
                      Ubah prioritas
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateStep('bandingkan')}
                      className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-7 py-2.5 text-xs font-extrabold text-[#183626] shadow-[0_3px_0_#1B5E3A]"
                    >
                      Bandingkan kost
                    </button>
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
                      const mapsUrl = getValidMapsUrl(kost.link_gmaps);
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
                                className="h-40 w-full object-cover transition group-hover:scale-105"
                              />
                            </button>
                          ) : (
                            <IlustrasiKamar className="h-40 w-full" />
                          )}

                          <div className="mt-4">
                            <span className="inline-block rounded-full bg-[#DCEAD7] px-3 py-0.5 text-[11px] font-extrabold text-[#183626]">
                              Peringkat #{rank}
                            </span>
                            <h2 className="mt-1.5 text-xl font-extrabold text-[#183626]">
                              {kost.nama_kost}
                            </h2>
                            <p className="mt-0.5 text-xs font-semibold text-[#4A5D52]">
                              {formatRupiah(kost.harga_bulanan)}/bulan · {kost.jarak_meter} m ke kampus
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#5C6F64]">
                              {kost.alamat || 'Sekitar Unika De La Salle Manado'}
                            </p>
                          </div>

                          {/* Rincian lengkap item kriteria (Fasilitas, Keamanan, Kebersihan, dll.) tanpa skor akhir */}
                          {renderRincianKriteriaKost(kost, 'featured')}

                          <div className="mt-4 flex flex-wrap items-center gap-2.5">
                            {mapsUrl ? (
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-4 py-1.5 text-xs font-extrabold text-[#183626]"
                              >
                                <span>Buka di Google Maps</span>
                                <span aria-hidden="true">↗</span>
                              </a>
                            ) : (
                              <span className="inline-block rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1 text-[11px] font-semibold text-slate-500">
                                Link Google Maps belum tersedia
                              </span>
                            )}

                            {hasValidWhatsApp(kost) ? (
                              <a
                                href={makeWhatsAppUrl(kost)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 rounded-full border-2 border-[#183626] bg-[#22C55E] px-4 py-1.5 text-xs font-extrabold text-[#183626]"
                              >
                                <span className="h-2.5 w-2.5 rounded-full bg-white" />
                                Hubungi via WhatsApp
                              </a>
                            ) : (
                              <span className="inline-block rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1 text-[11px] font-semibold text-slate-500">
                                Kontak WhatsApp belum tersedia
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {(() => {
                    const [k1, k2] = comparePair;
                    const rank1 = hasilRanking.findIndex((item) => item.id === k1.id) + 1;
                    const rank2 = hasilRanking.findIndex((item) => item.id === k2.id) + 1;

                    const rows = daftarKriteriaAktif.map((c) => {
                      const n1 = Number(k1.nilai_mentah?.[c.kode] ?? 0);
                      const n2 = Number(k2.nilai_mentah?.[c.kode] ?? 0);
                      let win = 'Seimbang';
                      if (c.isCost) {
                        if (n1 < n2) win = k1.nama_kost;
                        else if (n2 < n1) win = k2.nama_kost;
                      } else {
                        if (n1 > n2) win = k1.nama_kost;
                        else if (n2 > n1) win = k2.nama_kost;
                      }

                      const detail1 =
                        c.daftarItem && c.daftarItem.length > 0
                          ? getItemAktifKost(k1, c).join(', ')
                          : null;
                      const detail2 =
                        c.daftarItem && c.daftarItem.length > 0
                          ? getItemAktifKost(k2, c).join(', ')
                          : null;

                      return {
                        kode: c.kode,
                        label: c.namaTampil,
                        v1:
                          c.kode === 'C3'
                            ? formatLabelKebersihan(n1)
                            : formatNilaiMentahKriteria(k1, c),
                        v2:
                          c.kode === 'C3'
                            ? formatLabelKebersihan(n2)
                            : formatNilaiMentahKriteria(k2, c),
                        detail1,
                        detail2,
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
                          <table className="min-w-[540px] w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[#183626]">
                                <th className="px-3 py-2.5 font-extrabold">Kriteria</th>
                                <th className="px-3 py-2.5 font-extrabold">{k1.nama_kost}</th>
                                <th className="px-3 py-2.5 font-extrabold">{k2.nama_kost}</th>
                                <th className="px-3 py-2.5 font-extrabold">Lebih baik</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-[#4A5D52]">
                              {rows.map((r) => (
                                <tr key={r.kode} className="align-top">
                                  <td className="px-3 py-2.5 font-semibold text-[#183626]">
                                    {r.label}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span className="font-semibold text-[#183626]">{r.v1}</span>
                                    {r.detail1 && (
                                      <span className="mt-0.5 block text-[11px] text-[#5C6F64]">
                                        {r.detail1}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span className="font-semibold text-[#183626]">{r.v2}</span>
                                    {r.detail2 && (
                                      <span className="mt-0.5 block text-[11px] text-[#5C6F64]">
                                        {r.detail2}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 font-extrabold text-[#183626] whitespace-nowrap">
                                    {r.win}
                                  </td>
                                </tr>
                              ))}
                              <tr className="bg-[#F6F8F1] font-extrabold text-[#183626]">
                                <td className="px-3 py-2.5">Peringkat sesuai prioritas</td>
                                <td className="px-3 py-2.5">Peringkat #{rank1}</td>
                                <td className="px-3 py-2.5">Peringkat #{rank2}</td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  {rank1 <= rank2 ? k1.nama_kost : k2.nama_kost}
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
                      onClick={handleKePrioritas}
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
      )}

      {/* Modal Detail Kost Versi Besar */}
      {detailKostModal.open && detailKostModal.kost && (() => {
        const kost = detailKostModal.kost;
        const daftarFoto = getDaftarFoto(kost);
        const activePhotoIdx =
          daftarFoto.length > 0
            ? Math.min(detailKostModal.photoIndex, daftarFoto.length - 1)
            : 0;
        const activePhotoUrl = daftarFoto[activePhotoIdx] || null;
        const mapsUrl = getValidMapsUrl(kost.link_gmaps);
        const terpilihBanding = selectedCompareIds.includes(kost.id);

        return (
          <div
            onClick={() => setDetailKostModal((prev) => ({ ...prev, open: false }))}
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3 sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 border-[#183626] bg-white p-5 shadow-[0_6px_0_#1B5E3A] sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {detailKostModal.rank && (
                    <span className="inline-block rounded-full bg-[#DCEAD7] px-3 py-1 text-xs font-extrabold text-[#183626]">
                      Peringkat #{detailKostModal.rank}
                    </span>
                  )}
                  {kost.jenis_kost && (
                    <span className="inline-block rounded-full border border-[#183626] bg-[#F6F8F1] px-3 py-1 text-xs font-bold text-[#183626]">
                      Kost {kost.jenis_kost}
                    </span>
                  )}
                  {detailKostModal.rank === 1 && (
                    <span className="inline-block rounded-full border border-[#183626] bg-[#F7D02C] px-3 py-1 text-xs font-extrabold text-[#183626]">
                      Paling cocok
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setDetailKostModal((prev) => ({ ...prev, open: false }))}
                  className="rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-1 text-xs font-extrabold text-[#183626] transition hover:brightness-95"
                >
                  Tutup ✕
                </button>
              </div>

              <div className="mt-4">
                {activePhotoUrl ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => openLightbox(kost, activePhotoIdx)}
                      className="group relative block w-full overflow-hidden rounded-2xl border-2 border-[#1B5E3A] focus:outline-none"
                      title="Klik untuk memperbesar foto"
                    >
                      <img
                        src={activePhotoUrl}
                        alt={kost.nama_kost}
                        className="h-56 w-full object-cover transition duration-200 group-hover:scale-105 sm:h-64"
                      />
                      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-[#183626]/85 px-3 py-1 text-[11px] font-bold text-white">
                        {daftarFoto.length > 1
                          ? `Foto ${activePhotoIdx + 1}/${daftarFoto.length} · Perbesar`
                          : 'Perbesar foto'}
                      </span>
                    </button>

                    {daftarFoto.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {daftarFoto.map((src, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setDetailKostModal((prev) => ({ ...prev, photoIndex: idx }))
                            }
                            className={`shrink-0 overflow-hidden rounded-xl border-2 transition ${
                              activePhotoIdx === idx
                                ? 'border-[#183626] ring-2 ring-[#F7D02C]'
                                : 'border-transparent opacity-65 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={src}
                              alt={`${kost.nama_kost} - Foto ${idx + 1}`}
                              className="h-14 w-20 object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <IlustrasiKamar className="h-52 w-full" />
                )}
              </div>

              <div className="mt-4">
                <h3 className="break-words text-xl font-extrabold text-[#183626] sm:text-2xl">
                  {kost.nama_kost}
                </h3>
                <p className="mt-1 text-sm font-bold text-[#1B5E3A]">
                  {formatRupiah(kost.harga_bulanan)}/bulan · {kost.jarak_meter} m ke kampus
                </p>

                <div className="mt-2.5 rounded-2xl border border-[#183626]/15 bg-[#FFFDF4] px-3.5 py-2.5 text-xs text-[#183626]">
                  <span className="font-extrabold">Alamat lengkap: </span>
                  <span className="break-words leading-relaxed text-[#4A5D52]">
                    {kost.alamat || 'Sekitar Unika De La Salle Manado'}
                  </span>
                </div>

                {detailKostModal.rank === 1 && (
                  <p className="mt-2.5 text-xs leading-relaxed text-[#4A5D52]">
                    {getAlasanJuara(kost, hasilRanking)}
                  </p>
                )}

                {renderRincianKriteriaKost(kost, 'featured')}

                {hasValidWhatsApp(kost) && (
                  <p className="mt-2.5 text-xs text-[#4A5D52]">
                    <b className="font-extrabold text-[#183626]">Kontak WhatsApp:</b>{' '}
                    {kost.kontak_wa}
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  {mapsUrl ? (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-4 py-1.5 text-xs font-extrabold text-[#183626] transition hover:brightness-95"
                    >
                      <span>Buka di Google Maps</span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  ) : (
                    <span className="inline-block rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1.5 text-[11px] font-semibold text-slate-500">
                      Link Google Maps belum tersedia
                    </span>
                  )}

                  {hasValidWhatsApp(kost) ? (
                    <a
                      href={makeWhatsAppUrl(kost)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full border-2 border-[#183626] bg-[#22C55E] px-4 py-1.5 text-xs font-extrabold text-[#183626] transition hover:brightness-95"
                    >
                      <span className="h-2.5 w-2.5 rounded-full bg-white" />
                      Hubungi via WhatsApp
                    </a>
                  ) : (
                    <span className="inline-block rounded-full border border-slate-300 bg-slate-100 px-3.5 py-1.5 text-[11px] font-semibold text-slate-500">
                      Kontak WhatsApp belum tersedia
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => toggleCompare(kost.id)}
                  className={`rounded-full border-2 border-[#183626] px-4 py-1.5 text-xs font-extrabold transition ${
                    terpilihBanding
                      ? 'bg-[#183626] text-white'
                      : 'bg-white text-[#183626] hover:bg-slate-100'
                  }`}
                >
                  {terpilihBanding ? 'Terpilih banding' : 'Pilih banding'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Lightbox Galeri Foto Kost */}
      {lightbox.open && (
        <div
          onClick={() => setLightbox((prev) => ({ ...prev, open: false }))}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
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