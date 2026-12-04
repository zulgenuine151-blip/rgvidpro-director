"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";

type Act = "keep" | "mute" | "remove";
type Seg = { start: number; end: number; sound: boolean; line?: string; muted?: boolean; action: Act };
const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const ACTS: [Act, string, string][] = [
  ["keep", "✅ Keep", "bg-emerald-500/20 text-emerald-200 ring-emerald-400/50"],
  ["mute", "🔇 Mute voice", "bg-amber-500/20 text-amber-200 ring-amber-400/50"],
  ["remove", "🗑️ Remove", "bg-red-500/20 text-red-200 ring-red-400/50"],
];

export default function CutShots({ projects, initial }: { projects: { id: number; label: string }[]; initial?: string }) {
  const router = useRouter();
  const vid = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState(initial || "");
  const [segs, setSegs] = useState<Seg[]>([]);
  const [dur, setDur] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState<number | null>(null);
  // Buang bahagian ikut masa (mana-mana panjang, percuma). Boleh diisi dari Slot Editing: /edit?mode=cut&job=X&from=87.4&to=121.9
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("from")) setFrom(q.get("from")!);
    if (q.get("to")) setTo(q.get("to")!);
  }, []);

  useEffect(() => {
    if (!source) return;
    let stop = false;
    setLoading(true); setErr(""); setSegs([]);
    fetch(`/api/edit/shots/${source}`).then((r) => r.json()).then((d) => {
      if (stop) return;
      if (d.error) setErr(d.error);
      else { setDur(d.duration); setSegs(d.shots.map((s: Omit<Seg, "action">) => ({ ...s, action: "keep" as Act }))); }
    }).catch(() => setErr("Could not read the video")).finally(() => !stop && setLoading(false));
    return () => { stop = true; };
  }, [source]);

  function play(i: number) {
    const v = vid.current, s = segs[i]; if (!v || !s) return;
    v.currentTime = s.start + 0.01; v.play(); setPlaying(i);
    const stopAt = () => { if (v.currentTime >= s.end - 0.03) { v.pause(); setPlaying(null); v.removeEventListener("timeupdate", stopAt); } };
    v.addEventListener("timeupdate", stopAt);
  }
  // Belah shot pada kedudukan video sekarang (untuk buang sebahagian shot sahaja)
  function splitHere() {
    const t = Math.round((vid.current?.currentTime || 0) * 100) / 100;
    const i = segs.findIndex((s) => t > s.start + 0.3 && t < s.end - 0.3);
    if (i < 0) { setErr("Move the video to a point inside a shot (not too close to its edge) and press Split again."); return; }
    setErr("");
    const s = segs[i];
    setSegs([...segs.slice(0, i), { ...s, end: t }, { ...s, start: t, line: s.line ? `(continued) ${s.line}` : undefined }, ...segs.slice(i + 1)]);
  }
  // Belah shot pada `a` dan `b`, kemudian tanda semua bahagian di antaranya sebagai Remove
  function removeRange() {
    const a = Math.max(0, Math.min(Number(from), Number(to))), b = Math.min(dur, Math.max(Number(from), Number(to)));
    if (!(b - a >= 0.2) || !Number.isFinite(a) || !Number.isFinite(b)) { setErr("Enter a From and To time at least 0.2 seconds apart (in seconds, e.g. 87.4 and 121.9)."); return; }
    if (b - a >= dur - 0.3) { setErr("That would remove the whole video. Keep at least part of it."); return; }
    setErr("");
    const out: Seg[] = [];
    for (const sg of segs) {
      const cuts = [sg.start, ...[a, b].filter((t) => t > sg.start + 0.05 && t < sg.end - 0.05), sg.end];
      for (let k = 0; k < cuts.length - 1; k++) {
        const piece = { ...sg, start: cuts[k], end: cuts[k + 1] };
        const mid = (piece.start + piece.end) / 2;
        out.push(mid > a && mid < b ? { ...piece, action: "remove" } : piece);
      }
    }
    setSegs(out); setFrom(""); setTo("");
  }
  const setAct = (i: number, a: Act) => setSegs(segs.map((s, k) => (k === i ? { ...s, action: a } : s)));
  const reset = () => setSegs(segs.map((s) => ({ ...s, action: "keep" })));

  const kept = segs.filter((s) => s.action !== "remove").reduce((a, s) => a + s.end - s.start, 0);
  const nRemove = segs.filter((s) => s.action === "remove").length, nMute = segs.filter((s) => s.action === "mute").length;
  const cur = segs.findIndex((s) => now >= s.start && now < s.end);

  async function save() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/edit/cut", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, segments: segs.map(({ start, end, action }) => ({ start, end, action })), confirm: true }) });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`); else throw new Error(d.error || "Failed to start");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
      <div className="rounded-3xl border border-white/10 bg-white/[.02] p-5">
        <p className="text-sm text-muted">Cut out any part you don't want (by time, any length), remove shots where the voice plays but the lips don't move (or the voice sounds doubled), or keep the picture and just mute the voice. <b className="text-white">Free</b> — no credits are used.</p>
        <select className="input mt-3 [color-scheme:dark]" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">— Choose a video from My Projects —</option>
          {projects.map((p) => <option key={p.id} value={String(p.id)}>#{p.id} · {p.label}</option>)}
        </select>
      </div>

      {loading && <p className="text-center text-sm text-muted">Finding the shots in this video…</p>}
      {err && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}

      {source && segs.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <div className="space-y-3 lg:sticky lg:top-24 lg:self-start">
            <video ref={vid} src={`/api/edit/source/${source}`} controls playsInline className="w-full rounded-2xl bg-black" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} />
            {/* Garis masa: warna ikut tindakan setiap shot */}
            <div className="relative flex h-8 overflow-hidden rounded-lg ring-1 ring-white/10">
              {segs.map((s, i) => (
                <button key={i} type="button" title={`Shot ${i + 1}`} onClick={() => play(i)} style={{ width: `${((s.end - s.start) / dur) * 100}%` }}
                  className={cn("h-full border-r border-black/60 text-[10px] font-bold", s.action === "keep" ? "bg-emerald-500/40" : s.action === "mute" ? "bg-amber-500/60" : "bg-red-600/70 line-through")}>
                  {i + 1}
                </button>
              ))}
              <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${(now / (dur || 1)) * 100}%` }} />
            </div>
            <div className="rounded-2xl border border-red-400/30 bg-red-500/5 p-3">
              <p className="text-sm font-semibold">🗑️ Remove a part by time <span className="font-normal text-muted">— any length, free</span></p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {([["From (sec)", from, setFrom], ["To (sec)", to, setTo]] as const).map(([l, v, set]) => (
                  <label key={l} className="text-xs text-muted">{l}
                    <div className="mt-1 flex gap-1.5">
                      <input type="number" step={0.1} min={0} max={dur} value={v} onChange={(e) => set(e.target.value)} className="input w-full" placeholder="0.0" />
                      <button type="button" className="btn-ghost !px-2 !py-1 text-[11px]" onClick={() => set(String(Math.round((vid.current?.currentTime || 0) * 10) / 10))}>⏱ Now</button>
                    </div>
                  </label>
                ))}
              </div>
              <button type="button" onClick={removeRange} className="mt-2 w-full rounded-xl bg-red-600/70 px-3 py-2 text-sm font-semibold text-white">
                🗑️ Remove {from && to ? `${Math.min(+from, +to)}s → ${Math.max(+from, +to)}s (${Math.abs(+to - +from).toFixed(1)}s)` : "this part"}
              </button>
              <p className="mt-1 text-[11px] text-muted">Pause the video at the start of the part you don't want, press ⏱ Now under From, then at the end press ⏱ Now under To. Add as many parts as you like, then Save.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={splitHere}>✂️ Split shot here ({fmt(now)})</button>
              <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={reset}>↺ Reset</button>
              <span className="text-muted">Pause the video where you want to cut, then Split, to remove only part of a shot.</span>
            </div>
          </div>

          <div className="space-y-2">
            {segs.map((s, i) => (
              <div key={`${i}-${s.start}`} className={cn("rounded-2xl border p-3 transition", i === cur ? "border-brand/60" : "border-white/10", s.action === "remove" && "opacity-60")}>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => play(i)} className="text-left">
                    <p className="font-semibold">{playing === i ? "⏸" : "▶"} Shot {i + 1} <span className="font-normal text-muted">· {fmt(s.start)}–{fmt(s.end)} ({(s.end - s.start).toFixed(1)}s)</span></p>
                  </button>
                  <span className="text-[11px] text-muted">{s.line ? "🗣️ dialogue" : s.sound ? "🔊 sound" : "🔈 quiet"}{s.muted ? " · muted" : ""}</span>
                </div>
                {s.line && <p className="mt-1 line-clamp-2 text-xs text-zinc-300">{s.line}</p>}
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {ACTS.map(([a, label, on]) => (
                    <button key={a} type="button" onClick={() => setAct(i, a)}
                      className={cn("rounded-lg px-2 py-1.5 text-[11px] font-semibold ring-1", s.action === a ? on : "ring-white/10 text-zinc-400 hover:text-white")}>{label}</button>
                  ))}
                </div>
              </div>
            ))}
            <div className="glass space-y-3 rounded-2xl p-4">
              <p className="text-sm">New video: <b>{fmt(kept)}</b> (was {fmt(dur)}) · {nRemove} removed · {nMute} muted</p>
              <button type="button" disabled={busy || (!nRemove && !nMute) || kept < 0.5} onClick={save}
                className="w-full rounded-xl bg-gradient-to-r from-brand to-brand-2 px-4 py-3 font-bold text-white disabled:opacity-40">
                {busy ? "Saving…" : "💾 Save as new video"}
              </button>
              <p className="text-[11px] text-muted">The original video is kept. The result appears in My Projects.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
