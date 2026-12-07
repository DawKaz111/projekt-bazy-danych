// app/api/turnieje/[id]/tabela/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type WierszTabeli = {
  miejsce?: number;
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
  rozegrane: number;
  wygrane: number;
  przegrane: number;
  punkty: number;
};

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idTurnieju = Number(id);

    if (!Number.isInteger(idTurnieju) || idTurnieju <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nieprawidłowe ID turnieju" },
        { status: 400 }
      );
    }

    const turniej = await prisma.turnieje.findUnique({
      where: { id_turnieju: idTurnieju },
      select: {
        id_turnieju: true,
        nazwa_turnieju: true,
        status_turnieju: true,
        data_rozpoczecia: true,
        data_konca: true,
      },
    });

    if (!turniej) {
      return NextResponse.json(
        { ok: false, error: `Turniej o ID ${idTurnieju} nie istnieje` },
        { status: 404 }
      );
    }

    // Pobieramy wyłącznie mecze oraz zaakceptowane rejestracje z TEGO konkretnego turnieju
    const [meczeTurnieju, zaakceptowaneRejestracje] = await Promise.all([
      prisma.mecze.findMany({
        where: { id_turnieju: idTurnieju },
        select: {
          id_druzyny_1: true,
          id_druzyny_2: true,
          id_zwyciezcy: true,
          status_meczu: true,
        },
      }),
      prisma.rejestracje.findMany({
        where: {
          id_turnieju: idTurnieju,
          status_rejestracji: { in: ["Zaakceptowana", "Zatwierdzona"] },
        },
        select: {
          id_druzyny: true,
        },
      }),
    ]);

    // Zbieramy drużyny biorące udział w meczach tego turnieju (oraz ewentualne zaakceptowane zgłoszenia)
    const idDruzynSet = new Set<number>();

    for (const mecz of meczeTurnieju) {
      idDruzynSet.add(mecz.id_druzyny_1);
      idDruzynSet.add(mecz.id_druzyny_2);
    }

    for (const reg of zaakceptowaneRejestracje) {
      idDruzynSet.add(reg.id_druzyny);
    }

    if (idDruzynSet.size === 0) {
      return NextResponse.json(
        { ok: true, turniej, tabela: [] },
        { status: 200 }
      );
    }

    const druzyny = await prisma.druzyny.findMany({
      where: { id_druzyny: { in: Array.from(idDruzynSet) } },
      select: {
        id_druzyny: true,
        nazwa_druzyny: true,
        tag_druzyny: true,
      },
    });

    const statystyki = new Map<number, WierszTabeli>();
    for (const d of druzyny) {
      statystyki.set(d.id_druzyny, {
        id_druzyny: d.id_druzyny,
        nazwa_druzyny: d.nazwa_druzyny,
        tag_druzyny: d.tag_druzyny,
        rozegrane: 0,
        wygrane: 0,
        przegrane: 0,
        punkty: 0,
      });
    }

    // Zliczamy punkty wyłącznie z zakończonych meczów należących do wybranego id_turnieju
    for (const mecz of meczeTurnieju) {
      const czyZakonczony =
        mecz.status_meczu === "Zakonczony" || mecz.id_zwyciezcy !== null;

      if (!czyZakonczony) continue;

      const d1 = statystyki.get(mecz.id_druzyny_1);
      const d2 = statystyki.get(mecz.id_druzyny_2);

      if (d1) d1.rozegrane += 1;
      if (d2) d2.rozegrane += 1;

      if (mecz.id_zwyciezcy === mecz.id_druzyny_1) {
        if (d1) {
          d1.wygrane += 1;
          d1.punkty += 3;
        }
        if (d2) {
          d2.przegrane += 1;
        }
      } else if (mecz.id_zwyciezcy === mecz.id_druzyny_2) {
        if (d2) {
          d2.wygrane += 1;
          d2.punkty += 3;
        }
        if (d1) {
          d1.przegrane += 1;
        }
      }
    }

    const posortowanaTabela = Array.from(statystyki.values())
      .sort((a, b) => {
        if (b.punkty !== a.punkty) return b.punkty - a.punkty;
        if (b.wygrane !== a.wygrane) return b.wygrane - a.wygrane;
        if (a.rozegrane !== b.rozegrane) return a.rozegrane - b.rozegrane;
        return a.nazwa_druzyny.localeCompare(b.nazwa_druzyny, "pl");
      })
      .map((wiersz, index) => ({
        miejsce: index + 1,
        ...wiersz,
      }));

    return NextResponse.json(
      { ok: true, turniej, tabela: posortowanaTabela },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/turnieje/[id]/tabela error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas generowania tabeli punktowej turnieju" },
      { status: 500 }
    );
  }
}