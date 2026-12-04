"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { addFiles, MAX_REFS } from "@/components/RefImages";
import { claudeBrief } from "@/lib/filmPlan";
import Icon3D from "@/components/Icon3D";

type Mode = "bincang" | "terus";
type Ai = "claude" | "chatgpt";

const STARTERS: [string, string, string][] = [
  ["product-ad", "Product ad", "A 10-second ad for my product: "],
  ["short-film", "Short film", "A short film about "],
  ["music-video", "Music video", "Music video visuals for my song about "],
  ["food", "Food video", "A mouth-watering food video for "],
];

function brief(idea: string) {
  return [
    "You are the AI Video Director for SWD Vid Pro.",
    "",
    `My idea: ${idea}`,
    "",
    "How to work:",
    "1. Ask me at most 3 short questions (characters, mood, style) to complete the idea. Don't ask about technical details.",
    "2. If the video is longer than 15 seconds, split it into several scenes (15 seconds each) with the characters described identically in every scene.",
    "3. Write an English video prompt for each scene (shot, camera movement, lighting, style), show it to me and ask for confirmation.",
    "4. Once I agree: if the SWDBOT Omni tool (generate_video) is available, generate each scene (resolution 1080p), wait with wait_for_job and give me the link from get_result_link.",
    "   If that tool isn't available, give the final prompt in a code block so I can paste it at https://director.rgvidpro.com/create/prompt-sendiri",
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
      const text = longMin ? claudeBrief({ title: "", story: idea, character: "", minutes: longMin, style: "Cinematic", answers: { idea } }) : brief(idea);
      const q = encodeURIComponent(text);
      window.open(ai === "claude" ? `https://claude.ai/new?q=${q}` : `https://chatgpt.com/?q=${q}`, "_blank");
      return;
    }
    // Minta video lebih dari 30 saat (cth "filem 3 minit") → mod Filem Panjang (soal jawab cerita)
    if (longMin) { router.push(`/filem?minit=${longMin}&cerita=${encodeURIComponent(idea)}`); return; }
    setBusy(true);
    try {
      const body = { template: "social-content", inputs: { idea, mood: "Inspirational", style: "Cinematic" }, images, aspect: "16:9", duration: 10 };
      const r = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (d.id) router.push(`/projects/${d.id}`);
      else throw new Error(d.error || "Failed to start");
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
          placeholder="Describe the video you want… e.g. a 10-second ad for my shop's iced coffee, looking fresh and cheerful"
          className="w-full resize-none bg-transparent px-2 py-1 text-[15px] text-zinc-100 placeholder:text-zinc-500 outline-none"
        />
        <div className="mt-1 flex items-center gap-1">
          <label title={`Add reference images (up to ${MAX_REFS})`} className={cn("grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white/5 text-lg text-zinc-300 transition hover:bg-white/10", images.length >= MAX_REFS && "pointer-events-none opacity-40")}>
            +
            <input type="file" accept="image/*" multiple className="hidden" onChange={async (e) => { setImages(await addFiles(e.target.files, images)); e.target.value = ""; }} />
          </label>
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className={sel} aria-label="Mode">
            <option value="bincang">Discuss first</option>
            <option value="terus">Generate now</option>
          </select>
          {mode === "bincang" && (
            <select value={ai} onChange={(e) => setAi(e.target.value as Ai)} className={sel} aria-label="AI">
              <option value="claude">✳️ Claude</option>
              <option value="chatgpt">◎ ChatGPT</option>
            </select>
          )}
          <span className="ml-auto hidden text-xs text-zinc-500 sm:inline">{mode === "bincang" ? "Opens in your AI account" : "Generated right here"}</span>
          <button
            type="button"
            onClick={send}
            disabled={busy}
            aria-label="Send"
            className="ml-2 grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-3 to-brand-2 text-white shadow-[0_6px_20px_-4px_rgba(139,92,246,.8)] transition hover:scale-105 disabled:opacity-50"
          >
            {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : "↑"}
          </button>
        </div>
      </div>
      {err && <p className="mt-3 text-center text-sm text-red-300">{err}</p>}

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {STARTERS.map(([slug, l, s]) => (
          <button key={l} type="button" onClick={() => { setText(s); ta.current?.focus(); }}
            className={cn("inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] py-1 pl-1.5 pr-3.5 text-xs font-medium text-zinc-300 transition hover:border-brand/50 hover:text-white")}><Icon3D slug={slug} className="h-5 w-5" />{l}</button>
        ))}
      </div>
    </div>
  );
}
