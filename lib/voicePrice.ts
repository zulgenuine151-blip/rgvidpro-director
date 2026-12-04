// Harga SWD Voice dipaparkan dalam RINGGIT (pembekal mengebil dalam USD).
// Kadar tetap sedikit di atas kadar pasaran (≈4.05–4.09 pada Dis 2026) supaya anggaran tidak kurang daripada caj sebenar.
// Tukar USD_TO_MYR di sini sahaja jika kadar berubah.
export const USD_TO_MYR = 4.1;
export const VOICE_USD_PER_SEC = 0.003125; // audio dijana, dibilkan ikut saat

export const usdToRM = (usd: number) => usd * USD_TO_MYR;
export const voiceRM = (seconds: number) => usdToRM(seconds * VOICE_USD_PER_SEC);
// RM0.13, RM1.54 … (minimum RM0.01 supaya tidak tertulis RM0.00)
export const fmtRM = (rm: number) => `RM${Math.max(0.01, rm).toFixed(2)}`;
