// Minutes follow names (src/owners.ts) and the log's places moving with them (src/log.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { addBook, emptyLog, hasReading, logText, parseLog, reorder, setMinutes, startClock } from "../src/log.ts";
import { adoptNames, arrange, followNames } from "../src/owners.ts";

const DAY = 20000;
const nothing = (): boolean => false;

/** A log whose places belong to `names`, each with `minutes[i]` read on DAY. */
function family(names: readonly string[], minutes: readonly number[]): ReturnType<typeof emptyLog> {
  const log = emptyLog();
  minutes.forEach((each, place) => setMinutes(log, place, DAY, each));
  adoptNames(log, names);
  log.listed = names.length;
  return log;
}

const minutesOf = (log: ReturnType<typeof emptyLog>, place: number): number => (log.days[String(DAY)]?.[place] ?? 0) / 60;

test("the first names typed take Reader 1's and Reader 2's minutes", () => {
  assert.deepEqual(arrange(["", "", "", ""], ["Maya", "Otto"], 0, nothing), [0, 1, 2, 3]);
  const log = family([], [30, 20]);
  assert.equal(followNames(log, ["Maya", "Otto"]), null);
  assert.equal(adoptNames(log, ["Maya", "Otto"]), true);
  assert.deepEqual(log.owners, ["Maya", "Otto", "", ""]);
  assert.equal(minutesOf(log, 0), 30);
});

test("a name taken out of the middle keeps everyone's minutes with their names", () => {
  const log = family(["Maya", "Otto", "Leo"], [30, 20, 10]);
  startClock(log, 2, 5000);
  const order = followNames(log, ["Maya", "Leo"]);
  assert.deepEqual(order, [0, 2, 1, 3]);
  assert.equal(minutesOf(log, 1), 10, "Leo shows his own minutes, not Otto's");
  assert.equal(log.run[1], 5000, "Leo's clock moved with him");
  assert.deepEqual(log.owners, ["Maya", "Leo", "Otto", ""]);
  assert.deepEqual(log.colors, [0, 2, 1, 3], "each child keeps their color");
  assert.equal(log.listed, 2);
  // Otto back in the middle: everything goes back.
  assert.deepEqual(followNames(log, ["Maya", "Otto", "Leo"]), [0, 2, 1, 3]);
  assert.deepEqual([minutesOf(log, 0), minutesOf(log, 1), minutesOf(log, 2)], [30, 20, 10]);
  assert.deepEqual(log.colors, [0, 1, 2, 3]);
});

test("names put in another order take their minutes along", () => {
  const log = family(["Maya", "Otto"], [30, 20]);
  assert.deepEqual(followNames(log, ["Otto", "Maya"]), [1, 0, 2, 3]);
  assert.deepEqual([minutesOf(log, 0), minutesOf(log, 1)], [20, 30]);
  assert.equal(followNames(log, ["Otto", "Maya"]), null, "the same names again move nothing");
});

test("matching ignores capitals", () => {
  assert.deepEqual(arrange(["Maya", "Otto", "", ""], ["otto", "MAYA"], 2, nothing), [1, 0, 2, 3]);
});

test("a name spelled anew in the same place keeps its minutes", () => {
  const log = family(["Mya", "Otto"], [30, 20]);
  assert.equal(followNames(log, ["Maya", "Otto"]), null);
  assert.equal(minutesOf(log, 0), 30);
  // Spelled anew and moved in one go is a new name: it starts afresh, and Mya's minutes wait unseen.
  assert.deepEqual(arrange(["Mya", "Otto", "", ""], ["Otto", "Maya"], 2, (p) => p < 2), [1, 2, 0, 3]);
});

test("a new reader starts afresh, not on the minutes of a reader taken out", () => {
  const log = family(["Maya", "Otto", "Leo"], [30, 20, 10]);
  followNames(log, ["Maya", "Leo"]);
  adoptNames(log, ["Maya", "Leo"]);
  // Zoe comes where Otto's minutes wait unseen: she gets the empty place instead.
  assert.deepEqual(followNames(log, ["Maya", "Leo", "Zoe"]), [0, 1, 3, 2]);
  assert.equal(minutesOf(log, 2), 0);
  assert.deepEqual(log.owners, ["Maya", "Leo", "", "Otto"]);
  // A new name at the front does not take Maya's place either.
  assert.deepEqual(arrange(["Maya", "Otto", "", ""], ["Zoe", "Maya", "Otto"], 2, (p) => p < 2), [2, 0, 1, 3]);
});

test("with every place used, a new reader takes the place of a name no longer listed", () => {
  assert.deepEqual(arrange(["Ann", "Bo", "Cy", "Di"], ["Ann", "Cy", "Di", "Eve"], 4, () => true), [0, 2, 3, 1]);
});

test("half a name typed does not take a place for good until it is written on", () => {
  const log = family(["Maya", "Otto"], [30, 20]);
  // The web page saved "Ot" while all the names were being typed again: it shows Maya's minutes for a moment...
  assert.equal(followNames(log, ["Ot"]), null);
  // ...but Maya and Otto still own their places, so the full names find their minutes.
  assert.deepEqual(followNames(log, ["Otto", "Maya"]), [1, 0, 2, 3]);
  assert.deepEqual([minutesOf(log, 0), minutesOf(log, 1)], [20, 30]);
});

test("no names typed moves nothing", () => {
  const log = family(["Maya", "Otto"], [30, 20]);
  assert.equal(followNames(log, []), null);
  assert.equal(log.listed, 2);
});

test("duplicate names each find a place", () => {
  assert.deepEqual(arrange(["Otto", "Otto", "", ""], ["Otto"], 2, nothing), [0, 1, 2, 3]);
  assert.deepEqual(arrange(["Otto", "", "", ""], ["Otto", "Otto"], 1, nothing), [0, 1, 2, 3]);
});

test("reorder moves books, streaks and goal marks with the minutes", () => {
  const log = emptyLog();
  addBook(log, 1, DAY);
  log.streak = [0, 4, 0, 0];
  log.cheered = [0, DAY, 0, 0];
  reorder(log, [1, 0, 2, 3]);
  assert.equal(log.days[String(DAY)][4], 1);
  assert.deepEqual(log.streak, [4, 0, 0, 0]);
  assert.deepEqual(log.cheered, [DAY, 0, 0, 0]);
  assert.equal(hasReading(log, 0), true);
  assert.equal(hasReading(log, 1), false);
});

test("owners, colors and the count listed are saved and read back; old saved logs read as before", () => {
  const log = family(["Maya", "Leo"], [30, 10]);
  reorder(log, [1, 0, 2, 3]);
  const back = parseLog(logText(log));
  assert.deepEqual(back.owners, ["Leo", "Maya", "", ""]);
  assert.deepEqual(back.colors, [1, 0, 2, 3]);
  assert.equal(back.listed, 2);
  const old = parseLog('{"d":{},"r":[0,0,0,0],"k":[0,0,0,0],"t":0,"c":[0,0,0,0]}');
  assert.deepEqual(old.owners, ["", "", "", ""]);
  assert.deepEqual(old.colors, [0, 1, 2, 3]);
  assert.equal(old.listed, 0);
  // A name of 12 letters comes back whole, so it still finds its minutes.
  assert.deepEqual(parseLog('{"n":["Bartholomews","Montgomery"]}').owners, ["Bartholomews", "Montgomery", "", ""]);
  const broken = parseLog('{"o":[1,1,2,3],"n":[5,"Maya"]}');
  assert.deepEqual(broken.colors, [0, 1, 2, 3]);
  assert.deepEqual(broken.owners, ["", "Maya", "", ""]);
});
