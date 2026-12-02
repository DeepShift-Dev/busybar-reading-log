// The first launch's tips (src/front.ts, src/buttons.ts): each card pictures its button, and its two lines fit the
// 56 px beside the picture, measured with the BUSY Bar's own small font (busy-lib's font map). Run: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Element } from "../src/bar.ts";
import { buttonPicture } from "../src/buttons.ts";
import { HINTS, hintFront } from "../src/front.ts";

/** Advance of each printable letter in a font, from busy-lib's font map. */
function widths(font: string): Map<string, number> {
  const path = new URL(`../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/${font}.json`, import.meta.url);
  const raw = JSON.parse(readFileSync(path, "utf8")).fonts[font] as { runs: number[]; firstCode: number; fallback: number[] };
  const table = new Map<string, number>();
  let prev = raw.firstCode;
  const ranges: [number, number, number][] = [];
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    ranges.push([first, last, raw.runs[i + 2]]);
    prev = last;
  }
  for (let code = 32; code < 127; code += 1) {
    const hit = ranges.find(([a, b]) => a <= code && code <= b);
    table.set(String.fromCharCode(code), hit ? hit[2] : raw.fallback[0]);
  }
  return table;
}

const SMALL = widths("small");
/** The lit width of a line: the advances, less the space after the last letter. */
const width = (text: string): number => (text === "" ? 0 : [...text].reduce((sum, letter) => sum + (SMALL.get(letter) ?? 0), 0) - 1);

test("every tip card's two lines fit beside its button picture", () => {
  // From the words' column (x 15) to 1 px before the right edge (x 70).
  for (const { control, effect } of HINTS) {
    assert.ok(width(control) <= 56, `"${control}" is ${width(control)} px`);
    assert.ok(width(effect) <= 56, `"${effect}" is ${width(effect)} px`);
  }
});

test("each card shows its button's picture in the corner and its words from x 15, in the small font", () => {
  HINTS.forEach((hint, card) => {
    const front = hintFront(card);
    assert.equal(front.art, null, "the button's picture replaces the card's own picture");
    const [picture, ...words] = front.elements as (Element & { text?: string; font?: string })[];
    assert.deepEqual(picture, buttonPicture(hint.button));
    assert.ok(picture.x + Number((picture as { data: string }).data.split("\n")[1].split(" ")[0]) <= 13, "inside the 12x16 corner");
    for (const line of words) assert.equal(line.font, "small");
    const top = words.filter((line) => line.id.startsWith("top"));
    const effect = words.filter((line) => line.id === "note");
    assert.equal(top[0].x, 15);
    assert.equal(effect[0].x, 15);
    assert.equal(top.map((line) => line.text).join(" "), hint.control);
    assert.equal(effect[0].text, hint.effect);
  });
});

test("the cards picture the shared buttons: a turn lights the ring, a press the centre, a hold it amber", () => {
  assert.deepEqual(
    HINTS.map((hint) => hint.button),
    ["turn", "start", "ok", "hold", "back"],
  );
  const colors = (button: Parameters<typeof buttonPicture>[0]): string => (buttonPicture(button) as { data: string }).data.split("\n").slice(3, -11).join(" ");
  assert.equal(colors("turn"), "# c #FFFFFF o c #B0B0B0");
  assert.equal(colors("ok"), "# c #B0B0B0 o c #FFFFFF");
  assert.equal(colors("hold"), "# c #B0B0B0 o c #FFB020");
  const plate = (buttonPicture("holdStart") as { data: string }).data.split("\n");
  assert.equal(plate[3], "# c #FFB020", "a held Start/Pause is amber, like a held OK");
  assert.equal(plate.length, 4 + 5, "the plate is 5 rows: wide and low");
  assert.equal(plate[4].length, 12);
});
