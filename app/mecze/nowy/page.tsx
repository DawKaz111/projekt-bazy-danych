// app/mecze/nowy/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';

interface TurniejOpcja {
  id_turnieju: number;
  nazwa_turnieju: string;
  status_turnieju: string;
  data_rozpoczecia: string;
  data_konca: string;
}

interface DruzynaOpcja {
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
}

export default function NowyMecz() {
  const { user } = useAuth();

  const [turnieje, setTurnieje] = useState<TurniejOpcja[]>([]);
  const [druzyny, setDruzyny] = useState<DruzynaOpcja[]>([]);
  const [ladowanieDanych, setLadowanieDanych] = useState(true);

  // Pola formularza (zgodne z tabelą Mecze w ERD)
  const [idTurnieju, setIdTurnieju] = useState<string>('');
  const [idDruzyny1, setIdDruzyny1] = useState<string>('');
  const [idDruzyny2, setIdDruzyny2] = useState<string>('');
  const [etap, setEtap] = useState('Faza grupowa');
  const [dataRozpoczecia, setDataRozpoczecia] = useState('');
  const [kodGry, setKodGry] = useState('');

  const [blad, setBlad] = useState<string | null>(null);
  const [wysylanie, setWysylanie] = useState(false);
  const [utworzoneIdMeczu, setUtworzoneIdMeczu] = useState<number | null>(null);

  useEffect(() => {
    if (user?.nazwa_roli !== 'Organizator') return;

    const pobierzDane = async () => {
      setLadowanieDanych(true);
      try {
        const [resTurnieje, resDruzyny] = await Promise.all([
          fetch(`/api/turnieje?id_organizatora=${user.id_uzytkownika}`),
          fetch('/api/druzyny'),
        ]);

        const dataTurnieje = await resTurnieje.json();
        const dataDruzyny = await resDruzyny.json();

        if (dataTurnieje.ok) {
          setTurnieje(dataTurnieje.turnieje);
          if (dataTurnieje.turnieje.length > 0) {
            setIdTurnieju(String(dataTurnieje.turnieje[0].id_turnieju));
          }
        }

        if (dataDruzyny.ok) {
          setDruzyny(dataDruzyny.druzyny);
        }
      } catch {
        setBlad('Nie udało się pobrać listy turniejów lub drużyn z bazy.');
      } finally {
        setLadowanieDanych(false);
      }
    };

    pobierzDane();
  }, [user]);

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

  // Wybrany turniej i wyliczenie dozwolonego zakresu dat (min / max dla datetime-local)
  const wybranyTurniej = turnieje.find((t) => String(t.id_turnieju) === idTurnieju);
  const minData = wybranyTurniej
    ? `${wybranyTurniej.data_rozpoczecia.slice(0, 10)}T00:00`
    : undefined;
  const maxData = wybranyTurniej
    ? `${wybranyTurniej.data_konca.slice(0, 10)}T23:59`
    : undefined;

  const generujKodLobby = () => {
    const losowyNumer = Math.floor(1000 + Math.random() * 9000);
    setKodGry(`LOBBY-${losowyNumer}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlad(null);

    if (!wybranyTurniej) {
      setBlad('Wybierz swój turniej z listy.');
      return;
    }

    if (idDruzyny1 === idDruzyny2) {
      setBlad('Wybierz dwie różne drużyny.');
      return;
    }

    const startTurnieju = new Date(`${wybranyTurniej.data_rozpoczecia.slice(0, 10)}T00:00:00`);
    const koniecTurnieju = new Date(`${wybranyTurniej.data_konca.slice(0, 10)}T23:59:59`);
    const wybranyTermin = new Date(dataRozpoczecia);

    if (wybranyTermin < startTurnieju || wybranyTermin > koniecTurnieju) {
      setBlad(
        `Termin meczu musi mieścić się w trakcie trwania wybranego turnieju (${wybranyTurniej.data_rozpoczecia.slice(0, 10)} – ${wybranyTurniej.data_konca.slice(0, 10)}).`
      );
      return;
    }

    setWysylanie(true);
    try {
      const res = await fetch('/api/mecze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_organizatora: user.id_uzytkownika,
          id_turnieju: Number(idTurnieju),
          id_druzyny_1: Number(idDruzyny1),
          id_druzyny_2: Number(idDruzyny2),
          etap,
          kod_gry: kodGry,
          data_rozpoczecia: dataRozpoczecia,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się utworzyć meczu.');
        return;
      }

      setUtworzoneIdMeczu(data.mecz.id_meczu);
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setWysylanie(false);
    }
  };

  return (
    <main className="max-w-2xl mx-auto p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg">
        <h1 className="text-2xl font-bold text-blue-400 mb-1">Utwórz nowy mecz</h1>
        <p className="text-xs text-slate-400 mb-6">
          Organizator: <strong className="text-white">{user.nick}</strong> (ID: #{user.id_uzytkownika})
        </p>

        {blad && (
          <div className="mb-4 p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
            {blad}
          </div>
        )}

        {ladowanieDanych ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Ładowanie Twoich turniejów i listy drużyn z bazy...
          </div>
        ) : turnieje.length === 0 ? (
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-6 text-center space-y-3">
            <p className="text-sm text-slate-300">
              Nie utworzyłeś jeszcze żadnego turnieju, do którego można przypisać mecz.
            </p>
            <Link
              href="/turnieje/nowy"
              className="inline-block bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded text-sm font-medium transition"
            >
              + Utwórz najpierw turniej
            </Link>
          </div>
        ) : utworzoneIdMeczu !== null ? (
          <div className="bg-emerald-950/50 border border-emerald-700/50 rounded-lg p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-emerald-400">
              Mecz został dodany do harmonogramu! (ID: #{utworzoneIdMeczu})
            </h2>
            <p className="text-sm text-slate-300">
              Turniej: <strong>{wybranyTurniej?.nazwa_turnieju}</strong> • Etap:{' '}
              <strong>{etap}</strong>
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setUtworzoneIdMeczu(null);
                  setDataRozpoczecia('');
                  setKodGry('');
                }}
                className="bg-slate-800 hover:bg-slate-700 px-4 py-2 rounded text-sm transition"
              >
                Dodaj kolejny mecz
              </button>
              <Link
                href="/"
                className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
              >
                Wróć na stronę główną
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Wybór turnieju (tylko stworzone przez zalogowanego organizatora) */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Turniej (wyłącznie Twoje turnieje)
              </label>
              <select
                required
                value={idTurnieju}
                onChange={(e) => {
                  setIdTurnieju(e.target.value);
                  setDataRozpoczecia(''); // Resetuj datę po zmianie turnieju
                }}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
              >
                {turnieje.map((t) => (
                  <option key={t.id_turnieju} value={t.id_turnieju}>
                    {t.nazwa_turnieju} ({t.data_rozpoczecia.slice(0, 10)} –{' '}
                    {t.data_konca.slice(0, 10)})
                  </option>
                ))}
              </select>
            </div>

            {/* Wybór dwóch istniejących drużyn */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Drużyna 1 (Gospodarz)</label>
                <select
                  required
                  value={idDruzyny1}
                  onChange={(e) => setIdDruzyny1(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                >
                  <option value="">-- Wybierz drużynę --</option>
                  {druzyny.map((d) => (
                    <option
                      key={d.id_druzyny}
                      value={d.id_druzyny}
                      disabled={String(d.id_druzyny) === idDruzyny2}
                    >
                      [{d.tag_druzyny}] {d.nazwa_druzyny}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Drużyna 2 (Gość)</label>
                <select
                  required
                  value={idDruzyny2}
                  onChange={(e) => setIdDruzyny2(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                >
                  <option value="">-- Wybierz drużynę --</option>
                  {druzyny.map((d) => (
                    <option
                      key={d.id_druzyny}
                      value={d.id_druzyny}
                      disabled={String(d.id_druzyny) === idDruzyny1}
                    >
                      [{d.tag_druzyny}] {d.nazwa_druzyny}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Termin meczu ograniczony ramami czasowymi wybranego turnieju */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Data i godzina rozpoczęcia meczu
              </label>
              <input
                type="datetime-local"
                required
                min={minData}
                max={maxData}
                value={dataRozpoczecia}
                onChange={(e) => setDataRozpoczecia(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
              />
              {wybranyTurniej && (
                <p className="text-xs text-blue-400 mt-1">
                  Dozwolony zakres dla tego turnieju:{' '}
                  <strong>{wybranyTurniej.data_rozpoczecia.slice(0, 10)}</strong> —{' '}
                  <strong>{wybranyTurniej.data_konca.slice(0, 10)}</strong>
                </p>
              )}
            </div>

            {/* Etap i opcjonalny kod lobby */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Etap rozgrywek</label>
                <select
                  value={etap}
                  onChange={(e) => setEtap(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                >
                  <option value="Faza grupowa">Faza grupowa</option>
                  <option value="Ćwierćfinał">Ćwierćfinał</option>
                  <option value="Półfinał">Półfinał</option>
                  <option value="Mecz o 3. miejsce">Mecz o 3. miejsce</option>
                  <option value="Wielki Finał">Wielki Finał</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Kod do lobby gry</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={kodGry}
                    onChange={(e) => setKodGry(e.target.value)}
                    placeholder="np. LOBBY-4821"
                    className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={generujKodLobby}
                    className="bg-slate-700 hover:bg-slate-600 px-3 py-2 rounded text-xs font-medium transition"
                  >
                    Generuj
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={wysylanie || druzyny.length < 2}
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