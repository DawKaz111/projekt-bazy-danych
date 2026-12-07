// app/api/druzyny/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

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

type UpdateDruzynaBody = {
  id_trenera?: number;
  nazwa_druzyny?: string;
  tag_druzyny?: string;
  logo_url?: string | null;
  gracze_ids?: number[];
};

// edycja drużyny i składu przez przypisanego Trenera
export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idDruzyny = Number(id);

    if (!Number.isInteger(idDruzyny) || idDruzyny <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nieprawidłowe ID drużyny" },
        { status: 400 }
      );
    }

    const body = (await req.json()) as UpdateDruzynaBody;
    const idTrenera = Number(body.id_trenera);
    const nazwaDruzyny = body.nazwa_druzyny?.trim();
    const tagDruzyny = body.tag_druzyny?.trim().toUpperCase();
    const logoUrl = body.logo_url?.trim() || null;
    const docelowiGraczeIds = Array.isArray(body.gracze_ids)
      ? Array.from(
          new Set(
            body.gracze_ids
              .map((gId) => Number(gId))
              .filter((gId) => Number.isInteger(gId) && gId > 0)
          )
        )
      : [];

    // 1. Walidacja pól podstawowych
    if (!Number.isInteger(idTrenera) || idTrenera <= 0 || !nazwaDruzyny || !tagDruzyny) {
      return NextResponse.json(
        {
          ok: false,
          error: "Wymagane pola to: id_trenera, nazwa_druzyny oraz tag_druzyny",
        },
        { status: 400 }
      );
    }

    if (tagDruzyny.length < 2 || tagDruzyny.length > 6) {
      return NextResponse.json(
        { ok: false, error: "Tag drużyny musi mieć od 2 do 6 znaków" },
        { status: 400 }
      );
    }

    // 2. Weryfikacja konta, roli Trenera oraz własności tej konkretnej drużyny
    const trener = await prisma.uzytkownicy.findUnique({
      where: { id_uzytkownika: idTrenera },
      select: {
        id_uzytkownika: true,
        id_druzyny: true,
        rola: { select: { nazwa_roli: true } },
      },
    });

    if (!trener) {
      return NextResponse.json(
        { ok: false, error: `Użytkownik o ID ${idTrenera} nie istnieje` },
        { status: 404 }
      );
    }

    if (trener.rola.nazwa_roli !== "Trener") {
      return NextResponse.json(
        {
          ok: false,
          error: "Brak uprawnień. Tylko Trener może edytować profil drużyny",
        },
        { status: 403 }
      );
    }

    if (trener.id_druzyny !== idDruzyny) {
      return NextResponse.json(
        {
          ok: false,
          error: "Możesz edytować wyłącznie własną drużynę",
        },
        { status: 403 }
      );
    }

    // 3. Sprawdzenie czy drużyna istnieje i czy nowa nazwa nie powtarza się u innych
    const [istniejacaDruzyna, inneDruzyny] = await Promise.all([
      prisma.druzyny.findUnique({
        where: { id_druzyny: idDruzyny },
        select: { id_druzyny: true },
      }),
      prisma.druzyny.findMany({
        where: { id_druzyny: { not: idDruzyny } },
        select: { nazwa_druzyny: true },
      }),
    ]);

    if (!istniejacaDruzyna) {
      return NextResponse.json(
        { ok: false, error: `Drużyna o ID ${idDruzyny} nie istnieje` },
        { status: 404 }
      );
    }

    const zajetaNazwa = inneDruzyny.some(
      (d) => d.nazwa_druzyny.toLowerCase() === nazwaDruzyny.toLowerCase()
    );

    if (zajetaNazwa) {
      return NextResponse.json(
        {
          ok: false,
          error: `Drużyna o nazwie „${nazwaDruzyny}” już istnieje. Wybierz inną nazwę`,
        },
        { status: 409 }
      );
    }

    // 4. Ustalenie różnic w składzie zawodników
    const obecniGracze = await prisma.uzytkownicy.findMany({
      where: {
        id_druzyny: idDruzyny,
        rola: { nazwa_roli: "Gracz" },
      },
      select: { id_uzytkownika: true },
    });

    const obecniGraczeIds = obecniGracze.map((g) => g.id_uzytkownika);
    const doUsunieciaIds = obecniGraczeIds.filter(
      (gId) => !docelowiGraczeIds.includes(gId)
    );
    const doDodaniaIds = docelowiGraczeIds.filter(
      (gId) => !obecniGraczeIds.includes(gId)
    );

    // 5. Walidacja nowo dodawanych zawodników (muszą istnieć, mieć rolę Gracz i brak drużyny)
    if (doDodaniaIds.length > 0) {
      const kandydaci = await prisma.uzytkownicy.findMany({
        where: { id_uzytkownika: { in: doDodaniaIds } },
        select: {
          id_uzytkownika: true,
          nick: true,
          id_druzyny: true,
          rola: { select: { nazwa_roli: true } },
        },
      });

      if (kandydaci.length !== doDodaniaIds.length) {
        return NextResponse.json(
          { ok: false, error: "Jeden lub więcej dodawanych graczy nie istnieje w bazie" },
          { status: 404 }
        );
      }

      for (const k of kandydaci) {
        if (k.rola.nazwa_roli !== "Gracz") {
          return NextResponse.json(
            {
              ok: false,
              error: `Użytkownik „${k.nick}” nie posiada roli Gracz`,
            },
            { status: 400 }
          );
        }
        if (k.id_druzyny !== null) {
          return NextResponse.json(
            {
              ok: false,
              error: `Gracz „${k.nick}” należy już do innej drużyny`,
            },
            { status: 409 }
          );
        }
      }
    }

    // 6. aktualizacja Druzyny + odpięcie i dopięcie graczy
    const zaktualizowanaDruzyna = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const druzyna = await tx.druzyny.update({
          where: { id_druzyny: idDruzyny },
          data: {
            nazwa_druzyny: nazwaDruzyny,
            tag_druzyny: tagDruzyny,
            logo_url: logoUrl,
          },
        });

        if (doUsunieciaIds.length > 0) {
          await tx.uzytkownicy.updateMany({
            where: {
              id_uzytkownika: { in: doUsunieciaIds },
              id_druzyny: idDruzyny,
            },
            data: { id_druzyny: null },
          });
        }

        if (doDodaniaIds.length > 0) {
          await tx.uzytkownicy.updateMany({
            where: {
              id_uzytkownika: { in: doDodaniaIds },
              id_druzyny: null,
            },
            data: { id_druzyny: idDruzyny },
          });
        }

        return druzyna;
      }
    );

    return NextResponse.json(
      { ok: true, druzyna: zaktualizowanaDruzyna },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/druzyny/[id] error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd transakcji podczas edycji drużyny" },
      { status: 500 }
    );
  }
}