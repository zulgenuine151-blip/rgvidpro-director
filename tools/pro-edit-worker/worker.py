# SWD Pro Edit — program studio untuk PC Windows (skrin 1366x768, CapCut desktop dimaksimumkan).
# Ambil order daripada Director, masukkan klip pengguna ke template CapCut (Favorites), export, hantar balik.
# Henti segera: gerakkan tetikus ke penjuru KIRI ATAS skrin, atau tekan Ctrl+C dalam tetingkap ini.
import ctypes, json, os, shutil, sys, time, traceback
from datetime import datetime

import cv2, numpy as np, pyautogui, pyperclip, pygetwindow as gw, requests

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, "config.json"), encoding="utf-8"))
UI = CFG["ui"]
SERVER = CFG["server"].rstrip("/")
HEAD = {"X-Worker-Key": CFG["worker_key"].strip()}
WORK, EXPORT = CFG["work_dir"], CFG["export_dir"]
LOGS = os.path.join(HERE, "logs")
for d in (WORK, EXPORT, LOGS): os.makedirs(d, exist_ok=True)
ICON = cv2.imread(os.path.join(HERE, "slot_icon.png"), cv2.IMREAD_GRAYSCALE)
pyautogui.FAILSAFE = True

# Matikan "QuickEdit" untuk tetingkap ini: klik dalam Command Prompt tidak lagi menghentikan program
try:
    h = ctypes.windll.kernel32.GetStdHandle(-10); m = ctypes.c_uint()
    if ctypes.windll.kernel32.GetConsoleMode(h, ctypes.byref(m)):
        ctypes.windll.kernel32.SetConsoleMode(h, (m.value & ~0x0040) | 0x0080)
except Exception: pass
pyautogui.PAUSE = 0.25


def log(msg):
    line = f"[{datetime.now():%Y-%m-%d %H:%M:%S}] {msg}"
    print(line, flush=True)
    with open(os.path.join(LOGS, "worker.log"), "a", encoding="utf-8") as f: f.write(line + "\n")


def snap(tag):
    p = os.path.join(LOGS, f"{datetime.now():%Y%m%d-%H%M%S}-{tag}.png")
    try: pyautogui.screenshot(p); log(f"screenshot: {p}")
    except Exception: pass


def idle_seconds():
    class LII(ctypes.Structure): _fields_ = [("cbSize", ctypes.c_uint), ("dwTime", ctypes.c_uint)]
    lii = LII(); lii.cbSize = ctypes.sizeof(LII)
    ctypes.windll.user32.GetLastInputInfo(ctypes.byref(lii))
    return (ctypes.windll.kernel32.GetTickCount() - lii.dwTime) / 1000.0


def capcut_active():
    try:
        t = (gw.getActiveWindow().title or "").lower()
        return "capcut" in t or t.startswith("export") or t.startswith("select a media")
    except Exception: return False


def click(pt, n=1, wait=1.0, label=""):
    # CapCut abaikan klik "segera" (tekan+lepas 0 ms): gerak perlahan, tekan, tahan sebentar, lepas
    if label: log(f"    klik {label} @ {pt[0]},{pt[1]}")
    if label and not capcut_active():  # klik pertama pada tetingkap tidak aktif hanya mengaktifkannya
        log("    (aktifkan tetingkap CapCut)")
        try: capcut_window()
        except Exception: pass
    pyautogui.moveTo(pt[0], pt[1], duration=0.25)
    time.sleep(0.25)
    for i in range(n):
        pyautogui.mouseDown(); time.sleep(0.09); pyautogui.mouseUp()
        if i < n - 1: time.sleep(0.12)
    time.sleep(wait)


def capcut_window():
    wins = [w for w in gw.getWindowsWithTitle("CapCut") if w.width > 800]
    if not wins: raise RuntimeError("CapCut tidak dibuka — buka CapCut dan maksimumkan tetingkapnya")
    w = max(wins, key=lambda w: w.width * w.height)
    try:
        if w.isMinimized: w.restore()
        w.activate()
    except Exception: pass
    if not w.isMaximized:
        try: w.maximize()
        except Exception: pass
    time.sleep(1.0)
    # Klik pertama pada tetingkap yang belum aktif hanya "mengaktifkan" — klik bar tajuk dahulu (tiada kesan lain)
    click(UI.get("focus_point", [560, 12]), wait=1.0)
    return w


