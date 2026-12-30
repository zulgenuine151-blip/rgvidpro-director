// Alat MCP SWD Director Mode (Dis 2026). Setiap alat memanggil laluan API laman ini terus dalam proses,
// dengan kunci pengguna melalui withKey(): sama seperti borang web (pemilik job, semakan kredit, caj, idempotensi).
import { withKey, ownerOf } from "@/lib/userkey";
import { TEMPLATES, getTemplate } from "@/lib/templates";
import { TEMPLATE_DURATIONS } from "@/lib/shots";
import { PLACE_REQUIRED, MAX_PLACE_IMAGES } from "@/lib/refs";
import { isTeaser } from "@/lib/teaserStyles";
import { allowedChoices, isUgcTemplate, UGC_ONLY } from "@/lib/models";
import { imageAsDataUrl, LinkError } from "./safeFetch";
import { tokens } from "./oauth";

type Json = Record<string, any>;
export interface Tool { name: string; description: string; inputSchema: Json; run: (args: Json, ctx: Ctx) => Promise<unknown> }
export interface Ctx { key: string; base: string; images?: (url: string) => Promise<string> }

export class ToolError extends Error {}

const PAID = "This only gives a price: nothing is charged. Show the user the credits and get a clear yes before calling director_generate.";

const routeCall = async (mod: () => Promise<any>, method: "GET" | "POST", url: string, body?: unknown, params?: Json) => {
  const m = await mod();
  const req = new Request(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const res: Response = params ? await m[method](req, { params }) : await m[method](req);
  const data: any = await res.json().catch(() => null);
  return { status: res.status, data };
};

const genRoute = () => import("@/app/api/generate/route");
const jobRoute = () => import("@/app/api/jobs/[id]/route");
const keyRoute = () => import("@/app/api/key/route");

function templateView(t: (typeof TEMPLATES)[number]) {
  return {
    slug: t.slug, name: t.name, tagline: t.tagline, group: t.group,
    defaults: t.defaults, durations: t.durations || TEMPLATE_DURATIONS,
    needsLocationImage: PLACE_REQUIRED.has(t.slug),
    fields: t.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, required: !!f.required, ...(f.options ? { options: f.options } : {}), ...(f.placeholder ? { placeholder: f.placeholder } : {}) })),
  };
}

const makeable = () => TEMPLATES.filter((t) => !isTeaser(t.slug));

/** Ask-once download link for a finished video (24 h), so the MCP app can open it without the site cookie. */
export function downloadLink(base: string, key: string, jobId: number) {
  const t = tokens().sign("dl", { j: jobId, o: ownerOf(key) }, 24 * 3600_000);
  return `${base}/api/media/${jobId}?t=${encodeURIComponent(t)}`;
}

function jobView(j: any, ctx: Ctx) {
  if (!j || typeof j !== "object") return j;
  return {
    id: j.id, template: j.template, model: j.model, status: j.status, progress: j.progress ?? null,
    message: j.error || j.warning || null, creditsCharged: j.credits ?? null, createdAt: j.created_at,
    videoUrl: j.status === "completed" && j.result_url ? downloadLink(ctx.base, ctx.key, j.id) : null,
    page: `${ctx.base}/projects`,
  };
}

