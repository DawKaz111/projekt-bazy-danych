// app/api/uzytkownicy/sprawdz/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const nick = searchParams.get("nick")?.trim();

    if (!nick) {
      return NextResponse.json(
        { ok: false, error: "Podaj nick gracza do sprawdzenia" },
        { status: 400 }
      );
    }

    const uzytkownik = await prisma.uzytkownicy.findFirst({
      where: { nick },
      select: {
        id_uzytkownika: true,
        nick: true,
        imie: true,
        nazwisko: true,
        id_druzyny: true,
        rola: {
          select: {
            nazwa_roli: true,
          },
        },
      },
    });

    if (!uzytkownik) {
      return NextResponse.json(
        {
          ok: false,
          error: `Konto o nazwie „${nick}” nie istnieje w systemie`,
        },
        { status: 404 }
      );
    }

    if (uzytkownik.rola.nazwa_roli !== "Gracz") {
      return NextResponse.json(
        {
          ok: false,
          error: `Użytkownik „${nick}” posiada rolę ${uzytkownik.rola.nazwa_roli}. Do składu można dodać wyłącznie konto z rolą Gracz`,
        },
        { status: 400 }
      );
    }

    if (uzytkownik.id_druzyny !== null) {
      return NextResponse.json(
        {
          ok: false,
          error: `Gracz „${nick}” należy już do innej drużyny`,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        gracz: {
          id_uzytkownika: uzytkownik.id_uzytkownika,
          nick: uzytkownik.nick,
          imie: uzytkownik.imie,
          nazwisko: uzytkownik.nazwisko,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/uzytkownicy/sprawdz error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas weryfikacji konta gracza" },
      { status: 500 }
    );
  }
}