"use client";
import { VIDEO_FEE } from "@/lib/swdPrice";
// Sawaddi Motion Transfer: muat naik video asal → pilih gaya / watak → jana video dengan gerakan & kamera yang sama
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import RefImages from "@/components/RefImages";
import { MOTION_TEMPLATES, type MotionTemplate } from "@/lib/motionTemplates";
import { cn } from "@/lib/cn";
import { meshVideo } from "@/lib/faceMeshClient";

type Src = { source: string; url: string; duration: number; width: number; height: number };
type Engine = { id: string; label: string; note: string; maxSec: number; sec: number; resolutions: string[]; est: Record<string, number | null> };

const cr = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-US");

export default function MotionForm({ initial }: { initial: string }) {
  const router = useRouter();
  const [slug, setSlug] = useState(initial);
  const t = MOTION_TEMPLATES.find((x) => x.slug === slug) as MotionTemplate;
  const [src, setSrc] = useState<Src | null>(null);
  // Recreate This: klip gerakan template digunakan sebagai video sumber (pengguna boleh tukar ke video sendiri)
  const clipSrc = (x?: MotionTemplate): Src | null => x?.clip ? { source: `t:${x.slug}`, url: `/api/samples/${x.slug}`, duration: 10, width: 720, height: 1280 } : null;
  useEffect(() => { setSrc((cur) => (!cur || cur.source.startsWith("t:")) ? clipSrc(MOTION_TEMPLATES.find((x) => x.slug === slug)) : cur); }, [slug]);
  const [upPct, setUpPct] = useState<number | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [prompt, setPrompt] = useState("");
  const [engines, setEngines] = useState<Engine[]>([]);
  const [engine, setEngine] = useState("");
  const [res, setRes] = useState("");
  const [rights, setRights] = useState(false);
  // Recast: video face-mesh yang disediakan dalam pelayar + semakan pengguna
  const [mesh, setMesh] = useState<{ source: string; url: string; cover: number; gap: number } | null>(null);
  const [meshPct, setMeshPct] = useState<number | null>(null);
  const [meshOk, setMeshOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const styles = MOTION_TEMPLATES.filter((x) => x.mode === "style");

  // Enjin & anggaran ikut templat + panjang video
  useEffect(() => {
    let stop = false;
    fetch(`/api/motion/plan?tpl=${slug}&sec=${src ? Math.ceil(src.duration) : 10}`).then((r) => r.json()).then((d) => {
      if (stop) return;
      const list: Engine[] = d.engines || [];
      setEngines(list);
      setEngine((cur) => (list.some((e) => e.id === cur) ? cur : list[0]?.id || ""));
    }).catch(() => {});
    return () => { stop = true; };
  }, [slug, src]);
  const eng = engines.find((e) => e.id === engine);
  useEffect(() => { if (eng && !eng.resolutions.includes(res)) setRes(eng.resolutions.includes("720p") ? "720p" : eng.resolutions[0]); }, [eng, res]);
  const est = eng && res ? eng.est[res] : null;
  const maxImg = t.mode === "recast" ? (t.people === 2 ? 2 : 1) : engine === "kling-3-0-motion-control" ? 1 : t.mode === "swap" ? 4 : t.mode === "style" ? 7 : 8;
  // Face mesh bergantung pada video sumber & bilangan muka: sediakan semula bila salah satu berubah
  useEffect(() => { setMesh(null); setMeshOk(false); }, [src?.source, t.people, t.mesh]);

  async function prepareMesh() {
    if (!src) return;
    setErr(""); setMeshPct(0); setMeshOk(false);
    try {
      const r = await meshVideo(src.url, t.people === 2 ? 2 : 1, (p) => setMeshPct(Math.round(p * 100)));
      const up = await fetch("/api/edit/upload", { method: "POST", headers: { "Content-Type": r.blob.type || "video/webm" }, body: r.blob });
      const d = await up.json();
      if (!up.ok || !d.source) throw new Error(d.error || "Upload of the face-mesh video failed");
      setMesh({ source: d.source, url: d.url, cover: r.frames ? Math.round((r.withFace / r.frames) * 100) : 0, gap: r.missedStreak });
    } catch (e: any) { setErr(`Face mesh: ${e.message || e}`); }
    setMeshPct(null);
  }
  useEffect(() => { if (images.length > maxImg) setImages(images.slice(0, maxImg)); }, [maxImg, images]);

  function upload(f: File) {
    setErr(""); setUpPct(0);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/edit/upload");
    x.setRequestHeader("Content-Type", f.type || "video/mp4");
    x.upload.onprogress = (e) => e.lengthComputable && setUpPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      setUpPct(null);
      try {
        const d = JSON.parse(x.responseText);
        if (x.status >= 400) setErr(d.error || "Upload failed");
        else if (d.duration < 4) setErr("The video must be at least 4 seconds long");
        else setSrc(d);
      } catch { setErr("Upload failed"); }
    };
    x.onerror = () => { setUpPct(null); setErr("Upload failed"); };
    x.send(f);
  }

  const needImg = t.mode !== "style";
  const needCount = t.mode === "recast" && t.people === 2 ? 2 : 1;
  const meshReady = !t.mesh || (!!mesh && meshOk);
  const ready = !!src && !!eng && (!needImg || images.length >= needCount) && (t.mode !== "swap" || prompt.trim().length >= 4) && meshReady && rights;
  const used = src && eng ? Math.min(src.duration, eng.maxSec) : 0;

  async function go() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/motion", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tpl: slug, source: src!.source, images, prompt, engine, resolution: res, prepared: mesh?.source, meshOk, confirm: true }) });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`); else throw new Error(d.error || "Failed to start");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const imgLabel = useMemo(() => t.mode === "recast" ? (t.people === 2 ? "Two character photos — photo 1 replaces the first person (left / speaks first), photo 2 the second" : t.body ? "Your character — a full-body photo showing the outfit works best" : "Your character — a clear, front-facing face photo")
    : t.mode === "swap" ? "Photo of the new person / outfit / product (1–4)"
    : t.mode === "style" ? "Your characters (optional) — they replace the people in the video"
    : engine === "kling-3-0-motion-control" ? "Your character (1 photo, full body works best)"
    : "Your characters, and a location photo if you want a new place (up to 8)", [t.mode, t.people, t.body, engine]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <div className="panel overflow-hidden">
          <div className="relative aspect-[21/9]">
            <video key={t.slug} src={`/api/samples/${t.slug}`} poster={t.cover} muted autoPlay loop playsInline className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <p className="font-display text-2xl font-bold text-white">{t.emoji} {t.name}</p>
              <p className="mt-1 max-w-xl text-sm text-zinc-300">{t.tagline}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 p-4">
            {MOTION_TEMPLATES.filter((x) => x.mode !== "style").map((x) => (
              <button key={x.slug} type="button" className={cn("chip", slug === x.slug && "chip-on")} onClick={() => setSlug(x.slug)}>{x.emoji} {x.name}</button>
            ))}
            <span className="mx-1 self-center text-xs text-zinc-500">Styles:</span>
            {styles.map((x) => (
              <button key={x.slug} type="button" className={cn("chip px-2.5 py-1.5 text-xs", slug === x.slug && "chip-on")} onClick={() => setSlug(x.slug)}>{x.name}</button>
            ))}
          </div>
        </div>

        <section className="panel p-5">
          <p className="field-label">1 · {src?.source.startsWith("t:") ? "Motion clip from this template" : "Your source video (4–30 seconds)"}</p>
          {src ? (
            <div className="space-y-2">
              <video src={src.url} controls className="max-h-80 w-full rounded-xl bg-black" />
              <p className="text-xs text-zinc-400">{Math.round(src.duration * 10) / 10} s · {src.width}×{src.height}
                {eng && src.duration > eng.maxSec ? ` · only the first ${eng.maxSec} s are used by ${eng.label}` : ""}
                <button type="button" className="ml-3 text-brand-2 hover:underline" onClick={() => setSrc(null)}>{src.source.startsWith("t:") ? "Use my own video instead" : "Change video"}</button>
                {t.clip && !src.source.startsWith("t:") && <button type="button" className="ml-3 text-brand-2 hover:underline" onClick={() => setSrc(clipSrc(t))}>Use the template clip</button>}</p>
            </div>
          ) : (
            <label className="grid cursor-pointer place-items-center rounded-xl border border-dashed border-white/20 bg-white/[.03] px-4 py-10 text-center text-sm text-zinc-400 transition hover:border-brand/60 hover:text-white">
              {upPct != null ? `Uploading… ${upPct}%` : <span><span className="block text-3xl">🎬</span>Upload MP4 / MOV — the moves, camera and timing are kept</span>}
              <input type="file" accept="video/*" className="hidden" disabled={upPct != null} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
            </label>
          )}
          <p className="mt-2 text-xs text-zinc-500">Use a video you filmed yourself or have the rights to — not clips from films, TV or other creators.
            {t.clip && !src && <button type="button" className="ml-2 text-brand-2 hover:underline" onClick={() => setSrc(clipSrc(t))}>Use the template clip</button>}</p>
        </section>

        {t.mesh && (
          <section className="panel p-5">
            <p className="field-label">Face mesh guide — runs on your device</p>
            <p className="mb-3 text-xs text-zinc-400">The face{t.people === 2 ? "s are" : " is"} tracked frame by frame and a thin mesh is drawn on top, so the new character copies every expression and lip movement. It takes about 5 seconds per second of video — keep this tab open. Works best with {t.people === 2 ? "two" : "one"} clearly visible face{t.people === 2 ? "s" : ""}, facing the camera.</p>
            {!src ? <p className="text-xs text-zinc-500">Upload your source video first.</p>
              : meshPct != null ? <p className="text-sm text-zinc-300">Tracking faces… {meshPct}% <span className="text-xs text-zinc-500">(keep this tab open)</span></p>
              : mesh ? (
                <div className="space-y-2">
                  <video src={mesh.url} controls className="max-h-80 w-full rounded-xl bg-black" />
                  <p className={cn("text-xs", mesh.cover >= 85 && mesh.gap <= 12 ? "text-emerald-300" : "text-amber-300")}>
                    Face found in {mesh.cover}% of frames{mesh.gap > 12 ? ` · longest gap ${mesh.gap} frames` : ""}{mesh.cover < 85 || mesh.gap > 12 ? " — the result may drift where the face is lost. Use a clip where the face stays visible." : ""}
                  </p>
                  <label className="flex items-start gap-2 text-xs text-zinc-300">
                    <input type="checkbox" checked={meshOk} onChange={(e) => setMeshOk(e.target.checked)} className="mt-0.5" />
                    I watched the whole clip — the mesh follows the face{t.people === 2 ? "s" : ""} correctly.
                  </label>
                  <button type="button" className="btn-ghost text-xs" onClick={prepareMesh}>↻ Prepare again</button>
                </div>
              ) : <button type="button" className="btn-ghost" onClick={prepareMesh}>🧠 Prepare face mesh</button>}
          </section>
        )}

        <section className="panel p-5">
          <p className="field-label">2 · {imgLabel}</p>
          <RefImages value={images} onChange={setImages} max={maxImg} hint={needImg ? "required" : "optional"} />
        </section>

        <section className="panel p-5">
          <p className="field-label">3 · {t.mode === "swap" ? "Who or what should be swapped? (required)" : "Extra direction (optional)"}</p>
          <textarea rows={3} className="input" value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, 800))}
            placeholder={t.mode === "recast" ? (t.people === 2 ? "E.g. photo 1 replaces the man on the left, photo 2 the woman on the right" : "E.g. keep the original clothes; the new character is slightly older") : t.mode === "swap" ? "E.g. replace the man in the blue shirt with the person in photo 1" : t.mode === "style" ? "E.g. warm sunset colours, keep the background simple" : "E.g. move the scene to a beach at sunset; photo 1 is the dancer"} />
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="panel p-5">
          <p className="field-label">Engine</p>
          <div className="space-y-2">
            {engines.length ? engines.map((e) => (
              <button key={e.id} type="button" onClick={() => setEngine(e.id)}
                className={cn("w-full rounded-xl border p-3 text-left transition", engine === e.id ? "border-brand/60 bg-brand/10" : "border-line bg-white/[.02] hover:border-brand/40")}>
                <p className="text-sm font-semibold text-white">{e.label}</p>
                <p className="text-xs text-zinc-400">{e.note}</p>
              </button>
            )) : <p className="text-xs text-zinc-500">Loading engines…</p>}
          </div>
          {eng && (
            <>
              <p className="field-label mt-4">Quality</p>
              <div className="flex flex-wrap gap-2">
                {eng.resolutions.map((r) => <button key={r} type="button" className={cn("chip", res === r && "chip-on")} onClick={() => setRes(r)}>{r}</button>)}
              </div>
            </>
          )}
          <div className="mt-4 rounded-xl border border-white/10 bg-white/[.03] p-3 text-sm">
            <p className="font-semibold text-white">Estimate: {est != null ? `≈${cr(est)} credits` : "—"}</p>
            <p className="text-xs text-zinc-400">{src ? `${Math.round(used * 10) / 10} s of video` : "for a 10 s video"} · charged per second of the source video · failed jobs are refunded · + {VIDEO_FEE} credits Director service fee when the video is ready</p>
          </div>
          <label className="mt-4 flex items-start gap-2 text-xs text-zinc-300">
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5" />
            I filmed this video myself or have the rights to use it, and I have permission to use the faces in my photos.
          </label>
          {err && <p className="mt-3 rounded-lg bg-red-500/10 p-2 text-xs text-red-300">{err}</p>}
          <button type="button" disabled={!ready || busy} onClick={go}
            className="mt-4 w-full rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-glow disabled:opacity-40">
            {busy ? "Starting…" : `🎬 Generate${est != null ? ` (≈${cr(est)} credits)` : ""}`}
          </button>
          {!src && <p className="mt-2 text-center text-xs text-zinc-500">Upload a video to start</p>}
        </div>
        <Link href="/?tab=templat#sawaddi-motion-transfer" className="block text-center text-xs text-zinc-500 hover:text-white">← All Motion Transfer templates</Link>
      </aside>
    </div>
  );
}
