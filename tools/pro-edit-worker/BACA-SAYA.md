# SWD Pro Edit — program studio (PC Windows)

Program ini mengambil order **Pro Edit** dari director.rgvidpro.com, masukkan klip pengguna ke template
CapCut, export, dan hantar video siap kepada pengguna. Kredit (5) dicaj hanya selepas video dihantar.

## Sekali sahaja
1. Pasang **Python 3.11+** dari python.org (tanda "Add python.exe to PATH").
2. Salin folder ini ke `C:\SWDProEdit\worker`.
3. Buka *Command Prompt* dalam folder itu: `pip install -r requirements.txt`
4. Salin `config.example.json` → `config.json`, isi `worker_key` dengan kunci rahsia yang sama seperti
   `CAPCUT_WORKER_KEY` di Coolify (rentetan rawak ≥ 16 aksara, cipta sendiri).
5. Dalam CapCut: Export sekali secara manual dan tukar folder **Export to** kepada `C:\SWDProEdit\export`.
6. Template: tandakan ★ (Favorites) dalam CapCut. Susunan dikira dari yang PALING LAMA ditanda:
   0 = teaser trailer, 1 = trailer (mata), 2 = Mood cinematic. Jangan buang ★ template ini.

## Jalankan
- Buka CapCut (dimaksimumkan, skrin 1366x768), kemudian: `python worker.py`
- Program hanya mula order bila PC tidak disentuh selama 60 saat (tetapan `require_idle_seconds`).
- **Henti segera:** gerakkan tetikus ke penjuru kiri atas skrin, atau Ctrl+C.
- Log & tangkapan skrin ralat: folder `logs`.

## Ujian slot
Buka satu template dalam editor CapCut, klik dua kali klip template supaya slot keluar, kemudian:
`python worker.py --test-slots 7` (nombor = bilangan slot). Ia patut cetak 7 titik.
