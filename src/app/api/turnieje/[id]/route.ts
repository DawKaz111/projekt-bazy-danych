// app/api/turnieje/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type UpdateStatusTurniejuBody = {
  id_organizatora?: number;
  status_turnieju?: string;
};

const DOZWOLONE_STATUSY = ["Planowany", "W trakcie", "Zakonczony"];

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const idTurnieju = Number(id);
    const body = (await req.json()) as UpdateStatusTurniejuBody;

    const idOrganizatora = Number(body.id_organizatora);
    const nowyStatus = body.status_turnieju?.trim();

    if (!Number.isInteger(idTurnieju) || idTurnieju <= 0) {
      return NextResponse.json(
        { ok: false, error: "Nieprawidłowe ID turnieju" },
        { status: 400 }
      );
    }

    if (!idOrganizatora || !nowyStatus || !DOZWOLONE_STATUSY.includes(nowyStatus)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Wymagane pola to: id_organizatora oraz status_turnieju (${DOZWOLONE_STATUSY.join(", ")})`,
        },
        { status: 400 }
      );
    }

    const turniej = await prisma.turnieje.findUnique({
      where: { id_turnieju: idTurnieju },
      select: {
        id_turnieju: true,
        id_organizatora: true,
        status_turnieju: true,
      },
    });

    if (!turniej) {
      return NextResponse.json(
        { ok: false, error: `Turniej o ID ${idTurnieju} nie istnieje` },
        { status: 404 }
      );
    }

    if (turniej.id_organizatora !== idOrganizatora) {
      return NextResponse.json(
        {
          ok: false,
          error: "Brak uprawnień. Możesz zmieniać status wyłącznie własnych turniejów",
        },
        { status: 403 }
      );
    }

    if (turniej.status_turnieju === "Zakonczony" && nowyStatus !== "Zakonczony") {
      return NextResponse.json(
        {
          ok: false,
          error: "Nie można cofnąć statusu turnieju, który został już zakończony",
        },
        { status: 400 }
      );
    }

    const zaktualizowanyTurniej = await prisma.turnieje.update({
      where: { id_turnieju: idTurnieju },
      data: { status_turnieju: nowyStatus },
    });

    return NextResponse.json(
      { ok: true, turniej: zaktualizowanyTurniej },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/turnieje/[id] error:", error);
    return NextResponse.json(
      { ok: false, error: "Błąd serwera podczas zmiany statusu turnieju" },
      { status: 500 }
    );
  }
}