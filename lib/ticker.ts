// Pemasa latar: gerakkan filem yang sedang berjalan (hantar shot seterusnya, cantum, dsb.) walaupun tiada halaman dibuka.
// Guna kunci Swdbot sementara (lib/filmKeys) dalam konteks permintaan tiruan (withKey). filmTick sendiri mengelak larian berganda.
import { filmTick } from "./film";
import { getJob } from "./db";
import { filmKeyIds, loadFilmKey, dropFilmKey } from "./filmKeys";
import { withKey, ownerOf, ADMIN_OWNERS } from "./userkey";
import { chargeVideoFee } from "./videoFee";

const EVERY_MS = 20000;
let running = false;

async function sweep() {
  if (running) return;
  running = true;
  try {
    for (const id of await filmKeyIds()) {
      const job = await getJob(id).catch(() => null);
      // Order Pro Edit (studio): kunci disimpan sehingga video siap & dicaj — bukan untuk pemasa filem
      if (job?.model === "capcut-edit") { if (job.status === "failed" || job.status === "completed") await dropFilmKey(id); continue; }
      const live = job && job.template === "long-film" && (job.status === "queued" || job.status === "processing");
      if (!live) {
        // Filem siap semasa halaman ditutup: caj perkhidmatan Director sebelum kunci dipadam
        if (job?.status === "completed") { const k = await loadFilmKey(id); if (k) await chargeVideoFee(id, k); }
        await dropFilmKey(id); continue;
      }
      const key = await loadFilmKey(id);
      // Kunci pentadbir dibenarkan untuk job yang dicuba semula oleh pentadbir (adminDrive)
      const adminOk = !!key && job.inputs?.adminDrive === "1" && ADMIN_OWNERS.has(ownerOf(key));
      if (!key || (job.owner && job.owner !== ownerOf(key) && !adminOk)) { await dropFilmKey(id); continue; }
      // Tidak ditunggu: filem yang sedang dicantum (ffmpeg) tidak menghalang filem lain
      void withKey(key, () => filmTick(id)).catch((e) => console.log(`[ticker] film ${id}: ${e?.message || e}`));
    }
  } catch (e: any) { console.log(`[ticker] ${e?.message || e}`); }
  finally { running = false; }
}

export function startTicker() {
  const g = globalThis as any;
  if (g.__rgTicker) return;
  g.__rgTicker = setInterval(sweep, EVERY_MS);
  setTimeout(sweep, 5000);
  console.log("[ticker] film background ticker started");
}
