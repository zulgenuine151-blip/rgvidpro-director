"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Field } from "@/lib/templates";
import { cn } from "@/lib/cn";
import ShimmerButton from "@/components/magic/ShimmerButton";
import RefImages from "@/components/RefImages";

interface Tpl {
  slug: string; name: string; emoji: string; tagline: string;
  defaults: { model: string; aspect: string; duration: number; resolution: string };
  fields: Field[];
  skeleton: string;
}

// Kecilkan gambar di browser (maks 1280px) supaya upload laju
function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1280;
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * r);
      c.height = Math.round(img.height * r);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.9));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// Arahan untuk ChatGPT/Claude user: AI mereka jadi "pengarah" yang tanya soalan, bina prompt dan jana video
function buildBrief(tpl: Tpl, vals: Record<string, string>, aspect: string) {
  const ratio = aspect === "16:9" ? "16:9" : "9:16";
  const info = tpl.fields
    .filter((f) => f.type !== "image")
    .map((f) => `- ${f.label}: ${vals[f.key]?.trim() || "(belum diisi, tanya saya)"}`)
    .join("\n");
  return [
    `Anda ialah Pengarah Video AI untuk RG Vid Pro. Bantu saya hasilkan video "${tpl.name}" (${tpl.tagline}).`,
    ``,
    `Maklumat saya setakat ini:`,
    info,
    ``,
    `Cara kerja:`,
    `1. Tanya saya maksimum 3 soalan ringkas dalam Bahasa Melayu untuk lengkapkan maklumat yang tiada. Jangan tanya perkara teknikal.`,
    `2. Bina satu prompt video dalam Bahasa Inggeris (maksimum 1,500 aksara) berdasarkan rangka ini, gantikan setiap {{...}} dengan maklumat saya dan perbaiki ikut cerita saya:`,
    `"""${tpl.skeleton}"""`,
    `   Video 15 saat, nisbah ${ratio}. Bahagikan kepada 2-3 babak dengan pergerakan kamera yang jelas.`,
    `3. Tunjuk prompt itu dan minta pengesahan saya.`,
    `4. Selepas saya setuju: jika alat SWDBOT Omni (generate_video) tersedia, panggil generate_video dengan ratio "${ratio}" dan resolution "1080p", tunggu dengan wait_for_job, kemudian beri pautan dari get_result_link. Jika saya lampirkan gambar, gunakannya sebagai rujukan (mode i2v).`,
    `   Jika alat itu tiada, beri prompt akhir dalam satu code block supaya saya boleh tampal di https://director.rgvidpro.com/create/prompt-sendiri`,
  ].join("\n");
}

