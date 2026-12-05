import { NextResponse } from "next/server";
import { loadLivePrices } from "@/lib/livePrices";
import { audioCapable, filmModels, maxSceneSec, sceneCost } from "@/lib/film";
import { credits, audioRefParam } from "@/lib/swdbot";
import { groupOf, sortModels } from "@/lib/models";
import { currentOwner, NO_KEY } from "@/lib/userkey";
import { isCin, CIN_DRAFT, CIN_WALLET } from "@/lib/cinapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Model yang boleh jana babak 15 saat (termurah dahulu) + baki kredit pengguna
export async function GET() {
  if (!currentOwner()) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  try {
    await loadLivePrices(); // harga terkini dari Swdbot /api/v1/pricing
    const list = await filmModels();
    let balance: number | null = null;
    try { balance = await credits(); } catch {}
    return NextResponse.json({
      balance,
      cheapest: list.find((m) => !isCin(m.id))?.id ?? list[0]?.id ?? null,
      // Drama & Long Film: Seedance 2.5 Draft (kunci SWD Fix) dipilih secara lalai jika disambung
      preferred: list.some((m) => m.id === CIN_DRAFT) ? CIN_DRAFT : null,
      models: sortModels(list).map((m) => ({ id: m.id, name: m.name, group: groupOf(m.id), credits: m.credits, wallet: isCin(m.id) ? CIN_WALLET : undefined, maxSec: maxSceneSec(m),
        cost: Object.fromEntries([15, 30].flatMap((s) => m.resolutions.map((r) => [`${r}:${s}`, sceneCost(m, s, r)]))), resolutions: m.resolutions, maxImages: m.maxImages, audio: audioCapable(m), lipsync: !!audioRefParam(m) })),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
