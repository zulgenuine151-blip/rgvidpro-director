import { notFound } from "next/navigation";
import { loadLivePrices } from "@/lib/livePrices";
import { getTemplate } from "@/lib/templates";
import { allowedChoices, resolveModel } from "@/lib/models";
import CreateForm from "./CreateForm";

export const dynamic = "force-dynamic";

export default async function CreatePage({ params }: { params: { slug: string } }) {
  const t = getTemplate(params.slug);
  if (!t) notFound();
  // Hanya hantar data yang boleh diserialisasi ke client (bukan fungsi buildPrompt)
  const [models, prices] = await Promise.all([allowedChoices(), loadLivePrices().catch(() => null)]);
  // Semua template: HappyWan (Swdbot) sebagai model lalai; model lain masih boleh dipilih
  const model = resolveModel(t.defaults.model, models) || models[0].id;
  // Rangka prompt dengan {{medan}} untuk arahan ChatGPT/Claude user
  const skeleton = t.slug === "prompt-sendiri" ? "" : t.buildPrompt(Object.fromEntries(t.fields.map((f) => [f.key, `{{${f.key}}}`])));
  const tpl = { slug: t.slug, name: t.name, emoji: t.emoji, tagline: t.tagline, defaults: { ...t.defaults, model }, durations: t.durations, fields: t.fields, skeleton };
  return <CreateForm tpl={tpl} models={models} prices={prices} />;
}
