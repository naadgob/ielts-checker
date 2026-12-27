"""Draws the Task 1 charts and maps: content/task1/tasks/*.json -> public/task1/*.svg.

One canvas unit is one pixel at the natural width of a file. Tables and processes stay page markup.
"""

import hashlib
import io
import json
import math
import re
import tempfile
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

from matplotlib import pyplot as plt
from matplotlib.font_manager import FontProperties
from matplotlib.patches import Circle, Polygon, Rectangle, Wedge
from matplotlib.textpath import TextToPath
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = Path(__file__).resolve().parent / "fonts"
TASKS = ROOT / "content" / "task1" / "tasks"
OUT = ROOT / "public" / "task1"
MANIFEST = ROOT / "content" / "task1" / "drawings.json"

matplotlib.rcParams.update({"svg.fonttype": "path", "svg.hashsalt": "ielts-task1"})

# Text stays at least 14px on a 480px file shown near its size, and 12px on a 340px file at 288px.
SIZES = {"wide": (480, 15), "narrow": (340, 14.5)}
THEMES = ("light", "dark")

SERIES = {
    "light": ["#2456A6", "#E0701A", "#12876F", "#8A4FB5", "#A87900"],
    "dark": ["#5B8FE8", "#E06A1C", "#21AE93", "#A874DC", "#C09010"],
}
OTHER = {"light": "#6B7480", "dark": "#8B95A3"}
# fill, outline, detail
GROUND = {
    "light": {
        "water": ("#BFE0F5", "#3C7FA8"), "trees": ("#D9ECCB", "#5E8A4C"), "open": ("#E8F3D8", "#7FA05E"),
        "road": ("#CDD2D8", "#8A929C"), "building": ("#F5CE97", "#9C5F17"), "crown": "#3F8A4B",
    },
    "dark": {
        "water": ("#153F59", "#5A9CC4"), "trees": ("#20372A", "#6C9A62"), "open": ("#28371F", "#7C9A58"),
        "road": ("#3F4651", "#737D8B"), "building": ("#664420", "#DDA45C"), "crown": "#4C9A5C",
    },
}


def colours(theme):
    """The colours of the page, read from the style sheet so that they cannot drift apart."""
    css = (ROOT / "src" / "app" / "globals.css").read_text(encoding="utf-8")
    pick = 1 if theme == "light" else 2
    return {name: re.search(rf"--{name}: light-dark\((#\w+), (#\w+)\)", css).group(pick)
            for name in ("ink", "soft", "rule", "edge", "page")}


FACES = {False: FONTS / "Commissioner-Regular.ttf", True: FONTS / "Commissioner-SemiBold.ttf"}


def name_apart(folder):
    """Both files carry one PostScript name, and the SVG keys its glyphs by it: the bold gets its own."""
    face = TTFont(FACES[True])
    for record in face["name"].names:
        if record.nameID == 6:
            record.string = "Commissioner-SemiBold"
    FACES[True] = Path(folder) / "bold.ttf"
    face.save(FACES[True])


def font(size, bold=False):
    return FontProperties(fname=FACES[bold], size=size)


def width_of(text, size, bold=False):
    return TextToPath().get_text_width_height_descent(text, font(size, bold), ismath=False)[0]


def wrap(text, limit, size, bold=False):
    lines = []
    for word in text.split(" "):
        if lines and width_of(lines[-1] + " " + word, size, bold) <= limit:
            lines[-1] += " " + word
        else:
            lines.append(word)
    return lines


def luminance(colour):
    parts = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = [p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4 for p in parts]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


