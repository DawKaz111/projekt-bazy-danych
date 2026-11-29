// app/api/nagrody/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type UpdateNagrodaBody = {
  id_organizatora?: number;
  pozycja?: number;
  nazwa?: string;
};

type DeleteNagrodaBody = {
  id_organizatora?: number;
};

async function zweryfikujDostepDoNagrody(
  idNagrody: number,
  idOrganizatora: number
) {
  if (!Number.isInteger(idNagrody) || idNagrody <= 0) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Nieprawidłowe ID nagrody" },
        { status: 400 }
      ),
    };
  }

  if (!Number.isInteger(idOrganizatora) || idOrganizatora <= 0) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Wymagane jest podanie poprawnego id_organizatora" },
        { status: 400 }
      ),
    };
  }

  // 1. Sprawdzenie użytkownika i roli Organizator
  const organizator = await prisma.uzytkownicy.findUnique({
    where: { id_uzytkownika: idOrganizatora },
    select: {
      id_uzytkownika: true,
      rola: { select: { nazwa_roli: true } },
    },
  });

  if (!organizator) {
    return {
      error: NextResponse.json(
        { ok: false, error: `Użytkownik o ID ${idOrganizatora} nie istnieje` },
        { status: 404 }
      ),
    };
  }

  if (organizator.rola.nazwa_roli !== "Organizator") {
    return {
      error: NextResponse.json(
        {
          ok: false,
          error: "Brak uprawnień. Tylko Organizator może zarządzać pulą nagród",
        },
        { status: 403 }
      ),
    };
  }

  // 2. Pobranie nagrody z bazy
  const nagroda = await prisma.nagrody.findUnique({
    where: { id_nagrody: idNagrody },
  });

  if (!nagroda) {
    return {
      error: NextResponse.json(
        { ok: false, error: `Nagroda o ID ${idNagrody} nie istnieje` },
        { status: 404 }
      ),
    };
  }

  // 3. Pobranie powiązanego turnieju i weryfikacja właściciela oraz statusu
  const turniej = await prisma.turnieje.findUnique({
    where: { id_turnieju: nagroda.id_turnieju },
    select: {
      id_turnieju: true,
      id_organizatora: true,
      nazwa_turnieju: true,
      status_turnieju: true,
    },
  });

  if (!turniej) {
    return {
      error: NextResponse.json(
        { ok: false, error: "Powiązany turniej nie istnieje w bazie" },
        { status: 404 }
      ),
    };
  }

  if (turniej.id_organizatora !== organizator.id_uzytkownika) {
    return {
      error: NextResponse.json(
        {
          ok: false,
          error: "Możesz edytować i usuwać nagrody wyłącznie w swoich turniejach",
        },
        { status: 403 }
      ),
    };
  }

  if (turniej.status_turnieju !== "Planowany") {
    return {
      error: NextResponse.json(
        {
          ok: false,
          error: `Edycja oraz usuwanie nagród są możliwe wyłącznie przed rozpoczęciem turnieju (wymagany status: 'Planowany', obecny: '${turniej.status_turnieju}')`,
        },
        { status: 400 }
      ),
    };
  }

  return { nagroda, turniej };
}

// Edycja nagrody
export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idNagrody = Number(id);
    const body = (await req.json()) as UpdateNagrodaBody;

    const { searchParams } = new URL(req.url);
    const idOrganizatora = Number(
      body.id_organizatora ?? searchParams.get("id_organizatora")
    );

    const weryfikacja = await zweryfikujDostepDoNagrody(
      idNagrody,
      idOrganizatora
    );
    if (weryfikacja.error) {
      return weryfikacja.error;
    }

    const { nagroda } = weryfikacja;

    if (body.pozycja === undefined && body.nazwa === undefined) {
      return NextResponse.json(
        {
          ok: false,
          error: "Podaj co najmniej jedno pole do aktualizacji: pozycja lub nazwa",
        },
        { status: 400 }
      );
    }

    const daneDoAktualizacji: { pozycja?: number; nazwa?: string } = {};

    if (body.nazwa !== undefined) {
      const nowaNazwa = body.nazwa.trim();
      if (!nowaNazwa) {
        return NextResponse.json(
          { ok: false, error: "Nazwa nagrody nie może być pusta" },
          { status: 400 }
        );
      }
      daneDoAktualizacji.nazwa = nowaNazwa;
    }

    if (body.pozycja !== undefined) {
      const nowaPozycja = Number(body.pozycja);
      if (!Number.isInteger(nowaPozycja) || nowaPozycja < 1) {
        return NextResponse.json(
          {
            ok: false,
            error: "Pozycja nagrody musi być liczbą całkowitą >= 1",
          },
          { status: 400 }
        );
      }

      // Sprawdzenie, czy inna nagroda w tym turnieju nie zajmuje już tej pozycji
      const zajetaPozycja = await prisma.nagrody.findFirst({
        where: {
          id_turnieju: nagroda.id_turnieju,
          pozycja: nowaPozycja,
          id_nagrody: { not: idNagrody },
        },
      });

      if (zajetaPozycja) {
        return NextResponse.json(
          {
            ok: false,
            error: `Pozycja #${nowaPozycja} jest już przypisana do innej nagrody w tym turnieju`,
          },
          { status: 409 }
        );
      }

      daneDoAktualizacji.pozycja = nowaPozycja;
    }

    const zaktualizowanaNagroda = await prisma.nagrody.update({
      where: { id_nagrody: idNagrody },
      data: daneDoAktualizacji,
    });

    return NextResponse.json(
      { ok: true, nagroda: zaktualizowanaNagroda },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/nagrody/[id] error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas aktualizacji nagrody" },
      { status: 500 }
    );
  }
}

// Usunięcie nagrody
export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idNagrody = Number(id);

    const body = (await req.json().catch(() => ({}))) as DeleteNagrodaBody;
    const { searchParams } = new URL(req.url);
    const idOrganizatora = Number(
      body.id_organizatora ?? searchParams.get("id_organizatora")
    );

    const weryfikacja = await zweryfikujDostepDoNagrody(
      idNagrody,
      idOrganizatora
    );
    if (weryfikacja.error) {
      return weryfikacja.error;
    }

    const { nagroda } = weryfikacja;

    // turniej musi posiadać co najmniej 2 nagrody
    const liczbaNagrodWTurnieju = await prisma.nagrody.count({
      where: { id_turnieju: nagroda.id_turnieju },
    });

    if (liczbaNagrodWTurnieju <= 2) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Nie można usunąć nagrody — turniej musi posiadać co najmniej 2 odrębne pozycje nagrodowe (wymóg WNF.05)",
        },
        { status: 400 }
      );
    }

    await prisma.nagrody.delete({
      where: { id_nagrody: idNagrody },
    });

    return NextResponse.json(
      {
        ok: true,
        message: `Nagroda #${idNagrody} została usunięta`,
        deletedId: idNagrody,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("DELETE /api/nagrody/[id] error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas usuwania nagrody" },
      { status: 500 }
    );
  }
}