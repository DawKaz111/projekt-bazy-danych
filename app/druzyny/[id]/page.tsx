// app/druzyny/[id]/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface DruzynaDane {
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
  logo_url: string | null;
  data_utworzenia: string;
}

interface TrenerDane {
  id_uzytkownika: number;
  nick: string;
  imie: string;
  nazwisko: string;
}

interface StatystykiDruzyny {
  rozegrane_mecze: number;
  wygrane_mecze: number;
  przegrane_mecze: number;
  winrate_procent: number;
  laczne_zabojstwa: number;
  laczne_zgony: number;
  laczne_asysty: number;
}

interface GraczSkladu {
  id_uzytkownika: number;
  nick: string;
  imie: string;
  nazwisko: string;
  rola: string;
  rozegrane_mecze_kda: number;
  suma_zabojstw: number;
  suma_zgonow: number;
  suma_asyst: number;
  srednie_zabojstwa: number;
  srednie_zgony: number;
  srednie_asysty: number;
  wspolczynnik_kda: number;
}

interface MeczHistorii {
  id_meczu: number;
  id_turnieju: number;
  nazwa_turnieju: string;
  etap: string;
  data_rozpoczecia: string;
  status_meczu: string;
  przeciwnik: {
    id_druzyny: number;
    nazwa_druzyny: string;
    tag_druzyny: string;
  };
  rezultat: 'Wygrana' | 'Przegrana' | 'W trakcie' | 'Oczekuje';
}

