"use client";
import { SWD_PER_USD } from "@/lib/swdPrice";
import { modelLabel } from "@/lib/brand";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Scissors, Trash2, Mic, RotateCcw, Plus, CreditCard, Sparkles, AlertTriangle, ChevronDown } from "lucide-react";
import { fmtRM, usdToRM } from "@/lib/voicePrice";
import NumberTicker from "@/components/magic/NumberTicker";
import FilmScript from "@/components/FilmScript";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { TEMPLATES } from "@/lib/templates";

const TITLE = (job: any) =>
  job.model === "capcut-edit" ? `Pro Edit · ${job.inputs?.template || ""}`
    : job.template === "edit-slot" ? "Slot Editing" : job.template === "edit-cut" ? "Cut & clean"
    : job.template === "motion-transfer" ? `Motion Transfer · ${job.inputs?.title || ""}`
    : job.template === "long-film" ? (job.inputs?.title || "Long Film") : (TEMPLATES.find((t) => t.slug === job.template)?.name || job.template?.replace(/-/g, " "));

// Cincin kemajuan (SVG)
function Ring({ value }: { value: number }) {
  const r = 52, c = 2 * Math.PI * r, v = Math.max(3, Math.min(100, value));
  return (
    <svg viewBox="0 0 120 120" className="h-36 w-36 -rotate-90">
      <circle cx="60" cy="60" r={r} stroke="rgba(255,255,255,.08)" strokeWidth="8" fill="none" />
      <circle cx="60" cy="60" r={r} stroke="url(#rgv-ring)" strokeWidth="8" fill="none" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} style={{ transition: "stroke-dashoffset .7s ease" }} />
      <defs><linearGradient id="rgv-ring" x1="0" x2="1"><stop offset="0" stopColor="#6366f1" /><stop offset=".5" stopColor="#8b5cf6" /><stop offset="1" stopColor="#c084fc" /></linearGradient></defs>
    </svg>
  );
}

const STEPS = ["Queued", "Generating", "Finishing", "Ready"];
function stepOf(job: any) {
  if (job.status === "completed") return 3;
  if (job.status === "queued") return 0;
  if (/stitch|lip-sync|sound|voice|mix/i.test(job.error || "") && (job.progress || 0) >= 50) return 2;
  return 1;
}

