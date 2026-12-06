"use client";
import { useEffect, useState } from "react";
import { Download, MessageSquareQuote, Volume2, VolumeX, Clapperboard, RotateCcw, AlertTriangle } from "lucide-react";
import { DIR_FIELDS, type Direction } from "@/lib/direction";
import { cn } from "@/lib/cn";
import FixShot from "./FixShot";
import FixVoice, { type DubTurn } from "./FixVoice";

type Fix = { status: string; mode: string; res: string; est: number; charged: number | null; error: string | null };
type Script = { music?: boolean; musicOk?: boolean; done?: boolean; fixKey?: boolean; dubKey?: boolean; dynFilm?: boolean; dubPrice?: { perChar: number; perSec: number } | null; refs?: string[]; refChars?: number | null; refNames?: string[]; title: string; story: string; character: string; style: string; lang: string; sceneSec: number; model: string; scenes: { i: number; text: string; line: string; dir?: Direction | null; status: string; mute?: boolean; drift?: boolean; charged?: number | null; sec?: number; from?: number | null; part?: number | null; parts?: number | null; edit?: { in: number; out: number; drop: boolean; actions: string[]; flags: string[]; suggest?: string } | null; cut?: boolean; flip?: boolean; dyn?: boolean; fix?: Fix | null; canUndo?: boolean; dub?: { status: string | null; error: string | null; turns: DubTurn[] | null; heardSec?: number | null; charged?: number | null } | null; canUndoDub?: boolean }[] };
const tc = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const ST: Record<string, { label: string; cls: string; bar: string }> = {
  done: { label: "Done", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300", bar: "bg-gradient-to-r from-brand to-brand-2" },
  failed: { label: "Failed", cls: "border-red-400/30 bg-red-400/10 text-red-300", bar: "bg-red-500/70" },
  submitted: { label: "Rendering", cls: "border-brand/40 bg-brand/15 text-brand-2", bar: "bg-brand/30" },
  pending: { label: "Waiting", cls: "border-white/10 bg-white/[.04] text-zinc-400", bar: "bg-white/[.06]" },
};

export function scriptText(s: Script) {
  const sec = s.sceneSec || 15;
  return [
    `SKRIP FILEM: ${s.title || "Tanpa tajuk"}`,
    `Style: ${s.style} · Model: ${s.model} · ${s.scenes.length} scenes × ${sec}s${s.lang ? ` · Dialogue language: ${s.lang}` : ""}`,
    "",
    s.story ? `SINOPSIS\n${s.story}\n` : "",
    s.character ? `WATAK\n${s.character}\n` : "",
    "BABAK",
    ...s.scenes.map((x, k) => [
      `\nBABAK ${x.i + 1}  [${tc(s.scenes.slice(0, k).reduce((a, y) => a + (y.sec || sec), 0))}–${tc(s.scenes.slice(0, k + 1).reduce((a, y) => a + (y.sec || sec), 0))}]`,
      x.text,
      x.line ? `DIALOG/NARATIF: ${x.line}` : "",
      ...DIR_FIELDS.filter((f) => x.dir?.[f.key]).map((f) => `${f.label.replace(/^\S+\s/, "").toUpperCase()}: ${x.dir![f.key]}`),
    ].filter(Boolean).join("\n")),
  ].filter((x) => x !== "").join("\n");
}

// Storyboard + timeline filem (data sebenar dari /api/film/[id]; dikemas kini semasa babak dijana)
export default function FilmScript({ id }: { id: number }) {
  const [s, setS] = useState<Script | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  async function toggleMute(i: number, mute: boolean) {
    setBusy(i);
    const r = await fetch(`/api/film/${id}/mute`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene: i, mute }) }).then((x) => x.json()).catch(() => ({}));
    if (r.ok) window.location.reload(); else { setBusy(null); alert(r.error || "Could not change this scene"); }
  }
  const [ask, setAsk] = useState<number | null>(null);
  const [fixing, setFixing] = useState<number | null>(null);
  const [fixMode, setFixMode] = useState<"object_swap" | "smart_edit">("object_swap");
  const [voicing, setVoicing] = useState<number | null>(null);
  async function undoDub(i: number) {
    setBusy(i);
    const r = await fetch(`/api/film/${id}/dub`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene: i, action: "undo" }) }).then((x) => x.json()).catch(() => ({}));
    if (r.ok) window.location.reload(); else { setBusy(null); alert(r.error || "Could not undo"); }
  }
  async function undo(i: number) {
    setBusy(i);
    const r = await fetch(`/api/film/${id}/fix`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene: i, undo: true }) }).then((x) => x.json()).catch(() => ({}));
    if (r.ok) window.location.reload(); else { setBusy(null); alert(r.error || "Could not undo"); }
  }
  async function shotEdit(i: number, o: { cut?: boolean; flip?: boolean }) {
    setBusy(i);
    const r = await fetch(`/api/film/${id}/shot`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene: i, ...o }) }).then((x) => x.json()).catch(() => ({}));
    if (r.ok) window.location.reload(); else { setBusy(null); alert(r.error || "Could not edit this shot"); }
  }
  async function regen(i: number) {
    setBusy(i);
    const r = await fetch(`/api/film/${id}/regen`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene: i }) }).then((x) => x.json()).catch(() => ({}));
    if (r.ok) window.location.reload(); else { setBusy(null); setAsk(null); alert(r.error || "Could not regenerate this scene"); }
  }
  useEffect(() => {
    let stop = false;
    const load = async () => {
      const d = await fetch(`/api/film/${id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (stop) return;
      if (d) setS(d);
      if (d?.scenes?.some((x: { status: string; fix?: Fix | null; dub?: { status: string | null } | null }) => x.status === "pending" || x.status === "submitted" || x.fix?.status === "submitted" || x.dub?.status === "working")) setTimeout(load, 15000);
    };
    load();
    return () => { stop = true; };
  }, [id]);
  if (!s) return null;
  const sec = s.sceneSec || 15;
  // Shot pecahan dialog (dua penutur) ada panjang sendiri: masa mula dikira terkumpul
  const len = (x: Script["scenes"][number]) => x.sec || sec;
  const starts = s.scenes.reduce<number[]>((a, x, k) => [...a, k ? a[k - 1] + len(s.scenes[k - 1]) : 0], []);
  const total = s.scenes.reduce((a, x) => a + len(x), 0);
  const label = (x: Script["scenes"][number]) => x.parts && x.parts > 1 && x.from != null ? `${String(x.from + 1).padStart(2, "0")}${"abcdefgh"[x.part || 0]}` : String(x.i + 1).padStart(2, "0");
  const uniform = s.scenes.every((x) => len(x) === sec);
  function download() {
    const blob = new Blob([scriptText(s!)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `script-${(s!.title || "film").replace(/[^\w-]+/g, "-").toLowerCase()}-${id}.txt`; a.click();
  }
  const jump = (i: number) => document.getElementById(`scene-${id}-${i}`)?.scrollIntoView({ behavior: "smooth", block: "center" });

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-zinc-500">Storyboard</p>
          <h3 className="font-display text-xl font-semibold">{s.title || "Script"}</h3>
          <p className="mt-1 font-mono text-[11px] text-zinc-500">{uniform ? `${s.scenes.length} scenes × ${sec}s` : `${s.scenes.length} shots`} · {tc(total)} · {s.style} · {s.model}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.musicOk && (
            <button disabled={busy !== null} onClick={async () => { setBusy(-1); const r = await fetch(`/api/film/${id}/music`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: !s.music }) }).then((x) => x.json()).catch(() => ({})); if (r.ok) window.location.reload(); else { setBusy(null); alert(r.error || "Could not change the music"); } }}
              className={cn("btn-ghost py-2 text-sm disabled:opacity-40", s.music && "border-brand/40 text-brand-2")}>
              🎵 {s.music ? "Remove background music" : "Add background music"}
            </button>
          )}
          <button onClick={download} className="btn-ghost py-2 text-sm"><Download className="h-4 w-4" /> Script (.txt)</button>
        </div>
      </div>

      {/* Timeline */}
      <div className="panel mt-4 p-3">
        <div className="flex gap-1">
          {s.scenes.map((x) => {
            const st = ST[x.status] || ST.pending;
            return (
              <button key={x.i} onClick={() => jump(x.i)} title={`Scene ${x.i + 1} · ${st.label}`}
                className={cn("relative h-9 flex-1 overflow-hidden rounded-md border border-white/[.06] transition hover:brightness-125", st.bar)}>
                {x.status === "submitted" && <span className="absolute inset-0 animate-scan bg-gradient-to-r from-transparent via-brand-2/50 to-transparent" />}
                <span className="relative font-mono text-[10px] font-semibold text-white/80">{label(x)}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-zinc-500">
          <span>0:00</span><span>{tc(Math.round(total / 2))}</span><span>{tc(total)}</span>
        </div>
      </div>

      {s.character && (
        <div className="panel mt-4 flex gap-3 p-4">
          <Clapperboard className="mt-0.5 h-4 w-4 shrink-0 text-brand-2" />
          <p className="text-sm text-zinc-400"><b className="text-zinc-200">Characters · </b>{s.character}</p>
        </div>
      )}

      {/* Kad babak */}
      <ol className="mt-4 grid gap-3 md:grid-cols-2">
        {s.scenes.map((x) => {
          const st = ST[x.status] || ST.pending;
          return (
            <li key={x.i} id={`scene-${id}-${x.i}`} className="panel group relative overflow-hidden p-4 text-sm transition hover:border-brand/30">
              <span className="pointer-events-none absolute -right-2 -top-4 font-display text-7xl font-bold text-white/[.03]">{String(x.i + 1).padStart(2, "0")}</span>
              <div className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <span className="rounded-md bg-white/[.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-200">SC {label(x)}</span>
                  <span className="font-mono text-[11px] text-zinc-500">{tc(starts[x.i])} – {tc(starts[x.i] + len(x))}</span>
                </span>
                <span className={cn("rounded-md border px-2 py-0.5 text-[11px] font-semibold", st.cls)}>{st.label}</span>
              </div>
              <p className="relative mt-3 line-clamp-6 leading-relaxed text-zinc-300">{x.text}</p>
              {x.line && (
                <div className="relative mt-3 flex flex-wrap items-start gap-2">
                  <p className={cn("flex flex-1 gap-2 rounded-xl border px-3 py-2", x.mute ? "border-white/5 bg-white/[.02] text-zinc-500 line-through" : "border-brand/20 bg-brand/[.07] text-violet-100")}>
                    <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-brand-2" />{x.line}
                  </p>
                  {x.status === "done" && (
                    <button onClick={() => toggleMute(x.i, !x.mute)} disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/5 disabled:opacity-40">
                      {busy === x.i ? "…" : x.mute ? <><Volume2 className="h-3.5 w-3.5" /> Unmute</> : <><VolumeX className="h-3.5 w-3.5" /> Mute</>}
                    </button>
                  )}
                </div>
              )}
              {x.edit && (x.edit.actions.length > 0 || x.edit.flags.length > 0) && (
                <p className={cn("relative mt-3 rounded-xl border px-3 py-2 text-[11px] leading-relaxed", x.edit.drop ? "border-red-400/30 bg-red-500/10 text-red-200" : "border-sky-400/25 bg-sky-400/[.07] text-sky-100")}>
                  ✂️ <b>Editor:</b> {[...x.edit.actions, ...x.edit.flags.filter((g) => !/lips may not match/.test(g))].join(" · ") || "kept"}{x.edit.suggest ? ` — suggestion: ${x.edit.suggest}` : ""}
                </p>
              )}
              {x.status === "done" && x.drift && !x.mute && (
                <p className="relative mt-3 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Lips may not match the voice in this scene. Regenerate just this scene, or mute its dialogue.
                </p>
              )}
              {(x.status === "done" || x.status === "failed") && (
                <div className="relative mt-3 flex flex-wrap items-center gap-2 text-xs">
                  {ask === x.i ? (
                    <>
                      <span className="text-zinc-400">Regenerate scene {x.i + 1}{x.charged ? ` · about ${x.charged.toFixed(2)} credits` : " · uses credits for 1 scene"}?</span>
                      <button onClick={() => regen(x.i)} disabled={busy !== null} className="rounded-lg bg-brand px-2.5 py-1.5 font-semibold text-white disabled:opacity-40">{busy === x.i ? "Starting…" : "Yes, regenerate"}</button>
                      <button onClick={() => setAsk(null)} disabled={busy !== null} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-zinc-300 hover:bg-white/5">Cancel</button>
                    </>
                  ) : (
                    <>
                    {x.dyn && x.status === "done" && (
                      <>
                        <button onClick={() => shotEdit(x.i, { cut: !x.cut })} disabled={busy !== null} className={cn("rounded-lg border px-2.5 py-1.5 disabled:opacity-40", x.cut ? "border-red-400/40 bg-red-500/15 text-red-200" : "border-white/10 text-zinc-300 hover:bg-white/5")}>
                          {x.cut ? "↩ Put back in film" : "🗑️ Remove from film"}
                        </button>
                        <button onClick={() => shotEdit(x.i, { flip: !x.flip })} disabled={busy !== null} title="Mirror the picture left↔right to fix the 180° screen direction (free)" className={cn("rounded-lg border px-2.5 py-1.5 disabled:opacity-40", x.flip ? "border-brand/40 bg-brand/15 text-brand-2" : "border-white/10 text-zinc-300 hover:bg-white/5")}>
                          ⇋ {x.flip ? "Mirrored" : "Mirror shot"}
                        </button>
                      </>
                    )}
                    {x.status === "done" && s.done && !s.dynFilm && !!x.line && !x.mute && (
                      <button onClick={() => setVoicing(voicing === x.i ? null : x.i)} disabled={busy !== null} title="Re-voice words the video model pronounced wrongly, in the same character's voice (SWD Dub)" className={cn("inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 disabled:opacity-40", voicing === x.i ? "border-sky-400/50 bg-sky-400/15 text-sky-200" : "border-white/10 text-zinc-300 hover:bg-white/5")}>
                        🗣️ Fix voice
                      </button>
                    )}
                    {x.status === "done" && s.done && (
                      <>
                      <button onClick={() => { const open = fixing === x.i && fixMode === "smart_edit"; setFixMode("smart_edit"); setFixing(open ? null : x.i); }} disabled={busy !== null} title="Edit this shot by describing the change: background, lighting, outfit, add or remove objects (Seedance 2.5 Smart Edit)" className={cn("inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 disabled:opacity-40", fixing === x.i && fixMode === "smart_edit" ? "border-brand/40 bg-brand/15 text-brand-2" : "border-white/10 text-zinc-300 hover:bg-white/5")}>
                        ✨ Smart Edit
                      </button>
                      <button onClick={() => { const open = fixing === x.i && fixMode === "object_swap"; setFixMode("object_swap"); setFixing(open ? null : x.i); }} disabled={busy !== null} title="Rebuild this shot with the right character, outfit or prop from a photo (SWD Fix)" className={cn("inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 disabled:opacity-40", fixing === x.i && fixMode === "object_swap" ? "border-brand/40 bg-brand/15 text-brand-2" : "border-white/10 text-zinc-300 hover:bg-white/5")}>
                        🛠️ Fix shot
                      </button>
                      </>
                    )}
                    <button onClick={() => setAsk(x.i)} disabled={busy !== null} className={cn("inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 disabled:opacity-40", x.drift ? "border-amber-400/40 bg-amber-400/10 font-semibold text-amber-200 hover:bg-amber-400/20" : "border-white/10 text-zinc-300 hover:bg-white/5")}>
                      <RotateCcw className="h-3.5 w-3.5" /> Regenerate scene
                    </button>
                    </>
                  )}
                </div>
              )}
              {x.fix && (
                <p className={cn("relative mt-3 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs", x.fix.status === "failed" ? "border-red-400/30 bg-red-500/10 text-red-200" : x.fix.status === "done" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-brand/30 bg-brand/10 text-brand-2")}>
                  🛠️ {x.fix.status === "submitted" ? `${x.fix.mode === "smart_edit" ? "Smart-editing" : "Fixing"} this shot with SWD Fix (${x.fix.mode === "object_swap" ? "swap" : x.fix.mode === "smart_edit" ? "Smart Edit" : "remix"}, ${x.fix.res}, ≈${x.fix.est} credits)… usually 3–10 min.` : x.fix.status === "done" ? `${x.fix.mode === "smart_edit" ? "Edited with Smart Edit" : "Fixed with SWD Fix"}${x.fix.charged ? ` · ${x.fix.charged} credits` : ""}.` : `Fix failed: ${x.fix.error || "error"}`}
                  {x.canUndo && s.done && <button onClick={() => undo(x.i)} disabled={busy !== null} className="rounded-lg border border-white/15 px-2 py-1 text-zinc-200 hover:bg-white/5 disabled:opacity-40">{busy === x.i ? "…" : "↩ Undo fix (free)"}</button>}
                </p>
              )}
              {!x.fix && x.canUndo && s.done && (
                <button onClick={() => undo(x.i)} disabled={busy !== null} className="relative mt-3 rounded-lg border border-white/15 px-2 py-1 text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-40">↩ Undo fix (free)</button>
              )}
              {x.dub?.status && (
                <p className={cn("relative mt-3 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs", x.dub.status === "failed" ? "border-red-400/30 bg-red-500/10 text-red-200" : x.dub.status === "done" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-sky-400/30 bg-sky-400/10 text-sky-200")}>
                  🗣️ {x.dub.status === "working" ? "Fixing the voice with SWD Dub… about 1 minute." : x.dub.status === "done" ? `Voice fixed with SWD Dub${x.dub.charged ? ` · ${x.dub.charged} credits` : ""}.` : `Voice fix failed: ${x.dub.error || "error"}`}
                </p>
              )}
              {x.canUndoDub && s.done && (
                <button onClick={() => undoDub(x.i)} disabled={busy !== null} className="relative mt-2 rounded-lg border border-white/15 px-2 py-1 text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-40">{busy === x.i ? "…" : "↩ Undo voice fix (free)"}</button>
              )}
              {voicing === x.i && x.status === "done" && (
                <FixVoice id={id} scene={x.i} hasKey={!!s.dubKey} initial={x.dub?.turns} initialSec={x.dub?.heardSec} price={s.dubPrice} onClose={() => setVoicing(null)} />
              )}
              {fixing === x.i && x.status === "done" && (
                <FixShot id={id} scene={x.i} refs={s.refs || []} refChars={s.refChars ?? null} names={s.refNames || []} hasKey={!!s.fixKey} dialogue={!!x.line && !x.mute} initialMode={fixMode} key={`${x.i}-${fixMode}`} onClose={() => setFixing(null)} />
              )}
              {x.dir && DIR_FIELDS.some((f) => x.dir![f.key]) && (
                <details className="relative mt-3 rounded-xl bg-white/[.03] px-3 py-2 text-xs text-zinc-400">
                  <summary className="cursor-pointer select-none font-semibold text-zinc-300">Director's notes</summary>
                  <dl className="mt-2 grid gap-1">
                    {DIR_FIELDS.filter((f) => x.dir![f.key]).map((f) => <div key={f.key}><dt className="inline font-semibold text-zinc-300">{f.label}: </dt><dd className="inline">{x.dir![f.key]}</dd></div>)}
                  </dl>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
