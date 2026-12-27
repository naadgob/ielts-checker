"""Terra on 33 requests with three levels of effort. Same launch method as in the first run.
python run.py --check            checks files, sends nothing
python run.py --limit 3          sends 3 requests
python run.py --sol              the same 33 requests for Sol, medium only (works with --check and --limit)
python run.py [--workers 3]      sends everything not saved yet: bands on 30 texts, then 3 full analyses"""
import argparse
import base64
import csv
import json
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Event

from jsonschema import validators

from ielts_probe import AppServer

PACKET = Path(__file__).resolve().parent
MODELS = {"terra": "gpt-6.1-terra", "sol": "gpt-6.2-sol"}
RUNS = {"terra-medium": "medium", "terra-high": "high", "terra-xhigh": "xhigh"}
SOL = {"sol-medium": "medium"}
TOKENS = {"input": "inputTokens", "output": "outputTokens", "reasoning": "reasoningOutputTokens"}


def load(row):
    text = lambda name: (PACKET / name).read_text(encoding="utf-8")
    image = None
    if row["picture"]:
        image = "data:image/png;base64," + base64.b64encode((PACKET / row["picture"]).read_bytes()).decode("ascii")
    return text(row["prompt"]), text(row["essay"]), image, json.loads(text(row["schema"]))


def save(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    staged = path.with_name(path.name + ".part")
    staged.write_text(text, encoding="utf-8", newline="")
    staged.replace(path)


def fits(answer, schema):
    try:
        return validators.validator_for(schema)(schema).is_valid(json.loads(answer))
    except ValueError:
        return False


def send(server, run, row):
    prompt, essay, image, schema = load(row)
    for attempt in (1, 2):
        answer, usage, refused = server.grade(MODELS[run.split("-")[0]], prompt, essay, image, schema, mode="developer", effort=run.split("-")[1])
        valid = fits(answer, schema)
        print(run, row["request"], f"attempt={attempt} valid={valid} refusal={refused}", flush=True)
        if valid:
            break
    used = {key: (usage or {}).get(name) for key, name in TOKENS.items()}
    folder = PACKET / "answers" / run
    if all(type(value) is int for value in used.values()):
        save(folder / f"{row['request']}.usage.json", json.dumps(used))
    save(folder / f"{row['request']}.json", answer)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--sol", action="store_true")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--workers", type=int, default=3, choices=range(1, 9))
    args = parser.parse_args()
    with (PACKET / "requests.csv").open(encoding="utf-8", newline="") as file:
        rows = list(csv.DictReader(file))
    for row in rows:
        load(row)
    runs = SOL if args.sol else RUNS
    ready = lambda run, row: (PACKET / "answers" / run / f"{row['request']}.json").is_file()
    # Text by text, so that an unfinished run still has all three levels on the same texts.
    left = [(run, row) for row in rows for run in runs if not ready(run, row)]
    print(f"Files are fine. Saved {len(runs) * len(rows) - len(left)}, left {len(left)}.", flush=True)
    if args.check:
        return
    left = left[:args.limit]
    stop = Event()

    def work(part):
        with tempfile.TemporaryDirectory(prefix="ielts-clean-", ignore_cleanup_errors=True) as empty:
            server = None
            try:
                server = AppServer(empty, stop=stop)
                for item in part:
                    if stop.is_set():
                        break
                    send(server, *item)
            except Exception as error:
                if not stop.is_set():
                    print(f"STOP: {error}", flush=True)
                    stop.set()
            finally:
                if server is not None:
                    server.close()

    count = min(args.workers, len(left))
    if count:
        with ThreadPoolExecutor(max_workers=count) as pool:
            list(pool.map(work, (left[i::count] for i in range(count))))
    print("Saved in total:", {run: sum(ready(run, row) for row in rows) for run in runs}, flush=True)
    if stop.is_set():
        raise SystemExit(2)


if __name__ == "__main__":
    main()
