# Hantar semula video Pro Edit yang SUDAH siap di-export tetapi belum dihantar (cth program tersangkut).
#   python hantar.py          → hantar fail proNNN_*.mp4 terbaru dalam folder export
#   python hantar.py 109      → hantar fail terbaru bagi order #109
import glob, json, os, re, sys
import requests

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, "config.json"), encoding="utf-8"))
EXPORT = CFG["export_dir"]
want = sys.argv[1] if len(sys.argv) > 1 else None
files = sorted(glob.glob(os.path.join(EXPORT, "pro*_*.mp4")), key=os.path.getmtime, reverse=True)
files = [f for f in files if re.match(r"pro(\d+)_", os.path.basename(f)) and (not want or os.path.basename(f).startswith(f"pro{want}_"))]
if not files: sys.exit("Tiada fail export proNNN_*.mp4 dijumpai dalam " + EXPORT)
f = files[0]
jid = re.match(r"pro(\d+)_", os.path.basename(f)).group(1)
print(f"Menghantar {os.path.basename(f)} ({os.path.getsize(f) // 1024} KB) untuk order #{jid} ...")
with open(f, "rb") as fh:
    r = requests.post(f"{CFG['server'].rstrip('/')}/api/capcut/worker/result/{jid}", data=fh,
                      headers={"X-Worker-Key": CFG["worker_key"].strip()}, timeout=900)
print(r.status_code, r.text[:300])
d = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
print("BERJAYA — video sudah dihantar kepada pengguna." if d.get("ok") else "GAGAL — beritahu Claude mesej di atas.")