def on_home():
    # Halaman Home ada sepanduk teal besar "Create project"
    r, g, b = pyautogui.pixel(*UI.get("home_banner", [420, 120]))
    return g > 150 and b > 150 and r < 120


def is_editor():
    r, g, b = pyautogui.pixel(*UI["export_btn"])
    return g > 150 and b > 150 and r < 140  # butang Export berwarna teal hanya ada dalam editor


def wait_until(fn, timeout, step=2.0, what=""):
    end = time.time() + timeout
    while time.time() < end:
        if fn(): return True
        time.sleep(step)
    raise RuntimeError(f"Tamat masa menunggu: {what}")


def go_home():
    capcut_window()
    if is_editor():
        click(UI["close_btn"], wait=3, label="tutup editor")
        wait_until(lambda: not is_editor(), 90, what="editor ditutup")
        time.sleep(4)


def count_cards():
    # Kad dikenal pasti melalui tulisan NAMA di bawah gambar kecil (gambar boleh hampir hitam, cth template seram)
    (x0, y0), (dx, dy), per = UI["card_first_center"], UI["card_step"], UI["cards_per_row"]
    n = 0
    for i in range(per * 4):
        x, y = x0 + dx * (i % per), y0 + dy * (i // per)
        label = np.array(pyautogui.screenshot(region=(x - 78, y + 52, 156, 22)).convert("L"))
        if label.max() < 140: break  # tiada tulisan = tiada kad lagi
        n += 1
    return n


def open_template(fav_from_end):
    go_home()
    for i in range(3):
        click(UI["templates_menu"], wait=4, label="Templates")
        if not on_home(): break
    else:
        snap("templates"); raise RuntimeError("Halaman Templates tidak terbuka selepas 3 klik")
    click(UI["favorites_chip"], wait=8, label="Favorites")
    n = count_cards()
    log(f"    {n} kad dalam Favorites")
    if n == 0: snap("favorites"); raise RuntimeError("Tiada kad Favorites kelihatan (halaman Templates tidak terbuka?)")
    idx = n - 1 - fav_from_end
    if idx < 0: raise RuntimeError(f"Template Favorites tidak dijumpai (ada {n} kad, perlu kedudukan {fav_from_end} dari belakang)")
    (x0, y0), (dx, dy), per = UI["card_first_center"], UI["card_step"], UI["cards_per_row"]
    click((x0 + dx * (idx % per), y0 + dy * (idx // per)), wait=8, label=f"kad #{idx + 1}")
    # Butiran template landscape & portrait berbeza susun atur: pilih butang "Use template" yang berwarna teal
    btn = None
    for _ in range(6):
        for chk, pt in ((UI.get("use_template_check", [1000, 583]), UI["use_template_btn"]),
                        (UI.get("use_template_check_portrait", [800, 638]), UI.get("use_template_btn_portrait", [866, 638]))):
            r, g, b = pyautogui.pixel(*chk)
            if g > 150 and b > 150 and r < 120: btn = pt; break
        if btn: break
        time.sleep(2)
    if not btn: snap("butiran"); raise RuntimeError("Butiran template tidak terbuka")
    click(btn, wait=5, label="Use template")
    wait_until(is_editor, 180, what="template dibuka dalam editor")
    time.sleep(20)  # template dimuat turun & dimuatkan


def find_slots(expected):
    x0, y0, x1, y1 = UI["slots_region"]
    img = cv2.cvtColor(np.array(pyautogui.screenshot(region=(x0, y0, x1 - x0, y1 - y0))), cv2.COLOR_RGB2GRAY)
    res = cv2.matchTemplate(img, ICON, cv2.TM_CCOEFF_NORMED)
    ys, xs = np.where(res >= 0.62)
    pts = sorted(zip(res[ys, xs], xs, ys), reverse=True)
    picked = []
    for s, x, y in pts:
        if all(abs(x - px) > 30 for _, px, _ in picked): picked.append((s, x, y))
    centers = sorted((x0 + x + ICON.shape[1] // 2, y0 + y + ICON.shape[0] // 2) for _, x, y in picked)
    # Slot yang sudah berisi gambar terang kadang-kadang menutup ikon: isi jurang ikut jarak sekata antara slot
    if 2 <= len(centers) < expected:
        xs = [c[0] for c in centers]
        pitch = min(b - a for a, b in zip(xs, xs[1:]))
        y = int(np.median([c[1] for c in centers]))
        full = list(range(xs[0], xs[-1] + 1, pitch))
        if all(any(abs(f - x) <= 6 for f in full) for x in xs): centers = [(f, y) for f in full]
    if len(centers) != expected:
        snap("slots")
        raise RuntimeError(f"Jumpa {len(centers)} slot, template ini perlu {expected}")
    return centers


def file_dialog():
    for w in gw.getAllWindows():
        if w.title.strip().lower().startswith("select a media"): return w
    return None


def template_label():
    # Label "N clip to be replaced" berada di TENGAH klip template: cari hujung kanan jalur ungu klip
    x0, y = UI["template_clip"]
    row = np.array(pyautogui.screenshot(region=(0, y - 28, 1366, 1)))[0]
    purple = [x for x in range(x0, 1366) if row[x][2] > 100 and row[x][0] < 110 and row[x][1] < 110]
    end = purple[-1] if purple else 1060
    return ((x0 - 117 + end) // 2 if purple else 620, y)


def open_slots(expected):
    for attempt in range(3):
        pt = template_label()
        click(pt, wait=1.5, label="label klip template")
        click(pt, n=2, wait=4, label="buka slot")
        try: return find_slots(expected)
        except RuntimeError:
            if attempt == 2: raise
            time.sleep(2)


def replace_slots(paths):
    centers = open_slots(len(paths))
    for k, (pt, path) in enumerate(zip(centers, paths)):
        click(pt, wait=1)
        wait_until(lambda: file_dialog() is not None, 20, step=1, what=f"dialog fail slot {k + 1}")
        pyperclip.copy(path)
        time.sleep(0.5)
        pyautogui.hotkey("ctrl", "a"); pyautogui.hotkey("ctrl", "v"); time.sleep(0.4)
        pyautogui.press("enter")
        wait_until(lambda: file_dialog() is None, 30, step=1, what=f"slot {k + 1} diganti")
        time.sleep(5)
        log(f"  slot {k + 1}/{len(paths)} diganti")


def unlocked(p):
    # Fail boleh dibuka untuk ditulis = CapCut sudah selesai (os.rename ke nama sama SENTIASA gagal di Windows)
    try:
        with open(p, "ab"): pass
        return True
    except OSError: return False


def mp4s():
    return {f for f in os.listdir(EXPORT) if f.lower().endswith(".mp4")}


def export(name):
    before = mp4s()
    def export_dialog():
        return any(w.title.lower().startswith("export") for w in gw.getAllWindows())
    for i in range(3):
        click(UI["export_btn"], wait=6, label="Export")
        if export_dialog(): break
    else:
        snap("export-dialog"); raise RuntimeError("Dialog Export tidak terbuka")
    click(UI.get("export_dialog_title", [560, 46]), wait=1.0, label="aktifkan dialog Export")
    click(UI["export_name_field"], n=3, wait=0.6, label="medan nama")
    pyautogui.hotkey("ctrl", "a"); pyperclip.copy(name); pyautogui.hotkey("ctrl", "v"); time.sleep(0.8)
    click(UI["export_confirm_btn"], wait=5, label="Export (sahkan)")
    found = []
    def started():
        found[:] = sorted(mp4s() - before)
        return bool(found)
    try: wait_until(started, 240, what="fail export bermula")
    except RuntimeError:
        snap("export"); raise RuntimeError("Export tidak bermula — semak ruang cakera & folder Export to dalam CapCut")
    out = os.path.join(EXPORT, (name + ".mp4") if (name + ".mp4") in found else found[-1])
    log(f"    fail export: {os.path.basename(out)}")
    last, stable = -1, 0
    end = time.time() + 1800
    while time.time() < end:
        size = os.path.getsize(out)
        stable = stable + 1 if size == last and size > 0 else 0
        last = size
        if stable >= 5 and unlocked(out): break
        time.sleep(3)
    else: raise RuntimeError("Export tidak selesai dalam 30 minit")
    time.sleep(3)
    pyautogui.press("esc"); time.sleep(2)
    return out


def api(method, path, **kw):
    r = requests.request(method, SERVER + path, headers=HEAD, timeout=kw.pop("timeout", 60), **kw)
    if r.status_code == 403: raise SystemExit("Kunci program ditolak (403) — semak worker_key dalam config.json & CAPCUT_WORKER_KEY di Coolify")
    return r


def process(job):
    jid, tpl = job["id"], job["template"]
    log(f"Order #{jid}: {tpl['name']} ({tpl['clips']} klip)")
    d = os.path.join(WORK, str(jid)); os.makedirs(d, exist_ok=True)
    paths = []
    for f in job["files"]:
        p = os.path.join(d, f["name"])
        with api("GET", f["url"], stream=True, timeout=300) as r:
            r.raise_for_status()
            with open(p, "wb") as o:
                for chunk in r.iter_content(1 << 20): o.write(chunk)
        paths.append(p)
    log("  fail dimuat turun")
    open_template(tpl["favFromEnd"])
    replace_slots(paths)
    out = export(f"pro{jid}_{int(time.time())}")
    log(f"  export siap: {out} ({os.path.getsize(out) // 1024} KB)")
    go_home()
    # Kawalan bentuk: video siap mesti sama bentuk dengan template (landscape/portrait)
    cap = cv2.VideoCapture(out); w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)); cap.release()
    want = tpl.get("orientation")
    if want and w and h and ("landscape" if w >= h else "portrait") != want:
        raise RuntimeError(f"Video siap {w}x{h} tidak sama bentuk dengan template ({want})")
    with open(out, "rb") as fh:
        r = api("POST", f"/api/capcut/worker/result/{jid}", data=fh, timeout=900)
    log(f"  dihantar: {r.status_code} {r.text[:200]}")
    if r.status_code != 200 or not r.json().get("ok"): raise RuntimeError(f"Server tolak video: {r.text[:200]}")


def main():
    log(f"SWD Pro Edit worker bermula — {SERVER}")
    sw, sh = pyautogui.size()
    if (sw, sh) != (1366, 768): log(f"AMARAN: skrin {sw}x{sh}; koordinat dalam config.json dibuat untuk 1366x768")
    while True:
        try:
            free_gb = shutil.disk_usage(EXPORT).free / 1e9
            if free_gb < CFG.get("min_free_gb", 8):
                if int(time.time()) % 600 < 15: log(f"Ruang cakera rendah ({free_gb:.1f} GB) — order ditangguhkan sehingga ada {CFG.get('min_free_gb', 8)} GB")
                time.sleep(15); continue
            need = CFG.get("require_idle_seconds", 60)
            if idle_seconds() < need: time.sleep(10); continue
            job = api("GET", "/api/capcut/worker/next").json().get("job")
            if not job: time.sleep(CFG.get("poll_seconds", 30)); continue
            try: process(job)
            except pyautogui.FailSafeException:
                log("Dihentikan oleh pengguna (tetikus ke penjuru)."); api("POST", f"/api/capcut/worker/fail/{job['id']}", json={"retry": True, "error": "stopped"}); raise
            except Exception as e:
                log(f"  GAGAL #{job['id']}: {e}"); traceback.print_exc(); snap(f"fail-{job['id']}")
                api("POST", f"/api/capcut/worker/fail/{job['id']}", json={"retry": True, "error": str(e)[:300]})
                try: go_home()
                except Exception: pass
        except (KeyboardInterrupt, pyautogui.FailSafeException):
            log("Berhenti."); break
        except SystemExit as e:
            log(str(e)); break
        except Exception as e:
            log(f"Ralat sambungan: {e}"); time.sleep(30)


if __name__ == "__main__":
    if "--test-slots" in sys.argv:  # semak pengesanan slot pada editor yang sedang terbuka
        capcut_window(); print(find_slots(int(sys.argv[-1])))
    else: main()
