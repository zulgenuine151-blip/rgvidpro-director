// Harga paparan (klien): kredit pembekal → kredit Swdbot (kos + markup 20%, RM0.25 sekredit, USD→MYR 4.4)
export const SWD_PER_USD = (1.2 * 4.4) / 0.25;
export const swdFromProvider = (provCredits: number, usdPerCredit = 0.005) => Math.ceil(provCredits * usdPerCredit * SWD_PER_USD * 100) / 100;

// Anggaran (sama dengan lalai pelayan): SWD Voice $0.003125/s, SWD Music muzik $0.80/min, SFX $0.30/min, Listen $0.40/jam
const c2 = (usd: number) => Math.max(0.01, Math.ceil(usd * SWD_PER_USD * 100) / 100);
export const voiceCredits = (sec: number) => c2(sec * 0.003125);
export const musicCredits = (sec: number) => c2((sec / 60) * 0.8);
export const sfxCredits = (sec: number) => c2((sec / 60) * 0.3);
export const listenCredits = (sec: number) => c2((sec / 3600) * 0.4);

// SWD Smart Edit (enjin utama, Rupiah → kredit Swdbot: Rp4,400 = RM1, +20%, RM0.25 sekredit)
const UAI_RP: Record<string, Record<string, number>> = {
  flash: { "15-480p": 9450, "15-720p": 10800, "30-480p": 17550, "30-720p": 18900 },
  pro: { "15-480p": 19800, "15-720p": 39600, "30-480p": 36000, "30-720p": 76500 },
};
export const smartEditCredits = (sec: number, res: "480p" | "720p", aspect = "16:9") => {
  const t = aspect === "16:9" || aspect === "9:16" ? UAI_RP.flash : UAI_RP.pro;
  const rp = t[`${sec <= 15.05 ? 15 : 30}-${res}`];
  return Math.ceil((rp / 4400) * 1.2 / 0.25 * 100) / 100;
};

// Lip-sync Music Video (sync-lipsync-3): modal ≈RM0.544/s + markup 30% ≈ RM0.71/s ≈ 2.94 kredit Swdbot sesaat (15 Dis 2026)
export const LIP_RATE = 2.94;
// Caj perkhidmatan Director untuk setiap video akhir yang siap (bukan suntingan)
export const VIDEO_FEE = 10;
