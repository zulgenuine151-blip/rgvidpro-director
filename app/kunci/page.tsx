import KeyForm from "./KeyForm";
import NereoForm from "./NereoForm";

export default function KunciPage() {
  return (
    <div className="mx-auto mt-12 max-w-lg">
      <h1 className="text-center font-display text-3xl font-extrabold">🔑 Kunci API Swdbot</h1>
      <p className="mt-3 text-center text-muted">Semua video dijana menggunakan <b className="text-white">kredit akaun Swdbot anda sendiri</b>.</p>
      <div className="mt-8"><KeyForm /></div>
      <div className="mt-6"><NereoForm /></div>
      <ul className="mt-6 space-y-2 text-sm text-muted">
        <li>• Dapatkan kunci API di papan pemuka akaun Swdbot anda (bahagian API), kemudian tampal di atas.</li>
        <li>• Kunci Swdbot & Nereo disimpan dalam pelayar anda sahaja (cookie selamat, 30 hari) dan tidak disimpan dalam pangkalan data kami.</li>
        <li>• Projek Saya hanya menunjukkan video yang dijana dengan kunci anda.</li>
        <li>• Jangan sambung kunci anda di komputer awam. Tekan "Putuskan kunci ini" selepas guna.</li>
      </ul>
    </div>
  );
}
