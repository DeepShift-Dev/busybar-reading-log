// The back display's help lines (src/help.ts): the shared format, and that every line fits. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { HELP_ROOM } from "../src/back.ts";
import { type HelpScreen, helpLines } from "../src/help.ts";
import { smallWidth } from "../src/widths.ts";

const SCREENS: readonly HelpScreen[] = [
  { kind: "reader", reading: false },
  { kind: "reader", reading: true },
  { kind: "last" },
  { kind: "choose" },
  { kind: "set", books: false },
  { kind: "set", books: true },
];
const ORDER = ["START", "OK", "TURN", "HOLD START", "HOLD OK", "BACK"];

test("two lines in capitals, CONTROL: ACTION with three spaces between pairs, every line within the room", () => {
  for (const screen of SCREENS) {
    const lines = helpLines(screen);
    assert.equal(lines.length, 2);
    for (const each of lines) {
      assert.equal(each, each.toUpperCase());
      assert.ok(smallWidth(each) <= HELP_ROOM, `${each}: ${smallWidth(each)} of ${HELP_ROOM}`);
      for (const pair of each.split("   ")) assert.match(pair, /^[A-Z ]+: [A-Z/ ]+$/, pair);
    }
  }
});

test("Back is always named, last; presses, then the wheel, then holds, then Back", () => {
  for (const screen of SCREENS) {
    const pairs = helpLines(screen).join("   ").split("   ").map((pair) => pair.split(":")[0]);
    assert.equal(pairs[pairs.length - 1], "BACK");
    const places = pairs.map((control) => ORDER.indexOf(control));
    assert.ok(places.every((place) => place >= 0), pairs.join(","));
    assert.deepEqual(places, [...places].sort((a, b) => a - b), pairs.join(","));
  }
});

test("what each screen says", () => {
  assert.deepEqual(helpLines({ kind: "reader", reading: false }), ["START: READ   OK: BOOK DONE", "TURN: PICK   HOLD OK: FIX   BACK: LEAVE"]);
  assert.equal(helpLines({ kind: "reader", reading: true })[0], "START: STOP   OK: BOOK DONE");
  assert.deepEqual(helpLines({ kind: "last" }), ["START: NEXT   OK: NEXT   TURN: PICK", "BACK: TO THE NAMES"]);
  assert.deepEqual(helpLines({ kind: "set", books: false }), ["START: SAVE   OK: SAVE", "TURN: MINUTES   BACK: CANCEL"]);
});
