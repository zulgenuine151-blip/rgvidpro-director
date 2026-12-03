"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import RefImages from "@/components/RefImages";

type Src = { source: string; url: string; duration: number; width: number; height: number; model?: string | null; family?: string | null };
type Plan = { family: string; sameFamily: boolean; balance: number | null; models: { id: string; name: string; credits: number | null; duration: number }[] };

const FAMILIES: [string, string][] = [
  ["seedance", "Seedance (ByteDance)"], ["kling", "Kling"], ["minimax", "MiniMax / Hailuo"], ["wan", "Wan"],
  ["gemini", "Gemini Omni / Veo (Google)"], ["grok", "Grok Imagine"], ["lain", "Lain-lain / tak pasti"],
];
const TARGETS: [string, string, string][] = [
  ["orang", "🧑 Orang / watak", "Contoh: lelaki berbaju merah itu bukan pelakon saya"],
  ["produk", "📦 Produk", "Contoh: botol itu bukan produk saya, warna dan label salah"],
  ["latar", "🏙️ Latar / tempat", "Contoh: latar dapur, saya mahu di kafe"],
  ["objek", "🪑 Objek", "Contoh: cawan di atas meja tak sepatutnya ada"],
  ["teks", "🔤 Tulisan", "Contoh: ada tulisan pelik di dinding"],
  ["lain", "✏️ Lain-lain", "Terangkan apa yang tak kena"],
];
const MAX = 15, MIN = 2;
const cr = (n: number) => (Math.round(n * 100) / 100).toString();
const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

function Step({ n, title, done, children, active }: { n: number; title: string; done?: boolean; active: boolean; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-3xl border p-5 transition", active ? "border-brand/40 bg-white/[.03]" : "border-white/10 bg-white/[.015]", !active && !done && "opacity-50")}>
      <h3 className="flex items-center gap-3 font-display text-lg font-bold">
        <span className={cn("grid h-7 w-7 place-items-center rounded-full text-sm", done ? "bg-emerald-400 text-black" : "bg-white/10")}>{done ? "✓" : n}</span>
        {title}
      </h3>
      {(active || done) && <div className="mt-4">{children}</div>}
    </section>
  );
}