export default function JobPage({ params }: { params: { id: string } }) {
  const [job, setJob] = useState<any>(null);
  const [round, setRound] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [lipEst, setLipEst] = useState<{ scenes?: number; usd?: number | null; error?: string } | null>(null);
  const [cap, setCap] = useState<{ has: boolean; on: boolean; srt: boolean; busy?: boolean; error?: string } | null>(null);
  useEffect(() => { if (job?.status === "completed") fetch(`/api/media/${params.id}/captions`, { cache: "no-store" }).then((r) => r.json()).then((d) => d.error ? null : setCap(d)).catch(() => {}); }, [job?.status, job?.updated_at, params.id]);
  async function toggleCaptions(on: boolean) {
    setCap((c) => c && { ...c, busy: true, error: undefined });
    const d = await (await fetch(`/api/media/${params.id}/captions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) })).json().catch(() => ({ error: "Failed" }));
    setCap((c) => d.error ? c && { ...c, busy: false, error: d.error } : { ...d, busy: false });
    if (!d.error) setRound((x) => x + 1);
  }
  async function lipCheck() {
    setRetrying(true);
    try { setLipEst(await (await fetch(`/api/film/${params.id}/lipsync`)).json()); } finally { setRetrying(false); }
  }
  async function lipStart() {
    setRetrying(true);
    try {
      const d = await (await fetch(`/api/film/${params.id}/lipsync`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }) })).json();
      if (d.started) { setLipEst(null); setRound((x) => x + 1); } else setLipEst({ error: d.error });
    } finally { setRetrying(false); }
  }
  async function retry() {
    setRetrying(true);
    try { const r = await fetch(`/api/film/${params.id}/retry`, { method: "POST" }); const d = await r.json(); if (d.retried) setRound((x) => x + 1); }
    finally { setRetrying(false); }
  }

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/jobs/${params.id}`, { cache: "no-store" });
        const d = await r.json();
        if (!stop) setJob(d);
        if (!stop && (d.status === "processing" || d.status === "queued")) setTimeout(tick, 15000);
      } catch { if (!stop) setTimeout(tick, 8000); }
    };
    tick();
    return () => { stop = true; };
  }, [params.id, round]);

  if (!job) return (
    <div className="mt-10 space-y-4">
      <div className="h-6 w-40 animate-pulse rounded-lg bg-white/[.05]" />
      <div className="aspect-video w-full animate-pulse rounded-2xl bg-white/[.04]" />
    </div>
  );
  if (!job.status) return (
    <div className="py-32 text-center text-muted">
      Project not found, or it was generated with a different API key. <Link href="/kunci" className="text-brand-2">Check API key →</Link>
    </div>
  );
  const vertical = job.aspect === "9:16";
  const again = job.model === "capcut-edit" ? "/create/film-teaser?mode=pro" : job.template === "motion-transfer" ? `/motion?t=${job.inputs?.tpl || ""}` : job.template === "long-film" ? (job.inputs?.tpl ? `/create/${job.inputs.tpl}` : "/filem") : `/create/${job.template}`;
  const statusBadge = job.status === "completed" ? <Badge variant="success">● Ready</Badge>
    : job.status === "failed" ? <Badge variant="danger">● Failed</Badge> : <Badge>● Rendering</Badge>;
  const step = stepOf(job);

  return (
    <div className="mt-8">
      <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-white"><ArrowLeft className="h-4 w-4" /> My Projects</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-semibold capitalize tracking-tight sm:text-3xl">{TITLE(job)}</h1>
        {statusBadge}
      </div>
      <p className="mt-1 font-mono text-[11px] text-zinc-500">#{job.id} · {job.aspect} · {modelLabel(job.model)} · {new Date(job.created_at).toLocaleString("ms-MY")}</p>

      {job.status === "completed" && job.result_url ? (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_300px]">
          {/* Monitor pratonton */}
          <div className="overflow-hidden rounded-2xl border border-white/[.08] bg-black shadow-[0_40px_100px_-40px_rgba(139,92,246,.55)]">
            <div className="flex items-center justify-between border-b border-white/[.06] bg-panel/80 px-4 py-2 font-mono text-[10px] uppercase tracking-[.2em] text-zinc-500">
              <span className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-brand-2 shadow-[0_0_8px_rgba(192,132,252,.9)]" /> Preview</span>
              <span>{job.aspect}</span>
            </div>
            <div className="grid place-items-center bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,.10),transparent_70%)] p-2 sm:p-4">
              <video className={vertical ? "max-h-[78vh] w-auto max-w-full rounded-lg" : "w-full rounded-lg"} src={`${job.result_url}?v=${encodeURIComponent(job.updated_at || "")}`} controls autoPlay loop playsInline />
            </div>
          </div>

          {/* Panel inspektor */}
          <div className="space-y-4 lg:sticky lg:top-6">
            <div className="panel p-4">
              <p className="flex items-center gap-2 font-display font-semibold"><Sparkles className="h-4 w-4 text-brand-2" /> Video ready</p>
              {job.provider_job_id || job.template === "long-film" ? (
                <div className="mt-3 flex items-center justify-between rounded-xl border border-white/[.07] bg-white/[.03] px-3 py-2.5">
                  <span className="flex items-center gap-2 text-xs text-zinc-400"><CreditCard className="h-4 w-4" /> Swdbot credits used</span>
                  {job.credits != null ? <b className="font-mono text-sm text-white">{Number(job.credits.toFixed(2))}</b> : <span className="text-[11px] text-zinc-500">settling…</span>}
                </div>
              ) : null}
            </div>
            <div className="panel space-y-2 p-3">
              <a className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-3 via-brand to-brand-2 px-4 py-3 font-semibold text-white shadow-glow transition hover:brightness-110" href={`${job.result_url}?v=${encodeURIComponent(job.updated_at || "")}`} target="_blank" rel="noreferrer" download>
                <Download className="h-4 w-4" /> Download
              </a>
              {job.template === "long-film" && (
                <a className="btn-ghost w-full justify-start" href={`/api/film/${job.id}/clips`} download>
                  <Download className="h-4 w-4 text-brand-2" /> All shots (ZIP) for CapCut
                </a>
              )}
              {cap && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[.07] bg-white/[.03] px-3 py-2 text-xs text-zinc-300">
                  <span>💬 Captions {cap.has ? (cap.on ? "on" : "off") : "not added"}</span>
                  <span className="flex items-center gap-2">
                    {cap.srt && <a className="text-brand-2 underline" href={`/api/media/${job.id}/captions?srt=1`}>.srt</a>}
                    <button disabled={cap.busy} onClick={() => toggleCaptions(!(cap.has && cap.on))} className="rounded-lg border border-white/15 px-2 py-1 hover:bg-white/5 disabled:opacity-40">{cap.busy ? "Working…" : cap.has && cap.on ? "Turn off" : cap.has ? "Turn on" : "Add captions"}</button>
                  </span>
                </div>
              )}
              {cap?.error && <p className="text-xs text-red-300">{cap.error}</p>}
              <Link className="btn-ghost w-full justify-start" href={`/edit?job=${job.id}`}><Scissors className="h-4 w-4 text-brand-2" /> Fix one part</Link>
              <Link className="btn-ghost w-full justify-start" href={`/edit?mode=cut&job=${job.id}`}><Trash2 className="h-4 w-4 text-brand-2" /> Remove / mute shots</Link>
              {job.template === "long-film" && (lipEst?.scenes ? (
                <div className="space-y-2 rounded-xl border border-brand/20 bg-brand/[.06] p-3 text-xs text-zinc-300">
                  <p>Re-sync the lips of {lipEst.scenes} scene(s) to the SWD Voice dialogue with SWD Voice video lip sync. Estimated cost: <b>{lipEst.usd != null ? `≈${Math.ceil(lipEst.usd * SWD_PER_USD * 100) / 100} Swdbot credits` : "a few Swdbot credits"}</b>, charged when you start.</p>
                  <button onClick={lipStart} disabled={retrying} className="w-full rounded-lg bg-brand px-3 py-2 font-semibold text-white">{retrying ? "Starting…" : "Confirm lip-sync"}</button>
                </div>
              ) : (
                <>
                  <button onClick={lipCheck} disabled={retrying} className="btn-ghost w-full justify-start"><Mic className="h-4 w-4 text-brand-2" /> {retrying ? "Checking…" : "Lip-sync to dialogue"}</button>
                  {lipEst?.error && <p className="text-xs text-red-300">{lipEst.error}</p>}
                </>
              ))}
              {job.template === "long-film" && /failed/i.test(job.error || "") && (
                <button onClick={retry} disabled={retrying} className="btn-ghost w-full justify-start"><RotateCcw className="h-4 w-4 text-brand-2" /> {retrying ? "Starting…" : "Retry failed scenes"}</button>
              )}
              {job.template !== "edit-slot" && job.template !== "edit-cut" && <Link className="btn-ghost w-full justify-start" href={again}><Plus className="h-4 w-4 text-brand-2" /> Make another</Link>}
            </div>
            {job.error && <p className="flex gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[.06] p-3 text-xs text-amber-200"><AlertTriangle className="h-4 w-4 shrink-0" />{job.error}</p>}
          </div>
        </div>
      ) : job.status === "failed" ? (
        <div className="panel mt-6 border-red-500/25 p-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-red-400/30 bg-red-400/10 text-red-300"><AlertTriangle className="h-6 w-6" /></span>
          <p className="mx-auto mt-4 max-w-xl font-semibold text-red-200">Failed: {job.error || "unknown error"}</p>
          <Link href={job.template === "edit-slot" ? "/edit" : job.template === "edit-cut" ? "/edit?mode=cut" : again} className="btn-ghost mt-6"><RotateCcw className="h-4 w-4" /> Try again</Link>
        </div>
      ) : (
        /* Status penjanaan */
        <div className="panel relative mt-6 overflow-hidden p-6 sm:p-10">
          <div className="pointer-events-none absolute inset-0 bg-dots [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px overflow-hidden"><span className="block h-px w-1/2 animate-scan bg-gradient-to-r from-transparent via-brand-2 to-transparent" /></div>
          <div className="relative grid items-center gap-8 md:grid-cols-[auto_1fr]">
            <div className="relative mx-auto grid place-items-center">
              <Ring value={job.progress || 0} />
              <p className="absolute font-display text-3xl font-bold"><NumberTicker value={job.progress || 0} suffix="%" /></p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-brand-2">Rendering</p>
              <h2 className="mt-1 font-display text-2xl font-semibold">{job.template === "long-film" ? "Your film is being produced" : job.model === "capcut-edit" ? (job.status === "queued" ? "Your order is in the studio queue" : "Our studio is editing your video") : "Your video is being generated"}</h2>
              {job.error && <p className="mt-2 font-mono text-xs text-zinc-300">{job.error}</p>}
              <p className="mt-2 max-w-md text-sm text-muted">
                {job.model === "capcut-edit"
                  ? "Studio edits usually take 10–30 minutes, longer when the queue is busy. You can close this page; the video will appear in My Projects."
                  : job.template === "long-film"
                  ? "Each scene takes 1–2 minutes (3 scenes at a time). Keep this page open; if you close it, the process resumes when you reopen it."
                  : "Usually 1–5 minutes. You can close this page; the video will appear in My Projects."}
              </p>
              <ol className="mt-5 flex flex-wrap gap-2">
                {STEPS.map((l, i) => (
                  <li key={l} className={cn("flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold",
                    i < step ? "border-brand/30 bg-brand/10 text-brand-2" : i === step ? "border-brand/50 bg-brand/20 text-white" : "border-white/[.06] text-zinc-500")}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", i < step ? "bg-brand-2" : i === step ? "animate-pulse bg-white" : "bg-zinc-600")} />{l}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}

      {job.template === "long-film" && <FilmScript id={job.id} />}

      <details className="panel group mt-6 p-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm text-muted">
          View the generated prompt <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
        </summary>
        <pre className="mt-3 whitespace-pre-wrap font-mono text-xs leading-relaxed text-zinc-400">{job.prompt}</pre>
      </details>
    </div>
  );
}
