'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import DashboardTab from '@/components/admin/DashboardTab';
import AlternatifTab from '@/components/admin/AlternatifTab';
import KriteriaTab from '@/components/admin/KriteriaTab';
import MatriksNilaiTab from '@/components/admin/MatriksNilaiTab';
import SimulasiSawTab from '@/components/admin/SimulasiSawTab';
import LaporanEksporTab from '@/components/admin/LaporanEksporTab';

const ADMIN_SCENE_CANDIDATES = [
  '/admin-scene.jpg',
  '/admin-scene.jpeg',
  '/admin-scene.png',
  '/admin-scene.webp',
];

function sortByKodeNumerik(list) {
  return [...(list || [])].sort((a, b) => {
    const numA = parseInt(String(a?.kode || '').replace(/\D/g, ''), 10) || 0;
    const numB = parseInt(String(b?.kode || '').replace(/\D/g, ''), 10) || 0;
    return numA - numB;
  });
}

function EyeToggleButton({ visible, onToggle, label }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={visible ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
      className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#4A5D52] transition hover:bg-slate-100 hover:text-[#183626] focus:outline-none"
    >
      {visible ? (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ) : (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
      )}
    </button>
  );
}

function AdminAvatarBadge() {
  return (
    <div className="anim-admin-avatar flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-[#183626] bg-[#E8F1F5] shadow-[0_3px_0_#183626]">
      <svg viewBox="0 0 64 64" className="h-12 w-12" fill="none">
        {/* Headset Band / Lengkungan Headset di Kepala */}
        <path
          d="M17 24C17 14.5 23.7 10.5 32 10.5C40.3 10.5 47 14.5 47 24"
          stroke="#183626"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />

        {/* Rambut & Kepala */}
        <circle cx="32" cy="27" r="12" fill="#2F241D" />
        <circle cx="32" cy="29" r="10" fill="#F8D5B8" stroke="#183626" strokeWidth="2" />
        <path
          d="M21.5 25.5C22.5 19 27 16.5 32 16.5C37 16.5 41.5 19 42.5 25.5C39 23 35.5 22.5 32 22.5C28.5 22.5 25 23 21.5 25.5Z"
          fill="#2F241D"
        />

        {/* Ear Cups Headphone (Bantalan Telinga) */}
        {/* Kiri */}
        <rect x="15" y="22" width="5" height="11" rx="2.5" fill="#183626" stroke="#183626" strokeWidth="1" />
        <rect x="16.5" y="24" width="2" height="7" rx="1" fill="#4A5D52" />
        {/* Kanan */}
        <rect x="44" y="22" width="5" height="11" rx="2.5" fill="#183626" stroke="#183626" strokeWidth="1" />
        <rect x="45.5" y="24" width="2" height="7" rx="1" fill="#4A5D52" />

        {/* Tangkai & Mikrofon (Mic Boom) */}
        <path
          d="M17 29C17 35.5 22.5 38.5 27.5 38.5"
          stroke="#183626"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="27.5" cy="38.5" r="2" fill="#F7D02C" stroke="#183626" strokeWidth="1.5" />

        {/* Kacamata & Mata */}
        <circle cx="28" cy="29" r="2.5" fill="#FFFFFF" stroke="#183626" strokeWidth="1.6" />
        <circle cx="36" cy="29" r="2.5" fill="#FFFFFF" stroke="#183626" strokeWidth="1.6" />
        <line x1="30.5" y1="29" x2="33.5" y2="29" stroke="#183626" strokeWidth="1.6" />
        <circle cx="28" cy="29" r="1" fill="#183626" />
        <circle cx="36" cy="29" r="1" fill="#183626" />

        {/* Senyum */}
        <path
          d="M29.5 33.8C30.5 34.8 33.5 34.8 34.5 33.8"
          stroke="#183626"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Baju Biru Muda Admin */}
        <path
          d="M17 55V46C17 41.5 20.8 38.5 25.5 38.5H38.5C43.2 38.5 47 41.5 47 46V55"
          fill="#8BB8D8"
          stroke="#183626"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M28 38.5L32 44.5L36 38.5" fill="#FFFFFF" stroke="#183626" strokeWidth="1.8" />
        {/* ID Badge Admin */}
        <rect x="36" y="44" width="6" height="8" rx="1" fill="#F7D02C" stroke="#183626" strokeWidth="1.4" />
        <line x1="37.5" y1="46.5" x2="40.5" y2="46.5" stroke="#183626" strokeWidth="1.2" />
        <line x1="37.5" y1="49" x2="40.5" y2="49" stroke="#183626" strokeWidth="1.2" />

        <line x1="23" y1="46" x2="23" y2="55" stroke="#183626" strokeWidth="2" />
        <line x1="41" y1="46" x2="41" y2="55" stroke="#183626" strokeWidth="2" />
      </svg>
    </div>
  );
}

