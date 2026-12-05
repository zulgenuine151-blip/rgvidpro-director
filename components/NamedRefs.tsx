"use client";
import { useEffect, useRef, useState } from "react";
import { MapPin, UserRound, Upload, Wand2, X, Plus, Sparkles, AlertTriangle, ClipboardPaste } from "lucide-react";
import { fileToDataUri } from "@/components/RefImages";
import { FullBodyGuide } from "@/components/CastPlaceRefs";
import { parseCast, MAX_PLACE_IMAGES } from "@/lib/refs";
import { cn } from "@/lib/cn";

// Satu slot gambar WAJIB bagi setiap watak & lokasi yang disenaraikan dalam jawapan ChatGPT / Claude.
// Gambar dimuat naik sendiri, atau dijana dengan kredit Swdbot pengguna (≈0.5 kredit setiap gambar).
export type Slot = { name: string; desc: string; img?: string };
export const slotsReady = (a: Slot[]) => a.length > 0 && a.every((x) => x.img && x.name.trim());
export const MAX_CAST = 8;

const askChar = (s: Slot) => `Create a photorealistic FULL-BODY reference photo (head to toe) of this film character: ${s.name}${s.desc ? ` — ${s.desc}` : ""}. Standing straight facing the camera, whole body and shoes visible, hands empty, plain light-grey background, soft even light, only this one person, no text. Portrait 9:16.`;
const askPlace = (s: Slot) => `Create a photorealistic wide reference photo of this film location with NO people in it: ${s.name}${s.desc ? ` — ${s.desc}` : ""}. Eye-level wide shot showing the whole space with its furniture and props clearly, natural light, no text. Landscape 16:9.`;

function Row({ s, kind, style, price, onChange, onRemove }: { s: Slot; kind: "char" | "place"; style: string; price: number | null; onChange: (s: Slot) => void; onRemove: () => void }) {
  const [gen, setGen] = useState<{ job?: string; err?: string; busy?: boolean }>({});
  const file = useRef<HTMLInputElement>(null);
  const cur = useRef(s); cur.current = s;
  useEffect(() => {
    if (!gen.job) return;
    let stop = false;
    const poll = async () => {
      const d = await fetch(`/api/refimg?job=${encodeURIComponent(gen.job!)}`, { cache: "no-store" }).then((r) => r.json()).catch(() => ({ state: "running" }));
      if (stop) return;
      if (d.state === "done") { onChange({ ...cur.current, img: d.image }); setGen({}); }
      else if (d.state === "failed") setGen({ err: d.error || "Image generation failed (credits refunded)" });
      else setTimeout(poll, 4000);
    };
    const t = setTimeout(poll, 5000);
    return () => { stop = true; clearTimeout(t); };
  }, [gen.job]); // eslint-disable-line react-hooks/exhaustive-deps

  async function generate() {
    if (!s.name.trim()) { setGen({ err: "Write the name first" }); return; }
    setGen({ busy: true });
    const r = await fetch("/api/refimg", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, name: s.name, desc: s.desc, style }) }).then((x) => x.json()).catch(() => ({ error: "Network error" }));
    if (r.job) setGen({ job: r.job, busy: true }); else setGen({ err: r.error || "Could not start" });
  }
  const q = encodeURIComponent(kind === "char" ? askChar(s) : askPlace(s));
  const missing = !s.img;
  return (
    <div className={cn("flex gap-3 rounded-xl border p-2.5", missing ? "border-amber-400/40 bg-amber-400/[.04]" : "border-emerald-400/30 bg-emerald-400/[.04]")}>
      <div className={cn("relative shrink-0 overflow-hidden rounded-lg bg-white/[.04]", kind === "char" ? "h-28 w-16" : "h-20 w-32")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.img ? <img src={s.img} alt={s.name} className="h-full w-full object-cover" /> : (
          <div className="grid h-full w-full place-items-center text-center text-[10px] text-zinc-500">
            {gen.busy ? <span className="animate-pulse">Creating…</span> : kind === "char" ? <UserRound className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}
          </div>
        )}
        {s.img && <button type="button" onClick={() => onChange({ ...s, img: undefined })} title="Remove photo" className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white"><X className="h-3 w-3" /></button>}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <input value={s.name} onChange={(e) => onChange({ ...s, name: e.target.value.slice(0, 40) })} placeholder={kind === "char" ? "Name (e.g. AINA)" : "Place (e.g. Living room)"} className="input !py-1 text-xs font-semibold" />
          <button type="button" onClick={onRemove} title="Remove" className="shrink-0 text-zinc-500 hover:text-red-300"><X className="h-4 w-4" /></button>
        </div>
        <textarea value={s.desc} onChange={(e) => onChange({ ...s, desc: e.target.value.slice(0, 400) })} rows={2} placeholder={kind === "char" ? "Age, face, hair/hijab, outfit, shoes, accessories" : "Room type, furniture, props, colours, time of day"} className="input !py-1 text-[11px]" />
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-zinc-200 hover:bg-white/10"><Upload className="h-3 w-3" /> Upload</button>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange({ ...s, img: await fileToDataUri(f) }); e.target.value = ""; }} />
          <button type="button" onClick={generate} disabled={!!gen.busy} className="inline-flex items-center gap-1 rounded-lg bg-brand px-2 py-1 font-semibold text-white disabled:opacity-50">
            <Wand2 className="h-3 w-3" /> {gen.busy ? "Creating…" : s.img ? "Create again" : "Create photo"} <span className="font-normal opacity-80">≈{price != null ? price.toFixed(2) : "0.5"} cr</span>
          </button>
          <a href={`https://chatgpt.com/?q=${q}`} target="_blank" rel="noreferrer" className="rounded-lg border border-white/15 px-2 py-1 text-zinc-300 hover:bg-white/10">ChatGPT ↗</a>
        </div>
        {gen.err && <p className="text-[11px] text-red-300">{gen.err}</p>}
      </div>
    </div>
  );
}

