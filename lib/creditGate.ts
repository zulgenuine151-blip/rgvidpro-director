// Semakan baki kredit Swdbot SEBELUM job dicipta: user tanpa kredit cukup dapat mesej jelas,
// bukan job "failed" tanpa sebab (Dis 2026: akaun baru dengan baki 0 cuba Music Video / Social Content).
import { NextResponse } from "next/server";
import { credits as swdCredits } from "./swdbot";
import { estimateCredits, type CostModel } from "./cost";

/** Anggaran kredit untuk beberapa klip (setiap satu `secs[i]` saat) pada model & resolusi ini. */
export function estimateClips(m: CostModel | null | undefined, secs: number[], resolution?: string): number | null {
  let tot = 0;
  for (const s of secs) {
    const v = estimateCredits(m, s, resolution);
    if (v == null) return null;
    tot += v;
  }
  return Math.ceil(tot * 100) / 100;
}

/** Pulangkan respons 402 jika baki tidak cukup; null jika cukup / tidak dapat disemak (jangan halang). */
export async function creditGate(need: number | null, what = "this video"): Promise<NextResponse | null> {
  if (need == null || !(need > 0)) return null;
  let bal: number | null = null;
  try { bal = await swdCredits(); } catch { return null; }
  if (bal == null || !Number.isFinite(bal) || bal >= need) return null;
  const n = Math.ceil(need * 100) / 100, b = Math.floor(bal * 100) / 100;
  return NextResponse.json({
    error: `Not enough Swdbot credits — ${what} needs about ${n} credits, your balance is ${b}. Please top up your Swdbot account, then try again. Nothing was charged.`,
    needCredits: n, balance: b, topUp: true,
  }, { status: 402 });
}
