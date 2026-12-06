// Nama paparan model: jangan dedahkan pembekal sebenar kepada pengguna
export function modelLabel(id?: string | null): string {
  if (!id) return "";
  if (/^(cinai|swd):/.test(id)) return /edit/.test(id) ? "SWD Smart Edit" : "SWD Cinema";
  return id;
}
