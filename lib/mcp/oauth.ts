// MCP OAuth untuk SWD Director Mode (Dis 2026): Claude dan aplikasi MCP lain boleh tambah
// https://director.rgvidpro.com/api/mcp sebagai connector.
//
// Tanpa storan: client, permintaan, kod dan token ditandatangani HMAC. Kunci Swdbot pengguna (swd_…) disulitkan
// (AES-256-GCM) di dalam token, sama seperti laman ini menyimpannya dalam cookie pengguna sahaja — pelayan tidak
// menyimpan kunci. Aplikasi MCP tidak pernah melihat kunci itu. MCP_OAUTH_EPOCH (apa-apa teks) membatalkan semua token.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";

export const SCOPE = "director";
export const TTL = { request: 10 * 60_000, code: 5 * 60_000, access: 60 * 60_000, refresh: 30 * 86_400_000 };
type Kind = "c" | "req" | "code" | "at" | "rt" | "dl";

function serverSecret(): string {
  const env = (process.env.MCP_SECRET || "").trim();
  if (env.length >= 32) return env;
  const dir = process.env.DATA_DIR || path.join(process.cwd(), "storage");
  const file = path.join(dir, "mcp-secret");
  try { const v = readFileSync(file, "utf8").trim(); if (v.length >= 32) return v; } catch {}
  const v = randomBytes(48).toString("hex");
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, v, { mode: 0o600 });
  return v;
}

export class Tokens {
  private mac: Buffer;
  private enc: Buffer;
  constructor(secret = serverSecret(), epoch = process.env.MCP_OAUTH_EPOCH || "", private now: () => number = Date.now) {
    if (!secret || secret.length < 16) throw new Error("MCP OAuth needs a server secret");
    this.mac = createHash("sha256").update(`director-mcp-mac:v1:${epoch}:${secret}`).digest();
    this.enc = createHash("sha256").update(`director-mcp-enc:v1:${epoch}:${secret}`).digest();
  }
  private sig(kind: Kind, body: string) { return createHmac("sha256", this.mac).update(`${kind}.${body}`).digest("base64url"); }

  sign(kind: Kind, payload: Record<string, unknown>, ttlMs: number): string {
    const body = Buffer.from(JSON.stringify({ ...payload, exp: this.now() + ttlMs })).toString("base64url");
    return `rgd_${kind}_${body}.${this.sig(kind, body)}`;
  }

  verify<T = any>(kind: Kind, token: string | null | undefined): T | null {
    const pre = `rgd_${kind}_`;
    if (!token || !token.startsWith(pre) || token.length > 6000) return null;
    const rest = token.slice(pre.length), i = rest.lastIndexOf(".");
    if (i <= 0) return null;
    const body = rest.slice(0, i);
    const a = Buffer.from(this.sig(kind, body)), b = Buffer.from(rest.slice(i + 1));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const p = JSON.parse(Buffer.from(body, "base64url").toString());
      return p && typeof p === "object" && Number(p.exp) > this.now() ? (p as T) : null;
    } catch { return null; }
  }

  seal(key: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", this.enc, iv);
    const ct = Buffer.concat([c.update(key, "utf8"), c.final()]);
    return `${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${ct.toString("base64url")}`;
  }
  open(sealed: string): string | null {
    try {
      const [iv, tag, ct] = String(sealed || "").split(".");
      const d = createDecipheriv("aes-256-gcm", this.enc, Buffer.from(iv, "base64url"));
      d.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
    } catch { return null; }
  }

  clientSecret(clientId: string) { return `rgd_cs_${createHmac("sha256", this.mac).update(`cs.${clientId}`).digest("base64url")}`; }

  /** Swdbot key carried by a valid access token, else null. */
  accessKey(token: string): string | null {
    const p = this.verify<{ k: string }>("at", token);
    const k = p ? this.open(p.k) : null;
    return k && /^swd_[\x21-\x7E]{8,190}$/.test(k) ? k : null;
  }
}

let shared: Tokens | null = null;
export const tokens = () => (shared ??= new Tokens());

const REDIRECT_HOSTS = ["claude.ai", "claude.com", "anthropic.com", "chatgpt.com", "chat.openai.com", "openai.com", "cursor.com", "cursor.sh", "localhost", "127.0.0.1", "::1"];
export function redirectAllowed(uri: string): boolean {
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const loop = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (u.protocol !== "https:" && !(u.protocol === "http:" && loop)) return false;
  const conf = String(process.env.MCP_OAUTH_REDIRECT_HOSTS || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return (conf.length ? conf : REDIRECT_HOSTS).some((h) => host === h || host.endsWith(`.${h}`));
}

export interface ClientInfo { n?: string; r: string[]; m: "none" | "client_secret_post" | "client_secret_basic"; i?: string }
export const clientOf = (id: string): ClientInfo | null => { const p = tokens().verify<ClientInfo>("c", id); return p && Array.isArray(p.r) ? p : null; };

const hits = new Map<string, number[]>();
/** Simple per-address limit; true when allowed. */
export function allow(bucket: string, ip: string, max: number): boolean {
  const k = `${bucket}:${ip}`, now = Date.now();
  const t = (hits.get(k) ?? []).filter((x) => now - x < 60_000);
  t.push(now); hits.set(k, t);
  if (hits.size > 20_000) hits.delete(hits.keys().next().value as string);
  return t.length <= max;
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "?";
}

export function publicBase(req: Request): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "director.rgvidpro.com";
  const proto = (req.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
  return `${proto}://${host}`;
}

export const resourceMetadataUrl = (base: string) => `${base}/.well-known/oauth-protected-resource/api/mcp`;
