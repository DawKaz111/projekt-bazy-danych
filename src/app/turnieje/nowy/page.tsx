// app/turnieje/nowy/page.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';

interface NagrodaERD {
  pozycja: number;
  nazwa: string;
  id_wygranej_druzyny: number | null;
}

export default function NowyTurniej() {
  const { user } = useAuth();

  // Tabela: Turnieje
  const [nazwaTurnieju, setNazwaTurnieju] = useState('');
  const [dataRozpoczecia, setDataRozpoczecia] = useState('');
  const [dataKonca, setDataKonca] = useState('');

  // Tabela: Ustawienia
  const [formatRozgrywek, setFormatRozgrywek] = useState('BO3');
  const [mapa, setMapa] = useState('Summoner’s Rift');
  const [liczbaDruzyn, setLiczbaDruzyn] = useState(8);

  // Tabela: Nagrody
  const [nagrody, setNagrody] = useState<NagrodaERD[]>([
    { pozycja: 1, nazwa: '5 000 PLN + Puchar Mistrzów', id_wygranej_druzyny: null },
    { pozycja: 2, nazwa: '2 500 PLN + Srebrny medal', id_wygranej_druzyny: null },
    { pozycja: 3, nazwa: '1 000 PLN + Brązowy medal', id_wygranej_druzyny: null },
  ]);

  const [blad, setBlad] = useState<string | null>(null);
  const [ladowanie, setLadowanie] = useState(false);
  const [utworzoneIdTurnieju, setUtworzoneIdTurnieju] = useState<number | null>(null);

  if (user?.nazwa_roli !== 'Organizator') {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Brak uprawnień</h1>
        <p className="text-sm text-slate-400">
          Tworzenie nowych turniejów jest dostępne wyłącznie dla użytkowników z rolą{' '}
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

  const zmienNazweNagrody = (index: number, nowaNazwa: string) => {
    const kopia = [...nagrody];
    kopia[index] = { ...kopia[index], nazwa: nowaNazwa };
    setNagrody(kopia);
  };

  const dodajNagrode = () => {
    setNagrody([
      ...nagrody,
      {
        pozycja: nagrody.length + 1,
        nazwa: '',
        id_wygranej_druzyny: null,
      },
    ]);
  };

  const usunNagrode = (index: number) => {
    if (nagrody.length <= 2) return;
    const przefiltrowane = nagrody
      .filter((_, i) => i !== index)
      .map((n, i) => ({ ...n, pozycja: i + 1 }));
    setNagrody(przefiltrowane);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlad(null);

    if (new Date(dataKonca) < new Date(dataRozpoczecia)) {
      setBlad('Data zakończenia turnieju nie może być wcześniejsza niż data rozpoczęcia.');
      return;
    }

    const payload = {
      turniej: {
        id_organizatora: user.id_uzytkownika,
        nazwa_turnieju: nazwaTurnieju.trim(),
        status_turnieju: 'Planowany',
        data_rozpoczecia: dataRozpoczecia,
        data_konca: dataKonca,
      },
      ustawienia: {
        format_rozgrywek: formatRozgrywek,
        mapa: mapa.trim(),
        liczba_druzyn: liczbaDruzyn,
      },
      nagrody: nagrody.map((n) => ({
        pozycja: n.pozycja,
        nazwa: n.nazwa.trim(),
        id_wygranej_druzyny: null,
      })),
    };

    setLadowanie(true);
    try {
      const res = await fetch('/api/turnieje', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setBlad(data.error || 'Nie udało się utworzyć turnieju w bazie danych.');
        return;
      }

      setUtworzoneIdTurnieju(data.turniej.id_turnieju);
    } catch {
      setBlad('Brak połączenia z serwerem backendu.');
    } finally {
      setLadowanie(false);
    }
  };

  return (
    <main className="max-w-3xl mx-auto p-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg">
        <h1 className="text-2xl font-bold text-blue-400 mb-1">Utwórz nowy turniej</h1>
        <p className="text-xs text-slate-400 mb-6">
          Zapis transakcyjny do tabel: <span className="text-slate-300">Ustawienia</span>,{' '}
          <span className="text-slate-300">Turnieje</span> oraz{' '}
          <span className="text-slate-300">Nagrody</span>
        </p>

        {blad && (
          <div className="mb-4 p-3 rounded bg-rose-500/10 border border-rose-500/40 text-rose-400 text-xs">
            {blad}
          </div>
        )}

        {utworzoneIdTurnieju !== null ? (
          <div className="bg-emerald-950/50 border border-emerald-700/50 rounded-lg p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-emerald-400">
              Turniej „{nazwaTurnieju}” został zapisany w bazie! (ID: #{utworzoneIdTurnieju})
            </h2>
            <p className="text-sm text-slate-300">
              Status: <strong>Planowany</strong> • Format: <strong>{formatRozgrywek}</strong> • Drużyn:{' '}
              <strong>{liczbaDruzyn}</strong> • Mapa: <strong>{mapa}</strong>
            </p>
            <div className="text-xs text-slate-400">
              Czas trwania: {dataRozpoczecia} — {dataKonca}
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setUtworzoneIdTurnieju(null);
                  setNazwaTurnieju('');
                }}
                className="bg-slate-800 hover:bg-slate-700 px-4 py-2 rounded text-sm transition"
              >
                Dodaj kolejny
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
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Sekcja 1: Tabela Turnieje */}
            <div className="space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
                1. Dane turnieju (tabela Turnieje)
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    ID Organizatora (z konta)
                  </label>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={`#${user.id_uzytkownika} (${user.nick})`}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-sm text-slate-400 cursor-not-allowed select-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Nazwa turnieju</label>
                  <input
                    type="text"
                    required
                    value={nazwaTurnieju}
                    onChange={(e) => setNazwaTurnieju(e.target.value)}
                    placeholder="np. Mistrzostwa Polski 2026"
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Data rozpoczęcia</label>
                  <input
                    type="date"
                    required
                    value={dataRozpoczecia}
                    onChange={(e) => setDataRozpoczecia(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Data końca</label>
                  <input
                    type="date"
                    required
                    value={dataKonca}
                    onChange={(e) => setDataKonca(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Sekcja 2: Tabela Ustawienia */}
            <div className="space-y-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300 border-b border-slate-800 pb-2">
                2. Ustawienia rozgrywek (tabela Ustawienia)
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Format rozgrywek</label>
                  <select
                    value={formatRozgrywek}
                    onChange={(e) => setFormatRozgrywek(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  >
                    <option value="BO1">BO1 (do 1 wygranej)</option>
                    <option value="BO3">BO3 (do 2 wygranych)</option>
                    <option value="BO5">BO5 (do 3 wygranych)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Mapa</label>
                  <input
                    type="text"
                    required
                    value={mapa}
                    onChange={(e) => setMapa(e.target.value)}
                    placeholder="np. Summoner's Rift"
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Liczba drużyn</label>
                  <select
                    value={liczbaDruzyn}
                    onChange={(e) => setLiczbaDruzyn(Number(e.target.value))}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  >
                    <option value={4}>4 drużyny</option>
                    <option value={8}>8 drużyn</option>
                    <option value={16}>16 drużyn</option>
                    <option value={32}>32 drużyny</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Sekcja 3: Tabela Nagrody */}
            <div className="space-y-3">
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  3. Pula nagród (tabela Nagrody)
                </h2>
                <button
                  type="button"
                  onClick={dodajNagrode}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-blue-400 px-3 py-1 rounded transition"
                >
                  + Dodaj pozycję
                </button>
              </div>

              {nagrody.map((nagroda, index) => (
                <div key={nagroda.pozycja} className="flex gap-3 items-center">
                  <span className="w-24 text-xs font-bold text-amber-400 shrink-0">
                    Pozycja #{nagroda.pozycja}
                  </span>
                  <input
                    type="text"
                    required
                    value={nagroda.nazwa}
                    onChange={(e) => zmienNazweNagrody(index, e.target.value)}
                    placeholder="Nazwa nagrody, np. 10 000 PLN + Puchar"
                    className="flex-1 bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm"
                  />
                  {nagrody.length > 2 && (
                    <button
                      type="button"
                      onClick={() => usunNagrode(index)}
                      className="text-xs text-rose-400 hover:text-rose-300 px-2 py-1"
                      title="Usuń nagrodę"
                    >
                      Usuń
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={ladowanie}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 py-3 rounded font-semibold text-sm transition"
            >
              {ladowanie ? 'Zapisywanie transakcji...' : 'Zapisz i opublikuj turniej'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}