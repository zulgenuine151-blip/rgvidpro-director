"use client";
import { useEffect, useState } from "react";
import { fmtRM, voiceRM, usdToRM } from "@/lib/voicePrice";
import Link from "next/link";
import NumberTicker from "@/components/magic/NumberTicker";
import RetroGrid from "@/components/magic/RetroGrid";
import FilmScript from "@/components/FilmScript";

export default function JobPage({ params }: { params: { id: string } }) {
  const [job, setJob] = useState<any>(null);
  const [round, setRound] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [lipEst, setLipEst] = useState<{ scenes?: number; usd?: number | null; error?: string } | null>(null);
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

  if (!job) return <div className="py-32 text-center text-muted">Loading…</div>;
  if (!job.status) return (
    <div className="py-32 text-center text-muted">
      Project not found, or it was generated with a different API key. <Link href="/kunci" className="text-brand">Check API key →</Link>
    </div>
  );
  const vertical = job.aspect === "9:16";

  return (
    <div className="mx-auto mt-8 max-w-4xl">
      <Link href="/projects" className="text-sm text-muted hover:text-white">← My Projects</Link>

      {job.status === "completed" && job.result_url ? (
        <div className="mt-6 grid items-start gap-6 md:grid-cols-[1fr_260px]">
          <div className="relative overflow-hidden rounded-3xl border border-line bg-black shadow-[0_30px_80px_-30px_rgba(139,92,246,.5)]">
            <video className={vertical ? "mx-auto max-h-[75vh]" : "w-full"} src={job.result_url} controls autoPlay loop playsInline />
          </div>
          <div className="glass space-y-3 rounded-3xl p-5">
            <p className="font-display text-lg font-bold">✨ Video ready!</p>
            {job.provider_job_id || job.template === "long-film" ? (
              <p className="rounded-xl border border-white/10 px-3 py-2 text-xs text-zinc-300">
                💳 Swdbot credits used: {job.credits != null ? <b className="text-white">{Number(job.credits.toFixed(2))}</b> : <span className="text-zinc-400">being settled by Swdbot…</span>}
              </p>
            ) : null}
            <a className="block rounded-xl bg-gradient-to-r from-brand to-brand-2 px-4 py-3 text-center font-bold text-white" href={job.result_url} target="_blank" rel="noreferrer" download>⬇️ Download</a>
            <Link className="btn-ghost w-full" href={`/edit?job=${job.id}`}>✂️ Fix one part</Link>
            <Link className="btn-ghost w-full" href={`/edit?mode=cut&job=${job.id}`}>🗑️ Remove / mute shots</Link>
            {job.template === "long-film" && (lipEst?.scenes ? (
              <div className="space-y-2 rounded-xl border border-white/10 p-3 text-xs text-zinc-300">
                <p>Re-sync the lips of {lipEst.scenes} scene(s) to the RG Voice dialogue with RG Voice video lip sync. Estimated cost: <b>{lipEst.usd != null ? `≈${fmtRM(usdToRM(lipEst.usd))}` : "shown in your RG Voice account"}</b> from your RG Voice balance (refunded if it fails).</p>
                <button onClick={lipStart} disabled={retrying} className="w-full rounded-lg bg-brand px-3 py-2 font-semibold text-white">{retrying ? "Starting…" : "Confirm lip-sync"}</button>
              </div>
            ) : (
              <>
                <button onClick={lipCheck} disabled={retrying} className="btn-ghost w-full">{retrying ? "Checking…" : "👄 Lip-sync to dialogue"}</button>
                {lipEst?.error && <p className="text-xs text-red-300">{lipEst.error}</p>}
              </>
            ))}
            {job.template === "long-film" && /failed/i.test(job.error || "") && (
              <button onClick={retry} disabled={retrying} className="btn-ghost w-full">{retrying ? "Starting…" : "🔁 Retry failed scenes"}</button>
            )}
            {job.template !== "edit-slot" && job.template !== "edit-cut" && <Link className="btn-ghost w-full" href={job.template === "long-film" ? (job.inputs?.tpl ? `/create/${job.inputs.tpl}` : "/filem") : `/create/${job.template}`}>Make another</Link>}
            {job.error && <p className="text-xs text-amber-300">{job.error}</p>}
          </div>
        </div>
      ) : job.status === "failed" ? (
        <div className="mt-6 rounded-3xl border border-red-500/30 bg-red-500/5 p-10 text-center">
          <p className="text-4xl">😕</p>
          <p className="mt-3 font-semibold text-red-300">Failed: {job.error || "unknown error"}</p>
          <Link href={job.template === "edit-slot" ? "/edit" : job.template === "edit-cut" ? "/edit?mode=cut" : job.template === "long-film" ? (job.inputs?.tpl ? `/create/${job.inputs.tpl}` : "/filem") : `/create/${job.template}`} className="btn-ghost mt-6">Try again</Link>
        </div>
      ) : (
        <div className="relative mt-6 overflow-hidden rounded-3xl border border-line bg-panel px-6 py-20 text-center">
          <RetroGrid />
          <div className="relative">
            <div className="mx-auto h-16 w-16 animate-spin rounded-full border-4 border-white/10 border-t-brand" />
            <p className="mt-6 font-display text-5xl font-extrabold"><NumberTicker value={job.progress || 0} suffix="%" /></p>
            <h2 className="mt-2 text-lg font-semibold">{job.template === "long-film" ? "Film is being generated…" : "Video is being generated…"}</h2>
            {job.template === "long-film" ? (
              <>
                {job.error && <p className="mx-auto mt-2 max-w-md text-sm font-semibold text-white">{job.error}</p>}
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">Each scene takes 1–2 minutes (3 scenes at a time). Keep this page open; if you close it, the process resumes when you reopen it.</p>
              </>
            ) : (
              <p className="mx-auto mt-2 max-w-md text-sm text-muted">Usually 1–5 minutes. You can close this page; the video will appear in My Projects.</p>
            )}
            <div className="mx-auto mt-6 h-2 max-w-sm overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-2 transition-all duration-700" style={{ width: `${job.progress || 3}%` }} />
            </div>
          </div>
        </div>
      )}

      {job.template === "long-film" && <FilmScript id={job.id} />}

      <details className="mt-6 rounded-2xl border border-line bg-panel/60 p-4">
        <summary className="cursor-pointer text-sm text-muted">View the generated prompt</summary>
        <pre className="mt-3 whitespace-pre-wrap text-sm text-zinc-400">{job.prompt}</pre>
      </details>
    </div>
  );
}
