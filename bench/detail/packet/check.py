"""Checks the saved answers: shape, exact quotes, limits. python check.py"""
import json, re
from pathlib import Path
from jsonschema import validators

HERE = Path(__file__).resolve().parent
PRICE = {"sonnet": (2, 10), "terra": (1, 5), "luna": (.1, .5), "sol": (2, 10)}
schema = json.loads((HERE / "schemas/detail.json").read_text(encoding="utf-8"))
valid = validators.validator_for(schema)(schema)


def quotes(node, where=""):
    if isinstance(node, dict):
        if set(node) == {"paragraph", "text"}:
            yield where, node
        else:
            for key, value in node.items():
                yield from quotes(value, f"{where}.{key}")
    elif isinstance(node, list):
        for value in node:
            yield from quotes(value, where)


def strings(node):
    if isinstance(node, dict):
        for key, value in node.items():
            if not (key == "quote" or key == "quotes"):
                yield from strings(value)
    elif isinstance(node, list):
        for value in node:
            yield from strings(value)
    elif isinstance(node, str):
        yield node


for folder in sorted(p for p in (HERE / "answers").iterdir() if p.is_dir()):
    files = sorted(p for p in folder.glob("*.json") if not p.name.endswith(".usage.json"))
    if not files:
        continue
    print(f"\n{folder.name}: {len(files)}")
    cost = []
    for file in files:
        essay = (HERE / "essays" / file.name.replace("_detail.json", ".md")).read_text(encoding="utf-8")
        paragraphs = {int(n): t for n, t in re.findall(r'<paragraph number="(\d+)">(.*?)</paragraph>', essay, re.S)}
        try:
            answer = json.loads(file.read_text(encoding="utf-8"))
        except ValueError:
            print(f"  {file.name}: not JSON"); continue
        if not valid.is_valid(answer):
            print(f"  {file.name}: wrong shape"); continue
        found = list(quotes(answer))
        lost = [(w, q["text"]) for w, q in found if q["text"] not in paragraphs.get(q["paragraph"], "")]
        c = answer["corrections"]
        same = [x["quote"]["text"] for x in c if x["quote"]["text"].strip() == x["corrected"].strip()]
        long = [x["corrected"] for x in c if len(x["corrected"].split()) > 12]
        bands = [s[:90] for s in strings(answer) if re.search(r"\bband \d", s, re.I)]
        words = sum(len(s.split()) for s in strings(answer))
        notes = [len(answer["criteria"][k][side]) for k in answer["criteria"] for side in ("strengths", "weaknesses")]
        skipped = set(paragraphs) - {p["number"] for p in answer["paragraphs"]}
        print(f"  {file.stem}: {words} words, strengths/weaknesses {notes}, corrections {len(c)}, patterns {len(answer['patterns'])}, "
              f"vocabulary {len(answer['vocabulary'])}, quotes {len(found) - len(lost)}/{len(found)}"
              + "".join(f"\n     {name}: {items}" for name, items in (("lost", lost), ("same", same), ("long", long), ("band named", bands), ("no paragraph", skipped)) if items))
        usage = file.with_name(file.stem + ".usage.json")
        if usage.exists():
            u = json.loads(usage.read_text())
            i, o = PRICE[folder.name.split("-")[0]]
            cost.append((u["input"] * i + u["output"] * o) / 1e6)
    if cost:
        print(f"  one analysis costs ${sum(cost) / len(cost):.3f}")
