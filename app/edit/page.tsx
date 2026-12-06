import { listJobs } from "@/lib/db";
import { modelLabel } from "@/lib/brand";
import { currentOwner, owns } from "@/lib/userkey";
import { TEMPLATES } from "@/lib/templates";
import EditSlot from "@/components/EditSlot";
import CutShots from "@/components/CutShots";
import GradientText from "@/components/magic/GradientText";
import { Scissors, Wand2, Trash2, KeyRound } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function EditPage({ searchParams }: { searchParams: { job?: string; mode?: string } }) {
  const owner = currentOwner();
  const jobs = (await listJobs(5000)).filter((j) => owns(j, owner) && j.status === "completed" && j.result_url).slice(0, 100);
  const projects = jobs.map((j) => ({
    id: j.id, model: modelLabel(j.model),
    label: j.template === "edit-slot" ? `✂️ Edited video (from ${j.inputs?.source})`
      : j.template === "edit-cut" ? `🗑️ Cut video (from ${j.inputs?.source})`
      : j.template === "long-film" ? `🎞️ ${j.inputs?.title || "Long film"}`
      : `${TEMPLATES.find((t) => t.slug === j.template)?.name || j.template}`,
  }));
  const initial = searchParams.job && /^\d+$/.test(searchParams.job) ? searchParams.job : undefined;
  const cut = searchParams.mode === "cut";
  const tab = (on: boolean) => `inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${on ? "bg-white/10 text-white shadow-inner" : "text-zinc-400 hover:text-white"}`;
  return (
    <>
      <section className="relative pb-8 pt-12">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-grid [mask-image:radial-gradient(ellipse_at_top_left,black_10%,transparent_60%)]" />
        <span className="page-eyebrow"><Scissors className="h-3.5 w-3.5" /> Post-production</span>
        <h1 className="page-title">Slot <GradientText>Editing</GradientText></h1>
        <div className="mt-5 inline-flex flex-wrap rounded-xl border border-white/10 bg-white/[.04] p-1">
          <a href={`/edit${initial ? `?job=${initial}` : ""}`} className={tab(!cut)}><Wand2 className="h-4 w-4" /> Fix a part (AI)</a>
          <a href={`/edit?mode=cut${initial ? `&job=${initial}` : ""}`} className={tab(cut)}><Trash2 className="h-4 w-4" /> Remove / mute shots (free)</a>
        </div>
        <p className="mt-3 max-w-xl text-muted">
          {cut
            ? "Voice playing but no lips moving, or the voice sounds doubled? Remove that shot or mute its voice, then save a new video."
            : "Part of your video isn't right? Pick the part, then ✨ Smart Edit it by writing what to change (4–30 s each time), or regenerate it (max 15 s). You only pay for that part, not the whole video."}
        </p>
      </section>
      {!owner && (
        <a href="/kunci" className="mb-4 flex max-w-3xl items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm font-semibold text-amber-200">
          <KeyRound className="h-4 w-4" /> Connect your Swdbot API key first. Edits use your own account's credits →
        </a>
      )}
      {cut ? <CutShots projects={projects} initial={initial} /> : <EditSlot projects={projects} initial={initial} />}
    </>
  );
}
