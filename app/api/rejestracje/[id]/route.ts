// app/api/rejestracje/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type UpdateRejestracjaBody = {
  id_organizatora?: number;
  status_rejestracji?: string;
  powod_odrzucenia?: string | null;
};

const DOZWOLONE_DECYZJE = ["Zaakceptowana", "Odrzucona"];

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;

    const czesci = id.split("-");
    const idTurnieju = czesci.length === 2 ? Number(czesci[0]) : NaN;
    const idDruzyny = czesci.length === 2 ? Number(czesci[1]) : NaN;

    if (
      !Number.isInteger(idTurnieju) ||
      idTurnieju <= 0 ||
      !Number.isInteger(idDruzyny) ||
      idDruzyny <= 0
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Nieprawidłowy identyfikator zgłoszenia (oczekiwany format: id_turnieju-id_druzyny, np. 1-2)",
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as UpdateRejestracjaBody;
    const idOrganizatora = Number(body.id_organizatora);
    const nowyStatus = body.status_rejestracji?.trim();
    const powodOdrzucenia =
      nowyStatus === "Odrzucona"
        ? body.powod_odrzucenia?.trim().slice(0, 255) || null
        : null;

    if (
      !Number.isInteger(idOrganizatora) ||
      idOrganizatora <= 0 ||
      !nowyStatus ||
      !DOZWOLONE_DECYZJE.includes(nowyStatus)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: `Wymagane pola to: id_organizatora oraz status_rejestracji (${DOZWOLONE_DECYZJE.join(" lub ")})`,
        },
        { status: 400 }
      );
    }

    // 1. Weryfikacja konta i roli Organizator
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
          error: "Brak uprawnień. Tylko Organizator może rozpatrywać zgłoszenia",
        },
        { status: 403 }
      );
    }

    // 2. Pobranie zgłoszenia z bazy po parze (id_turnieju, id_druzyny)
    const rejestracja = await prisma.rejestracje.findFirst({
      where: {
        id_turnieju: idTurnieju,
        id_druzyny: idDruzyny,
      },
      select: {
        id_turnieju: true,
        id_druzyny: true,
        status_rejestracji: true,
      },
    });

    if (!rejestracja) {
      return NextResponse.json(
        {
          ok: false,
          error: `Zgłoszenie drużyny #${idDruzyny} do turnieju #${idTurnieju} nie istnieje`,
        },
        { status: 404 }
      );
    }

    if (rejestracja.status_rejestracji !== "Oczekujaca") {
      return NextResponse.json(
        {
          ok: false,
          error: `To zgłoszenie zostało już rozpatrzone (obecny status: ${rejestracja.status_rejestracji})`,
        },
        { status: 400 }
      );
    }

    // 3. Weryfikacja właściciela i statusu turnieju
    const turniej = await prisma.turnieje.findUnique({
      where: { id_turnieju: idTurnieju },
      select: {
        id_turnieju: true,
        id_organizatora: true,
        status_turnieju: true,
        id_ustawien: true,
      },
    });

    if (!turniej) {
      return NextResponse.json(
        { ok: false, error: "Powiązany turniej nie istnieje w bazie" },
        { status: 404 }
      );
    }

    if (turniej.id_organizatora !== organizator.id_uzytkownika) {
      return NextResponse.json(
        {
          ok: false,
          error: "Możesz rozpatrywać zgłoszenia wyłącznie do własnych turniejów",
        },
        { status: 403 }
      );
    }

    if (turniej.status_turnieju !== "Planowany") {
      return NextResponse.json(
        {
          ok: false,
          error: `Rozpatrywanie zgłoszeń jest możliwe wyłącznie przed startem turnieju (wymagany status: 'Planowany', obecny: '${turniej.status_turnieju}')`,
        },
        { status: 400 }
      );
    }

    // 4. Przy akceptacji sprawdzamy limit miejsc z tabeli Ustawienia
    if (nowyStatus === "Zaakceptowana") {
      const [ustawienia, liczbaZaakceptowanych] = await Promise.all([
        prisma.ustawienia.findUnique({
          where: { id_ustawien: turniej.id_ustawien },
          select: { liczba_druzyn: true },
        }),
        prisma.rejestracje.count({
          where: {
            id_turnieju: idTurnieju,
            status_rejestracji: "Zaakceptowana",
          },
        }),
      ]);

      if (ustawienia && liczbaZaakceptowanych >= ustawienia.liczba_druzyn) {
        return NextResponse.json(
          {
            ok: false,
            error: `Nie można zaakceptować drużyny — osiągnięto maksymalny limit miejsc (${ustawienia.liczba_druzyn})`,
          },
          { status: 400 }
        );
      }
    }

    // 5. Aktualizacja statusu zgłoszenia
    await prisma.rejestracje.updateMany({
      where: {
        id_turnieju: idTurnieju,
        id_druzyny: idDruzyny,
      },
      data: {
        status_rejestracji: nowyStatus,
        powod_odrzucenia: powodOdrzucenia,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        rejestracja: {
          id_rejestracji: `${idTurnieju}-${idDruzyny}`,
          id_turnieju: idTurnieju,
          id_druzyny: idDruzyny,
          status_rejestracji: nowyStatus,
          powod_odrzucenia: powodOdrzucenia,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/rejestracje/[id] error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas aktualizacji statusu zgłoszenia" },
      { status: 500 }
    );
  }
}