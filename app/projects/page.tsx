import Link from "next/link";
import { listJobs } from "@/lib/db";
import { currentOwner, owns } from "@/lib/userkey";
import { TEMPLATES } from "@/lib/templates";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = { queued: "Queued", processing: "Generating…", completed: "Done", failed: "Failed" };

export default async function Projects() {
  const owner = currentOwner();
  const jobs = (await listJobs(5000)).filter((j) => owns(j, owner)).slice(0, 60);
  if (!owner) return (
    <div className="mx-auto mt-16 max-w-md rounded-3xl border border-dashed border-line p-10 text-center">
      <p className="text-4xl">🔑</p>
      <p className="mt-3 text-muted">Connect your Swdbot API key to see your projects.</p>
      <Link href="/kunci" className="mt-5 inline-block rounded-xl bg-brand px-4 py-2 font-semibold text-white">Connect API key</Link>
    </div>
  );
  const tpl = (slug: string) => TEMPLATES.find((t) => t.slug === slug);
  return (
    <div className="mt-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">My Projects</h1>
      {!jobs.length && (
        <div className="mt-8 rounded-3xl border border-dashed border-line p-12 text-center text-muted">
          No videos yet. <Link href="/" className="text-brand">Start with a template →</Link>
        </div>
      )}
      <div className="mt-6 grid auto-rows-[220px] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {jobs.map((j, i) => (
          <Link
            key={j.id}
            href={`/projects/${j.id}`}
            className={cn(
              "group relative overflow-hidden rounded-3xl border border-line bg-panel transition hover:border-brand/60",
              i % 7 === 0 && "sm:col-span-2 sm:row-span-2"
            )}
          >
            {j.status === "completed" && j.result_url ? (
              <video src={j.result_url} muted playsInline loop preload="metadata" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
            ) : (
              <div className="absolute inset-0 grid place-items-center text-5xl opacity-40">{j.template === "edit-slot" ? "✂️" : j.template === "edit-cut" ? "🗑️" : j.template === "long-film" ? "🎞️" : tpl(j.template)?.emoji || "🎬"}</div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4">
              <p className="font-semibold">{j.template === "edit-slot" ? "Slot Editing" : j.template === "edit-cut" ? "Cut & clean" : j.template === "long-film" ? (j.inputs?.tpl ? j.inputs.title || "Video" : `Long Film${j.inputs?.title ? ": " + j.inputs.title : ""}`) : tpl(j.template)?.name || j.template}</p>
              <p className="text-xs text-zinc-400">#{j.id} · {new Date(j.created_at).toLocaleDateString("ms-MY")}</p>
            </div>
            <span className={cn(
              "absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold",
              j.status === "completed" ? "bg-emerald-500/90 text-white" : j.status === "failed" ? "bg-red-500/90 text-white" : "bg-amber-400/90 text-black"
            )}>{LABEL[j.status] || j.status}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
