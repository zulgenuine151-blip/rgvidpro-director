import Link from "next/link";

export const metadata = { title: "Sambung ChatGPT / Claude anda — RG Vid Pro Director" };

export default function Sambung() {
  return (
    <div className="prose-invert mx-auto mt-12 max-w-3xl space-y-6 leading-relaxed [&_code]:rounded-md [&_code]:bg-white/10 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_h1]:font-display [&_h1]:text-4xl [&_h1]:font-extrabold [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_a]:text-brand-2">
      <h1>Sambung ChatGPT / Claude anda</h1>
      <p>
        Dengan menyambung <b>SWDBOT Omni</b> ke akaun AI anda sendiri, anda boleh berbual dengan ChatGPT atau Claude seperti biasa.
        AI anda akan tanya apa yang anda mahu, bina prompt, dan terus jana video 15 saat menggunakan kunci API SWDBOT anda.
      </p>

      <h2>Anda perlukan</h2>
      <ul>
        <li>Kunci API SWDBOT (bermula <code>swd_</code>) dari dashboard SWDBOT.</li>
        <li>Alamat MCP: <code>https://omni.swdbot.io/mcp</code></li>
      </ul>

      <h2>Claude (claude.ai / app Claude)</h2>
      <ol>
        <li>Buka <b>Customize → Connectors</b>, klik <b>Add custom connector</b>.</li>
        <li>Nama: <code>SWDBOT Omni</code>. URL: <code>https://omni.swdbot.io/mcp</code></li>
        <li>Pengesahan: pilih <b>No sign-in</b>, kemudian di <b>Request headers</b> tambah <code>Authorization</code> = <code>Bearer swd_xxxx</code> (kunci anda).</li>
        <li>Klik <b>Add</b>. Pelan Free boleh tambah satu custom connector.</li>
      </ol>

      <h2>ChatGPT</h2>
      <ol>
        <li>Tambah <code>https://omni.swdbot.io/mcp</code> sebagai app/connector tersuai dalam tetapan ChatGPT (bergantung pada pelan dan tetapan akaun anda).</li>
        <li>Jika ChatGPT anda belum boleh sambung MCP, tiada masalah: ChatGPT tetap akan bantu bina prompt, dan anda tampal hasilnya di <Link href="/create/prompt-sendiri">Prompt Sendiri</Link>.</li>
      </ol>

      <h2>Cara guna</h2>
      <ol>
        <li>Pilih mana-mana <Link href="/">template</Link>, isi apa yang anda tahu (boleh biar kosong).</li>
        <li>Tekan <b>Bincang dengan Claude</b> atau <b>Bincang dengan ChatGPT</b>. Arahan pengarah video akan dibuka dalam akaun anda.</li>
        <li>Jawab soalan AI, sahkan prompt, dan video akan dijana.</li>
      </ol>
      <p className="text-sm text-muted">Kredit dan had penggunaan mengikut kunci API SWDBOT anda sendiri. Jangan kongsi kunci anda dengan orang lain.</p>
    </div>
  );
}
