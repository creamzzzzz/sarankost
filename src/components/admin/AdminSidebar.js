'use client';

import Link from 'next/link';

const MENU_TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'alternatif', label: 'Alternatif' },
  { id: 'kriteria', label: 'Kriteria' },
  { id: 'matriks', label: 'Matriks nilai' },
  { id: 'simulasi', label: 'Simulasi SAW' },
  { id: 'laporan', label: 'Laporan dan ekspor' },
];

export default function AdminSidebar({ activeTab, setActiveTab, onLogout }) {
  return (
    <aside className="flex w-full flex-col justify-between rounded-3xl border-2 border-[#183626] bg-[#1B5E3A] p-5 text-white lg:min-h-[calc(100vh-3rem)] lg:w-60 lg:shrink-0">
      <div>
        <div className="px-2 pt-1">
          <span className="text-xl font-extrabold tracking-tight text-[#F7D02C]">
            SaranKost
          </span>
        </div>

        <nav className="mt-6 flex flex-wrap gap-1.5 lg:flex-col">
          {MENU_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-full px-4 py-2 text-left text-xs font-extrabold transition ${
                  isActive
                    ? 'bg-[#F7D02C] text-[#183626]'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-8 space-y-2.5">
        <Link
          href="/"
          className="block w-full rounded-full border-2 border-[#183626] bg-white px-4 py-2 text-center text-xs font-extrabold leading-tight text-[#183626] hover:bg-[#F7D02C] transition"
        >
          Lihat tampilan pengguna
        </Link>
        <button
          onClick={onLogout}
          className="w-full rounded-full border-2 border-[#183626] bg-white px-4 py-2 text-xs font-extrabold text-[#183626] hover:bg-red-50 hover:text-red-700 transition"
        >
          Keluar
        </button>
      </div>
    </aside>
  );
}