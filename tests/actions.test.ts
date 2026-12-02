// What the actions do to the log and which cards they bring (src/actions.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { finishBook, nextWake, saveFix, settleLog, stopReading } from "../src/actions.ts";
import type { Config } from "../src/config.ts";
import { emptyLog, setMinutes, startClock } from "../src/log.ts";
import { momentOf } from "../src/reading.ts";

const config: Config = {
  readers: 2,
  names: ["Maya", "Otto", "Reader 3", "Reader 4"],
  goals: [100, 150, 100, 100],
  weekStart: 1,
  longest: 120,
  sounds: true,
};
const time = (hour: number, minute = 0): number => new Date(2026, 10, 25, hour, minute).getTime();
const wednesday = momentOf(time(12), config);

test("stopping says what the table gained; meeting the goal brings GOAL!, once a week", () => {
  const log = emptyLog();
  setMinutes(log, 0, wednesday.week, 85);
  startClock(log, 0, time(17));
  const cards = stopReading(log, config, 0, momentOf(time(17, 16), config));
  assert.deepEqual(cards.map((card) => card.wide ?? card.text), ["+16 min", "goal", "Goal met!"]);
  startClock(log, 0, time(18));
  const again = stopReading(log, config, 0, momentOf(time(18, 5), config));
  assert.deepEqual(again.map((card) => card.text), ["+5 min"]);
});

test("a session under a minute says so", () => {
  const log = emptyLog();
  startClock(log, 1, time(17));
  assert.equal(stopReading(log, config, 1, momentOf(time(17) + 20000, config))[0].text, "Under a minute");
});

test("a book done counts in the week", () => {
  const log = emptyLog();
  finishBook(log, 1, wednesday);
  assert.equal(finishBook(log, 1, wednesday)[0].text, "2 this week");
});

test("a saved fix shows the item and number, and can meet the goal", () => {
  const log = emptyLog();
  const cards = saveFix(log, config, 0, { kind: "day", day: wednesday.today }, 110, wednesday);
  assert.equal(cards[0].text, "Today 110 min");
  assert.equal(cards[1].wide, "goal");
  assert.equal(saveFix(log, config, 0, { kind: "books" }, 3, wednesday)[0].text, "Books 3");
});

test("a forgotten clock stops itself with its cards; a removed reader's clock stops quietly", () => {
  const log = emptyLog();
  startClock(log, 0, time(9));
  startClock(log, 3, time(9));
  const settled = settleLog(log, config, momentOf(time(12), config));
  assert.equal(settled.changed, true);
  assert.deepEqual(settled.stopped, [0, 3]);
  assert.deepEqual(settled.cards.map((card) => card.wide ?? card.text).slice(0, 2), ["Stopped at 2 h", "Hold OK to fix"]);
});

test("the app wakes for fresh minutes while a clock runs, else at midnight", () => {
  const log = emptyLog();
  assert.ok(nextWake(log, config, time(12)) > 11 * 3600 * 1000);
  startClock(log, 0, time(12));
  assert.equal(nextWake(log, config, time(12)), 20000);
});
