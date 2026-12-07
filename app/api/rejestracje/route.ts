// app/api/rejestracje/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type CreateRejestracjaBody = {
  id_trenera?: number;
  id_turnieju?: number;
};

//pobieranie zgłoszeń (dla Trenera, Organizatora lub konkretnego turnieju)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const idTurniejuParam = searchParams.get("id_turnieju");
    const idDruzynyParam = searchParams.get("id_druzyny");
    const idOrganizatoraParam = searchParams.get("id_organizatora");

    let dozwoloneTurniejeIds: number[] | null = null;

    if (idOrganizatoraParam) {
      const idOrg = Number(idOrganizatoraParam);
      if (!Number.isInteger(idOrg) || idOrg <= 0) {
        return NextResponse.json(
          { ok: false, error: "Nieprawidłowe id_organizatora" },
          { status: 400 }
        );
      }

      const turniejeOrg = await prisma.turnieje.findMany({
        where: { id_organizatora: idOrg },
        select: { id_turnieju: true },
      });

      dozwoloneTurniejeIds = turniejeOrg.map((t) => t.id_turnieju);
      if (dozwoloneTurniejeIds.length === 0) {
        return NextResponse.json({ ok: true, rejestracje: [] }, { status: 200 });
      }
    }

    const whereClause: {
      id_turnieju?: number | { in: number[] };
      id_druzyny?: number;
    } = {};

    if (idTurniejuParam) {
      const idTurnieju = Number(idTurniejuParam);
      if (!Number.isInteger(idTurnieju) || idTurnieju <= 0) {
        return NextResponse.json(
          { ok: false, error: "Nieprawidłowe id_turnieju" },
          { status: 400 }
        );
      }
      whereClause.id_turnieju = idTurnieju;
    } else if (dozwoloneTurniejeIds !== null) {
      whereClause.id_turnieju = { in: dozwoloneTurniejeIds };
    }

    if (idDruzynyParam) {
      const idDruzyny = Number(idDruzynyParam);
      if (!Number.isInteger(idDruzyny) || idDruzyny <= 0) {
        return NextResponse.json(
          { ok: false, error: "Nieprawidłowe id_druzyny" },
          { status: 400 }
        );
      }
      whereClause.id_druzyny = idDruzyny;
    }

    const rejestracje = await prisma.rejestracje.findMany({
      where: whereClause,
      orderBy: [{ id_turnieju: "desc" }, { id_druzyny: "desc" }],
      select: {
        id_turnieju: true,
        id_druzyny: true,
        status_rejestracji: true,
        powod_odrzucenia: true,
      },
    });

    if (rejestracje.length === 0) {
      return NextResponse.json({ ok: true, rejestracje: [] }, { status: 200 });
    }

    const turniejeIds = Array.from(
      new Set(rejestracje.map((r) => r.id_turnieju))
    );
    const druzynyIds = Array.from(new Set(rejestracje.map((r) => r.id_druzyny)));

    const [turnieje, druzyny, czlonkowie] = await Promise.all([
      prisma.turnieje.findMany({
        where: { id_turnieju: { in: turniejeIds } },
        select: {
          id_turnieju: true,
          nazwa_turnieju: true,
          status_turnieju: true,
          data_rozpoczecia: true,
          id_ustawien: true,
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
      prisma.uzytkownicy.findMany({
        where: { id_druzyny: { in: druzynyIds } },
        select: {
          id_druzyny: true,
          nick: true,
          rola: { select: { nazwa_roli: true } },
        },
      }),
    ]);

    const mapaTurniejow = new Map(turnieje.map((t) => [t.id_turnieju, t]));
    const mapaDruzyn = new Map(druzyny.map((d) => [d.id_druzyny, d]));

    const wynik = rejestracje.map((r) => {
      const turniej = mapaTurniejow.get(r.id_turnieju);
      const druzyna = mapaDruzyn.get(r.id_druzyny);
      const osobyWDruzynie = czlonkowie.filter(
        (c) => c.id_druzyny === r.id_druzyny
      );
      const trener = osobyWDruzynie.find((c) => c.rola.nazwa_roli === "Trener");
      const liczbaGraczy = osobyWDruzynie.filter(
        (c) => c.rola.nazwa_roli === "Gracz"
      ).length;

      return {
        id_rejestracji: `${r.id_turnieju}-${r.id_druzyny}`,
        id_turnieju: r.id_turnieju,
        nazwa_turnieju:
          turniej?.nazwa_turnieju ?? `Turniej #${r.id_turnieju}`,
        status_turnieju: turniej?.status_turnieju ?? "Nieznany",
        data_rozpoczecia: turniej?.data_rozpoczecia ?? null,
        id_druzyny: r.id_druzyny,
        nazwa_druzyny: druzyna?.nazwa_druzyny ?? `Drużyna #${r.id_druzyny}`,
        tag_druzyny: druzyna?.tag_druzyny ?? "TEAM",
        trener_nick: trener?.nick ?? "Brak",
        liczba_graczy: liczbaGraczy,
        status_rejestracji: r.status_rejestracji,
        powod_odrzucenia: r.powod_odrzucenia ?? null,
      };
    });

    return NextResponse.json({ ok: true, rejestracje: wynik }, { status: 200 });
  } catch (error) {
    console.error("GET /api/rejestracje error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas pobierania zgłoszeń" },
      { status: 500 }
    );
  }
}

