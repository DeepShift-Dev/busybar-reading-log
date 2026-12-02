// The reading log's rules and the calendar (src/log.ts, src/days.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { dayLabel, dayOf, split, weekLabel, weekOf } from "../src/days.ts";
import {
  addBook,
  emptyLog,
  goalJustMet,
  logText,
  parseLog,
  prune,
  rollStreaks,
  setMinutes,
  setWeekBooks,
  settleClocks,
  stackLevel,
  startClock,
  stopClock,
  sum,
  weekBooks,
  weekMinutes,
} from "../src/log.ts";

/** A moment in local time (npm test runs in America/New_York), in ms. */
const at = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number =>
  new Date(year, month - 1, day, hour, minute, second).getTime();

const HOUR = 3600;
const LONGEST = 120;
const wednesday = dayOf(at(2026, 11, 25, 12));
const monday = weekOf(wednesday, 1);

test("days and weeks: labels, the day a week starts on, a session cut at midnight", () => {
  assert.deepEqual([dayLabel(wednesday), weekLabel(monday), weekLabel(monday + 7)], ["Wed 25", "Nov 23-29", "Nov 30-Dec 6"]);
  assert.deepEqual([weekOf(wednesday, 1) - wednesday, weekOf(wednesday, 0) - wednesday], [-2, -3]);
  assert.deepEqual(split(at(2026, 11, 25, 23, 59, 30), at(2026, 11, 26, 0, 0, 30)), [
    [wednesday, 30],
    [wednesday + 1, 30],
  ]);
  // Nov 1, 2026 has 25 hours: the clocks go back.
  assert.deepEqual(split(at(2026, 10, 31, 23), at(2026, 11, 1, 23)).map((piece) => piece[1]), [HOUR, 24 * HOUR]);
});

test("a session past midnight at the week's end counts in both weeks", () => {
  const log = emptyLog();
  const sunday = dayOf(at(2026, 11, 29, 12));
  const now = at(2026, 11, 30, 0, 10);
  startClock(log, 0, at(2026, 11, 29, 23, 50));
  assert.equal(weekMinutes(log, 0, weekOf(sunday, 1), sunday + 1, now, LONGEST)[6], 10);
  assert.equal(weekMinutes(log, 0, sunday + 1, sunday + 1, now, LONGEST)[0], 10);
  assert.equal(sum(weekMinutes(log, 0, sunday + 1, sunday + 1, now, LONGEST, false)), 0);
  stopClock(log, 0, now, LONGEST);
  assert.equal(sum(weekMinutes(log, 0, weekOf(sunday, 1), sunday + 1, now, LONGEST)), 10);
  assert.equal(sum(weekMinutes(log, 0, sunday + 1, sunday + 1, now, LONGEST)), 10);
});

test("a forgotten clock counts at most the longest session", () => {
  const log = emptyLog();
  startClock(log, 1, at(2026, 11, 25, 15));
  assert.equal(weekMinutes(log, 1, monday, wednesday, at(2026, 11, 25, 20), LONGEST)[2], 120);
  stopClock(log, 1, at(2026, 11, 25, 20), LONGEST);
  assert.equal(weekMinutes(log, 1, monday, wednesday, at(2026, 11, 25, 20), LONGEST)[2], 120);
});

test("a start time later than now is put to now, so the session still counts", () => {
  const log = emptyLog();
  log.run[2] = at(2026, 11, 25, 18);
  assert.equal(settleClocks(log, at(2026, 11, 25, 12)), true);
  assert.equal(log.run[2], at(2026, 11, 25, 12));
  stopClock(log, 2, at(2026, 11, 25, 12, 30), LONGEST);
  assert.equal(weekMinutes(log, 2, monday, wednesday, at(2026, 11, 25, 13), LONGEST)[2], 30);
});

test("the stack: a book for each fifth of the goal", () => {
  assert.deepEqual([0, 19, 20, 99, 100, 250].map((total) => stackLevel(total, 100)), [0, 0, 1, 4, 5, 5]);
});

test("the goal is celebrated once a week", () => {
  const log = emptyLog();
  assert.equal(goalJustMet(log, 0, monday, 90, 105, 100), true);
  assert.equal(goalJustMet(log, 0, monday, 90, 105, 100), false);
  assert.equal(goalJustMet(log, 0, monday + 7, 90, 105, 100), true);
  assert.equal(goalJustMet(log, 1, monday, 100, 130, 100), false);
});

test("streaks: weeks in a row, the first week, a long gap, a moved week start", () => {
  const metWeeks = new Set([monday - 21, monday - 14, monday - 7]);
  const met = (place: number, first: number): boolean => place === 0 && metWeeks.has(first);
  const log = emptyLog();
  log.through = monday - 28;
  log.streak = [0, 4, 0, 0];
  rollStreaks(log, monday, met);
  assert.deepEqual([log.streak[0], log.streak[1], log.through], [3, 0, monday - 7]);
  assert.equal(rollStreaks(log, monday, met), false);
  const first = emptyLog();
  rollStreaks(first, monday, met);
  assert.deepEqual(first.streak.slice(0, 2), [1, 0]);
  const longAgo = emptyLog();
  longAgo.through = monday - 70;
  longAgo.streak = [9, 0, 0, 0];
  rollStreaks(longAgo, monday, met);
  assert.equal(longAgo.streak[0], 1);
  const moved = emptyLog();
  moved.through = monday - 8;
  moved.streak = [5, 5, 0, 0];
  rollStreaks(moved, monday, met);
  assert.deepEqual(moved.streak.slice(0, 2), [5, 0]);
});

test("books and minutes set by a fix; saving, reading back and forgetting old days", () => {
  const log = emptyLog();
  addBook(log, 2, wednesday - 1);
  addBook(log, 2, wednesday - 1);
  addBook(log, 2, wednesday);
  assert.equal(weekBooks(log, 2, monday), 3);
  setWeekBooks(log, 2, monday, wednesday, 1);
  assert.equal(weekBooks(log, 2, monday), 1);
  setWeekBooks(log, 2, monday, wednesday, 4);
  assert.equal(weekBooks(log, 2, monday), 4);
  setMinutes(log, 2, wednesday, 33);
  assert.equal(weekMinutes(log, 2, monday, wednesday, at(2026, 11, 25, 12), LONGEST)[2], 33);
  assert.equal(logText(parseLog(logText(log))), logText(log));
  prune(log, wednesday + 20);
  assert.equal(Object.keys(log.days).length, 0);
});

test("saved data that cannot be read, or holds wrong numbers, is put right", () => {
  assert.equal(logText(parseLog("{not json")), logText(emptyLog()));
  assert.deepEqual(parseLog('{"d":{"20782":[-5,"x",1e9]},"r":[null],"k":[3.7]}').days["20782"].slice(0, 3), [0, 0, 86400]);
});
