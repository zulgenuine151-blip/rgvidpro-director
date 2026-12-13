import Link from "next/link";

export const metadata = { title: "Connect your ChatGPT / Claude — SWD Vid Pro Director" };

export default function Sambung() {
  return (
    <div className="panel prose-invert mx-auto mt-12 max-w-3xl space-y-6 p-6 sm:p-10 leading-relaxed [&_code]:rounded-md [&_code]:bg-white/10 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_h1]:font-display [&_h1]:text-4xl [&_h1]:font-extrabold [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_a]:text-brand-2">
      <h1>Connect your ChatGPT / Claude</h1>
      <p>
        By connecting <b>SWDBOT Omni</b> to your own AI account, you can chat with ChatGPT or Claude as usual.
        Your AI asks what you want, one question at a time, and builds the full prompt. You paste it back into SWD Vid Pro Director and generate the video here, with your own Swdbot API key.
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
        <li>In ChatGPT open <b>Plugins → Add → Add custom MCP server</b>.</li>
        <li>Name: <code>SWDBOT</code>. Server URL: <code>https://swdbot.io/mcp</code>. Authentication: <b>OAuth</b>. Tick <b>I understand</b> and press <b>Create as a plugin</b>.</li>
        <li>Press <b>Continue to SWDBOT</b>, sign in with Google (same account as swdbot.io) and press <b>Authorize</b>.</li>
        <li>No MCP yet? No problem: ChatGPT still builds the prompt — it just can't check the live model list and prices.</li>
      </ol>

      <h2>How to use</h2>
      <ol>
        <li>Pick any <Link href="/">template</Link> and fill in what you know (you can leave fields empty).</li>
        <li>Press <b>Discuss with ChatGPT</b>. The video director instructions will open in your account.</li>
        <li>Answer the AI's questions one by one and confirm the prompt.</li>
        <li>Copy the PROMPT into the template's first box, paste the CAST list into <b>Paste the CHARACTERS &amp; LOCATIONS list</b>, add a photo for each slot, then press <b>Generate Video</b>.</li>
      </ol>
      <p className="text-sm text-muted">Credits and usage limits follow your own SWDBOT API key. Don't share your key with others.</p>
    </div>
  );
}
