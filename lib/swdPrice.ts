// Harga paparan (klien): kredit pembekal → kredit Swdbot (kos + markup 20%, RM0.25 sekredit, USD→MYR 4.4)
export const SWD_PER_USD = (1.2 * 4.4) / 0.25;
export const swdFromProvider = (provCredits: number, usdPerCredit = 0.005) => Math.ceil(provCredits * usdPerCredit * SWD_PER_USD * 100) / 100;
