// app/api/mecze/nadchodzace/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    // 5 najbliższych meczów posortowanych po dacie rozpoczęcia rosnąco
    await prisma.mecze.updateMany({
      where: {
        status_meczu: "Planowany",
        id_zwyciezcy: null,
        data_rozpoczecia: {
          lte: new Date(),
        },
      },
      data: {
        status_meczu: "W trakcie",
      },
    });

    const nadchodzaceMecze = await prisma.mecze.findMany({
      where: {
        status_meczu: {
          in: ["Planowany", "W trakcie"],
        },
      },
      orderBy: {
        data_rozpoczecia: "asc",
      },
      take: 6,
      select: {
        id_meczu: true,
        id_turnieju: true,
        id_druzyny_1: true,
        id_druzyny_2: true,
        etap: true,
        data_rozpoczecia: true,
        status_meczu: true,
      },
    });

    if (nadchodzaceMecze.length === 0) {
      return NextResponse.json({ ok: true, mecze: [] }, { status: 200 });
    }

    // Pobranie powiązanych turniejów i drużyn
    const turniejeIds = Array.from(
      new Set(nadchodzaceMecze.map((m) => m.id_turnieju))
    );
    const druzynyIds = Array.from(
      new Set(
        nadchodzaceMecze.flatMap((m) => [m.id_druzyny_1, m.id_druzyny_2])
      )
    );

    const [turnieje, druzyny] = await Promise.all([
      prisma.turnieje.findMany({
        where: { id_turnieju: { in: turniejeIds } },
        select: {
          id_turnieju: true,
          nazwa_turnieju: true,
        },
      }),
      prisma.druzyny.findMany({
        where: { id_druzyny: { in: druzynyIds } },
        select: {
          id_druzyny: true,
          nazwa_druzyny: true,
          tag_druzyny: true,
        },
      }),
    ]);

    const mapaTurniejow = new Map(
      turnieje.map((t) => [t.id_turnieju, t.nazwa_turnieju])
    );
    const mapaDruzyn = new Map(druzyny.map((d) => [d.id_druzyny, d]));

    const wynik = nadchodzaceMecze.map((m) => {
      const d1 = mapaDruzyn.get(m.id_druzyny_1);
      const d2 = mapaDruzyn.get(m.id_druzyny_2);

      return {
        id_meczu: m.id_meczu,
        id_turnieju: m.id_turnieju,
        nazwa_turnieju:
          mapaTurniejow.get(m.id_turnieju) ?? `Turniej #${m.id_turnieju}`,
        etap: m.etap,
        data_rozpoczecia: m.data_rozpoczecia,
        status_meczu: m.status_meczu,
        druzyna_1: d1 ?? {
          id_druzyny: m.id_druzyny_1,
          nazwa_druzyny: `Drużyna #${m.id_druzyny_1}`,
          tag_druzyny: "T1",
        },
        druzyna_2: d2 ?? {
          id_druzyny: m.id_druzyny_2,
          nazwa_druzyny: `Drużyna #${m.id_druzyny_2}`,
          tag_druzyny: "T2",
        },
      };
    });

    return NextResponse.json({ ok: true, mecze: wynik }, { status: 200 });
  } catch (error) {
    console.error("GET /api/mecze/nadchodzace error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas pobierania 5 najbliższych meczów" },
      { status: 500 }
    );
  }
}