import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const roles = await prisma.role.findMany();
    return NextResponse.json({ ok: true, roles });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: "Blad polaczenia z baza" },
      { status: 500 }
    );
  }
}