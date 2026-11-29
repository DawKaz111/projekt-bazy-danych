// app/api/druzyny/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type KdaZawodnikaRaw = {
  id_uzytkownika: number | bigint;
  nick: string;
  rozegrane_mecze_kda: number | bigint;
  suma_zabojstw: number | bigint | string | null;
  suma_zgonow: number | bigint | string | null;
  suma_asyst: number | bigint | string | null;
  srednie_zabojstwa: number | string | null;
  srednie_zgony: number | string | null;
  srednie_asysty: number | string | null;
};

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idDruzyny = Number(id);

    if (!Number.isInteger(idDruzyny) || idDruzyny <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nieprawidłowe ID drużyny" },
        { status: 400 }
      );
    }
    await prisma.mecze.updateMany({
      where: {
        OR: [{ id_druzyny_1: idDruzyny }, { id_druzyny_2: idDruzyny }],
        status_meczu: "Planowany",
        id_zwyciezcy: null,
        data_rozpoczecia: { lte: new Date() },
      },
      data: { status_meczu: "W trakcie" },
    });

    // 1. Pobranie podstawowych danych drużyny z tabeli Druzyny
    const druzyna = await prisma.druzyny.findUnique({
      where: { id_druzyny: idDruzyny },
      select: {
        id_druzyny: true,
        nazwa_druzyny: true,
        tag_druzyny: true,
        logo_url: true,
        data_utworzenia: true,
      },
    });

    if (!druzyna) {
      return NextResponse.json(
        { ok: false, error: `Drużyna o ID ${idDruzyny} nie istnieje` },
        { status: 404 }
      );
    }

    // 2. Pobranie członków drużyny (Trener + Gracze)
    const czlonkowie = await prisma.uzytkownicy.findMany({
      where: { id_druzyny: idDruzyny },
      select: {
        id_uzytkownika: true,
        nick: true,
        imie: true,
        nazwisko: true,
        rola: {
          select: {
            nazwa_roli: true,
          },
        },
      },
    });

    // 3.Agregacja statystyk K/D/A zawodników z tabeli Statystyki_meczu
    const suroweKda = await prisma.$queryRaw<KdaZawodnikaRaw[]>`
      SELECT
        u.id_uzytkownika,
        u.nick,
        COUNT(sm.id_meczu) AS rozegrane_mecze_kda,
        COALESCE(SUM(sm.zabojstwa), 0) AS suma_zabojstw,
        COALESCE(SUM(sm.zgony), 0) AS suma_zgonow,
        COALESCE(SUM(sm.asysty), 0) AS suma_asyst,
        COALESCE(ROUND(AVG(sm.zabojstwa), 1), 0) AS srednie_zabojstwa,
        COALESCE(ROUND(AVG(sm.zgony), 1), 0) AS srednie_zgony,
        COALESCE(ROUND(AVG(sm.asysty), 1), 0) AS srednie_asysty
      FROM Uzytkownicy u
      LEFT JOIN Statystyki_meczu sm ON u.id_uzytkownika = sm.id_uzytkownika
      WHERE u.id_druzyny = ${idDruzyny}
      GROUP BY u.id_uzytkownika, u.nick
    `;

    const mapaKda = new Map(
      suroweKda.map((row) => [
        Number(row.id_uzytkownika),
        {
          rozegrane_mecze_kda: Number(row.rozegrane_mecze_kda ?? 0),
          suma_zabojstw: Number(row.suma_zabojstw ?? 0),
          suma_zgonow: Number(row.suma_zgonow ?? 0),
          suma_asyst: Number(row.suma_asyst ?? 0),
          srednie_zabojstwa: Number(row.srednie_zabojstwa ?? 0),
          srednie_zgony: Number(row.srednie_zgony ?? 0),
          srednie_asysty: Number(row.srednie_asysty ?? 0),
        },
      ])
    );

    const trener =
      czlonkowie.find((c) => c.rola.nazwa_roli === "Trener") ?? null;

    const sklad = czlonkowie
      .filter((c) => c.rola.nazwa_roli === "Gracz")
      .map((gracz) => {
        const kda = mapaKda.get(gracz.id_uzytkownika) ?? {
          rozegrane_mecze_kda: 0,
          suma_zabojstw: 0,
          suma_zgonow: 0,
          suma_asyst: 0,
          srednie_zabojstwa: 0,
          srednie_zgony: 0,
          srednie_asysty: 0,
        };

        const wspolczynnikKda =
          kda.suma_zgonow > 0
            ? Math.round(
                ((kda.suma_zabojstw + kda.suma_asyst) / kda.suma_zgonow) * 100
              ) / 100
            : kda.suma_zabojstw + kda.suma_asyst;

        return {
          id_uzytkownika: gracz.id_uzytkownika,
          nick: gracz.nick,
          imie: gracz.imie,
          nazwisko: gracz.nazwisko,
          rola: gracz.rola.nazwa_roli,
          ...kda,
          wspolczynnik_kda: wspolczynnikKda,
        };
      })
      .sort((a, b) => b.suma_zabojstw - a.suma_zabojstw);

    // Łączne K/D/A całej drużyny
    const laczneZabojstwa = sklad.reduce((acc, g) => acc + g.suma_zabojstw, 0);
    const laczneZgony = sklad.reduce((acc, g) => acc + g.suma_zgonow, 0);
    const laczneAsysty = sklad.reduce((acc, g) => acc + g.suma_asyst, 0);

    // 4. Wyliczenie Winrate % drużyny oraz pobranie historii meczów
    const meczeDruzyny = await prisma.mecze.findMany({
      where: {
        OR: [{ id_druzyny_1: idDruzyny }, { id_druzyny_2: idDruzyny }],
      },
      orderBy: { data_rozpoczecia: "desc" },
      select: {
        id_meczu: true,
        id_turnieju: true,
        id_druzyny_1: true,
        id_druzyny_2: true,
        id_zwyciezcy: true,
        etap: true,
        data_rozpoczecia: true,
        status_meczu: true,
      },
    });

    const zakonczoneMecze = meczeDruzyny.filter(
      (m) => m.status_meczu === "Zakonczony" || m.id_zwyciezcy !== null
    );
    const rozegraneMecze = zakonczoneMecze.length;
    const wygraneMecze = zakonczoneMecze.filter(
      (m) => m.id_zwyciezcy === idDruzyny
    ).length;
    const przegraneMecze = rozegraneMecze - wygraneMecze;
    const winrateProcent =
      rozegraneMecze > 0
        ? Math.round((wygraneMecze / rozegraneMecze) * 1000) / 10
        : 0;

    const turniejeIds = Array.from(
      new Set(meczeDruzyny.map((m) => m.id_turnieju))
    );
    const przeciwnicyIds = Array.from(
      new Set(
        meczeDruzyny.map((m) =>
          m.id_druzyny_1 === idDruzyny ? m.id_druzyny_2 : m.id_druzyny_1
        )
      )
    );

    const [turnieje, przeciwnicy] = await Promise.all([
      turniejeIds.length > 0
        ? prisma.turnieje.findMany({
            where: { id_turnieju: { in: turniejeIds } },
            select: { id_turnieju: true, nazwa_turnieju: true },
          })
        : Promise.resolve([]),
      przeciwnicyIds.length > 0
        ? prisma.druzyny.findMany({
            where: { id_druzyny: { in: przeciwnicyIds } },
            select: {
              id_druzyny: true,
              nazwa_druzyny: true,
              tag_druzyny: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const mapaTurniejow = new Map(
      turnieje.map((t) => [t.id_turnieju, t.nazwa_turnieju])
    );
    const mapaPrzeciwnikow = new Map(
      przeciwnicy.map((p) => [p.id_druzyny, p])
    );

    const historiaMeczow = meczeDruzyny.map((m) => {
      const idPrzeciwnika =
        m.id_druzyny_1 === idDruzyny ? m.id_druzyny_2 : m.id_druzyny_1;
      const przeciwnik = mapaPrzeciwnikow.get(idPrzeciwnika) ?? {
        id_druzyny: idPrzeciwnika,
        nazwa_druzyny: `Drużyna #${idPrzeciwnika}`,
        tag_druzyny: "OPP",
      };

      const czyZakonczony =
        m.status_meczu === "Zakonczony" || m.id_zwyciezcy !== null;

      return {
        id_meczu: m.id_meczu,
        id_turnieju: m.id_turnieju,
        nazwa_turnieju:
          mapaTurniejow.get(m.id_turnieju) ?? `Turniej #${m.id_turnieju}`,
        etap: m.etap,
        data_rozpoczecia: m.data_rozpoczecia,
        status_meczu: m.status_meczu,
        przeciwnik,
        rezultat: !czyZakonczony
          ? m.status_meczu === "W trakcie"
            ? "W trakcie"
            : "Oczekuje"
          : m.id_zwyciezcy === idDruzyny
          ? "Wygrana"
          : "Przegrana",
      };
    });

    return NextResponse.json(
      {
        ok: true,
        druzyna,
        trener: trener
          ? {
              id_uzytkownika: trener.id_uzytkownika,
              nick: trener.nick,
              imie: trener.imie,
              nazwisko: trener.nazwisko,
            }
          : null,
        statystyki_druzyny: {
          rozegrane_mecze: rozegraneMecze,
          wygrane_mecze: wygraneMecze,
          przegrane_mecze: przegraneMecze,
          winrate_procent: winrateProcent,
          laczne_zabojstwa: laczneZabojstwa,
          laczne_zgony: laczneZgony,
          laczne_asysty: laczneAsysty,
        },
        sklad,
        historia_meczow: historiaMeczow,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/druzyny/[id] error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas pobierania profilu drużyny" },
      { status: 500 }
    );
  }
}