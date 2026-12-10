import Link from "next/link";
import { KeyRound, Move3d } from "lucide-react";
import MotionForm from "@/components/MotionForm";
import GradientText from "@/components/magic/GradientText";
import { MOTION_TEMPLATES } from "@/lib/motionTemplates";
import { userKey } from "@/lib/userkey";

export const dynamic = "force-dynamic";

export default function MotionPage({ searchParams }: { searchParams: { t?: string } }) {
  const initial = MOTION_TEMPLATES.some((x) => x.slug === searchParams.t) ? String(searchParams.t) : MOTION_TEMPLATES[0].slug;
  return (
    <>
      <section className="relative pb-8 pt-12">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-grid [mask-image:radial-gradient(ellipse_at_top_left,black_10%,transparent_60%)]" />
        <span className="page-eyebrow"><Move3d className="h-3.5 w-3.5" /> Video to video</span>
        <h1 className="page-title">Sawaddi <GradientText>Motion Transfer</GradientText></h1>
        <p className="mt-2 max-w-2xl text-muted">One video, any look: keep the moves, camera and timing of your clip — recast it with your own characters, swap a person or product, or redraw every frame in a new style.</p>
        {!userKey() && (
          <Link href="/kunci" className="mt-4 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/20">
            <KeyRound className="h-3.5 w-3.5" /> Connect your Swdbot API key first →
          </Link>
        )}
      </section>
      <MotionForm initial={initial} />
    </>
  );
}
