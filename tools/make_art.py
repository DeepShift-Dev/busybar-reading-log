#!/usr/bin/env python3
"""
Draws Reading Log's art: every .anim under src/animations, and the app's two menu icons in src/appmeta.

    python3 tools/make_art.py [--sheets <folder>]
    python3 tools/make_art.py --icons             # the icons only (needs only Pillow)

Every picture is drawn by this code, pixel by pixel. The frames are packed with the BUSY Bar firmware's own encoder
(scripts/seq2anim.py of github.com/busy-app/busybar-firmware), so the script needs those scripts and Pillow:

    BUSY_FIRMWARE_SCRIPTS=<path to busybar-firmware/scripts> python3 tools/make_art.py

--sheets also writes each animation, and each icon, as one enlarged picture, to look at without a bar.

Why animation files: the firmware plays a .anim by itself, 25 frames a second, while the app only names the file.
Redrawing a picture from the app's JavaScript would cost a request to the bar for every frame.
"""

import json
import math
import os
import sys
import tempfile
import types
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
APP = HERE.parent
ENCODER = Path(os.environ.get("BUSY_FIRMWARE_SCRIPTS", APP.parent / ".tools/firmware-encoder/scripts"))
OUT = APP / "src/animations"

FPS = 25
WIDTH, HEIGHT = 12, 14
SCREEN = (72, 16)

CLEAR = (0, 0, 0, 0)
COLORS = {
    # Book covers, each light and dark.
    "R": "#E85A4F", "r": "#A23A32",
    "B": "#4FA3E8", "b": "#2C6AA6",
    "G": "#5BC46A", "g": "#36864A",
    "O": "#F0A040", "o": "#B0701E",
    "P": "#A878E8", "p": "#6E4CA6",
    # Pages, the plank under the stack, gold.
    "c": "#F4E8C8", "C": "#C8B890",
    "N": "#B07A48", "n": "#7A5030",
    "Y": "#FFE040", "y": "#E09A18", "L": "#FFF6B0",
    "W": "#FFFFFF", "w": "#D8DEE8", "s": "#8894A4", "S": "#56606E",
    "M": "#60F0A0", "T": "#40C8F0",
}


def color(letter):
    h = COLORS[letter].lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


class Frame:
    """One frame: a small grid of letters, '.' for nothing."""

    def __init__(self, width=WIDTH, height=HEIGHT):
        self.width, self.height = width, height
        self.cells = [["."] * width for _ in range(height)]

    def dot(self, x, y, letter):
        if 0 <= x < self.width and 0 <= y < self.height:
            self.cells[y][x] = letter
        return self

    def rows(self, text, dx=0, dy=0):
        """Paints a picture written as rows of letters; '.' leaves what is there."""
        for y, row in enumerate(text.strip("\n").split("\n")):
            for x, letter in enumerate(row):
                if letter != ".":
                    self.dot(x + dx, y + dy, letter)
        return self

    def paste(self, other, dx=0, dy=0):
        for y, row in enumerate(other.cells):
            for x, letter in enumerate(row):
                if letter != ".":
                    self.dot(x + dx, y + dy, letter)
        return self

    def image(self):
        im = Image.new("RGBA", (self.width, self.height), CLEAR)
        for y, row in enumerate(self.cells):
            for x, letter in enumerate(row):
                if letter != ".":
                    im.putpixel((x, y), color(letter))
        return im


def sparkle(frame, x, y, size, letter="W"):
    """A twinkle: size 1 is a dot, 2 a plus, 3 a plus with longer points."""
    if size <= 0:
        return
    frame.dot(x, y, letter)
    if size >= 2:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            frame.dot(x + dx, y + dy, letter)
    if size >= 3:
        for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            frame.dot(x + dx, y + dy, "L")


def twinkle(t, start, hold=3):
    """How big a twinkle that starts at frame `start` is at frame t: it grows, holds and shrinks."""
    steps = [1, 2, 3, 3, 2, 1]
    i = (t - start) // hold
    return steps[i] if 0 <= i < len(steps) else 0


