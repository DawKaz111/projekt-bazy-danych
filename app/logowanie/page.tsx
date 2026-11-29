// app/logowanie/page.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import { NazwaRoli, Uzytkownik } from '../../types/models';

export default function StronaLogowania() {
  const [trybRejestracji, setTrybRejestracji] = useState(false);
  const [email, setEmail] = useState('');
  const [haslo, setHaslo] = useState('');
  const [nick, setNick] = useState('');
  const [imie, setImie] = useState('');
  const [nazwisko, setNazwisko] = useState('');
  const [rola, setRola] = useState<NazwaRoli>('Gracz');

  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);

  const { zaloguj } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlad(null);
    setLadowanie(true);

    const endpoint = trybRejestracji ? '/api/auth/register' : '/api/auth/login';
    const payload = trybRejestracji
      ? {
          email,
          haslo,
          nick,
          imie,
          nazwisko,
          nazwa_roli: rola,
          id_druzyny: null,
        }
      : {
          email,
          haslo,
        };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Wystąpił błąd podczas autoryzacji.');
        setLadowanie(false);
        return;
      }

      // Mapowanie odpowiedzi z bazy TiDB Cloud (Prisma) na obiekt użytkownika
      const uzytkownikZBazy: Uzytkownik = {
        id_uzytkownika: data.user.id_uzytkownika,
        email: data.user.email,
        nick: data.user.nick,
        imie: data.user.imie,
        nazwisko: data.user.nazwisko,
        nazwa_roli: data.user.rola.nazwa_roli as NazwaRoli,
        id_druzyny: data.user.id_druzyny,
      };

      zaloguj(uzytkownikZBazy);
      router.push('/');
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setLadowanie(false);
    }
  };

  return (
    <main className="max-w-md mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl shadow-lg">
      <div className="flex border-b border-slate-800 mb-6">
        <button
          type="button"
          onClick={() => {
            setTrybRejestracji(false);
            setBlad(null);
          }}
          className={`flex-1 pb-3 text-sm font-semibold ${
            !trybRejestracji ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-400'
          }`}
        >
          Logowanie
        </button>
        <button
          type="button"
          onClick={() => {
            setTrybRejestracji(true);
            setBlad(null);
          }}
          className={`flex-1 pb-3 text-sm font-semibold ${
            trybRejestracji ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-400'
          }`}
        >
          Rejestracja
        </button>
      </div>

      {blad && (
        <div className="mb-4 p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
          {blad}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Adres e-mail</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="gracz@turniej.pl"
            className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Hasło {trybRejestracji && <span className="text-slate-500">(min. 6 znaków)</span>}
          </label>
          <input
            type="password"
            required
            minLength={trybRejestracji ? 6 : undefined}
            value={haslo}
            onChange={(e) => setHaslo(e.target.value)}
            placeholder="••••••••"
            className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        {trybRejestracji && (
          <>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Nick w grze</label>
              <input
                type="text"
                required
                value={nick}
                onChange={(e) => setNick(e.target.value)}
                placeholder="np. Odoamne"
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Imię</label>
                <input
                  type="text"
                  required
                  value={imie}
                  onChange={(e) => setImie(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Nazwisko</label>
                <input
                  type="text"
                  required
                  value={nazwisko}
                  onChange={(e) => setNazwisko(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Rola w systemie</label>
              <select
                value={rola}
                onChange={(e) => setRola(e.target.value as NazwaRoli)}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
              >
                <option value="Widz">Widz</option>
                <option value="Gracz">Gracz</option>
                <option value="Trener">Trener</option>
                <option value="Organizator">Organizator</option>
              </select>
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={ladowanie}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 py-2.5 rounded font-semibold text-sm transition"
        >
          {ladowanie
            ? 'Przetwarzanie...'
            : trybRejestracji
            ? 'Utwórz konto'
            : 'Zaloguj się'}
        </button>
      </form>
    </main>
  );
}