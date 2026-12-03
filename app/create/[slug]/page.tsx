import { notFound } from "next/navigation";
import { getTemplate } from "@/lib/templates";
import { allowedChoices } from "@/lib/models";
import CreateForm from "./CreateForm";

export const dynamic = "force-dynamic";

export default async function CreatePage({ params }: { params: { slug: string } }) {
  const t = getTemplate(params.slug);
  if (!t) notFound();
  // Hanya hantar data yang boleh diserialisasi ke client (bukan fungsi buildPrompt)
  const models = await allowedChoices();
  const model = models.some((m) => m.id === t.defaults.model) ? t.defaults.model : models[0].id;
  // Rangka prompt dengan {{medan}} untuk arahan ChatGPT/Claude user
  const skeleton = t.slug === "prompt-sendiri" ? "" : t.buildPrompt(Object.fromEntries(t.fields.map((f) => [f.key, `{{${f.key}}}`])));
  const tpl = { slug: t.slug, name: t.name, emoji: t.emoji, tagline: t.tagline, defaults: { ...t.defaults, model }, fields: t.fields, skeleton };
  return <CreateForm tpl={tpl} models={models} />;
}