class Canvas:
    """Keeps what to draw until the height is known."""

    def __init__(self, width, size, theme):
        self.width, self.size, self.theme = width, size, theme
        self.colour = colours(theme)
        self.marks = []
        self.boxes = []

    def patch(self, patch):
        self.marks.append(lambda ax: ax.add_patch(patch))

    def line(self, xs, ys, **style):
        self.marks.append(lambda ax: ax.plot(xs, ys, **{"solid_capstyle": "butt", "clip_on": False, **style}))

    def text(self, x, y, text, anchor="left", colour="ink", bold=False):
        """y is the middle of the letters."""
        size = self.size
        wide = width_of(text, size, bold)
        start = x - wide * {"left": 0, "center": 0.5, "right": 1}[anchor]
        self.boxes.append((start, y - size * 0.5, start + wide, y + size * 0.5, text))
        self.marks.append(lambda ax: ax.text(start, y + size * 0.36, text, color=self.colour.get(colour, colour),
                                             fontproperties=font(size, bold), ha="left", va="baseline"))

    def save(self, path, height):
        height = math.ceil(height)
        for i, (x0, y0, x1, y1, text) in enumerate(self.boxes):
            assert x0 >= -0.5 and x1 <= self.width + 0.5 and y0 >= -0.5 and y1 <= height + 0.5, f"{path.name}: {text} is outside"
            for u0, v0, u1, v1, other in self.boxes[i + 1:]:
                assert not (x0 < u1 and u0 < x1 and y0 < v1 - 1 and v0 < y1 - 1), f"{path.name}: {text} covers {other}"
        fig = plt.figure(figsize=(self.width / 72, height / 72), dpi=72)
        ax = fig.add_axes((0, 0, 1, 1))
        ax.set_xlim(0, self.width)
        ax.set_ylim(height, 0)
        ax.axis("off")
        for mark in self.marks:
            mark(ax)
        out = io.StringIO()
        fig.savefig(out, format="svg", transparent=True, metadata={"Date": None, "Creator": None})
        plt.close(fig)
        svg = "\n".join(line.rstrip() for line in out.getvalue().splitlines()) + "\n"
        path.write_bytes(svg.encode("utf-8"))
        return {"width": self.width, "height": height}


def round_step(top):
    raw = top / 5
    unit = 10 ** math.floor(math.log10(raw))
    return next(f * unit for f in (1, 2, 5, 10) if f * unit >= raw)


def number(value):
    return f"{value:g}"


def axes(c, visual, top_of_plot, plot_height, right):
    """The grid with its numbers. Returns the left edge, the right edge and the height of a value."""
    peak = max(v for s in visual["series"] for v in s["values"])
    step = round_step(peak)
    top = math.ceil(peak / step) * step
    left = width_of(number(top), c.size) + 8
    end = c.width - right

    def at(value):
        return top_of_plot + plot_height * (1 - value / top)

    for i in range(round(top / step) + 1):
        value = i * step
        c.line([left, end], [at(value)] * 2, color=c.colour["rule" if i else "edge"], linewidth=1, zorder=0.5 if i else 2)
        c.text(left - 6, at(value), number(value), "right", "soft")
    return left, end, at


def under(c, labels, centres, limit, y):
    """The names under the axis, wrapped to their places. Returns the bottom."""
    bottom = y
    for label, x in zip(labels, centres):
        for i, part in enumerate(wrap(label, limit, c.size)):
            c.text(x, y + i * (c.size + 3), part, "center", "soft")
            bottom = max(bottom, y + i * (c.size + 3))
    return bottom + c.size * 0.5 + 4


def spread(wanted, gap):
    """Moves the positions apart so that none is nearer than gap, each group staying around its middle."""
    groups = [[w] for w in sorted(wanted)]
    place = lambda group: [sum(group) / len(group) + (i - (len(group) - 1) / 2) * gap for i in range(len(group))]
    i = 0
    while i < len(groups) - 1:
        if place(groups[i + 1])[0] - place(groups[i])[-1] < gap:
            groups[i:i + 2] = [groups[i] + groups[i + 1]]
            i = max(i - 1, 0)
        else:
            i += 1
    return [y for group in groups for y in place(group)]


def draw_line(c, visual):
    size = c.size
    series = visual["series"]
    c.text(0, size * 0.6, visual["yTitle"], colour="soft")
    top = size + 16
    plot = 232 if c.width > 400 else 220
    right = max(width_of(s["name"], size, True) for s in series) + 16
    left, end, at = axes(c, visual, top, plot, right)
    xs = [left + 20 + i * (end - left - 28) / (len(visual["x"]) - 1) for i in range(len(visual["x"]))]
    bottom = under(c, visual["x"], xs, xs[1] - xs[0] - 6, top + plot + size)
    for i, s in enumerate(series):
        c.line(xs, [at(v) for v in s["values"]], color=SERIES[c.theme][i], linewidth=2.5,
               marker=("o", "s", "^")[i], markersize=9 if i != 1 else 8, markeredgecolor=c.colour["page"],
               markeredgewidth=1.5)
    order = sorted(range(len(series)), key=lambda i: at(series[i]["values"][-1]))
    for i, y in zip(order, spread([at(series[i]["values"][-1]) for i in order], size + 3)):
        real = at(series[i]["values"][-1])
        if abs(y - real) > 3:
            c.line([xs[-1] + 7, xs[-1] + 12], [real, y], color=c.colour["edge"], linewidth=1)
        c.text(xs[-1] + 13, y, series[i]["name"], bold=True)
    return bottom


