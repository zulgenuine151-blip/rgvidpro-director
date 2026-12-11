"use client";
// Jana Lagu Asli: dengar lagu rujukan (YouTube, pemain rasmi), tangkap tempo dengan "Tap tempo", pilih gaya,
// tulis lirik → SWD Music hasilkan lagu BAHARU bervokal dengan rasa yang serupa (melodi & lirik asli).
import { useEffect, useState } from "react";

const GENRES: [string, string][] = [
  ["balada-melayu", "Balada Melayu"], ["pop-melayu", "Pop Melayu"], ["dangdut", "Dangdut / Joget"], ["rock-kapak", "Rock Kapak 80an"],
  ["nasyid-raya", "Nasyid / Raya"], ["irama-tradisional", "Irama Tradisional"], ["keroncong", "Keroncong Retro"], ["acoustic-forest", "Akustik / Folk"],
  ["hip-hop", "Hip-Hop"], ["emo-rnb", "R&B"], ["rock-metal", "Rock / Metal"], ["edm-festival", "EDM"], ["phonk-drift", "Phonk"],
  ["jazz", "Jazz"], ["latin", "Latin"], ["idol-group", "K-pop"], ["anime", "Anime / J-pop"], ["lofi-travel", "Lo-fi"],
];
const MOODS: [string, string][] = [["sad", "Sedih"], ["romantic", "Romantik"], ["happy", "Ceria"], ["hype", "Bersemangat"], ["chill", "Santai"], ["dark", "Gelap / Dramatik"], ["spiritual", "Syahdu"]];
const INSTR: [string, string][] = [["piano", "Piano"], ["acoustic guitar", "Gitar akustik"], ["electric guitar", "Gitar elektrik"], ["strings", "Gesekan"], ["synth", "Synth"], ["drums", "Dram"], ["bass", "Bass"], ["kendang", "Kendang"], ["gamelan", "Gamelan"], ["flute", "Seruling"], ["saxophone", "Saksofon"], ["accordion", "Akordion"]];
const LENGTHS = [30, 60, 90, 120, 180];

