// Harga video Swdbot dalam KREDIT (1 kredit = RM0.25).
// Sumber utama: GET https://api.swdbot.io/api/v1/pricing (lib/livePrices.ts, dimuat semula setiap 10 minit).
// Jadual PRICES di bawah hanya SANDARAN jika endpoint itu tidak dapat dicapai (disalin dari /harga, 4 Dis 2026).
// Disahkan dengan caj sebenar: seedance-2-5-flash 480p 60 s = 19.08 (0.318/s), seedance-2-0-mini 480p 5 s = 0.65 (0.130/s).
// Kemas kini jadual ini bila harga di /harga berubah.
//   sec: kredit SESAAT ikut resolusi · job: kredit SETIAP JOB ikut "resolusi:saat", "saat" atau "job"
export type Price = { sec?: Record<string, number>; job?: Record<string, number> };

export const PRICES_UPDATED = "2026-12-04";

export const PRICES: Record<string, Price> = {
  "flux-3-max-video": { sec: { "720p": 2.767, "1080p": 4.71 } },
  "flux-3-video": { sec: { "720p": 5.617, "1080p": 9.433 } },
  "gemini-omni-1-1-flash": { job: {
    "360p:4": 4.946, "360p:6": 6.595, "360p:8": 8.243, "360p:10": 9.892,
    "720p:4": 4.946, "720p:6": 6.595, "720p:8": 8.243, "720p:10": 9.892,
    "1080p:4": 4.946, "1080p:6": 6.595, "1080p:8": 8.243, "1080p:10": 9.892,
    "4k:4": 11.54, "4k:6": 13.189, "4k:8": 14.838, "4k:10": 16.486 } },
  "gemini-omni-1-2-flash": { sec: { "360p": 0.601, "720p": 1.825, "1080p": 2.732 } },
  "grok-imagine": { job: { "6": 3.286, "10": 4.381 } },
  "grok-imagine-video-1-5": { sec: { "480p": 1.578, "720p": 2.744 } },
  "happy-horse-1-1": { sec: { "720p": 2.402, "1080p": 3.062 } },
  "kling-2-5-turbo-pro": { job: { "5": 4.71, "10": 9.421 } },
  "kling-4-0": { sec: { "720p": 0.165, "1080p": 0.648 } },
  "kling-4-0-flash": { sec: { "720p": 2.096 } },
  "kling-4-0-plus": { sec: { "720p": 0.165, "1080p": 0.648 } },
  "kling-4-0-pro": { sec: { "720p": 3.109, "1080p": 4.64 } },
  "minimax-h3": { sec: { "768p": 0.447 } },
  "minimax-h3-max": { sec: { "768p": 0.471, "1080p": 0.942 } },
  "muse-video-1-0": { job: { job: 0.765 } },
  "seedance-1-5-pro": { job: {
    "480p:4": 1.06, "480p:8": 2.002, "480p:12": 2.355,
    "720p:4": 1.766, "720p:8": 3.533, "720p:12": 4.71,
    "1080p:4": 4.475, "1080p:8": 7.772, "1080p:12": 10.952 } },
  "seedance-2": { sec: { "480p": 2.19, "720p": 4.381, "1080p": 9.845 } },
  "seedance-2-0-fast": { sec: { "480p": 0.236, "720p": 0.447 } },
  "seedance-2-0-mini": { sec: { "480p": 0.13, "720p": 0.271 } },
  "seedance-2-0-standard": { sec: { "480p": 0.294, "720p": 0.659, "1080p": 1.319 } },
  "seedance-2-5": { sec: { "480p": 0.518, "720p": 1.107, "1080p": 2.497 } },
  "seedance-2-5-flash": { sec: { "480p": 0.318, "720p": 0.707 } },
  "seedance-2-5-human": { sec: { "480p": 3.18, "720p": 6.948, "1080p": 12.483 } },
  "seedance-2-5-plus": { sec: { "480p": 0.824, "720p": 1.766, "1080p": 4.239 } },
  "wan-3-0": { sec: { "480p": 0.236, "720p": 0.447 } },
  "wan-3-0-prime": { sec: { "480p": 0.141, "720p": 0.271, "1080p": 0.53 } },
  "wan-3-0-prime-plus": { sec: { "480p": 1.531, "720p": 3.18, "1080p": 6.241 } },
  "veo-3-1": { job: { "720p": 2.237, "1080p": 2.591, "4k": 3.297 } }, // veo3.1-lite (termurah)
};

// Harga langsung dari Swdbot — ditetapkan oleh pelayan (loadLivePrices) atau oleh client (prop daripada pelayan)
let LIVE: Record<string, Price> | null = null;
export function setLivePrices(p: Record<string, Price> | null | undefined) { if (p && Object.keys(p).length) LIVE = p; }
export function livePricesActive() { return !!LIVE; }

const num = (r: string) => (r.toLowerCase() === "4k" ? 2160 : parseInt(r, 10) || 0);

// Kredit tepat ikut senarai harga Swdbot, atau null jika model/pilihan tiada dalam jadual
export function listPrice(id: string, sec: number, resolution?: string): number | null {
  const p = LIVE?.[id] ?? PRICES[id];
  if (!p) return null;
  const pick = (t: Record<string, number>) => {
    const keys = Object.keys(t);
    if (!keys.length) return null;
    if (resolution && t[resolution] != null) return t[resolution];
    // resolusi tiada → ambil yang paling hampir di bawahnya, jika tidak yang terendah
    const want = resolution ? num(resolution) : 0;
    const sorted = keys.filter((k) => num(k) > 0).sort((a, b) => num(a) - num(b));
    const under = sorted.filter((k) => num(k) <= want);
    const k = (want ? under[under.length - 1] : undefined) || sorted[0] || keys[0];
    return t[k];
  };
  if (p.sec) { const v = pick(p.sec); return v == null ? null : v * sec; }
  if (p.job) {
    const j = p.job;
    if (j.job != null) return j.job;
    if (resolution && j[`${resolution}:${sec}`] != null) return j[`${resolution}:${sec}`];
    if (j[String(sec)] != null) return j[String(sec)];
    // "res:saat" atau "saat" terdekat yang >= saat diminta
    const rows = Object.entries(j).map(([k, v]) => { const [a, b] = k.includes(":") ? k.split(":") : ["", k]; return { res: a, s: Number(b), v, k }; });
    const durRows = rows.filter((r) => Number.isFinite(r.s) && r.s > 0);
    if (durRows.length) {
      const sameRes = durRows.filter((r) => !resolution || !r.res || r.res === resolution);
      const pool = (sameRes.length ? sameRes : durRows).sort((a, b) => a.s - b.s);
      return (pool.find((r) => r.s >= sec) || pool[pool.length - 1]).v;
    }
    return pick(j);
  }
  return null;
}
