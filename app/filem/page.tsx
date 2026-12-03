import FilmForm from "@/components/FilmForm";
import GradientText from "@/components/magic/GradientText";

export default function FilemPage({ searchParams }: { searchParams: { cerita?: string; minit?: string } }) {
  const minutes = Number(searchParams.minit) || 3;
  return (
    <>
      <section className="pb-8 pt-12 text-center">
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">🎞️ Filem <GradientText>Panjang</GradientText></h1>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          Filem 1 hingga 5 minit. Cerita dipecahkan kepada babak 15 atau 30 saat yang bersambung, watak dikunci supaya rupa sama, kemudian semua babak dicantum automatik.
        </p>
      </section>
      <FilmForm initialStory={(searchParams.cerita || "").slice(0, 60000)} initialMinutes={minutes} />
    </>
  );
}
