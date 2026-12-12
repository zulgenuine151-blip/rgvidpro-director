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
  const [slots, setSlots] = useState<Slot[]>([]);
  const [up, setUp] = useState<{ k: number; pct: number } | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [waiting, setWaiting] = useState<number | null>(null);

  useEffect(() => { fetch("/api/capcut", { cache: "no-store" }).then((r) => r.json()).then((d) => setWaiting(d.waiting ?? null)).catch(() => {}); }, []);
  // Template baharu: slot 1 = klip pertama yang sudah dimuat naik
  useEffect(() => { setSlots(t ? Array.from({ length: t.clips }, (_, i) => (i === 0 ? first : null)) : []); setErr(""); }, [tid, t?.clips]); // eslint-disable-line react-hooks/exhaustive-deps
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
          else if (shape && d.kind === "video" && d.orientation !== shape) setErr(`This clip is ${d.orientation}, but your teaser is ${shape}. Use a ${shape} clip.`);
          else setSlots((s) => s.map((x, i) => (i === k ? v : x)));
        }
      } catch { setErr("Upload failed"); }
    };
    x.onerror = () => { setUp(null); setErr("Upload failed"); };
    x.send(f);
  }

  const filled = slots.filter(Boolean).length;
  const ready = !!t && !!genre && filled === t.clips && rights && !up;

  async function go() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/capcut", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: t!.id, genre, files: slots.map((s) => s!.id), confirm: true }) });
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
          <p className="field-label">2 · Your first clip <span className="font-normal text-zinc-500">— we match the template to its shape</span></p>
          {first ? (
            <div className="flex items-center gap-3">
              <video src={first.preview} muted playsInline preload="metadata" className={cn("rounded-md bg-black object-cover", first.orientation === "portrait" ? "h-24 w-14" : "h-14 w-24")} />
              <p className="flex-1 text-xs text-zinc-300"><Check className="mr-1 inline h-3 w-3 text-emerald-400" />{first.name} · {first.duration}s · <b>{first.orientation === "portrait" ? "Portrait (vertical)" : "Landscape (wide)"}</b></p>
              <button type="button" onClick={() => { setFirst(null); setTid(""); }} className="text-zinc-500 hover:text-red-300"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <label className="grid h-20 cursor-pointer place-items-center rounded-xl border border-dashed border-white/20 text-sm text-zinc-400 hover:border-brand/60 hover:text-white">
              {up?.k === -1 ? <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {up.pct}%</span> : "🎬 Upload your first video clip"}
              <input type="file" accept="video/*" className="hidden" disabled={!!up} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(-1, f, true); e.target.value = ""; }} />
            </label>
          )}
        </section>

        <section className="panel p-5">
          <p className="field-label">3 · Choose a pro template {shape && <span className="font-normal text-zinc-500">— {shape} templates{genre ? ` for ${genres.find((g) => g.id === genre)?.name}` : ""}</span>}</p>
          {!genre || !shape ? <p className="text-sm text-zinc-500">Pick a genre and upload your first clip to see matching templates.</p>
            : !fits.length ? <p className="text-sm text-amber-200">No studio template for this genre in {shape} yet — try another genre, or use the ⚡ Instant teaser (it works with any shape).</p>
            : (
            <div className="grid gap-3 sm:grid-cols-3">
              {fits.map((x) => (
                <button key={x.id} type="button" onClick={() => setTid(x.id)}
                  className={cn("rounded-xl border p-4 text-left transition", x.id === tid ? "border-brand/60 bg-brand/10 ring-1 ring-brand" : "border-white/10 bg-white/[.03] hover:border-white/30")}>
                  <p className="text-2xl">{x.emoji}</p>
                  <p className="mt-1 font-semibold text-white">{x.name}</p>
                  <p className="mt-1 text-xs text-zinc-400">{x.blurb}</p>
                  <p className="mt-2 text-[11px] text-zinc-500">{x.clips} clip{x.clips > 1 ? "s" : ""} · {x.duration} · {x.orientation}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        {t && t.clips > 1 && (
        <section className="panel p-5">
          <p className="field-label">4 · The rest of your clips <span className="font-normal text-zinc-500">— {t.clips} in total, in story order ({shape} videos or photos)</span></p>
          <div className="grid gap-3 sm:grid-cols-2">
            {slots.map((s, k) => (
              <div key={`${tid}-${k}`} className="rounded-xl border border-white/10 bg-white/[.03] p-2">
                <p className="mb-1.5 px-1 text-xs text-zinc-400">Slot {k + 1}{t.slots?.[k] ? ` — ${t.slots[k]}` : ""}</p>
                {s ? (
                  <div className="flex items-center gap-3">
                    {s.kind === "video"
                      ? <video src={s.preview} muted playsInline preload="metadata" className="h-14 w-24 rounded-md bg-black object-cover" />
                      // eslint-disable-next-line @next/next/no-img-element
                      : <img src={s.preview} alt="" className="h-14 w-24 rounded-md bg-black object-cover" />}
                    <p className="flex-1 truncate text-xs text-zinc-300"><Check className="mr-1 inline h-3 w-3 text-emerald-400" />{s.name}{s.kind === "video" ? ` · ${s.duration}s` : ""}</p>
                    <button type="button" onClick={() => setSlots(slots.map((v, i) => (i === k ? null : v)))} className="text-zinc-500 hover:text-red-300"><X className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <label className="grid h-14 cursor-pointer place-items-center rounded-lg border border-dashed border-white/20 text-xs text-zinc-400 hover:border-brand/60 hover:text-white">
                    {up?.k === k ? <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {up.pct}%</span> : "＋ Upload video or photo"}
                    <input type="file" accept="video/*,image/jpeg,image/png,image/webp" className="hidden" disabled={!!up}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(k, f); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-500">Some slots in the template are very short (under a second), so use clips with action from the start.</p>
        </section>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="panel space-y-4 p-5">
          <p className="text-sm text-zinc-300">{t ? <><b>{t.emoji} {t.name}</b> · {filled}/{t.clips} clips</> : "Choose a genre, upload a clip and pick a template."}</p>
          <label className="flex items-start gap-2 text-xs text-zinc-400">
            <input type="checkbox" className="mt-0.5" checked={rights} onChange={(e) => setRights(e.target.checked)} />
            <span>I filmed these clips myself or have the rights to use them (no clips from films, TV or other creators).</span>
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
          {!ready && <p className="text-xs text-zinc-500">{!genre ? "Pick a genre." : !first ? "Upload your first clip." : !t ? "Choose a template." : filled < t.clips ? `Upload ${t.clips - filled} more clip(s).` : !rights ? "Confirm you can use the clips." : ""}</p>}
        </div>
      </aside>
    </div>
  );
}
