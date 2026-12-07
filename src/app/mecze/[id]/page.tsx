// app/mecze/[id]/page.tsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface DruzynaInfo {
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
  logo_url: string | null;
}

interface GraczSkładu {
  id_uzytkownika: number;
  nick: string;
  id_druzyny: number | null;
}

interface UstawieniaInfo {
  format_rozgrywek: string;
  mapa: string;
  liczba_druzyn: number;
}

interface MeczSzczegoly {
  id_meczu: number;
  id_turnieju: number;
  id_organizatora: number | null;
  nazwa_turnieju: string;
  etap: string;
  data_rozpoczecia: string;
  status_meczu: string;
  id_zwyciezcy: number | null;
  kod_gry: string | null;
  kod_gry_dostepny: boolean;
  kod_gry_powod: string;
  druzyna_1: DruzynaInfo;
  druzyna_2: DruzynaInfo;
  gracze_druzyny_1: GraczSkładu[];
  gracze_druzyny_2: GraczSkładu[];
  ustawienia: UstawieniaInfo | null;
}

interface StatystykaGracza {
  id_uzytkownika: number;
  nick: string;
  id_druzyny: number | null;
  nazwa_druzyny: string | null;
  tag_druzyny: string | null;
  zabojstwa: number;
  zgony: number;
  asysty: number;
  suma_zabojstw_druzyny: number;
  suma_zgonow_druzyny: number;
  suma_asyst_druzyny: number;
  udzial_w_zabojstwach_procent: number;
}

type KdaInputMap = Record<
  number,
  { zabojstwa: number; zgony: number; asysty: number }
>;