# ---------------------------------------------------------------- the stack of books
#
# A reader's week is a stack of books on a plank: a book for each fifth of the goal, and a star on top once the goal
# is met. The books lie flat; some show their spines (a light and a dark row, with a gold band), some show the edge
# of their pages (a cover row over cream pages, the spine at one end).

# Each book: left x, width, light and dark cover, and whether its spine shows (else its pages do).
BOOKS = [
    (0, 12, "R", "r", True),
    (1, 10, "B", "b", False),
    (0, 11, "G", "g", True),
    (2, 9, "O", "o", False),
    (1, 10, "P", "p", True),
]
PLANK_Y = 13
STAR = """
..Y..
.YYY.
YYLYY
.Y.Y.
"""


def book_top(level):
    """The top row of the book that makes the stack this level (1 for the lowest)."""
    return PLANK_Y - 2 * level


def book(frame, index, y, dx=0):
    """The book at `index` with its top row at y."""
    x0, width, light, dark, spine = BOOKS[index]
    x0 += dx
    for x in range(x0, x0 + width):
        frame.dot(x, y, light)
        if spine:
            frame.dot(x, y + 1, dark)
        else:
            frame.dot(x, y + 1, dark if x == x0 else "c")
    if spine:
        # A gold band near each end of the spine.
        frame.dot(x0 + 2, y, "Y").dot(x0 + 2, y + 1, "y")
        frame.dot(x0 + width - 3, y, "Y").dot(x0 + width - 3, y + 1, "y")
    return frame


def plank(frame):
    for x in range(WIDTH):
        frame.dot(x, PLANK_Y, "N" if x % 5 else "n")
    return frame


def stack(frame, level):
    plank(frame)
    for i in range(level):
        book(frame, i, book_top(i + 1))
    return frame


def put_star(frame, grow=4):
    """The star on top of a full stack; `grow` 1 to 4 for it popping out, 4 for full size."""
    if grow >= 4:
        frame.rows(STAR, 4, 0)
    elif grow == 3:
        frame.rows(".Y.\nYYY\n.Y.", 5, 1)
    elif grow == 2:
        frame.rows("Y.\nYY", 5, 2)
    elif grow == 1:
        frame.dot(6, 3, "L")
    return frame


def ghost(frame):
    """Where the first book will go: a dotted outline on the plank."""
    for x in range(1, 11, 2):
        frame.dot(x, PLANK_Y - 2, "s")
    frame.dot(0, PLANK_Y - 1, "s").dot(11, PLANK_Y - 1, "s")
    return frame