export default function EditSlot({ projects, initial }: { projects: { id: number; label: string; model: string }[]; initial?: string }) {
  const router = useRouter();
  const vid = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<Src | null>(null);
  const [upPct, setUpPct] = useState<number | null>(null);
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
      catch { setErr("Muat naik gagal"); }
    };
    x.onerror = () => { setUpPct(null); setErr("Muat naik gagal"); };
    x.send(f);
  }

  const len = Math.round((end - start) * 10) / 10;
  const rangeValid = src && len >= MIN && len <= MAX && end <= src.duration + 0.01;
  const needImg = target === "orang" || target === "produk";
  const detailOk = target && wrong.trim().length >= 4 && want.trim().length >= 4 && (!needImg || images.length > 0 || noImgOk);

  // Dapatkan model edit termurah bila sampai ke langkah semakan
  useEffect(() => {
    if (!(familyOk && rangeOk && detailOk)) return;
    let stop = false;
    fetch(`/api/edit/plan?family=${family}&seconds=${len}`).then((r) => r.json()).then((d) => {
      if (stop) return;
      if (d.error) setErr(d.error); else { setPlan(d); setModel(d.models[0]?.id || ""); }
    });
    return () => { stop = true; };
  }, [familyOk, rangeOk, !!detailOk, family, len]);

  const chosen = plan?.models.find((m) => m.id === model);
  const short = !!(plan && chosen && plan.balance != null && chosen.credits != null && plan.balance < chosen.credits);
  const instruction = `Sekarang: ${wrong.trim()}. Mahu: ${want.trim()}.`;
  const famLabel = FAMILIES.find(([k]) => k === family)?.[1] || family;

  function previewSlot() {
    const v = vid.current; if (!v) return;
    v.currentTime = start; v.play();
    const stopAt = () => { if (v.currentTime >= end) { v.pause(); v.removeEventListener("timeupdate", stopAt); } };
    v.addEventListener("timeupdate", stopAt);
  }

  async function submit() {
    if (!src || !chosen) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/edit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: src.source, start, end, family, orig_model: src.model || famLabel, model, target, instruction, images, confirm: true }),
      });
      const d = await r.json();
      if (d.id && !d.error) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Gagal memulakan");
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const brief = useMemo(() => !src ? "" : [
    "Anda ialah editor video AI untuk RG Vid Pro. Saya mahu betulkan SATU bahagian video sahaja.",
    `Video: ${location.origin}${src.url}`,
    `Model asal: ${src.model || famLabel}`,
    `Bahagian: saat ${start} hingga ${end} (${len} saat)`,
    `Yang perlu ditukar: ${TARGETS.find(([k]) => k === target)?.[1] || "-"} — ${instruction}`,
    "",
    "1. Tanya saya soalan jika ada apa-apa yang tidak jelas sebelum menjana (jangan bazir kredit).",
    "2. Guna alat SWDBOT MCP: pilih model PALING MURAH dalam keluarga yang sama dengan model asal yang boleh terima video rujukan, beritahu saya kos kredit dan minta pengesahan.",
    "3. Selepas saya setuju, muat naik bahagian video itu sebagai rujukan, jana semula bahagian itu sahaja, dan beri pautan hasil.",
  ].join("\n"), [src, start, end, len, target, instruction, famLabel]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* 1. Video */}
      <Step n={1} title="Pilih video yang nak dibetulkan" active={!src} done={!!src}>
        {src ? (
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-zinc-300">{src.source.startsWith("u") ? "Video dimuat naik" : `Projek #${src.source}`} · {fmt(src.duration)} · {src.width}×{src.height}</span>
            <button className="text-brand" onClick={() => setSrc(null)}>Tukar video</button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid cursor-pointer place-items-center rounded-2xl border border-dashed border-white/20 p-6 text-center text-sm hover:border-brand/60">
              <span className="text-3xl">⬆️</span>
              <span className="mt-2 font-semibold">{upPct != null ? `Memuat naik… ${upPct}%` : "Muat naik video"}</span>
              <span className="text-xs text-zinc-500">MP4 / MOV / WEBM, maks 300 MB</span>
              <input type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" disabled={upPct != null}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
            </label>
            <div className="rounded-2xl border border-white/10 p-3">
              <p className="mb-2 text-sm font-semibold">Atau pilih dari Projek Saya</p>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {projects.length ? projects.map((p) => (
                  <button key={p.id} onClick={() => loadSource(String(p.id))} className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm text-zinc-300 hover:bg-white/5">
                    #{p.id} · {p.label}
                  </button>
                )) : <p className="text-xs text-zinc-500">Belum ada video siap.</p>}
              </div>
            </div>
          </div>
        )}
      </Step>

      {/* 2. Model asal */}
      <Step n={2} title="Video ini dijana dengan model AI apa?" active={!!src && !familyOk} done={familyOk}>
        {familyOk ? (
          <div className="flex justify-between text-sm"><span className="text-zinc-300">{famLabel}{src?.model ? ` (${src.model})` : ""}</span><button className="text-brand" onClick={() => setFamilyOk(false)}>Ubah</button></div>
        ) : (
          <>
            <p className="mb-3 text-sm text-zinc-400">
              {src?.model ? <>Sistem kesan model asal: <b className="text-white">{src.model}</b>. Betul?</> : "Kami guna model dari keluarga yang sama supaya rupa video kekal sama."}
            </p>
            <div className="flex flex-wrap gap-2">
              {FAMILIES.map(([k, l]) => (
                <button key={k} onClick={() => setFamily(k)} className={cn("chip", family === k && "chip-on")}>{l}</button>
              ))}
            </div>
            <button disabled={!family} onClick={() => setFamilyOk(true)} className="mt-4 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold disabled:opacity-40">Ya, betul →</button>
          </>
        )}
      </Step>

      {/* 3. Bahagian */}
      <Step n={3} title="Tandakan bahagian yang nak dibetulkan" active={familyOk && !rangeOk} done={rangeOk}>
        {src && (rangeOk ? (
          <div className="flex justify-between text-sm"><span className="text-zinc-300">Saat {start} → {end} ({len} saat)</span><button className="text-brand" onClick={() => setRangeOk(false)}>Ubah</button></div>
        ) : (
          <>
            <video ref={vid} src={src.url} controls playsInline className="max-h-[50vh] w-full rounded-2xl bg-black" />
            <div className="relative mt-4 h-2 rounded-full bg-white/10">
              <div className="absolute h-2 rounded-full bg-brand" style={{ left: `${(start / src.duration) * 100}%`, width: `${(Math.max(0, end - start) / src.duration) * 100}%` }} />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {([["Mula", start, setStart], ["Tamat", end, setEnd]] as const).map(([l, v, set]) => (
                <div key={l} className="rounded-2xl border border-white/10 p-3">
                  <p className="field-label">{l} (saat)</p>
                  <div className="flex gap-2">
                    <input type="number" step={0.1} min={0} max={src.duration} value={v} onChange={(e) => set(Math.max(0, Math.min(src.duration, Number(e.target.value))))} className="input w-24" />
                    <button className="btn-ghost text-xs" onClick={() => vid.current && set(Math.round(vid.current.currentTime * 10) / 10)}>⏱ Guna masa sekarang</button>
                  </div>
                </div>
              ))}
            </div>
            <p className={cn("mt-3 text-sm", rangeValid ? "text-zinc-400" : "text-amber-300")}>
              Panjang bahagian: <b>{len} saat</b> {rangeValid ? "" : `— mesti ${MIN} hingga ${MAX} saat. Bahagian lebih panjang perlu diedit beberapa kali.`}
            </p>
            <div className="mt-3 flex gap-2">
              <button className="btn-ghost text-sm" onClick={previewSlot}>▶ Main bahagian ini</button>
              <button disabled={!rangeValid} onClick={() => setRangeOk(true)} className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold disabled:opacity-40">Betul, bahagian ini →</button>
            </div>
          </>
        ))}
      </Step>

      {/* 4. Apa yang salah */}
      <Step n={4} title="Apa yang tak kena, dan nak tukar jadi apa?" active={rangeOk && !plan} done={!!plan}>
        <div className="flex flex-wrap gap-2">
          {TARGETS.map(([k, l]) => <button key={k} onClick={() => setTarget(k)} className={cn("chip", target === k && "chip-on")}>{l}</button>)}
        </div>
        {target && (
          <div className="mt-4 space-y-3">
            <div>
              <p className="field-label">Apa yang salah sekarang?</p>
              <textarea rows={2} className="input" value={wrong} onChange={(e) => setWrong(e.target.value)} placeholder={TARGETS.find(([k]) => k === target)?.[2]} />
            </div>
            <div>
              <p className="field-label">Nak tukar jadi apa? (lebih terperinci lebih tepat)</p>
              <textarea rows={2} className="input" value={want} onChange={(e) => setWant(e.target.value)} placeholder="Contoh: wanita bertudung biru, umur 30-an, senyum ke kamera" />
            </div>
            <div>
              <p className="field-label">Gambar rujukan {needImg ? "(disyorkan)" : "(pilihan)"} — supaya AI tak meneka</p>
              <RefImages value={images} onChange={setImages} compact hint={target === "produk" ? "gambar produk sebenar dari beberapa sudut" : target === "orang" ? "wajah orang yang betul dari beberapa sudut" : "contoh"} />
            </div>
            {needImg && images.length === 0 && (
              <label className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-200">
                <input type="checkbox" checked={noImgOk} onChange={(e) => setNoImgOk(e.target.checked)} className="mt-1" />
                Tiada gambar rujukan — AI akan reka sendiri rupa {target === "produk" ? "produk" : "orang"} baru dan mungkin tak sama dengan yang anda bayangkan. Saya faham dan mahu teruskan.
              </label>
            )}
          </div>
        )}
        {plan && <button className="mt-3 text-sm text-brand" onClick={() => { setPlan(null); setAgree(false); }}>Ubah penerangan</button>}
      </Step>

      {/* 5. Semak & sahkan */}
      <Step n={5} title="Semak & sahkan sebelum jana" active={!!plan} done={false}>
        {plan && src && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-[130px_1fr] gap-y-2 rounded-2xl border border-white/10 p-4">
              <dt className="text-zinc-500">Bahagian</dt><dd>Saat {start} → {end} ({len} saat). Bahagian lain kekal asal.</dd>
              <dt className="text-zinc-500">Ditukar</dt><dd>{TARGETS.find(([k]) => k === target)?.[1]} — {instruction}</dd>
              <dt className="text-zinc-500">Gambar rujukan</dt><dd>{images.length ? `${images.length} gambar` : "Tiada"}</dd>
              <dt className="text-zinc-500">Model asal</dt><dd>{src.model || famLabel}</dd>
              <dt className="text-zinc-500">Model edit</dt>
              <dd>
                <select value={model} onChange={(e) => { setModel(e.target.value); setAgree(false); }} className="input [color-scheme:dark]">
                  {plan.models.map((m, i) => <option key={m.id} value={m.id}>{m.name}{m.credits != null ? ` · ≈${cr(m.credits)} kredit` : ""}{i === 0 ? " (paling murah)" : ""}</option>)}
                </select>
              </dd>
            </dl>
            {!plan.sameFamily && (
              <p className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-amber-200">
                Tiada model edit dalam keluarga {famLabel}. Kami cadangkan model termurah lain yang boleh edit video; gaya mungkin sedikit berbeza.
              </p>
            )}
            {chosen && (
              <div className="rounded-2xl bg-gradient-to-r from-brand/15 to-brand-3/15 p-4">
                <p className="text-base font-bold">Anggaran kos: {chosen.credits != null ? `${cr(chosen.credits)} kredit` : "tidak diketahui"}</p>
                <p className="mt-1 text-zinc-400">Jumlah kredit yang dipegang oleh Swdbot semasa jana. AI jana {chosen.duration} saat, kemudian kami potong tepat {len} saat dan cantum semula ke video anda.
                  {plan.balance != null && <> Baki semasa: <b className="text-white">{plan.balance.toFixed(2)}</b> kredit.</>}</p>
              </div>
            )}
            {short && (
              <p className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-red-200">
                Baki kredit tidak mencukupi untuk model ini. Tambah kredit dahulu, atau pilih model yang lebih murah. Tiada kredit akan digunakan.
              </p>
            )}
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
              Semua butiran di atas betul dan saya setuju kredit ditolak untuk edit ini.
            </label>
            <div className="flex flex-wrap gap-2">
              <button disabled={!agree || busy || !chosen || short} onClick={submit}
                className="rounded-xl bg-gradient-to-r from-brand to-pink-400 px-5 py-3 font-bold text-white disabled:opacity-40">
                {busy ? "Memulakan…" : `✂️ Jana edit${chosen?.credits != null ? ` (≈${cr(chosen.credits)} kredit)` : ""}`}
              </button>
              <button className="btn-ghost" onClick={() => window.open(`https://claude.ai/new?q=${encodeURIComponent(brief)}`, "_blank")}>Bincang dengan Claude dulu</button>
              <button className="btn-ghost" onClick={() => window.open(`https://chatgpt.com/?q=${encodeURIComponent(brief)}`, "_blank")}>ChatGPT</button>
            </div>
          </div>
        )}
      </Step>
      {err && <p className="text-center text-sm text-red-300">{err}</p>}
    </div>
  );
}
