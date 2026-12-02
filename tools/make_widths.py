#!/usr/bin/env python3
"""
Writes src/widths.ts: how far each printable letter moves the pen in the small and normal fonts.

    python3 tools/make_widths.py

The numbers come from busy-lib's own font maps (node_modules/@busy-app/busy-lib/dist/Utils/font/maps). A table of
95 letters per font costs a few hundred bytes, where the library's full font maps would take about 9 KiB of the
app's heap each.
"""

import json
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
MAPS = APP / "node_modules/@busy-app/busy-lib/dist/Utils/font/maps"


def font_widths(font):
    raw = json.loads((MAPS / f"{font}.json").read_text())["fonts"][font]
    runs, table, prev = raw["runs"], [], raw["firstCode"]
    for i in range(0, len(runs), 5):
        first = prev + runs[i]
        last = first + runs[i + 1]
        table.append((first, last, runs[i + 2]))
        prev = last
    return [next((w for a, b, w in table if a <= code <= b), raw["fallback"][0]) for code in range(32, 127)]


def main():
    lines = [
        "// The fonts' own letter widths, written by tools/make_widths.py from busy-lib's font maps. Do not edit by hand.",
        "// One character for each code from 32 to 126: its char code less 48 is how far that letter moves the pen.",
        "",
    ]
    for font in ("small", "normal"):
        widths = font_widths(font)
        text = "".join(chr(48 + w) for w in widths).replace("\\\\", "\\\\\\\\").replace('"', '\\\\"')
        lines.append(f'const {font.upper()} = "{text}";')
    lines += [
        "",
        "function measure(text: string, table: string): number {",
        "  let width = 0;",
        "  for (let i = 0; i < text.length; i += 1) {",
        "    const code = text.charCodeAt(i);",
        "    width += code >= 32 && code <= 126 ? table.charCodeAt(code - 32) - 48 : 4;",
        "  }",
        "  return width;",
        "}",
        "",
        "/** How wide a text is in the small font, in px. */",
        "export function smallWidth(text: string): number {",
        "  return measure(text, SMALL);",
        "}",
        "",
        "/** How wide a text is in the normal font, in px. */",
        "export function normalWidth(text: string): number {",
        "  return measure(text, NORMAL);",
        "}",
        "",
    ]
    (APP / "src/widths.ts").write_text("\n".join(lines))
    print("  src/widths.ts")


if __name__ == "__main__":
    main()
