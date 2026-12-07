// app/druzyny/nowy/page.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface ZweryfikowanyGracz {
  id_uzytkownika: number;
  nick: string;
  imie: string;
  nazwisko: string;
}

export default function NowaDruzyna() {
  const { user, zaloguj } = useAuth();

  const [nazwaDruzyny, setNazwaDruzyny] = useState('');
  const [tagDruzyny, setTagDruzyny] = useState('');
  const [logoUrl, setLogoUrl] = useState('');

  // Dodawanie graczy z weryfikacją na serwerze
  const [wpisanyNick, setWpisanyNick] = useState('');
  const [sprawdzanieGracza, setSprawdzanieGracza] = useState(false);
  const [bladGracza, setBladGracza] = useState<string | null>(null);
  const [skladGraczy, setSkladGraczy] = useState<ZweryfikowanyGracz[]>([]);

  const [bladFormularza, setBladFormularza] = useState<string | null>(null);
  const [wysylanie, setWysylanie] = useState(false);
  const [utworzonaDruzynaId, setUtworzonaDruzynaId] = useState<number | null>(null);

  if (user?.nazwa_roli !== 'Trener') {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Brak uprawnień</h1>
        <p className="text-sm text-slate-400">
          Tworzenie nowej drużyny jest dostępne wyłącznie dla użytkowników z rolą{' '}
          <strong className="text-white">Trener</strong>.
        </p>
        <Link
          href="/logowanie"
          className="inline-block bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
        >
          Przejdź do logowania
        </Link>
      </main>
    );
  }

  // Jeśli Trener ma już drużynę i nie jest na ekranie podsumowania
  if (user.id_druzyny !== null && utworzonaDruzynaId === null) {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-amber-400">Posiadasz już drużynę</h1>
        <p className="text-sm text-slate-400">
          Twoje konto trenera jest już przypisane do drużyny (ID: #{user.id_druzyny}).
        </p>
        <Link
          href={`/druzyny/${user.id_druzyny}`}
          className="inline-block bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
        >
          Przejdź do profilu swojej drużyny
        </Link>
      </main>
    );
  }

  // Sprawdzenie nicku gracza na serwerze przed dodaniem do listy
  const sprawdzIDodajGracza = async () => {
    const nick = wpisanyNick.trim();
    setBladGracza(null);

    if (!nick) {
      setBladGracza('Wpisz nick gracza przed kliknięciem przycisku.');
      return;
    }

    if (skladGraczy.some((g) => g.nick.toLowerCase() === nick.toLowerCase())) {
      setBladGracza(`Gracz „${nick}” znajduje się już na liście składu.`);
      return;
    }

    setSprawdzanieGracza(true);
    try {
      const res = await fetch(
        `/api/uzytkownicy/sprawdz?nick=${encodeURIComponent(nick)}`
      );
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBladGracza(data.error || 'Nie udało się zweryfikować gracza.');
        return;
      }

      setSkladGraczy((poprzedni) => [...poprzedni, data.gracz]);
      setWpisanyNick('');
    } catch {
      setBladGracza('Brak połączenia z serwerem podczas sprawdzania gracza.');
    } finally {
      setSprawdzanieGracza(false);
    }
  };

  const usunGraczaZListy = (idUzytkownika: number) => {
    setSkladGraczy((poprzedni) =>
      poprzedni.filter((g) => g.id_uzytkownika !== idUzytkownika)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBladFormularza(null);
    setWysylanie(true);

    try {
      const res = await fetch('/api/druzyny', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_trenera: user.id_uzytkownika,
          nazwa_druzyny: nazwaDruzyny,
          tag_druzyny: tagDruzyny,
          logo_url: logoUrl || null,
          gracze_nicki: skladGraczy.map((g) => g.nick),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBladFormularza(data.error || 'Nie udało się utworzyć drużyny.');
        return;
      }

      // Aktualizacja kontekstu zalogowanego Trenera o nowe id_druzyny
      zaloguj({
        ...user,
        id_druzyny: data.druzyna.id_druzyny,
      });

      setUtworzonaDruzynaId(data.druzyna.id_druzyny);
    } catch {
      setBladFormularza('Brak połączenia z serwerem backendu.');
    } finally {
      setWysylanie(false);
    }
  };

  return (
    <main className="max-w-2xl mx-auto p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg">
        <h1 className="text-2xl font-bold text-blue-400 mb-1">Utwórz nową drużynę</h1>
        <p className="text-xs text-slate-400 mb-6">
          Trener: <strong className="text-white">{user.nick}</strong> (ID: #
          {user.id_uzytkownika}) • Wymaganie WF.03
        </p>

        {bladFormularza && (
          <div className="mb-4 p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
            {bladFormularza}
          </div>
        )}

        {utworzonaDruzynaId !== null ? (
          <div className="bg-emerald-950/50 border border-emerald-700/50 rounded-lg p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-emerald-400">
              Drużyna [{tagDruzyny.toUpperCase()}] {nazwaDruzyny} została utworzona!
            </h2>
            <p className="text-sm text-slate-300">
              ID drużyny w bazie: <strong>#{utworzonaDruzynaId}</strong> • Liczba przypisanych
              graczy: <strong>{skladGraczy.length}</strong>
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <Link
                href={`/druzyny/${utworzonaDruzynaId}`}
                className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
              >
                Zobacz profil drużyny
              </Link>
              <Link
                href="/"
                className="bg-slate-800 hover:bg-slate-700 px-4 py-2 rounded text-sm transition"
              >
                Strona główna
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Sekcja 1: Dane drużyny (tabela Druzyny) */}
            <div className="space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
                1. Dane profilu drużyny
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">
                    Nazwa drużyny (unikalna)
                  </label>
                  <input
                    type="text"
                    required
                    value={nazwaDruzyny}
                    onChange={(e) => setNazwaDruzyny(e.target.value)}
                    placeholder="np. Team Liquid"
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tag drużyny</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={6}
                    value={tagDruzyny}
                    onChange={(e) => setTagDruzyny(e.target.value.toUpperCase())}
                    placeholder="np. TL"
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Link do logo drużyny (opcjonalnie)
                </label>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://example.com/logo.png"
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Sekcja 2: Weryfikacja i dodawanie graczy (tabela Uzytkownicy) */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
                2. Skład zawodników (weryfikacja kont z bazy)
              </h2>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={wpisanyNick}
                  onChange={(e) => {
                    setWpisanyNick(e.target.value);
                    if (bladGracza) setBladGracza(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      sprawdzIDodajGracza();
                    }
                  }}
                  placeholder="Wpisz dokładny nick konta gracza..."
                  className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={sprawdzanieGracza}
                  onClick={sprawdzIDodajGracza}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 px-4 py-2 rounded text-xs font-semibold transition shrink-0"
                >
                  {sprawdzanieGracza ? 'Sprawdzanie...' : '+ Sprawdź i dodaj'}
                </button>
              </div>

              {bladGracza && (
                <div className="p-2.5 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
                  {bladGracza}
                </div>
              )}

              {/* Lista dodanych i zweryfikowanych graczy */}
              {skladGraczy.length > 0 ? (
                <div className="space-y-2 pt-1">
                  {skladGraczy.map((gracz) => (
                    <div
                      key={gracz.id_uzytkownika}
                      className="flex justify-between items-center bg-slate-950/70 border border-slate-800 px-3 py-2 rounded text-sm"
                    >
                      <div>
                        <span className="font-semibold text-emerald-400">{gracz.nick}</span>
                        <span className="text-xs text-slate-400 ml-2">
                          ({gracz.imie} {gracz.nazwisko} • ID #{gracz.id_uzytkownika})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => usunGraczaZListy(gracz.id_uzytkownika)}
                        className="text-xs text-rose-400 hover:text-rose-300"
                      >
                        Usuń
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Brak dodanych zawodników. Wpisz nick zarejestrowanego konta z rolą Gracz i kliknij
                  „Sprawdź i dodaj”.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={wysylanie}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 py-3 rounded font-semibold text-sm transition"
            >
              {wysylanie ? 'Tworzenie drużyny...' : 'Utwórz drużynę i zapisz skład'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}