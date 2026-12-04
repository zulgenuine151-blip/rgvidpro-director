import { listPrice } from "./prices";
// Anggaran kredit Swdbot untuk satu klip: senarai harga Swdbot dahulu, formula sandaran untuk model yang tiada dalam senarai.
// `reserved_credits` dalam katalog Swdbot = kredit yang DIPEGANG untuk tempoh MAKSIMUM pada resolusi TERTINGGI model,
// bukan harga untuk tempoh minimum. Disahkan dengan caj sebenar (Dis 2026):
//   seedance-2-5-flash: reserved 26.50 (30 s, 720p) → 2 × 30 s @480p dicaj 19.08 (≈9.54 sebabak)
//   seedance-2-0-mini:  reserved 4.95 (15 s, 720p)  → 5 s @480p dicaj 0.65
// Jadi: kos ≈ reserved × (saat / saat maksimum) × (piksel resolusi / piksel resolusi tertinggi).
// Nisbah piksel sedikit lebih tinggi daripada caj sebenar, jadi anggaran sentiasa sedikit melebihi (selamat).
export type CostModel = { id?: string; credits?: number | null; durations?: number[]; resolutions?: string[]; pricing?: Record<string, number> };

const PIXELS: Record<string, number> = { "360p": 640 * 360, "480p": 854 * 480, "540p": 960 * 540, "720p": 1280 * 720, "768p": 1366 * 768, "1080p": 1920 * 1080, "1440p": 2560 * 1440, "2k": 2560 * 1440, "4k": 3840 * 2160 };
const px = (r?: string) => (r ? PIXELS[r.toLowerCase()] : undefined);

export function estimateCredits(m: CostModel | null | undefined, sec: number, resolution?: string): number | null {
  if (!m) return null;
  // 1) Senarai harga rasmi Swdbot (/harga) — tepat sama dengan caj sebenar
  if (m.id) {
    const res = resolution || m.resolutions?.slice().sort((a, b) => (parseInt(a) || 0) - (parseInt(b) || 0))[0];
    const v = listPrice(m.id, sec, res) ?? listPrice(m.id.replace(/-pe$/, ""), sec, res);
    if (v != null) return Math.round(v * 1000) / 1000;
  }
  const p = m.pricing || {};
  const exact = (resolution && p[`${resolution}:${sec}`]) ?? p[String(sec)];
  if (typeof exact === "number") return exact;
  if (m.credits == null) return null;
  const maxSec = m.durations?.length ? Math.max(...m.durations) : sec;
  const res = (m.resolutions || []).filter((r) => px(r));
  const top = res.length ? Math.max(...res.map((r) => px(r)!)) : undefined;
  const mine = px(resolution) ?? (res.length ? Math.min(...res.map((r) => px(r)!)) : undefined);
  const resFactor = top && mine ? Math.min(1, mine / top) : 1;
  return m.credits * Math.min(1, sec / Math.max(1, maxSec)) * resFactor;
}
