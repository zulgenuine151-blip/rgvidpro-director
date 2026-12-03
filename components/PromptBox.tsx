"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { addFiles, MAX_REFS } from "@/components/RefImages";
import { claudeBrief } from "@/lib/filmPlan";

type Mode = "bincang" | "terus";
type Ai = "claude" | "chatgpt";

const STARTERS: [string, string][] = [
  ["🛍️ Iklan produk", "Iklan 10 saat untuk produk saya: "],
  ["🎬 Filem pendek", "Filem pendek tentang "],
  ["🎵 Video muzik", "Visual video muzik untuk lagu saya yang bertemakan "],
  ["🍜 Video makanan", "Video makanan yang menyelerakan untuk "],
];

function brief(idea: string) {
  return [
    "Anda ialah Pengarah Video AI untuk RG Vid Pro.",
    "",
    `Idea saya: ${idea}`,
    "",
    "Cara kerja:",
    "1. Tanya saya maksimum 3 soalan ringkas dalam Bahasa Melayu (watak, suasana, gaya) untuk lengkapkan idea. Jangan tanya perkara teknikal.",
    "2. Jika video lebih panjang dari 15 saat, pecahkan kepada beberapa babak (setiap babak 15 saat) dengan watak yang diterangkan sama di setiap babak.",
    "3. Bina prompt video dalam Bahasa Inggeris untuk setiap babak (shot, gerakan kamera, pencahayaan, gaya), tunjuk kepada saya dan minta pengesahan.",
    "4. Selepas saya setuju: jika alat SWDBOT Omni (generate_video) tersedia, jana setiap babak (resolution 1080p), tunggu dengan wait_for_job dan beri pautan dari get_result_link.",
    "   Jika alat itu tiada, beri prompt akhir dalam code block supaya saya tampal di https://director.rgvidpro.com/create/prompt-sendiri",
  ].join("\n");
}

export default function PromptBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<Mode>("bincang");
  const [ai, setAi] = useState<Ai>("claude");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ta = useRef<HTMLTextAreaElement>(null);

  async function send() {
    const idea = text.trim();
    if (!idea) { ta.current?.focus(); return; }
    setErr("");
    const mm = /(\d+(?:[.,]\d+)?)\s*(minit|min\b|minute|mins)/i.exec(idea);
    const ss = /(\d+)\s*(saat|sec|second|s\b)/i.exec(idea);
    const longMin = mm && parseFloat(mm[1].replace(",", ".")) >= 0.5 ? Math.max(1, Math.min(5, Math.round(parseFloat(mm[1].replace(",", "."))))) : ss && Number(ss[1]) > 30 ? Math.max(1, Math.min(5, Math.round(Number(ss[1]) / 60))) : 0;
    if (mode === "bincang") {
      // Video panjang: AI pengguna temu bual cerita penuh dahulu
      const text = longMin ? claudeBrief({ title: "", story: idea, character: "", minutes: longMin, style: "Sinematik", answers: { idea } }) : brief(idea);
      const q = encodeURIComponent(text);
      window.open(ai === "claude" ? `https://claude.ai/new?q=${q}` : `https://chatgpt.com/?q=${q}`, "_blank");
      return;
    }
    // Minta video lebih dari 30 saat (cth "filem 3 minit") → mod Filem Panjang (soal jawab cerita)
    if (longMin) { router.push(`/filem?minit=${longMin}&cerita=${encodeURIComponent(idea)}`); return; }
    setBusy(true);
    try {
      const body = { template: "social-content", inputs: { idea, mood: "Inspirasi", style: "Sinematik" }, images, aspect: "16:9", duration: 10 };
      const r = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (d.id) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Gagal memulakan");
    } catch (e: any) {
      setErr(e.message); setBusy(false);
    }
  }

  const sel = "cursor-pointer rounded-lg bg-transparent px-2 py-1.5 text-xs font-semibold text-zinc-300 outline-none transition hover:bg-white/5 [color-scheme:dark]";

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="rounded-3xl border border-white/10 bg-[#111117]/90 p-3 shadow-[0_30px_80px_-30px_rgba(0,0,0,.9),inset_0_1px_0_rgba(255,255,255,.06)] backdrop-blur-xl transition focus-within:border-brand/50">
        {images.length > 0 && (
          <div className="mb-2 ml-1 flex flex-wrap gap-2">
            {images.map((src, i) => (
              <div key={i} className="relative">
                <img src={src} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <button type="button" onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-zinc-800 text-[10px] text-white">✕</button>
              </div>
            ))}
            <span className="self-end text-[11px] text-zinc-500">{images.length}/{MAX_REFS}</span>
          </div>
        )}
        <textarea
          ref={ta}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Ceritakan video yang anda mahu… cth: iklan 10 saat untuk kopi ais kedai saya, nampak segar dan ceria"
          className="w-full resize-none bg-transparent px-2 py-1 text-[15px] text-zinc-100 placeholder:text-zinc-500 outline-none"
        />
        <div className="mt-1 flex items-center gap-1">
          <label title={`Tambah gambar rujukan (sehingga ${MAX_REFS})`} className={cn("grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white/5 text-lg text-zinc-300 transition hover:bg-white/10", images.length >= MAX_REFS && "pointer-events-none opacity-40")}>
            +
            <input type="file" accept="image/*" multiple className="hidden" onChange={async (e) => { setImages(await addFiles(e.target.files, images)); e.target.value = ""; }} />
          </label>
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className={sel} aria-label="Mod">
            <option value="bincang">Bincang dulu</option>
            <option value="terus">Jana terus</option>
          </select>
          {mode === "bincang" && (
            <select value={ai} onChange={(e) => setAi(e.target.value as Ai)} className={sel} aria-label="AI">
              <option value="claude">✳️ Claude</option>
              <option value="chatgpt">◎ ChatGPT</option>
            </select>
          )}
          <span className="ml-auto hidden text-xs text-zinc-500 sm:inline">{mode === "bincang" ? "Dibuka dalam akaun AI anda" : "Terus dijana di sini"}</span>
          <button
            type="button"
            onClick={send}
            disabled={busy}
            aria-label="Hantar"
            className="ml-2 grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand to-pink-400 text-white shadow-[0_6px_20px_-4px_rgba(255,77,109,.8)] transition hover:scale-105 disabled:opacity-50"
          >
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : "↑"}
          </button>
        </div>
      </div>
      {err && <p className="mt-3 text-center text-sm text-red-300">{err}</p>}

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {STARTERS.map(([l, s]) => (
          <button key={l} type="button" onClick={() => { setText(s); ta.current?.focus(); }}
            className={cn("rounded-full border border-white/10 bg-white/[.04] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-brand/50 hover:text-white")}>{l}</button>
        ))}
      </div>
    </div>
  );
}
