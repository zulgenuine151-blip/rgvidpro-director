// MCP (Dis 2026): muat turun gambar rujukan daripada pautan awam https, tanpa boleh sampai ke rangkaian dalaman.
// Setiap alamat yang hostname bawa disemak semasa sambungan (tiada DNS rebinding), lencongan disemak semula (maks 3).
import https from "https";
import http from "http";
import dns from "dns";
import net from "net";
import type { IncomingMessage } from "http";

export class LinkError extends Error {
  constructor(message: string, readonly code: string) { super(message); }
}

const v4 = (ip: string) => ip.split(".").reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
const V4_BLOCKED: Array<[string, number]> = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

export function isBlockedAddress(ip: string): boolean {
  if (net.isIPv4(ip)) { const n = v4(ip); return V4_BLOCKED.some(([b, bits]) => ((n ^ v4(b)) >>> (32 - bits)) === 0); }
  if (!net.isIPv6(ip)) return true;
  const a = ip.toLowerCase();
  const mapped = /^(?:0*:)*:?ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a) || /^::(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (mapped) return isBlockedAddress(mapped[1]);
  if (a === "::" || a === "::1") return true;
  const first = parseInt(a.split(":")[0] || "0", 16);
  if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00) return true;
  return a.startsWith("64:ff9b:") || a.startsWith("2001:db8:") || a.startsWith("2002:");
}

export function safeLookup(hostname: string, options: any, cb: (err: NodeJS.ErrnoException | null, address: any, family?: number) => void) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses: any) => {
    if (err) return cb(err, undefined);
    const list: Array<{ address: string; family: number }> = Array.isArray(addresses) ? addresses : [{ address: addresses, family: 4 }];
    if (!list.length || list.some((x) => isBlockedAddress(x.address))) {
      const e: NodeJS.ErrnoException = new Error("This link points to a private or reserved network address.");
      e.code = "EBLOCKED";
      return cb(e, undefined);
    }
    if (options?.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}

export function openPublicUrl(raw: string, opts: { maxRedirects?: number; lookup?: typeof safeLookup; allowHttp?: boolean } = {}): Promise<IncomingMessage> {
  const lookup = opts.lookup ?? safeLookup;
  const go = (url: string, left: number): Promise<IncomingMessage> => new Promise((resolve, reject) => {
    let u: URL;
    try { u = new URL(url); } catch { return reject(new LinkError("That is not a valid link.", "bad_url")); }
    if (u.protocol !== "https:" && !(opts.allowHttp && u.protocol === "http:")) return reject(new LinkError("Only https:// links are accepted.", "bad_url"));
    if (u.username || u.password) return reject(new LinkError("Links with a user name or password are not accepted.", "bad_url"));
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && isBlockedAddress(host)) return reject(new LinkError("This link points to a private or reserved network address.", "blocked_address"));
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.get(u, { lookup: lookup as any, headers: { "User-Agent": "SWD-Director-MCP/1.0", Accept: "image/*,*/*" }, timeout: 30000 }, (res) => {
      const st = res.statusCode ?? 0;
      if (st >= 300 && st < 400 && res.headers.location) {
        res.resume();
        if (left <= 0) return reject(new LinkError("The link redirects too many times.", "too_many_redirects"));
        return go(new URL(res.headers.location, u).toString(), left - 1).then(resolve, reject);
      }
      if (st !== 200) { res.resume(); return reject(new LinkError(`The link answered HTTP ${st}. Use a direct, public link to the picture.`, "download_failed")); }
      resolve(res);
    });
    req.on("timeout", () => req.destroy(new LinkError("The link took too long to answer.", "timeout")));
    req.on("error", (e: any) => reject(e instanceof LinkError ? e : new LinkError(e?.code === "EBLOCKED" ? e.message : `Could not download the link (${e?.code || e?.message || "error"}).`, e?.code === "EBLOCKED" ? "blocked_address" : "download_failed")));
  });
  return go(raw, opts.maxRedirects ?? 3);
}

function imageMime(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

/** Download a public picture (JPG, PNG or WEBP, max ~5.5 MB) as a data URL, the form the web app sends. */
export async function imageAsDataUrl(url: string, opts: { lookup?: typeof safeLookup; allowHttp?: boolean; maxBytes?: number } = {}): Promise<string> {
  const max = opts.maxBytes ?? 5_500_000; // data URL must stay under the app's 8 MB limit
  const res = await openPublicUrl(url, opts);
  const parts: Buffer[] = [];
  let n = 0;
  await new Promise<void>((resolve, reject) => {
    res.on("data", (c: Buffer) => { n += c.length; if (n > max) { res.destroy(); reject(new LinkError(`The picture is larger than ${Math.round(max / 1e6)} MB.`, "too_large")); } else parts.push(c); });
    res.on("end", () => resolve());
    res.on("error", reject);
  });
  const buf = Buffer.concat(parts);
  const mime = imageMime(buf);
  if (!mime) throw new LinkError("The link is not a JPG, PNG or WEBP picture.", "not_image");
  return `data:${mime};base64,${buf.toString("base64")}`;
}
