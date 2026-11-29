// app/api/mecze/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type StatystykaRawRow = {
  id_uzytkownika: number;
  nick: string;
  id_druzyny: number | null;
  nazwa_druzyny: string | null;
  tag_druzyny: string | null;
  zabojstwa: number | bigint;
  zgony: number | bigint;
  asysty: number | bigint;
  suma_zabojstw_druzyny: number | bigint | string | null;
  suma_zgonow_druzyny: number | bigint | string | null;
  suma_asyst_druzyny: number | bigint | string | null;
};

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idMeczu = Number(id);

    if (!Number.isInteger(idMeczu) || idMeczu <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nieprawidłowe ID meczu" },
        { status: 400 }
      );
    }

    // 1. Automatyczna synchronizacja statusu: jeśli godzina startu minęła -> 'W trakcie'
    await prisma.mecze.updateMany({
      where: {
        id_meczu: idMeczu,
        status_meczu: "Planowany",
        id_zwyciezcy: null,
        data_rozpoczecia: {
          lte: new Date(),
        },
      },
      data: {
        status_meczu: "W trakcie",
      },
    });

    // 2. Pobranie głównych danych meczu z tabeli Mecze
    const mecz = await prisma.mecze.findUnique({
      where: { id_meczu: idMeczu },
      select: {
        id_meczu: true,
        id_turnieju: true,
        id_druzyny_1: true,
        id_druzyny_2: true,
        id_zwyciezcy: true,
        etap: true,
        kod_gry: true,
        data_rozpoczecia: true,
        status_meczu: true,
      },
    });

    if (!mecz) {
      return NextResponse.json(
        { ok: false, error: `Mecz o ID ${idMeczu} nie istnieje` },
        { status: 404 }
      );
    }

    // 3. Pobranie danych obu drużyn oraz turnieju i jego ustawień
    const [druzyny, turniej] = await Promise.all([
      prisma.druzyny.findMany({
        where: {
          id_druzyny: { in: [mecz.id_druzyny_1, mecz.id_druzyny_2] },
        },
        select: {
          id_druzyny: true,
          nazwa_druzyny: true,
          tag_druzyny: true,
          logo_url: true,
        },
      }),
      prisma.turnieje.findUnique({
        where: { id_turnieju: mecz.id_turnieju },
        select: {
          id_turnieju: true,
          id_organizatora: true,
          nazwa_turnieju: true,
          status_turnieju: true,
          id_ustawien: true,
        },
      }),
    ]);

    const ustawienia = turniej
      ? await prisma.ustawienia.findUnique({
          where: { id_ustawien: turniej.id_ustawien },
          select: {
            format_rozgrywek: true,
            mapa: true,
            liczba_druzyn: true,
          },
        })
      : null;

    const druzyna1 = druzyny.find((d) => d.id_druzyny === mecz.id_druzyny_1) ?? {
      id_druzyny: mecz.id_druzyny_1,
      nazwa_druzyny: `Drużyna #${mecz.id_druzyny_1}`,
      tag_druzyny: "T1",
      logo_url: null,
    };

    const druzyna2 = druzyny.find((d) => d.id_druzyny === mecz.id_druzyny_2) ?? {
      id_druzyny: mecz.id_druzyny_2,
      nazwa_druzyny: `Drużyna #${mecz.id_druzyny_2}`,
      tag_druzyny: "T2",
      logo_url: null,
    };

    // 4. Statystyki graczy w meczu z funkcją okna SUM(...) OVER (PARTITION BY ...)
    const suroweStatystyki = await prisma.$queryRaw<StatystykaRawRow[]>`
      SELECT
        sm.id_uzytkownika,
        u.nick,
        u.id_druzyny,
        d.nazwa_druzyny,
        d.tag_druzyny,
        sm.zabojstwa,
        sm.zgony,
        sm.asysty,
        SUM(sm.zabojstwa) OVER (PARTITION BY u.id_druzyny) AS suma_zabojstw_druzyny,
        SUM(sm.zgony) OVER (PARTITION BY u.id_druzyny) AS suma_zgonow_druzyny,
        SUM(sm.asysty) OVER (PARTITION BY u.id_druzyny) AS suma_asyst_druzyny
      FROM Statystyki_meczu sm
      INNER JOIN Uzytkownicy u ON sm.id_uzytkownika = u.id_uzytkownika
      LEFT JOIN Druzyny d ON u.id_druzyny = d.id_druzyny
      WHERE sm.id_meczu = ${idMeczu}
      ORDER BY u.id_druzyny ASC, sm.zabojstwa DESC
    `;

    // Konwersja BigInt/Decimal z TiDB na standardowe liczby JS
    const statystyki = suroweStatystyki.map((row) => {
      const zabojstwa = Number(row.zabojstwa ?? 0);
      const zgony = Number(row.zgony ?? 0);
      const asysty = Number(row.asysty ?? 0);
      const sumaZabojstwDruzyny = Number(row.suma_zabojstw_druzyny ?? 0);
      const sumaZgonowDruzyny = Number(row.suma_zgonow_druzyny ?? 0);
      const sumaAsystDruzyny = Number(row.suma_asyst_druzyny ?? 0);

      const udzialWZabojstwachProcent =
        sumaZabojstwDruzyny > 0
          ? Math.round(((zabojstwa + asysty) / sumaZabojstwDruzyny) * 100)
          : 0;

      return {
        id_uzytkownika: Number(row.id_uzytkownika),
        nick: row.nick,
        id_druzyny: row.id_druzyny !== null ? Number(row.id_druzyny) : null,
        nazwa_druzyny: row.nazwa_druzyny,
        tag_druzyny: row.tag_druzyny,
        zabojstwa,
        zgony,
        asysty,
        suma_zabojstw_druzyny: sumaZabojstwDruzyny,
        suma_zgonow_druzyny: sumaZgonowDruzyny,
        suma_asyst_druzyny: sumaAsystDruzyny,
        udzial_w_zabojstwach_procent: udzialWZabojstwachProcent,
      };
    });

    // 5. Walidacja dostępu do pola kod_gry
    const { searchParams } = new URL(req.url);
    const idUzytkownikaParam = searchParams.get("id_uzytkownika");
    const idUzytkownika = idUzytkownikaParam ? Number(idUzytkownikaParam) : null;

    let kodGryDostepny = false;
    let kodGryPowod =
      "Zaloguj się jako Gracz lub Trener drużyny biorącej udział w meczu, aby zobaczyć kod lobby.";

    if (mecz.status_meczu === "Zakonczony" || mecz.id_zwyciezcy !== null) {
      kodGryPowod = "Mecz został już zakończony — kod do lobby wygasł.";
    } else if (idUzytkownika && Number.isInteger(idUzytkownika) && idUzytkownika > 0) {
      const uzytkownik = await prisma.uzytkownicy.findUnique({
        where: { id_uzytkownika: idUzytkownika },
        select: {
          id_uzytkownika: true,
          id_druzyny: true,
          rola: { select: { nazwa_roli: true } },
        },
      });

      if (!uzytkownik) {
        kodGryPowod = "Nie znaleziono konta użytkownika w bazie.";
      } else if (
        uzytkownik.rola.nazwa_roli !== "Gracz" &&
        uzytkownik.rola.nazwa_roli !== "Trener"
      ) {
        kodGryPowod =
          "Kod do lobby jest dostępny wyłącznie dla ról Gracz oraz Trener.";
      } else if (
        uzytkownik.id_druzyny !== mecz.id_druzyny_1 &&
        uzytkownik.id_druzyny !== mecz.id_druzyny_2
      ) {
        kodGryPowod =
          "Kod do lobby widzą wyłącznie zawodnicy i trenerzy drużyn uczestniczących w tym meczu.";
      } else {
        // Sprawdzenie okna czasowego <= 15 minut przed rozpoczęciem lub w trakcie meczu
        const terazMs = Date.now();
        const startMs = new Date(mecz.data_rozpoczecia).getTime();
        const roznicaMs = startMs - terazMs;
        const pietnascieMinutMs = 15 * 60 * 1000;

        if (roznicaMs > pietnascieMinutMs) {
          const pozostaloMinut = Math.ceil(roznicaMs / 60000);
          kodGryPowod = `Kod do lobby zostanie odblokowany na 15 minut przed meczem (pozostało ok. ${pozostaloMinut} min).`;
        } else {
          kodGryDostepny = true;
          kodGryPowod = "Dostęp przyznany (okno <= 15 min przed startem lub mecz w trakcie).";
        }
      }
    }

    const zawodnicyDruzyn = await prisma.uzytkownicy.findMany({
        where: {
            id_druzyny: { in: [mecz.id_druzyny_1, mecz.id_druzyny_2] },
            rola: { nazwa_roli: "Gracz" },
        },
        orderBy: { nick: "asc" },
        select: {
            id_uzytkownika: true,
            nick: true,
            id_druzyny: true,
        },
    });

    return NextResponse.json(
      {
        ok: true,
        mecz: {
          id_meczu: mecz.id_meczu,
          id_turnieju: mecz.id_turnieju,
          id_organizatora: turniej?.id_organizatora ?? null,
          nazwa_turnieju: turniej?.nazwa_turnieju ?? `Turniej #${mecz.id_turnieju}`,
          etap: mecz.etap,
          data_rozpoczecia: mecz.data_rozpoczecia,
          status_meczu: mecz.status_meczu,
          id_zwyciezcy: mecz.id_zwyciezcy,
          kod_gry: kodGryDostepny ? mecz.kod_gry : null,
          kod_gry_dostepny: kodGryDostepny,
          kod_gry_powod: kodGryPowod,
          druzyna_1: druzyna1,
          druzyna_2: druzyna2,
          gracze_druzyny_1: zawodnicyDruzyn.filter(
            (g) => g.id_druzyny === mecz.id_druzyny_1
          ),
          gracze_druzyny_2: zawodnicyDruzyn.filter(
            (g) => g.id_druzyny === mecz.id_druzyny_2
          ),
          ustawienia,
        },
        statystyki,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/mecze/[id] error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas pobierania szczegółów meczu" },
      { status: 500 }
    );
  }
}