function SidebarIcon({ id }) {
  switch (id) {
    case 'dashboard':
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'alternatif':
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z" />
        </svg>
      );
    case 'kriteria':
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <circle cx="4" cy="6" r="1" fill="currentColor" />
          <circle cx="4" cy="12" r="1" fill="currentColor" />
          <circle cx="4" cy="18" r="1" fill="currentColor" />
        </svg>
      );
    case 'matriks':
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <line x1="3" y1="9" x2="21" y2="9" />
          <line x1="3" y1="15" x2="21" y2="15" />
          <line x1="9" y1="3" x2="9" y2="21" />
          <line x1="15" y1="3" x2="15" y2="21" />
        </svg>
      );
    case 'simulasi':
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <line x1="8" y1="6" x2="16" y2="6" />
          <line x1="8" y1="11" x2="10" y2="11" />
          <line x1="14" y1="11" x2="16" y2="11" />
          <line x1="8" y1="15" x2="10" y2="15" />
          <line x1="14" y1="15" x2="16" y2="15" />
        </svg>
      );
    case 'laporan':
      return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    default:
      return null;
  }
}

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Mode form: 'login' | 'forgot' | 'reset_password'
  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // State tampil/sembunyi kata sandi
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [sceneIdx, setSceneIdx] = useState(0);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alternatif, setAlternatif] = useState([]);
  const [kriteria, setKriteria] = useState([]);
  const [statistik, setStatistik] = useState({
    totalSesi: 0,
    bobotRataRata: [],
    peringkatSatu: [],
    topAlternatif: [],
  });
  const [loading, setLoading] = useState(false);

  const sceneSrc =
    sceneIdx < ADMIN_SCENE_CANDIDATES.length ? ADMIN_SCENE_CANDIDATES[sceneIdx] : null;

  // Mencegah useEffect berjalan dua kali pada React Strict Mode
  const hasInitializedAuth = useRef(false);

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('reset_password');
        setAuthError('');
        setAuthInfo('Silakan buat kata sandi baru untuk akun admin Anda.');
      }
    });

    if (hasInitializedAuth.current) {
      return () => {
        authListener?.subscription?.unsubscribe();
      };
    }
    hasInitializedAuth.current = true;

    const searchParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const code = searchParams?.get('code');
    const isRecoveryHash = hash.includes('type=recovery');

    async function handleSessionOnLoad() {
      if (code) {
        setAuthLoading(true);
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        setAuthLoading(false);

        if (!error && data?.session) {
          setAuthMode('reset_password');
          setAuthError('');
          setAuthInfo('Silakan buat kata sandi baru untuk akun admin Anda.');
          window.history.replaceState(null, '', '/admin');
        } else {
          const { data: existing } = await supabase.auth.getSession();
          if (existing?.session) {
            setAuthMode('reset_password');
            setAuthError('');
            setAuthInfo('Silakan buat kata sandi baru untuk akun admin Anda.');
            window.history.replaceState(null, '', '/admin');
          } else {
            setAuthError(
              'Tautan reset sudah kedaluwarsa atau sudah pernah dibuka. Silakan minta tautan baru.'
            );
          }
        }
        return;
      }

      if (isRecoveryHash) {
        setAuthMode('reset_password');
        setAuthError('');
        setAuthInfo('Silakan buat kata sandi baru untuk akun admin Anda.');
        return;
      }

      // Kunjungan normal ke /admin selalu bersihkan sesi lama agar wajib login ulang
      await supabase.auth.signOut().catch(() => {});
    }

    handleSessionOnLoad();

    return () => {
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [resAlt, resKrit, resLog] = await Promise.all([
        supabase.from('alternatif').select('*').order('kode', { ascending: true }),
        supabase.from('kriteria').select('*').order('kode', { ascending: true }),
        supabase.from('log_pencarian').select('*'),
      ]);

      const altList =
        !resAlt.error && resAlt.data ? sortByKodeNumerik(resAlt.data) : [];
      const kritList =
        !resKrit.error && resKrit.data ? sortByKodeNumerik(resKrit.data) : [];
      const logs = !resLog.error && resLog.data ? resLog.data : [];

      setAlternatif(altList);
      setKriteria(kritList);

      const bobotRataRata = kritList.map((k) => {
        if (logs.length === 0) {
          const val = Number(k.bobot_default) || 0;
          return { nama: k.nama, persen: val, rata: val, nilai: val, bobot: val };
        }
        const total = logs.reduce((acc, row) => {
          const b = row.bobot_preferensi || {};
          return acc + (Number(b[k.kode]) || 0);
        }, 0);
        const val = Math.round(total / logs.length);
        return { nama: k.nama, persen: val, rata: val, nilai: val, bobot: val };
      });

      const hitungRank1 = {};
      logs.forEach((row) => {
        if (row.hasil_rank_1) {
          hitungRank1[row.hasil_rank_1] = (hitungRank1[row.hasil_rank_1] || 0) + 1;
        }
      });
      const daftarPeringkatSatu = Object.entries(hitungRank1)
        .map(([nama, jumlah]) => ({
          nama,
          sesi: jumlah,
          jumlah,
          count: jumlah,
          persen: logs.length > 0 ? Math.round((jumlah / logs.length) * 100) : 0,
        }))
        .sort((a, b) => b.jumlah - a.jumlah)
        .slice(0, 5);

      setStatistik({
        totalSesi: logs.length,
        bobotRataRata,
        peringkatSatu: daftarPeringkatSatu,
        topAlternatif: daftarPeringkatSatu,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchAllData();
    }
  }, [isAuthenticated, fetchAllData]);

  // 1. Proses Login Admin
  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthInfo('');
    setAuthLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setAuthLoading(false);

    if (error || !data?.session) {
      setAuthError('Email atau kata sandi salah.');
      return;
    }

    setPassword('');
    setShowPassword(false);
    setIsAuthenticated(true);
  };

  // 2. Kirim Tautan Reset Password ke Email Admin
  const handleSendResetLink = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthInfo('');

    if (!email.trim()) {
      setAuthError('Masukkan alamat email admin terlebih dahulu.');
      return;
    }

    setAuthLoading(true);
    const redirectUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/admin` : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: redirectUrl,
    });
    setAuthLoading(false);

    if (error) {
      setAuthError(
        'Gagal mengirim tautan reset. Pastikan alamat email terdaftar atau coba beberapa saat lagi.'
      );
      return;
    }

    setAuthInfo(
      'Tautan reset kata sandi telah dikirim ke email Anda. Buka email tersebut di laptop ini (cek juga folder Spam) dan klik tautannya.'
    );
  };

  // 3. Simpan Kata Sandi Baru Setelah Klik Link dari Email
  const handleUpdateNewPassword = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthInfo('');

    if (newPassword.length < 6) {
      setAuthError('Kata sandi baru minimal harus 6 karakter.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setAuthError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setAuthLoading(true);

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session) {
      setAuthLoading(false);
      setAuthError('Sesi pemulihan sudah berakhir. Silakan minta tautan reset yang baru.');
      return;
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      setAuthLoading(false);
      setAuthError(`Gagal memperbarui kata sandi: ${error.message}`);
      return;
    }

    await supabase.auth.signOut().catch(() => {});
    setAuthLoading(false);

    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/admin');
    }

    setNewPassword('');
    setConfirmPassword('');
    setPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setAuthMode('login');
    setAuthInfo('Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.');
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setIsAuthenticated(false);
    setPassword('');
    setShowPassword(false);
    setAuthError('');
    setAuthInfo('');
  };

  // Tampilan Halaman Login / Reset Password
  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F5EB] px-4 py-8 font-sans text-[#183626] sm:px-8">
        <style>{`
          @keyframes adminKarakterGerak {
            0%, 100% { transform: translateY(0px) scale(1); }
            50% { transform: translateY(-6px) scale(1.015); }
          }
          @keyframes adminBadgeGoyang {
            0%, 100% { transform: rotate(3deg) translateY(0px); }
            50% { transform: rotate(5deg) translateY(-4px); }
          }
          @keyframes adminKilau {
            0%, 100% { transform: scale(0.85) rotate(0deg); opacity: 0.45; }
            50% { transform: scale(1.25) rotate(18deg); opacity: 1; }
          }
          @keyframes adminAvatarAngguk {
            0%, 100% { transform: translateY(0px) rotate(0deg); }
            50% { transform: translateY(-3px) rotate(-2deg); }
          }
          @keyframes adminKartuMasuk {
            0% { opacity: 0; transform: translateY(14px); }
            100% { opacity: 1; transform: translateY(0px); }
          }
          .anim-admin-karakter {
            transform-origin: bottom center;
            animation: adminKarakterGerak 3.6s ease-in-out infinite;
          }
          .anim-admin-badge {
            animation: adminBadgeGoyang 2.8s ease-in-out infinite;
          }
          .anim-admin-kilau {
            animation: adminKilau 2.5s ease-in-out infinite;
          }
          .anim-admin-avatar {
            animation: adminAvatarAngguk 3.2s ease-in-out infinite;
          }
          .anim-admin-masuk {
            animation: adminKartuMasuk 0.45s ease-out both;
          }
          @media (prefers-reduced-motion: reduce) {
            .anim-admin-karakter,
            .anim-admin-badge,
            .anim-admin-kilau,
            .anim-admin-avatar,
            .anim-admin-masuk {
              animation: none !important;
            }
          }
        `}</style>

        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          {/* KARTU KIRI */}
          <div
            className="anim-admin-masuk relative flex flex-col justify-between overflow-hidden rounded-[28px] border-2 border-[#183626] p-6 shadow-[0_6px_0_#1B5E3A] sm:p-9 lg:col-span-7"
            style={{
              backgroundColor: '#F3EBDD',
              backgroundImage: 'radial-gradient(#DFD2BC 1.75px, transparent 1.75px)',
              backgroundSize: '22px 22px',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <Link href="/" className="flex items-center gap-2 focus:outline-none">
                  <img
                    src="/logo-sarankost.png"
                    alt="Logo SaranKost"
                    className="h-9 w-auto object-contain"
                  />
                  <span className="text-xl font-extrabold tracking-tight text-[#1B5E3A] sm:text-2xl">
                    SaranKost
                  </span>
                </Link>

                <span className="anim-admin-badge rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-1 text-xs font-extrabold text-[#183626] shadow-[0_2px_0_#183626]">
                  Khusus admin
                </span>
              </div>

              <h1 className="mt-6 max-w-md text-2xl font-extrabold leading-[1.15] text-[#183626] sm:text-4xl">
                Kelola data kos dan hitung SAW dengan mudah.
              </h1>

              <p className="mt-3 text-xs leading-relaxed text-[#4A5D52] sm:text-sm">
                Pengguna umum tidak perlu login untuk mencari kos.
              </p>
            </div>

            <div className="relative mt-6 overflow-hidden rounded-2xl">
              <span
                aria-hidden="true"
                className="anim-admin-kilau pointer-events-none absolute top-3 left-4 z-10 text-base font-extrabold text-[#F7D02C]"
              >
                ✦
              </span>
              <span
                aria-hidden="true"
                className="anim-admin-kilau pointer-events-none absolute top-5 right-6 z-10 text-sm font-extrabold text-[#F7D02C]"
                style={{ animationDelay: '1.1s' }}
              >
                ✦
              </span>

              {sceneSrc ? (
                <img
                  src={sceneSrc}
                  alt="Ilustrasi mahasiswa dan rumah kost De La Salle"
                  onError={() => setSceneIdx((prev) => prev + 1)}
                  className="anim-admin-karakter block h-auto w-full select-none object-contain"
                />
              ) : (
                <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-[#183626]/30 bg-white/60 text-xs font-semibold text-[#4A5D52]">
                  Simpan gambar karakter ke public/admin-scene.jpg
                </div>
              )}
            </div>
          </div>

          {/* KARTU KANAN */}
          <div className="anim-admin-masuk flex justify-center lg:col-span-5">
            <div className="w-full max-w-md rounded-[28px] border-2 border-[#183626] bg-white p-7 shadow-[6px_6px_0_#1B5E3A] sm:p-8">
              {authMode === 'login' && (
                <>
                  <div className="flex items-center gap-3.5">
                    <AdminAvatarBadge />
                    <div>
                      <p className="text-xs font-bold text-[#4A5D52]">Halo, admin!</p>
                      <h2 className="text-2xl font-extrabold leading-tight text-[#183626]">
                        Masuk admin
                      </h2>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-[#4A5D52]">
                    Masukkan akun untuk mengelola alternatif dan kriteria.
                  </p>

                  {authError && (
                    <div className="mt-4 rounded-xl border border-red-400 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
                      {authError}
                    </div>
                  )}

                  {authInfo && (
                    <div className="mt-4 rounded-xl border border-[#1B5E3A] bg-[#DCEAD7] px-4 py-2.5 text-xs font-semibold text-[#183626]">
                      {authInfo}
                    </div>
                  )}

                  <form onSubmit={handleLogin} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-extrabold text-[#183626]">
                        Email admin
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@email.com"
                        className="mt-1.5 w-full rounded-xl border-2 border-[#183626] bg-white px-4 py-2.5 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-extrabold text-[#183626]">
                          Kata sandi
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('forgot');
                            setAuthError('');
                            setAuthInfo('');
                          }}
                          className="text-[11px] font-bold text-[#1B5E3A] hover:underline focus:outline-none"
                        >
                          Lupa kata sandi?
                        </button>
                      </div>
                      <div className="relative mt-1.5">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border-2 border-[#183626] bg-white py-2.5 pl-4 pr-11 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                        />
                        <EyeToggleButton
                          visible={showPassword}
                          onToggle={() => setShowPassword((prev) => !prev)}
                          label="Tampilkan atau sembunyikan kata sandi"
                        />
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2">
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full cursor-pointer rounded-full border-2 border-[#183626] bg-[#1B5E3A] py-2.5 text-xs font-extrabold text-white transition hover:brightness-110 active:translate-y-[1px] disabled:opacity-60"
                      >
                        {authLoading ? 'Memeriksa akun...' : 'Masuk'}
                      </button>
                      <Link
                        href="/"
                        className="block w-full rounded-full border-2 border-[#183626] bg-white py-2.5 text-center text-xs font-extrabold text-[#183626] transition hover:bg-slate-100"
                      >
                        Kembali ke beranda
                      </Link>
                    </div>
                  </form>
                </>
              )}

              {authMode === 'forgot' && (
                <>
                  <div className="flex items-center gap-3.5">
                    <AdminAvatarBadge />
                    <div>
                      <p className="text-xs font-bold text-[#4A5D52]">Pemulihan akun</p>
                      <h2 className="text-2xl font-extrabold leading-tight text-[#183626]">
                        Reset kata sandi
                      </h2>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#4A5D52]">
                    Masukkan email admin yang terdaftar. Kami akan mengirimkan tautan pemulihan kata sandi ke email tersebut.
                  </p>

                  {authError && (
                    <div className="mt-4 rounded-xl border border-red-400 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
                      {authError}
                    </div>
                  )}

                  {authInfo && (
                    <div className="mt-4 rounded-xl border border-[#1B5E3A] bg-[#DCEAD7] px-4 py-2.5 text-xs font-semibold text-[#183626]">
                      {authInfo}
                    </div>
                  )}

                  <form onSubmit={handleSendResetLink} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-extrabold text-[#183626]">
                        Email admin
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@email.com"
                        className="mt-1.5 w-full rounded-xl border-2 border-[#183626] bg-white px-4 py-2.5 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                      />
                    </div>

                    <div className="space-y-2.5 pt-2">
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full cursor-pointer rounded-full border-2 border-[#183626] bg-[#F7D02C] py-2.5 text-xs font-extrabold text-[#183626] transition hover:brightness-95 active:translate-y-[1px] disabled:opacity-60"
                      >
                        {authLoading ? 'Mengirim tautan...' : 'Kirim tautan reset ke email'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('login');
                          setAuthError('');
                          setAuthInfo('');
                        }}
                        className="w-full rounded-full border-2 border-[#183626] bg-white py-2.5 text-xs font-extrabold text-[#183626] transition hover:bg-slate-100"
                      >
                        Kembali ke halaman masuk
                      </button>
                    </div>
                  </form>
                </>
              )}

              {authMode === 'reset_password' && (
                <>
                  <div className="flex items-center gap-3.5">
                    <AdminAvatarBadge />
                    <div>
                      <p className="text-xs font-bold text-[#4A5D52]">Keamanan akun</p>
                      <h2 className="text-2xl font-extrabold leading-tight text-[#183626]">
                        Buat kata sandi baru
                      </h2>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-[#4A5D52]">
                    Masukkan kata sandi baru untuk akun admin Anda.
                  </p>

                  {authError && (
                    <div className="mt-4 rounded-xl border border-red-400 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
                      {authError}
                    </div>
                  )}

                  {authInfo && (
                    <div className="mt-4 rounded-xl border border-[#1B5E3A] bg-[#DCEAD7] px-4 py-2.5 text-xs font-semibold text-[#183626]">
                      {authInfo}
                    </div>
                  )}

                  <form onSubmit={handleUpdateNewPassword} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-xs font-extrabold text-[#183626]">
                        Kata sandi baru (minimal 6 karakter)
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          minLength={6}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border-2 border-[#183626] bg-white py-2.5 pl-4 pr-11 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                        />
                        <EyeToggleButton
                          visible={showNewPassword}
                          onToggle={() => setShowNewPassword((prev) => !prev)}
                          label="Tampilkan atau sembunyikan kata sandi baru"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold text-[#183626]">
                        Ulangi kata sandi baru
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          minLength={6}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border-2 border-[#183626] bg-white py-2.5 pl-4 pr-11 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                        />
                        <EyeToggleButton
                          visible={showConfirmPassword}
                          onToggle={() => setShowConfirmPassword((prev) => !prev)}
                          label="Tampilkan atau sembunyikan konfirmasi kata sandi"
                        />
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2">
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full cursor-pointer rounded-full border-2 border-[#183626] bg-[#1B5E3A] py-2.5 text-xs font-extrabold text-white transition hover:brightness-110 active:translate-y-[1px] disabled:opacity-60"
                      >
                        {authLoading ? 'Menyimpan kata sandi...' : 'Simpan kata sandi baru'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('forgot');
                          setAuthError('');
                          setAuthInfo('');
                        }}
                        className="w-full rounded-full border-2 border-[#183626] bg-white py-2.5 text-xs font-extrabold text-[#183626] transition hover:bg-slate-100"
                      >
                        Minta tautan reset baru
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const menuTabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'alternatif', label: 'Alternatif' },
    { id: 'kriteria', label: 'Kriteria' },
    { id: 'matriks', label: 'Matriks nilai' },
    { id: 'simulasi', label: 'Simulasi SAW' },
    { id: 'laporan', label: 'Laporan dan ekspor' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F6EE] font-sans text-[#183626] md:flex-row">
      {/* Sidebar Kiri */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b-2 border-[#183626] bg-[#DCEAD7] p-5 text-[#183626] md:sticky md:top-0 md:h-screen md:w-64 md:border-b-0 md:border-r-2 lg:w-72">
        <div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo-sarankost.png"
                alt="Logo SaranKost"
                className="h-11 w-auto shrink-0 object-contain"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-extrabold tracking-tight text-[#183626]">
                    SaranKost
                  </span>
                  <span className="rounded-full border border-[#183626] bg-[#F7D02C] px-2.5 py-0.5 text-[10px] font-extrabold text-[#183626]">
                    Admin
                  </span>
                </div>
                <p className="text-[11px] font-medium text-[#4A5D52]">Panel Pengelola SPK</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="rounded-xl border-2 border-[#183626] bg-[#F7D02C] px-3 py-1 text-xs font-extrabold text-[#183626] md:hidden"
            >
              {mobileMenuOpen ? 'Tutup' : 'Menu'}
            </button>
          </div>

          <nav
            className={`mt-6 space-y-1.5 ${
              mobileMenuOpen ? 'block' : 'hidden'
            } md:block`}
          >
            {menuTabs.map((tab) => {
              const aktif = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-xs font-extrabold transition ${
                    aktif
                      ? 'border-2 border-[#183626] bg-[#F7D02C] text-[#183626] shadow-[0_3px_0_#183626]'
                      : 'border-2 border-transparent text-[#183626]/85 hover:border-[#183626]/20 hover:bg-white/60 hover:text-[#183626]'
                  }`}
                >
                  <SidebarIcon id={tab.id} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div
          className={`mt-6 space-y-2 border-t-2 border-[#183626]/15 pt-4 ${
            mobileMenuOpen ? 'block' : 'hidden'
          } md:block`}
        >
          <Link
            href="/"
            onClick={handleLogout}
            className="block w-full rounded-full border-2 border-[#183626] bg-white px-4 py-2 text-center text-xs font-extrabold text-[#183626] shadow-[0_3px_0_#183626] transition hover:bg-[#F7D02C]"
          >
            Lihat sisi pengguna
          </Link>
          <button
            onClick={handleLogout}
            className="w-full rounded-full border-2 border-[#183626] bg-red-600 px-4 py-2 text-xs font-extrabold text-white shadow-[0_3px_0_#183626] transition hover:bg-red-700"
          >
            Keluar
          </button>
        </div>
      </aside>

      {/* Konten Utama Kanan */}
      <main className="flex-1 p-5 md:p-8">
        <div className="mx-auto max-w-5xl">
          {loading ? (
            <div className="rounded-2xl border-2 border-[#183626] bg-white p-10 text-center text-xs font-bold text-[#4A5D52]">
              Menyiapkan data dashboard...
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardTab
                  alternatif={alternatif}
                  kriteria={kriteria}
                  statistik={statistik}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'alternatif' && (
                <AlternatifTab
                  alternatif={alternatif}
                  kriteria={kriteria}
                  onRefresh={fetchAllData}
                />
              )}
              {activeTab === 'kriteria' && (
                <KriteriaTab kriteria={kriteria} onRefresh={fetchAllData} />
              )}
              {activeTab === 'matriks' && (
                <MatriksNilaiTab alternatif={alternatif} kriteria={kriteria} />
              )}
              {activeTab === 'simulasi' && (
                <SimulasiSawTab alternatif={alternatif} kriteria={kriteria} />
              )}
              {activeTab === 'laporan' && (
                <LaporanEksporTab
                  alternatif={alternatif}
                  kriteria={kriteria}
                  statistik={statistik}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}