// Muat harga video langsung dari Creator Portal Swdbot: GET /api/v1/pricing (awam, tanpa kunci).
// Disimpan 10 minit. Jika gagal, harga terakhir yang berjaya (atau jadual sandaran dalam prices.ts) digunakan.
import { setLivePrices, type Price } from "./prices";

const URL_PRICING = "https://api.swdbot.io/api/v1/pricing";
const TTL = 10 * 60 * 1000;
const g = globalThis as any;
const cache: { at: number; prices: Record<string, Price> | null; updated?: string; pending?: Promise<void> } =
  g.__rgLivePrices || (g.__rgLivePrices = { at: 0, prices: null });

const isRes = (t: string) => /^\d{3,4}p$/i.test(t) || /^[248]k$/i.test(t);
const isDur = (t: string) => /^\d{1,3}$/.test(t);

// Tukar format Swdbot → { sec: {res: kredit/saat}, job: {"res:saat" | "saat" | "res" | "job": kredit} }
// Pilihan dengan varian lain (cth "veo3.1-lite · 720p", "standard · false"): ambil varian pertama yang disenaraikan (paling asas).
export function convert(models: any[]): Record<string, Price> {
  const out: Record<string, Price> = {};
  for (const m of models || []) {
    if (String(m?.type) !== "video" || !Array.isArray(m?.prices) || !m.id) continue;
    let variant: string | null = null;
    const sec: Record<string, number> = {}, job: Record<string, number> = {};
    for (const p of m.prices) {
      const credits = Number(p?.credits);
      if (!Number.isFinite(credits)) continue;
      const toks = String(p?.option || "").split("·").map((t) => t.trim()).filter(Boolean);
      const res = toks.find(isRes)?.toLowerCase();
      const dur = toks.find(isDur);
      const rest = toks.filter((t) => !isRes(t) && !isDur(t) && !/^per job$/i.test(t)).join(" · ");
      if (rest) { if (variant == null) variant = rest; if (rest !== variant) continue; }
      if (p.per === "second") sec[res || "any"] = credits;
      else job[res && dur ? `${res}:${dur}` : dur || res || "job"] = credits;
    }
    const price: Price = {};
    if (Object.keys(sec).length) price.sec = sec;
    else if (Object.keys(job).length) price.job = job;
    if (price.sec || price.job) out[String(m.id)] = price;
  }
  return out;
}

export async function loadLivePrices(): Promise<Record<string, Price> | null> {
  if (cache.prices && Date.now() - cache.at < TTL) { setLivePrices(cache.prices); return cache.prices; }
  if (!cache.pending) {
    cache.pending = (async () => {
      try {
        const r = await fetch(URL_PRICING, { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        const prices = convert(d?.models);
        if (Object.keys(prices).length) { cache.prices = prices; cache.updated = d?.updated_at; }
      } catch { /* kekalkan harga terakhir / sandaran */ }
      cache.at = Date.now(); // jangan cuba semula setiap permintaan bila gagal
    })().finally(() => { cache.pending = undefined; });
  }
  await cache.pending;
  setLivePrices(cache.prices);
  return cache.prices;
}

export const livePricesUpdatedAt = () => cache.updated || null;
