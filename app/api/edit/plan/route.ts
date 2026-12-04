import { NextResponse } from "next/server";
import { loadLivePrices } from "@/lib/livePrices";
import { editCandidates, FAMILIES, pickDuration, pickResolution } from "@/lib/editing";
import { estimateCredits } from "@/lib/cost";
import { credits } from "@/lib/swdbot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET ?family=seedance&seconds=5 → model edit yang sesuai (termurah dahulu) + baki kredit
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const family = FAMILIES.some((f) => f.key === q.get("family")) ? q.get("family")! : "lain";
  const seconds = Math.min(15, Math.max(1, Number(q.get("seconds")) || 5));
  const height = Math.max(0, Number(q.get("height")) || 480);
  try {
    await loadLivePrices(); // harga terkini dari Swdbot /api/v1/pricing
    const { sameFamily, list } = await editCandidates(family);
    let balance: number | null = null;
    try { balance = await credits(); } catch {}
    return NextResponse.json({
      family, sameFamily, balance,
      models: list.slice(0, 20).map((m) => { const d = pickDuration(m, seconds); const resolution = pickResolution(m, height); return { id: m.id, name: m.name, credits: estimateCredits(m, d, resolution), duration: d, resolution: resolution || null }; })
        .sort((a, b) => (a.credits ?? 9e9) - (b.credits ?? 9e9)),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
