"use client";
import { useEffect, useState } from "react";
import { Wrench, Upload, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { swdFromProvider } from "@/lib/swdPrice";

type Mode = "object_swap" | "creative_remix" | "smart_edit";
type Res = "480p" | "720p";
const RATE: Record<Res, number> = { "480p": 11.6, "720p": 25.4 };
const EDIT: Record<Res, number> = { "480p": 21, "720p": 35 }; // Smart Edit kredit/s (1 kredit ≈ $0.005)
const cost = (sec: number, m: Mode, r: Res) => m === "smart_edit" ? Math.ceil(Math.round(sec) * EDIT[r]) : Math.ceil(Math.round(sec) * RATE[r] * (m === "object_swap" ? 2 : 1));
const swd = (c: number, m: Mode) => swdFromProvider(c, m === "smart_edit" ? 0.005 : 0.01);

// Panel "Fix shot": bina semula satu shot siap dengan watak / pakaian / prop daripada gambar (SWD Fix)
export default function FixShot({ id, scene, refs, refChars, names = [], hasKey, dialogue, onClose, initialMode = "object_swap" }: { id: number; scene: number; refs: string[]; refChars: number | null; names?: string[]; hasKey: boolean; dialogue: boolean; onClose: () => void; initialMode?: Mode }) {
  const [sec, setSec] = useState<number | null>(null);
  const [ok, setOk] = useState(true);
  const [pick, setPick] = useState<string[]>(initialMode === "smart_edit" ? [] : refs.slice(0, 1));
  const [uploads, setUploads] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [res, setRes] = useState<Res>("480p");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [uaiEst, setUaiEst] = useState<Record<Res, number> | null>(null);

  useEffect(() => {
    fetch(`/api/film/${id}/fix`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene, check: true }) })
      .then((r) => r.json()).then((d) => { if (d.sec) { setSec(d.sec); setOk(!!d.ok); } if (d.est) setUaiEst(d.est); }).catch(() => null);
  }, [id, scene]);

  const chosen = [...pick, ...uploads].slice(0, 4);
  const toggle = (u: string) => setPick((p) => (p.includes(u) ? p.filter((x) => x !== u) : [...p, u].slice(0, 4 - uploads.length)));
  function addFile(fl: FileList | null) {
    const f = fl?.[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { setErr("Image must be under 10 MB"); return; }
    const rd = new FileReader();
    rd.onload = () => setUploads((u) => [...u, String(rd.result)].slice(0, 4 - pick.length));
    rd.readAsDataURL(f);
  }
  async function go() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/film/${id}/fix`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scene, images: chosen, prompt: note, mode, res }) }).then((x) => x.json()).catch(() => ({ error: "Network error" }));
    if (r.ok) window.location.reload(); else { setBusy(false); setErr(r.error || "Could not start the fix"); }
  }

  return (
    <div className="relative mt-3 space-y-3 rounded-xl border border-brand/30 bg-brand/[.06] p-3 text-xs">
      <div className="flex items-center justify-between">
        <b className="flex items-center gap-1.5 text-zinc-100"><Wrench className="h-3.5 w-3.5" /> {mode === "smart_edit" ? "SWD Smart Edit" : "Fix"} shot {scene + 1}</b>
        <button onClick={onClose} className="text-zinc-400 hover:text-white"><X className="h-4 w-4" /></button>
      </div>
      {!hasKey ? (
        <p className="text-zinc-300">Shot editing is not available right now — please contact the admin.</p>
      ) : !ok ? (
        <p className="text-amber-200">This shot is {sec?.toFixed(1)} s long. Shot fixing works on shots of 4–30 seconds — use “Regenerate scene” instead.</p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            {([["smart_edit", "✨ Smart Edit", "Edit the shot by writing what to change: background, lighting, outfit, add or remove objects. Motion, length and framing stay the same. Photos optional."], ["object_swap", "Swap character / prop", "Replaces the wrong person, outfit or object with the one in the photo. Keeps the camera, motion and timing."], ["creative_remix", "Remix the shot", "Rebuilds the whole shot from the photo + your note. Half the price, but more may change."]] as const).map(([m, t, d]) => (
              <button key={m} onClick={() => setMode(m)} className={cn("rounded-lg border p-2 text-left", mode === m ? "border-brand bg-brand/15" : "border-white/10 hover:bg-white/5")}>
                <b className="text-zinc-100">{t}</b><span className="mt-0.5 block text-zinc-400">{d}</span>
              </button>
            ))}
          </div>
          <div>
            <p className="mb-1.5 font-semibold text-zinc-200">{mode === "smart_edit" ? "Reference photos (optional, 0–4)" : "Photo of the correct character / prop (1–4)"}</p>
            <div className="flex flex-wrap gap-2">
              {refs.map((u, k) => (
                <button key={u} onClick={() => toggle(u)} title={refChars != null && k < refChars ? "Character" : "Location"} className={cn("relative h-16 w-16 overflow-hidden rounded-lg border-2", pick.includes(u) ? "border-brand" : "border-white/10 opacity-60 hover:opacity-100")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="" className="h-full w-full object-cover" />
                  <span className="absolute bottom-0 left-0 right-0 bg-black/60 text-[9px] text-white">{names[k] || (refChars != null && k < refChars ? "Character" : "Location")}</span>
                </button>
              ))}
              {uploads.map((u, k) => (
                <button key={k} onClick={() => setUploads((x) => x.filter((_, q) => q !== k))} title="Remove" className="relative h-16 w-16 overflow-hidden rounded-lg border-2 border-brand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
              {chosen.length < 4 && (
                <label className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-white/20 text-zinc-400 hover:bg-white/5">
                  <Upload className="h-4 w-4" /><span className="text-[10px]">New photo</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => addFile(e.target.files)} />
                </label>
              )}
            </div>
            <p className="mt-1 text-zinc-500">Best results: a full-body photo (head to toe) of the character, or a clear photo of the prop.</p>
          </div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={mode === "smart_edit" ? 3 : 2} maxLength={mode === "smart_edit" ? 2000 : 1500} placeholder={mode === "smart_edit" ? "Write the edit (required). e.g. “Make it night with rain and wet ground”, “Change his shirt to a black leather jacket”, “Remove the car in the background”." : "What should change? e.g. “Replace the woman on the left with the woman in the photo, same red baju kurung and hijab.”"} className="input text-xs" />
          <div className="flex flex-wrap items-center gap-2">
            {(["480p", "720p"] as const).map((r) => (
              <button key={r} onClick={() => setRes(r)} className={cn("rounded-lg border px-2.5 py-1", res === r ? "border-brand bg-brand/15 text-white" : "border-white/10 text-zinc-300")}>{r}</button>
            ))}
            <span className="text-zinc-300">{sec ? <>≈ <b>{uaiEst ? uaiEst[res] : swd(cost(sec, mode, res), mode)}</b> Swdbot credits for {Math.round(sec)} s</> : "Checking shot length…"}</span>
          </div>
          {dialogue && <p className="text-amber-200">This shot has dialogue: the original voice is kept, but the picture is redrawn, so lips may match less well. Undo is free.</p>}
          {err && <p className="text-red-300">{err}</p>}
          <button onClick={go} disabled={busy || !sec || (mode === "smart_edit" ? !note.trim() : !chosen.length)} className="w-full rounded-lg bg-brand px-3 py-2 font-semibold text-white disabled:opacity-40">
            {busy ? "Sending…" : mode === "smart_edit" ? "✨ Smart edit this shot" : "Fix this shot"}
          </button>
          <p className="text-zinc-500">Takes about 3–10 minutes. The film is rebuilt automatically, and you can undo it for free. Failed fixes are refunded.</p>
        </>
      )}
    </div>
  );
}
