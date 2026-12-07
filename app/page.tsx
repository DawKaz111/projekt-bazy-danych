// app/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface DruzynaSkr {
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
}

interface MeczKafelek {
  id_meczu: number;
  id_turnieju: number;
  nazwa_turnieju: string;
  etap: string;
  data_rozpoczecia: string;
  status_meczu: string;
  id_zwyciezcy?: number | null;
  druzyna_1: DruzynaSkr;
  druzyna_2: DruzynaSkr;
}

interface TurniejOpcja {
  id_turnieju: number;
  nazwa_turnieju: string;
  status_turnieju: string;
  data_rozpoczecia: string;
}

interface WierszTabeli {
  miejsce: number;
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
  rozegrane: number;
  wygrane: number;
  przegrane: number;
  punkty: number;
}

export default function StronaGlowna() {
  const [nadchodzaceMecze, setNadchodzaceMecze] = useState<MeczKafelek[]>([]);
  const [zakonczoneMecze, setZakonczoneMecze] = useState<MeczKafelek[]>([]);
  const [ladowanieMeczy, setLadowanieMeczy] = useState(true);

  const [turnieje, setTurnieje] = useState<TurniejOpcja[]>([]);
  const [wybranyTurniejId, setWybranyTurniejId] = useState<string>('');
  const [tabela, setTabela] = useState<WierszTabeli[]>([]);
  const [ladowanieTabeli, setLadowanieTabeli] = useState(false);

  useEffect(() => {
    const pobierzStartoweDane = async () => {
      try {
        const [resNadchodzace, resZakonczone, resTurnieje] = await Promise.all([
          fetch('/api/mecze/nadchodzace'),
          fetch('/api/mecze?status=Zakonczony&limit=6'),
          fetch('/api/turnieje'),
        ]);

        const dataNadchodzace = await resNadchodzace.json();
        const dataZakonczone = await resZakonczone.json();
        const dataTurnieje = await resTurnieje.json();

        if (dataNadchodzace.ok) {
          setNadchodzaceMecze(dataNadchodzace.mecze);
        }

        if (dataZakonczone.ok) {
          setZakonczoneMecze(dataZakonczone.mecze);
        }

        if (dataTurnieje.ok && Array.isArray(dataTurnieje.turnieje)) {
          setTurnieje(dataTurnieje.turnieje);
          if (dataTurnieje.turnieje.length > 0) {
            const aktywny = dataTurnieje.turnieje.find(
              (t: TurniejOpcja) => t.status_turnieju === 'W trakcie'
            );
            setWybranyTurniejId(
              String((aktywny ?? dataTurnieje.turnieje[0]).id_turnieju)
            );
          }
        }
      } catch (error) {
        console.error('Błąd ładowania danych strony głównej:', error);
      } finally {
        setLadowanieMeczy(false);
      }
    };

    pobierzStartoweDane();
  }, []);

  useEffect(() => {
    if (!wybranyTurniejId) {
      setTabela([]);
      return;
    }

    let aktywny = true;

    const pobierzTabele = async (pokazLadowanie = false) => {
      if (pokazLadowanie) setLadowanieTabeli(true);
      try {
        const res = await fetch(`/api/turnieje/${wybranyTurniejId}/tabela`, {
          cache: 'no-store',
        });
        const data = await res.json();

        if (!aktywny) return;
        if (data.ok) {
          setTabela(data.tabela);
        } else {
          setTabela([]);
        }
      } catch (error) {
        if (!aktywny) return;
        console.error('Błąd pobierania tabeli punktowej:', error);
        if (pokazLadowanie) setTabela([]);
      } finally {
        if (aktywny && pokazLadowanie) {
          setLadowanieTabeli(false);
        }
      }
    };

    pobierzTabele(true);
    // Odświeżanie tabeli co 2.5s (WNF.10: aktualizacja <= 3s na widoku Widza)
    const intervalId = setInterval(() => {
      pobierzTabele(false);
    }, 2500);

    return () => {
      aktywny = false;
      clearInterval(intervalId);
    };
  }, [wybranyTurniejId]);

  const formatujDate = (isoDate: string) => {
    const d = new Date(isoDate);
    return d.toLocaleString('pl-PL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <main className="max-w-6xl mx-auto p-6 space-y-10">
      {/* Sekcja 1: 5 najbliższych meczów (Zapytanie 1) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Najbliższe mecze</h1>
            <p className="text-xs text-slate-400">
              Harmonogram 5 nadchodzących spotkań turniejowych
            </p>
          </div>
          <span className="text-xs bg-slate-900 border border-slate-800 text-slate-400 px-3 py-1 rounded-full">
            Limit: 5 meczów
          </span>
        </div>

        {ladowanieMeczy ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-sm text-slate-400">
            Wczytywanie harmonogramu z bazy danych...
          </div>
        ) : nadchodzaceMecze.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-sm text-slate-400">
            Brak zaplanowanych lub trwających meczów w bazie danych.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {nadchodzaceMecze.map((mecz) => (
              <Link
                key={mecz.id_meczu}
                href={`/mecze/${mecz.id_meczu}`}
                className="block bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-blue-500/50 rounded-xl p-5 transition shadow-md"
              >
                <div className="flex justify-between items-center text-xs mb-3">
                  <span className="text-blue-400 font-medium truncate max-w-[65%]">
                    {mecz.nazwa_turnieju}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${
                      mecz.status_meczu === 'W trakcie'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {mecz.status_meczu}
                  </span>
                </div>

                <div className="flex items-center justify-between my-4">
                  <div className="text-center flex-1">
                    <div className="text-lg font-extrabold text-white">
                      {mecz.druzyna_1.tag_druzyny}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {mecz.druzyna_1.nazwa_druzyny}
                    </div>
                  </div>

                  <div className="px-3 text-xs font-bold text-slate-500">VS</div>

                  <div className="text-center flex-1">
                    <div className="text-lg font-extrabold text-white">
                      {mecz.druzyna_2.tag_druzyny}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {mecz.druzyna_2.nazwa_druzyny}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex justify-between items-center text-xs text-slate-400">
                  <span>{mecz.etap}</span>
                  <span className="text-slate-300 font-medium">
                    {formatujDate(mecz.data_rozpoczecia)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Sekcja 2: Ostatnio zakończone mecze (Wyniki i statystyki) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-200">
              Ostatnio zakończone mecze
            </h2>
            <p className="text-xs text-slate-400">
              Kliknij spotkanie, aby zobaczyć zwycięzcę i statystyki K/D/A graczy
            </p>
          </div>
        </div>

        {ladowanieMeczy ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-sm text-slate-400">
            Wczytywanie wyników...
          </div>
        ) : zakonczoneMecze.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-sm text-slate-400">
            Brak zakończonych meczów w historii.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {zakonczoneMecze.map((mecz) => {
              const wygrala1 = mecz.id_zwyciezcy === mecz.druzyna_1.id_druzyny;
              const wygrala2 = mecz.id_zwyciezcy === mecz.druzyna_2.id_druzyny;

              return (
                <Link
                  key={mecz.id_meczu}
                  href={`/mecze/${mecz.id_meczu}`}
                  className="block bg-slate-900/70 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/40 rounded-xl p-5 transition"
                >
                  <div className="flex justify-between items-center text-xs mb-3">
                    <span className="text-slate-400 font-medium truncate max-w-[65%]">
                      {mecz.nazwa_turnieju}
                    </span>
                    <span className="px-2 py-0.5 rounded font-semibold bg-slate-800 text-amber-400 border border-amber-500/20">
                      Zakończony
                    </span>
                  </div>

                  <div className="flex items-center justify-between my-4">
                    <div className="text-center flex-1">
                      <div
                        className={`text-lg font-extrabold ${
                          wygrala1 ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        {mecz.druzyna_1.tag_druzyny}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {mecz.druzyna_1.nazwa_druzyny}
                      </div>
                      {wygrala1 && (
                        <span className="inline-block mt-1 text-[10px] font-bold uppercase text-amber-400">
                          Zwycięzca
                        </span>
                      )}
                    </div>

                    <div className="px-3 text-xs font-bold text-slate-600">VS</div>

                    <div className="text-center flex-1">
                      <div
                        className={`text-lg font-extrabold ${
                          wygrala2 ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        {mecz.druzyna_2.tag_druzyny}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {mecz.druzyna_2.nazwa_druzyny}
                      </div>
                      {wygrala2 && (
                        <span className="inline-block mt-1 text-[10px] font-bold uppercase text-amber-400">
                          Zwycięzca
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800 flex justify-between items-center text-xs text-slate-500">
                    <span>{mecz.etap}</span>
                    <span className="text-blue-400 font-medium">
                      Zobacz statystyki →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Sekcja 3: Tabela punktowa wybranego turnieju */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-bold text-amber-400">
              Tabela punktowa turnieju
            </h2>
            <p className="text-xs text-slate-400">
              Punktacja: 3 pkt za zwycięstwo • 0 pkt za porażkę
            </p>
          </div>

          <div className="sm:w-80">
            <label className="block text-xs text-slate-400 mb-1">
              Wybierz turniej:
            </label>
            <select
              value={wybranyTurniejId}
              onChange={(e) => setWybranyTurniejId(e.target.value)}
              disabled={turnieje.length === 0}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
            >
              {turnieje.length === 0 ? (
                <option value="">Brak turniejów w bazie</option>
              ) : (
                turnieje.map((t) => (
                  <option key={t.id_turnieju} value={t.id_turnieju}>
                    {t.nazwa_turnieju} ({t.status_turnieju})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {ladowanieTabeli ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Obliczanie klasyfikacji turniejowej...
          </div>
        ) : tabela.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Brak drużyn przypisanych do wybranego turnieju.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-3 px-3 w-16">Poz.</th>
                  <th className="py-3 px-3">Drużyna</th>
                  <th className="py-3 px-3 text-center">M</th>
                  <th className="py-3 px-3 text-center">W</th>
                  <th className="py-3 px-3 text-center">P</th>
                  <th className="py-3 px-3 text-right">PKT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {tabela.map((wiersz) => (
                  <tr
                    key={wiersz.id_druzyny}
                    className="hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-3 font-bold">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs ${
                          wiersz.miejsce === 1
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                            : wiersz.miejsce === 2
                            ? 'bg-slate-400/20 text-slate-300 border border-slate-400/40'
                            : wiersz.miejsce === 3
                            ? 'bg-orange-700/20 text-orange-400 border border-orange-700/40'
                            : 'text-slate-400'
                        }`}
                      >
                        {wiersz.miejsce}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        href={`/druzyny/${wiersz.id_druzyny}`}
                        className="font-semibold text-white hover:text-blue-400 transition"
                      >
                        <span className="text-blue-400 font-bold mr-2">
                          [{wiersz.tag_druzyny}]
                        </span>
                        {wiersz.nazwa_druzyny}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-center text-slate-300">
                      {wiersz.rozegrane}
                    </td>
                    <td className="py-3 px-3 text-center text-emerald-400 font-medium">
                      {wiersz.wygrane}
                    </td>
                    <td className="py-3 px-3 text-center text-rose-400 font-medium">
                      {wiersz.przegrane}
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-amber-400">
                      {wiersz.punkty}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}