async function genBody(a: Json, ctx: Ctx) {
  const t = getTemplate(String(a.template || ""));
  if (!t || isTeaser(t.slug)) throw new ToolError("Unknown template. Call director_templates for the list.");
  const fetchImg = ctx.images ?? ((u: string) => imageAsDataUrl(u));
  const load = async (list: unknown, max: number, what: string) => {
    const urls = (Array.isArray(list) ? list : []).filter((x): x is string => typeof x === "string").slice(0, max);
    const out: string[] = [];
    for (const u of urls) {
      try { out.push(await fetchImg(u)); }
      catch (e: any) { throw new ToolError(`${what} ${u.slice(0, 80)}: ${e instanceof LinkError ? e.message : e?.message || "could not download"}`); }
    }
    return out;
  };
  return {
    template: t.slug,
    inputs: a.inputs && typeof a.inputs === "object" ? a.inputs : {},
    images: await load(a.imageUrls, 9, "Picture"),
    places: await load(a.locationImageUrls, MAX_PLACE_IMAGES, "Location picture"),
    ...(Array.isArray(a.characterNames) ? { charNames: a.characterNames } : {}),
    ...(Array.isArray(a.locationNames) ? { placeNames: a.locationNames } : {}),
    ...(a.model ? { model: a.model } : {}),
    ...(a.aspect ? { aspect: a.aspect } : {}),
    ...(a.duration ? { duration: a.duration } : {}),
    ...(a.resolution ? { resolution: a.resolution } : {}),
    ...(typeof a.dialog === "string" ? { dialog: a.dialog } : {}),
    ...(a.music === true ? { music: true } : {}),
  };
}

const videoArgs: Json = {
  template: { type: "string", description: "Template slug from director_templates." },
  inputs: { type: "object", additionalProperties: { type: "string" }, description: "Form fields of the template by key (text, textarea and select fields). Required fields must be filled." },
  imageUrls: { type: "array", items: { type: "string" }, maxItems: 9, description: "Public https links to JPG/PNG/WEBP pictures: product, characters or references (up to 9)." },
  locationImageUrls: { type: "array", items: { type: "string" }, maxItems: MAX_PLACE_IMAGES, description: "Pictures of the place where the story happens. Required by templates with needsLocationImage." },
  characterNames: { type: "array", items: { type: "string" }, description: "Optional names for the pictures in imageUrls, same order." },
  locationNames: { type: "array", items: { type: "string" }, description: "Optional names for locationImageUrls, same order." },
  model: { type: "string", description: "Video model id from director_models. Default: the template's model." },
  aspect: { type: "string", enum: ["9:16", "16:9", "1:1"] },
  duration: { type: "number", description: "Seconds; one of the template's durations. Longer videos are made of several shots joined together." },
  resolution: { type: "string", description: "e.g. 720p or 1080p (if the model supports it)." },
  dialog: { type: "string", description: "Spoken lines for drama templates (optional)." },
  music: { type: "boolean", description: "Background music for drama templates (optional)." },
};

