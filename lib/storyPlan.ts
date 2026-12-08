// Perancang cerita untuk template panjang (berbilang shot).
// Masalah lama: setiap shot menerima keseluruhan cerita user, jadi setiap shot cuba melukis
// SELURUH perjalanan (contoh: dunia anak patung → manusia sebenar) dan hasilnya bersilih ganti.
// Di sini cerita dipecah ikut penanda masa ("before the final chorus …; on the chorus …",
// "mula-mula … kemudian … akhirnya …") dan setiap shot hanya menerima bahagian dirinya.

export interface StoryPlan {
  globals: string[];   // ayat yang sah untuk semua shot (watak, peraturan)
  phases: string[];    // bahagian cerita, ikut urutan
  bounds: number[];    // titik mula setiap fasa (0–1), bounds[0] = 0
  trans: number[];     // fasa yang dimulakan dengan peralihan (match cut / transform)
}

const EARLY = /\b(before|until|at first|first|in the beginning|at the (?:start|beginning)|opening|intro|initially)\b|\b(mula-mula|pada awal|awalnya|sebelum|pada mulanya|permulaan|mulanya)\b/i;
const LATE = /\b(then|after|afterwards|later|finally|in the end|at the end|by the end|eventually|(?:on|at|during|in) the (?:final |last |second )?chorus|ending|outro|climax)\b|\b(kemudian|lepas itu|selepas|akhirnya|pada akhir|di penghujung|penamat|klimaks|semasa chorus|ketika chorus)\b/i;
const TRANS = /\b(match[- ]cut|transforms?|transformation|transitions?|becomes|turns into|morphs?)\b|\b(bertukar|berubah|menjadi)\b/i;
const RULE = /^\s*(never|always|do not|don't|keep|make sure|avoid|no |jangan|pastikan|kekalkan|elakkan)/i;
const NEAR_END = /\b(final|last) chorus\b|\bchorus terakhir\b|\b(ending|outro|climax|in the end|at the end|by the end|finally)\b|\b(akhirnya|pada akhir|penghujung|penamat|klimaks)\b/i;
const MIDDLE = /\b(halfway|middle|midway)\b|\b(separuh|pertengahan|tengah)\b/i;
const FIRST_CHORUS = /\b(first )?chorus\b/i;

function clauses(text: string): string[] {
  return text
    .replace(/\.{2,}/g, ".")
    .split(/(?<=[.!?])\s+|\s*;\s*|\s*\n+\s*/)
    .map((x) => x.trim().replace(/^[,\s]+/, ""))
    .filter((x) => x.length > 2);
}

export function planStory(text: string): StoryPlan | null {
  const cs = clauses(text || "");
  if (cs.length < 2) return null;
  const globals: string[] = [];
  const phases: string[][] = [];
  const hint: (number | null)[] = [];
  const trans: number[] = [];
  let cur = -1;
  const logA: string[] = [], logB: string[] = [];
  for (const c of cs) {
    const late = LATE.test(c), early = !late && EARLY.test(c);
    if (RULE.test(c)) { globals.push(c); continue; }
    if (late) {
      cur = Math.max(1, phases.length);
      if (!phases[0]) { phases[0] = []; hint[0] = 0; }
      phases[cur] = [c];
      hint[cur] = NEAR_END.test(c) ? 0.7 : MIDDLE.test(c) ? 0.5 : FIRST_CHORUS.test(c) ? 0.35 : null;
      if (TRANS.test(c)) trans.push(cur);
      continue;
    }
    if (early) {
      (phases[0] ||= []).push(c); hint[0] = 0;
      if (cur < 0) cur = 0;
      continue;
    }
    // Tanpa penanda: sebelum mana-mana fasa = konteks umum (kecuali ayat ringkasan "X becomes Y",
    // yang memuatkan kedua-dua dunia sekali gus); selepas fasa = sambungan fasa itu
    if (cur < 0) {
      const m = c.match(TRANS);
      if (!m) { globals.push(c); continue; }
      // "A becomes B" → A untuk permulaan, B untuk penghujung
      const a = c.slice(0, m.index).trim().replace(/[,;:]$/, ""), b = c.slice((m.index || 0) + m[0].length).trim();
      if (a.length > 3) logA.push(`${a}.`.replace(/\.\.$/, "."));
      if (b.length > 3) logB.push(b.charAt(0).toUpperCase() + b.slice(1));
      continue;
    }
    phases[cur].push(c);
  }
  // Cerita bermula terus dengan "then …": konteks umum (bukan peraturan) menjadi fasa pertama
  if (phases.length > 1 && !(phases[0] || []).length) {
    const lead = globals.filter((g) => !RULE.test(g));
    phases[0] = lead;
    for (const g of lead) globals.splice(globals.indexOf(g), 1);
  }
  if (phases.length > 1) {
    if (logA.length) phases[0] = [`Look and world: ${logA.join(" ")}`, ...(phases[0] || [])];
    if (logB.length) phases[phases.length - 1] = [...phases[phases.length - 1], `Feeling: ${logB.join(" ")}`];
  }
  const ph = phases.map((p) => (p || []).join(" ").trim());
  if (ph.length < 2 || ph.some((p) => !p)) return null;
  // Titik mula fasa: ikut petunjuk (chorus terakhir ≈ 70%), jika tiada dibahagi sama rata
  const P = ph.length;
  const bounds = ph.map((_, i) => i / P);
  // "Before the final chorus …" / "sebelum chorus terakhir …" dalam fasa sebelumnya menentukan bila fasa seterusnya bermula
  const UNTIL = /\b(before|until|till)\b|\b(sebelum|sehingga|hingga)\b/i;
  for (let i = 1; i < P; i++) {
    const prev = ph[i - 1];
    if ((hint[i] == null || hint[i] === 0.35) && UNTIL.test(prev)) {
      if (NEAR_END.test(prev)) hint[i] = 0.7; else if (MIDDLE.test(prev)) hint[i] = 0.5;
    }
  }
  for (let i = 1; i < P; i++) {
    const h = hint[i];
    if (h == null) continue;
    bounds[i] = h;
    for (let j = 1; j < i; j++) if (hint[j] == null) bounds[j] = (h * j) / i;
  }
  for (let i = 1; i < P; i++) bounds[i] = Math.min(0.95, Math.max(bounds[i], bounds[i - 1] + 0.05));
  return { globals, phases: ph, bounds, trans };
}

// Bahagian cerita untuk shot k daripada n (ikut masa di tengah shot)
export function shotPart(p: StoryPlan, k: number, n: number): { text: string; phase: number; transition: boolean } {
  const mid = (k + 0.5) / n;
  let phase = 0;
  for (let i = 0; i < p.bounds.length; i++) if (mid >= p.bounds[i]) phase = i;
  const firstOfPhase = phase > 0 && (k === 0 || (k - 0.5) / n < p.bounds[phase]);
  const transition = firstOfPhase && p.trans.includes(phase);
  const g = p.globals.length ? `${p.globals.join(" ")} ` : "";
  const text = transition
    ? `${g}THIS SHOT IS THE TRANSITION: it opens in this look — ${p.phases[phase - 1]} — and then, partway through the shot: ${p.phases[phase]} After the transition stay in the new look until the end of the shot.`
    : `${g}THIS PART OF THE VIDEO ONLY: ${p.phases[phase]}${p.trans.includes(phase) ? " The change has ALREADY happened before this shot: she is in the new look for the whole shot — do not show the change again." : ""}`;
  return { text, phase, transition };
}

// Medan cerita template: kotak teks terpanjang (≥ 80 aksara) yang muncul dalam prompt
export function storyField(inputs: Record<string, string>, prompt: string): string | null {
  let best: string | null = null;
  for (const v of Object.values(inputs || {})) {
    const t = (v || "").trim();
    if (t.length >= 80 && prompt.includes(t) && (!best || t.length > best.length)) best = t;
  }
  return best;
}
