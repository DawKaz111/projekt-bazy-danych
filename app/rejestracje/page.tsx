// app/rejestracje/page.tsx
'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface TurniejItem {
  id_turnieju: number;
  id_organizatora: number;
  nazwa_turnieju: string;
  status_turnieju: string;
  data_rozpoczecia: string;
  data_konca: string | null;
}

interface RejestracjaItem {
  id_rejestracji: string;
  id_turnieju: number;
  nazwa_turnieju: string;
  status_turnieju: string;
  data_rozpoczecia: string | null;
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
  trener_nick: string;
  liczba_graczy: number;
  status_rejestracji: string;
  powod_odrzucenia: string | null;
}

export default function PanelZgloszen() {
  const { user } = useAuth();

  const [turnieje, setTurnieje] = useState<TurniejItem[]>([]);
  const [wybranyTurniejId, setWybranyTurniejId] = useState<string>('');
  const [rejestracje, setRejestracje] = useState<RejestracjaItem[]>([]);

  const [ladowanie, setLadowanie] = useState(true);
  const [przetwarzanieId, setPrzetwarzanieId] = useState<string | null>(null);
  const [odrzucaneId, setOdrzucaneId] = useState<string | null>(null);
  const [powodOdrzucenia, setPowodOdrzucenia] = useState('');
  const [blad, setBlad] = useState<string | null>(null);
  const [sukces, setSukces] = useState<string | null>(null);

  const pobierzDane = useCallback(async (pokazLadowanie = true) => {
    if (!user) return;
    if (pokazLadowanie) {
      setLadowanie(true);
      setBlad(null);
    }

    try {
      if (user.nazwa_roli === 'Trener') {
        const [resTurnieje, resRej] = await Promise.all([
          fetch('/api/turnieje', { cache: 'no-store' }),
          user.id_druzyny
            ? fetch(`/api/rejestracje?id_druzyny=${user.id_druzyny}`, {
                cache: 'no-store',
              })
            : Promise.resolve(null),
        ]);

        const dataTurnieje = await resTurnieje.json();
        if (dataTurnieje.ok) {
          const planowane = (dataTurnieje.turnieje as TurniejItem[]).filter(
            (t) => t.status_turnieju === 'Planowany'
          );
          setTurnieje(planowane);
          if (planowane.length > 0 && !wybranyTurniejId) {
            setWybranyTurniejId(String(planowane[0].id_turnieju));
          }
        }

        if (resRej) {
          const dataRej = await resRej.json();
          if (dataRej.ok) {
            setRejestracje(dataRej.rejestracje);
          }
        }
      } else if (user.nazwa_roli === 'Organizator') {
        const [resTurnieje, resRej] = await Promise.all([
          fetch(`/api/turnieje?id_organizatora=${user.id_uzytkownika}`, {
            cache: 'no-store',
          }),
          fetch(`/api/rejestracje?id_organizatora=${user.id_uzytkownika}`, {
            cache: 'no-store',
          }),
        ]);

        const dataTurnieje = await resTurnieje.json();
        const dataRej = await resRej.json();

        if (dataTurnieje.ok) {
          setTurnieje(dataTurnieje.turnieje);
        }
        if (dataRej.ok) {
          setRejestracje(dataRej.rejestracje);
        }
      }
    } catch {
      if (pokazLadowanie) {
        setBlad('Brak połączenia z serwerem backendu.');
      }
    } finally {
      if (pokazLadowanie) {
        setLadowanie(false);
      }
    }
  }, [user, wybranyTurniejId]);

  useEffect(() => {
    pobierzDane(true);
    if (!user) return;
    const intervalId = setInterval(() => {
      pobierzDane(false);
    }, 3000);
    return () => clearInterval(intervalId);
  }, [pobierzDane, user]);

  // zgłoszenie drużyny do turnieju
  const wyslijZgloszenie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !wybranyTurniejId) return;

    setBlad(null);
    setSukces(null);
    setPrzetwarzanieId('nowe');

    try {
      const res = await fetch('/api/rejestracje', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_trenera: user.id_uzytkownika,
          id_turnieju: Number(wybranyTurniejId),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się wysłać zgłoszenia.');
        return;
      }

      setSukces(
        'Zgłoszenie zostało wysłane! Oczekuje teraz na akceptację Organizatora.'
      );
      await pobierzDane();
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setPrzetwarzanieId(null);
    }
  };

  // akceptacja lub odrzucenie zgłoszenia
  const rozpatrzZgloszenie = async (
    idRejestracji: string,
    decyzja: 'Zaakceptowana' | 'Odrzucona',
    powod?: string
  ) => {
    if (!user) return;
    setBlad(null);
    setSukces(null);
    setPrzetwarzanieId(idRejestracji);

    try {
      const res = await fetch(`/api/rejestracje/${idRejestracji}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_organizatora: user.id_uzytkownika,
          status_rejestracji: decyzja,
          ...(decyzja === 'Odrzucona'
            ? { powod_odrzucenia: powod?.trim() || null }
            : {}),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się zaktualizować statusu zgłoszenia.');
        return;
      }

      setOdrzucaneId(null);
      setPowodOdrzucenia('');
      setSukces(
        decyzja === 'Zaakceptowana'
          ? `Zgłoszenie #${idRejestracji} zostało zaakceptowane — drużyna dołączyła do tabeli turnieju.`
          : `Zgłoszenie #${idRejestracji} zostało odrzucone.`
      );
      await pobierzDane();
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setPrzetwarzanieId(null);
    }
  };

  if (!user || (user.nazwa_roli !== 'Trener' && user.nazwa_roli !== 'Organizator')) {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Brak uprawnień</h1>
        <p className="text-sm text-slate-400">
          Panel zgłoszeń jest dostępny wyłącznie dla ról{' '}
          <strong className="text-white">Trener</strong> oraz{' '}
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

  // Filtr po turnieju dla Organizatora
  const widoczneRejestracjeOrganizatora =
    user.nazwa_roli === 'Organizator' && wybranyTurniejId
      ? rejestracje.filter((r) => String(r.id_turnieju) === wybranyTurniejId)
      : rejestracje;

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-blue-400 mb-1">
            {user.nazwa_roli === 'Trener'
              ? 'Zgłoszenia drużyny do turniejów'
              : 'Zarządzanie zgłoszeniami drużyn'}
          </h1>
          <p className="text-xs text-slate-400">
            Zalogowano jako: <strong className="text-white">{user.nick}</strong> (
            {user.nazwa_roli}) •{' '}
            {user.nazwa_roli === 'Trener'
              ? 'Wymaganie WF.05'
              : 'Wymagania WF.08 / WF.09'}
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

        {/* WIDOK TRENERA */}
        {user.nazwa_roli === 'Trener' && (
          <>
            {user.id_druzyny === null ? (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-6 text-center space-y-3">
                <p className="text-sm text-slate-300">
                  Aby zgłosić zespół do rozgrywek, musisz najpierw utworzyć własną drużynę.
                </p>
                <Link
                  href="/druzyny/nowy"
                  className="inline-block bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded text-sm font-medium transition"
                >
                  + Utwórz drużynę
                </Link>
              </div>
            ) : (
              <form
                onSubmit={wyslijZgloszenie}
                className="bg-slate-950/70 border border-slate-800 rounded-lg p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Zgłoś drużynę (ID: #{user.id_druzyny}) do planowanego turnieju
                </h2>

                {turnieje.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Aktualnie brak otwartych turniejów ze statusem „Planowany”.
                  </p>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-3">
                    <select
                      value={wybranyTurniejId}
                      onChange={(e) => setWybranyTurniejId(e.target.value)}
                      className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-2.5 text-sm"
                    >
                      {turnieje.map((t) => (
                        <option key={t.id_turnieju} value={t.id_turnieju}>
                          {t.nazwa_turnieju} (Start: {t.data_rozpoczecia.slice(0, 10)})
                        </option>
                      ))}
                    </select>

                    <button
                      type="submit"
                      disabled={przetwarzanieId === 'nowe'}
                      className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 px-5 py-2.5 rounded text-sm font-semibold transition shrink-0"
                    >
                      {przetwarzanieId === 'nowe'
                        ? 'Wysyłanie...'
                        : 'Wyślij zgłoszenie'}
                    </button>
                  </div>
                )}
              </form>
            )}

            {/* Historia zgłoszeń Trenera */}
            <div className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
                Historia zgłoszeń Twojej drużyny ({rejestracje.length})
              </h2>

              {ladowanie ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Wczytywanie zgłoszeń...
                </p>
              ) : rejestracje.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Twoja drużyna nie wysłała jeszcze żadnego zgłoszenia.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {rejestracje.map((r) => (
                    <div
                      key={r.id_rejestracji}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/60 border border-slate-800 p-3.5 rounded-lg"
                    >
                      <div>
                        <div className="font-semibold text-sm text-white">
                          {r.nazwa_turnieju}
                        </div>
                        <div className="text-xs text-slate-400">
                          Zgłoszenie #{r.id_rejestracji} • Status turnieju:{' '}
                          {r.status_turnieju}
                        </div>
                        {r.status_rejestracji === 'Odrzucona' && r.powod_odrzucenia && (
                          <div className="text-xs text-rose-400 mt-1">
                            Powód odrzucenia: {r.powod_odrzucenia}
                          </div>
                        )}
                      </div>

                      <span
                        className={`px-3 py-1 rounded text-xs font-bold self-start sm:self-center ${
                          r.status_rejestracji === 'Zaakceptowana'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : r.status_rejestracji === 'Odrzucona'
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {r.status_rejestracji}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* WIDOK ORGANIZATORA */}
        {user.nazwa_roli === 'Organizator' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Zgłoszenia do Twoich turniejów ({widoczneRejestracjeOrganizatora.length})
              </h2>

              <select
                value={wybranyTurniejId}
                onChange={(e) => setWybranyTurniejId(e.target.value)}
                className="sm:w-72 bg-slate-800 border border-slate-700 rounded px-3 py-2 text-xs"
              >
                <option value="">Wszystkie moje turnieje</option>
                {turnieje.map((t) => (
                  <option key={t.id_turnieju} value={t.id_turnieju}>
                    {t.nazwa_turnieju} ({t.status_turnieju})
                  </option>
                ))}
              </select>
            </div>

            {ladowanie ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Wczytywanie zgłoszeń z bazy...
              </p>
            ) : widoczneRejestracjeOrganizatora.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                Brak zgłoszeń drużyn dla wybranych rozgrywek.
              </p>
            ) : (
              <div className="space-y-3">
                {widoczneRejestracjeOrganizatora.map((r) => (
                  <div
                    key={r.id_rejestracji}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/70 border border-slate-800 p-4 rounded-lg"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/druzyny/${r.id_druzyny}`}
                          className="font-bold text-sm text-white hover:text-blue-400 transition"
                        >
                          [{r.tag_druzyny}] {r.nazwa_druzyny}
                        </Link>
                        <span className="text-xs text-slate-500">
                          • Trener: {r.trener_nick} ({r.liczba_graczy} graczy)
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Turniej: <strong className="text-slate-200">{r.nazwa_turnieju}</strong>{' '}
                        (Status: {r.status_turnieju}) • Zgłoszenie #{r.id_rejestracji}
                      </div>
                      {r.status_rejestracji === 'Odrzucona' && r.powod_odrzucenia && (
                        <div className="text-xs text-rose-400">
                          Powód odrzucenia: {r.powod_odrzucenia}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      {r.status_rejestracji === 'Oczekujaca' ? (
                        odrzucaneId === r.id_rejestracji ? (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                            <input
                              type="text"
                              value={powodOdrzucenia}
                              onChange={(e) => setPowodOdrzucenia(e.target.value)}
                              maxLength={255}
                              placeholder="Powód odrzucenia (opcjonalnie)"
                              className="bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-xs text-white placeholder-slate-400 sm:w-56"
                            />
                            <button
                              type="button"
                              disabled={przetwarzanieId === r.id_rejestracji}
                              onClick={() =>
                                rozpatrzZgloszenie(
                                  r.id_rejestracji,
                                  'Odrzucona',
                                  powodOdrzucenia
                                )
                              }
                              className="bg-rose-600 hover:bg-rose-700 disabled:bg-slate-700 px-3 py-1.5 rounded text-xs font-semibold text-white transition"
                            >
                              Potwierdź
                            </button>
                            <button
                              type="button"
                              disabled={przetwarzanieId === r.id_rejestracji}
                              onClick={() => {
                                setOdrzucaneId(null);
                                setPowodOdrzucenia('');
                              }}
                              className="bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded text-xs text-slate-300 transition"
                            >
                              Anuluj
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={przetwarzanieId === r.id_rejestracji}
                              onClick={() =>
                                rozpatrzZgloszenie(r.id_rejestracji, 'Zaakceptowana')
                              }
                              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 px-3.5 py-1.5 rounded text-xs font-semibold transition"
                            >
                              Akceptuj
                            </button>
                            <button
                              type="button"
                              disabled={przetwarzanieId === r.id_rejestracji}
                              onClick={() => {
                                setOdrzucaneId(r.id_rejestracji);
                                setPowodOdrzucenia('');
                              }}
                              className="bg-rose-600/20 hover:bg-rose-600/40 text-rose-400 border border-rose-500/30 disabled:opacity-50 px-3.5 py-1.5 rounded text-xs font-semibold transition"
                            >
                              Odrzuć
                            </button>
                          </div>
                        )
                      ) : (
                        <span
                          className={`px-3 py-1 rounded text-xs font-bold ${
                            r.status_rejestracji === 'Zaakceptowana'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {r.status_rejestracji}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}