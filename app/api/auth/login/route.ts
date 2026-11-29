// app/api/auth/login/route.ts
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

type LoginBody = {
  email: string;
  haslo: string;
};

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) {
    return false;
  }

  const [salt, storedKeyHex] = parts;
  const derivedKey = crypto.scryptSync(password, salt, 64);
  const storedKey = Buffer.from(storedKeyHex, "hex");

  if (derivedKey.length !== storedKey.length) {
    return false;
  }

  return crypto.timingSafeEqual(derivedKey, storedKey);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as LoginBody;

    const email = body.email?.trim().toLowerCase();
    const haslo = body.haslo ?? "";

    if (!email || !haslo) {
      return NextResponse.json(
        {
          ok: false,
          error: "Wymagane pola to: email oraz haslo",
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

    // Pobierz użytkownika z tabeli Uzytkownicy
    const user = await prisma.uzytkownicy.findFirst({
      where: { email },
      select: {
        id_uzytkownika: true,
        id_roli: true,
        id_druzyny: true,
        email: true,
        haslo: true,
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

    if (!user || !verifyPassword(haslo, user.haslo)) {
      return NextResponse.json(
        { ok: false, error: "Nieprawidłowy adres e-mail lub hasło" },
        { status: 401 }
      );
    }

    // Usuń zahashowane hasło przed zwróceniem obiektu użytkownika
    const { haslo: _haslo, ...safeUser } = user;

    return NextResponse.json({ ok: true, user: safeUser }, { status: 200 });
  } catch (error) {
    console.error("POST /api/auth/login error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas logowania użytkownika" },
      { status: 500 }
    );
  }
}