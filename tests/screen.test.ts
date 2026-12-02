// The screen against a stand-in bar (src/screen.ts). Run: npm test
//
// Firmware 1.5.1 answers 409 to every draw and clear of an app while a BUSY or custom timer runs or is paused ("Not
// drawn due to low priority", "not cleared due to low priority"). The emulator has only 1.4.1 and 1.3.1, so the
// refusal is played here by a stand-in: the screen must not report it, must not get stuck, and must leave both
// displays showing the newest frame, whole, once the timer ends.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import type { Element } from "../src/bar.ts";
import { type Displays, type Frame, MAX_PER_REQUEST, OFF_X, RETRY_MS, createScreen, refused } from "../src/screen.ts";

/** A stand-in bar: what it shows, by element id, and every request it was sent. */
function standIn() {
  const shown = new Map<string, string>();
  const calls: string[] = [];
  /** Every draw request's elements, in order. */
  const requests: Element[][] = [];
  let timer = false;
  let broken = false;
  const no = (words: string): Error => Object.assign(new Error(`answered 409: {"error":"${words}"}`), { status: 409 });
  const displays: Displays = {
    async draw(_app, elements, led) {
      calls.push(`draw ${elements.map((e) => e.id).join(",")}${led === undefined ? "" : ` ${led}`}`);
      requests.push([...elements]);
      if (broken) throw new Error("socket error");
      if (timer) throw no("Not drawn due to low priority");
      for (const element of elements) shown.set(element.id, JSON.stringify(element));
    },
    async clear(_app, ids) {
      calls.push(ids === undefined ? "clear all" : `clear ${ids.join(",")}`);
      if (broken) throw new Error("socket error");
      if (timer) throw no("not cleared due to low priority");
      if (ids === undefined) shown.clear();
      else for (const id of ids) shown.delete(id);
    },
  };
  return {
    displays,
    shown,
    calls,
    requests,
    set timer(on: boolean) {
      timer = on;
    },
    set broken(on: boolean) {
      broken = on;
    },
  };
}

const rect = (id: string, x: number): Element => ({
  id,
  type: "rectangle",
  x,
  y: 0,
  width: 1,
  height: 1,
  fill: "solid",
  fill_colors: ["#FFFFFFFF"],
  border_width: 0,
  align: "top_left",
});

/** A frame: front elements, and a back display named by its key. */
const frame = (front: Element[], backKey = "week", led?: string): Frame => ({
  front,
  backKey,
  back: () => [{ ...rect(`b-${backKey}`, 0), display: "back" }],
  led,
});

