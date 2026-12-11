import Link from "next/link";
import { ArrowRight, Film, Scissors, LayoutGrid, Sparkles, Clapperboard, Wand2, KeyRound, Move3d } from "lucide-react";
import { TEMPLATES, ORIGINAL_TEMPLATES } from "@/lib/templates";
import { AD_GROUPS } from "@/lib/adTemplates";
import { TEASER_GROUP } from "@/lib/teaserStyles";
import { MOTION_TEMPLATES, MOTION_GROUP, RECREATE_GROUP, RECREATE_TAGS, type MotionTemplate } from "@/lib/motionTemplates";
import PromptBox from "@/components/PromptBox";
import SampleVideo from "@/components/SampleVideo";
import Icon3D from "@/components/Icon3D";
import GradientText from "@/components/magic/GradientText";
import Spotlight from "@/components/aceternity/Spotlight";
import HoverGrid from "@/components/aceternity/HoverGrid";
import { Badge } from "@/components/ui/badge";
import { userKey } from "@/lib/userkey";
import { cn } from "@/lib/cn";

type Tpl = (typeof TEMPLATES)[number];

// Kad template Sawaddi Motion Transfer → halaman /motion
function MotionCard({ t }: { t: MotionTemplate }) {
  return (
    <Link href={`/motion?t=${t.slug}`}
      className="group relative block h-full overflow-hidden rounded-2xl border border-white/[.08] bg-panel shadow-card transition duration-300 hover:border-brand/40">
      <div className={cn("relative overflow-hidden", t.clip ? "aspect-[3/4]" : "aspect-video")}>
        <SampleVideo slug={t.slug} emoji={t.emoji} cover={t.cover} video />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        <Badge variant="new" className="absolute left-3 top-3">{t.clip ? "Recreate" : t.mode === "style" ? "Style" : "Video → Video"}</Badge>
        <div className="absolute inset-x-0 bottom-0 p-3.5">
          <p className="flex items-center gap-2 font-display text-[15px] font-semibold text-white"><span>{t.emoji}</span><span className="truncate">{t.name}</span></p>
        </div>
      </div>
      <div className="flex items-center gap-3 p-4">
        <p className="line-clamp-2 flex-1 text-sm text-muted">{t.tagline}</p>
        <ArrowRight className="h-4 w-4 -translate-x-1 text-brand-2 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
      </div>
    </Link>
  );
}

