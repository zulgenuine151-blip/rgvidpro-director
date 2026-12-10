import Link from "next/link";
import { FolderOpen, KeyRound, Plus, Film, Scissors, Trash2, Clapperboard } from "lucide-react";
import { listJobs } from "@/lib/db";
import { currentOwner, owns } from "@/lib/userkey";
import { TEMPLATES } from "@/lib/templates";
import { Badge } from "@/components/ui/badge";
import Icon3D from "@/components/Icon3D";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = { queued: "Queued", processing: "Rendering", completed: "Ready", failed: "Failed" };

export default async function Projects() {
  const owner = currentOwner();
  const jobs = (await listJobs(5000)).filter((j) => owns(j, owner)).slice(0, 60);
  if (!owner) return (
    <div className="panel mx-auto mt-16 max-w-md p-10 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-amber-400/30 bg-amber-400/10 text-amber-200"><KeyRound className="h-6 w-6" /></span>
      <p className="mt-4 text-muted">Connect your Swdbot API key to see your projects.</p>
      <Link href="/kunci" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 font-semibold text-white shadow-glow">Connect API key</Link>
    </div>
  );
  const tpl = (slug: string) => TEMPLATES.find((t) => t.slug === slug);
  const done = jobs.filter((j) => j.status === "completed").length;
  const running = jobs.filter((j) => j.status === "processing" || j.status === "queued").length;
  const name = (j: (typeof jobs)[number]) => j.template === "edit-slot" ? "Slot Editing" : j.template === "edit-cut" ? "Cut & clean"
    : j.template === "motion-transfer" ? `Motion Transfer · ${j.inputs?.title || ""}`
    : j.template === "long-film" ? (j.inputs?.tpl ? j.inputs.title || "Video" : `Long Film${j.inputs?.title ? ": " + j.inputs.title : ""}`) : tpl(j.template)?.name || j.template;
  const Icon = (j: (typeof jobs)[number]) => j.template === "edit-slot" ? Scissors : j.template === "edit-cut" ? Trash2 : j.template === "long-film" ? Film : Clapperboard;

  return (
    <div className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="page-eyebrow"><FolderOpen className="h-3.5 w-3.5" /> Library</span>
          <h1 className="page-title">My Projects</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-white/[.07] bg-panel/80 px-3 py-2 font-mono text-xs text-zinc-400"><b className="text-white">{done}</b> ready</span>
          {running > 0 && <span className="rounded-xl border border-brand/30 bg-brand/10 px-3 py-2 font-mono text-xs text-brand-2"><b>{running}</b> rendering</span>}
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-sm font-semibold text-white shadow-glow hover:bg-brand/90"><Plus className="h-4 w-4" /> New</Link>
        </div>
      </div>
      {!jobs.length && (
        <div className="panel mt-8 border-dashed p-12 text-center text-muted">
          No videos yet. <Link href="/" className="text-brand-2">Start with a template →</Link>
        </div>
      )}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {jobs.map((j) => {
          const I = Icon(j);
          return (
            <Link key={j.id} href={`/projects/${j.id}`}
              className="group overflow-hidden rounded-2xl border border-white/[.08] bg-panel shadow-card transition hover:-translate-y-0.5 hover:border-brand/40">
              <div className="relative aspect-video overflow-hidden bg-black">
                {j.status === "completed" && j.result_url ? (
                  <video src={j.result_url} muted playsInline loop preload="metadata" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                ) : (
                  <div className="absolute inset-0 grid place-items-center bg-dots">
                    <Icon3D slug={j.inputs?.tpl || j.template} emoji={tpl(j.template)?.emoji || "🎬"} className="h-16 w-16 text-4xl opacity-90" />
                  </div>
                )}
                {(j.status === "processing" || j.status === "queued") && (
                  <div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-white/10"><span className="block h-full w-1/2 animate-scan bg-gradient-to-r from-transparent via-brand-2 to-transparent" /></div>
                )}
                <Badge variant={j.status === "completed" ? "success" : j.status === "failed" ? "danger" : "default"} className="absolute right-3 top-3 backdrop-blur">
                  {LABEL[j.status] || j.status}
                </Badge>
              </div>
              <div className="flex items-center gap-3 p-3.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[.07] bg-white/[.03] text-brand-2"><I className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm font-semibold")}>{name(j)}</p>
                  <p className="font-mono text-[11px] text-zinc-500">#{j.id} · {new Date(j.created_at).toLocaleDateString("ms-MY")}{j.credits != null ? ` · ${Number(j.credits.toFixed(2))} cr` : ""}</p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
