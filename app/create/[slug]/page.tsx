import { notFound } from "next/navigation";
import { loadLivePrices } from "@/lib/livePrices";
import { getTemplate } from "@/lib/templates";
import { allowedChoices } from "@/lib/models";
import CreateForm from "./CreateForm";
import { NO_SWD_VOICE } from "@/lib/refs";
import { CIN_DRAFT } from "@/lib/cinapi";

export const dynamic = "force-dynamic";

export default async function CreatePage({ params }: { params: { slug: string } }) {
  const t = getTemplate(params.slug);
  if (!t) notFound();
  // Hanya hantar data yang boleh diserialisasi ke client (bukan fungsi buildPrompt)
  const [models, prices] = await Promise.all([allowedChoices(), loadLivePrices().catch(() => null)]);
  // Drama (suara model video): Seedance 2.5 Draft jika kunci SWD Fix disambung, jika tidak model lalai template
  const draft = NO_SWD_VOICE.has(t.slug) && models.some((m) => m.id === CIN_DRAFT) ? CIN_DRAFT : null;
  const model = draft || (models.some((m) => m.id === t.defaults.model) ? t.defaults.model : models.find((m) => m.id !== CIN_DRAFT)?.id || models[0].id);
  // Rangka prompt dengan {{medan}} untuk arahan ChatGPT/Claude user
  const skeleton = t.slug === "prompt-sendiri" ? "" : t.buildPrompt(Object.fromEntries(t.fields.map((f) => [f.key, `{{${f.key}}}`])));
  const tpl = { slug: t.slug, name: t.name, emoji: t.emoji, tagline: t.tagline, defaults: { ...t.defaults, model }, durations: t.durations, fields: t.fields, skeleton };
  return <CreateForm tpl={tpl} models={models} prices={prices} />;
}
