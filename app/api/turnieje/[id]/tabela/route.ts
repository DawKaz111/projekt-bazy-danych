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

    // Pobranie rejestracji oraz meczów danego turnieju
    const [rejestracje, meczeTurnieju] = await Promise.all([
      prisma.rejestracje.findMany({
        where: { id_turnieju: idTurnieju },
        select: {
          id_druzyny: true,
          status_rejestracji: true,
        },
      }),
      prisma.mecze.findMany({
        where: { id_turnieju: idTurnieju },
        select: {
          id_druzyny_1: true,
          id_druzyny_2: true,
          id_zwyciezcy: true,
          status_meczu: true,
        },
      }),
    ]);

    // Zebranie wszystkich uczestniczących drużyn (zatwierdzonych w Rejestracje lub występujących w Mecze)
    const idDruzynSet = new Set<number>();

    const zaakceptowane = rejestracje.filter((r) =>
      ["Zaakceptowana", "Zatwierdzona"].includes(r.status_rejestracji)
    );
    const zrodloRejestracji =
      zaakceptowane.length > 0 ? zaakceptowane : rejestracje;

    for (const reg of zrodloRejestracji) {
      idDruzynSet.add(reg.id_druzyny);
    }

    for (const mecz of meczeTurnieju) {
      idDruzynSet.add(mecz.id_druzyny_1);
      idDruzynSet.add(mecz.id_druzyny_2);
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

    // Inicjalizacja statystyk dla każdej drużyny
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

    // Zliczanie punktów z zakończonych meczów (3 pkt za wygraną, 0 pkt za przegraną)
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

    // Sortowanie: punkty DESC -> wygrane DESC -> rozegrane ASC -> nazwa ASC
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