/** Lets the screen's awaited requests run to their end. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};

test("a refusal is told apart from other failures", () => {
  assert.equal(refused(Object.assign(new Error("DELETE /display/draw answered 409: ..."), { status: 409 })), true);
  assert.equal(refused(new Error("Not drawn due to low priority")), true);
  assert.equal(refused(new Error("socket error")), false);
  assert.equal(refused("409"), false);
  assert.equal(refused(null), false);
});

test("one request swaps the screen: the old elements go in it, moved off, and are cleared after", async () => {
  const bar = standIn();
  const reports: unknown[] = [];
  const screen = createScreen("app", bar.displays, (err) => reports.push(err));
  screen.show(frame([rect("a", 0), rect("b", 1)]));
  await settle();
  screen.show(frame([rect("a", 0), rect("c", 2)]));
  await settle();
  screen.show(frame([rect("a", 0), rect("c", 2)], "last"));
  await settle();
  // Only what changed is sent, the back only when its key changes, and no clear ever comes before the draw.
  assert.deepEqual(bar.calls, ["draw a,b,b-week", "draw b,c", "clear b", "draw b-week,b-last", "clear b-week"]);
  // The old elements ride in the new frame's request as they were drawn, but off the display.
  assert.deepEqual(bar.requests[1][0], { ...rect("b", 1), x: OFF_X });
  assert.deepEqual(bar.requests[2][0], { ...rect("b-week", 0), display: "back", x: OFF_X });
  assert.deepEqual([...bar.shown.keys()].sort(), ["a", "b-last", "c"]);
  assert.deepEqual(reports, []);
});

test("after a reset the next frame goes whole, with the old moved off and no clear before it", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar.displays, () => undefined);
  screen.show(frame([rect("a", 0), rect("b", 1)]));
  await settle();
  screen.reset();
  screen.show(frame([rect("a", 0), rect("c", 2)]));
  await settle();
  assert.deepEqual(bar.calls.slice(1), ["draw b,a,c,b-week", "clear b"]);
  assert.equal(bar.requests[1][0].x, OFF_X);
  assert.deepEqual([...bar.shown.keys()].sort(), ["a", "b-week", "c"]);
});

test("an element moved off and wanted again is drawn again where it belongs", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar.displays, () => undefined);
  screen.show(frame([rect("a", 0), rect("b", 1)]));
  await settle();
  screen.show(frame([rect("a", 0)]));
  await settle();
  screen.show(frame([rect("a", 0), rect("b", 1)]));
  await settle();
  assert.deepEqual(bar.calls.slice(-1), ["draw b"]);
  assert.equal(bar.shown.get("b"), JSON.stringify(rect("b", 1)));
});

test("while a timer holds the displays, frames wait unreported and go whole when it ends", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const bar = standIn();
    const reports: unknown[] = [];
    const screen = createScreen("app", bar.displays, (err) => reports.push(err));
    screen.show(frame([rect("a", 0), rect("b", 1)]));
    await settle();

    // A timer starts: the next frame's draw is refused.
    bar.timer = true;
    screen.show(frame([rect("a", 0), rect("c", 2)], "week", "#50E080FF"));
    await settle();
    assert.equal(bar.calls.at(-1), "draw b,c #50E080FF");
    // Newer frames wait for the retry instead of hammering the bar.
    screen.show(frame([rect("a", 5), rect("d", 3)], "last"));
    await settle();
    assert.equal(bar.calls.at(-1), "draw b,c #50E080FF");

    // Still held at the retry: refused again, quietly.
    mock.timers.tick(RETRY_MS);
    await settle();
    assert.equal(bar.calls.at(-1), "clear all");

    // The timer ends: at the next retry the displays are cleared and the newest frame is sent whole, back included,
    // without the blink of a moment that has passed.
    bar.timer = false;
    const before = bar.calls.length;
    mock.timers.tick(RETRY_MS);
    await settle();
    assert.deepEqual(bar.calls.slice(before), ["clear all", "draw a,d,b-last"]);
    assert.deepEqual([...bar.shown.keys()].sort(), ["a", "b-last", "d"]);
    assert.equal(bar.shown.get("a"), JSON.stringify(rect("a", 5)));
    assert.deepEqual(reports, [], "a refusal is expected, not an error");

    // And it carries on as before, sending only what changed.
    screen.show(frame([rect("a", 5)], "last"));
    await settle();
    assert.deepEqual(bar.calls.slice(-2), ["draw d", "clear d"]);
    screen.close();
  } finally {
    mock.timers.reset();
  }
});

test("a clear refused after the draw leaves the old element off the display; the next clear takes it", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const bar = standIn();
    const reports: unknown[] = [];
    const screen = createScreen("app", bar.displays, (err) => reports.push(err));
    screen.show(frame([rect("a", 0)]));
    await settle();
    // The draw goes through, then a timer starts and the clear of "a" is refused.
    const draw = bar.displays.draw;
    bar.displays.draw = async (app, elements, led) => {
      await draw(app, elements, led);
      bar.timer = true;
    };
    screen.show(frame([rect("e", 4)]));
    await settle();
    bar.displays.draw = draw;
    assert.deepEqual(bar.calls.slice(-2), ["draw a,e", "clear a"]);
    assert.equal(JSON.parse(bar.shown.get("a") ?? "{}").x, OFF_X, "the new frame shows alone; the old one waits off it");
    assert.deepEqual(reports, []);
    // The timer ends; the next frame's clear takes the waiting element along, and nothing is sent again whole.
    bar.timer = false;
    screen.show(frame([rect("e", 4), rect("f", 5)]));
    await settle();
    assert.deepEqual(bar.calls.slice(-2), ["draw f", "clear a"]);
    assert.deepEqual([...bar.shown.keys()].sort(), ["b-week", "e", "f"]);
    screen.close();
  } finally {
    mock.timers.reset();
  }
});

test("another failure is reported once, then the frame is tried again", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const bar = standIn();
    const reports: unknown[] = [];
    const screen = createScreen("app", bar.displays, (err) => reports.push(err));
    bar.broken = true;
    screen.show(frame([rect("a", 0)]));
    await settle();
    mock.timers.tick(RETRY_MS);
    await settle();
    mock.timers.tick(RETRY_MS);
    await settle();
    assert.equal(reports.length, 1);
    bar.broken = false;
    mock.timers.tick(RETRY_MS);
    await settle();
    assert.deepEqual([...bar.shown.keys()].sort(), ["a", "b-week"]);
    screen.close();
  } finally {
    mock.timers.reset();
  }
});

test("closing stops the retries", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const bar = standIn();
    const screen = createScreen("app", bar.displays, () => undefined);
    bar.timer = true;
    screen.show(frame([rect("a", 0)]));
    await settle();
    const sent = bar.calls.length;
    screen.close();
    mock.timers.tick(RETRY_MS * 3);
    await settle();
    assert.equal(bar.calls.length, sent);
  } finally {
    mock.timers.reset();
  }
});

test("no request carries more than 20 elements: a whole frame with four readers' week goes in slices", async () => {
  const bar = standIn();
  const screen = createScreen("app", bar.displays, () => undefined);
  // About what four readers make: 9 front elements, 62 on the back.
  const front = Array.from({ length: 9 }, (_, i) => rect(`f${i}`, i));
  const week: Frame = { front, backKey: "full", back: () => Array.from({ length: 62 }, (_, i) => ({ ...rect(`b${i}`, i), display: "back" as const })) };
  screen.show(week);
  await settle();
  // A short Back: the whole frame again, with a card's elements moved off.
  screen.show({ ...week, front: [...front, rect("card", 1)] });
  await settle();
  screen.reset();
  screen.show(week);
  await settle();
  for (const request of bar.requests) assert.ok(request.length <= MAX_PER_REQUEST, `${request.length} elements in one request`);
  assert.equal(MAX_PER_REQUEST, 20);
  // The old element goes off in the first request of the whole frame, with the front, before the back's table.
  const whole = bar.requests.slice(-4);
  assert.deepEqual(whole.map((request) => request.length), [20, 20, 20, 12]);
  assert.equal(whole[0][0].id, "card");
  assert.equal(whole[0][0].x, OFF_X);
  assert.deepEqual(whole[0].slice(1, 10).map((e) => e.id), front.map((e) => e.id));
  assert.equal(bar.shown.size, 71);
});
