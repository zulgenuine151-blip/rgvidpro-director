# RG Vid Pro Director

Sistem jana video AI berasaskan template untuk **director.rgvidpro.com**. User pilih template, isi borang ringkas dan tekan **Jana**. Prompt profesional dibina automatik, kemudian video dijana melalui Swdbot.

## Struktur
```
lib/templates.ts      ← 12 template + pembina prompt + terjemahan BM→EN  (tambah template di sini)
lib/swdbot.ts         ← adapter REST Swdbot (endpoint boleh ubah dalam .env)
lib/db.ts             ← storan job (fail JSON di /data)
app/page.tsx          ← galeri template
app/create/[slug]     ← borang template
app/projects          ← senarai & paparan video (auto-poll status)
app/api/generate      ← POST: bina prompt → upload gambar → hantar ke Swdbot
app/api/jobs/[id]     ← GET: semak status job
```

## Template tersedia
Iklan Produk · Iklan UGC · Hartanah · Makanan & F&B · Konten Sosial · Filem Pendek · Drama Mikro · Video Muzik · Filem Jenama · Penerangan · Treler Epik · Hidupkan Gambar

## Deploy (Coolify)
1. Sudah dipasang: Coolify KVM 1 (189.31.37.127) → projek **RGVidPro-Director** → app **rgvidpro-director** (jenis Dockerfile; kod sumber dibenam sebagai base64 dalam Dockerfile). Untuk kemas kini kod, cara paling mudah ialah pindah ke Git repo + `Dockerfile` dalam folder ini.
2. Ports Exposes: `3000` · Domain: `https://director.rgvidpro.com`
3. Persistent Storage: volume ke `/data` (simpan jobs.json & video siap).
4. Environment Variables: `SWDBOT_API_KEY=swd_...`
5. Deploy. DNS: rekod A `director` → IP VPS (DNS only semasa SSL dikeluarkan).

Jalankan setempat: `npm install && npm run dev` (dengan `.env`).

## API Swdbot (https://api.swdbot.io/docs)
- `POST /api/v1/videos` dengan body `{model, parameters:{prompt, duration, aspect_ratio, resolution, image_url}}` + `Idempotency-Key` (`rgvid-<id job>`, jadi tiada caj berganda)
- `GET /api/v1/jobs/{id}` → `submitting | processing | review | completed | failed`
- Video siap dimuat turun dengan kunci API, kemudian disimpan dalam `MEDIA_DIR` dan dihidangkan melalui `/api/media/<id>`
- Gambar rujukan dihantar ke `POST /api/v1/uploads?kind=image` (bait mentah)

## Fasa seterusnya (cadangan)
- Login user + kredit (ToyyibPay/Billplz)
- Panel admin untuk urus template tanpa kod
- Mod "Director": satu idea → beberapa babak → gabung jadi satu video panjang
