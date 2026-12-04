import Link from "next/link";

export const metadata = { title: "Connect your ChatGPT / Claude — SWD Vid Pro Director" };

export default function Sambung() {
  return (
    <div className="panel prose-invert mx-auto mt-12 max-w-3xl space-y-6 p-6 sm:p-10 leading-relaxed [&_code]:rounded-md [&_code]:bg-white/10 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_h1]:font-display [&_h1]:text-4xl [&_h1]:font-extrabold [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_a]:text-brand-2">
      <h1>Connect your ChatGPT / Claude</h1>
      <p>
        By connecting <b>SWDBOT Omni</b> to your own AI account, you can chat with ChatGPT or Claude as usual.
        Your AI will ask what you want, build the prompt, and generate a 15-second video using your SWDBOT API key.
      </p>

      <h2>What you need</h2>
      <ul>
        <li>A SWDBOT API key (starts with <code>swd_</code>) from the SWDBOT dashboard.</li>
        <li>MCP address: <code>https://omni.swdbot.io/mcp</code></li>
      </ul>

      <h2>Claude (claude.ai / Claude app)</h2>
      <ol>
        <li>Open <b>Customize → Connectors</b>, click <b>Add custom connector</b>.</li>
        <li>Name: <code>SWDBOT Omni</code>. URL: <code>https://omni.swdbot.io/mcp</code></li>
        <li>Authentication: choose <b>No sign-in</b>, then under <b>Request headers</b> add <code>Authorization</code> = <code>Bearer swd_xxxx</code> (your key).</li>
        <li>Click <b>Add</b>. The Free plan can add one custom connector.</li>
      </ol>

      <h2>ChatGPT</h2>
      <ol>
        <li>Add <code>https://omni.swdbot.io/mcp</code> as a custom app/connector in ChatGPT settings (depends on your plan and account settings).</li>
        <li>If your ChatGPT can't connect MCP yet, no problem: ChatGPT will still help build the prompt, and you paste the result into <Link href="/create/prompt-sendiri">Custom Prompt</Link>.</li>
      </ol>

      <h2>How to use</h2>
      <ol>
        <li>Pick any <Link href="/">template</Link> and fill in what you know (you can leave fields empty).</li>
        <li>Press <b>Discuss with Claude</b> or <b>Discuss with ChatGPT</b>. The video director instructions will open in your account.</li>
        <li>Answer the AI's questions, confirm the prompt, and the video will be generated.</li>
      </ol>
      <p className="text-sm text-muted">Credits and usage limits follow your own SWDBOT API key. Don't share your key with others.</p>
    </div>
  );
}
