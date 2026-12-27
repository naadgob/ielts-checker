"""Makes readable files from the saved answers: python show.py -> view/<model>/<text>.md"""
import json, re
from pathlib import Path
H = Path(__file__).resolve().parent
NAMES = {"task": "Task", "coherence": "Coherence and cohesion", "vocabulary": "Vocabulary", "grammar": "Grammar"}
q = lambda x: f" “{x['text']}” (paragraph {x['paragraph']})" if x else ""
cell = lambda s: s.replace("|", "/").replace("\n", " ")
for file in sorted((H / "answers").glob("*/*_detail.json")):
    d = json.loads(file.read_text(encoding="utf-8")); id = file.stem.replace("_detail", "")
    essay = (H / f"essays/{id}.md").read_text(encoding="utf-8")
    bands = {k: int(v) for k, v in re.findall(r'(\w+)="(\d)"', essay.rsplit("<bands", 1)[1])}
    o = [f"# {id}, {file.parent.name}", "", "## The text", ""]
    o += [f"**{n}.** {t}\n" for n, t in re.findall(r'<paragraph number="(\d+)">(.*?)</paragraph>', essay, re.S)]
    o += ["## In short", "", d["summary"], "", "## Change these first", ""]
    o += [f"{i}. **{p['title']}.** {p['what']}\n   **How:** {p['how']}\n" for i, p in enumerate(d["priorities"], 1)]
    o += ["## Did you answer the question?", "", "| Part | Answered | Comment |", "|---|---|---|"]
    o += [f"| {cell(p['part'])} | {p['answered']} | {cell(p['comment'])} |" for p in d["question"]] + [""]
    for k, c in d["criteria"].items():
        o += [f"## {NAMES[k]}: {bands[k]}", "", c["why"], "", "**Good**", ""] + [f"- {s['text']}{q(s['quote'])}" for s in c["strengths"]]
        o += ["", "**To improve**", ""] + [f"- {s['text']}{q(s['quote'])}\n  - Effect: {s['effect']}\n  - What to do: {s['fix']}" for s in c["weaknesses"]]
        o += ["", f"**For the next band:** {c['next']}", ""]
    o += ["## Paragraph by paragraph", "", "| | Role | Works | Problem | To do |", "|---|---|---|---|---|"]
    o += [f"| {p['number']} | " + " | ".join(cell(p[k] or "–") for k in ("role", "works", "problem", "todo")) + " |" for p in d["paragraphs"]]
    o += ["", f"## Mistakes ({len(d['corrections'])})", "", "| | You wrote | Correct | Why |", "|---|---|---|---|"]
    o += [f"| {'❗' if c['serious'] else ''} | {cell(c['quote']['text'])} | {cell(c['corrected'])} | {cell(c['why'])} |" for c in d["corrections"]]
    o += ["", "## Mistakes that repeat", ""] + [f"- **{p['name']}.** {p['rule']}\n  - In your text: {'; '.join('“' + x['text'] + '”' for x in p['quotes'])}\n  - How to check: {p['check']}" for p in d["patterns"]]
    o += ["", "## Better words", "", "| You wrote | Try | Why |", "|---|---|---|"] + [f"| {cell(v['quote']['text'])} | {cell(', '.join(v['better']))} | {cell(v['why'])} |" for v in d["vocabulary"]]
    o += ["", "## Practice", ""] + [f"{i}. {p['task']} *Trains: {p['goal']}*" for i, p in enumerate(d["practice"], 1)]
    out = H / "view" / file.parent.name / f"{id}.md"; out.parent.mkdir(parents=True, exist_ok=True); out.write_text("\n".join(o) + "\n", encoding="utf-8")
print("view/ is ready")
