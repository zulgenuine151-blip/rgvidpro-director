import { listJobs } from "@/lib/db";
import { currentOwner, owns } from "@/lib/userkey";
import { TEMPLATES } from "@/lib/templates";
import EditSlot from "@/components/EditSlot";
import GradientText from "@/components/magic/GradientText";

export const dynamic = "force-dynamic";

export default async function EditPage({ searchParams }: { searchParams: { job?: string } }) {
  const owner = currentOwner();
  const jobs = (await listJobs(5000)).filter((j) => owns(j, owner) && j.status === "completed" && j.result_url).slice(0, 100);
  const projects = jobs.map((j) => ({
    id: j.id, model: j.model,
    label: j.template === "edit-slot" ? `✂️ Video diedit (dari ${j.inputs?.source})` : `${TEMPLATES.find((t) => t.slug === j.template)?.name || j.template}`,
  }));
  const initial = searchParams.job && /^\d+$/.test(searchParams.job) ? searchParams.job : undefined;
  return (
    <>
      <section className="pb-8 pt-12 text-center">
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">✂️ Slot <GradientText>Editing</GradientText></h1>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          Ada bahagian yang tak kena? Betulkan bahagian itu sahaja (maks 15 saat setiap kali). Anda bayar kredit untuk bahagian itu, bukan seluruh video.
        </p>
      </section>
      {!owner && (
        <a href="/kunci" className="mx-auto mb-4 block max-w-3xl rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3 text-center text-sm font-semibold text-amber-200">
          🔑 Sambung kunci API Swdbot anda dahulu. Edit akan menggunakan kredit akaun anda sendiri →
        </a>
      )}
      <EditSlot projects={projects} initial={initial} />
    </>
  );
}
