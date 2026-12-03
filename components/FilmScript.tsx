"use client";
import { useEffect, useState } from "react";
import { DIR_FIELDS, type Direction } from "@/lib/direction";

type Script = { title: string; story: string; character: string; style: string; lang: string; sceneSec: number; model: string; scenes: { i: number; text: string; line: string; dir?: Direction | null; status: string; mute?: boolean }[] };
const tc = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const ST: Record<string, string> = { done: "✓ done", failed: "✕ failed", submitted: "⏳ generating", pending: "• waiting" };

export function scriptText(s: Script) {
  const sec = s.sceneSec || 15;
  return [
    `SKRIP FILEM: ${s.title || "Tanpa tajuk"}`,
    `Style: ${s.style} · Model: ${s.model} · ${s.scenes.length} scenes × ${sec}s${s.lang ? ` · Dialogue language: ${s.lang}` : ""}`,
    "",
    s.story ? `SINOPSIS\n${s.story}\n` : "",
    s.character ? `WATAK\n${s.character}\n` : "",
    "BABAK",
    ...s.scenes.map((x) => [
      `\nBABAK ${x.i + 1}  [${tc(x.i * sec)}–${tc((x.i + 1) * sec)}]`,
      x.text,
      x.line ? `DIALOG/NARATIF: ${x.line}` : "",
      ...DIR_FIELDS.filter((f) => x.dir?.[f.key]).map((f) => `${f.label.replace(/^\S+\s/, "").toUpperCase()}: ${x.dir![f.key]}`),
    ].filter(Boolean).join("\n")),
  ].filter((x) => x !== "").join("\n");
}

export default function FilmScript({ id }: { id: number }) {
  const [s, setS] = useState<Script | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  async function toggleMute(i: number, mute: boolean) {
    setBusy(i);
    const r = await fetch(`/api/film/${id}/mute`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene: i, mute }) }).then((x) => x.json()).catch(() => ({}));
    if (r.ok) window.location.reload(); else { setBusy(null); alert(r.error || "Could not change this scene"); }
  }
  useEffect(() => { fetch(`/api/film/${id}`).then((r) => (r.ok ? r.json() : null)).then(setS).catch(() => {}); }, [id]);
  if (!s) return null;
  const sec = s.sceneSec || 15;
  function download() {
    const blob = new Blob([scriptText(s!)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `script-${(s!.title || "film").replace(/[^\w-]+/g, "-").toLowerCase()}-${id}.txt`; a.click();
  }
  return (
    <section className="mt-6 rounded-3xl border border-line bg-panel/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold">📜 Skrip{s.title ? `: ${s.title}` : ""}</h3>
        <button onClick={download} className="btn-ghost text-sm">⬇️ Download script (.txt)</button>
      </div>
      {s.character && <p className="mt-2 text-sm text-zinc-400"><b className="text-zinc-200">Characters:</b> {s.character}</p>}
      <ol className="mt-4 space-y-3">
        {s.scenes.map((x) => (
          <li key={x.i} className="rounded-2xl border border-white/5 bg-white/[.02] p-3 text-sm">
            <div className="flex justify-between text-xs text-zinc-500">
              <span className="font-bold text-zinc-300">Scene {x.i + 1} · {tc(x.i * sec)}–{tc((x.i + 1) * sec)}</span>
              <span>{ST[x.status] || x.status}</span>
            </div>
            <p className="mt-1 text-zinc-300">{x.text}</p>
            {x.line && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <p className={`flex-1 rounded-lg px-2 py-1 ${x.mute ? "bg-white/[.03] text-zinc-500 line-through" : "bg-sky-400/[.06] text-sky-200"}`}>💬 {x.line}</p>
                {x.status === "done" && (
                  <button onClick={() => toggleMute(x.i, !x.mute)} disabled={busy !== null} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-zinc-300 hover:bg-white/5 disabled:opacity-40">
                    {busy === x.i ? "…" : x.mute ? "🔊 Unmute dialogue" : "🔇 Mute dialogue"}
                  </button>
                )}
              </div>
            )}
            {x.dir && DIR_FIELDS.some((f) => x.dir![f.key]) && (
              <dl className="mt-2 grid gap-1 rounded-lg bg-white/[.03] p-2 text-xs text-zinc-400">
                {DIR_FIELDS.filter((f) => x.dir![f.key]).map((f) => <div key={f.key}><dt className="inline font-semibold text-zinc-300">{f.label}: </dt><dd className="inline">{x.dir![f.key]}</dd></div>)}
              </dl>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
