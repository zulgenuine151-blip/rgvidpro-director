import { NextResponse } from "next/server";
import { editCandidates, FAMILIES, pickDuration } from "@/lib/editing";
import { credits } from "@/lib/swdbot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET ?family=seedance&seconds=5 → model edit yang sesuai (termurah dahulu) + baki kredit
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const family = FAMILIES.some((f) => f.key === q.get("family")) ? q.get("family")! : "lain";
  const seconds = Math.min(15, Math.max(1, Number(q.get("seconds")) || 5));
  try {
    const { sameFamily, list } = await editCandidates(family);
    let balance: number | null = null;
    try { balance = await credits(); } catch {}
    return NextResponse.json({
      family, sameFamily, balance,
      models: list.slice(0, 20).map((m) => ({ id: m.id, name: m.name, credits: m.credits, duration: pickDuration(m, seconds) })),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
