import { Film, Lock, Crown } from "lucide-react";
import FilmForm from "@/components/FilmForm";
import GradientText from "@/components/magic/GradientText";
import TutorialPopup from "@/components/TutorialPopup";
import { vipStatus, VIP_PRICING_URL } from "@/lib/vipGate";
import { isAdmin } from "@/lib/userkey";

export const dynamic = "force-dynamic";

export default async function FilemPage({ searchParams }: { searchParams: { cerita?: string; minit?: string } }) {
  const minutes = Number(searchParams.minit) || 3;
  // Long Film is for swdbot.io VIP members (users without a key still see the page and the "connect key" flow).
  const s = isAdmin() ? { vip: true } : await vipStatus();
  const locked = s.vip === false;
  return (
    <>
      <section className="relative pb-8 pt-12">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-grid [mask-image:radial-gradient(ellipse_at_top_left,black_10%,transparent_60%)]" />
        <span className="page-eyebrow"><Film className="h-3.5 w-3.5" /> Long Film · 1–5 minutes · VIP</span>
        <h1 className="page-title">Direct a <GradientText>long film</GradientText></h1>
        <p className="mt-3 max-w-2xl text-muted">
          Your story is split into connected 15- or 30-second scenes, characters are locked so they look the same, then every scene is generated and stitched into one film automatically.
        </p>
      </section>
      {locked ? (
        <section className="mx-auto max-w-xl rounded-2xl border border-blue-500/40 bg-blue-500/5 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/15">
            <Lock className="h-6 w-6 text-blue-400" />
          </div>
          <p className="mt-3 text-xs font-bold uppercase tracking-wider text-blue-400">VIP members only</p>
          <h2 className="mt-1 text-xl font-extrabold">Long Film is for SWDBOT VIP members</h2>
          <p className="mt-2 text-sm text-muted">
            Activate the VIP package on swdbot.io using the <b>same email</b> as your SWD API account, then come back and refresh this page.
          </p>
          <a
            href={`${VIP_PRICING_URL}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-500"
          >
            <Crown className="h-4 w-4" /> Upgrade to VIP
          </a>
        </section>
      ) : (
        <>
          <TutorialPopup />
          <FilmForm initialStory={(searchParams.cerita || "").slice(0, 60000)} initialMinutes={minutes} />
        </>
      )}
    </>
  );
}
