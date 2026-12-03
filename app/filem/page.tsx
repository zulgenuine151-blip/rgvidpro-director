import FilmForm from "@/components/FilmForm";
import GradientText from "@/components/magic/GradientText";

export default function FilemPage({ searchParams }: { searchParams: { cerita?: string; minit?: string } }) {
  const minutes = Number(searchParams.minit) || 3;
  return (
    <>
      <section className="pb-8 pt-12 text-center">
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">🎞️ Long <GradientText>Film</GradientText></h1>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          Films from 1 to 5 minutes. Your story is split into connected 15- or 30-second scenes, characters are locked so they look the same, then all scenes are stitched together automatically.
        </p>
      </section>
      <FilmForm initialStory={(searchParams.cerita || "").slice(0, 60000)} initialMinutes={minutes} />
    </>
  );
}