export default function CreateForm({ tpl, models }: { tpl: Tpl; models: { id: string; label: string; group?: string; credits?: number | null; maxImages?: number }[] }) {
  const router = useRouter();
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(tpl.fields.map((f) => [f.key, f.type === "select" ? f.options?.[0] || "" : ""]))
  );
  const [model, setModel] = useState(() => {
    if (models.some((m) => m.id === tpl.defaults.model)) return tpl.defaults.model;
    const w = tpl.defaults.model.toLowerCase().replace(/\./g, "-");
    return models.find((m) => m.id.toLowerCase().replace(/\./g, "-").startsWith(w))?.id || models[0]?.id || tpl.defaults.model;
  });
  const [aspect, setAspect] = useState(tpl.defaults.aspect);
  const [duration, setDuration] = useState(tpl.defaults.duration);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const modelMax = models.find((m) => m.id === model)?.maxImages;

  const set = (k: string, v: string) => setVals((p) => ({ ...p, [k]: v }));
  // Bunyi Seed Audio 1.5 (Nereo): automatik jika kunci Nereo disambung
  const [nereoOn, setNereoOn] = useState<boolean | null>(null);
  const [sound, setSound] = useState(true);
  const [dialog, setDialog] = useState("");
  useEffect(() => { fetch("/api/key/nereo", { cache: "no-store" }).then((r) => r.json()).then((d) => setNereoOn(!!d.connected)).catch(() => setNereoOn(false)); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: tpl.slug, inputs: vals, images, model, aspect, duration, sound: !!nereoOn && sound, dialog: sound ? dialog : "" }),
      });
      const d = await r.json();
      if (d.id) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Gagal memulakan");
    } catch (e: any) {
      setErr(e.message); setBusy(false);
    }
  }

  const chips = (opts: string[][], cur: string, pick: (v: string) => void) => (
    <div className="flex flex-wrap gap-2">
      {opts.map(([v, l]) => (
        <button type="button" key={v} className={cn("chip", cur === v && "chip-on")} onClick={() => pick(v)}>{l}</button>
      ))}
    </div>
  );

  return (
    <form onSubmit={submit} className="mx-auto mt-10 grid max-w-5xl gap-8 lg:grid-cols-[1fr_340px]">
      <div>
        <div className="mb-8 flex items-center gap-4">
          <span className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand/20 to-brand-3/20 text-4xl ring-1 ring-white/10">{tpl.emoji}</span>
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight">{tpl.name}</h1>
            <p className="mt-1 text-muted">{tpl.tagline}</p>
          </div>
        </div>

        <div className="space-y-6">
          {tpl.fields.map((f) => (
            <div key={f.key}>
              <label className="field-label">{f.label}{f.required && <span className="text-brand"> *</span>}</label>
              {f.type === "text" && <input className="input" value={vals[f.key]} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} maxLength={200} />}
              {f.type === "textarea" && <textarea className="input min-h-[110px]" rows={f.key === "prompt" ? 8 : 3} value={vals[f.key]} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} maxLength={f.key === "prompt" ? 4000 : 500} />}
              {f.type === "select" && chips(f.options!.map((o) => [o, o]), vals[f.key], (v) => set(f.key, v))}
              {f.type === "image" && (
                <div className="rounded-2xl border border-dashed border-line bg-panel/60 p-4">
                  <RefImages value={images} onChange={setImages}
                    hint={modelMax === 1 ? "model ini guna gambar pertama sahaja (bingkai mula)" : modelMax && modelMax < 9 ? `model ini guna sehingga ${modelMax} gambar` : "watak, produk, tempat atau gaya"} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="glass space-y-5 rounded-3xl p-5">
          <div>
            <label className="field-label">Format</label>
            {chips([["9:16", "Menegak"], ["16:9", "Melintang"], ["1:1", "Segi empat"]], aspect, setAspect)}
          </div>
          <div>
            <label className="field-label">Durasi</label>
            {chips([["5", "5 saat"], ["10", "10 saat"]], String(duration), (v) => setDuration(Number(v)))}
          </div>
          <div>
            <label className="field-label">Enjin AI</label>
            <select className="input [color-scheme:dark]" value={model} onChange={(e) => setModel(e.target.value)}>
              {Array.from(new Set(models.map((m) => m.group || "Model"))).map((g) => (
                <optgroup key={g} label={g}>
                  {models.filter((m) => (m.group || "Model") === g).map((m) => <option key={m.id} value={m.id}>{m.label}{m.credits != null ? ` · ≈${Number(m.credits.toFixed(2))} kredit` : ""}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          {nereoOn ? (
            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[.02] p-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
                🔊 Bunyi Seed Audio 1.5 — SFX, ambien &amp; muzik (≈USD {(duration * 0.003125).toFixed(3)})
              </label>
              {sound && (
                <textarea rows={2} maxLength={600} className="input text-sm" value={dialog} onChange={(e) => setDialog(e.target.value)}
                  placeholder={'Dialog / suara latar (pilihan) — cth: WANITA: "Tudung ni langsung tak berkedut!" ; NARATOR: "Cuba hari ini."'} />
              )}
              <p className="text-[11px] text-zinc-500">Bunyi dijana selepas video siap, kemudian digabung terus ke dalam video. Gerak bibir tidak disegerakkan.</p>
            </div>
          ) : nereoOn === false ? (
            <a href="/kunci" className="block text-xs text-zinc-500 hover:text-zinc-300">🔊 Sambung kunci Nereo untuk bunyi Seed Audio automatik →</a>
          ) : null}
          {err && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}
          <ShimmerButton disabled={busy}>{busy ? "Menghantar…" : "🎬 Jana Video"}</ShimmerButton>
        </div>

        {tpl.skeleton && (
          <div className="rounded-3xl border border-dashed border-brand/40 bg-brand/[.04] p-5">
            <p className="font-semibold">💬 Mahu berbincang dulu?</p>
            <p className="mt-1 text-sm text-muted">AI anda sendiri akan tanya soalan, bina prompt dan jana video. <a href="/sambung" className="text-brand-2 underline-offset-4 hover:underline">Cara sambung</a></p>
            <div className="mt-4 grid gap-2">
              <button type="button" className="btn-ghost" onClick={() => window.open(`https://claude.ai/new?q=${encodeURIComponent(buildBrief(tpl, vals, aspect))}`, "_blank")}>Bincang dengan Claude</button>
              <button type="button" className="btn-ghost" onClick={() => window.open(`https://chatgpt.com/?q=${encodeURIComponent(buildBrief(tpl, vals, aspect))}`, "_blank")}>Bincang dengan ChatGPT</button>
              <button type="button" className="btn-ghost" onClick={async () => { await navigator.clipboard.writeText(buildBrief(tpl, vals, aspect)); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "✓ Disalin" : "Salin arahan"}</button>
            </div>
          </div>
        )}
      </aside>
    </form>
  );
}
