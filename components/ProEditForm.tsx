"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X, Loader2, Check } from "lucide-react";
import { cn } from "@/lib/cn";

export type ProTpl = { id: string; name: string; emoji: string; blurb: string; clips: number; duration: string; slots?: string[]; genres: string[]; orientation: "landscape" | "portrait" };
export type ProGenre = { id: string; name: string; emoji: string };
type Slot = { id: string; kind: "video" | "image"; name: string; duration: number; preview: string; orientation: "landscape" | "portrait" } | null;

// Pro Edit: pengguna pilih template, muat naik satu fail bagi setiap slot (ikut susunan cerita), studio edit & hantar balik.
export default function ProEditForm({ templates, genres, price }: { templates: ProTpl[]; genres: ProGenre[]; price: number }) {
  const router = useRouter();
  const [genre, setGenre] = useState("");
  const [first, setFirst] = useState<Slot>(null); // klip pertama menentukan bentuk (landscape / portrait)
  const shape = first?.orientation || null;
  const fits = templates.filter((x) => (!genre || x.genres.includes(genre)) && (!shape || x.orientation === shape));
  const [tid, setTid] = useState("");
  const t = fits.find((x) => x.id === tid) || null;
  const [up, setUp] = useState<{ k: number; pct: number } | null>(null);
  const [rights, setRights] = useState(false);
  const [title, setTitle] = useState("");
  const [taglines, setTaglines] = useState("");
  const [release, setRelease] = useState("");
  const [credit, setCredit] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [waiting, setWaiting] = useState<number | null>(null);

  useEffect(() => { fetch("/api/capcut", { cache: "no-store" }).then((r) => r.json()).then((d) => setWaiting(d.waiting ?? null)).catch(() => {}); }, []);
  useEffect(() => { setErr(""); }, [tid]);
  useEffect(() => { if (tid && !fits.some((x) => x.id === tid)) setTid(""); }, [genre, shape]); // eslint-disable-line react-hooks/exhaustive-deps

  function upload(k: number, f: File, asFirst = false) {
    setErr(""); setUp({ k, pct: 0 });
    const x = new XMLHttpRequest();
    x.open("POST", "/api/capcut/upload");
    x.setRequestHeader("Content-Type", f.type || "application/octet-stream");
    x.setRequestHeader("X-File-Name", encodeURIComponent(f.name));
    x.upload.onprogress = (e) => e.lengthComputable && setUp({ k, pct: Math.round((e.loaded / e.total) * 100) });
    x.onload = () => {
      setUp(null);
      try {
        const d = JSON.parse(x.responseText);
        if (x.status === 401) setErr("Connect your Swdbot API key first (🔑 API Key menu).");
        else if (x.status >= 400) setErr(d.error || "Upload failed");
        else {
          const v: Slot = { id: d.id, kind: d.kind, name: d.name, duration: d.duration, preview: URL.createObjectURL(f), orientation: d.orientation };
          if (asFirst) { if (d.kind !== "video") { setErr("Start with a video — we use it to match the template shape."); return; } setFirst(v); }

        }
      } catch { setErr("Upload failed"); }
    };
    x.onerror = () => { setUp(null); setErr("Upload failed"); };
    x.send(f);
  }

  const ready = !!t && !!genre && !!first && title.trim().length > 0 && rights && !up;

  async function go() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/capcut", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: t!.id, genre, video: first!.id, title, taglines, release, credit, confirm: true }) });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`); else throw new Error(d.error || "Failed to send");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <section className="panel p-5">
          <p className="field-label">1 · Film genre</p>
          <div className="flex flex-wrap gap-2">
            {genres.map((g) => <button key={g.id} type="button" onClick={() => setGenre(g.id)} className={cn("chip", genre === g.id && "chip-on")}>{g.emoji} {g.name}</button>)}
          </div>
        </section>

        <section className="panel p-5">
          <p className="field-label">2 · Your video <span className="font-normal text-zinc-500">— just one video; we cut it into the template's shots for you</span></p>
          {first ? (
            <div className="flex items-center gap-3">
              <video src={first.preview} muted playsInline preload="metadata" className={cn("rounded-md bg-black object-cover", first.orientation === "portrait" ? "h-24 w-14" : "h-14 w-24")} />
              <p className="flex-1 text-xs text-zinc-300"><Check className="mr-1 inline h-3 w-3 text-emerald-400" />{first.name} · {first.duration}s · <b>{first.orientation === "portrait" ? "Portrait (vertical)" : "Landscape (wide)"}</b></p>
              <button type="button" onClick={() => { setFirst(null); setTid(""); }} className="text-zinc-500 hover:text-red-300"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <label className="grid h-20 cursor-pointer place-items-center rounded-xl border border-dashed border-white/20 text-sm text-zinc-400 hover:border-brand/60 hover:text-white">
              {up?.k === -1 ? <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {up.pct}%</span> : "🎬 Upload your video (MP4 / MOV)"}
              <input type="file" accept="video/*" className="hidden" disabled={!!up} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(-1, f, true); e.target.value = ""; }} />
            </label>
          )}
        </section>

        <section className="panel p-5">
          <p className="field-label">3 · Choose a pro template {shape && <span className="font-normal text-zinc-500">— {shape} templates{genre ? ` for ${genres.find((g) => g.id === genre)?.name}` : ""}</span>}</p>
          {!genre || !shape ? <p className="text-sm text-zinc-500">Pick a genre and upload your video to see matching templates.</p>
            : !fits.length ? <p className="text-sm text-amber-200">No studio template for this genre in {shape} yet — try another genre, or use the ⚡ Instant teaser (it works with any shape).</p>
            : (
            <div className="grid gap-3 sm:grid-cols-3">
              {fits.map((x) => (
                <button key={x.id} type="button" onClick={() => setTid(x.id)}
                  className={cn("rounded-xl border p-4 text-left transition", x.id === tid ? "border-brand/60 bg-brand/10 ring-1 ring-brand" : "border-white/10 bg-white/[.03] hover:border-white/30")}>
                  <p className="text-2xl">{x.emoji}</p>
                  <p className="mt-1 font-semibold text-white">{x.name}</p>
                  <p className="mt-1 text-xs text-zinc-400">{x.blurb}</p>
                  <p className="mt-2 text-[11px] text-zinc-500">{x.duration} · {x.clips} shot{x.clips > 1 ? "s" : ""} from your video · {x.orientation}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="panel space-y-4 p-5">
          <p className="field-label">4 · Title cards <span className="font-normal text-zinc-500">— added to your finished trailer</span></p>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Film title <span className="text-red-300">*</span></label>
            <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 60))} placeholder="e.g. HIKAYAT API" className="input" />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Taglines — optional, one line each (up to 4), shown over your trailer</label>
            <textarea value={taglines} onChange={(e) => setTaglines(e.target.value.slice(0, 300))} rows={3} placeholder={"e.g. ONE LEGEND\nONE LAST FIGHT"} className="input" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Release / date line</label>
              <input value={release} onChange={(e) => setRelease(e.target.value.slice(0, 60))} placeholder="e.g. IN CINEMAS · RAYA 2027" className="input" />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Presented by (optional)</label>
              <input value={credit} onChange={(e) => setCredit(e.target.value.slice(0, 60))} placeholder="e.g. SWD STUDIOS PRESENTS" className="input" />
            </div>
          </div>
          <p className="text-xs text-zinc-500">Your title appears on a cinematic end card (about 5 seconds) in the style of your genre. The template keeps its own look and music.</p>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="panel space-y-4 p-5">
          <p className="text-sm text-zinc-300">{t ? <><b>{t.emoji} {t.name}</b> · {t.duration}</> : "Choose a genre, upload your video and pick a template."}</p>
          <label className="flex items-start gap-2 text-xs text-zinc-400">
            <input type="checkbox" className="mt-0.5" checked={rights} onChange={(e) => setRights(e.target.checked)} />
            <span>I filmed this video myself or have the rights to use it (no clips from films, TV or other creators).</span>
          </label>
          <div className="rounded-xl bg-white/[.04] p-3 text-xs text-zinc-300">
            Cost: <b>{price} Swdbot credits</b>
            <span className="block text-zinc-500">Charged only when your edited video is delivered.</span>
            <span className="block text-zinc-500">Usually ready in 10–30 minutes{waiting ? ` · ${waiting} order(s) in the queue now` : ""}.</span>
          </div>
          {err && <p className="text-sm text-red-300">{err}</p>}
          <button type="button" onClick={go} disabled={!ready || busy} className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-glow disabled:opacity-40">
            {busy ? "Sending…" : `🎬 Send to studio · ${price} credits`}
          </button>
          {!ready && <p className="text-xs text-zinc-500">{!genre ? "Pick a genre." : !first ? "Upload your video." : !t ? "Choose a template." : !title.trim() ? "Write your film title." : !rights ? "Confirm you can use the video." : ""}</p>}
        </div>
      </aside>
    </div>
  );
}
