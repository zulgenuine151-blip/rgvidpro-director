"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X, ImagePlus, Loader2 } from "lucide-react";
import { fileToDataUri } from "@/components/RefImages";
import { cn } from "@/lib/cn";

type Style = { slug: string; name: string; emoji: string; tagline: string; lines: string[]; release: string };
type Src = { source: string; url: string; duration: number; width: number; height: number };
const MAX_VIDEOS = 6, MAX_IMAGES = 2;

// Teaser filem daripada VIDEO PENGGUNA SENDIRI (wajib) + hingga 2 gambar rujukan (pilihan).
// Pelayan memotong video ikut rentak gaya, kemudian menambah kad tajuk, gred warna, kesan bunyi & skor (pilihan).
export default function TeaserForm({ initial, styles, durations }: { initial: string; styles: Style[]; durations: number[] }) {
  const router = useRouter();
  const [slug, setSlug] = useState(initial);
  const st = styles.find((s) => s.slug === slug) || styles[0];
  const [videos, setVideos] = useState<Src[]>([]);
  const [upPct, setUpPct] = useState<number | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [taglines, setTaglines] = useState("");
  const [release, setRelease] = useState("");
  const [credit, setCredit] = useState("");
  const [length, setLength] = useState(30);
  const [music, setMusic] = useState(false);
  const [price, setPrice] = useState<{ price?: number; music: boolean; credits: Record<string, number> } | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { fetch("/api/teaser", { cache: "no-store" }).then((r) => r.json()).then(setPrice).catch(() => null); }, []);
  useEffect(() => { window.history.replaceState(null, "", `/create/${slug}`); }, [slug]);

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
        if (x.status === 401) setErr("Connect your Swdbot API key first (🔑 API Key menu).");
        else if (x.status >= 400) setErr(d.error || "Upload failed");
        else setVideos((v) => [...v, d].slice(0, MAX_VIDEOS));
      } catch { setErr("Upload failed"); }
    };
    x.onerror = () => { setUpPct(null); setErr("Upload failed"); };
    x.send(f);
  }

  const footage = videos.reduce((a, v) => a + v.duration, 0);
  const base = price?.price ?? 5;
  const score = music && price?.credits ? price.credits[String(length)] : 0;
  const cost = Math.round((base + score) * 100) / 100;
  const ready = videos.length > 0 && footage >= 4 && title.trim().length > 0 && rights && upPct == null;

  async function go() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/teaser", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ style: slug, sources: videos.map((v) => v.source), images, title, taglines, release, credit, length, music, confirm: true }) });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`); else throw new Error(d.error || "Failed to start");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <div className="panel overflow-hidden">
          <div className="relative aspect-[21/9] bg-black">
            <video key={st.slug} src={`/api/samples/${st.slug}`} poster={`/api/tpl-img/${st.slug}`} muted autoPlay loop playsInline className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <p className="font-display text-2xl font-bold text-white">{st.emoji} {st.name}</p>
              <p className="mt-1 max-w-xl text-sm text-zinc-300">{st.tagline}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-4 lg:grid-cols-6">
            {styles.map((s) => (
              <button key={s.slug} type="button" onClick={() => setSlug(s.slug)} title={s.tagline}
                className={cn("group overflow-hidden rounded-lg border text-left transition", s.slug === slug ? "border-brand ring-1 ring-brand" : "border-white/10 hover:border-white/30")}>
                <div className="relative aspect-video bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/tpl-img/${s.slug}`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                </div>
                <p className="truncate px-2 py-1 text-[11px] text-zinc-300">{s.emoji} {s.name}</p>
              </button>
            ))}
          </div>
        </div>

        <section className="panel p-5">
          <p className="field-label">1 · Your video <span className="text-red-300">*</span> <span className="font-normal text-zinc-500">— up to {MAX_VIDEOS} clips, in story order</span></p>
          <div className="space-y-2">
            {videos.map((v, k) => (
              <div key={v.source} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.03] p-2">
                <video src={v.url} muted playsInline preload="metadata" className="h-14 w-24 rounded-md bg-black object-cover" />
                <p className="flex-1 text-xs text-zinc-300">Clip {k + 1} · {Math.round(v.duration * 10) / 10} s · {v.width}×{v.height}</p>
                <button type="button" onClick={() => setVideos(videos.filter((_, q) => q !== k))} className="text-zinc-500 hover:text-red-300"><X className="h-4 w-4" /></button>
              </div>
            ))}
            {videos.length < MAX_VIDEOS && (
              <label className="grid cursor-pointer place-items-center rounded-xl border border-dashed border-white/20 bg-white/[.03] px-4 py-8 text-center text-sm text-zinc-400 transition hover:border-brand/60 hover:text-white">
                {upPct != null ? <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Uploading… {upPct}%</span>
                  : <span><span className="block text-3xl">🎬</span>{videos.length ? "Add another clip" : "Upload your video (MP4 / MOV)"}</span>}
                <input type="file" accept="video/*" className="hidden" disabled={upPct != null} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
              </label>
            )}
          </div>
          <p className="mt-2 text-xs text-zinc-500">We pick the strongest moments from your footage and cut them to the rhythm of the style. More footage = more variety. {footage > 0 && `You have ${Math.round(footage)} s of footage.`}</p>
        </section>

        <section className="panel p-5">
          <p className="field-label">2 · Reference images <span className="font-normal text-zinc-500">— optional, up to {MAX_IMAGES}</span></p>
          <div className="flex flex-wrap gap-3">
            {images.map((img, k) => (
              <div key={k} className="relative h-24 w-40 overflow-hidden rounded-lg border border-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt="" className="h-full w-full object-cover" />
                <button type="button" onClick={() => setImages(images.filter((_, q) => q !== k))} className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white"><X className="h-3 w-3" /></button>
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <label className="grid h-24 w-40 cursor-pointer place-items-center rounded-lg border border-dashed border-white/20 text-xs text-zinc-400 hover:border-brand/60 hover:text-white">
                <span className="flex flex-col items-center gap-1"><ImagePlus className="h-5 w-5" /> Add image</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const d = await fileToDataUri(f); setImages((x) => [...x, d].slice(0, MAX_IMAGES)); } e.target.value = ""; }} />
              </label>
            )}
          </div>
          <p className="mt-2 text-xs text-zinc-500">E.g. your poster or main character. Image 1 appears in the middle, image 2 just before the title card, with a slow cinematic zoom.</p>
        </section>

        <section className="panel space-y-4 p-5">
          <p className="field-label">3 · Title cards</p>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Title <span className="text-red-300">*</span></label>
            <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 60))} placeholder="e.g. HIKAYAT API" className="input" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Taglines — one line each, up to 4 (empty = the style&apos;s own lines)</label>
            <textarea value={taglines} onChange={(e) => setTaglines(e.target.value.slice(0, 300))} rows={3} placeholder={st.lines.join("\n")} className="input" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Release / date line</label>
              <input value={release} onChange={(e) => setRelease(e.target.value.slice(0, 60))} placeholder={`e.g. ${st.release} · RAYA 2027`} className="input" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Presented by (optional)</label>
              <input value={credit} onChange={(e) => setCredit(e.target.value.slice(0, 60))} placeholder="e.g. SWD STUDIOS PRESENTS" className="input" />
            </div>
          </div>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="panel space-y-4 p-5">
          <div>
            <p className="field-label">Teaser length</p>
            <div className="flex flex-wrap gap-2">
              {durations.map((d) => <button key={d} type="button" onClick={() => setLength(d)} className={cn("chip", length === d && "chip-on")}>{d}s</button>)}
            </div>
            <p className="mt-1 text-xs text-zinc-500">+ a 5.6 s title card at the end.{footage > 0 && footage < length * 0.6 ? " Your footage is short, so clips may repeat less and the teaser may come out shorter." : ""}</p>
          </div>
          {price?.music && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={music} onChange={(e) => setMusic(e.target.checked)} />
              <span><b>🎵 Trailer score by SWD Music</b> <span className="text-zinc-400">— original music in the style&apos;s mood (+≈{price.credits[String(length)]} credits). Without it, the teaser has the style&apos;s sound design and your clips&apos; own sound.</span></span>
            </label>
          )}
          <label className="flex items-start gap-2 text-xs text-zinc-400">
            <input type="checkbox" className="mt-0.5" checked={rights} onChange={(e) => setRights(e.target.checked)} />
            <span>I filmed this footage myself or have the rights to use it (no clips from films, TV or other creators).</span>
          </label>
          <div className="rounded-xl bg-white/[.04] p-3 text-xs text-zinc-300">
            Cost: <b>{score ? "≈" : ""}{cost} Swdbot credits</b>{score ? <> ({base} teaser + ≈{score} score)</> : null}<span className="block text-zinc-500">Charged only when your teaser is ready.</span>
          </div>
          {err && <p className="text-sm text-red-300">{err}</p>}
          <button type="button" onClick={go} disabled={!ready || busy} className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-glow disabled:opacity-40">
            {busy ? "Starting…" : `🎬 Make my teaser · ${cost} credits`}
          </button>
          {!ready && <p className="text-xs text-zinc-500">{!videos.length ? "Upload at least one video." : !title.trim() ? "Write the title." : !rights ? "Confirm you can use the footage." : footage < 4 ? "Your video must be at least 4 seconds." : ""}</p>}
        </div>
      </aside>
    </div>
  );
}
