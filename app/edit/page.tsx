import { listJobs } from "@/lib/db";
import { currentOwner, owns } from "@/lib/userkey";
import { TEMPLATES } from "@/lib/templates";
import EditSlot from "@/components/EditSlot";
import CutShots from "@/components/CutShots";
import GradientText from "@/components/magic/GradientText";

export const dynamic = "force-dynamic";

export default async function EditPage({ searchParams }: { searchParams: { job?: string; mode?: string } }) {
  const owner = currentOwner();
  const jobs = (await listJobs(5000)).filter((j) => owns(j, owner) && j.status === "completed" && j.result_url).slice(0, 100);
  const projects = jobs.map((j) => ({
    id: j.id, model: j.model,
    label: j.template === "edit-slot" ? `✂️ Edited video (from ${j.inputs?.source})`
      : j.template === "edit-cut" ? `🗑️ Cut video (from ${j.inputs?.source})`
      : j.template === "long-film" ? `🎞️ ${j.inputs?.title || "Long film"}`
      : `${TEMPLATES.find((t) => t.slug === j.template)?.name || j.template}`,
  }));
  const initial = searchParams.job && /^\d+$/.test(searchParams.job) ? searchParams.job : undefined;
  const cut = searchParams.mode === "cut";
  const tab = (on: boolean) => `rounded-full px-4 py-2 text-sm font-semibold ring-1 ${on ? "bg-brand text-white ring-brand" : "ring-white/15 text-zinc-300 hover:text-white"}`;
  return (
    <>
      <section className="pb-8 pt-12 text-center">
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">✂️ <GradientText>Editing</GradientText></h1>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <a href={`/edit${initial ? `?job=${initial}` : ""}`} className={tab(!cut)}>🎨 Fix a part (AI)</a>
          <a href={`/edit?mode=cut${initial ? `&job=${initial}` : ""}`} className={tab(cut)}>🗑️ Remove / mute shots (free)</a>
        </div>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          {cut
            ? "Voice playing but no lips moving, or the voice sounds doubled? Remove that shot or mute its voice, then save a new video."
            : "Part of your video isn't right? Fix just that part (max 15 seconds each time). You only pay credits for that part, not the whole video."}
        </p>
      </section>
      {!owner && (
        <a href="/kunci" className="mx-auto mb-4 block max-w-3xl rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-center text-sm font-semibold text-amber-200">
          🔑 Connect your Swdbot API key first. Edits use your own account's credits →
        </a>
      )}
      {cut ? <CutShots projects={projects} initial={initial} /> : <EditSlot projects={projects} initial={initial} />}
    </>
  );
}