export default function SongMaker({ refId, onUse }: { refId: string | null; onUse: (dataUrl: string, sec: number) => void }) {
  const [open, setOpen] = useState(false);
  const [perMin, setPerMin] = useState<number | null>(null);
  const [genre, setGenre] = useState("balada-melayu");
  const [mood, setMood] = useState("romantic");
  const [vocal, setVocal] = useState<"female" | "male" | "duet">("female");
  const [inst, setInst] = useState<string[]>(["piano", "strings"]);
  const [bpm, setBpm] = useState<number | "">("");
  const [taps, setTaps] = useState<number[]>([]);
  const [mode, setMode] = useState<"lyrics" | "theme">("lyrics");
  const [lyrics, setLyrics] = useState("");
  const [theme, setTheme] = useState("");
  const [sec, setSec] = useState(60);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [out, setOut] = useState<{ audio: string; sec: number } | null>(null);

  useEffect(() => { fetch("/api/song", { cache: "no-store" }).then((r) => r.json()).then((d) => d.available && setPerMin(d.perMin)).catch(() => {}); }, []);

  // Tap tempo: purata selang antara ketukan (abaikan jeda > 2 s)
  function tap() {
    const now = performance.now();
    const t = [...taps.filter((x) => now - x < 2000 * 8), now].slice(-12);
    const gaps = t.slice(1).map((x, i) => x - t[i]).filter((g) => g > 250 && g < 2000);
    setTaps(t);
    if (gaps.length >= 3) setBpm(Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)));
  }

  async function generate() {
    setBusy(true); setErr(""); setOut(null);
    try {
      const r = await fetch("/api/song", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ genre, mood, vocal, instruments: inst, bpm: bpm || undefined, lyrics: mode === "lyrics" ? lyrics : "", theme: mode === "theme" ? theme : "", lang: "Malay", seconds: sec }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not create the song");
      setOut({ audio: d.audio, sec: d.sec });
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }

  if (perMin == null) return null;
  const cost = Math.max(0.5, Math.ceil((sec / 60) * perMin * 10) / 10);
  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? "border-brand bg-brand/20 text-white" : "border-white/10 text-zinc-400 hover:border-white/30"}`;

  if (!open) return (
    <div className="mt-3 rounded-xl border border-white/10 bg-white/[.03] p-3 text-sm">
      <span className="font-medium">🎼 No song? Create an original one</span>
      <span className="text-zinc-400"> — with the same feel as your reference song: same genre, tempo, mood and instruments, with a new melody and your own lyrics.</span>
      <button type="button" className="ml-2 rounded-lg bg-brand/20 px-3 py-1 text-white" onClick={() => setOpen(true)}>Create a song</button>
    </div>
  );

  return (
    <div className="mt-3 space-y-4 rounded-xl border border-white/10 bg-white/[.03] p-4 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-medium">🎼 Create an original song</span>
        <button type="button" className="text-zinc-400 underline" onClick={() => setOpen(false)}>Close</button>
      </div>
      <p className="text-zinc-400">{refId ? "Play your reference song above and match its feel below." : "Tip: paste a reference song link above to listen while you pick the style."} The new song gets its own melody and lyrics, so it&apos;s yours to post anywhere.</p>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={tap} className="rounded-xl bg-brand/25 px-4 py-2 font-semibold text-white active:scale-95">👆 Tap tempo</button>
        <span className="text-zinc-300">{bpm ? <><b>{bpm}</b> BPM</> : taps.length ? "keep tapping on the beat…" : "tap along to the beat of the reference song"}</span>
        <input type="number" min={50} max={200} className="input w-24 !py-1.5" placeholder="BPM" value={bpm} onChange={(e) => setBpm(e.target.value ? Number(e.target.value) : "")} />
        {bpm !== "" && <button type="button" className="text-xs text-zinc-500 underline" onClick={() => { setBpm(""); setTaps([]); }}>reset</button>}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="field-label">Genre</label>
          <select className="input" value={genre} onChange={(e) => setGenre(e.target.value)}>{GENRES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div><label className="field-label">Voice</label>
          <select className="input" value={vocal} onChange={(e) => setVocal(e.target.value as typeof vocal)}>
            <option value="female">Female</option><option value="male">Male</option><option value="duet">Duet (male + female)</option></select></div>
        <div><label className="field-label">Length</label>
          <select className="input" value={sec} onChange={(e) => setSec(Number(e.target.value))}>{LENGTHS.map((s) => <option key={s} value={s}>{s < 60 ? `${s}s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}s` : ""}`}</option>)}</select></div>
      </div>

      <div><label className="field-label">Mood</label>
        <div className="flex flex-wrap gap-2">{MOODS.map(([v, l]) => <button type="button" key={v} className={chip(mood === v)} onClick={() => setMood(v)}>{l}</button>)}</div></div>
      <div><label className="field-label">Main instruments</label>
        <div className="flex flex-wrap gap-2">{INSTR.map(([v, l]) => <button type="button" key={v} className={chip(inst.includes(v))}
          onClick={() => setInst(inst.includes(v) ? inst.filter((x) => x !== v) : [...inst, v].slice(-6))}>{l}</button>)}</div></div>

      <div>
        <div className="mb-2 flex gap-2">
          <button type="button" className={chip(mode === "lyrics")} onClick={() => setMode("lyrics")}>I have lyrics</button>
          <button type="button" className={chip(mode === "theme")} onClick={() => setMode("theme")}>Write the lyrics for me</button>
        </div>
        {mode === "lyrics" ? (
          <textarea className="input min-h-[150px]" maxLength={4000} value={lyrics} onChange={(e) => setLyrics(e.target.value)}
            placeholder={"Write your lyrics. Leave an empty line between parts.\nA part that repeats becomes the chorus — or label parts like [Verse] and [Chorus].\n\nDi bawah langit malam ini\nAku menunggu kau kembali\n\n[Chorus]\nOh sayang jangan pergi…"} />
        ) : (
          <input className="input" maxLength={600} value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="What is the song about? e.g. rindu pada kampung halaman semasa Hari Raya" />
        )}
        <p className="mt-1 text-xs text-zinc-500">Use your own words — lyrics copied from an existing song, or artist names, are refused.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="rounded-xl bg-brand px-4 py-2 font-semibold text-white disabled:opacity-40" disabled={busy || (mode === "lyrics" ? !lyrics.trim() : !theme.trim())} onClick={generate}>
          {busy ? "Composing… (up to 2 minutes)" : out ? `Generate again · ≈${cost} credits` : `Generate song · ≈${cost} credits`}
        </button>
      </div>
      {out && (
        <div className="space-y-2 rounded-xl border border-brand/30 bg-brand/[.05] p-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium">🎵 Your new song · {Math.floor(out.sec / 60)}:{String(Math.round(out.sec % 60)).padStart(2, "0")}</span>
            <audio controls src={out.audio} className="h-8 max-w-full" />
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white" onClick={() => { onUse(out.audio, out.sec); setOpen(false); }}>Use this song for the music video</button>
            <a className="rounded-lg border border-white/15 px-3 py-1.5 text-zinc-200" href={out.audio} download="swd-original-song.mp3">Download MP3</a>
          </div>
        </div>
      )}
      {err && <p className="text-red-400">{err}</p>}
    </div>
  );
}
