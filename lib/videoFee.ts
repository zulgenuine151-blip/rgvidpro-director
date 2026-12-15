// Caj perkhidmatan Director: 10 kredit Swdbot untuk setiap video akhir yang SIAP (semua template penjanaan).
// Tidak dikenakan pada: suntingan (Smart Edit / slot edit, Pro Edit, teaser), video yang gagal,
// jana semula percuma oleh pentadbir (free / adminDrive), video pentadbir sendiri, dan job sebelum FEE_SINCE.
// Dicaj sekali sahaja setiap job (tanda inputs.videoFee + kunci idempoten Swdbot `rgvid-fee-<id>`).
import { getJob, updateJob, type Job } from "./db";
import { chargeCredits } from "./swdbot";
import { ownerOf, ADMIN_OWNERS } from "./userkey";
import { VIDEO_FEE } from "./swdPrice";

export { VIDEO_FEE };
const FEE_SINCE = Date.parse("2026-12-15T17:00:00Z"); // 16 Dis 2026, 1:00 pagi waktu Malaysia
const tried = new Map<number, number>();

export const feeApplies = (j: Pick<Job, "template" | "model" | "inputs" | "created_at" | "owner">) =>
  j.template !== "edit-slot" && j.template !== "edit-cut" && j.model !== "capcut-edit" && j.model !== "teaser-edit"
  && j.inputs?.free !== "1" && j.inputs?.adminDrive !== "1" && !j.inputs?.regenOf
  && !(j.owner && ADMIN_OWNERS.has(j.owner))
  && Date.parse(j.created_at) >= FEE_SINCE;

/** Caj 10 kredit sekali bila video siap. Selamat dipanggil berulang kali; tidak pernah membaling ralat. */
export async function chargeVideoFee(id: number, key: string | null | undefined): Promise<void> {
  try {
    if (!key) return;
    const job = await getJob(id);
    if (!job || job.status !== "completed" || !job.result_url || job.inputs?.videoFee || !feeApplies(job)) return;
    if (job.owner && job.owner !== ownerOf(key)) return; // hanya kunci pemilik video
    if (Date.now() - (tried.get(id) || 0) < 5 * 60000) return; // ralat rangkaian: cuba lagi selepas 5 minit
    tried.set(id, Date.now());
    let mark: string;
    try {
      const r = await chargeCredits(key, VIDEO_FEE, `Director service fee · video #${id}`, `rgvid-fee-${id}`);
      mark = String(r.charged);
    } catch (e: any) {
      if (e?.status !== 402) { console.log(`[fee] video ${id}: ${e?.message || e}`); return; }
      mark = "unpaid"; // baki tidak cukup — video tetap diberi, tidak dicuba lagi
    }
    const now = await getJob(id);
    if (now) await updateJob(id, { inputs: { ...now.inputs, videoFee: mark } });
  } catch (e: any) { console.log(`[fee] video ${id}: ${e?.message || e}`); }
}
