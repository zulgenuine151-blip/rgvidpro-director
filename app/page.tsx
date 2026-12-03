import Link from "next/link";
import { TEMPLATES } from "@/lib/templates";
import PromptBox from "@/components/PromptBox";
import SampleVideo from "@/components/SampleVideo";
import GradientText from "@/components/magic/GradientText";
import { userKey } from "@/lib/userkey";

export default function Home({ searchParams }: { searchParams: { tab?: string } }) {
  const tab = searchParams.tab === "templat" ? "templat" : "agen";
  return (
    <>
      <section className="relative -mx-5 px-5 pb-10 pt-16 text-center">
        <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-[420px] max-w-4xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,.09),transparent_65%)]" />
        <div className="relative">
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl [text-wrap:balance]">
            What <GradientText>video</GradientText> shall we make today?
          </h1>

          <div className="mx-auto mt-6 inline-flex rounded-full border border-white/10 bg-white/[.04] p-1 text-sm">
            {[["agen", "✦ Agent"], ["templat", "▦ Templates"]].map(([k, l]) => (
              <Link key={k} href={k === "agen" ? "/" : "/?tab=templat"} scroll={false}
                className={`rounded-full px-4 py-1.5 font-semibold transition ${tab === k ? "bg-white/10 text-white shadow-inner" : "text-zinc-400 hover:text-white"}`}>{l}</Link>
            ))}
          </div>

          {tab === "agen" ? (
            <div className="mt-6">
              {!userKey() && (
                <Link href="/kunci" className="mx-auto mb-4 flex w-fit items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/20">
                  🔑 Connect your Swdbot API key to start generating (uses your own credits) →
                </Link>
              )}
              <PromptBox />
              <Link href="/sambung" className="mx-auto mt-6 inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[.03] px-4 py-2 text-xs text-zinc-400 transition hover:border-brand/40 hover:text-white">
                Use RG Vid Pro directly inside your AI account
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-semibold text-zinc-200">Claude · ChatGPT · MCP</span>
              </Link>
            </div>
          ) : (
            <p className="mx-auto mt-6 max-w-lg text-muted">Pick a template, fill in a few details and hit Generate. The prompt is built automatically.</p>
          )}
        </div>
      </section>

      {tab === "agen" ? (
        <section className="mt-4">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="font-display text-xl font-bold">Direct Your Video</h2>
            <Link href="/?tab=templat" scroll={false} className="text-sm text-zinc-400 hover:text-white">All templates →</Link>
          </div>
          <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-4 [scrollbar-width:thin]">
            {TEMPLATES.map((t) => (
              <Link key={t.slug} href={`/create/${t.slug}`}
                className="group relative aspect-[4/3] w-48 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-lg transition hover:-translate-y-1 hover:border-brand/60 sm:w-56">
                <SampleVideo slug={t.slug} emoji={t.emoji} />
                <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-3 pb-2.5 pt-8 text-left text-sm font-semibold">
                  <span>{t.emoji}</span><span className="truncate">{t.name}</span>
                </div>
                {t.badge && <span className="absolute left-2 top-2 rounded-md bg-lime-300 px-1.5 py-0.5 text-[10px] font-bold text-black">{t.badge}</span>}
              </Link>
            ))}
          </div>

          <Link href="/filem" className="group mt-8 flex flex-col items-start gap-4 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r from-brand-3/10 via-white/[.02] to-brand/10 p-6 transition hover:border-brand/50 sm:flex-row sm:items-center">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/5 text-3xl">🎞️</span>
            <div className="flex-1">
              <h2 className="font-display text-xl font-bold">Long Film (1–5 minutes)</h2>
              <p className="mt-1 text-sm text-muted">Write your story — we split it into connected scenes, lock each character's look, generate every scene and stitch them into one full film.</p>
            </div>
            <span className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold transition group-hover:bg-brand">Make a film →</span>
          </Link>

          <Link href="/edit" className="group mt-4 flex flex-col items-start gap-4 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r from-brand/10 via-white/[.02] to-brand-3/10 p-6 transition hover:border-brand/50 sm:flex-row sm:items-center">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/5 text-3xl">✂️</span>
            <div className="flex-1">
              <h2 className="font-display text-xl font-bold">Slot Editing</h2>
              <p className="mt-1 text-sm text-muted">Video done but one part isn't right? Upload it again, mark the wrong seconds (e.g. 10–15 s) and say what to change — person, product or background. We regenerate just that part with the cheapest model.</p>
            </div>
            <span className="rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold transition group-hover:bg-brand">Fix a video →</span>
          </Link>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TEMPLATES.map((t) => (
            <Link key={t.slug} href={`/create/${t.slug}`} className="group relative block overflow-hidden rounded-3xl border border-white/10 bg-panel transition hover:border-brand/60">
              <div className="relative aspect-video">
                <SampleVideo slug={t.slug} emoji={t.emoji} />
                {t.badge && <span className="absolute left-3 top-3 rounded-md bg-lime-300 px-1.5 py-0.5 text-[10px] font-bold text-black">{t.badge}</span>}
              </div>
              <div className="p-4">
                <h3 className="font-display text-lg font-bold">{t.emoji} {t.name}</h3>
                <p className="mt-1 text-sm text-muted">{t.tagline}</p>
                <p className="mt-3 text-xs text-zinc-500">{t.defaults.aspect} · {t.defaults.duration}s <span className="float-right text-brand opacity-0 transition group-hover:opacity-100">Make →</span></p>
              </div>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}