export default function ProfilDruzyny() {
  const params = useParams();
  const idDruzyny = params?.id as string;

  const [druzyna, setDruzyna] = useState<DruzynaDane | null>(null);
  const [trener, setTrener] = useState<TrenerDane | null>(null);
  const [statystyki, setStatystyki] = useState<StatystykiDruzyny | null>(null);
  const [sklad, setSklad] = useState<GraczSkladu[]>([]);
  const [historia, setHistoria] = useState<MeczHistorii[]>([]);

  const [ladowanie, setLadowanie] = useState(true);
  const [blad, setBlad] = useState<string | null>(null);
  const [bladLogo, setBladLogo] = useState(false);

  const { user } = useAuth();

  useEffect(() => {
    if (!idDruzyny) return;

    const pobierzProfilDruzyny = async () => {
      setLadowanie(true);
      setBlad(null);
      setBladLogo(false);

      try {
        const res = await fetch(`/api/druzyny/${idDruzyny}`);
        const data = await res.json();

        if (!res.ok || !data.ok) {
          setBlad(data.error || 'Nie udało się wczytać profilu drużyny.');
          return;
        }

        setDruzyna(data.druzyna);
        setTrener(data.trener);
        setStatystyki(data.statystyki_druzyny);
        setSklad(data.sklad ?? []);
        setHistoria(data.historia_meczow ?? []);
      } catch {
        setBlad('Brak połączenia z serwerem backendu.');
      } finally {
        setLadowanie(false);
      }
    };

    pobierzProfilDruzyny();
  }, [idDruzyny]);

  if (ladowanie) {
    return (
      <main className="max-w-5xl mx-auto p-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center text-sm text-slate-400">
          Wczytywanie profilu drużyny z bazy danych...
        </div>
      </main>
    );
  }

  if (blad || !druzyna || !statystyki) {
    return (
      <main className="max-w-xl mx-auto mt-12 p-6 bg-slate-900 border border-slate-800 rounded-xl text-center space-y-4">
        <h1 className="text-xl font-bold text-rose-400">Błąd wczytywania drużyny</h1>
        <p className="text-sm text-slate-400">{blad || 'Nie znaleziono drużyny.'}</p>
        <Link
          href="/"
          className="inline-block bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
        >
          Wróć na stronę główną
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-5xl mx-auto p-6 space-y-8">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <Link href="/" className="hover:text-white transition">
          ← Powrót do strony głównej
        </Link>
        <span>Drużyna #{druzyna.id_druzyny}</span>
      </div>

      {/* Nagłówek drużyny + kluczowe statystyki (WF.14) */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-xl font-black text-blue-400 shrink-0 overflow-hidden">
              {druzyna.logo_url && !bladLogo ? (
                <img
                  src={druzyna.logo_url}
                  alt={`Logo drużyny ${druzyna.nazwa_druzyny}`}
                  className="w-full h-full object-cover"
                  onError={() => setBladLogo(true)}
                />
              ) : (
                druzyna.tag_druzyny
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-white">
                  {druzyna.nazwa_druzyny}
                </h1>
                <span className="text-xs font-bold bg-slate-800 text-blue-400 px-2.5 py-0.5 rounded">
                  [{druzyna.tag_druzyny}]
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-1 space-x-3">
                <span>
                  Trener:{' '}
                  <strong className="text-slate-200">
                    {trener ? `${trener.nick} (${trener.imie} ${trener.nazwisko})` : 'Brak'}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Utworzono:{' '}
                  <strong className="text-slate-200">
                    {new Date(druzyna.data_utworzenia).toLocaleDateString('pl-PL')}
                  </strong>
                </span>
              </div>
            </div>
          </div>
          {user?.nazwa_roli === 'Trener' && user.id_druzyny === druzyna.id_druzyny && (
            <Link
              href={`/druzyny/${druzyna.id_druzyny}/edytuj`}
              className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg text-xs font-semibold text-white transition self-start sm:self-center shrink-0"
            >
              Edytuj drużynę i skład
            </Link>
          )}
        </div>

        {/* Kafelki podsumowujące Winrate % oraz K/D/A zespołu */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400 uppercase">Winrate (WF.14)</div>
            <div className="text-2xl font-black text-amber-400 mt-1">
              {statystyki.winrate_procent}%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {statystyki.wygrane_mecze}W / {statystyki.przegrane_mecze}P
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400 uppercase">Rozegrane mecze</div>
            <div className="text-2xl font-black text-white mt-1">
              {statystyki.rozegrane_mecze}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Zakończone spotkania</div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400 uppercase">Łączne K / D / A</div>
            <div className="text-xl font-extrabold mt-1">
              <span className="text-emerald-400">{statystyki.laczne_zabojstwa}</span>
              <span className="text-slate-500"> / </span>
              <span className="text-rose-400">{statystyki.laczne_zgony}</span>
              <span className="text-slate-500"> / </span>
              <span className="text-amber-400">{statystyki.laczne_asysty}</span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Suma całego składu</div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400 uppercase">Liczba graczy</div>
            <div className="text-2xl font-black text-blue-400 mt-1">
              {sklad.length}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Aktywni zawodnicy</div>
          </div>
        </div>
      </section>

      {/* Skład drużyny i zagregowane statystyki K/D/A (Zapytanie 2) */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-4">
        <div>
          <h2 className="text-lg font-bold text-white">
            Skład drużyny i statystyki zawodników
          </h2>
          <p className="text-xs text-slate-400">
            Zsumowane oraz średnie wyniki K/D/A ze wszystkich rozegranych meczów
          </p>
        </div>

        {sklad.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">
            Brak przypisanych zawodników w składzie tej drużyny.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="py-3 px-3">Zawodnik</th>
                  <th className="py-3 px-3 text-center">Mecze</th>
                  <th className="py-3 px-3 text-center">Zabójstwa (Śr.)</th>
                  <th className="py-3 px-3 text-center">Zgony (Śr.)</th>
                  <th className="py-3 px-3 text-center">Asysty (Śr.)</th>
                  <th className="py-3 px-3 text-right">KDA Ratio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sklad.map((gracz) => (
                  <tr
                    key={gracz.id_uzytkownika}
                    className="hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3 px-3">
                      <div className="font-semibold text-white">{gracz.nick}</div>
                      <div className="text-xs text-slate-400">
                        {gracz.imie} {gracz.nazwisko}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center text-slate-300">
                      {gracz.rozegrane_mecze_kda}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="font-bold text-emerald-400">
                        {gracz.suma_zabojstw}
                      </span>{' '}
                      <span className="text-xs text-slate-500">
                        ({gracz.srednie_zabojstwa})
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="font-bold text-rose-400">
                        {gracz.suma_zgonow}
                      </span>{' '}
                      <span className="text-xs text-slate-500">
                        ({gracz.srednie_zgony})
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="font-bold text-amber-400">
                        {gracz.suma_asyst}
                      </span>{' '}
                      <span className="text-xs text-slate-500">
                        ({gracz.srednie_asysty})
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-blue-400">
                      {gracz.wspolczynnik_kda.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Historia spotkań drużyny */}
      <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg space-y-4">
        <div>
          <h2 className="text-lg font-bold text-white">Historia i terminarz meczów</h2>
          <p className="text-xs text-slate-400">
            Wszystkie spotkania turniejowe z udziałem drużyny [{druzyna.tag_druzyny}]
          </p>
        </div>

        {historia.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">
            Ta drużyna nie rozegrała jeszcze żadnego meczu.
          </div>
        ) : (
          <div className="space-y-2.5">
            {historia.map((m) => (
              <Link
                key={m.id_meczu}
                href={`/mecze/${m.id_meczu}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 px-4 py-3 rounded-lg transition"
              >
                <div>
                  <div className="text-sm font-semibold text-white">
                    vs [{m.przeciwnik.tag_druzyny}] {m.przeciwnik.nazwa_druzyny}
                  </div>
                  <div className="text-xs text-slate-400">
                    {m.nazwa_turnieju} • {m.etap} •{' '}
                    {new Date(m.data_rozpoczecia).toLocaleString('pl-PL', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`px-2.5 py-1 rounded text-xs font-bold ${
                      m.rezultat === 'Wygrana'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : m.rezultat === 'Przegrana'
                        ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        : m.rezultat === 'W trakcie'
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {m.rezultat}
                  </span>
                  <span className="text-xs text-blue-400">Szczegóły →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}