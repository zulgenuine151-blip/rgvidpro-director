"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import RefImages from "@/components/RefImages";
import { swdFromProvider, smartEditCredits } from "@/lib/swdPrice";

type Part = { label: string; text: string; start: number; end: number };
type Src = { source: string; url: string; duration: number; width: number; height: number; model?: string | null; family?: string | null; parts?: Part[]; smart?: boolean; uai?: boolean };
type Engine = "smart" | "regen";
const SMART_RATE: Record<"480p" | "720p", number> = { "480p": swdFromProvider(21), "720p": swdFromProvider(35) }; // SWD Smart Edit: kredit Swdbot sesaat
type Plan = { family: string; sameFamily: boolean; balance: number | null; models: { id: string; name: string; credits: number | null; duration: number; resolution?: string | null }[] };

const FAMILIES: [string, string][] = [
  ["seedance", "Seedance (ByteDance)"], ["kling", "Kling"], ["minimax", "MiniMax / Hailuo"], ["wan", "Wan"],
  ["gemini", "Gemini Omni / Veo (Google)"], ["grok", "Grok Imagine"], ["lain", "Other / not sure"],
];
const TARGETS: [string, string, string][] = [
  ["orang", "🧑 Person / character", "E.g. the man in the red shirt isn't my actor"],
  ["produk", "📦 Product", "E.g. that bottle isn't my product — wrong colour and label"],
  ["latar", "🏙️ Background / place", "E.g. it's a kitchen, I want a cafe"],
  ["objek", "🪑 Object", "E.g. the cup on the table shouldn't be there"],
  ["teks", "🔤 Text", "E.g. there's strange writing on the wall"],
  ["lain", "✏️ Other", "Describe what's wrong"],
];
const LIMITS: Record<Engine, [number, number]> = { smart: [4, 30], regen: [2, 15] };
const cr = (n: number) => (Math.round(n * 100) / 100).toString();
const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

function Step({ n, title, done, children, active }: { n: number; title: string; done?: boolean; active: boolean; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-3xl border p-5 transition", active ? "border-brand/40 bg-white/[.03]" : "border-white/10 bg-white/[.015]", !active && !done && "opacity-50")}>
      <h3 className="flex items-center gap-3 font-display text-lg font-bold">
        <span className={cn("grid h-7 w-7 place-items-center rounded-full text-sm", done ? "bg-emerald-400 text-black" : "bg-white/10")}>{done ? "✓" : n}</span>
        {title}
      </h3>
      {(active || done) ? <div className="mt-4">{children}</div> : <p className="mt-2 text-xs text-zinc-500">Finish step {n - 1} first.</p>}
    </section>
  );
}