def stack_icon(level):
    def draw():
        frames = []
        for t in range(75):
            f = stack(Frame(), level)
            if level == 0:
                # The outline of the first book breathes in and out.
                if (t // 19) % 4 != 3:
                    ghost(f)
            elif level < len(BOOKS):
                # Now and then a glint runs along the top book.
                x0, width = BOOKS[level - 1][0], BOOKS[level - 1][1]
                if t < width + 2:
                    x = x0 + t
                    if x0 <= x < x0 + width:
                        f.dot(x, book_top(level), "W")
            else:
                put_star(f)
                # The star shines, and sparkles come and go beside it.
                if 10 <= t < 16:
                    f.dot(6, 2, "W")
                sparkle(f, 1, 1, twinkle(t, 20, 3), "L")
                sparkle(f, 10, 2, twinkle(t, 48, 3), "L")
            frames.append(f)
        return frames, []
    return draw


def land(level):
    """A book falls onto the stack and lands with a puff; the fifth one brings out the star."""
    def draw():
        rest = book_top(level)
        fall = 9
        frames = []
        total = 40 if level == len(BOOKS) else 22
        for t in range(total):
            f = stack(Frame(), level - 1)
            if t < fall:
                p = (t + 1) / fall
                y = round(-2 + (rest + 2) * p * p)
                book(f, level - 1, y)
            else:
                # It lands a pixel low, as if the stack gave a little, and settles.
                book(f, level - 1, rest)
                if t < fall + 4:
                    x0, width = BOOKS[level - 1][0], BOOKS[level - 1][1]
                    side = t - fall
                    f.dot(x0 - 1 - side, rest + 1, "w").dot(x0 + width + side, rest + 1, "w")
                if level == len(BOOKS) and t >= fall + 4:
                    grow = min(4, (t - fall - 4) // 2 + 1)
                    put_star(f, grow)
                    if grow >= 4:
                        sparkle(f, 1, 1, twinkle(t, fall + 12, 2), "L")
                        sparkle(f, 10, 1, twinkle(t, fall + 16, 2), "L")
            frames.append(f)
        return frames, []
    return draw


# ---------------------------------------------------------------- the open book
#
# While a reader reads: an open book with lines of text, and now and then a page turns from right to left.

OPEN = """
............
............
.WWWW..WWWW.
WwwwwW.WwwwW
WwswsWWswswW
WwwwwWWwwwwW
WwsswWWwsswW
WwwwwWWwwwwW
WwswsWWswswW
WwwwwWWwwwwW
WWWWWWWWWWWW
TTTTTTTTTTTT
.TTTTTTTTTT.
"""
# The page that turns, as rows of x ranges at each step: lifting off the right, upright, coming down on the left.
TURN = [
    [(7, 10, 2), (7, 10, 3), (7, 10, 4), (7, 10, 5), (7, 10, 6), (7, 10, 7), (7, 10, 8)],
    [(7, 9, 1), (7, 9, 2), (7, 9, 3), (7, 9, 4), (7, 9, 5), (7, 9, 6), (7, 9, 7)],
    [(6, 7, 0), (6, 7, 1), (6, 7, 2), (6, 7, 3), (6, 7, 4), (6, 7, 5), (6, 7, 6), (6, 7, 7)],
    [(3, 5, 1), (3, 5, 2), (3, 5, 3), (3, 5, 4), (3, 5, 5), (3, 5, 6), (3, 5, 7)],
    [(1, 4, 2), (1, 4, 3), (1, 4, 4), (1, 4, 5), (1, 4, 6), (1, 4, 7), (1, 4, 8)],
]


def open_book(frame, dy=0):
    return frame.rows(OPEN, 0, dy)


def read():
    frames = []
    for t in range(60):
        f = open_book(Frame())
        step = t // 3
        if step < len(TURN):
            for x0, x1, y in TURN[step]:
                for x in range(x0, x1 + 1):
                    f.dot(x, y, "W" if x in (x0, x1) else "w")
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- a closed book, and a book done

CLOSED = """
.PPPPPPPPc.
pPPPPPPPPc.
pPYYYYYPPc.
pPPPPPPPPc.
pPYYYYPPPc.
pPPPPPPPPc.
pPPPPPPPPc.
pPPPPPPPPc.
pPPPPPPPPc.
pPPPPPPPPc.
pPPPPPPPPC.
.cccccccC..
"""
CHECK = [(3, 8), (4, 9), (5, 10), (6, 9), (7, 8), (8, 7), (9, 6)]


def book_wait():
    """"Book done?": the closed book hops now and then, waiting for the second press."""
    frames = []
    hop = [0, -1, -1, -2, -2, -1, 0, 0, 1, 0]
    for t in range(50):
        f = Frame()
        dy = hop[t] if t < len(hop) else 0
        f.rows(CLOSED, 0, 1 + dy)
        frames.append(f)
    return frames, []


def done():
    """A book done: the open book claps shut, a green tick comes on its cover, sparkles fly. Played once; it stays."""
    frames = []
    for t in range(40):
        f = Frame()
        if t < 4:
            open_book(f)
        elif t < 8:
            # The two halves fold together into the middle.
            k = t - 4
            f.rows(OPEN, 0, 0)
            for y in range(HEIGHT):
                for x in range(WIDTH):
                    if x < 1 + k or x > 10 - k:
                        f.dot(x, y, ".")
        else:
            f.rows(CLOSED, 0, 1)
            shown = min(len(CHECK), (t - 8) // 2 + 1)
            for x, y in CHECK[:shown]:
                f.dot(x, y, "M")
            sparkle(f, 0, 1, twinkle(t, 10, 2), "L")
            sparkle(f, 11, 3, twinkle(t, 14, 2), "L")
            sparkle(f, 10, 11, twinkle(t, 18, 2), "L")
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- last week: a calendar

CALENDAR = """
..s....s...
.RsRRRRsRR.
.RRRRRRRRR.
.wwwwwwwww.
.wSwSwSwSw.
.wwwwwwwww.
.wSwSwSwSw.
.wwwwwwwww.
.wSwSwSwSw.
.wwwwwwwww.
"""


def week():
    """Last week: a calendar whose page is lifted back now and then."""
    frames = []
    for t in range(75):
        f = Frame()
        f.rows(CALENDAR, 0, 2)
        lift = [0, 1, 2, 3, 3, 3, 2, 1][t // 3] if t < 24 else 0
        # The corner of the page curls up from the bottom right.
        for i in range(lift):
            for j in range(lift - i):
                f.dot(9 - j, 11 - i, "c")
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- fixing: a pencil

PENCIL = """
.........yY
........yYy
.......yYy.
......yYy..
.....yYy...
....yYy....
...cyy.....
...cc......
...S.......
"""


def fix():
    """Fix minutes: a pencil over a page, waiting."""
    frames = []
    for t in range(50):
        f = Frame()
        f.rows("wwwwwwww\nwSSSSSSw\nwwwwwwww\nwSSSSwww\nwwwwwwww", 0, 9)
        f.rows(PENCIL, 1, -1 if (t // 25) else 0)
        frames.append(f)
    return frames, []


def pen():
    """Setting a number: the pencil writes a line, which then fades."""
    frames = []
    for t in range(50):
        f = Frame()
        f.rows("wwwwwwww\nwwwwwwww\nwwwwwwww\nwwwwwwww\nwwwwwwww", 0, 9)
        written = min(6, t // 3)
        for x in range(1, 1 + written):
            f.dot(x, 11 if x % 2 else 10, "b")
        f.rows(PENCIL, written - 3, 2 + (t % 4 < 2))
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- the goal
#
# The week's goal is met: big gold letters pop up one after another beside the finished stack, while confetti in
# the books' colors falls across the whole display.

LETTERS = {
    "G": """
.GGGG.
GG..GG
GG....
GG....
GG.GGG
GG..GG
GG..GG
.GGGG.
""",
    "O": """
.GGGG.
GG..GG
GG..GG
GG..GG
GG..GG
GG..GG
GG..GG
.GGGG.
""",
    "A": """
..GG..
.GGGG.
GG..GG
GG..GG
GGGGGG
GG..GG
GG..GG
GG..GG
""",
    "L": """
GG....
GG....
GG....
GG....
GG....
GG....
GGGGGG
GGGGGG
""",
    "!": """
GG
GG
GG
GG
GG
..
GG
GG
""",
}
WORD = "GOAL!"
CONFETTI = [(18, 0, "R", 1), (27, 5, "B", -1), (35, 2, "Y", 1), (44, 9, "G", 1), (52, 4, "P", -1), (61, 1, "O", 1),
            (68, 7, "B", -1), (23, 13, "Y", -1), (40, 16, "R", 1), (57, 12, "G", -1), (65, 18, "P", 1), (31, 20, "O", -1),
            (48, 22, "Y", 1), (15, 24, "B", 1), (70, 26, "R", -1), (37, 28, "G", 1)]


def letter(frame, mark, x, y, flash=False):
    rows = LETTERS[mark].strip("\n").split("\n")
    for dy, row in enumerate(rows):
        for dx, cell in enumerate(row):
            if cell != ".":
                shade = "W" if flash else ("L" if dy == 0 else "y" if dy == len(rows) - 1 else "Y")
                frame.dot(x + dx, y + dy, shade)


def goal():
    frames = []
    total = 66
    for t in range(total):
        f = Frame(*SCREEN)
        icon = stack(Frame(), len(BOOKS))
        put_star(icon)
        sparkle(icon, 1, 1, twinkle(t % 30, 4, 2), "L")
        f.paste(icon, 1, 1)
        # Confetti first, so the letters stay readable over it.
        for x, start, mark, drift in CONFETTI:
            y = round(-2 + (t - start) * 0.6)
            if t >= start and y < SCREEN[1]:
                wobble = drift * ((t // 4) % 2)
                f.dot(x + wobble, y, mark)
                f.dot(x + wobble + drift, y, mark)
        x = 22
        for i, mark in enumerate(WORD):
            shown_at = 4 + i * 4
            if t >= shown_at:
                pop = -1 if t - shown_at in (0, 1) else 0
                letter(f, mark, x, 4 + pop, flash=(t - shown_at == 0))
            x += len(LETTERS[mark].strip("\n").split("\n")[0]) + 1
        if t >= 26:
            sparkle(f, 20, 3, twinkle(t, 26, 2), "L")
            sparkle(f, 56, 12, twinkle(t, 32, 2), "L")
            sparkle(f, 64, 4, twinkle(t, 40, 2), "L")
        frames.append(f)
    return frames, []


WIDE = {"goal": goal}

ICONS = {
    "read": read,
    "book": book_wait,
    "done": done,
    "week": week,
    "fix": fix,
    "pen": pen,
}
for lvl in range(len(BOOKS) + 1):
    ICONS[f"stack{lvl}"] = stack_icon(lvl)
for lvl in range(1, len(BOOKS) + 1):
    ICONS[f"land{lvl}"] = land(lvl)

# ---------------------------------------------------------------- the app's icons
#
# The menu's icons, to BUSY's rules: the finished stack of books with its star, as in the app. The front icon (8x8)
# is the object on a clear background in four materials, each in three tones lit from the top right (highlight top
# and right, shadow bottom and left): a gold star, a blue book showing its spine with two gold bands, and a red book
# showing the cream edge of its pages. The back icon (11x11) is the same stack in one gray, #888888, with no shading
# and fewer details: the spine without its bands, and the pages a gap between the covers.

APP_ICON_COLORS = {
    # gold: highlight, base, shadow
    "Y": "#FFF6A8", "y": "#FFC428", "o": "#B8740E",
    # blue cloth
    "B": "#A6DAFF", "b": "#3A8CE4", "v": "#1C4A8E",
    # red cloth
    "R": "#FF9C8C", "r": "#E0483A", "q": "#86241A",
    # cream pages
    "C": "#FFFCEE", "c": "#E8D6A8", "k": "#A68C5E",
}

APP_ICON_FRONT = """
....Y...
...oyY..
.bBBBBB.
.vybbyB.
.vovvob.
rRRRRRRR
kccccccC
qqqqqqqr
"""

APP_ICON_BACK = """
.....#.....
....###....
.....#.....
...........
.#########.
.#########.
.#########.
...........
###########
#..........
###########
"""

BACK_GRAY = 0x88


def app_icons():
    """The two menu icons: front_8x8 (RGBA) and back_11x11 (gray and alpha, every pixel #888888 or clear)."""
    front = Image.new("RGBA", (8, 8), CLEAR)
    for y, row in enumerate(APP_ICON_FRONT.strip("\n").split("\n")):
        for x, letter in enumerate(row):
            if letter != ".":
                h = APP_ICON_COLORS[letter].lstrip("#")
                front.putpixel((x, y), (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255))
    back = Image.new("LA", (11, 11), (0, 0))
    for y, row in enumerate(APP_ICON_BACK.strip("\n").split("\n")):
        for x, letter in enumerate(row):
            if letter == "#":
                back.putpixel((x, y), (BACK_GRAY, 255))
    return front, back


def save_icons(sheets=None):
    """Writes the icons into src/appmeta, where the BUSY Bar and the catalog take them from."""
    front, back = app_icons()
    meta = APP / "src/appmeta"
    front.save(meta / "icon_front_8x8.png")
    back.save(meta / "icon_back_11x11.png")
    print(f"  {(meta / 'icon_front_8x8.png').relative_to(APP)}, {(meta / 'icon_back_11x11.png').relative_to(APP)}")
    if sheets:
        sheets.mkdir(parents=True, exist_ok=True)
        front.resize((64, 64), Image.NEAREST).save(sheets / "icon_front.png")
        back.resize((88, 88), Image.NEAREST).save(sheets / "icon_back.png")


# ---------------------------------------------------------------- packing


def encoder():
    """The firmware's converter. Its command line part wants colorlog, which the converter itself does not use."""
    sys.modules.setdefault("colorlog", types.ModuleType("colorlog"))
    sys.path.insert(0, str(ENCODER))
    try:
        from seq2anim import BSBAnimConverter
    except ImportError as e:
        raise SystemExit(f"The firmware's encoder was not found in {ENCODER} ({e}). Set BUSY_FIRMWARE_SCRIPTS.")
    return BSBAnimConverter()


def save_anim(convert, name, frames, sections):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.anim"
    with tempfile.TemporaryDirectory(prefix="reading-log-art-") as tmp:
        folder = Path(tmp)
        for i, frame in enumerate(frames):
            frame.image().save(folder / f"frame_{i}.png")
        meta = {"fps": FPS, "color_mode": "argb8888", "sections": [{"name": n, "start": a, "end": b} for n, a, b in sections]}
        (folder / "meta.json").write_text(json.dumps(meta))
        convert.convert_dir(folder, path)
    print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size} bytes")


def save_sheet(folder, name, frames, scale=8, step=2):
    """Every `step`-th frame side by side on black, enlarged."""
    shown = frames[::step]
    per_row = 12
    rows = math.ceil(len(shown) / per_row)
    sheet = Image.new("RGBA", (per_row * (WIDTH + 1) * scale, rows * (HEIGHT + 1) * scale), (0, 0, 0, 255))
    for i, frame in enumerate(shown):
        im = frame.image().resize((WIDTH * scale, HEIGHT * scale), Image.NEAREST)
        sheet.alpha_composite(im, ((i % per_row) * (WIDTH + 1) * scale, (i // per_row) * (HEIGHT + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / f"{name}.png")


def save_strip(folder, name, frames, scale=4, step=3):
    """Every `step`-th frame of an animation as large as the display, one under another, enlarged."""
    shown = frames[::step]
    width, height = shown[0].width, shown[0].height
    sheet = Image.new("RGBA", (width * scale, len(shown) * (height + 1) * scale), (40, 40, 40, 255))
    for i, frame in enumerate(shown):
        im = Image.new("RGBA", (width, height), (0, 0, 0, 255))
        im.alpha_composite(frame.image())
        sheet.paste(im.resize((width * scale, height * scale), Image.NEAREST), (0, i * (height + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / f"{name}.png")


def save_overview(folder, drawn, scale=6, shown=6):
    """Every icon on one sheet: a row each, `shown` frames spread over it."""
    sheet = Image.new("RGBA", (shown * (WIDTH + 1) * scale, len(drawn) * (HEIGHT + 1) * scale), (0, 0, 0, 255))
    for row, frames in enumerate(drawn.values()):
        for i in range(shown):
            im = frames[i * len(frames) // shown].image().resize((WIDTH * scale, HEIGHT * scale), Image.NEAREST)
            sheet.alpha_composite(im, (i * (WIDTH + 1) * scale, row * (HEIGHT + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / "overview.png")


def main():
    args = sys.argv[1:]
    sheets = Path(args[args.index("--sheets") + 1]) if "--sheets" in args else None
    save_icons(sheets)
    if "--icons" in args:
        return
    convert = encoder()
    drawn = {}
    for name, draw in ICONS.items():
        frames, sections = draw()
        drawn[name] = frames
        save_anim(convert, name, frames, sections)
        if sheets:
            save_sheet(sheets, name, frames)
    if sheets:
        save_overview(sheets, drawn)
    for name, draw in WIDE.items():
        frames, sections = draw()
        save_anim(convert, name, frames, sections)
        if sheets:
            save_strip(sheets, name, frames)


if __name__ == "__main__":
    main()
