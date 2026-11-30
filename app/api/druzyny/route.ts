// app/api/druzyny/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type CreateDruzynaBody = {
  id_trenera?: number;
  nazwa_druzyny?: string;
  tag_druzyny?: string;
  logo_url?: string | null;
  gracze_nicki?: string[];
};

// GET /api/druzyny — lista wszystkich drużyn
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idTurniejuParam = searchParams.get("id_turnieju");

    if (idTurniejuParam) {
      const idTurnieju = Number(idTurniejuParam);
      if (!Number.isInteger(idTurnieju) || idTurnieju <= 0) {
        return NextResponse.json(
          { ok: false, error: "Nieprawidłowe id_turnieju" },
          { status: 400 }
        );
      }

      const zaakceptowane = await prisma.rejestracje.findMany({
        where: {
          id_turnieju: idTurnieju,
          status_rejestracji: { in: ["Zaakceptowana", "Zatwierdzona"] },
        },
        select: { id_druzyny: true },
      });

      const idDruzyn = zaakceptowane.map((r) => r.id_druzyny);
      if (idDruzyn.length === 0) {
        return NextResponse.json({ ok: true, druzyny: [] }, { status: 200 });
      }

      const druzynyWTurnieju = await prisma.druzyny.findMany({
        where: { id_druzyny: { in: idDruzyn } },
        orderBy: { nazwa_druzyny: "asc" },
        select: {
          id_druzyny: true,
          nazwa_druzyny: true,
          tag_druzyny: true,
          logo_url: true,
        },
      });

      return NextResponse.json(
        { ok: true, druzyny: druzynyWTurnieju },
        { status: 200 }
      );
    }

    const druzyny = await prisma.druzyny.findMany({
      orderBy: { nazwa_druzyny: "asc" },
      select: {
        id_druzyny: true,
        nazwa_druzyny: true,
        tag_druzyny: true,
        logo_url: true,
      },
    });

    return NextResponse.json({ ok: true, druzyny }, { status: 200 });
  } catch (error) {
    console.error("GET /api/druzyny error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas pobierania listy drużyn" },
      { status: 500 }
    );
  }
}

// POST /api/druzyny — utworzenie drużyny przez Trenera
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreateDruzynaBody;

    const idTrenera = Number(body.id_trenera);
    const nazwaDruzyny = body.nazwa_druzyny?.trim();
    const tagDruzyny = body.tag_druzyny?.trim().toUpperCase();
    const logoUrl = body.logo_url?.trim() || null;
    const graczeNicki = Array.isArray(body.gracze_nicki)
      ? body.gracze_nicki.map((n) => n.trim()).filter(Boolean)
      : [];

    // 1. Walidacja wymaganych pól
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

    // 2. Weryfikacja konta i roli Trenera
    const trener = await prisma.uzytkownicy.findUnique({
      where: { id_uzytkownika: idTrenera },
      select: {
        id_uzytkownika: true,
        id_druzyny: true,
        nick: true,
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
          error: "Brak uprawnień. Tylko użytkownik z rolą Trener może utworzyć drużynę",
        },
        { status: 403 }
      );
    }

    if (trener.id_druzyny !== null) {
      return NextResponse.json(
        {
          ok: false,
          error: "Ten trener posiada już utworzoną drużynę i nie może założyć kolejnej",
        },
        { status: 409 }
      );
    }

    // 3. Walidacja unikalności nazwy drużyny (bez względu na wielkość liter)
    const istniejaceDruzyny = await prisma.druzyny.findMany({
      select: { nazwa_druzyny: true, tag_druzyny: true },
    });

    const zajetaNazwa = istniejaceDruzyny.some(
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

    // 4. Walidacja listy graczy (sprawdzenie duplikatów i istnienia kont w bazie)
    const unikalneNicki = Array.from(new Set(graczeNicki.map((n) => n.toLowerCase())));
    if (unikalneNicki.length !== graczeNicki.length) {
      return NextResponse.json(
        { ok: false, error: "Lista graczy zawiera zduplikowane nicki" },
        { status: 400 }
      );
    }

    const zweryfikowaniGracze: { id_uzytkownika: number; nick: string }[] = [];

    for (const nickGracza of graczeNicki) {
      const kontoGracza = await prisma.uzytkownicy.findFirst({
        where: { nick: nickGracza },
        select: {
          id_uzytkownika: true,
          nick: true,
          id_druzyny: true,
          rola: { select: { nazwa_roli: true } },
        },
      });

      if (!kontoGracza) {
        return NextResponse.json(
          {
            ok: false,
            error: `Nie można dodać gracza: konto o nazwie „${nickGracza}” nie istnieje`,
          },
          { status: 404 }
        );
      }

      if (kontoGracza.rola.nazwa_roli !== "Gracz") {
        return NextResponse.json(
          {
            ok: false,
            error: `Użytkownik „${nickGracza}” nie ma roli Gracz (obecna rola: ${kontoGracza.rola.nazwa_roli})`,
          },
          { status: 400 }
        );
      }

      if (kontoGracza.id_druzyny !== null) {
        return NextResponse.json(
          {
            ok: false,
            error: `Gracz „${nickGracza}” należy już do innej drużyny`,
          },
          { status: 409 }
        );
      }

      zweryfikowaniGracze.push({
        id_uzytkownika: kontoGracza.id_uzytkownika,
        nick: kontoGracza.nick,
      });
    }

    // 5. utworzenie drużyny + przypisanie Trenera oraz graczy
    const wynik = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const nowaDruzyna = await tx.druzyny.create({
          data: {
            nazwa_druzyny: nazwaDruzyny,
            tag_druzyny: tagDruzyny,
            logo_url: logoUrl,
            data_utworzenia: new Date(),
          },
        });

        const wszystkieIdDoPrzypisania = [
          trener.id_uzytkownika,
          ...zweryfikowaniGracze.map((g) => g.id_uzytkownika),
        ];

        await tx.uzytkownicy.updateMany({
          where: {
            id_uzytkownika: { in: wszystkieIdDoPrzypisania },
          },
          data: {
            id_druzyny: nowaDruzyna.id_druzyny,
          },
        });

        return {
          druzyna: nowaDruzyna,
          dodaniGracze: zweryfikowaniGracze,
        };
      }
    );

    return NextResponse.json({ ok: true, ...wynik }, { status: 201 });
  } catch (error) {
    console.error("POST /api/druzyny error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd transakcji podczas tworzenia drużyny" },
      { status: 500 }
    );
  }
}