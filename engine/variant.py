"""Aplica a árvore de um arquivo .build (planner do jogo) sobre um XML do PoB."""
import json, re
from pathlib import Path

TREE = Path(__file__).resolve().parent.parent / "vendor/pob/src/TreeData"

def node_numbers(version):
    text = (TREE / version / "tree.lua").read_text()
    nodes = {}
    for num, body in re.findall(r"\n\t\t\[(\d+)\]=\{(.*?)\n\t\t\}", text, re.S):
        sid = re.search(r'stringId="([^"]+)"', body)
        if sid:
            nodes[sid[1]] = num
    return nodes

def with_tree(xml_path, build_file, out_path):
    xml = Path(xml_path).read_text()
    nodes = node_numbers(re.search(r'treeVersion="([^"]+)"', xml)[1])
    passives = json.loads(Path(build_file).read_text())["passives"]
    missing = [p["id"] for p in passives if p["id"] not in nodes]
    ids = ",".join(nodes[p["id"]] for p in passives if p["id"] in nodes)
    Path(out_path).write_text(re.sub(r'(<Spec [^>]*?nodes=")[^"]*', lambda m: m[1] + ids, xml, count=1))
    return missing