export default function EditSlot({ projects, initial }: { projects: { id: number; label: string; model: string }[]; initial?: string }) {
  const router = useRouter();
  const vid = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<Src | null>(null);
  const [upPct, setUpPct] = useState<number | null>(null);
  const [engine, setEngine] = useState<Engine>("smart");
  const [res, setRes] = useState<"480p" | "720p">("480p");
  const [family, setFamily] = useState("");
  const [familyOk, setFamilyOk] = useState(false);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(5);
  const [rangeOk, setRangeOk] = useState(false);
  const [target, setTarget] = useState("");
  const [wrong, setWrong] = useState("");
  const [want, setWant] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [noImgOk, setNoImgOk] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [model, setModel] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function loadSource(id: string) {
    setErr("");
    const r = await fetch(`/api/edit/source/${id}?info=1`); const d = await r.json();
    if (!r.ok) { setErr(d.error); return; }
    pickSource(d);
  }
  function pickSource(d: Src) {
    setSrc(d); setFamily(d.family || ""); setFamilyOk(false); setRangeOk(false); setPlan(null); setAgree(false);
    setEngine(d.smart === false ? "regen" : "smart");
    setStart(0); setEnd(Math.min(5, Math.floor(d.duration * 10) / 10));
  }
  useEffect(() => { if (initial) loadSource(initial); }, [initial]);

  function upload(f: File) {
    setErr(""); setUpPct(0);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/edit/upload");
    x.setRequestHeader("Content-Type", f.type || "video/mp4");
    x.upload.onprogress = (e) => e.lengthComputable && setUpPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      setUpPct(null);
      try { const d = JSON.parse(x.responseText); if (x.status >= 400) setErr(d.error); else pickSource({ ...d, model: null, family: null }); }
      catch { setErr("Upload failed"); }
    };
    x.onerror = () => { setUpPct(null); setErr("Upload failed"); };
    x.send(f);
  }

  const [MIN, MAX] = LIMITS[engine];
  const smart = engine === "smart";
  const len = Math.round((end - start) * 10) / 10;
  const rangeValid = src && len >= MIN && len <= MAX && end <= src.duration + 0.01;
  const needImg = target === "orang" || target === "produk";
  const detailOk = target && wrong.trim().length >= 4 && want.trim().length >= 4 && (!needImg || images.length > 0 || noImgOk);

  // Dapatkan model edit termurah bila sampai ke langkah semakan
  useEffect(() => {
    if (!(familyOk && rangeOk && detailOk)) return;
    if (smart) { setPlan({ family: "smart", sameFamily: true, balance: null, models: [] }); return; }
    let stop = false;
    fetch(`/api/edit/plan?family=${family}&seconds=${len}&height=${src?.height || 480}`).then((r) => r.json()).then((d) => {
      if (stop) return;
      if (d.error) setErr(d.error); else { setPlan(d); setModel(d.models[0]?.id || ""); }
    });
    return () => { stop = true; };
  }, [familyOk, rangeOk, !!detailOk, family, len, src?.height, smart]);
  const uaiAspect = src ? (src.width > src.height * 1.15 ? "16:9" : src.height > src.width * 1.15 ? "9:16" : "1:1") : "16:9";
  const smartCost = src?.uai ? smartEditCredits(len, res, uaiAspect) : Math.ceil(Math.round(len) * SMART_RATE[res] * 100) / 100;
  function pickPart(pt: Part) {
    let a = pt.start, b = pt.end;
    if (b - a < MIN) b = Math.min(src?.duration || b, a + MIN);
    if (b - a < MIN) a = Math.max(0, b - MIN);
    if (b - a > MAX) b = Math.round((a + MAX) * 10) / 10;
    setStart(Math.round(a * 10) / 10); setEnd(Math.round(b * 10) / 10);
    if (vid.current) { vid.current.currentTime = a; }
  }

  const chosen = plan?.models.find((m) => m.id === model);
  const short = !!(plan && chosen && plan.balance != null && chosen.credits != null && plan.balance < chosen.credits);
  const instruction = `Currently: ${wrong.trim()}. Wanted: ${want.trim()}.`;
  const famLabel = FAMILIES.find(([k]) => k === family)?.[1] || family;

  function previewSlot() {
    const v = vid.current; if (!v) return;
    v.currentTime = start; v.play();
    const stopAt = () => { if (v.currentTime >= end) { v.pause(); v.removeEventListener("timeupdate", stopAt); } };
    v.addEventListener("timeupdate", stopAt);
  }

  async function submit() {
    if (!src || (!chosen && !smart)) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/edit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(smart
          ? { engine: "smart_edit", res, source: src.source, start, end, orig_model: src.model || "", target, instruction, images, confirm: true }
          : { source: src.source, start, end, family, orig_model: src.model || famLabel, model, target, instruction, images, confirm: true }),
      });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Failed to start");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const brief = useMemo(() => !src ? "" : [
    "You are the AI video editor for SWD Vid Pro. I want to fix ONLY ONE part of a video.",
    `Video: ${location.origin}${src.url}`,
    `Original model: ${src.model || famLabel}`,
    `Part: second ${start} to ${end} (${len} seconds)`,
    `What to change: ${TARGETS.find(([k]) => k === target)?.[1] || "-"} — ${instruction}`,
    "",
    "1. Ask me questions if anything is unclear before generating (don't waste credits).",
    "2. Use the SWDBOT MCP tools: pick the CHEAPEST model in the same family as the original model that accepts a reference video, tell me the credit cost and ask for confirmation.",
    "3. Once I agree, upload that part of the video as a reference, regenerate only that part, and give me the result link.",
  ].join("\n"), [src, start, end, len, target, instruction, famLabel]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* 1. Video */}
      <Step n={1} title="Choose the video to fix" active={!src} done={!!src}>
        {src ? (
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-zinc-300">{src.source.startsWith("u") ? "Uploaded video" : `Project #${src.source}`} · {fmt(src.duration)} · {src.width}×{src.height}</span>
            <button className="text-brand" onClick={() => setSrc(null)}>Change video</button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid cursor-pointer place-items-center rounded-2xl border border-dashed border-white/20 p-6 text-center text-sm hover:border-brand/60">
              <span className="text-3xl">⬆️</span>
              <span className="mt-2 font-semibold">{upPct != null ? `Uploading… ${upPct}%` : "Upload video"}</span>
              <span className="text-xs text-zinc-500">MP4 / MOV / WEBM, max 300 MB</span>
              <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={upPct != null}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
            </label>
            <div className="rounded-2xl border border-white/10 p-3">
              <p className="mb-2 text-sm font-semibold">Or pick from My Projects</p>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {projects.length ? projects.map((p) => (
                  <button key={p.id} onClick={() => loadSource(String(p.id))} className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm text-zinc-300 hover:bg-white/5">
                    #{p.id} · {p.label}
                  </button>
                )) : <p className="text-xs text-zinc-500">No finished videos yet.</p>}
              </div>
            </div>
          </div>
        )}
      </Step>

      {/* 2. Model asal */}
      <Step n={2} title="How do you want to fix it?" active={!!src && !familyOk} done={familyOk}>
        {familyOk ? (
          <div className="flex justify-between text-sm"><span className="text-zinc-300">{smart ? "✨ SWD Smart Edit — edit the part by describing the change" : `Regenerate the part · ${famLabel}${src?.model ? ` (${src.model})` : ""}`}</span><button className="text-brand" onClick={() => { setFamilyOk(false); setRangeOk(false); setPlan(null); setAgree(false); }}>Change</button></div>
        ) : (
          <>
            <div className="mb-4 grid gap-2 sm:grid-cols-2">
              <button onClick={() => setEngine("smart")} className={cn("rounded-2xl border p-3 text-left text-sm", smart ? "border-brand bg-brand/15" : "border-white/10 hover:bg-white/5")}>
                <b className="text-white">✨ SWD Smart Edit (recommended)</b>
                <span className="mt-1 block text-zinc-400">Write what to change in that part: background, lighting, outfit, add or remove an object. Motion, timing and framing stay the same. 4–30 s per part · Swdbot credits.</span>
              </button>
              <button onClick={() => setEngine("regen")} className={cn("rounded-2xl border p-3 text-left text-sm", !smart ? "border-brand bg-brand/15" : "border-white/10 hover:bg-white/5")}>
                <b className="text-white">🔁 Regenerate the part</b>
                <span className="mt-1 block text-zinc-400">Make that part again with a model from the same family. 2–15 s per part · Swdbot credits.</span>
              </button>
            </div>
            {smart && src && !src.smart && <p className="mb-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-200">SWD Smart Edit is not available right now — please contact the admin.</p>}
            {smart ? (
              <button disabled={!src?.smart} onClick={() => setFamilyOk(true)} className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold disabled:opacity-40">Use Smart Edit →</button>
            ) : <>
            <p className="mb-3 text-sm text-zinc-400">
              {src?.model ? <>Detected original model: <b className="text-white">{src.model}</b>. Correct?</> : "We use a model from the same family so the video keeps the same look."}
            </p>
            <div className="flex flex-wrap gap-2">
              {FAMILIES.map(([k, l]) => (
                <button key={k} onClick={() => setFamily(k)} className={cn("chip", family === k && "chip-on")}>{l}</button>
              ))}
            </div>
            <button disabled={!family} onClick={() => setFamilyOk(true)} className="mt-4 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold disabled:opacity-40">Yes, correct →</button>
            </>}
          </>
        )}
      </Step>

      {/* 3. Bahagian */}
      <Step n={3} title="Mark the part to fix" active={familyOk && !rangeOk} done={rangeOk}>
        {src && (rangeOk ? (
          <div className="flex justify-between text-sm"><span className="text-zinc-300">Seconds {start} → {end} ({len} s)</span><button className="text-brand" onClick={() => setRangeOk(false)}>Change</button></div>
        ) : (
          <>
            {!!src.parts?.length && (
              <div className="mb-4">
                <p className="field-label">Pick the part to edit</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {src.parts.map((pt) => {
                    const on = start >= pt.start - 0.05 && end <= pt.end + 0.05 && end > start;
                    return (
                      <button key={pt.label + pt.start} onClick={() => pickPart(pt)} className={cn("rounded-xl border p-2.5 text-left text-xs", on ? "border-brand bg-brand/15" : "border-white/10 hover:bg-white/5")}>
                        <span className="flex justify-between font-semibold text-zinc-100"><span>{pt.label}</span><span className="font-mono text-zinc-400">{fmt(pt.start)} – {fmt(pt.end)}</span></span>
                        {pt.text && <span className="mt-1 line-clamp-2 block text-zinc-400">{pt.text}</span>}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-zinc-500">Tap a part, then fine-tune the start and end below if you only want to fix a few seconds of it.</p>
              </div>
            )}
            <video ref={vid} src={src.url} controls playsInline className="max-h-[50vh] w-full rounded-2xl bg-black" />
            <div className="relative mt-4 h-2 rounded-full bg-white/10">
              <div className="absolute h-2 rounded-full bg-brand" style={{ left: `${(start / src.duration) * 100}%`, width: `${(Math.max(0, end - start) / src.duration) * 100}%` }} />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {([["Start", start, setStart], ["End", end, setEnd]] as const).map(([l, v, set]) => (
                <div key={l} className="rounded-2xl border border-white/10 p-3">
                  <p className="field-label">{l} (sec)</p>
                  <div className="flex gap-2">
                    <input type="number" step={0.1} min={0} max={src.duration} value={v} onChange={(e) => set(Math.max(0, Math.min(src.duration, Number(e.target.value))))} className="input w-24" />
                    <button className="btn-ghost text-xs" onClick={() => vid.current && set(Math.round(vid.current.currentTime * 10) / 10)}>⏱ Use current time</button>
                  </div>
                </div>
              ))}
            </div>
            <p className={cn("mt-3 text-sm", rangeValid ? "text-zinc-400" : "text-amber-300")}>
              Part length: <b>{len} seconds</b> {rangeValid ? "" : `— must be ${MIN} to ${MAX} seconds. Longer parts need several edits.`}
            </p>
            {src && len > MAX && (() => {
              // Bahagian terlalu panjang: tawar potong kepada 15 saat (awal atau akhir); baki dibuat dalam edit seterusnya
              const r1 = (x: number) => Math.round(x * 10) / 10;
              const firstEnd = r1(start + MAX), lastStart = r1(end - MAX);
              return (
                <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-100">
                  <p>Each edit can fix up to {MAX} seconds. Pick which {MAX} seconds to fix first — do the rest in the next edit.</p>
                  <p className="mt-1">Just want to <b>delete</b> this part instead? <a className="font-semibold text-white underline" href={`/edit?mode=cut&job=${src.source}&from=${start}&to=${end}`}>🗑️ Remove {start}s → {end}s for free</a> (any length, no credits).</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button className="btn-ghost text-xs" onClick={() => setEnd(firstEnd)}>✂️ First {MAX} s ({start} → {firstEnd})</button>
                    <button className="btn-ghost text-xs" onClick={() => setStart(lastStart)}>✂️ Last {MAX} s ({lastStart} → {end})</button>
                  </div>
                </div>
              );
            })()}
            <div className="mt-3 flex gap-2">
              <button className="btn-ghost text-sm" onClick={previewSlot}>▶ Play this part</button>
              <button disabled={!rangeValid} onClick={() => setRangeOk(true)} className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold disabled:opacity-40">Correct, this part →</button>
            </div>
          </>
        ))}
      </Step>

      {/* 4. Apa yang salah */}
      <Step n={4} title="What's wrong, and what should it become?" active={rangeOk && !plan} done={!!plan}>
        <div className="flex flex-wrap gap-2">
          {TARGETS.map(([k, l]) => <button key={k} onClick={() => setTarget(k)} className={cn("chip", target === k && "chip-on")}>{l}</button>)}
        </div>
        {target && (
          <div className="mt-4 space-y-3">
            <div>
              <p className="field-label">What's wrong now?</p>
              <textarea rows={2} className="input" value={wrong} onChange={(e) => setWrong(e.target.value)} placeholder={TARGETS.find(([k]) => k === target)?.[2]} />
            </div>
            <div>
              <p className="field-label">Change it to what? (more detail = more accurate)</p>
              <textarea rows={2} className="input" value={want} onChange={(e) => setWant(e.target.value)} placeholder="E.g. a woman in a blue hijab, in her 30s, smiling at the camera" />
            </div>
            <div>
              <p className="field-label">Reference images {needImg ? "(recommended)" : "(optional)"} — so the AI doesn't guess</p>
              <RefImages value={images} onChange={setImages} compact hint={target === "produk" ? "real product photos from several angles" : target === "orang" ? "the right person's face from several angles" : "example"} />
            </div>
            {needImg && images.length === 0 && (
              <label className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-200">
                <input type="checkbox" checked={noImgOk} onChange={(e) => setNoImgOk(e.target.checked)} className="mt-1" />
                No reference images — the AI will invent the new {target === "produk" ? "product" : "person"} itself and it may not match what you imagine. I understand and want to continue.
              </label>
            )}
          </div>
        )}
        {plan && <button className="mt-3 text-sm text-brand" onClick={() => { setPlan(null); setAgree(false); }}>Edit description</button>}
      </Step>

      {/* 5. Semak & sahkan */}
      <Step n={5} title="Review & confirm before generating" active={!!plan} done={false}>
        {plan && src && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-[130px_1fr] gap-y-2 rounded-2xl border border-white/10 p-4">
              <dt className="text-zinc-500">Part</dt><dd>Seconds {start} → {end} ({len} s). Everything else stays original.</dd>
              <dt className="text-zinc-500">Change</dt><dd>{TARGETS.find(([k]) => k === target)?.[1]} — {instruction}</dd>
              <dt className="text-zinc-500">Reference images</dt><dd>{images.length ? `${images.length} image(s)` : "None"}</dd>
              {smart ? <>
              <dt className="text-zinc-500">Edit with</dt><dd>✨ SWD Smart Edit · motion, timing and framing kept · original sound kept</dd>
              <dt className="text-zinc-500">Quality</dt>
              <dd className="flex gap-2">{(["480p", "720p"] as const).map((r) => <button key={r} onClick={() => { setRes(r); setAgree(false); }} className={cn("chip", res === r && "chip-on")}>{r} · {SMART_RATE[r]} cr/s</button>)}</dd>
              </> : <>
              <dt className="text-zinc-500">Original model</dt><dd>{src.model || famLabel}</dd>
              <dt className="text-zinc-500">Edit model</dt>
              <dd>
                <select value={model} onChange={(e) => { setModel(e.target.value); setAgree(false); }} className="input [color-scheme:dark]">
                  {plan.models.map((m, i) => <option key={m.id} value={m.id}>{m.name}{m.credits != null ? ` · ≈${cr(m.credits)} credits${m.resolution ? ` @ ${m.resolution}` : ""}` : ""}{i === 0 ? " (cheapest)" : ""}</option>)}
                </select>
              </dd>
              </>}
            </dl>
            {smart && (
              <div className="rounded-2xl bg-gradient-to-r from-brand/15 to-brand-3/15 p-4">
                <p className="text-base font-bold">Estimated cost: ≈{smartCost} Swdbot credits <span className="ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-semibold text-zinc-200">@ {res}</span></p>
                <p className="mt-1 text-zinc-400">{src?.uai ? <>Flat price for parts up to {len <= 15.05 ? 15 : 30} s.</> : <>{len} s × {SMART_RATE[res]} Swdbot credits per second.</>} Only this part is edited and spliced back; failed edits are refunded. Usually 4–10 minutes.</p>
              </div>
            )}
            {!plan.sameFamily && (
              <p className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-amber-200">
                No edit model in the {famLabel} family. We suggest the cheapest other model that can edit video; the style may differ slightly.
              </p>
            )}
            {!smart && chosen && (
              <div className="rounded-2xl bg-gradient-to-r from-brand/15 to-brand-3/15 p-4">
                <p className="text-base font-bold">Estimated cost: {chosen.credits != null ? `${cr(chosen.credits)} credits` : "unknown"}{chosen.resolution ? <span className="ml-1 rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-semibold text-zinc-200">@ {chosen.resolution}</span> : null}</p>
                <p className="mt-1 text-zinc-400">Swdbot price list{chosen.resolution ? ` at ${chosen.resolution} (matched to your video)` : ""}. A larger amount is held briefly while generating and the difference is refunded automatically. The AI generates {chosen.duration} seconds, then we trim exactly {len} seconds and splice it back into your video.
                  {plan.balance != null && <> Current balance: <b className="text-white">{plan.balance.toFixed(2)}</b> credits.</>}</p>
              </div>
            )}
            {short && (
              <p className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-red-200">
                Not enough credits for this model. Top up first, or pick a cheaper model. No credits will be used.
              </p>
            )}
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
              All details above are correct and I agree to credits being deducted for this edit.
            </label>
            <div className="flex flex-wrap gap-2">
              <button disabled={!agree || busy || (smart ? false : !chosen || short)} onClick={submit}
                className="rounded-xl bg-gradient-to-r from-brand to-brand-2 px-5 py-3 font-bold text-white disabled:opacity-40">
                {busy ? "Starting…" : smart ? `✨ Smart edit this part (≈${smartCost} credits @ ${res})` : `✂️ Generate edit${chosen?.credits != null ? ` (≈${cr(chosen.credits)} credits${chosen.resolution ? ` @ ${chosen.resolution}` : ""})` : ""}`}
              </button>
              <button className="btn-ghost" onClick={() => window.open(`https://claude.ai/new?q=${encodeURIComponent(brief)}`, "_blank")}>Discuss with Claude first</button>
              <button className="btn-ghost" onClick={() => window.open(`https://chatgpt.com/?q=${encodeURIComponent(brief)}`, "_blank")}>ChatGPT</button>
            </div>
          </div>
        )}
      </Step>
      {err && <p className="text-center text-sm text-red-300">{err}</p>}
    </div>
  );
}
