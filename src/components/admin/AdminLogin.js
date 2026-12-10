'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function AdminLogin({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    // 1. Cek login lokal admin bawaan (agar kelompokmu bisa langsung login tanpa ribet)
    if (
      (username.trim().toLowerCase() === 'admin' ||
        username.trim().toLowerCase() === 'admin@sarankost.id') &&
      (password === 'admin123' || password === 'sarankost123')
    ) {
      localStorage.setItem('sarankost_admin_session', 'true');
      setLoading(false);
      onLoginSuccess();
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
        onLoginSuccess();
        return;
      }
    }

    setLoading(false);
    setErrorMsg('Nama pengguna atau kata sandi salah. (Default: admin / admin123)');
  };

  return (
    <div className="min-h-screen bg-[#F6F6EE] text-[#183626] flex items-center justify-center p-4 md:p-8 font-sans">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        {/* Kartu Hijau Kiri */}
        <div className="relative flex min-h-[460px] flex-col justify-between rounded-3xl border-2 border-[#183626] bg-[#1B5E3A] p-8 text-white shadow-[5px_5px_0_#F7D02C] lg:col-span-5">
          <div className="flex items-start justify-between">
            <span className="text-xl font-extrabold tracking-tight text-[#F7D02C]">
              SaranKost
            </span>
            <span className="rotate-3 rounded-full border-2 border-[#183626] bg-[#F7D02C] px-3.5 py-1 text-xs font-extrabold text-[#183626]">
              Khusus admin
            </span>
          </div>

          <h1 className="my-10 text-3xl font-extrabold leading-tight sm:text-4xl">
            Kelola data kos dan hitung SAW dengan mudah.
          </h1>

          <p className="text-xs text-white/90">
            Pengguna umum tidak perlu login untuk mencari kos.
          </p>
        </div>

        {/* Kartu Form Masuk Kanan */}
        <div className="flex justify-center lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-3xl border-2 border-[#183626] bg-white p-7 shadow-[4px_4px_0_#1B5E3A]"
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
                <label className="block text-xs font-extrabold text-[#183626]">
                  Nama pengguna
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="mt-1.5 w-full rounded-full border-2 border-[#183626] px-4 py-2 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#183626]">
                  Kata sandi
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 w-full rounded-full border-2 border-[#183626] px-4 py-2 text-xs font-medium text-[#183626] focus:outline-none focus:ring-2 focus:ring-[#F7D02C]"
                />
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full border-2 border-[#183626] bg-[#1B5E3A] py-2.5 text-xs font-extrabold text-white hover:brightness-110 transition disabled:opacity-60"
              >
                {loading ? 'Memeriksa...' : 'Masuk'}
              </button>

              <Link
                href="/"
                className="block w-full rounded-full border-2 border-[#183626] bg-white py-2.5 text-center text-xs font-extrabold text-[#183626] hover:bg-slate-100 transition"
              >
                Kembali ke beranda
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}