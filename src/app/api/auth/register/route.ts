import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

type RegisterBody = {
  email: string;
  haslo: string;
  nick: string;
  imie: string;
  nazwisko: string;
  nazwa_roli?: string;
  id_druzyny?: number | null;
};

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derivedKey}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RegisterBody;

    const email = body.email?.trim().toLowerCase();
    const haslo = body.haslo ?? "";
    const nick = body.nick?.trim();
    const imie = body.imie?.trim();
    const nazwisko = body.nazwisko?.trim();
    const nazwaRoli = body.nazwa_roli?.trim() || "Gracz";

    if (!email || !haslo || !nick || !imie || !nazwisko) {
      return NextResponse.json(
        {
          ok: false,
          error: "Wymagane pola to: email, haslo, nick, imie oraz nazwisko",
        },
        { status: 400 }
      );
    }

    if (!email.includes("@")) {
      return NextResponse.json(
        { ok: false, error: "Podaj poprawny adres e-mail" },
        { status: 400 }
      );
    }

    if (haslo.length < 6) {
      return NextResponse.json(
        { ok: false, error: "Hasło musi mieć co najmniej 6 znaków" },
        { status: 400 }
      );
    }

    // Sprawdz czy rola istnieje w tabeli Role
    const role = await prisma.role.findUnique({
      where: { nazwa_roli: nazwaRoli },
    });

    if (!role) {
      return NextResponse.json(
        {
          ok: false,
          error: `Rola "${nazwaRoli}" nie istnieje w bazie`,
        },
        { status: 400 }
      );
    }

    // Sprawdz unikalnosc e-maila i nicku
    const existingUser = await prisma.uzytkownicy.findFirst({
      where: {
        OR: [{ email }, { nick }],
      },
      select: {
        id_uzytkownika: true,
        email: true,
        nick: true,
      },
    });

    if (existingUser) {
      const conflictField =
        existingUser.email.toLowerCase() === email ? "e-mail" : "nick";
      return NextResponse.json(
        { ok: false, error: `Użytkownik z takim ${conflictField} już istnieje` },
        { status: 409 }
      );
    }

    const user = await prisma.uzytkownicy.create({
      data: {
        id_roli: role.id_roli,
        id_druzyny: body.id_druzyny ?? null,
        email,
        haslo: hashPassword(haslo),
        nick,
        imie,
        nazwisko,
      },
      select: {
        id_uzytkownika: true,
        id_roli: true,
        id_druzyny: true,
        email: true,
        nick: true,
        imie: true,
        nazwisko: true,
        data_rejestracji: true,
        rola: {
          select: {
            id_roli: true,
            nazwa_roli: true,
          },
        },
      },
    });

    return NextResponse.json({ ok: true, user }, { status: 201 });
  } catch (error) {
    console.error("POST /api/auth/register error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas rejestracji użytkownika" },
      { status: 500 }
    );
  }
}