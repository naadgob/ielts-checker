"""Builds the packet with detailed analysis requests: python -P bench/detail/build.py <packet 1> <packet 2> <out>"""
import csv, json, pathlib, re, shutil, sys
one, two, out = map(pathlib.Path, sys.argv[1:4])
here = pathlib.Path(__file__).resolve().parent
graded = here.parents[1] / "graded"
ids = ["O-2", "T2-07", "B-10922", "T2-01", "T2-06", "T1-04", "T1-07", "T1-03"]
slots = {
    1: dict(TEXT="an IELTS Academic Writing Task 1 answer", GIVEN="task, the picture the student saw, the answer",
            FIRST_READING="compare every number, name, date and trend with the picture, look for a clear overview, and check which main features are missing.",
            PARTS="""question: the main things a full answer to this task needs: the overview, and each main feature or comparison in the picture.
- part: the thing, in a few words.
- answered: "fully", "partly" or "no".
- comment: how the text covers it, or what is missing. Say what the picture shows if a number or a trend is wrong. The student read a line or bar chart by eye, so a small difference is not a mistake."""),
    2: dict(TEXT="an IELTS Writing Task 2 essay", GIVEN="question, the essay",
            FIRST_READING="which parts of the question are answered, what the position is, how each main idea is explained and supported.",
            PARTS="""question: every part of the question, one entry each. The student's own position is one more part if the question asks for it.
- part: the part of the question, in a few words.
- answered: "fully", "partly" or "no".
- comment: how the essay answers it, or what is missing."""),
}
S, N = {"type": "string"}, {"type": "null"}
obj = lambda **p: {"type": "object", "properties": p, "required": list(p), "additionalProperties": False}
arr = lambda item: {"type": "array", "items": item}
maybe = lambda item: {"anyOf": [item, N]}
quote = obj(paragraph={"type": "integer"}, text=S)
criterion = obj(why=S, strengths=arr(obj(text=S, quote=maybe(quote))),
                weaknesses=arr(obj(text=S, quote=maybe(quote), effect=S, fix=S)), next=S)
schema = obj(
    summary=S, priorities=arr(obj(title=S, what=S, how=S)),
    question=arr(obj(part=S, answered={"type": "string", "enum": ["fully", "partly", "no"]}, comment=S)),
    criteria=obj(task=criterion, coherence=criterion, vocabulary=criterion, grammar=criterion),
    paragraphs=arr(obj(number={"type": "integer"}, role=S, works=maybe(S), problem=maybe(S), todo=maybe(S))),
    corrections=arr(obj(quote=quote, corrected=S, why=S, type=S,
                        criterion={"type": "string", "enum": ["coherence", "vocabulary", "grammar"]}, serious={"type": "boolean"})),
    patterns=arr(obj(name=S, rule=S, quotes=arr(quote), check=S)),
    vocabulary=arr(obj(quote=quote, better=arr(S), why=S)), practice=arr(obj(task=S, goal=S)))

bands = {}
for file in (graded / "runs/results.subscription.jsonl", graded / "new/runs/results.subscription.jsonl"):
    for line in open(file, encoding="utf-8"):
        r = json.loads(line)
        if r["model"] == "sonnet" and r["variant"] == "balanced" and r["effort"] == "medium" and r["repeat"] == 1 and not r["anchors"] and not r.get("error"):
            bands[r["essay"]] = r["bands"]
for name in ("prompts", "essays", "pictures", "schemas", "answers"):
    (out / name).mkdir(parents=True, exist_ok=True)
for task, slot in slots.items():
    source = (one / f"prompts/balanced-task{task}.md").read_text(encoding="utf-8")
    start = re.search(r"^task \(Task", source, re.M).start()
    criteria = source[start:source.index("## Feedback")].strip()
    text = (here / "analysis.md").read_text(encoding="utf-8")
    for key, value in {**slot, "CRITERIA": criteria}.items():
        text = text.replace("{" + key + "}", value)
    assert not re.search(r"\{[A-Z_]+\}", text)
    (out / f"prompts/detail-task{task}.md").write_text(text, encoding="utf-8", newline="\n")
(out / "schemas/detail.json").write_text(json.dumps(schema), encoding="utf-8")
rows = []
for id in ids:
    source = one if id.startswith("T") else two
    given = " ".join(f'{k}="{bands[id][k]}"' for k in ("task", "coherence", "vocabulary", "grammar"))
    text = (source / f"essays/{id}.md").read_text(encoding="utf-8").rstrip() + f"\n<bands {given} />\n"
    (out / f"essays/{id}.md").write_text(text, encoding="utf-8", newline="\n")
    picture = next((p for p in (one / "pictures").glob(id + ".*")), None)
    if picture:
        shutil.copyfile(picture, out / "pictures" / picture.name)
    assert bool(picture) == id.startswith("T1")
    rows.append([f"{id}_detail", f"prompts/detail-task{1 if picture else 2}.md", f"essays/{id}.md", f"pictures/{picture.name}" if picture else "", "schemas/detail.json"])
with open(out / "requests.csv", "w", encoding="utf-8", newline="") as file:
    csv.writer(file).writerows([["request", "prompt", "essay", "picture", "schema"], *rows])
print(len(rows), "requests", out)
