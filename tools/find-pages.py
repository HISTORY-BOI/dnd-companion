#!/usr/bin/env python3
"""Find the printed PHB 2024 page for every library entry.

Reads the LOCAL text cache in rules/phb2024/text/pdfNNN.txt (one file per PDF page, made with
pdftotext; printed page = PDF page + 1 — see CLAUDE.md) and the machine-readable libraries in
data/phb2024/*.json (from tests/dump-data.js). Writes rules/phb2024/pages.json and prints misses.

Sources, most reliable first:
  * the book's index   ("Acid Splash spell, 239", "Alert feat, 200", "Acolyte background, 178")
  * the table of contents ("Rogue ..... 128", "Elf ..... 189", "Assassin ..... 133")
  * headings inside a class/subclass page range ("LEVEL 7: EVASION")
  * the equipment chapter tables (weapons, armor)

Usage:  python3 tools/find-pages.py            (from the repo root)
"""
import json, os, re, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXT = os.path.join(ROOT, "rules", "phb2024", "text")
DATA = os.path.join(ROOT, "data", "phb2024")

pages = {}  # printed page -> text
for f in glob.glob(os.path.join(TEXT, "pdf*.txt")):
    pdf = int(re.search(r"pdf(\d+)", f).group(1))
    pages[pdf + 1] = open(f, encoding="utf-8", errors="replace").read()

def norm(s):
    """Letters and digits only, lower case: survives the OCR's stray spaces and punctuation."""
    s = s.replace("’", "'")
    return re.sub(r"[^a-z0-9]", "", s.lower())

OCR_DIGITS = str.maketrans({"O": "0", "o": "0", "D": "0", "l": "1", "I": "1", "i": "1", "S": "5", "s": "5", "B": "8", "Z": "2"})
def page_num(tok):
    t = re.sub(r"\s+", "", tok).translate(OCR_DIGITS)
    return int(t) if t.isdigit() else None

# --- the index: "<Name> <kind>, <page>" ---------------------------------------------------
# Entries wrap onto a second line and the OCR splits words ("s pell", "fe at"), so the index is
# matched as ONE stream of letters/digits: "Fire Bolt s pell , 274" -> "fireboltspell274".
INDEX_STREAM = "".join(norm(pages.get(p, "")) for p in range(370, 390))
IDX_DIGITS = str.maketrans({"o": "0", "d": "0", "l": "1", "i": "1", "s": "5", "b": "8", "z": "2"})
def index_page(name, kind):
    key = re.escape(norm(name)) + kind + r"([0-9olisbzd]{3})"
    # preceded by the previous entry's page number (a digit) — avoids "bane" inside "elementalbane"
    m = re.search(r"(?<=[0-9])" + key, INDEX_STREAM) or re.search(key, INDEX_STREAM)
    if not m: return None
    n = int(m.group(1).translate(IDX_DIGITS)) if m.group(1).translate(IDX_DIGITS).isdigit() else None
    return n if n and 30 <= n <= 370 else None

# --- table of contents: "<Name> ..... <page>" ---------------------------------------------
toc = []  # [(norm name, page)] in book order
for p in (3, 4):
    for line in pages.get(p, "").splitlines():
        m = re.match(r"^(.+?)\s*\.{2,}[\s.]*([0-9OoDlIiSsBZ ]{1,5})\s*$", line.strip())
        if m:
            n = page_num(m.group(2))
            if n: toc.append((norm(m.group(1)), n))
toc_page = {}
for name, n in toc:
    toc_page.setdefault(name, n)
def toc_range(name):
    """Pages from a TOC entry up to (not incl.) the next TOC entry with a higher page."""
    key = norm(name)
    if key not in toc_page: return None
    start = toc_page[key]
    nxt = min([n for _, n in toc if n > start] or [start + 12])
    return start, max(start, nxt - 1)

def find_heading(regex, lo, hi):
    for p in range(lo, hi + 1):
        if re.search(regex, norm(pages.get(p, ""))): return p
    return None

data = {k: json.load(open(os.path.join(DATA, k + ".json"))) for k in
        ("weapons", "armor", "spells", "feats", "backgrounds", "species", "classes")}
found, misses = {}, []
def put(key, page):
    if page: found[key] = page
    else: misses.append(key)

