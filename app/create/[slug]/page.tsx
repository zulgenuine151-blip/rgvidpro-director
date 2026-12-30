import { notFound } from "next/navigation";
import { loadLivePrices } from "@/lib/livePrices";
import { getTemplate } from "@/lib/templates";
import { allowedChoices, resolveModel, isUgcTemplate, UGC_ONLY, UGC_DEFAULT } from "@/lib/models";
import CreateForm from "./CreateForm";
import TeaserForm from "@/components/TeaserForm";
import TeaserModes from "@/components/TeaserModes";
import { PRO_TEMPLATES, PRO_PRICE, PRO_GENRES } from "@/lib/capcutTemplates";
import { isTeaser, TEASER_STYLES, TEASER_DURATIONS } from "@/lib/teaserStyles";

export const dynamic = "force-dynamic";

export default async function CreatePage({ params, searchParams }: { params: { slug: string }; searchParams?: { mode?: string } }) {
  const t = getTemplate(params.slug);
  if (!t) notFound();
  // Teaser filem: dibina daripada video pengguna sendiri (+ hingga 2 gambar pilihan), bukan footage AI
  if (isTeaser(t.slug)) {
    const styles = TEASER_STYLES.map((s) => ({ slug: s.slug, name: s.name, emoji: s.emoji, tagline: s.tagline, lines: s.lines, release: s.release }));
    const templates = PRO_TEMPLATES.map(({ favFromEnd, ...p }) => p);
    return <TeaserModes mode={searchParams?.mode === "pro" ? "pro" : "auto"} pro={templates} genres={PRO_GENRES.map((g) => ({ ...g }))} price={PRO_PRICE}>
      <TeaserForm initial={t.slug === "film-teaser" ? "teaser-mystery" : t.slug} styles={styles} durations={TEASER_DURATIONS} />
    </TeaserModes>;
  }
  // Hanya hantar data yang boleh diserialisasi ke client (bukan fungsi buildPrompt)
  const [all, prices] = await Promise.all([allowedChoices(), loadLivePrices().catch(() => null)]);
  // Muse 2.0 untuk semua template (31 Dis 2026); template UGC pilih Muse 2.0 secara lalai
  const ugc = isUgcTemplate(t);
  const models = all.filter((m) => ugc || !UGC_ONLY.has(m.id));
  // Semua template: HappyWan (Swdbot) sebagai model lalai; model lain masih boleh dipilih
  const model = (ugc && models.find((m) => m.id === UGC_DEFAULT)?.id) || resolveModel(t.defaults.model, models) || models[0].id;
  // Rangka prompt dengan {{medan}} untuk arahan ChatGPT/Claude user
  const skeleton = t.slug === "prompt-sendiri" ? "" : t.buildPrompt(Object.fromEntries(t.fields.map((f) => [f.key, `{{${f.key}}}`])));
  const tpl = { slug: t.slug, name: t.name, emoji: t.emoji, tagline: t.tagline, defaults: { ...t.defaults, model }, durations: t.durations, fields: t.fields, skeleton };
  return <CreateForm tpl={tpl} models={models} prices={prices} />;
}