export default function NamedRefs({ chars, setChars, places, setPlaces, style = "", charMax = MAX_CAST, missing, source, suggest }: {
  chars: Slot[]; setChars: (v: Slot[]) => void; places: Slot[]; setPlaces: (v: Slot[]) => void;
  style?: string; charMax?: number; missing?: boolean; source?: string; suggest?: string;
}) {
  const [price, setPrice] = useState<number | null>(null);
  const [paste, setPaste] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => { fetch("/api/refimg", { cache: "no-store" }).then((r) => r.json()).then((d) => setPrice(typeof d.credits === "number" ? d.credits : null)).catch(() => null); }, []);

  // Isi senarai daripada teks (jawapan ChatGPT / Claude); gambar sedia ada bagi nama yang sama dikekalkan
  function fill(text: string) {
    const got = parseCast(text);
    if (!got.chars.length && !got.places.length) { setNote("No CHARACTERS / LOCATIONS list found. Ask ChatGPT/Claude to list them, one per line, e.g. “AINA — 26, cream hijab, blue baju kurung”."); return false; }
    const keep = (old: Slot[], neu: { name: string; desc: string }[]) => neu.map((n) => ({ ...n, img: old.find((o) => o.name.trim().toLowerCase() === n.name.toLowerCase())?.img }));
    if (got.chars.length) setChars(keep(chars, got.chars).slice(0, MAX_CAST));
    if (got.places.length) setPlaces(keep(places, got.places).slice(0, MAX_PLACE_IMAGES));
    setNote(`Found ${got.chars.length} character(s) and ${got.places.length} location(s). Add a photo for each one.`);
    return true;
  }
  // Rancangan yang ditampal di langkah sebelum ini: isi automatik sekali
  const done = useRef("");
  const typed = useRef(false);
  useEffect(() => { if (!typed.current && suggest) setPaste(suggest); }, [suggest]);
  useEffect(() => { if (source && source !== done.current && !chars.length && !places.length) { done.current = source; fill(source); } }, [source]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = [...chars, ...places].filter((x) => x.img).length, total = chars.length + places.length;
  const upd = (a: Slot[], set: (v: Slot[]) => void, k: number) => (s: Slot) => set(a.map((x, q) => (q === k ? s : x)));
  return (
    <div className="space-y-3">
      <div className={cn("rounded-2xl border p-3 text-xs", missing ? "border-red-400/50 bg-red-500/[.06]" : "border-sky-400/25 bg-sky-400/[.06]")}>
        <p className="flex gap-1.5 text-sky-100"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span><b>Every character and location in your story needs its own photo</b> — so the right face, outfit and place is used in every shot. Upload your own, or press <b>Create photo</b> (uses ≈{price != null ? price.toFixed(2) : "0.5"} Swdbot credits per photo).</span>
        </p>
        {total > 0 && <p className={cn("mt-2 font-semibold", ready === total ? "text-emerald-300" : "text-amber-200")}>{ready}/{total} photos ready{ready < total ? " — every slot must have a photo before you can generate" : " ✓"}</p>}
      </div>

      {total === 0 && (
        <div className="space-y-2 rounded-2xl border border-white/[.08] bg-white/[.02] p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><ClipboardPaste className="h-4 w-4 text-brand-2" />Paste the CHARACTERS &amp; LOCATIONS list from ChatGPT / Claude</p>
          <textarea value={paste} onChange={(e) => { typed.current = true; setPaste(e.target.value); }} rows={4} className="input text-xs" placeholder={"CHARACTERS:\nAINA — 26, cream hijab, blue baju kurung, white sneakers\nHAFIZ — 30, short hair, grey office shirt\nLOCATIONS:\nLiving room — small flat, brown sofa, TV by the window"} />
          <button type="button" onClick={() => fill(paste)} disabled={!paste.trim()} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Make photo slots</button>
        </div>
      )}
      {note && <p className="text-[11px] text-zinc-400">{note}</p>}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-white/[.08] bg-white/[.02] p-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><UserRound className="h-4 w-4 text-brand-2" />Characters <span className="rounded-md bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-2">Required</span></p>
          {chars.map((s, k) => <Row key={k} s={s} kind="char" style={style} price={price} onChange={upd(chars, setChars, k)} onRemove={() => setChars(chars.filter((_, q) => q !== k))} />)}
          {chars.length < Math.min(MAX_CAST, charMax) && <button type="button" onClick={() => setChars([...chars, { name: "", desc: "" }])} className="inline-flex items-center gap-1 text-xs text-brand"><Plus className="h-3.5 w-3.5" /> Add character</button>}
          {chars.length > charMax && <p className="flex gap-1 text-[11px] text-amber-200"><AlertTriangle className="h-3.5 w-3.5 shrink-0" />This model takes {charMax} character photo(s) — only the first {charMax} will be used.</p>}
          <FullBodyGuide />
        </div>
        <div className="space-y-2 rounded-2xl border border-white/[.08] bg-white/[.02] p-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-brand-2" />Locations <span className="rounded-md bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-2">Required</span></p>
          {places.map((s, k) => <Row key={k} s={s} kind="place" style={style} price={price} onChange={upd(places, setPlaces, k)} onRemove={() => setPlaces(places.filter((_, q) => q !== k))} />)}
          {places.length < MAX_PLACE_IMAGES && <button type="button" onClick={() => setPlaces([...places, { name: "", desc: "" }])} className="inline-flex items-center gap-1 text-xs text-brand"><Plus className="h-3.5 w-3.5" /> Add location</button>}
          <p className="text-[11px] leading-relaxed text-zinc-400">One wide photo per place the story uses (up to {MAX_PLACE_IMAGES}), with the furniture and props you want. Every scene is filmed in these places.</p>
        </div>
      </div>
    </div>
  );
}
