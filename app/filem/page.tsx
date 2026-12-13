import { Film } from "lucide-react";
import FilmForm from "@/components/FilmForm";
import GradientText from "@/components/magic/GradientText";
import TutorialPopup from "@/components/TutorialPopup";

export default function FilemPage({ searchParams }: { searchParams: { cerita?: string; minit?: string } }) {
  const minutes = Number(searchParams.minit) || 3;
  return (
    <>
      <section className="relative pb-8 pt-12">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-grid [mask-image:radial-gradient(ellipse_at_top_left,black_10%,transparent_60%)]" />
        <span className="page-eyebrow"><Film className="h-3.5 w-3.5" /> Long Film · 1–5 minutes</span>
        <h1 className="page-title">Direct a <GradientText>long film</GradientText></h1>
        <p className="mt-3 max-w-2xl text-muted">
          Your story is split into connected 15- or 30-second scenes, characters are locked so they look the same, then every scene is generated and stitched into one film automatically.
        </p>
      </section>
      <TutorialPopup />
      <FilmForm initialStory={(searchParams.cerita || "").slice(0, 60000)} initialMinutes={minutes} />
    </>
  );
}
