// Notis potongan kredit Swdbot untuk setiap pengguna (dalam memori; dipaparkan sebagai toast oleh <CreditToasts/>)
export type Notice = { id: number; credits: number; note: string; balance?: number; at: number };
const q = new Map<string, Notice[]>();
const seen = new Map<string, number>(); // kunci unik → masa (elak notis berganda)
let seq = 0;

export function notify(owner: string | null | undefined, credits: number | null | undefined, note: string, key?: string, balance?: number) {
  if (!owner || !(Number(credits) > 0)) return;
  if (key) {
    if (seen.has(key)) return;
    seen.set(key, Date.now());
    if (seen.size > 5000) for (const [k, t] of seen) if (Date.now() - t > 86400000) seen.delete(k);
  }
  const list = q.get(owner) || [];
  list.push({ id: ++seq, credits: Math.round(Number(credits) * 100) / 100, note: note.slice(0, 120), balance: Number.isFinite(balance) ? balance : undefined, at: Date.now() });
  q.set(owner, list.slice(-30));
}

export function take(owner: string | null | undefined): Notice[] {
  if (!owner) return [];
  const list = (q.get(owner) || []).filter((n) => Date.now() - n.at < 6 * 3600000);
  q.delete(owner);
  return list;
}
