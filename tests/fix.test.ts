// Fixing a day (src/fix.ts): the items, the wheel, and what each control does. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf, weekOf } from "../src/days.ts";
import { fixControl, fixItems, itemLabel, startFixing, wrapIndex } from "../src/fix.ts";
import { MAX_BOOKS, MAX_DAY_MINUTES } from "../src/log.ts";

const wednesday = dayOf(new Date(2026, 10, 25, 12).getTime());
const monday = weekOf(wednesday, 1);
const items = fixItems(wednesday, monday);

test("today first, then the week's earlier days, then the books", () => {
  assert.deepEqual(items.map((item) => (item.kind === "day" ? item.day - monday : "books")), [2, 1, 0, "books"]);
  assert.deepEqual(items.map((item) => itemLabel(item, wednesday)), ["Today", "Tue 24", "Mon 23", "Books"]);
});

test("the wheel comes round past either end; quick turns move minutes five at a time", () => {
  assert.deepEqual([wrapIndex(-6, 5), wrapIndex(7, 5)], [4, 2]);
  const fixing = startFixing(0, wednesday);
  assert.equal(fixControl(fixing, { kind: "turn", delta: -1 }, 0, items, () => 0), "redraw");
  assert.equal(fixing.at, 3);
  fixing.at = 0;
  assert.equal(fixControl(fixing, { kind: "ok" }, 0, items, () => 10), "redraw");
  assert.deepEqual([fixing.editing, fixing.value], [true, 10]);
  fixControl(fixing, { kind: "turn", delta: 1 }, 1000, items, () => 10);
  fixControl(fixing, { kind: "turn", delta: 1 }, 1050, items, () => 10);
  assert.equal(fixing.value, 16);
});

test("Start/Pause and OK open the day and save it; Back steps back, then leaves", () => {
  const byStart = startFixing(0, wednesday);
  assert.equal(fixControl(byStart, { kind: "start" }, 0, items, () => 5), "redraw");
  assert.equal(byStart.editing, true);
  assert.equal(fixControl(byStart, { kind: "start" }, 0, items, () => 5), "save");
  const fixing = startFixing(0, wednesday);
  assert.equal(fixControl(fixing, { kind: "ok" }, 0, items, () => 5), "redraw");
  assert.equal(fixControl(fixing, { kind: "ok" }, 0, items, () => 5), "save");
  assert.equal(fixControl(fixing, { kind: "back" }, 0, items, () => 5), "redraw");
  assert.equal(fixing.editing, false);
  assert.equal(fixControl(fixing, { kind: "back" }, 0, items, () => 5), "close");
});

test("fixing has no hold: OK held counts as OK, so a slow press is never lost", () => {
  const fixing = startFixing(0, wednesday);
  assert.equal(fixControl(fixing, { kind: "hold" }, 0, items, () => 5), "redraw");
  assert.equal(fixing.editing, true);
  assert.equal(fixControl(fixing, { kind: "hold" }, 0, items, () => 5), "save");
});

test("a turn past the number's end changes nothing and says so; the list of days comes round instead", () => {
  const fixing = startFixing(0, wednesday);
  assert.equal(fixControl(fixing, { kind: "turn", delta: -1 }, 0, items, () => 0), "redraw", "picking a day wraps");
  fixing.at = 0;
  fixControl(fixing, { kind: "ok" }, 0, items, () => 0);
  assert.equal(fixControl(fixing, { kind: "turn", delta: -1 }, 1000, items, () => 0), "edge");
  assert.equal(fixing.value, 0);
  assert.equal(fixControl(fixing, { kind: "turn", delta: 1 }, 2000, items, () => 0), "redraw");
  fixing.value = MAX_DAY_MINUTES;
  assert.equal(fixControl(fixing, { kind: "turn", delta: 1 }, 3000, items, () => 0), "edge");
  assert.equal(fixing.value, MAX_DAY_MINUTES);
  // A quick turn that lands on the end is a change, not the end.
  fixing.value = 3;
  fixControl(fixing, { kind: "turn", delta: -1 }, 4000, items, () => 0);
  assert.equal(fixControl(fixing, { kind: "turn", delta: -1 }, 4050, items, () => 0), "redraw");
  assert.equal(fixing.value, 0);
  const books = startFixing(0, wednesday);
  books.at = items.length - 1;
  fixControl(books, { kind: "ok" }, 0, items, () => MAX_BOOKS);
  assert.equal(fixControl(books, { kind: "turn", delta: 1 }, 0, items, () => MAX_BOOKS), "edge");
});
