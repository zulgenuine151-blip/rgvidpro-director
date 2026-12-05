import KeyForm from "./KeyForm";
import NereoForm from "./NereoForm";
import FixForm from "./FixForm";
import MusicForm from "./MusicForm";
import { KeyRound, ShieldCheck } from "lucide-react";

export default function KunciPage() {
  return (
    <div className="mx-auto mt-12 max-w-lg">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-brand/30 bg-brand/10 text-brand-2 shadow-glow"><KeyRound className="h-6 w-6" /></span>
        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">Swdbot API Key</h1>
      </div>
      <p className="mt-3 text-center text-muted">All videos are generated using <b className="text-white">your own Swdbot account credits</b>.</p>
      <div className="mt-8"><KeyForm /></div>
      <div className="mt-6"><NereoForm /></div>
      <div className="mt-6"><MusicForm /></div>
      <div className="mt-6"><FixForm /></div>
      <ul className="panel mt-6 space-y-2 p-4 text-sm text-muted">
        <li className="flex items-center gap-2 font-semibold text-zinc-200"><ShieldCheck className="h-4 w-4 text-emerald-300" /> Your keys stay private</li>
        <li>• Get your API key from your Swdbot account dashboard (API section), then paste it above.</li>
        <li>• Swdbot, SWD Voice, SWD Music & SWD Fix keys are stored only in your browser (secure cookie, 30 days) and are never saved in our database.</li>
        <li>• My Projects only shows videos generated with your key.</li>
        <li>• Don't connect your key on a public computer. Press "Disconnect this key" after use.</li>
      </ul>
    </div>
  );
}
