// app/api/nagrody/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type CreateNagrodaBody = {
  id_organizatora?: number;
  id_turnieju?: number;
  pozycja?: number;
  nazwa?: string;
};

// pobiera listę nagród wybranego turnieju
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idTurnieju = Number(searchParams.get("id_turnieju"));

    if (!Number.isInteger(idTurnieju) || idTurnieju <= 0) {
      return NextResponse.json(
        { ok: false, error: "Podaj poprawne id_turnieju" },
        { status: 400 }
      );
    }

    const nagrody = await prisma.nagrody.findMany({
      where: { id_turnieju: idTurnieju },
      orderBy: { pozycja: "asc" },
      select: {
        id_nagrody: true,
        id_turnieju: true,
        id_wygranej_druzyny: true,
        pozycja: true,
        nazwa: true,
      },
    });

    return NextResponse.json({ ok: true, nagrody }, { status: 200 });
  } catch (error) {
    console.error("GET /api/nagrody error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas pobierania nagród turnieju" },
      { status: 500 }
    );
  }
}

// dodaje nową nagrodę do planowanego turnieju Organizatora
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreateNagrodaBody;

    const idOrganizatora = Number(body.id_organizatora);
    const idTurnieju = Number(body.id_turnieju);
    const pozycja = Number(body.pozycja);
    const nazwa = body.nazwa?.trim();

    if (
      !Number.isInteger(idOrganizatora) ||
      idOrganizatora <= 0 ||
      !Number.isInteger(idTurnieju) ||
      idTurnieju <= 0 ||
      !Number.isInteger(pozycja) ||
      pozycja < 1 ||
      !nazwa
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Wymagane pola to: id_organizatora, id_turnieju, pozycja (>= 1) oraz nazwa nagrody",
        },
        { status: 400 }
      );
    }

    // 1. Weryfikacja roli Organizator
    const organizator = await prisma.uzytkownicy.findUnique({
      where: { id_uzytkownika: idOrganizatora },
      select: {
        id_uzytkownika: true,
        rola: { select: { nazwa_roli: true } },
      },
    });

    if (!organizator) {
      return NextResponse.json(
        { ok: false, error: `Użytkownik o ID ${idOrganizatora} nie istnieje` },
        { status: 404 }
      );
    }

    if (organizator.rola.nazwa_roli !== "Organizator") {
      return NextResponse.json(
        {
          ok: false,
          error: "Brak uprawnień. Tylko Organizator może zarządzać pulą nagród",
        },
        { status: 403 }
      );
    }

    // 2. Weryfikacja właściciela i statusu turnieju
    const turniej = await prisma.turnieje.findUnique({
      where: { id_turnieju: idTurnieju },
      select: {
        id_turnieju: true,
        id_organizatora: true,
        status_turnieju: true,
      },
    });

    if (!turniej) {
      return NextResponse.json(
        { ok: false, error: `Turniej o ID ${idTurnieju} nie istnieje` },
        { status: 404 }
      );
    }

    if (turniej.id_organizatora !== organizator.id_uzytkownika) {
      return NextResponse.json(
        {
          ok: false,
          error: "Możesz dodawać nagrody wyłącznie do swoich turniejów",
        },
        { status: 403 }
      );
    }

    if (turniej.status_turnieju !== "Planowany") {
      return NextResponse.json(
        {
          ok: false,
          error: `Modyfikacja puli nagród jest możliwa wyłącznie przed rozpoczęciem turnieju (wymagany status: 'Planowany', obecny: '${turniej.status_turnieju}')`,
        },
        { status: 400 }
      );
    }

    // 3. Sprawdzenie czy pozycja nie jest już zajęta w tym turnieju
    const zajetaPozycja = await prisma.nagrody.findFirst({
      where: {
        id_turnieju: idTurnieju,
        pozycja,
      },
    });

    if (zajetaPozycja) {
      return NextResponse.json(
        {
          ok: false,
          error: `Pozycja #${pozycja} istnieje już w puli nagród tego turnieju`,
        },
        { status: 409 }
      );
    }

    const nowaNagroda = await prisma.nagrody.create({
      data: {
        id_turnieju: idTurnieju,
        id_wygranej_druzyny: null,
        pozycja,
        nazwa,
      },
    });

    return NextResponse.json(
      { ok: true, nagroda: nowaNagroda },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/nagrody error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas dodawania nagrody" },
      { status: 500 }
    );
  }
}