def draw_bar(c, visual):
    size = c.size
    series = visual["series"]
    y = size * 0.6
    if len(series) > 1:
        x = 0
        for i, s in enumerate(series):
            need = 20 + width_of(s["name"], size)
            if x and x + need > c.width:
                x, y = 0, y + size + 8
            c.patch(Rectangle((x, y - 7), 14, 14, color=SERIES[c.theme][i], linewidth=0))
            c.text(x + 20, y, s["name"])
            x += need + 20
        y += size + 10
    c.text(0, y, visual["yTitle"], colour="soft")
    top = y + size * 2 + 6
    plot = 220 if c.width > 400 else 210
    left, end, at = axes(c, visual, top, plot, 0)
    group = (end - left) / len(visual["x"])
    bar = min(44, group * 0.8 / len(series))
    for i, name in enumerate(visual["x"]):
        middle = left + group * (i + 0.5)
        for j, s in enumerate(series):
            value = s["values"][i]
            x = middle + (j - len(series) / 2) * bar
            c.patch(Rectangle((x + 1, at(value)), bar - 2, at(0) - at(value), color=SERIES[c.theme][j], linewidth=0))
            c.text(x + bar / 2, at(value) - size * 0.65, number(value), "center")
    centres = [left + group * (i + 0.5) for i in range(len(visual["x"]))]
    return under(c, visual["x"], centres, group - 4, top + plot + size)


def pie(c, chart, names, top):
    """One pie with a label beside every slice. Returns the bottom."""
    size, row = c.size, c.size + 4
    radius = 84 if c.width > 400 else 62
    side = c.width / 2 - radius - 16
    total = sum(p["value"] for p in chart["parts"])
    labels, before = [], 0
    for part in chart["parts"]:
        start = before / total * 360
        before += part["value"]
        sweep = (start, before / total * 360)
        angle = math.radians(sum(sweep) / 2)
        value = number(part["value"]) + "%"
        one = part["name"] + " " + value
        lines = [one] if width_of(one, size) <= side else wrap(part["name"], side, size) + [value]
        labels.append({"lines": lines, "angle": angle, "sweep": sweep, "height": len(lines) * row,
                       "half": 1 if math.sin(angle) >= 0 else -1, "name": part["name"]})

    # Each side is a column: a label goes level with its slice, then moves off its neighbours.
    columns = [sorted((l for l in labels if l["half"] == half), key=lambda l: -math.cos(l["angle"])) for half in (1, -1)]
    stack = max(sum(l["height"] + 6 for l in column) for column in columns)
    height = max(2 * radius + 40, stack)
    c.text(c.width / 2, top + size * 0.6, chart["title"], "center", bold=True)
    top += size + 10
    cx, cy = c.width / 2, top + height / 2
    for column in columns:
        free = 0
        for l in column:
            l["y"] = max(free, height / 2 - math.cos(l["angle"]) * (radius + 16) - l["height"] / 2)
            free = l["y"] + l["height"] + 6
        limit = height
        for l in reversed(column):
            l["y"] = min(l["y"], limit - l["height"])
            limit = l["y"] - 6

    at = lambda angle, r: (cx + math.sin(angle) * r, cy - math.cos(angle) * r)
    for l in labels:
        fill = OTHER[c.theme] if l["name"] == "Other" else SERIES[c.theme][names.index(l["name"])]
        c.patch(Wedge((cx, cy), radius, l["sweep"][0] - 90, l["sweep"][1] - 90,
                      facecolor=fill, edgecolor=c.colour["page"], linewidth=2))
    for l in labels:
        x = cx + l["half"] * (radius + 14)
        points = [at(l["angle"], radius + 1), at(l["angle"], radius + 8), (x - l["half"] * 3, top + l["y"] + l["height"] / 2)]
        c.line([p[0] for p in points], [p[1] for p in points], color=c.colour["edge"], linewidth=1)
        for i, text in enumerate(l["lines"]):
            c.text(x, top + l["y"] + i * row + row / 2, text, "left" if l["half"] == 1 else "right")
    return top + height


def draw_pies(c, visual):
    # One category keeps one colour in both circles, in the order of the data. Grey is for "Other".
    names = [p["name"] for p in visual["charts"][0]["parts"] if p["name"] != "Other"]
    for chart in visual["charts"][1:]:
        names += [p["name"] for p in chart["parts"] if p["name"] not in names + ["Other"]]
    y = 0
    for i, chart in enumerate(visual["charts"]):
        y = pie(c, chart, names, y + (16 if i else 0))
    return y + 4


