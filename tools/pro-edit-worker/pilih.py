# Bantu pilih template Pro Edit dalam CapCut (guna klik yang sama seperti worker.py).
#   python pilih.py cari      → cari setiap genre (landscape & portrait), simpan tangkapan skrin hasil carian
#   python pilih.py tandakan  → buka setiap template dalam pilihan.json, ambil gambar butiran, tanda ★
# Henti segera: gerakkan tetikus ke penjuru kiri atas skrin.
import json, os, sys, time
import pyautogui, pyperclip
import worker as W

OUT = os.path.join(W.LOGS, "pilih")
os.makedirs(OUT, exist_ok=True)
GENRES = [("aksi", "action trailer"), ("seram", "horror trailer"), ("drama", "drama trailer"),
          ("romantik", "romantic trailer"), ("misteri", "mystery trailer"), ("epik", "epic trailer")]
ORIENT_OPT = {"landscape": (302, 190), "portrait": (294, 222)}


def shot(name):
    p = os.path.join(OUT, name + ".png"); pyautogui.screenshot(p); W.log(f"  gambar: {p}"); return p


def search(query, orient):
    W.go_home()
    for i in range(3):
        W.click((82, 224), wait=5, label="Templates")
        if not W.on_home(): break
    W.click((433, 159), wait=6, label="For you")          # chip lain (cth Favorites) mengunci carian
    W.click((295, 124), wait=2, label="Orientation")
    W.click(ORIENT_OPT[orient], wait=4, label=orient)
    W.click((600, 81), wait=1, label="kotak carian")
    pyautogui.hotkey("ctrl", "a"); pyperclip.copy(query); pyautogui.hotkey("ctrl", "v"); time.sleep(0.5)
    pyautogui.press("enter"); time.sleep(12)


def cari():
    for g, q in GENRES:
        for o in ("landscape", "portrait"):
            W.log(f"Cari: {q} ({o})")
            search(q, o)
            shot(f"cari-{g}-{o}")


def tandakan():
    items = json.load(open(os.path.join(W.HERE, "pilihan.json"), encoding="utf-8"))
    done = []
    for n, it in enumerate(items, 1):
        W.log(f"[{n}/{len(items)}] {it['nama']} ({it['genre']}, {it['orientation']})")
        search(it["query"], it["orientation"])
        opened = False
        for attempt in range(2):
            W.click(tuple(it["klik"]), wait=12, label="kad template")
            r, g, b = pyautogui.pixel(1000, 583)  # bahagian teal butang "Use template" (bukan tulisannya)
            if g > 150 and b > 150 and r < 120: opened = True; break
        tag = f"{n:02d}-{it['genre']}-{it['orientation']}"
        if not opened:
            W.log("  butiran tidak terbuka — dilangkau"); shot(f"gagal-{tag}"); it["ditanda"] = False
            pyautogui.press("esc"); time.sleep(1); W.click((1306, 148), wait=3, label="tutup (jika terbuka)")
            done.append(it); json.dump(done, open(os.path.join(OUT, "ditanda.json"), "w", encoding="utf-8"), indent=2, ensure_ascii=False)
            continue
        shot(f"butiran-{tag}-a"); time.sleep(4); shot(f"butiran-{tag}-b"); time.sleep(4); shot(f"butiran-{tag}-c")
        if it.get("tanda", True):
            W.click((954, 583), wait=2, label="★ Favorites")
            shot(f"butiran-{tag}-bintang"); it["ditanda"] = True
        W.click((1306, 148), wait=4, label="tutup butiran")
        done.append(it)
        json.dump(done, open(os.path.join(OUT, "ditanda.json"), "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    W.log("Siap — beritahu Claude.")


if __name__ == "__main__":
    W.capcut_window()
    (cari if (sys.argv[1:] or ["cari"])[0] == "cari" else tandakan)()
