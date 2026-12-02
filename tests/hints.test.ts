// The first launch's tips (src/hints.ts): one card per control, Back puts them away, seen only once ended. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { HINT_CARDS } from "../src/front.ts";
import { TURN_GUARD_MS, createHints } from "../src/hints.ts";

/** Tips with their own clock and their own "seen" flag. */
function setup(seenBefore = false) {
  let clock = 1000;
  let seen = seenBefore;
  let dones = 0;
  const hints = createHints(
    () => undefined,
    () => (dones += 1),
    (err) => assert.fail(String(err)),
    () => seen,
    () => (seen = true),
    () => clock,
  );
  return {
    hints,
    tick: (ms: number) => (clock += ms),
    seen: () => seen,
    dones: () => dones,
  };
}

test("each press moves on one card and nothing else; after the last they end and count as seen", () => {
  const t = setup();
  t.hints.begin(false);
  assert.equal(t.hints.current(), 0);
  for (let card = 1; card < HINT_CARDS; card += 1) {
    t.hints.step(false);
    assert.equal(t.hints.current(), card);
    assert.equal(t.seen(), false, "not seen in the middle");
  }
  t.hints.step(false);
  assert.equal(t.hints.current(), -1);
  assert.equal(t.seen(), true);
  assert.equal(t.dones(), 1);
});

test("a turn moves on one card, and the rest of the same turn moves none", () => {
  const t = setup();
  t.hints.begin(false);
  t.tick(TURN_GUARD_MS);
  t.hints.step(true);
  assert.equal(t.hints.current(), 1);
  t.tick(100);
  t.hints.step(true);
  t.hints.step(true);
  assert.equal(t.hints.current(), 1);
  t.tick(TURN_GUARD_MS);
  t.hints.step(true);
  assert.equal(t.hints.current(), 2);
  t.hints.stop();
});

test("the rest of a turn that ended the cards does nothing; a turn after that counts", () => {
  const t = setup();
  t.hints.begin(false);
  for (let card = 1; card < HINT_CARDS; card += 1) t.hints.step(false);
  t.tick(TURN_GUARD_MS);
  t.hints.step(true);
  assert.equal(t.hints.current(), -1);
  t.tick(100);
  assert.equal(t.hints.settling(), true);
  t.tick(TURN_GUARD_MS);
  assert.equal(t.hints.settling(), false);
  const byOk = setup();
  byOk.hints.begin(false);
  for (let card = 0; card < HINT_CARDS; card += 1) byOk.hints.step(false);
  assert.equal(byOk.hints.settling(), false, "a turn after the cards ended with OK counts at once");
});

test("Back puts them away and they count as seen; leaving in the middle leaves them unseen", () => {
  const back = setup();
  back.hints.begin(false);
  back.hints.end();
  assert.equal(back.hints.current(), -1);
  assert.equal(back.seen(), true);
  const closed = setup();
  closed.hints.begin(false);
  closed.hints.step(false);
  closed.hints.stop();
  assert.equal(closed.hints.current(), -1);
  assert.equal(closed.seen(), false, "they come back at the next launch");
});

test("seen before: none, unless Show tips is Always", () => {
  const once = setup(true);
  once.hints.begin(false);
  assert.equal(once.hints.current(), -1);
  const always = setup(true);
  always.hints.begin(true);
  assert.equal(always.hints.current(), 0);
  always.hints.stop();
});
