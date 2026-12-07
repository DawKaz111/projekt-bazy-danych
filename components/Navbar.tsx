// components/Navbar.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, wyloguj } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <nav className="bg-slate-900 border-b border-slate-800 px-6 py-4 text-white">
      <div className="max-w-5xl mx-auto flex justify-between items-center">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold text-blue-400 tracking-wide">
            TURNIEJKOWO
          </Link>
          {mounted && user?.nazwa_roli === 'Organizator' && (
            <>
              <Link
                href="/turnieje/nowy"
                className="text-sm text-slate-300 hover:text-white"
              >
                Utwórz turniej
              </Link>
              <Link
                href="/mecze/nowy"
                className="text-sm text-slate-300 hover:text-white"
              >
                Utwórz mecz
              </Link>
              <Link
                href="/turnieje/nagrody"
                className="text-sm text-slate-300 hover:text-white"
              >
                Edytuj nagrody
              </Link>
            </>
          )}
          {mounted && user?.nazwa_roli === 'Trener' && (
            user.id_druzyny === null ? (
              <Link
                href="/druzyny/nowy"
                className="text-sm text-slate-300 hover:text-white"
              >
                Utwórz drużynę
              </Link>
            ) : (
              <Link
                href={`/druzyny/${user.id_druzyny}`}
                className="text-sm text-slate-300 hover:text-white"
              >
                Moja drużyna
              </Link>
            )
          )}
          {mounted && (user?.nazwa_roli === 'Trener' || user?.nazwa_roli === 'Organizator') && (
            <Link
              href="/rejestracje"
              className="text-sm text-slate-300 hover:text-white"
            >
              Zgłoszenia
            </Link>
          )}
        </div>

        <div>
          {mounted && user ? (
            <div className="flex items-center gap-4">
              <div className="text-right text-xs">
                <p className="font-semibold text-white">{user.nick}</p>
                <p className="text-emerald-400">
                  {user.nazwa_roli} {user.id_druzyny ? `(Drużyna #${user.id_druzyny})` : ''}
                </p>
              </div>
              <button
                onClick={wyloguj}
                className="bg-rose-600 hover:bg-rose-700 text-xs px-3 py-2 rounded font-medium transition"
              >
                Wyloguj
              </button>
            </div>
          ) : (
            <Link
              href="/logowanie"
              className="bg-blue-600 hover:bg-blue-700 text-sm px-4 py-2 rounded font-medium transition"
            >
              Zaloguj / Rejestracja
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}