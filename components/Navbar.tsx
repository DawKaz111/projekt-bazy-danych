// components/Navbar.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';

interface PowiadomienieZgloszenia {
  id_rejestracji: string;
  nazwa_turnieju: string;
  status_rejestracji: string;
  powod_odrzucenia: string | null;
}

export default function Navbar() {
  const { user, wyloguj } = useAuth();
  const [powiadomienia, setPowiadomienia] = useState<PowiadomienieZgloszenia[]>([]);

  // WNF.06: Powiadomienia dla Trenera o zmianie statusu zgłoszenia (<= 5s)
  useEffect(() => {
    if (user?.nazwa_roli !== 'Trener' || !user.id_druzyny) {
      setPowiadomienia([]);
      return;
    }

    let aktywny = true;
    const storageKey = `turniejkowo_statusy_zgloszen_${user.id_uzytkownika}`;

    const sprawdzZmianyStatusu = async () => {
      try {
        const res = await fetch(
          `/api/rejestracje?id_druzyny=${user.id_druzyny}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (!aktywny || !res.ok || !data.ok || !Array.isArray(data.rejestracje)) {
          return;
        }

        const aktualne: Record<string, string> = {};
        for (const r of data.rejestracje) {
          aktualne[r.id_rejestracji] = r.status_rejestracji;
        }

        const zapisaneRaw = localStorage.getItem(storageKey);
        if (!zapisaneRaw) {
          localStorage.setItem(storageKey, JSON.stringify(aktualne));
          return;
        }

        const poprzednie = JSON.parse(zapisaneRaw) as Record<string, string>;
        const nowePowiadomienia: PowiadomienieZgloszenia[] = [];

        for (const r of data.rejestracje) {
          const staryStatus = poprzednie[r.id_rejestracji];
          if (
            staryStatus &&
            staryStatus !== r.status_rejestracji &&
            (r.status_rejestracji === 'Zaakceptowana' ||
              r.status_rejestracji === 'Odrzucona')
          ) {
            nowePowiadomienia.push({
              id_rejestracji: r.id_rejestracji,
              nazwa_turnieju: r.nazwa_turnieju,
              status_rejestracji: r.status_rejestracji,
              powod_odrzucenia: r.powod_odrzucenia ?? null,
            });
          }
        }

        localStorage.setItem(storageKey, JSON.stringify(aktualne));

        if (nowePowiadomienia.length > 0) {
          setPowiadomienia((prev) => [...nowePowiadomienia, ...prev]);
        }
      } catch {
        // ciche pominięcie błędu sieciowego w tle
      }
    };

    sprawdzZmianyStatusu();
    const intervalId = setInterval(sprawdzZmianyStatusu, 3000);

    return () => {
      aktywny = false;
      clearInterval(intervalId);
    };
  }, [user?.id_uzytkownika, user?.nazwa_roli, user?.id_druzyny]);

  const zamknijPowiadomienie = (idRejestracji: string) => {
    setPowiadomienia((prev) =>
      prev.filter((p) => p.id_rejestracji !== idRejestracji)
    );
  };

  return (
    <>
    <nav className="bg-slate-900 border-b border-slate-800 px-6 py-4 text-white">
      <div className="max-w-5xl mx-auto flex justify-between items-center">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-bold text-blue-400 tracking-wide">
            TURNIEJKOWO
          </Link>
          {user?.nazwa_roli === 'Organizator' && (
            <>
              <Link
                href="/turnieje/nowy"
                className="text-sm text-slate-300 hover:text-white"
              >
                Utwórz turniej
              </Link>
              <Link
                href="/mecze/nowy"
                className="text-sm text-slate-300 hover:text-white"
              >
                Utwórz mecz
              </Link>
              <Link
                href="/turnieje/nagrody"
                className="text-sm text-slate-300 hover:text-white"
              >
                Edytuj nagrody
              </Link>
            </>
          )}
          {user?.nazwa_roli === 'Trener' && (
            user.id_druzyny === null ? (
              <Link
                href="/druzyny/nowy"
                className="text-sm text-slate-300 hover:text-white"
              >
                Utwórz drużynę
              </Link>
            ) : (
              <Link
                href={`/druzyny/${user.id_druzyny}`}
                className="text-sm text-slate-300 hover:text-white"
              >
                Moja drużyna
              </Link>
            )
          )}
          {(user?.nazwa_roli === 'Trener' || user?.nazwa_roli === 'Organizator') && (
            <Link
              href="/rejestracje"
              className="text-sm text-slate-300 hover:text-white"
            >
              Zgłoszenia
            </Link>
          )}
        </div>

        <div>
          {user ? (
            <div className="flex items-center gap-4">
              <div className="text-right text-xs">
                <p className="font-semibold text-white">{user.nick}</p>
                <p className="text-emerald-400">
                  {user.nazwa_roli} {user.id_druzyny ? `(Drużyna #${user.id_druzyny})` : ''}
                </p>
              </div>
              <button
                onClick={wyloguj}
                className="bg-rose-600 hover:bg-rose-700 text-xs px-3 py-2 rounded font-medium transition"
              >
                Wyloguj
              </button>
            </div>
          ) : (
            <Link
              href="/logowanie"
              className="bg-blue-600 hover:bg-blue-700 text-sm px-4 py-2 rounded font-medium transition"
            >
              Zaloguj / Rejestracja
            </Link>
          )}
        </div>
      </div>
    </nav>

    {powiadomienia.length > 0 && (
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full px-4 sm:px-0">
        {powiadomienia.map((p) => {
          const zaakceptowane = p.status_rejestracji === 'Zaakceptowana';
          return (
            <div
              key={`${p.id_rejestracji}-${p.status_rejestracji}`}
              className={`rounded-xl border p-4 shadow-xl backdrop-blur bg-slate-900/95 ${
                zaakceptowane
                  ? 'border-emerald-500/50'
                  : 'border-rose-500/50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p
                    className={`text-xs font-bold uppercase tracking-wider ${
                      zaakceptowane ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {zaakceptowane
                      ? 'Zgłoszenie zaakceptowane'
                      : 'Zgłoszenie odrzucone'}
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {p.nazwa_turnieju}
                  </p>
                  {!zaakceptowane && p.powod_odrzucenia && (
                    <p className="text-xs text-rose-300">
                      Powód: {p.powod_odrzucenia}
                    </p>
                  )}
                  <Link
                    href="/rejestracje"
                    onClick={() => zamknijPowiadomienie(p.id_rejestracji)}
                    className="inline-block text-xs text-blue-400 hover:text-blue-300 pt-1"
                  >
                    Przejdź do zgłoszeń →
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={() => zamknijPowiadomienie(p.id_rejestracji)}
                  aria-label="Zamknij powiadomienie"
                  className="text-slate-400 hover:text-white text-sm leading-none px-1"
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>
    )}
    </>
  );
}