// app/api/turnieje/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type NagrodaInput = {
  pozycja: number;
  nazwa: string;
  id_wygranej_druzyny?: number | null;
};

type CreateTurniejBody = {
  turniej: {
    id_organizatora: number;
    nazwa_turnieju: string;
    status_turnieju?: string;
    data_rozpoczecia: string;
    data_konca: string;
  };
  ustawienia: {
    format_rozgrywek: string;
    mapa: string;
    liczba_druzyn: number;
  };
  nagrody: NagrodaInput[];
};

const DOZWOLONE_FORMATY = ["BO1", "BO3", "BO5"];

export async function GET(req: NextRequest) {
  try {
    const teraz = new Date();
    const dzisPoczatek = new Date();
    dzisPoczatek.setHours(0, 0, 0, 0);

    // Turnieje, których data_konca minęła przed dzisiejszym dniem -> 'Zakonczony'
    await prisma.turnieje.updateMany({
      where: {
        status_turnieju: { in: ["Planowany", "W trakcie"] },
        data_konca: {
          not: null,
          lt: dzisPoczatek,
        },
      },
      data: { status_turnieju: "Zakonczony" },
    });

    // Turnieje, których data_rozpoczecia już nadeszła -> 'W trakcie'
    await prisma.turnieje.updateMany({
      where: {
        status_turnieju: "Planowany",
        data_rozpoczecia: { lte: teraz },
      },
      data: { status_turnieju: "W trakcie" },
    });

    const { searchParams } = new URL(req.url);
    const idOrganizatoraParam = searchParams.get("id_organizatora");

    const whereClause = idOrganizatoraParam
      ? { id_organizatora: Number(idOrganizatoraParam) }
      : {};

    const turnieje = await prisma.turnieje.findMany({
      where: whereClause,
      orderBy: { data_rozpoczecia: "asc" },
      select: {
        id_turnieju: true,
        id_organizatora: true,
        nazwa_turnieju: true,
        status_turnieju: true,
        data_rozpoczecia: true,
        data_konca: true,
      },
    });

    return NextResponse.json({ ok: true, turnieje }, { status: 200 });
  } catch (error) {
    console.error("GET /api/turnieje error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas pobierania listy turniejów" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreateTurniejBody;
    const { turniej, ustawienia, nagrody } = body;

    //Walidacja obecności głównych sekcji i wymaganych pól
    if (!turniej || !ustawienia || !nagrody) {
      return NextResponse.json(
        {
          ok: false,
          error: "Wymagane sekcje w żądaniu to: turniej, ustawienia oraz nagrody",
        },
        { status: 400 }
      );
    }

    const idOrganizatora = Number(turniej.id_organizatora);
    const nazwaTurnieju = turniej.nazwa_turnieju?.trim();
    const formatRozgrywek = ustawienia.format_rozgrywek?.trim().toUpperCase();
    const mapa = ustawienia.mapa?.trim();
    const liczbaDruzyn = Number(ustawienia.liczba_druzyn);

    if (
      !idOrganizatora ||
      !nazwaTurnieju ||
      !turniej.data_rozpoczecia ||
      !turniej.data_konca ||
      !formatRozgrywek ||
      !mapa ||
      !liczbaDruzyn
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Uzupełnij wszystkie wymagane pola turnieju (nazwa, daty, organizator) oraz ustawień (format, mapa, liczba drużyn)",
        },
        { status: 400 }
      );
    }

    //Walidacja poprawności i kolejności dat
    const dataStart = new Date(turniej.data_rozpoczecia);
    const dataKoniec = new Date(turniej.data_konca);

    if (isNaN(dataStart.getTime()) || isNaN(dataKoniec.getTime())) {
      return NextResponse.json(
        { ok: false, error: "Podano nieprawidłowy format daty" },
        { status: 400 }
      );
    }

    if (dataKoniec < dataStart) {
      return NextResponse.json(
        {
          ok: false,
          error: "Data zakończenia turnieju nie może być wcześniejsza niż data rozpoczęcia",
        },
        { status: 400 }
      );
    }

    const dzisPoczatek = new Date();
    dzisPoczatek.setHours(0, 0, 0, 0);

    if (dataStart < dzisPoczatek) {
      return NextResponse.json(
        {
          ok: false,
          error: "Data rozpoczęcia turnieju nie może być z przeszłości",
        },
        { status: 400 }
      );
    }

    //Walidacja parametrów rozgrywek
    if (!DOZWOLONE_FORMATY.includes(formatRozgrywek)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Nieprawidłowy format rozgrywek. Dozwolone wartości: ${DOZWOLONE_FORMATY.join(", ")}`,
        },
        { status: 400 }
      );
    }

    if (!Number.isInteger(liczbaDruzyn) || liczbaDruzyn < 2) {
      return NextResponse.json(
        { ok: false, error: "Liczba drużyn musi być liczbą całkowitą wynoszącą co najmniej 2" },
        { status: 400 }
      );
    }

    //Walidacja puli nagród — minimum 2 pozycje
    if (!Array.isArray(nagrody) || nagrody.length < 2) {
      return NextResponse.json(
        {
          ok: false,
          error: "Turniej musi posiadać co najmniej 2 odrębne pozycje nagrodowe (wymóg WNF.05)",
        },
        { status: 400 }
      );
    }

    const uzytePozycje = new Set<number>();
    for (const nagroda of nagrody) {
      const pozycja = Number(nagroda.pozycja);
      const nazwaNagrody = nagroda.nazwa?.trim();

      if (!Number.isInteger(pozycja) || pozycja < 1 || !nazwaNagrody) {
        return NextResponse.json(
          {
            ok: false,
            error: "Każda nagroda musi mieć poprawny numer pozycji (>= 1) oraz niepustą nazwę",
          },
          { status: 400 }
        );
      }

      if (uzytePozycje.has(pozycja)) {
        return NextResponse.json(
          {
            ok: false,
            error: `Zduplikowana pozycja nagrody: #${pozycja}`,
          },
          { status: 400 }
        );
      }
      uzytePozycje.add(pozycja);
    }

    //Weryfikacja czy użytkownik istnieje i posiada rolę Organizator
    const organizator = await prisma.uzytkownicy.findUnique({
      where: { id_uzytkownika: idOrganizatora },
      select: {
        id_uzytkownika: true,
        nick: true,
        rola: {
          select: {
            nazwa_roli: true,
          },
        },
      },
    });

    if (!organizator) {
      return NextResponse.json(
        { ok: false, error: `Użytkownik o ID ${idOrganizatora} nie istnieje w bazie` },
        { status: 404 }
      );
    }

    if (organizator.rola.nazwa_roli !== "Organizator") {
      return NextResponse.json(
        {
          ok: false,
          error: "Brak uprawnień. Tylko użytkownik z rolą Organizator może utworzyć turniej",
        },
        { status: 403 }
      );
    }

    //Ustawienia -> Turnieje -> Nagrody
    const wynikTransakcji = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const noweUstawienia = await tx.ustawienia.create({
          data: {
            format_rozgrywek: formatRozgrywek,
            mapa,
            liczba_druzyn: liczbaDruzyn,
          },
        });

        const nowyTurniej = await tx.turnieje.create({
          data: {
            id_organizatora: organizator.id_uzytkownika,
            id_ustawien: noweUstawienia.id_ustawien,
            nazwa_turnieju: nazwaTurnieju,
            status_turnieju: dataStart <= new Date() ? "W trakcie" : "Planowany",
            data_rozpoczecia: dataStart,
            data_konca: dataKoniec,
          },
        });

        await tx.nagrody.createMany({
          data: nagrody.map((n) => ({
            id_turnieju: nowyTurniej.id_turnieju,
            id_wygranej_druzyny: null,
            pozycja: Number(n.pozycja),
            nazwa: n.nazwa.trim(),
          })),
        });

        const zapisaneNagrody = await tx.nagrody.findMany({
          where: { id_turnieju: nowyTurniej.id_turnieju },
          orderBy: { pozycja: "asc" },
        });

        return {
          turniej: nowyTurniej,
          ustawienia: noweUstawienia,
          nagrody: zapisaneNagrody,
        };
      }
    );

    return NextResponse.json({ ok: true, ...wynikTransakcji }, { status: 201 });
  } catch (error) {
    console.error("POST /api/turnieje error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd transakcji podczas tworzenia turnieju" },
      { status: 500 }
    );
  }
}