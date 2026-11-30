// app/druzyny/[id]/edytuj/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface GraczSkladu {
  id_uzytkownika: number;
  nick: string;
  imie: string;
  nazwisko: string;
}

export default function EdytujDruzyne() {
  const params = useParams();
  const router = useRouter();
  const idDruzyny = Number(params?.id);
  const { user } = useAuth();

  const [nazwaDruzyny, setNazwaDruzyny] = useState('');
  const [tagDruzyny, setTagDruzyny] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [skladGraczy, setSkladGraczy] = useState<GraczSkladu[]>([]);

  // Weryfikacja nowego gracza
  const [wpisanyNick, setWpisanyNick] = useState('');
  const [sprawdzanieGracza, setSprawdzanieGracza] = useState(false);
  const [bladGracza, setBladGracza] = useState<string | null>(null);

  const [ladowanie, setLadowanie] = useState(true);
  const [bladFormularza, setBladFormularza] = useState<string | null>(null);
  const [sukces, setSukces] = useState<string | null>(null);
  const [zapisywanie, setZapisywanie] = useState(false);

  useEffect(() => {
    if (!Number.isInteger(idDruzyny) || idDruzyny <= 0) return;

    const pobierzDaneDruzyny = async () => {
      setLadowanie(true);
      setBladFormularza(null);

      try {
        const res = await fetch(`/api/druzyny/${idDruzyny}`);
        const data = await res.json();

        if (!res.ok || !data.ok) {
          setBladFormularza(data.error || 'Nie udało się wczytać danych drużyny.');
          return;
        }

        setNazwaDruzyny(data.druzyna.nazwa_druzyny);
        setTagDruzyny(data.druzyna.tag_druzyny);
        setLogoUrl(data.druzyna.logo_url ?? '');
        setSkladGraczy(
          (data.sklad ?? []).map((g: GraczSkladu) => ({
            id_uzytkownika: g.id_uzytkownika,
            nick: g.nick,
            imie: g.imie,
            nazwisko: g.nazwisko,
          }))
        );
      } catch {
        setBladFormularza('Brak połączenia z serwerem backendu.');
      } finally {
        setLadowanie(false);
      }
    };

    pobierzDaneDruzyny();
  }, [idDruzyny]);

  // Sprawdzenie uprawnień Trenera
  if (user?.nazwa_roli !== 'Trener' || user.id_druzyny !== idDruzyny) {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Brak uprawnień</h1>
        <p className="text-sm text-slate-400">
          Edycja drużyny jest dostępna wyłącznie dla przypisanego do niej{' '}
          <strong className="text-white">Trenera</strong>.
        </p>
        <Link
          href={Number.isInteger(idDruzyny) ? `/druzyny/${idDruzyny}` : '/'}
          className="inline-block bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
        >
          Wróć do profilu drużyny
        </Link>
      </main>
    );
  }

  const sprawdzIDodajGracza = async () => {
    const nick = wpisanyNick.trim();
    setBladGracza(null);

    if (!nick) {
      setBladGracza('Wpisz nick gracza przed kliknięciem przycisku.');
      return;
    }

    if (skladGraczy.some((g) => g.nick.toLowerCase() === nick.toLowerCase())) {
      setBladGracza(`Gracz „${nick}” znajduje się już w składzie.`);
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

      setSkladGraczy((prev) => [...prev, data.gracz]);
      setWpisanyNick('');
    } catch {
      setBladGracza('Brak połączenia z serwerem podczas sprawdzania gracza.');
    } finally {
      setSprawdzanieGracza(false);
    }
  };

  const usunGracza = (idUzytkownika: number) => {
    setSkladGraczy((prev) =>
      prev.filter((g) => g.id_uzytkownika !== idUzytkownika)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBladFormularza(null);
    setSukces(null);
    setZapisywanie(true);

    try {
      const res = await fetch(`/api/druzyny/${idDruzyny}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_trenera: user.id_uzytkownika,
          nazwa_druzyny: nazwaDruzyny,
          tag_druzyny: tagDruzyny,
          logo_url: logoUrl || null,
          gracze_ids: skladGraczy.map((g) => g.id_uzytkownika),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBladFormularza(data.error || 'Nie udało się zapisać zmian.');
        return;
      }

      setSukces('Zmiany w profilu drużyny i składzie zostały zapisane!');
      setTimeout(() => {
        router.push(`/druzyny/${idDruzyny}`);
      }, 900);
    } catch {
      setBladFormularza('Brak połączenia z serwerem backendu.');
    } finally {
      setZapisywanie(false);
    }
  };

  if (ladowanie) {
    return (
      <main className="max-w-2xl mx-auto p-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
          Wczytywanie danych drużyny do edycji...
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-2xl mx-auto p-6 space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <Link href={`/druzyny/${idDruzyny}`} className="hover:text-white transition">
          ← Powrót do profilu drużyny
        </Link>
        <span>Edycja drużyny #{idDruzyny}</span>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg">
        <h1 className="text-2xl font-bold text-blue-400 mb-1">
          Edytuj profil drużyny i skład
        </h1>
        <p className="text-xs text-slate-400 mb-6">
          Trener: <strong className="text-white">{user.nick}</strong> • Zarządzanie
          danymi zespołu oraz zawodnikami
        </p>

        {bladFormularza && (
          <div className="mb-4 p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
            {bladFormularza}
          </div>
        )}

        {sukces && (
          <div className="mb-4 p-3 rounded bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 text-xs">
            {sukces}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Sekcja 1: Podstawowe informacje */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
              1. Dane drużyny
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
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Tag drużyny
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={6}
                  value={tagDruzyny}
                  onChange={(e) => setTagDruzyny(e.target.value.toUpperCase())}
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

          {/* Sekcja 2: Zarządzanie składem */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
              2. Skład zawodników ({skladGraczy.length})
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
                placeholder="Wpisz nick wolnego gracza do dodania..."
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

            {skladGraczy.length > 0 ? (
              <div className="space-y-2 pt-1">
                {skladGraczy.map((gracz) => (
                  <div
                    key={gracz.id_uzytkownika}
                    className="flex justify-between items-center bg-slate-950/70 border border-slate-800 px-3 py-2 rounded text-sm"
                  >
                    <div>
                      <span className="font-semibold text-emerald-400">
                        {gracz.nick}
                      </span>
                      <span className="text-xs text-slate-400 ml-2">
                        ({gracz.imie} {gracz.nazwisko} • ID #{gracz.id_uzytkownika})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => usunGracza(gracz.id_uzytkownika)}
                      className="text-xs text-rose-400 hover:text-rose-300 font-medium"
                    >
                      Usuń ze składu
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Brak zawodników w składzie. Dodaj graczy wpisując ich nick powyżej.
              </p>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={zapisywanie}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 py-3 rounded font-semibold text-sm transition"
            >
              {zapisywanie ? 'Zapisywanie zmian...' : 'Zapisz zmiany'}
            </button>
            <Link
              href={`/druzyny/${idDruzyny}`}
              className="bg-slate-800 hover:bg-slate-700 px-5 py-3 rounded text-sm font-medium transition flex items-center"
            >
              Anuluj
            </Link>
          </div>
        </form>
      </div>
    </main>
  );
}