// zgłoszenie drużyny przez Trenera do turnieju
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreateRejestracjaBody;
    const idTrenera = Number(body.id_trenera);
    const idTurnieju = Number(body.id_turnieju);

    if (
      !Number.isInteger(idTrenera) ||
      idTrenera <= 0 ||
      !Number.isInteger(idTurnieju) ||
      idTurnieju <= 0
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Wymagane pola to: id_trenera oraz id_turnieju",
        },
        { status: 400 }
      );
    }

    // 1. Weryfikacja konta, roli Trener oraz posiadanej drużyny
    const trener = await prisma.uzytkownicy.findUnique({
      where: { id_uzytkownika: idTrenera },
      select: {
        id_uzytkownika: true,
        id_druzyny: true,
        rola: { select: { nazwa_roli: true } },
      },
    });

    if (!trener) {
      return NextResponse.json(
        { ok: false, error: `Użytkownik o ID ${idTrenera} nie istnieje` },
        { status: 404 }
      );
    }

    if (trener.rola.nazwa_roli !== "Trener") {
      return NextResponse.json(
        {
          ok: false,
          error: "Brak uprawnień. Tylko Trener może zgłosić drużynę do turnieju",
        },
        { status: 403 }
      );
    }

    if (trener.id_druzyny === null) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Nie posiadasz jeszcze drużyny. Utwórz zespół przed zgłoszeniem się do turnieju",
        },
        { status: 400 }
      );
    }

    const idDruzyny = trener.id_druzyny;

    // 2. Weryfikacja turnieju i jego statusu
    const turniej = await prisma.turnieje.findUnique({
      where: { id_turnieju: idTurnieju },
      select: {
        id_turnieju: true,
        nazwa_turnieju: true,
        status_turnieju: true,
        id_ustawien: true,
      },
    });

    if (!turniej) {
      return NextResponse.json(
        { ok: false, error: `Turniej o ID ${idTurnieju} nie istnieje` },
        { status: 404 }
      );
    }

    if (turniej.status_turnieju !== "Planowany") {
      return NextResponse.json(
        {
          ok: false,
          error: `Rejestracja do turnieju „${turniej.nazwa_turnieju}” jest zamknięta (obecny status: ${turniej.status_turnieju})`,
        },
        { status: 400 }
      );
    }

    // 3. Sprawdzenie czy drużyna ma już rekord w Rejestracje dla tego turnieju
    const istniejaceZgloszenie = await prisma.rejestracje.findFirst({
      where: {
        id_turnieju: idTurnieju,
        id_druzyny: idDruzyny,
      },
    });

    if (istniejaceZgloszenie) {
      return NextResponse.json(
        {
          ok: false,
          error:
            istniejaceZgloszenie.status_rejestracji === "Zaakceptowana"
              ? "Twoja drużyna jest już zaakceptowanym uczestnikiem tego turnieju"
              : istniejaceZgloszenie.status_rejestracji === "Odrzucona"
              ? "Zgłoszenie Twojej drużyny do tego turnieju zostało wcześniej odrzucone"
              : "Zgłoszenie Twojej drużyny do tego turnieju oczekuje już na decyzję Organizatora",
        },
        { status: 409 }
      );
    }

    // 4. Sprawdzenie limitu miejsc z tabeli Ustawienia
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
          error: `Brak wolnych miejsc w turnieju (osiągnięto limit ${ustawienia.liczba_druzyn} drużyn)`,
        },
        { status: 400 }
      );
    }

    // 5. Zapis nowego zgłoszenia ze statusem 'Oczekujaca'
    const nowaRejestracja = await prisma.rejestracje.create({
      data: {
        id_turnieju: idTurnieju,
        id_druzyny: idDruzyny,
        status_rejestracji: "Oczekujaca",
      },
    });

    return NextResponse.json(
      { ok: true, rejestracja: nowaRejestracja },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/rejestracje error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas wysyłania zgłoszenia" },
      { status: 500 }
    );
  }
}