// Harga paparan (klien): kredit pembekal → kredit Swdbot (kos + markup 20%, RM0.25 sekredit, USD→MYR 4.4)
export const SWD_PER_USD = (1.2 * 4.4) / 0.25;
export const swdFromProvider = (provCredits: number, usdPerCredit = 0.005) => Math.ceil(provCredits * usdPerCredit * SWD_PER_USD * 100) / 100;

// Anggaran (sama dengan lalai pelayan): SWD Voice $0.003125/s, SWD Music muzik $0.80/min, SFX $0.30/min, Listen $0.40/jam
const c2 = (usd: number) => Math.max(0.01, Math.ceil(usd * SWD_PER_USD * 100) / 100);
export const voiceCredits = (sec: number) => c2(sec * 0.003125);
export const musicCredits = (sec: number) => c2((sec / 60) * 0.8);
export const sfxCredits = (sec: number) => c2((sec / 60) * 0.3);
export const listenCredits = (sec: number) => c2((sec / 3600) * 0.4);
