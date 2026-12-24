#!/usr/bin/env python3
"""Rebuilds the art of the passive tree (Path of Building sprites) and of the atlas (poe2db) after a game patch."""
import io, json, re, shutil, sqlite3, time, urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "ui/img"
DB = sqlite3.connect(ROOT / "vendor/third/poe2brain/data/poe2.sqlite")
TREE = ROOT / "vendor/pob/src/TreeData/1_0"
SHEETS = ["skills.webp", "frame.webp", *sorted(p.name for p in TREE.glob("background-*.webp"))]
CDN = "https://cdn.poe2db.tw/image/Art/"
AGENT = {"User-Agent": "exileway (+https://github.com/Danzokka/exileway)"}

def get(url):
    time.sleep(0.15)
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=30) as r:
        return r.read()

def atlas():
    rows = DB.execute("select node_id, icon from atlas_nodes").fetchall()
    tiles, coords = [], {}
    for nid, icon in rows:
        url = CDN + re.sub(r"^Art/", "", icon).replace(".dds", ".webp")
        try:
            tiles.append((nid, Image.open(io.BytesIO(get(url))).convert("RGBA").resize((64, 64))))
        except Exception as e:
            print("no atlas icon:", nid, e)
    cols = 20
    sheet = Image.new("RGBA", (cols * 64, (len(tiles) + cols - 1) // cols * 64))
    for i, (nid, im) in enumerate(tiles):
        sheet.paste(im, (i % cols * 64, i // cols * 64))
        coords[nid] = [i % cols * 64, i // cols * 64, 64, 64]
    sheet.save(OUT / "atlas.webp", quality=88)
    return coords

def lua_block(text, key):
    start = text.index(f'\t\t["{key}"]={{')
    end = text.index("\n\t\t}", start)
    return {k: [int(x), int(y), int(w), int(h)] for k, h, w, x, y in re.findall(
        r'\n\t\t\t\[?"?([^"\]=\n]+)"?\]?=\{\s*h=(\d+),\s*w=(\d+),\s*x=(\d+),\s*y=(\d+)', text[start:end])}

def tree_art():
    text = (TREE / "tree.lua").read_text()
    sprites = {sheet: lua_block(text, sheet) for sheet in SHEETS}
    folder = OUT / "tree"
    folder.mkdir(parents=True, exist_ok=True)
    for sheet in SHEETS:
        shutil.copy(TREE / sheet, folder / sheet)
    Image.open(TREE / "group-background.webp").crop((2000, 0, 4000, 2000)).save(folder / "center.webp", quality=90)
    ntext = text[text.index("\tnodes={"):text.index("\tspriteCoords={")]
    icons = {int(n): i for n, i in re.findall(r'\n\t\t\[(\d+)\]=\{(?:(?!\n\t\t\}).)*?\n\t\t\ticon="([^"]+)"', ntext, re.S)}
    overlays = {int(n): o for n, o in re.findall(r'\n\t\t\[(\d+)\]=\{(?:(?!\n\t\t\}).)*?nodeOverlay=\{\s*alloc="([^"]+)"', ntext, re.S)}
    asc = {}
    for m in re.finditer(r'background=\{\s*height=\d+,\s*image="([^"]+)",\s*section="AscendancyBackground",\s*width=(\d+),\s*x=([-\d.]+),\s*y=([-\d.]+)\s*\},\s*id="([^"]+)"', text):
        asc[m[5]] = {"image": m[1], "r": int(m[2]), "x": float(m[3]), "y": float(m[4])}
    return {"sprites": sprites, "icons": icons, "overlays": overlays, "asc": asc}

def main():
    OUT.mkdir(exist_ok=True)
    tree = json.loads((ROOT / "ui/tree.json").read_text())
    tree["art"] = tree_art()
    (ROOT / "ui/tree.json").write_text(json.dumps(tree, separators=(",", ":")))
    at = json.loads((ROOT / "ui/atlas.json").read_text())
    coords = atlas()
    for n in at:
        n["i"] = coords.get(n["id"])
    (ROOT / "ui/atlas.json").write_text(json.dumps(at, separators=(",", ":")))
    print(len(tree["art"]["asc"]), "ascendancies,", len(coords), "atlas nodes")

if __name__ == "__main__":
    main()
