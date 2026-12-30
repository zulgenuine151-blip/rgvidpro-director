// Halaman sambung MCP (OAuth) untuk SWD Director Mode.
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c]);

const STYLE = `body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0d;color:#e7e7ea;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.card{width:min(460px,92vw);background:#141417;border:1px solid #28282c;border-radius:16px;padding:28px}
.badge{font-size:12px;color:#9a9aa2;border:1px solid #28282c;border-radius:999px;padding:4px 10px}
h1{font-size:21px;margin:14px 0 6px}p{margin:0 0 12px;color:#a1a1aa;font-size:14px}
label{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#8b8b93;margin:16px 0 6px}
input[type=password]{box-sizing:border-box;width:100%;padding:12px;border-radius:10px;border:1px solid #303036;background:#0f0f11;color:#fff;font:14px ui-monospace,monospace}
.warn{margin-top:12px;padding:10px 12px;border-radius:10px;background:rgba(245,158,11,.08);border:1px solid rgba(245,158,11,.28);color:#fbbf24;font-size:12.5px}
.err{margin:12px 0;padding:10px 12px;border-radius:10px;background:rgba(244,63,94,.08);border:1px solid rgba(244,63,94,.3);color:#fb7185;font-size:13px}
.row{display:flex;gap:10px;margin-top:16px}button{flex:1;padding:12px;border-radius:10px;border:0;font-weight:700;font-size:14px;cursor:pointer}
.ok{background:#3b82f6;color:#fff}.no{background:#1c1c21;color:#d4d4d8;border:1px solid #303036}
.or{margin:18px 0 0;font-size:12px;color:#6e6e76;text-align:center}.foot{margin-top:16px;font-size:11.5px;color:#6e6e76;word-break:break-word}`;

export function htmlResponse(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'",
    },
  });
}

export function consentPage(o: { request: string; client: string; redirectHost: string; hasKey: string | null; error?: string }) {
  const deny = `<button class="no" type="submit" name="decision" value="deny">Cancel</button>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connect SWD Director Mode</title><style>${STYLE}</style></head><body><div class="card">
<span class="badge">SWD Director Mode · MCP</span>
<h1>Connect your Swdbot API key</h1>
<p><strong>${esc(o.client)}</strong> wants to make videos with SWD Director Mode. Videos use credits from your own api.swdbot.io account, and only after you agree to the price.</p>
${o.error ? `<div class="err">${esc(o.error)}</div>` : ""}
${o.hasKey ? `<form method="post" action="/oauth/authorize">
<input type="hidden" name="request" value="${esc(o.request)}"><input type="hidden" name="use_cookie" value="1">
<div class="row">${deny}<button class="ok" type="submit" name="decision" value="allow">Continue with ${esc(o.hasKey)}</button></div></form>
<div class="or">or use another key</div>` : ""}
<form method="post" action="/oauth/authorize">
<input type="hidden" name="request" value="${esc(o.request)}">
<label for="key">Swdbot API key (api.swdbot.io)</label>
<input id="key" name="key" type="password" autocomplete="off" spellcheck="false" placeholder="swd_..." required>
<div class="row">${o.hasKey ? "" : deny}<button class="ok" type="submit" name="decision" value="allow">Connect</button></div></form>
<div class="warn">The app never sees your key. Remove the connector to stop access.</div>
<div class="foot">You will return to ${esc(o.redirectHost)}.</div>
</div></body></html>`;
}

export function errorPage(title: string, text: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body><div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p></div></body></html>`;
}
