// app/api/mecze/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type CreateMeczBody = {
  id_organizatora: number;
  id_turnieju: number;
  id_druzyny_1: number;
  id_druzyny_2: number;
  etap: string;
  kod_gry?: string;
  data_rozpoczecia: string;
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status");
    const limitParam = Number(searchParams.get("limit") || 6);

    const whereClause = statusParam ? { status_meczu: statusParam } : {};

    const mecze = await prisma.mecze.findMany({
      where: whereClause,
      orderBy: {
        data_rozpoczecia: statusParam === "Zakonczony" ? "desc" : "asc",
      },
      take: Number.isInteger(limitParam) && limitParam > 0 ? limitParam : 6,
      select: {
        id_meczu: true,
        id_turnieju: true,
        id_druzyny_1: true,
        id_druzyny_2: true,
        id_zwyciezcy: true,
        etap: true,
        data_rozpoczecia: true,
        status_meczu: true,
      },
    });

    if (mecze.length === 0) {
      return NextResponse.json({ ok: true, mecze: [] }, { status: 200 });
    }

    const turniejeIds = Array.from(new Set(mecze.map((m) => m.id_turnieju)));
    const druzynyIds = Array.from(
      new Set(mecze.flatMap((m) => [m.id_druzyny_1, m.id_druzyny_2]))
    );

    const [turnieje, druzyny] = await Promise.all([
      prisma.turnieje.findMany({
        where: { id_turnieju: { in: turniejeIds } },
        select: { id_turnieju: true, nazwa_turnieju: true },
      }),
      prisma.druzyny.findMany({
        where: { id_druzyny: { in: druzynyIds } },
        select: { id_druzyny: true, nazwa_druzyny: true, tag_druzyny: true },
      }),
    ]);

    const mapaTurniejow = new Map(
      turnieje.map((t) => [t.id_turnieju, t.nazwa_turnieju])
    );
    const mapaDruzyn = new Map(druzyny.map((d) => [d.id_druzyny, d]));

    const wynik = mecze.map((m) => ({
      id_meczu: m.id_meczu,
      id_turnieju: m.id_turnieju,
      nazwa_turnieju:
        mapaTurniejow.get(m.id_turnieju) ?? `Turniej #${m.id_turnieju}`,
      etap: m.etap,
      data_rozpoczecia: m.data_rozpoczecia,
      status_meczu: m.status_meczu,
      id_zwyciezcy: m.id_zwyciezcy,
      druzyna_1: mapaDruzyn.get(m.id_druzyny_1) ?? {
        id_druzyny: m.id_druzyny_1,
        nazwa_druzyny: `Drużyna #${m.id_druzyny_1}`,
        tag_druzyny: "T1",
      },
      druzyna_2: mapaDruzyn.get(m.id_druzyny_2) ?? {
        id_druzyny: m.id_druzyny_2,
        nazwa_druzyny: `Drużyna #${m.id_druzyny_2}`,
        tag_druzyny: "T2",
      },
    }));

    return NextResponse.json({ ok: true, mecze: wynik }, { status: 200 });
  } catch (error) {
    console.error("GET /api/mecze error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd podczas pobierania listy meczów" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreateMeczBody;

    const idOrganizatora = Number(body.id_organizatora);
    const idTurnieju = Number(body.id_turnieju);
    const idDruzyny1 = Number(body.id_druzyny_1);
    const idDruzyny2 = Number(body.id_druzyny_2);
    const etap = body.etap?.trim();
    const kodGry = body.kod_gry?.trim() || "";

    // 1. Walidacja wymaganych pól
    if (
      !idOrganizatora ||
      !idTurnieju ||
      !idDruzyny1 ||
      !idDruzyny2 ||
      !etap ||
      !body.data_rozpoczecia
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Wymagane pola to: turniej, dwie drużyny, etap oraz data rozpoczęcia meczu",
        },
        { status: 400 }
      );
    }

    // 2. Walidacja różnych drużyn
    if (idDruzyny1 === idDruzyny2) {
      return NextResponse.json(
        { ok: false, error: "Drużyna nie może rozegrać meczu sama ze sobą" },
        { status: 400 }
      );
    }

    const dataMeczu = new Date(body.data_rozpoczecia);
    if (isNaN(dataMeczu.getTime())) {
      return NextResponse.json(
        { ok: false, error: "Podano nieprawidłowy format daty i godziny meczu" },
        { status: 400 }
      );
    }

    // 3. Weryfikacja roli Organizator
    const organizator = await prisma.uzytkownicy.findUnique({
      where: { id_uzytkownika: idOrganizatora },
      select: {
        id_uzytkownika: true,
        rola: { select: { nazwa_roli: true } },
      },
    });

    if (!organizator || organizator.rola.nazwa_roli !== "Organizator") {
      return NextResponse.json(
        { ok: false, error: "Brak uprawnień. Tylko Organizator może tworzyć mecze" },
        { status: 403 }
      );
    }

    // 4. Pobranie turnieju i sprawdzenie własności oraz ram czasowych
    const turniej = await prisma.turnieje.findUnique({
      where: { id_turnieju: idTurnieju },
      select: {
        id_turnieju: true,
        id_organizatora: true,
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

    if (turniej.id_organizatora !== organizator.id_uzytkownika) {
      return NextResponse.json(
        {
          ok: false,
          error: "Możesz dodawać mecze wyłącznie do turniejów utworzonych przez siebie",
        },
        { status: 403 }
      );
    }

    if (turniej.status_turnieju === "Zakonczony") {
      return NextResponse.json(
        {
          ok: false,
          error: "Nie można dodać meczu do turnieju, który został już zakończony",
        },
        { status: 400 }
      );
    }

    // Ustawienie granic dnia dla dat rozpoczęcia i końca turnieju (00:00:00 - 23:59:59)
    const startTurnieju = new Date(turniej.data_rozpoczecia);
    startTurnieju.setHours(0, 0, 0, 0);

    if (turniej.data_konca) {
      const koniecTurnieju = new Date(turniej.data_konca);
      koniecTurnieju.setHours(23, 59, 59, 999);

      if (dataMeczu < startTurnieju || dataMeczu > koniecTurnieju) {
        return NextResponse.json(
          {
            ok: false,
            error: `Termin meczu musi mieścić się w czasie trwania turnieju (${turniej.data_rozpoczecia.toISOString().slice(0, 10)} – ${turniej.data_konca.toISOString().slice(0, 10)})`,
          },
          { status: 400 }
        );
      }
    } else if (dataMeczu < startTurnieju) {
      return NextResponse.json(
        {
          ok: false,
          error: `Termin meczu nie może być wcześniejszy niż data rozpoczęcia turnieju (${turniej.data_rozpoczecia.toISOString().slice(0, 10)})`,
        },
        { status: 400 }
      );
    }

    // 5. Weryfikacja istnienia obu drużyn w tabeli Druzyny
    const znalezioneDruzyny = await prisma.druzyny.findMany({
      where: { id_druzyny: { in: [idDruzyny1, idDruzyny2] } },
      select: { id_druzyny: true },
    });

    if (znalezioneDruzyny.length !== 2) {
      return NextResponse.json(
        { ok: false, error: "Jedna lub obie wybrane drużyny nie istnieją w bazie" },
        { status: 404 }
      );
    }

    const zaakceptowaneZgloszenia = await prisma.rejestracje.findMany({
      where: {
        id_turnieju: idTurnieju,
        id_druzyny: { in: [idDruzyny1, idDruzyny2] },
        status_rejestracji: { in: ["Zaakceptowana", "Zatwierdzona"] },
      },
      select: { id_druzyny: true },
    });

    const zaakceptowaneIds = new Set(
      zaakceptowaneZgloszenia.map((r) => r.id_druzyny)
    );

    if (!zaakceptowaneIds.has(idDruzyny1) || !zaakceptowaneIds.has(idDruzyny2)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Obie drużyny muszą mieć zaakceptowane zgłoszenie do tego turnieju przed utworzeniem meczu",
        },
        { status: 400 }
      );
    }

    // 6. Zapis meczu do tabeli Mecze
    const nowyMecz = await prisma.mecze.create({
      data: {
        id_turnieju: idTurnieju,
        id_druzyny_1: idDruzyny1,
        id_druzyny_2: idDruzyny2,
        id_zwyciezcy: null,
        etap,
        kod_gry: kodGry,
        data_rozpoczecia: dataMeczu,
        status_meczu: dataMeczu <= new Date() ? "W trakcie" : "Planowany",
      },
    });

    return NextResponse.json({ ok: true, mecz: nowyMecz }, { status: 201 });
  } catch (error) {
    console.error("POST /api/mecze error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas tworzenia meczu" },
      { status: 500 }
    );
  }
}