def draw_maps(c, visual):
    size = c.size
    ground = GROUND[c.theme]
    for shape in ("water", "trees", "open", "road", "building"):
        assert contrast(c.colour["ink"], ground[shape][0]) >= 4.5, f"{c.theme} {shape} is too weak for its name"
    wide = c.width - 2
    # The plan is a sketch, so a wide file may be a little flatter than the data says.
    unit_x = wide / visual["width"]
    unit_y = unit_x * (0.85 if c.width > 400 else 1.1)
    y = 0
    for index, plan in enumerate(visual["maps"]):
        y += 16 if index else 0
        middle = y + size * 0.6
        c.text(0, middle, plan["title"], bold=True)
        c.text(c.width - 1, middle, "N", "right", bold=True)
        tip = c.width - width_of("N", size, True) - 12
        c.patch(Polygon([(tip, middle - 8), (tip + 5, middle + 1), (tip - 5, middle + 1)], color=c.colour["ink"], linewidth=0))
        c.patch(Rectangle((tip - 1.25, middle), 2.5, 8, color=c.colour["ink"], linewidth=0))
        y += size + 8
        high = visual["height"] * unit_y
        c.patch(Rectangle((0.5, y), c.width - 1, high + 1, fill=False, edgecolor=c.colour["edge"], linewidth=1))
        names = []
        for item in plan["items"]:
            x0, y0 = 1 + item["x"] * unit_x, y + 0.5 + item["y"] * unit_y
            w, h = item["w"] * unit_x, item["h"] * unit_y
            shape = item["shape"]
            fill, outline = ground[shape]
            c.patch(Rectangle((x0, y0), w, h, facecolor=fill, edgecolor=outline,
                              linewidth=2 if shape == "building" else 1))
            if shape == "road" and w > 3 * h:
                c.line([x0 + 4, x0 + w - 4], [y0 + h - 3] * 2, color=outline, linewidth=1.5, linestyle=(0, (6, 5)))
            if shape == "trees":
                across, down = int(w // 18), int(h // 18)
                half = width_of(item["label"], size, True) / 2 + 9
                for i in range(across):
                    for j in range(down):
                        cx, cy = x0 + (i + 0.5) * w / across, y0 + (j + 0.5) * h / down
                        if abs(cx - x0 - w / 2) > half or abs(cy - y0 - h / 2) > size * 0.9:
                            c.patch(Circle((cx, cy), 5.5, color=ground["crown"], linewidth=0))
            names.append((item["label"], x0, y0, w, h, fill, shape))
        for label, x0, y0, w, h, fill, shape in names:
            text = width_of(label, size, True)
            inside = text + 8 <= w and size + 2 <= h
            cx = x0 + w / 2
            cy = y0 + h / 2 if inside else y0 + h + size * 0.75
            if not inside:
                # A name under its place moves off the neighbours which reach down to it.
                for _, u0, v0, u, v, *_ in names:
                    if v0 < cy + size / 2 and v0 + v > cy - size / 2 and u0 < cx + text / 2 + 4 and u0 + u > cx - text / 2 - 4:
                        cx = u0 - 4 - text / 2 if u0 > x0 else u0 + u + 4 + text / 2
            if shape == "road" and w > 3 * h:
                # The name stands on the road, above its middle line.
                cy = y0 + h / 2 - 1
            if shape == "road" and w > 3 * h:
                c.patch(Rectangle((cx - text / 2 - 3, y0 + 1), text + 6, h - 2, color=fill, linewidth=0))
            c.text(cx, cy, label, "center", bold=True)
        y += high + 1
    return y + 1


DRAW = {"line": draw_line, "bar": draw_bar, "pies": draw_pies, "maps": draw_maps}


def main():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        name_apart(folder)
        draw_all()


def draw_all():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest, written = {}, set()
    for path in sorted(TASKS.glob("*.json")):
        source = path.read_bytes().replace(b"\r\n", b"\n")
        task = json.loads(source)
        files = {}
        for index, visual in enumerate(task["visuals"], 1):
            if visual["type"] not in DRAW:
                continue
            for theme in THEMES:
                for kind, (width, size) in SIZES.items():
                    name = f"{task['id']}-{index}-{theme}-{kind}.svg"
                    canvas = Canvas(width, size, theme)
                    files[name] = canvas.save(OUT / name, DRAW[visual["type"]](canvas, visual))
                    written.add(name)
        manifest[task["id"]] = {"sha256": hashlib.sha256(source).hexdigest(), "files": files}
    for old in OUT.glob("*.svg"):
        if old.name not in written:
            old.unlink()
    MANIFEST.write_bytes((json.dumps(manifest, indent=2) + "\n").encode("utf-8"))
    print(f"{len(written)} files in {OUT}")


if __name__ == "__main__":
    main()
