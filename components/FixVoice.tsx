"use client";
import { useEffect, useState } from "react";
import { Mic, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { listenCredits } from "@/lib/swdPrice";

export type DubTurn = { speaker: string; who?: string; start: number; end: number; heard: string; bad: number[]; want?: string; fixed?: boolean };

// Panel "Fix voice": dengar semula dialog shot, tandakan perkataan yang salah sebut, betulkan ayat → suara watak yang sama
export default function FixVoice({ id, scene, hasKey, initial, initialSec, clipSec, price, onClose }: { id: number; scene: number; hasKey: boolean; initial?: DubTurn[] | null; initialSec?: number | null; clipSec?: number; price?: { perChar: number; perSec: number } | null; onClose: () => void }) {
  const [turns, setTurns] = useState<DubTurn[] | null>(initial || null);
  const [text, setText] = useState<string[]>([]);
  const [pick, setPick] = useState<boolean[]>([]);
  const [busy, setBusy] = useState<"check" | "fix" | null>(null);
  const [err, setErr] = useState("");
  const [sec, setSec] = useState<number>(initialSec || 15);
  // Harga Listen sebenar (sama formula dengan caj pelayan: $0.40/jam audio) — bukan nilai tetap
  // Listen mendengar keseluruhan klip shot (bukan hanya baris dialog)
  const listenEst = listenCredits(Math.max(clipSec || sec || 0, 5));
  const est = price ? Math.max(0.01, Math.ceil((pick.reduce((n, p, k) => n + (p ? (text[k] || "").trim().length : 0), 0) * price.perChar + sec * price.perSec) * 100) / 100) : null;

  function load(t: DubTurn[]) {
    setTurns(t);
    setText(t.map((x) => x.want || x.heard));
    setPick(t.map((x) => !x.fixed && (x.bad.length > 0 || (!!x.want && x.want !== x.heard))));
  }
  async function check() {
    setBusy("check"); setErr("");
    const r = await fetch(`/api/film/${id}/dub`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene, action: "check" }) }).then((x) => x.json()).catch(() => ({ error: "Network error" }));
    setBusy(null);
    if (r.turns) { load(r.turns); if (r.heardSec) setSec(r.heardSec); } else setErr(r.error || "Could not check this shot");
  }
  useEffect(() => { if (initial?.length) load(initial); else if (hasKey) check(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function fix() {
    const edits = pick.map((p, k) => (p ? { k, text: text[k] } : null)).filter(Boolean);
    if (!edits.length) { setErr("Tick at least one line to fix"); return; }
    setBusy("fix"); setErr("");
    const r = await fetch(`/api/film/${id}/dub`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene, action: "fix", edits }) }).then((x) => x.json()).catch(() => ({ error: "Network error" }));
    if (r.ok) window.location.reload(); else { setBusy(null); setErr(r.error || "Could not start"); }
  }
  const t2 = (s: number) => `${s.toFixed(1)}s`;

  return (
    <div className="relative mt-3 space-y-3 rounded-xl border border-sky-400/30 bg-sky-400/[.05] p-3 text-xs">
      <div className="flex items-center justify-between">
        <b className="flex items-center gap-1.5 text-zinc-100"><Mic className="h-3.5 w-3.5" /> Fix voice in shot {scene + 1} (SWD Dub)</b>
        <button onClick={onClose} className="text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      {!hasKey ? (
        <p className="text-zinc-300">Fix voice is not available right now — please contact the admin.</p>
      ) : busy === "check" ? (
        <p className="animate-pulse text-zinc-300">Listening to the shot and comparing it with the script…</p>
      ) : !turns ? (
        <button onClick={check} className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white">Listen to this shot (≈{listenEst} credits)</button>
      ) : (
        <>
          <p className="text-zinc-400">What the video says, line by line. <span className="rounded bg-red-500/30 px-1 text-red-100">Red words</span> don&apos;t match the script. Tick a line, correct the text, and it is spoken again in the <b>same character&apos;s voice</b>, fitted to the same length so the lips still match.</p>
          {turns.map((x, k) => (
            <div key={k} className={cn("space-y-1.5 rounded-lg border p-2", pick[k] ? "border-brand/50 bg-brand/[.07]" : "border-white/10")}>
              <label className="flex items-center gap-2 text-zinc-300">
                <input type="checkbox" checked={!!pick[k]} onChange={(e) => setPick(pick.map((p, q) => (q === k ? e.target.checked : p)))} />
                <b>{x.who || `Voice ${x.speaker.replace(/\D+/g, "") || k + 1}`}</b>
                <span className="font-mono text-[10px] text-zinc-500">{t2(x.start)}–{t2(x.end)}</span>
                {x.fixed && <span className="rounded bg-emerald-500/20 px-1 text-[10px] text-emerald-200">fixed</span>}
              </label>
              <p className="leading-relaxed text-zinc-300">Heard: {x.heard.split(" ").map((w, q) => <span key={q} className={cn(x.bad.includes(q) && "rounded bg-red-500/30 px-0.5 text-red-100")}>{w} </span>)}</p>
              {pick[k] && <textarea value={text[k] || ""} onChange={(e) => setText(text.map((v, q) => (q === k ? e.target.value : v)))} rows={2} className="input text-xs" placeholder="The correct line, as it should be spoken" />}
            </div>
          ))}
          {err && <p className="text-red-300">{err}</p>}
          <div className="flex flex-wrap gap-2">
            <button onClick={fix} disabled={busy !== null} className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white disabled:opacity-40">{busy === "fix" ? "Starting…" : `Fix ${pick.filter(Boolean).length || ""} line${pick.filter(Boolean).length === 1 ? "" : "s"}${est != null && pick.some(Boolean) ? ` · ≈${est} credits` : ""}`}</button>
            <button onClick={check} disabled={busy !== null} className="rounded-lg border border-white/15 px-3 py-1.5 text-zinc-300 hover:bg-white/5 disabled:opacity-40">Listen again</button>
          </div>
          <p className="text-zinc-500">Charged from your Swdbot credits only after the voice is fixed; each Listen costs about {listenEst} credits. Background sound is lowered during the fixed line. Undo is free (no refund).</p>
        </>
      )}
      {err && !turns && <p className="text-red-300">{err}</p>}
    </div>
  );
}
