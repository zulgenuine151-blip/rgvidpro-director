// Enjin Motion Transfer yang tersedia + anggaran kredit ikut panjang video & resolusi
import { NextResponse } from "next/server";
import { videoModels } from "@/lib/swdbot";
import { estimateCredits } from "@/lib/cost";
import { MOTION_ENGINES, getMotionTemplate } from "@/lib/motionTemplates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const t = getMotionTemplate(u.searchParams.get("tpl") || "");
  if (!t) return NextResponse.json({ error: "Unknown template" }, { status: 400 });
  const secIn = Math.max(4, Math.min(30, Number(u.searchParams.get("sec")) || 10));
  const all = await videoModels().catch(() => []);
  const engines = MOTION_ENGINES.filter((e) => e.modes.includes(t.mode)).flatMap((e) => {
    const m = all.find((x) => x.id === e.id);
    if (!m) return [];
    const sec = Math.min(secIn, e.maxSec);
    const est = Object.fromEntries(m.resolutions.map((r) => {
      const whole = Math.ceil(sec);
      // Harga ikut saat video: guna kadar sesaat dari senarai harga jika ada, jika tidak anggaran model
      const v = estimateCredits(m, whole, r) ?? (() => { const one = estimateCredits(m, 1, r); return one != null ? one * whole : null; })();
      return [r, v];
    }));
    return [{ id: e.id, label: e.label, note: e.note, maxSec: e.maxSec, sec, resolutions: m.resolutions, est }];
  });
  return NextResponse.json({ engines });
}