# spells / feats / backgrounds: the index
# fallback when the index line is too garbled: the heading + its subtitle in the chapter
#   "LIGHTNING BOLT / Level 3 Evocation (...)"  "DANCING LIGHTS / Illusion Cantrip (...)"
#   "BOON OF FATE / Epic Boon Feat"
def heading_page(name, after, lo, hi):
    return find_heading(re.escape(norm(name)) + after, lo, hi)
for sp in data["spells"]:
    put("spells:" + sp["name"], index_page(sp["name"], "spell")
        or heading_page(sp["name"], r"(level[0-9lij]|[a-z]{4,12}cantrip)", 236, 345))
for ft in data["feats"]:
    base = re.sub(r"\s*\((feat|fighting style)\)\s*$", "", ft["name"], flags=re.I)
    put("feats:" + ft["name"], index_page(base, "feat")
        or heading_page(base, r"(origin|general|fightingstyle|epicboon)feat", 198, 212))
for bg in data["backgrounds"]:
    put("backgrounds:" + bg["name"], index_page(bg["name"], "background") or toc_page.get(norm(bg["name"])))

# species: TOC
for sp in data["species"]:
    put("species:" + sp["name"], toc_page.get(norm(sp["name"])))

# equipment tables: first page in chapter 6 whose table lists the item
# The table page must carry the table's own column header — the illustration pages before
# it name the same items in captions (verified on the page images: armor art 218, table 219).
def table_page(name, header, lo=212, hi=232):
    key = norm(name)
    for p in range(lo, hi + 1):
        t = norm(pages.get(p, ""))
        if key in t and header in t: return p
    return None
for w in data["weapons"]:
    put("weapons:" + w["name"], table_page(w["name"], "martialmeleeweapons"))
for a in data["armor"]:
    put("armor:" + a["name"], table_page(a["name"], "armorclass"))

# class & subclass features: "LEVEL <n>: <NAME>" inside the class / subclass page range
def feature_name_variants(name):
    base = re.sub(r"\s*\([^)]*\)\s*$", "", name)          # "Lay On Hands (1)" → "Lay On Hands"
    yield base
    if ":" in base: yield base.split(":")[0]               # "Cunning Strike: Poison" → "Cunning Strike"
for cls, entry in data["classes"].items():
    crange = toc_range(cls)
    sub_names = list((entry.get("subclasses") or {}).keys())
    sub_starts = sorted(toc_page[norm(s)] for s in sub_names if norm(s) in toc_page)
    class_end = (min(sub_starts) - 1) if sub_starts else (crange[1] if crange else None)
    for f in entry["features"]:
        p = None
        if crange:
            for v in feature_name_variants(f["name"]):
                p = find_heading(r"level%d%s" % (f["level"], norm(v)), crange[0], class_end or crange[1]) \
                    or find_heading(norm(v), crange[0], class_end or crange[1])
                if p: break
        put(f"classes:{cls}:{f['name']}", p)
    for sub, feats in (entry.get("subclasses") or {}).items():
        srange = toc_range(sub)
        for f in feats:
            p = None
            if srange:
                for v in feature_name_variants(f["name"]):
                    p = find_heading(r"level%d%s" % (f["level"], norm(v)), *srange) or find_heading(norm(v), *srange)
                    if p: break
                p = p or srange[0]   # subclass spell lists etc.: the subclass's first page
            put(f"classes:{cls}:{sub}:{f['name']}", p)

# Headings the OCR mangled beyond matching — looked up by hand (PDF page + 1).
MANUAL = {
    "spells:Longstrider": 293,                      # "L0NGSTRIDER"                    pdf292
    "spells:Melf's Acid Arrow": 297,                # "M ELF 1 S ACID ARROW"           pdf296
    "spells:Protection from Evil and Good": 309,    # "PROTECTION FROM EVIL A ND Goon" pdf308
    "feats:Boon of Irresistible Offense (feat)": 211,  # "BOON O F ) RRES I STinLE OFFENSE" pdf210
}
for k, v in MANUAL.items():
    if k in misses: misses.remove(k)
    found.setdefault(k, v)

out = os.path.join(ROOT, "rules", "phb2024", "pages.json")
json.dump(found, open(out, "w"), indent=1, sort_keys=True)
print(f"found {len(found)}, missed {len(misses)} -> {os.path.relpath(out, ROOT)}")
for m in misses: print("  MISS", m)
