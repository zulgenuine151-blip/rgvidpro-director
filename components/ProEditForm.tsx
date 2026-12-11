"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X, Loader2, Check } from "lucide-react";
import { cn } from "@/lib/cn";

export type ProTpl = { id: string; name: string; emoji: string; blurb: string; clips: number; duration: string; slots?: string[] };
type Slot = { id: string; kind: "video" | "image"; name: string; duration: number; preview: string } | null;

// Pro Edit: pengguna pilih template, muat naik satu fail bagi setiap slot (ikut susunan cerita), studio edit & hantar balik.
export default function ProEditForm({ templates, price }: { templates: ProTpl[]; price: number }) {
  const router = useRouter();
  const [tid, setTid] = useState(templates[0]?.id || "");
  const t = templates.find((x) => x.id === tid) || templates[0];
  const [slots, setSlots] = useState<Slot[]>(() => Array(t?.clips || 0).fill(null));
  const [up, setUp] = useState<{ k: number; pct: number } | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [waiting, setWaiting] = useState<number | null>(null);

  useEffect(() => { fetch("/api/capcut", { cache: "no-store" }).then((r) => r.json()).then((d) => setWaiting(d.waiting ?? null)).catch(() => {}); }, []);
  useEffect(() => { setSlots(Array(t?.clips || 0).fill(null)); setErr(""); }, [tid, t?.clips]);

  function upload(k: number, f: File) {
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
        else setSlots((s) => s.map((v, i) => (i === k ? { id: d.id, kind: d.kind, name: d.name, duration: d.duration, preview: URL.createObjectURL(f) } : v)));
      } catch { setErr("Upload failed"); }
    };
    x.onerror = () => { setUp(null); setErr("Upload failed"); };
    x.send(f);
  }

  const filled = slots.filter(Boolean).length;
  const ready = !!t && filled === t.clips && rights && !up;

  async function go() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/capcut", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: t.id, files: slots.map((s) => s!.id), confirm: true }) });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`); else throw new Error(d.error || "Failed to send");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  if (!t) return <p className="panel p-6 text-sm text-zinc-400">Pro templates are not available right now.</p>;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <section className="panel p-5">
          <p className="field-label">1 · Choose a pro template</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {templates.map((x) => (
              <button key={x.id} type="button" onClick={() => setTid(x.id)}
                className={cn("rounded-xl border p-4 text-left transition", x.id === tid ? "border-brand/60 bg-brand/10 ring-1 ring-brand" : "border-white/10 bg-white/[.03] hover:border-white/30")}>
                <p className="text-2xl">{x.emoji}</p>
                <p className="mt-1 font-semibold text-white">{x.name}</p>
                <p className="mt-1 text-xs text-zinc-400">{x.blurb}</p>
                <p className="mt-2 text-[11px] text-zinc-500">{x.clips} clip{x.clips > 1 ? "s" : ""} · {x.duration}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="panel p-5">
          <p className="field-label">2 · Your clips <span className="font-normal text-zinc-500">— {t.clips} file{t.clips > 1 ? "s" : ""}, in story order (video or photo)</span></p>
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
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="panel space-y-4 p-5">
          <p className="text-sm text-zinc-300"><b>{t.emoji} {t.name}</b> · {filled}/{t.clips} clips</p>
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
          {!ready && <p className="text-xs text-zinc-500">{filled < t.clips ? `Upload ${t.clips - filled} more clip(s).` : !rights ? "Confirm you can use the clips." : ""}</p>}
        </div>
      </aside>
    </div>
  );
}
