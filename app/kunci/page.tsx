import KeyForm from "./KeyForm";
import NereoForm from "./NereoForm";

export default function KunciPage() {
  return (
    <div className="mx-auto mt-12 max-w-lg">
      <h1 className="text-center font-display text-3xl font-extrabold">🔑 Swdbot API Key</h1>
      <p className="mt-3 text-center text-muted">All videos are generated using <b className="text-white">your own Swdbot account credits</b>.</p>
      <div className="mt-8"><KeyForm /></div>
      <div className="mt-6"><NereoForm /></div>
      <ul className="mt-6 space-y-2 text-sm text-muted">
        <li>• Get your API key from your Swdbot account dashboard (API section), then paste it above.</li>
        <li>• Swdbot & RG Voice keys are stored only in your browser (secure cookie, 30 days) and are never saved in our database.</li>
        <li>• My Projects only shows videos generated with your key.</li>
        <li>• Don't connect your key on a public computer. Press "Disconnect this key" after use.</li>
      </ul>
    </div>
  );
}
