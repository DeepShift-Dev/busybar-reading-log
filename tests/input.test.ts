// What each control means (src/input.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { asPress, decode } from "../src/input.ts";

test("a button counts on its short press or its hold, never on press, release or the repeats of a hold", () => {
  for (const key of ["start", "ok", "back"] as const) {
    assert.equal(decode({ key, action: "press" }), null);
    assert.equal(decode({ key, action: "release" }), null);
    assert.equal(decode({ key, action: "repeat" }), null);
    assert.deepEqual(decode({ key, action: "short" }), { kind: key });
  }
});

test("only OK has a hold; Start/Pause and Back held a moment too long still count as a press", () => {
  assert.deepEqual(decode({ key: "ok", action: "long" }), { kind: "hold" });
  assert.deepEqual(decode({ key: "start", action: "long" }), { kind: "start" });
  assert.deepEqual(decode({ key: "back", action: "long" }), { kind: "back" });
});

test("where OK held has no job of its own, it counts as OK", () => {
  assert.deepEqual(asPress({ kind: "hold" }), { kind: "ok" });
  assert.deepEqual(asPress({ kind: "start" }), { kind: "start" });
});

test("the wheel turns by its clicks", () => {
  assert.deepEqual(decode({ key: "encoder", action: "clockwise", delta: 1 }), { kind: "turn", delta: 1 });
  assert.deepEqual(decode({ key: "encoder", action: "counterclockwise", delta: -1 }), { kind: "turn", delta: -1 });
});
