// app/mecze/nowy/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface TurniejOpcja {
  id_turnieju: number;
  nazwa_turnieju: string;
  status_turnieju: string;
  data_rozpoczecia: string;
  data_konca: string | null;
}

interface DruzynaOpcja {
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
}

export default function NowyMecz() {
  const { user } = useAuth();

  const [turnieje, setTurnieje] = useState<TurniejOpcja[]>([]);
  const [wybranyTurniejId, setWybranyTurniejId] = useState<string>('');

  const [zaakceptowaneDruzyny, setZaakceptowaneDruzyny] = useState<DruzynaOpcja[]>([]);
  const [ladowanieDruzyn, setLadowanieDruzyn] = useState(false);

  const [idDruzyny1, setIdDruzyny1] = useState<string>('');
  const [idDruzyny2, setIdDruzyny2] = useState<string>('');
  const [etap, setEtap] = useState('Faza grupowa');
  const [kodGry, setKodGry] = useState('');
  const [dataRozpoczecia, setDataRozpoczecia] = useState('');

  const [blad, setBlad] = useState<string | null>(null);
  const [wysylanie, setWysylanie] = useState(false);
  const [utworzonyMeczId, setUtworzonyMeczId] = useState<number | null>(null);

  // 1. Pobranie aktywnych/planowanych turniejów zalogowanego Organizatora
  useEffect(() => {
    if (user?.nazwa_roli !== 'Organizator') return;

    const pobierzTurnieje = async () => {
      try {
        const res = await fetch(
          `/api/turnieje?id_organizatora=${user.id_uzytkownika}`
        );
        const data = await res.json();

        if (data.ok && Array.isArray(data.turnieje)) {
          const otwarte = (data.turnieje as TurniejOpcja[]).filter(
            (t) => t.status_turnieju !== 'Zakonczony'
          );
          setTurnieje(otwarte);
          if (otwarte.length > 0) {
            setWybranyTurniejId(String(otwarte[0].id_turnieju));
          }
        }
      } catch {
        setBlad('Nie udało się pobrać listy Twoich turniejów.');
      }
    };

    pobierzTurnieje();
  }, [user]);

  // 2. Pobranie wyłącznie zaakceptowanych drużyn po zmianie wybranego turnieju
  useEffect(() => {
    if (!wybranyTurniejId) {
      setZaakceptowaneDruzyny([]);
      setIdDruzyny1('');
      setIdDruzyny2('');
      return;
    }

    const pobierzZaakceptowaneDruzyny = async () => {
      setLadowanieDruzyn(true);
      setBlad(null);
      try {
        const res = await fetch(
          `/api/druzyny?id_turnieju=${wybranyTurniejId}`
        );
        const data = await res.json();

        if (data.ok && Array.isArray(data.druzyny)) {
          setZaakceptowaneDruzyny(data.druzyny);
          setIdDruzyny1(
            data.druzyny[0] ? String(data.druzyny[0].id_druzyny) : ''
          );
          setIdDruzyny2(
            data.druzyny[1] ? String(data.druzyny[1].id_druzyny) : ''
          );
        } else {
          setZaakceptowaneDruzyny([]);
          setIdDruzyny1('');
          setIdDruzyny2('');
        }
      } catch {
        setBlad('Błąd podczas pobierania drużyn przypisanych do turnieju.');
      } finally {
        setLadowanieDruzyn(false);
      }
    };

    pobierzZaakceptowaneDruzyny();
  }, [wybranyTurniejId]);

  if (user?.nazwa_roli !== 'Organizator') {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Brak uprawnień</h1>
        <p className="text-sm text-slate-400">
          Tworzenie meczów jest dostępne wyłącznie dla użytkowników z rolą{' '}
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

  const zmienDruzyne1 = (noweId: string) => {
    setIdDruzyny1(noweId);
    if (noweId === idDruzyny2) {
      const innaDruzyna = zaakceptowaneDruzyny.find(
        (d) => String(d.id_druzyny) !== noweId
      );
      setIdDruzyny2(innaDruzyna ? String(innaDruzyna.id_druzyny) : '');
    }
  };

  const zmienDruzyne2 = (noweId: string) => {
    setIdDruzyny2(noweId);
    if (noweId === idDruzyny1) {
      const innaDruzyna = zaakceptowaneDruzyny.find(
        (d) => String(d.id_druzyny) !== noweId
      );
      setIdDruzyny1(innaDruzyna ? String(innaDruzyna.id_druzyny) : '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlad(null);

    if (idDruzyny1 === idDruzyny2) {
      setBlad('Drużyna 1 i Drużyna 2 muszą być dwoma różnymi zespołami.');
      return;
    }

    setWysylanie(true);
    try {
      const res = await fetch('/api/mecze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_organizatora: user.id_uzytkownika,
          id_turnieju: Number(wybranyTurniejId),
          id_druzyny_1: Number(idDruzyny1),
          id_druzyny_2: Number(idDruzyny2),
          etap,
          kod_gry: kodGry.trim() || null,
          data_rozpoczecia: new Date(dataRozpoczecia).toISOString(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się zaplanować meczu.');
        return;
      }

      setUtworzonyMeczId(data.mecz.id_meczu);
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setWysylanie(false);
    }
  };

  const zaMaloDruzyn = !ladowanieDruzyn && zaakceptowaneDruzyny.length < 2;

  return (
    <main className="max-w-2xl mx-auto p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg">
        <h1 className="text-2xl font-bold text-blue-400 mb-1">
          Zaplanuj nowy mecz
        </h1>
        <p className="text-xs text-slate-400 mb-6">
          Organizator: <strong className="text-white">{user.nick}</strong> •
          Wybór wyłącznie spośród zaakceptowanych uczestników turnieju
        </p>

        {blad && (
          <div className="mb-4 p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
            {blad}
          </div>
        )}

        {utworzonyMeczId !== null ? (
          <div className="bg-emerald-950/50 border border-emerald-700/50 rounded-lg p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-emerald-400">
              Mecz #{utworzonyMeczId} został zaplanowany!
            </h2>
            <div className="flex justify-center gap-3 pt-2">
              <Link
                href={`/mecze/${utworzonyMeczId}`}
                className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
              >
                Przejdź do karty meczu
              </Link>
              <button
                type="button"
                onClick={() => {
                  setUtworzonyMeczId(null);
                  setKodGry('');
                }}
                className="bg-slate-800 hover:bg-slate-700 px-4 py-2 rounded text-sm transition"
              >
                Zaplanuj kolejny mecz
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Wybór turnieju */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Turniej (tylko Twoje aktywne/planowane rozgrywki)
              </label>
              <select
                required
                value={wybranyTurniejId}
                onChange={(e) => setWybranyTurniejId(e.target.value)}
                disabled={turnieje.length === 0}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
              >
                {turnieje.length === 0 ? (
                  <option value="">Brak dostępnych turniejów</option>
                ) : (
                  turnieje.map((t) => (
                    <option key={t.id_turnieju} value={t.id_turnieju}>
                      {t.nazwa_turnieju} ({t.status_turnieju})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Komunikat, gdy zaakceptowano mniej niż 2 drużyny */}
            {wybranyTurniejId && zaMaloDruzyn && (
              <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-300 text-xs space-y-2">
                <p>
                  W wybranym turnieju zaakceptowano dotychczas{' '}
                  <strong>{zaakceptowaneDruzyny.length}</strong>{' '}
                  {zaakceptowaneDruzyny.length === 1 ? 'drużynę' : 'drużyn'}. Do
                  utworzenia meczu potrzebne są minimum <strong>2</strong>{' '}
                  zaakceptowane zespoły.
                </p>
                <Link
                  href="/rejestracje"
                  className="inline-block font-semibold underline hover:text-amber-200"
                >
                  Przejdź do panelu Zgłoszenia, aby zaakceptować drużyny →
                </Link>
              </div>
            )}

            {/* Wybór drużyn */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Drużyna 1 (zaakceptowana)
                </label>
                <select
                  required
                  value={idDruzyny1}
                  onChange={(e) => zmienDruzyne1(e.target.value)}
                  disabled={ladowanieDruzyn || zaMaloDruzyn}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm disabled:opacity-50"
                >
                  {zaakceptowaneDruzyny.map((d) => (
                    <option
                      key={d.id_druzyny}
                      value={d.id_druzyny}
                      disabled={String(d.id_druzyny) === idDruzyny2}
                    >
                      [{d.tag_druzyny}] {d.nazwa_druzyny}
                      {String(d.id_druzyny) === idDruzyny2
                        ? ' (wybrana jako Drużyna 2)'
                        : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Drużyna 2 (zaakceptowana)
                </label>
                <select
                  required
                  value={idDruzyny2}
                  onChange={(e) => zmienDruzyne2(e.target.value)}
                  disabled={ladowanieDruzyn || zaMaloDruzyn}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm disabled:opacity-50"
                >
                  {zaakceptowaneDruzyny.map((d) => (
                    <option
                      key={d.id_druzyny}
                      value={d.id_druzyny}
                      disabled={String(d.id_druzyny) === idDruzyny1}
                    >
                      [{d.tag_druzyny}] {d.nazwa_druzyny}
                      {String(d.id_druzyny) === idDruzyny1
                        ? ' (wybrana jako Drużyna 1)'
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Etap i data rozpoczęcia */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Etap rozgrywek
                </label>
                <select
                  value={etap}
                  onChange={(e) => setEtap(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                >
                  <option value="Faza grupowa">Faza grupowa</option>
                  <option value="Ćwierćfinał">Ćwierćfinał</option>
                  <option value="Półfinał">Półfinał</option>
                  <option value="Wielki Finał">Wielki Finał</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Data i godzina rozpoczęcia
                </label>
                <input
                  type="datetime-local"
                  required
                  value={dataRozpoczecia}
                  onChange={(e) => setDataRozpoczecia(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Kod lobby */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Kod do lobby gry (widoczny na 15 min przed meczem)
              </label>
              <input
                type="text"
                value={kodGry}
                onChange={(e) => setKodGry(e.target.value)}
                placeholder="np. LOBBY-9421"
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={wysylanie || zaMaloDruzyn || turnieje.length === 0}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 py-3 rounded font-semibold text-sm transition"
            >
              {wysylanie ? 'Zapisywanie meczu...' : 'Utwórz mecz'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}