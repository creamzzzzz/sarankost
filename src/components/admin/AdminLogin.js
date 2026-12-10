'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

const SCENE_CANDIDATES = [
  '/admin-scene.jpg',
  '/admin-scene.jpeg',
  '/admin-scene.png',
  '/admin-scene.webp',
];

export default function AdminLogin({ onLoginSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [sceneIdx, setSceneIdx] = useState(0);

  const sceneSrc = sceneIdx < SCENE_CANDIDATES.length ? SCENE_CANDIDATES[sceneIdx] : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);

    // 1. Cek login lokal admin bawaan (tetap dipertahankan agar kelompokmu langsung bisa masuk)
    if (
      (username.trim().toLowerCase() === 'admin' ||
        username.trim().toLowerCase() === 'admin@sarankost.id') &&
      (password === 'admin123' || password === 'sarankost123')
    ) {
      localStorage.setItem('sarankost_admin_session', 'true');
      setLoading(false);
      if (typeof onLoginSuccess === 'function') {
        onLoginSuccess();
      }
      return;
    }

    // 2. Cek login via Supabase Auth jika menggunakan akun email terdaftar di Supabase
    if (username.includes('@')) {
      const { error } = await supabase.auth.signInWithPassword({
        email: username.trim(),
        password,
      });
      if (!error) {
        localStorage.setItem('sarankost_admin_session', 'true');
        setLoading(false);
        if (typeof onLoginSuccess === 'function') {
          onLoginSuccess();
        }
        return;
      }
    }

    setLoading(false);
    setErrorMsg('Nama pengguna atau kata sandi salah. (Default: admin / admin123)');
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const targetEmail = resetEmail.trim();
    if (!targetEmail) {
      setErrorMsg('Masukkan email admin terlebih dahulu.');
      return;
    }

    if (!targetEmail.includes('@')) {
      setInfoMsg(
        'Untuk akun lokal bawaan, gunakan nama pengguna "admin" dan kata sandi "admin123" atau "sarankost123".'
      );
      return;
    }

    setLoading(true);
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/admin` : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
      redirectTo,
    });

    setLoading(false);

    if (error) {
      setErrorMsg(`Gagal mengirim tautan reset: ${error.message}`);
      return;
    }

    setInfoMsg(
      'Tautan reset kata sandi telah dikirim ke email tersebut. Silakan periksa kotak masuk atau folder spam.'
    );
  };

  return (
    <div
      className="min-h-screen text-[#183626] font-sans"
      style={{
        backgroundColor: '#F3EBDD',
        backgroundImage: 'radial-gradient(#DFD2BC 1.75px, transparent 1.75px)',
        backgroundSize: '24px 24px',
      }}
    >
      {/* Animasi gerak halus bawaan CSS (tanpa perlu install paket tambahan) */}
      <style>{`
        @keyframes adminKarakterGerak {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-5px) scale(1.015); }
        }
        @keyframes adminBadgeGoyang {
          0%, 100% { transform: rotate(3deg) translateY(0px); }
          50% { transform: rotate(5deg) translateY(-4px); }
        }
        @keyframes adminKilau {
          0%, 100% { transform: scale(0.85) rotate(0deg); opacity: 0.45; }
          50% { transform: scale(1.25) rotate(18deg); opacity: 1; }
        }
        @keyframes adminKartuMasuk {
          0% { opacity: 0; transform: translateY(12px); }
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
        .anim-admin-masuk {
          animation: adminKartuMasuk 0.4s ease-out both;
        }
        @media (prefers-reduced-motion: reduce) {
          .anim-admin-karakter,
          .anim-admin-badge,
          .anim-admin-kilau,
          .anim-admin-masuk {
            animation: none !important;
          }
        }
      `}</style>

      {/* Header Atas: Logo SaranKost + Tombol Kembali ke beranda */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-5 sm:px-8 sm:pt-6">
        <Link href="/" className="flex items-center gap-2.5 focus:outline-none">
          <img
            src="/logo-sarankost.png"
            alt="Logo SaranKost"
            className="h-11 w-auto shrink-0 object-contain sm:h-12"
          />
          <span className="text-xl font-extrabold tracking-tight text-[#183626] sm:text-2xl">
            SaranKost
          </span>
        </Link>

        <Link
          href="/"
          className="rounded-full border-2 border-[#183626] bg-white px-4 py-1.5 text-xs font-extrabold text-[#183626] shadow-[0_3px_0_#183626] transition hover:bg-[#F7D02C] active:translate-y-[1px] sm:px-5 sm:py-2"
        >
          Kembali ke beranda
        </Link>
      </header>

      {/* Konten Utama 2 Kartu Sejajar */}
      <main className="mx-auto flex min-h-[calc(100vh-88px)] max-w-5xl items-center justify-center px-4 py-8 sm:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Kartu Kiri: Krem Polkadot + Badge Kuning + Judul + Ilustrasi Karakter Bergerak */}
          <div
            className="anim-admin-masuk relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-[#183626] p-6 shadow-[5px_5px_0_#1B5E3A] sm:p-8 lg:col-span-6"
            style={{
              backgroundColor: '#F3EBDD',
              backgroundImage: 'radial-gradient(#DFD2BC 1.5px, transparent 1.5px)',
              backgroundSize: '20px 20px',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xl font-extrabold tracking-tight text-[#183626]">
                  SaranKost
                </span>
                <span className="anim-admin-badge rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-1 text-xs font-extrabold text-[#183626] shadow-[0_2px_0_#183626]">
                  Khusus admin
                </span>
              </div>

              <h1 className="mt-5 text-2xl font-extrabold leading-tight text-[#183626] sm:text-3xl">
                Kelola data kos dan hitung SAW dengan mudah.
              </h1>

              <p className="mt-3 text-xs leading-relaxed text-[#4A5D52] sm:text-sm">
                Pengguna umum tidak perlu login untuk mencari kos.
              </p>
            </div>

            {/* Ilustrasi Karakter & Kampus dengan Animasi Gerak Halus */}
            <div className="relative mt-6 overflow-hidden rounded-2xl">
              <span
                aria-hidden="true"
                className="anim-admin-kilau pointer-events-none absolute top-3 left-4 z-10 text-base font-extrabold text-[#F7D02C]"
              >
                ✦
              </span>
              <span
                aria-hidden="true"
                className="anim-admin-kilau pointer-events-none absolute top-4 right-5 z-10 text-sm font-extrabold text-[#F7D02C]"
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
                <div className="flex h-36 items-center justify-center rounded-2xl border border-dashed border-[#183626]/30 bg-white/50 text-xs font-semibold text-[#4A5D52]">
                  Simpan gambar ke public/admin-scene.jpg
                </div>
              )}
            </div>
          </div>

          {/* Kartu Kanan: Form Masuk Admin + Tombol Mata + Lupa Kata Sandi */}
          <div className="anim-admin-masuk flex justify-center lg:col-span-6">
            {mode === 'login' ? (
              <form
                onSubmit={handleSubmit}
                className="w-full max-w-md rounded-3xl border-2 border-[#183626] bg-white p-7 shadow-[4px_4px_0_#1B5E3A] sm:p-8"
              >
                <h2 className="text-2xl font-extrabold text-[#183626]">Masuk admin</h2>
                <p className="mt-1 text-xs text-[#4A5D52]">
                  Masukkan akun untuk mengelola alternatif dan kriteria.
                </p>

                {errorMsg && (
                  <div className="mt-4 rounded-xl border border-red-500 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
                    {errorMsg}
                  </div>
                )}

                <div className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-xs font-extrabold text-[#183626]"
                    >
                      Nama pengguna
                    </label>
                    <input
                      id="admin-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin"
                      className="mt-1.5 w-full rounded-full border-2 border-[#183626] bg-white px-4 py-2.5 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="admin-password"
                        className="block text-xs font-extrabold text-[#183626]"
                      >
                        Kata sandi
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setResetEmail(username.includes('@') ? username : '');
                          setErrorMsg('');
                          setInfoMsg('');
                        }}
                        className="text-[11px] font-bold text-[#1B5E3A] hover:underline focus:outline-none"
                      >
                        Lupa kata sandi?
                      </button>
                    </div>

                    <div className="relative mt-1.5">
                      <input
                        id="admin-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-full border-2 border-[#183626] bg-white py-2.5 pr-11 pl-4 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Sembunyikan kata sandi' : 'Perlihatkan kata sandi'
                        }
                        title={
                          showPassword ? 'Sembunyikan kata sandi' : 'Perlihatkan kata sandi'
                        }
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1.5 text-[#183626] transition hover:bg-slate-100 focus:outline-none"
                      >
                        {showPassword ? (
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
                            <line x1="1" y1="1" x2="23" y2="23" />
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
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full cursor-pointer rounded-full border-2 border-[#183626] bg-[#1B5E3A] py-2.5 text-xs font-extrabold text-white transition hover:brightness-110 active:translate-y-[1px] disabled:opacity-60"
                  >
                    {loading ? 'Memeriksa...' : 'Masuk'}
                  </button>

                  <Link
                    href="/"
                    className="block w-full rounded-full border-2 border-[#183626] bg-white py-2.5 text-center text-xs font-extrabold text-[#183626] transition hover:bg-slate-100"
                  >
                    Kembali ke beranda
                  </Link>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleForgotPassword}
                className="w-full max-w-md rounded-3xl border-2 border-[#183626] bg-white p-7 shadow-[4px_4px_0_#1B5E3A] sm:p-8"
              >
                <h2 className="text-2xl font-extrabold text-[#183626]">Lupa kata sandi</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A5D52]">
                  Masukkan email akun Supabase untuk menerima tautan reset, atau ketik{' '}
                  <b>admin</b> untuk melihat panduan akun bawaan.
                </p>

                {errorMsg && (
                  <div className="mt-4 rounded-xl border border-red-500 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
                    {errorMsg}
                  </div>
                )}

                {infoMsg && (
                  <div className="mt-4 rounded-xl border border-[#1B5E3A] bg-[#DCEAD7] px-3.5 py-2.5 text-xs font-semibold text-[#183626]">
                    {infoMsg}
                  </div>
                )}

                <div className="mt-5">
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-extrabold text-[#183626]"
                  >
                    Email atau nama pengguna
                  </label>
                  <input
                    id="reset-email"
                    type="text"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="admin@sarankost.id atau admin"
                    className="mt-1.5 w-full rounded-full border-2 border-[#183626] bg-white px-4 py-2.5 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                  />
                </div>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full cursor-pointer rounded-full border-2 border-[#183626] bg-[#F7D02C] py-2.5 text-xs font-extrabold text-[#183626] transition hover:brightness-95 active:translate-y-[1px] disabled:opacity-60"
                  >
                    {loading ? 'Memproses...' : 'Kirim tautan / cek panduan'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="w-full rounded-full border-2 border-[#183626] bg-white py-2.5 text-xs font-extrabold text-[#183626] transition hover:bg-slate-100"
                  >
                    ← Kembali ke form Masuk
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}