// Storan job ringkas berasaskan fail JSON di volume /data (cukup untuk MVP, satu container).
// Boleh ditukar ke Postgres kemudian tanpa ubah API fungsi di bawah.
import { mkdir, readFile, writeFile, rename } from "fs/promises";
import path from "path";
import { mirrorProOrder } from "./proOrderMirror";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "storage");
const FILE = path.join(DATA_DIR, "jobs.json");

export interface Job {
  id: number;
  template: string;
  model: string;
  prompt: string;
  inputs: Record<string, string>;
  provider_job_id: string | null;
  status: string;
  progress: number | null;
  result_url: string | null;
  error: string | null;
  aspect: string;
  owner?: string;
  credits?: number | null; // charged_credits sebenar dari Swdbot (jumlah semua babak untuk filem)
  created_at: string;
  updated_at: string;
}

interface Store { seq: number; jobs: Job[] }

const g = globalThis as any;
let chain: Promise<unknown> = g.__rgChain || Promise.resolve();

async function load(): Promise<Store> {
  if (g.__rgStore) return g.__rgStore;
  try { g.__rgStore = JSON.parse(await readFile(FILE, "utf8")); }
  catch { g.__rgStore = { seq: 0, jobs: [] }; }
  return g.__rgStore;
}

async function persist(s: Store) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = FILE + ".tmp";
  await writeFile(tmp, JSON.stringify(s));
  await rename(tmp, FILE);
}

// Semua tulisan disiri supaya tiada perlumbaan
function locked<T>(fn: (s: Store) => Promise<T> | T): Promise<T> {
  const run = chain.then(async () => { const s = await load(); const r = await fn(s); await persist(s); return r; });
  chain = g.__rgChain = run.catch(() => {});
  return run;
}

export function createJob(j: { template: string; model: string; prompt: string; inputs: Record<string, string>; aspect: string; owner: string }) {
  return locked((s) => {
    const now = new Date().toISOString();
    const job: Job = { id: ++s.seq, ...j, provider_job_id: null, status: "queued", progress: null, result_url: null, error: null, created_at: now, updated_at: now };
    s.jobs.push(job);
    if (s.jobs.length > 5000) s.jobs.splice(0, s.jobs.length - 5000);
    mirrorProOrder({ ...job });
    return { ...job };
  });
}

export function updateJob(id: number, f: Partial<Pick<Job, "provider_job_id" | "status" | "progress" | "result_url" | "error" | "credits" | "inputs" | "owner">>) {
  return locked((s) => {
    const job = s.jobs.find((x) => x.id === id);
    if (job) { Object.assign(job, f, { updated_at: new Date().toISOString() }); mirrorProOrder({ ...job }); }
  });
}

export async function getJob(id: number) {
  const s = await load();
  const j = s.jobs.find((x) => x.id === id);
  return j ? { ...j } : null;
}

export async function listJobs(limit = 60) {
  const s = await load();
  return s.jobs.slice(-limit).reverse().map((j) => ({ ...j }));
}
