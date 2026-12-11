"use client";
// Suara Saya (Music Video): klon suara sendiri sekali, kemudian nyanyikan mana-mana lagu dengan suara itu
import { useEffect, useRef, useState } from "react";

type Info = { voice: { name: string; created: string; sampleSec: number } | null; cloneCredits: number; swapPerMin: number; available: boolean };

export default function MyVoice({ songSec, on, setOn }: { songSec: number; on: boolean; setOn: (v: boolean) => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [open, setOpen] = useState(false);
  const [sample, setSample] = useState<{ data: string; name: string; sec?: number } | null>(null);
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [rec, setRec] = useState<{ t: number } | null>(null);
  const mr = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = () => fetch("/api/my-voice", { cache: "no-store" }).then((r) => r.json()).then((d) => { if (!d.error) setInfo(d); }).catch(() => {});
  useEffect(() => { load(); return () => { if (timer.current) clearInterval(timer.current); mr.current?.stream.getTracks().forEach((t) => t.stop()); }; }, []);

  const readFile = (f: Blob, nm: string, sec?: number) => {
    const r = new FileReader();
    r.onload = () => setSample({ data: String(r.result), name: nm, sec });
    r.readAsDataURL(f);
  };
  async function startRec() {
    setErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
      const m = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const t0 = Date.now();
      m.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      m.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        setRec(null);
        readFile(new Blob(chunks, { type: m.mimeType || "audio/webm" }), "Recording", Math.round((Date.now() - t0) / 1000));
      };
      m.start(1000); mr.current = m; setRec({ t: 0 });
      timer.current = setInterval(() => {
        const t = Math.round((Date.now() - t0) / 1000);
        setRec({ t });
        if (t >= 180) m.stop();
      }, 500);
    } catch { setErr("Microphone not available — allow microphone access or upload a recording instead."); }
  }
  async function clone() {
    if (!sample || !consent) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/my-voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sample: sample.data, name, consent: true }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not clone your voice");
      setOpen(false); setSample(null); setConsent(false); await load(); setOn(true);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function remove() {
    if (!window.confirm("Delete your cloned voice? You can clone it again later.")) return;
    setBusy(true);
    await fetch("/api/my-voice", { method: "DELETE" }).catch(() => {});
    setOn(false); await load(); setBusy(false);
  }

  if (!info || !info.available) return null;
  const swap = Math.max(0.5, Math.ceil((Math.min(songSec, 180) / 60) * info.swapPerMin * 10) / 10);
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-white/[.03] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">🎤 My Voice — sing this song in your own voice</span>
        {info.voice && !open && (
          <span className="flex gap-3 text-xs text-zinc-400">
            <button type="button" className="underline" onClick={() => setOpen(true)}>Re-clone</button>
            <button type="button" className="underline" disabled={busy} onClick={remove}>Delete my voice</button>
          </span>
        )}
      </div>
      {info.voice && !open ? (
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={on} onChange={(e) => setOn(e.target.checked)} />
          <span>Replace the singer with <b>{info.voice.name}</b> (your cloned voice). The song is split into vocals and music, the vocals are sung again in your voice, then mixed back with the music · <b>≈{swap} credits</b> for this song ({info.swapPerMin} credits per minute).</span>
        </label>
      ) : !open ? (
        <div className="mt-2 text-sm text-zinc-400">
          Clone your own voice once ({info.cloneCredits} credits) and use it on any song: the original singer&apos;s vocals are replaced with your voice.
          <button type="button" className="ml-2 rounded-lg bg-brand/20 px-3 py-1 text-white" onClick={() => setOpen(true)}>Clone my voice</button>
        </div>
      ) : (
        <div className="mt-2 space-y-3 text-sm">
          <p className="text-zinc-400">Record or upload <b>1–2 minutes</b> of your own voice in a quiet room — singing works best (a part of this song is perfect), clear speaking also works. No music in the background. Minimum 20 seconds.</p>
          <div className="flex flex-wrap items-center gap-3">
            {rec ? (
              <button type="button" className="rounded-lg bg-red-500/80 px-3 py-1.5 text-white" onClick={() => mr.current?.stop()}>■ Stop ({mmss(rec.t)})</button>
            ) : (
              <button type="button" className="rounded-lg bg-brand/20 px-3 py-1.5 text-white" onClick={startRec}>● Record</button>
            )}
            <span className="text-zinc-500">or</span>
            <input type="file" accept="audio/*,video/webm" className="text-zinc-300 file:mr-2 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-white"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) { if (f.size > 25 * 1024 * 1024) setErr("Max 25 MB"); else readFile(f, f.name); } }} />
          </div>
          {sample && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-zinc-300">🎙 {sample.name}{sample.sec ? ` · ${mmss(sample.sec)}` : ""}</span>
              <audio controls src={sample.data} className="h-8 max-w-full" />
            </div>
          )}
          <input className="input" placeholder="Voice name (e.g. Suara Aiman)" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>This recording is <b>my own voice</b>, and I agree to it being cloned for my videos. I will not upload anyone else&apos;s voice.</span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="rounded-xl bg-brand px-4 py-2 font-semibold text-white disabled:opacity-40" disabled={!sample || !consent || busy || !!rec} onClick={clone}>{busy ? "Cloning…" : `Clone my voice · ${info.cloneCredits} credits`}</button>
            <button type="button" className="text-zinc-400 underline" onClick={() => { setOpen(false); setErr(""); }}>Cancel</button>
          </div>
        </div>
      )}
      {err && <p className="mt-2 text-red-400">{err}</p>}
    </div>
  );
}