export const TOOLS: Tool[] = [
  {
    name: "director_account",
    description: "Show the connected Swdbot API key (hint) and its credit balance.",
    inputSchema: { type: "object", properties: {} },
    run: async (_a, ctx) => (await withKey(ctx.key, () => routeCall(keyRoute, "GET", `${ctx.base}/api/key`))).data,
  },
  {
    name: "director_templates",
    description: "List SWD Director Mode video templates (product ad, UGC ad, real estate, food, micro drama, music video, trailer, animate a photo, own prompt, …) with their form fields, durations and defaults. Free.",
    inputSchema: { type: "object", properties: { search: { type: "string", description: "Optional words to filter by name or group." } } },
    run: async (a) => {
      const q = String(a.search || "").toLowerCase().trim();
      return makeable().filter((t) => !q || `${t.slug} ${t.name} ${t.group || ""} ${t.tagline}`.toLowerCase().includes(q))
        .map((t) => ({ slug: t.slug, name: t.name, group: t.group || "Originals", tagline: t.tagline }));
    },
  },
  {
    name: "director_template",
    description: "Full details of one template: every form field (key, label, type, options, required), durations, default model/aspect/resolution, and whether a location picture is required. Free.",
    inputSchema: { type: "object", properties: { template: { type: "string" } }, required: ["template"] },
    run: async (a) => {
      const t = getTemplate(String(a.template || ""));
      if (!t || isTeaser(t.slug)) throw new ToolError("Unknown template. Call director_templates for the list.");
      return templateView(t);
    },
  },
  {
    name: "director_models",
    description: "Video models this key can use (id, name, price per clip, durations, resolutions, max pictures, lip-sync). Free.",
    inputSchema: { type: "object", properties: { template: { type: "string", description: "Optional: only models allowed for this template." } } },
    run: async (a, ctx) => withKey(ctx.key, async () => {
      const t = a.template ? getTemplate(String(a.template)) : null;
      const list = (await allowedChoices()).filter((m) => !t || isUgcTemplate(t) || !UGC_ONLY.has(m.id));
      return list.map((m: any) => ({ id: m.id, name: m.label, group: m.group, creditsPerClip: m.credits ?? null, durations: m.durations, resolutions: m.resolutions, maxImages: m.maxImages, lipSync: !!m.lipsync }));
    }),
  },
  {
    name: "director_estimate",
    description: `Price of a template video in Swdbot credits for these settings. ${PAID}`,
    inputSchema: { type: "object", properties: videoArgs, required: ["template"] },
    run: async (a, ctx) => {
      const body = await genBody(a, ctx);
      const r = await withKey(ctx.key, () => routeCall(genRoute, "POST", `${ctx.base}/api/generate`, { ...body, estimateOnly: true }));
      if (r.status >= 400) throw new ToolError(r.data?.error || `HTTP ${r.status}`);
      return r.data;
    },
  },
  {
    name: "director_generate",
    description: "SPENDS CREDITS: make the template video now (charged to the connected api.swdbot.io account). Only after the user agreed to the price from director_estimate. Each call makes (and charges) a new video, so do not repeat it to retry: check director_job_status instead. Returns a job id; then use director_wait_for_job.",
    inputSchema: { type: "object", properties: videoArgs, required: ["template"] },
    run: async (a, ctx) => {
      const body = await genBody(a, ctx);
      const r = await withKey(ctx.key, () => routeCall(genRoute, "POST", `${ctx.base}/api/generate`, body));
      if (r.status >= 400 && !r.data?.id) throw new ToolError(r.data?.error || `HTTP ${r.status}`);
      return { jobId: r.data?.id ?? null, ...(r.data?.error ? { error: r.data.error } : {}), next: "Call director_wait_for_job with jobId." };
    },
  },
  {
    name: "director_job_status",
    description: "Status of a video job. When completed, videoUrl is a download link valid for 24 hours. Free.",
    inputSchema: { type: "object", properties: { jobId: { type: "number" } }, required: ["jobId"] },
    run: async (a, ctx) => {
      const id = Math.trunc(Number(a.jobId));
      const r = await withKey(ctx.key, () => routeCall(jobRoute, "GET", `${ctx.base}/api/jobs/${id}`, undefined, { id: String(id) }));
      if (r.status >= 400) throw new ToolError(r.data?.error || `HTTP ${r.status}`);
      return jobView(r.data, ctx);
    },
  },
  {
    name: "director_wait_for_job",
    description: "Wait for a video job to finish (checks every 15 s, up to timeoutSec, default 240). Long videos can take several minutes: call again if it is still processing. Free.",
    inputSchema: { type: "object", properties: { jobId: { type: "number" }, timeoutSec: { type: "number", minimum: 15, maximum: 600 } }, required: ["jobId"] },
    run: async (a, ctx) => {
      const id = Math.trunc(Number(a.jobId));
      const until = Date.now() + Math.min(600, Math.max(15, Number(a.timeoutSec) || 240)) * 1000;
      for (;;) {
        const r = await withKey(ctx.key, () => routeCall(jobRoute, "GET", `${ctx.base}/api/jobs/${id}`, undefined, { id: String(id) }));
        if (r.status >= 400) throw new ToolError(r.data?.error || `HTTP ${r.status}`);
        const v = jobView(r.data, ctx);
        if (!["queued", "processing"].includes(String(v?.status)) || Date.now() >= until) return v;
        await new Promise((res) => setTimeout(res, (globalThis as any).__rgMcpPollMs ?? 15000));
      }
    },
  },
];

export const findTool = (name: string) => TOOLS.find((t) => t.name === name);