function TemplateCard({ t, compact }: { t: Tpl; compact?: boolean }) {
  const maxDur = t.durations ? Math.max(...t.durations) : 60;
  return (
    <Link href={`/create/${t.slug}`}
      className={cn("group relative block h-full overflow-hidden rounded-2xl border border-white/[.08] bg-panel shadow-card transition duration-300 hover:border-brand/40",
        compact && "w-52 shrink-0 snap-start sm:w-60")}>
      <div className={cn("relative overflow-hidden", compact ? "aspect-[4/3]" : "aspect-video")}>
        <SampleVideo slug={t.slug} emoji={t.emoji} cover={t.cover} video={!!t.cover} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        {t.badge && <Badge variant="new" className="absolute left-3 top-3">{t.badge}</Badge>}
        <span className="absolute right-3 top-3 rounded-md border border-white/10 bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 backdrop-blur">
          {t.defaults.aspect}
        </span>
        <div className="absolute inset-x-0 bottom-0 p-3.5">
          <p className="flex items-center gap-2 font-display text-[15px] font-semibold text-white">
            <Icon3D slug={t.slug} emoji={t.emoji} className="h-6 w-6 text-base" /><span className="truncate">{t.name}</span>
          </p>
          {compact && <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-400">{t.tagline}</p>}
        </div>
      </div>
      {!compact && (
        <div className="flex items-center gap-3 p-4">
          <p className="line-clamp-2 flex-1 text-sm text-muted">{t.tagline}</p>
          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">≤ {maxDur >= 60 ? `${maxDur / 60} min` : `${maxDur}s`}</span>
          <ArrowRight className="h-4 w-4 -translate-x-1 text-brand-2 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
        </div>
      )}
    </Link>
  );
}

const GROUP_INFO: Record<string, string> = {
  "Viral Hooks": "Scroll-stopping openers, POVs and viral trends",
  "UGC Creators": "Real-looking creators present and review your product",
  "Product Commercials": "Cinematic, studio-grade spots for your hero product",
  "Apps & Software": "Show off your app or website on real screens",
  "Fashion": "Try-ons, catalogue clips and spins for clothing & accessories",
  "Animation & 3D": "Clay, pixel, comic and miniature worlds starring your product",
  "Posters & Promos": "Sale posters and social proof, brought to life",
  "Photo to Clip": "One photo in, a clean short clip out",
};

const TOOLS = [
  { href: "/filem", icon: Film, title: "Long Film", tag: "1–5 minutes", text: "Write a story — it becomes a storyboard of connected scenes with locked characters, dialogue, voice and one stitched film." },
  { href: "/?tab=templat", icon: LayoutGrid, title: "Templates", tag: `${TEMPLATES.length} formats`, text: "Ads, UGC, teasers, music videos and more. Fill a short form, the director writes the prompt." },
  { href: "/motion", icon: Move3d, title: "Motion Transfer", tag: "Video → video", text: "Upload your own clip — keep every move and camera angle, then recast the characters, swap a person or product, or redraw it in a new style." },
  { href: "/edit", icon: Scissors, title: "Slot Editing", tag: "Fix one part", text: "Mark the wrong seconds of a finished video and regenerate just that slot with the cheapest model." },
];

export default function Home({ searchParams }: { searchParams: { tab?: string } }) {
  const tab = searchParams.tab === "templat" ? "templat" : "agen";
  const hasKey = !!userKey();
  return (
    <>
      <section className="relative -mx-5 overflow-hidden px-5 pb-12 pt-14 text-center sm:-mx-8 sm:px-8 sm:pt-20">
        <Spotlight className="-top-40 left-0 md:-top-20 md:left-40" />
        <div className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
        <div className="relative animate-fade-up">
          <span className="page-eyebrow"><Clapperboard className="h-3.5 w-3.5" /> AI Film Production Studio</span>
          <h1 className="mx-auto mt-3 max-w-3xl font-display text-4xl font-bold tracking-tight sm:text-6xl [text-wrap:balance]">
            Direct cinematic <GradientText>AI videos</GradientText> — no prompts needed
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] text-muted">
            Describe it, pick a template or write a full story. SWD Vid Pro plans the shots, locks your characters, voices the dialogue and delivers the finished cut.
          </p>

          <div className="mx-auto mt-7 inline-flex rounded-xl border border-white/10 bg-white/[.04] p-1 text-sm backdrop-blur">
            {[["agen", "Agent", Sparkles], ["templat", "Templates", LayoutGrid]].map(([k, l, Icon]: any) => (
              <Link key={k} href={k === "agen" ? "/" : "/?tab=templat"} scroll={false}
                className={cn("inline-flex items-center gap-2 rounded-lg px-4 py-2 font-semibold transition",
                  tab === k ? "bg-white/10 text-white shadow-inner" : "text-zinc-400 hover:text-white")}>
                <Icon className="h-4 w-4" />{l}
              </Link>
            ))}
          </div>

          {tab === "agen" ? (
            <div className="mt-7">
              {!hasKey && (
                <Link href="/kunci" className="mx-auto mb-4 flex w-fit items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/20">
                  <KeyRound className="h-3.5 w-3.5" /> Connect your Swdbot API key to start generating (uses your own credits) →
                </Link>
              )}
              <PromptBox />
              <Link href="/sambung" className="mx-auto mt-6 inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[.03] px-4 py-2 text-xs text-zinc-400 transition hover:border-brand/40 hover:text-white">
                <Wand2 className="h-3.5 w-3.5 text-brand-2" /> Use SWD Vid Pro directly inside your AI account
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-semibold text-zinc-200">Claude · ChatGPT · MCP</span>
              </Link>
            </div>
          ) : (
            <p className="mx-auto mt-6 max-w-lg text-muted">Pick a template, fill in a few details and hit Generate. The prompt is built automatically.</p>
          )}
        </div>
      </section>

      {tab === "agen" ? (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {TOOLS.map(({ href, icon: Icon, title, tag, text }) => (
              <Link key={title} href={href} scroll={false}
                className="group relative overflow-hidden rounded-2xl border border-white/[.08] bg-panel/80 p-5 shadow-card transition hover:-translate-y-0.5 hover:border-brand/40">
                <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-brand/20 opacity-0 blur-3xl transition group-hover:opacity-100" />
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-xl border border-brand/30 bg-brand/10 text-brand-2"><Icon className="h-5 w-5" /></span>
                  <Badge variant="secondary">{tag}</Badge>
                </div>
                <h2 className="mt-4 font-display text-lg font-semibold">{title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-2">
                  Open <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </section>

          <section className="mt-12">
            <div className="mb-4 flex items-end justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-zinc-500">Formats</p>
                <h2 className="font-display text-2xl font-semibold">Direct your video</h2>
              </div>
              <Link href="/?tab=templat" scroll={false} className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white">All templates <ArrowRight className="h-4 w-4" /></Link>
            </div>
            <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-4 sm:-mx-8 sm:px-8">
              {ORIGINAL_TEMPLATES.map((t) => <TemplateCard key={t.slug} t={t} compact />)}
            </div>
          </section>
        </>
      ) : (
        <div className="space-y-12">
          <section>
            <h2 className="mb-1 font-display text-xl font-semibold">Director formats</h2>
            <p className="mb-4 text-sm text-zinc-500">Our core templates — films, ads, music videos and more</p>
            <HoverGrid className="-mx-1.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" items={ORIGINAL_TEMPLATES.map((t) => <TemplateCard key={t.slug} t={t} />)} />
          </section>
          <section id="teaser-styles">
            <h2 className="mb-1 font-display text-xl font-semibold">🎬 {TEASER_GROUP}</h2>
            <p className="mb-4 text-sm text-zinc-500">Turn your own video into a film teaser — upload your footage (and up to 2 images if you like), we cut it to the beat and add animated title cards, a cinematic colour grade and trailer sound design.</p>
            <HoverGrid className="-mx-1.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" items={TEMPLATES.filter((t) => t.group === TEASER_GROUP).map((t) => <TemplateCard key={t.slug} t={t} />)} />
          </section>
          <section id="sawaddi-motion-transfer">
            <h2 className="mb-1 font-display text-xl font-semibold">{MOTION_GROUP}</h2>
            <p className="mb-4 text-sm text-zinc-500">Upload your own video — keep every move and camera angle, then recast the characters, swap a person or product, or redraw it in a new style</p>
            <HoverGrid className="-mx-1.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" items={MOTION_TEMPLATES.filter((t) => !t.clip).map((t) => <MotionCard key={t.slug} t={t} />)} />
          </section>
          <section id="recreate-this">
            <h2 className="mb-1 font-display text-xl font-semibold">{RECREATE_GROUP}</h2>
            <p className="mb-4 text-sm text-zinc-500">Ready-made motion clips — pick one, add a photo of your character (or product), and recreate it. No video needed.</p>
            {RECREATE_TAGS.map((tag) => {
              const list = MOTION_TEMPLATES.filter((t) => t.clip && t.tag === tag);
              return list.length ? (
                <div key={tag} className="mb-6">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-[.2em] text-zinc-500">{tag}</p>
                  <HoverGrid className="-mx-1.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" items={list.map((t) => <MotionCard key={t.slug} t={t} />)} />
                </div>
              ) : null;
            })}
          </section>
          {AD_GROUPS.map((g) => {
            const list = TEMPLATES.filter((t) => t.group === g);
            return list.length ? (
              <section key={g} id={g.toLowerCase().replace(/[^a-z0-9]+/g, "-")}>
                <h2 className="mb-1 font-display text-xl font-semibold">{g}</h2>
                <p className="mb-4 text-sm text-zinc-500">{GROUP_INFO[g]}</p>
                <HoverGrid className="-mx-1.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" items={list.map((t) => <TemplateCard key={t.slug} t={t} />)} />
              </section>
            ) : null;
          })}
        </div>
      )}
    </>
  );
}
