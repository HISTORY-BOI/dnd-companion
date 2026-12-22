#!/usr/bin/env python3
"""Write `page: N` (printed PHB 2024 page) into the §1 libraries of dnd-companion.html.

Input: rules/phb2024/pages.json from tools/find-pages.py (keys like "spells:Fireball",
"classes:Rogue:Assassin:Assassinate"). Inserts `page: N,` right after an entry's `name`, or
updates an existing one, so it can be re-run any time. Touches only the library blocks.
Then run `node tests/dump-data.js` to refresh data/phb2024/*.json.

Usage:  python3 tools/apply-pages.py            (from the repo root)
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(ROOT, "dnd-companion.html")
pages = json.load(open(os.path.join(ROOT, "rules", "phb2024", "pages.json")))
src = open(HTML, encoding="utf-8").read()

# name: "X",  (or name:"X", in the column-aligned weapon/armor tables) + optional existing page
NAME = re.compile(r'(name:\s*"((?:[^"\\]|\\.)*)",)(\s*page:\s*\d+,)?')
applied, missing = 0, []

def set_page(line, key):
    global applied
    m = NAME.search(line)
    if not m: return line
    if key not in pages:
        missing.append(key); return line
    tight = ':"' in m.group(1)                      # keep the weapon/armor tables' compact style
    page = f' page:{pages[key]},' if tight else f' page: {pages[key]},'
    applied += 1
    return line[:m.start()] + m.group(1) + page + line[m.end():]

def block(name, closer):
    start = src.index(f"const {name} = ")
    end = src.index("\n" + closer, start)
    return start, end

out = src
for lib, kind, closer in (("WEAPON_LIBRARY", "weapons", "];"), ("ARMOR_LIBRARY", "armor", "];"),
                          ("SPELL_LIBRARY", "spells", "];"), ("FEAT_LIBRARY", "feats", "];"),
                          ("BACKGROUND_LIBRARY", "backgrounds", "];"), ("SPECIES_LIBRARY", "species", "];"),
                          ("CLASS_LIBRARY", "classes", "};")):
    s, e = block(lib, closer)
    s2 = out.index(f"const {lib} = "); e2 = out.index("\n" + closer, s2)
    lines = out[s2:e2].split("\n")
    cls = sub = None
    for i, line in enumerate(lines):
        if kind == "classes":
            m = re.match(r"^  ([A-Z][A-Za-z]+): \{", line)
            if m: cls, sub = m.group(1), None; continue
            m = re.match(r'^      "?([A-Z][A-Za-z\' ]+?)"?: \[', line)
            if m: sub = m.group(1); continue
            if re.match(r"^\s+\{ level: \d+, name:", line):
                n = NAME.search(line).group(2)
                lines[i] = set_page(line, f"classes:{cls}:{sub}:{n}" if sub else f"classes:{cls}:{n}")
        elif re.match(r"^  \{ ?name:", line):       # top-level entries only (not species traits)
            lines[i] = set_page(line, f"{kind}:{NAME.search(line).group(2)}")
    out = out[:s2] + "\n".join(lines) + out[e2:]

open(HTML, "w", encoding="utf-8").write(out)
print(f"page set on {applied} entries" + (f"; no page for {len(missing)}:" if missing else ""))
for k in missing: print("  MISS", k)
sys.exit(1 if missing else 0)
