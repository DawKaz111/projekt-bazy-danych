// app/turnieje/nagrody/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';

interface TurniejOpcja {
  id_turnieju: number;
  nazwa_turnieju: string;
  status_turnieju: string;
  data_rozpoczecia: string;
  data_konca: string | null;
}

interface NagrodaItem {
  id_nagrody: number;
  id_turnieju: number;
  id_wygranej_druzyny: number | null;
  pozycja: number;
  nazwa: string;
}

export default function ZarzadzanieNagrodami() {
  const { user } = useAuth();

  const [turnieje, setTurnieje] = useState<TurniejOpcja[]>([]);
  const [idTurnieju, setIdTurnieju] = useState<string>('');
  const [nagrody, setNagrody] = useState<NagrodaItem[]>([]);

  // Pola formularza dodawania nowej nagrody
  const [nowaPozycja, setNowaPozycja] = useState<number>(4);
  const [nowaNazwa, setNowaNazwa] = useState<string>('');

  const [ladowanieTurniejow, setLadowanieTurniejow] = useState(true);
  const [ladowanieNagrod, setLadowanieNagrod] = useState(false);
  const [zapisywaneId, setZapisywaneId] = useState<number | 'nowa' | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [sukces, setSukces] = useState<string | null>(null);

  // 1. Pobranie wyłącznie turniejów zalogowanego Organizatora
  useEffect(() => {
    if (user?.nazwa_roli !== 'Organizator') return;

    const pobierzTurnieje = async () => {
      setLadowanieTurniejow(true);
      setBlad(null);
      try {
        const res = await fetch(`/api/turnieje?id_organizatora=${user.id_uzytkownika}`);
        const data = await res.json();

        if (!res.ok || !data.ok) {
          setBlad(data.error || 'Nie udało się pobrać listy Twoich turniejów.');
          return;
        }

        setTurnieje(data.turnieje);
        if (data.turnieje.length > 0) {
          // Domyślnie wybierz pierwszy turniej ze statusem 'Planowany', jeśli istnieje
          const planowany = data.turnieje.find(
            (t: TurniejOpcja) => t.status_turnieju === 'Planowany'
          );
          setIdTurnieju(String((planowany ?? data.turnieje[0]).id_turnieju));
        }
      } catch {
        setBlad('Brak połączenia z serwerem backendu.');
      } finally {
        setLadowanieTurniejow(false);
      }
    };

    pobierzTurnieje();
  }, [user]);

  // 2. Pobranie nagród po zmianie wybranego turnieju
  useEffect(() => {
    if (!idTurnieju) {
      setNagrody([]);
      return;
    }

    const pobierzNagrody = async () => {
      setLadowanieNagrod(true);
      setBlad(null);
      setSukces(null);
      try {
        const res = await fetch(`/api/nagrody?id_turnieju=${idTurnieju}`);
        const data = await res.json();

        if (!res.ok || !data.ok) {
          setBlad(data.error || 'Nie udało się pobrać nagród dla tego turnieju.');
          return;
        }

        setNagrody(data.nagrody);
        const maxPozycja = data.nagrody.reduce(
          (max: number, n: NagrodaItem) => Math.max(max, n.pozycja),
          0
        );
        setNowaPozycja(maxPozycja + 1);
      } catch {
        setBlad('Błąd połączenia podczas pobierania nagród.');
      } finally {
        setLadowanieNagrod(false);
      }
    };

    pobierzNagrody();
  }, [idTurnieju]);

  if (user?.nazwa_roli !== 'Organizator') {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Brak uprawnień</h1>
        <p className="text-sm text-slate-400">
          Zarządzanie pulą nagród jest dostępne wyłącznie dla użytkowników z rolą{' '}
          <strong className="text-white">Organizator</strong>.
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

  const wybranyTurniej = turnieje.find((t) => String(t.id_turnieju) === idTurnieju);
  const czyMoznaEdytowac = wybranyTurniej?.status_turnieju === 'Planowany';

  const zmienLokalnieNagrode = (
    idNagrody: number,
    pole: 'pozycja' | 'nazwa',
    wartosc: string | number
  ) => {
    setNagrody((poprzednie) =>
      poprzednie.map((n) => (n.id_nagrody === idNagrody ? { ...n, [pole]: wartosc } : n))
    );
  };

  // Zapis edytowanej nagrody (PATCH /api/nagrody/[id])
  const zapiszNagrode = async (nagroda: NagrodaItem) => {
    if (!czyMoznaEdytowac) return;
    setBlad(null);
    setSukces(null);
    setZapisywaneId(nagroda.id_nagrody);

    try {
      const res = await fetch(`/api/nagrody/${nagroda.id_nagrody}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_organizatora: user.id_uzytkownika,
          pozycja: Number(nagroda.pozycja),
          nazwa: nagroda.nazwa,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się zaktualizować nagrody.');
        return;
      }

      setNagrody((poprzednie) =>
        [...poprzednie.map((n) => (n.id_nagrody === nagroda.id_nagrody ? data.nagroda : n))].sort(
          (a, b) => a.pozycja - b.pozycja
        )
      );
      setSukces(`Zapisano zmiany dla pozycji #${data.nagroda.pozycja}.`);
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setZapisywaneId(null);
    }
  };

  // Usunięcie nagrody (DELETE /api/nagrody/[id])
  const usunNagrode = async (idNagrody: number) => {
    if (!czyMoznaEdytowac) return;
    setBlad(null);
    setSukces(null);
    setZapisywaneId(idNagrody);

    try {
      const res = await fetch(`/api/nagrody/${idNagrody}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_organizatora: user.id_uzytkownika,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się usunąć nagrody.');
        return;
      }

      setNagrody((poprzednie) => poprzednie.filter((n) => n.id_nagrody !== idNagrody));
      setSukces('Nagroda została usunięta z puli turnieju.');
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setZapisywaneId(null);
    }
  };

  // Dodanie nowej nagrody (POST /api/nagrody)
  const dodajNowaNagrode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!czyMoznaEdytowac || !wybranyTurniej) return;

    setBlad(null);
    setSukces(null);
    setZapisywaneId('nowa');

    try {
      const res = await fetch('/api/nagrody', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_organizatora: user.id_uzytkownika,
          id_turnieju: wybranyTurniej.id_turnieju,
          pozycja: Number(nowaPozycja),
          nazwa: nowaNazwa,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się dodać nowej nagrody.');
        return;
      }

      const zaktualizowanaLista = [...nagrody, data.nagroda].sort(
        (a, b) => a.pozycja - b.pozycja
      );
      setNagrody(zaktualizowanaLista);
      setNowaNazwa('');
      setNowaPozycja(Number(data.nagroda.pozycja) + 1);
      setSukces(`Dodano nagrodę za miejsce #${data.nagroda.pozycja}.`);
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setZapisywaneId(null);
    }
  };

  return (
    <main className="max-w-3xl mx-auto p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-amber-400 mb-1">Edycja puli nagród</h1>
          <p className="text-xs text-slate-400">
            Organizator: <strong className="text-white">{user.nick}</strong> (ID: #
            {user.id_uzytkownika}) • Modyfikacja dostępna wyłącznie przed rozpoczęciem turnieju
          </p>
        </div>

        {blad && (
          <div className="p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
            {blad}
          </div>
        )}

        {sukces && (
          <div className="p-3 rounded bg-emerald-500/10 border border-emerald-500/40 text-emerald-400 text-xs">
            {sukces}
          </div>
        )}

        {ladowanieTurniejow ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Ładowanie Twoich turniejów z bazy...
          </div>
        ) : turnieje.length === 0 ? (
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-6 text-center space-y-3">
            <p className="text-sm text-slate-300">
              Nie utworzyłeś jeszcze żadnego turnieju w systemie.
            </p>
            <Link
              href="/turnieje/nowy"
              className="inline-block bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded text-sm font-medium transition"
            >
              + Utwórz swój pierwszy turniej
            </Link>
          </div>
        ) : (
          <>
            {/* Wybór własnego turnieju */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Wybierz swój turniej
              </label>
              <select
                value={idTurnieju}
                onChange={(e) => setIdTurnieju(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2.5 text-sm"
              >
                {turnieje.map((t) => (
                  <option key={t.id_turnieju} value={t.id_turnieju}>
                    {t.nazwa_turnieju} — [Status: {t.status_turnieju}] (Start:{' '}
                    {t.data_rozpoczecia.slice(0, 10)})
                  </option>
                ))}
              </select>
            </div>

            {/* Blokada edycji, jeśli turniej już wystartował lub się zakończył */}
            {wybranyTurniej && !czyMoznaEdytowac && (
              <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs leading-relaxed">
                🔒 <strong>Edycja zablokowana:</strong> Wybrany turniej ma obecnie status{' '}
                <strong className="uppercase">{wybranyTurniej.status_turnieju}</strong>. Zgodnie z
                regulaminem rozgrywek nagrody można edytować i usuwać wyłącznie przed
                oficjalnym rozpoczęciem turnieju (status <strong>Planowany</strong>).
              </div>
            )}

            {/* Lista istniejących nagród */}
            <div className="space-y-3">
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Aktualne pozycje nagrodowe ({nagrody.length})
                </h2>
                <span className="text-xs text-slate-500">Wymagane minimum: 2 nagrody</span>
              </div>

              {ladowanieNagrod ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Wczytywanie nagród turnieju...
                </p>
              ) : nagrody.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Brak przypisanych nagród dla tego turnieju.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {nagrody.map((nagroda) => (
                    <div
                      key={nagroda.id_nagrody}
                      className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center bg-slate-950/60 border border-slate-800 p-3 rounded-lg"
                    >
                      <div className="flex items-center gap-2 sm:w-28 shrink-0">
                        <span className="text-xs text-slate-400">Miejsce:</span>
                        <input
                          type="number"
                          min={1}
                          disabled={!czyMoznaEdytowac || zapisywaneId === nagroda.id_nagrody}
                          value={nagroda.pozycja}
                          onChange={(e) =>
                            zmienLokalnieNagrode(
                              nagroda.id_nagrody,
                              'pozycja',
                              Number(e.target.value)
                            )
                          }
                          className="w-16 bg-slate-800 border border-slate-700 disabled:opacity-50 rounded px-2 py-1.5 text-sm text-center font-bold text-amber-400"
                        />
                      </div>

                      <input
                        type="text"
                        disabled={!czyMoznaEdytowac || zapisywaneId === nagroda.id_nagrody}
                        value={nagroda.nazwa}
                        onChange={(e) =>
                          zmienLokalnieNagrode(nagroda.id_nagrody, 'nazwa', e.target.value)
                        }
                        placeholder="Nazwa nagrody"
                        className="flex-1 bg-slate-800 border border-slate-700 disabled:opacity-50 rounded px-3 py-1.5 text-sm"
                      />

                      {czyMoznaEdytowac && (
                        <div className="flex gap-2 justify-end">
                          <button
                            type="button"
                            disabled={zapisywaneId === nagroda.id_nagrody}
                            onClick={() => zapiszNagrode(nagroda)}
                            className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 px-3 py-1.5 rounded text-xs font-medium transition"
                          >
                            {zapisywaneId === nagroda.id_nagrody ? 'Zapis...' : 'Zapisz'}
                          </button>
                          <button
                            type="button"
                            disabled={
                              nagrody.length <= 2 || zapisywaneId === nagroda.id_nagrody
                            }
                            onClick={() => usunNagrode(nagroda.id_nagrody)}
                            title={
                              nagrody.length <= 2
                                ? 'Turniej musi mieć co najmniej 2 nagrody (WNF.05)'
                                : 'Usuń nagrodę'
                            }
                            className="bg-rose-600/20 hover:bg-rose-600/40 text-rose-400 border border-rose-500/30 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-1.5 rounded text-xs font-medium transition"
                          >
                            Usuń
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Formularz dodawania kolejnej nagrody (tylko gdy turniej jest Planowany) */}
            {czyMoznaEdytowac && (
              <form
                onSubmit={dodajNowaNagrode}
                className="pt-4 border-t border-slate-800 space-y-3"
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Dodaj kolejną pozycję do puli nagród
                </h3>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="number"
                    min={1}
                    required
                    value={nowaPozycja}
                    onChange={(e) => setNowaPozycja(Number(e.target.value))}
                    className="sm:w-24 bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-center"
                    placeholder="Miejsce"
                  />
                  <input
                    type="text"
                    required
                    value={nowaNazwa}
                    onChange={(e) => setNowaNazwa(e.target.value)}
                    placeholder="np. 500 PLN + Gadżety sponsorskie"
                    className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={zapisywaneId === 'nowa'}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 px-4 py-2 rounded text-xs font-semibold transition"
                  >
                    {zapisywaneId === 'nowa' ? 'Dodawanie...' : '+ Dodaj nagrodę'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}