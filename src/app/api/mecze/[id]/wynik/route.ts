// app/api/mecze/[id]/wynik/route.ts
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type StatystykaGraczaInput = {
  id_uzytkownika: number;
  zabojstwa: number;
  zgony: number;
  asysty: number;
};

type ZatwierdzWynikBody = {
  id_organizatora?: number;
  id_zwyciezcy?: number;
  statystyki?: StatystykaGraczaInput[];
};

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idMeczu = Number(id);

    if (!Number.isInteger(idMeczu) || idMeczu <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nieprawidłowe ID meczu" },
        { status: 400 }
      );
    }

    const body = (await req.json()) as ZatwierdzWynikBody;
    const idOrganizatora = Number(body.id_organizatora);
    const idZwyciezcy = Number(body.id_zwyciezcy);
    const statystykiInput = Array.isArray(body.statystyki) ? body.statystyki : [];

    // 1. Walidacja podstawowych pól wejściowych
    if (!Number.isInteger(idOrganizatora) || idOrganizatora <= 0) {
      return NextResponse.json(
        { ok: false, error: "Wymagane jest podanie poprawnego id_organizatora" },
        { status: 400 }
      );
    }

    if (!Number.isInteger(idZwyciezcy) || idZwyciezcy <= 0) {
      return NextResponse.json(
        { ok: false, error: "Wybierz zwycięską drużynę (id_zwyciezcy)" },
        { status: 400 }
      );
    }

    // 2. Weryfikacja roli Organizator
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
          error: "Brak uprawnień. Tylko Organizator może zatwierdzać wyniki meczów",
        },
        { status: 403 }
      );
    }

    // 3. Pobranie meczu i powiązanego turnieju
    const mecz = await prisma.mecze.findUnique({
      where: { id_meczu: idMeczu },
      select: {
        id_meczu: true,
        id_turnieju: true,
        id_druzyny_1: true,
        id_druzyny_2: true,
        id_zwyciezcy: true,
        etap: true,
        status_meczu: true,
      },
    });

    if (!mecz) {
      return NextResponse.json(
        { ok: false, error: `Mecz o ID ${idMeczu} nie istnieje` },
        { status: 404 }
      );
    }

    const turniej = await prisma.turnieje.findUnique({
      where: { id_turnieju: mecz.id_turnieju },
      select: {
        id_turnieju: true,
        id_organizatora: true,
        status_turnieju: true,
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
          error: "Możesz zatwierdzać wyniki wyłącznie w turniejach utworzonych przez siebie",
        },
        { status: 403 }
      );
    }

    if (mecz.status_meczu === "Zakonczony" || mecz.id_zwyciezcy !== null) {
      return NextResponse.json(
        {
          ok: false,
          error: "Wynik tego meczu został już wcześniej zatwierdzony",
        },
        { status: 409 }
      );
    }

    // 4. Walidacja czy zwycięzca należy do tego spotkania
    if (idZwyciezcy !== mecz.id_druzyny_1 && idZwyciezcy !== mecz.id_druzyny_2) {
      return NextResponse.json(
        {
          ok: false,
          error: "Zwycięzca musi być jedną z dwóch drużyn biorących udział w tym meczu",
        },
        { status: 400 }
      );
    }

    // 5. Walidacja statystyk graczy
    const uzyteIdGraczy = new Set<number>();
    const znormalizowaneStatystyki: StatystykaGraczaInput[] = [];

    for (const s of statystykiInput) {
      const idUzytkownika = Number(s.id_uzytkownika);
      const zabojstwa = Number(s.zabojstwa);
      const zgony = Number(s.zgony);
      const asysty = Number(s.asysty);

      if (
        !Number.isInteger(idUzytkownika) ||
        idUzytkownika <= 0 ||
        !Number.isInteger(zabojstwa) ||
        zabojstwa < 0 ||
        !Number.isInteger(zgony) ||
        zgony < 0 ||
        !Number.isInteger(asysty) ||
        asysty < 0
      ) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Każdy wpis statystyk musi zawierać poprawne id_uzytkownika oraz nieujemne liczby całkowite (zabojstwa, zgony, asysty >= 0)",
          },
          { status: 400 }
        );
      }

      if (uzyteIdGraczy.has(idUzytkownika)) {
        return NextResponse.json(
          {
            ok: false,
            error: `Zduplikowane statystyki dla gracza o ID ${idUzytkownika}`,
          },
          { status: 400 }
        );
      }
      uzyteIdGraczy.add(idUzytkownika);

      znormalizowaneStatystyki.push({
        id_uzytkownika: idUzytkownika,
        zabojstwa,
        zgony,
        asysty,
      });
    }

    // Sprawdzenie, czy podani gracze istnieją i należą do jednej z dwóch drużyn w meczu
    if (znormalizowaneStatystyki.length > 0) {
      const graczeWBazie = await prisma.uzytkownicy.findMany({
        where: {
          id_uzytkownika: { in: Array.from(uzyteIdGraczy) },
        },
        select: {
          id_uzytkownika: true,
          nick: true,
          id_druzyny: true,
        },
      });

      if (graczeWBazie.length !== znormalizowaneStatystyki.length) {
        return NextResponse.json(
          {
            ok: false,
            error: "Jeden lub więcej graczy ze statystyk nie istnieje w bazie danych",
          },
          { status: 404 }
        );
      }

      const spozaMeczu = graczeWBazie.find(
        (g) =>
          g.id_druzyny !== mecz.id_druzyny_1 && g.id_druzyny !== mecz.id_druzyny_2
      );

      if (spozaMeczu) {
        return NextResponse.json(
          {
            ok: false,
            error: `Gracz „${spozaMeczu.nick}” nie należy do żadnej z drużyn rozgrywających ten mecz`,
          },
          { status: 400 }
        );
      }
    }

    const idPrzegranejDruzyny =
      idZwyciezcy === mecz.id_druzyny_1 ? mecz.id_druzyny_2 : mecz.id_druzyny_1;

    const czyWielkiFinal =
      mecz.etap.toLowerCase().includes("finał") &&
      !mecz.etap.toLowerCase().includes("ćwierć") &&
      !mecz.etap.toLowerCase().includes("pół");

    // 6. Mecze -> Statystyki_meczu (-> Nagrody i Turnieje przy Wielkim Finale)
    const wynikTransakcji = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const zaktualizowanyMecz = await tx.mecze.update({
          where: { id_meczu: idMeczu },
          data: {
            id_zwyciezcy: idZwyciezcy,
            status_meczu: "Zakonczony",
          },
        });

        if (znormalizowaneStatystyki.length > 0) {
          await tx.statystyki_meczu.createMany({
            data: znormalizowaneStatystyki.map((s) => ({
              id_meczu: idMeczu,
              id_uzytkownika: s.id_uzytkownika,
              zabojstwa: s.zabojstwa,
              zgony: s.zgony,
              asysty: s.asysty,
            })),
          });
        }

        // Jeśli mecz był Wielkim Finałem (diagram BPMN), przypisz nagrody 1. i 2. miejsca oraz zakończ turniej
        if (czyWielkiFinal) {
          await tx.nagrody.updateMany({
            where: { id_turnieju: mecz.id_turnieju, pozycja: 1 },
            data: { id_wygranej_druzyny: idZwyciezcy },
          });

          await tx.nagrody.updateMany({
            where: { id_turnieju: mecz.id_turnieju, pozycja: 2 },
            data: { id_wygranej_druzyny: idPrzegranejDruzyny },
          });

          await tx.turnieje.update({
            where: { id_turnieju: mecz.id_turnieju },
            data: { status_turnieju: "Zakonczony" },
          });
        }

        return {
          mecz: zaktualizowanyMecz,
          zapisanoStatystyk: znormalizowaneStatystyki.length,
          turniejZakonczony: czyWielkiFinal,
        };
      }
    );

    return NextResponse.json({ ok: true, ...wynikTransakcji }, { status: 200 });
  } catch (error) {
    console.error("POST /api/mecze/[id]/wynik error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd transakcji podczas zatwierdzania wyniku meczu" },
      { status: 500 }
    );
  }
}