export default function KartaMeczu() {
  const params = useParams();
  const idMeczu = params?.id as string;
  const { user } = useAuth();

  const [mecz, setMecz] = useState<MeczSzczegoly | null>(null);
  const [statystyki, setStatystyki] = useState<StatystykaGracza[]>([]);
  const [ladowanie, setLadowanie] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);
  const [skopiowano, setSkopiowano] = useState(false);

  // Stan formularza Organizatora
  const [wybranyZwyciezca, setWybranyZwyciezca] = useState<string>('');
  const [kdaForm, setKdaForm] = useState<KdaInputMap>({});
  const [wysylanieWyniku, setWysylanieWyniku] = useState(false);
  const [bladWyniku, setBladWyniku] = useState<string | null>(null);
  const [sukcesWyniku, setSukcesWyniku] = useState<string | null>(null);

  const pobierzSzczegolyMeczu = useCallback(async () => {
    if (!idMeczu) return;
    setLadowanie(true);
    setBlad(null);

    try {
      const query = user?.id_uzytkownika
        ? `?id_uzytkownika=${user.id_uzytkownika}`
        : '';
      const res = await fetch(`/api/mecze/${idMeczu}${query}`);
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się wczytać szczegółów meczu.');
        return;
      }

      setMecz(data.mecz);
      setStatystyki(data.statystyki ?? []);

      // Inicjalizacja pustych pól K/D/A dla wszystkich graczy obu drużyn
      const wszyscyGracze: GraczSkładu[] = [
        ...(data.mecz.gracze_druzyny_1 ?? []),
        ...(data.mecz.gracze_druzyny_2 ?? []),
      ];
      const poczatkoweKda: KdaInputMap = {};
      for (const g of wszyscyGracze) {
        poczatkoweKda[g.id_uzytkownika] = {
          zabojstwa: 0,
          zgony: 0,
          asysty: 0,
        };
      }
      setKdaForm(poczatkoweKda);
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setLadowanie(false);
    }
  }, [idMeczu, user?.id_uzytkownika]);

  useEffect(() => {
    pobierzSzczegolyMeczu();
  }, [pobierzSzczegolyMeczu]);

  const kopiujKod = (kod: string) => {
    navigator.clipboard.writeText(kod);
    setSkopiowano(true);
    setTimeout(() => setSkopiowano(false), 2000);
  };

  const zmienKda = (
    idUzytkownika: number,
    pole: 'zabojstwa' | 'zgony' | 'asysty',
    wartosc: number
  ) => {
    setKdaForm((prev) => ({
      ...prev,
      [idUzytkownika]: {
        ...(prev[idUzytkownika] ?? { zabojstwa: 0, zgony: 0, asysty: 0 }),
        [pole]: Math.max(0, Math.floor(wartosc || 0)),
      },
    }));
  };

  const zatwierdzWynikMeczu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mecz || !user) return;

    setBladWyniku(null);
    setSukcesWyniku(null);

    if (!wybranyZwyciezca) {
      setBladWyniku('Wybierz zwycięską drużynę przed zapisaniem wyniku.');
      return;
    }

    const wszyscyGracze = [
      ...(mecz.gracze_druzyny_1 ?? []),
      ...(mecz.gracze_druzyny_2 ?? []),
    ];

    const statystykiDoWyslania = wszyscyGracze.map((g) => ({
      id_uzytkownika: g.id_uzytkownika,
      zabojstwa: kdaForm[g.id_uzytkownika]?.zabojstwa ?? 0,
      zgony: kdaForm[g.id_uzytkownika]?.zgony ?? 0,
      asysty: kdaForm[g.id_uzytkownika]?.asysty ?? 0,
    }));

    setWysylanieWyniku(true);
    try {
      const res = await fetch(`/api/mecze/${mecz.id_meczu}/wynik`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_organizatora: user.id_uzytkownika,
          id_zwyciezcy: Number(wybranyZwyciezca),
          statystyki: statystykiDoWyslania,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBladWyniku(data.error || 'Nie udało się zatwierdzić wyniku meczu.');
        return;
      }

      setSukcesWyniku(
        data.turniejZakonczony
          ? 'Wynik Wielkiego Finału został zatwierdzony! Nagrody i status turnieju zostały zaktualizowane.'
          : 'Wynik meczu i statystyki graczy zostały zapisane w bazie danych!'
      );
      await pobierzSzczegolyMeczu();
    } catch {
      setBladWyniku('Brak połączenia z serwerem backendu.');
    } finally {
      setWysylanieWyniku(false);
    }
  };

  if (ladowanie) {
    return (
      <main className="max-w-4xl mx-auto p-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
          Wczytywanie karty meczu z bazy danych...
        </div>
      </main>
    );
  }

  if (blad || !mecz) {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Błąd wczytywania meczu</h1>
        <p className="text-sm text-slate-400">{blad || 'Nie znaleziono meczu.'}</p>
        <Link
          href="/"
          className="inline-block bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
        >
          Wróć na stronę główną
        </Link>
      </main>
    );
  }

  const czyToOrganizatorTurnieju =
    user?.nazwa_roli === 'Organizator' &&
    mecz.id_organizatora === user.id_uzytkownika;

  const statystykiDruzyny1 = statystyki.filter(
    (s) => s.id_druzyny === mecz.druzyna_1.id_druzyny
  );
  const statystykiDruzyny2 = statystyki.filter(
    (s) => s.id_druzyny === mecz.druzyna_2.id_druzyny
  );

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <Link href="/" className="hover:text-white transition">
          ← Powrót do harmonogramu
        </Link>
        <span>Mecz #{mecz.id_meczu}</span>
      </div>

      {/* Nagłówek meczu */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs text-blue-400 font-semibold uppercase tracking-wider">
              {mecz.nazwa_turnieju} • {mecz.etap}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Start:{' '}
              <strong className="text-slate-200">
                {new Date(mecz.data_rozpoczecia).toLocaleString('pl-PL', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </strong>
              {mecz.ustawienia && (
                <>
                  {' '}
                  • Format:{' '}
                  <strong className="text-slate-200">
                    {mecz.ustawienia.format_rozgrywek}
                  </strong>{' '}
                  • Mapa:{' '}
                  <strong className="text-slate-200">{mecz.ustawienia.mapa}</strong>
                </>
              )}
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              mecz.status_meczu === 'W trakcie'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : mecz.status_meczu === 'Zakonczony'
                ? 'bg-slate-800 text-amber-400 border border-amber-500/30'
                : 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
            }`}
          >
            {mecz.status_meczu}
          </span>
        </div>

        {/* Pojedynek drużyn */}
        <div className="grid grid-cols-3 items-center text-center py-2">
          <Link
            href={`/druzyny/${mecz.druzyna_1.id_druzyny}`}
            className="group space-y-1"
          >
            <div className="text-3xl font-black text-white group-hover:text-blue-400 transition">
              {mecz.druzyna_1.tag_druzyny}
            </div>
            <div className="text-sm text-slate-300">{mecz.druzyna_1.nazwa_druzyny}</div>
            {mecz.id_zwyciezcy === mecz.druzyna_1.id_druzyny && (
              <span className="inline-block text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                ZWYCIĘZCA
              </span>
            )}
          </Link>

          <div className="text-xl font-extrabold text-slate-500">VS</div>

          <Link
            href={`/druzyny/${mecz.druzyna_2.id_druzyny}`}
            className="group space-y-1"
          >
            <div className="text-3xl font-black text-white group-hover:text-blue-400 transition">
              {mecz.druzyna_2.tag_druzyny}
            </div>
            <div className="text-sm text-slate-300">{mecz.druzyna_2.nazwa_druzyny}</div>
            {mecz.id_zwyciezcy === mecz.druzyna_2.id_druzyny && (
              <span className="inline-block text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                ZWYCIĘZCA
              </span>
            )}
          </Link>
        </div>

        {/* Sekcja kodu lobby (WF.10) */}
        <div
          className={`rounded-lg p-4 border ${
            mecz.kod_gry_dostepny
              ? 'bg-emerald-950/40 border-emerald-600/50'
              : 'bg-slate-950 border-slate-800'
          }`}
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Kod do lobby gry (WF.10)
          </div>
          {mecz.kod_gry_dostepny ? (
            <div className="mt-1 flex items-center gap-3">
              <code className="text-lg font-mono font-bold text-emerald-400 bg-slate-900 px-3 py-1 rounded border border-emerald-500/30">
                {mecz.kod_gry || 'Brak wpisanego kodu'}
              </code>
              {mecz.kod_gry && (
                <button
                  type="button"
                  onClick={() => kopiujKod(mecz.kod_gry!)}
                  className="text-xs bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded font-medium transition"
                >
                  {skopiowano ? 'Skopiowano!' : 'Kopiuj kod'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 mt-1">🔒 {mecz.kod_gry_powod}</p>
          )}
        </div>
      </section>

      {sukcesWyniku && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 text-sm">
          {sukcesWyniku}
        </div>
      )}

      {/* Panel Organizatora: Zatwierdzenie wyniku i statystyk */}
      {czyToOrganizatorTurnieju && mecz.status_meczu !== 'Zakonczony' && (
        <section className="bg-slate-900 border border-amber-500/30 rounded-xl p-6 shadow-lg space-y-5">
          <div>
            <h2 className="text-lg font-bold text-amber-400">
              Panel Organizatora: Zatwierdź wynik meczu
            </h2>
            <p className="text-xs text-slate-400">
              Wybierz zwycięzcę spotkania oraz wpisz statystyki K/D/A zawodników obu drużyn
            </p>
          </div>

          {bladWyniku && (
            <div className="p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
              {bladWyniku}
            </div>
          )}

          <form onSubmit={zatwierdzWynikMeczu} className="space-y-6">
            {/* Wybór zwycięskiej drużyny */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                1. Wskaż zwycięzcę meczu
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[mecz.druzyna_1, mecz.druzyna_2].map((d) => {
                  const zaznaczona = wybranyZwyciezca === String(d.id_druzyny);
                  return (
                    <button
                      key={d.id_druzyny}
                      type="button"
                      onClick={() => setWybranyZwyciezca(String(d.id_druzyny))}
                      className={`p-3 rounded-lg border text-left transition ${
                        zaznaczona
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="font-bold text-sm">
                        [{d.tag_druzyny}] {d.nazwa_druzyny}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {zaznaczona ? '✓ Wybrano jako zwycięzcę (+3 pkt)' : 'Kliknij, aby wybrać'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Wprowadzanie K/D/A zawodników */}
            <div className="space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                2. Statystyki zawodników (Zabójstwa / Zgony / Asysty)
              </label>

              {[
                { druzyna: mecz.druzyna_1, gracze: mecz.gracze_druzyny_1 ?? [] },
                { druzyna: mecz.druzyna_2, gracze: mecz.gracze_druzyny_2 ?? [] },
              ].map(({ druzyna, gracze }) => (
                <div
                  key={druzyna.id_druzyny}
                  className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 space-y-3"
                >
                  <div className="text-xs font-bold text-blue-400">
                    [{druzyna.tag_druzyny}] {druzyna.nazwa_druzyny}
                  </div>

                  {gracze.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Brak graczy przypisanych do tej drużyny w tabeli Uzytkownicy.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {gracze.map((g) => (
                        <div
                          key={g.id_uzytkownika}
                          className="grid grid-cols-12 items-center gap-2 text-sm"
                        >
                          <div className="col-span-6 font-medium text-slate-200 truncate">
                            {g.nick}{' '}
                            <span className="text-xs text-slate-500">
                              (#{g.id_uzytkownika})
                            </span>
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              min={0}
                              aria-label={`Zabójstwa ${g.nick}`}
                              placeholder="K"
                              value={kdaForm[g.id_uzytkownika]?.zabojstwa ?? 0}
                              onChange={(e) =>
                                zmienKda(
                                  g.id_uzytkownika,
                                  'zabojstwa',
                                  Number(e.target.value)
                                )
                              }
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-center text-emerald-400 font-semibold"
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              min={0}
                              aria-label={`Zgony ${g.nick}`}
                              placeholder="D"
                              value={kdaForm[g.id_uzytkownika]?.zgony ?? 0}
                              onChange={(e) =>
                                zmienKda(
                                  g.id_uzytkownika,
                                  'zgony',
                                  Number(e.target.value)
                                )
                              }
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-center text-rose-400 font-semibold"
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              min={0}
                              aria-label={`Asysty ${g.nick}`}
                              placeholder="A"
                              value={kdaForm[g.id_uzytkownika]?.asysty ?? 0}
                              onChange={(e) =>
                                zmienKda(
                                  g.id_uzytkownika,
                                  'asysty',
                                  Number(e.target.value)
                                )
                              }
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-center text-amber-400 font-semibold"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={wysylanieWyniku}
              className="w-full bg-amber-600 hover:bg-amber-700 disabled:bg-slate-700 py-3 rounded font-semibold text-sm text-white transition"
            >
              {wysylanieWyniku
                ? 'Zapisywanie transakcji...'
                : 'Zatwierdź wynik i zapisz statystyki'}
            </button>
          </form>
        </section>
      )}

      {/* Tabela statystyk z funkcją okna SUM(...) OVER (PARTITION BY ...) */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-4">
        <div>
          <h2 className="text-lg font-bold text-white">Statystyki zawodników (K/D/A)</h2>
          <p className="text-xs text-slate-400">
            Zestawienie indywidualne wraz z sumą drużynową wyliczoną funkcją okna SQL
          </p>
        </div>

        {statystyki.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">
            Statystyki graczy nie zostały jeszcze wprowadzone dla tego spotkania.
          </div>
        ) : (
          <div className="space-y-6">
            {[
              { druzyna: mecz.druzyna_1, wiersze: statystykiDruzyny1 },
              { druzyna: mecz.druzyna_2, wiersze: statystykiDruzyny2 },
            ].map(
              ({ druzyna, wiersze }) =>
                wiersze.length > 0 && (
                  <div key={druzyna.id_druzyny} className="space-y-2">
                    <div className="flex justify-between items-center text-xs bg-slate-950 px-3 py-2 rounded border border-slate-800">
                      <span className="font-bold text-blue-400">
                        [{druzyna.tag_druzyny}] {druzyna.nazwa_druzyny}
                      </span>
                      <span className="text-slate-300">
                        Suma drużyny (OVER PARTITION):{' '}
                        <strong className="text-emerald-400">
                          {wiersze[0].suma_zabojstw_druzyny}
                        </strong>{' '}
                        /{' '}
                        <strong className="text-rose-400">
                          {wiersze[0].suma_zgonow_druzyny}
                        </strong>{' '}
                        /{' '}
                        <strong className="text-amber-400">
                          {wiersze[0].suma_asyst_druzyny}
                        </strong>
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-slate-800 text-xs text-slate-400 uppercase">
                            <th className="py-2 px-3">Zawodnik</th>
                            <th className="py-2 px-3 text-center">Zabójstwa</th>
                            <th className="py-2 px-3 text-center">Zgony</th>
                            <th className="py-2 px-3 text-center">Asysty</th>
                            <th className="py-2 px-3 text-right">
                              Udział w K/A drużyny
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {wiersze.map((s) => (
                            <tr
                              key={s.id_uzytkownika}
                              className="hover:bg-slate-800/40"
                            >
                              <td className="py-2.5 px-3 font-medium text-white">
                                {s.nick}
                              </td>
                              <td className="py-2.5 px-3 text-center text-emerald-400 font-semibold">
                                {s.zabojstwa}
                              </td>
                              <td className="py-2.5 px-3 text-center text-rose-400 font-semibold">
                                {s.zgony}
                              </td>
                              <td className="py-2.5 px-3 text-center text-amber-400 font-semibold">
                                {s.asysty}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-300">
                                {s.udzial_w_zabojstwach_procent}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
            )}
          </div>
        )}
      </section>
    </main>
  );
}