#!/usr/bin/env python3
"""Refaz a geometria de design/tree.json quando um patch muda a árvore. Depois rode assets.py e `poe2lab collect`."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import variant

def geometry():
    text = (variant.TREE / "1_0/tree.lua").read_text()
    radii = [int(x) for x in re.findall(r"=(\d+)", re.search(r"orbitRadii=\{(.*?)\}", text, re.S)[1])]
    angles = {}
    block = re.search(r"orbitAnglesByOrbit=\{(.*?)\n\t\t\},\n\t\torbitRadii", text, re.S)[1]
    for o, body in re.findall(r"\n\t\t\t\[(\d+)\]=\{(.*?)\n\t\t\t\}", block, re.S):
        angles[int(o) - 1] = [float(v) for v in re.findall(r"=([-\d.e]+)", body)]
    groups = {}
    gtext = text[text.index("\tgroups={"):text.index("\tjewelSlots={")]
    for gid, body in re.findall(r"\n\t\t\[(\d+)\]=\{(.*?)\n\t\t\}", gtext, re.S):
        x, y = re.search(r"\bx=([-\d.e]+)", body), re.search(r"\by=([-\d.e]+)", body)
        groups[int(gid)] = (float(x[1]), float(y[1]))
    import math
    ntext = text[text.index("\tnodes={"):text.index("\tspriteCoords={")]
    nodes, edges = {}, {}
    for nid, body in re.findall(r"\n\t\t\[(\d+)\]=\{(.*?)\n\t\t\}", ntext, re.S):
        get = lambda k: (re.search(r'\b%s="((?:[^"\\]|\\.)*)"' % k, body) or [None, None])[1]
        num = lambda k: (re.search(r"\n\t\t\t%s=(-?\d+)" % k, body) or [None, None])[1]
        if num("group") is None:
            continue
        gx, gy = groups[int(num("group"))]
        o, oi = int(num("orbit") or 0), int(num("orbitIndex") or 0)
        a = angles[o][oi] if o in angles and oi < len(angles[o]) else 0
        x, y = gx + math.sin(a) * radii[o], gy - math.cos(a) * radii[o]
        kind = ("keystone" if "isKeystone=true" in body else "notable" if "isNotable=true" in body
                else "jewel" if "isJewelSocket=true" in body else "start" if "classStartIndex" in body
                else "mastery" if "isMastery=true" in body else "small")
        stats = re.search(r"stats=\{(.*?)\n\t\t\t\}", body, re.S)
        nodes[int(nid)] = {"x": round(x), "y": round(y), "k": kind, "n": get("name"), "sid": get("stringId"),
                           "asc": get("ascendancyName"), "g": int(num("group")), "o": o,
                           "s": [s for s in re.findall(r'="((?:[^"\\]|\\.)*)"', stats[1])] if stats else []}
        conn = re.search(r"connections=\{(.*?)\n\t\t\t\}", body, re.S)
        for other, orb in re.findall(r"id=(\d+),\s*orbit=(-?\d+)", conn[1] if conn else ""):
            edges.setdefault(tuple(sorted((int(nid), int(other)))), (int(nid), int(other), int(orb)))
    keep = [e for e in edges.values() if e[0] in nodes and e[1] in nodes]
    return {"nodes": {i: [n["x"], n["y"], n["k"], n["n"], n["s"], n["asc"], n["g"], n["o"]] for i, n in nodes.items()},
            "groups": {g: [round(x), round(y)] for g, (x, y) in groups.items()},
            "radii": radii, "edges": keep}

def main():
    path = ROOT / "design/tree.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    path.write_text(json.dumps({**old, **geometry()}, separators=(",", ":")))

if __name__ == "__main__":
    main()
