// The Last week page's slides (src/recap.ts): their order and words, that each stands still on the page, and the cycle
// that moves them on. Every name used here is made up. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Element } from "../src/bar.ts";
import { GOLD, READER_COLORS, SOFT, WHITE } from "../src/elements.ts";
import { lastWeekFront } from "../src/front.ts";
import { type RecapReader, SLIDE_MS, booksText, createCycle, recapSlides } from "../src/recap.ts";
import type { Timer } from "../src/timer.ts";

const reader = (name: string, total: number, books: number, place = 0): RecapReader => ({ name, color: READER_COLORS[place], total, goal: 100, books });

test("the week, each reader's minutes then books, and last where the full report is", () => {
  const slides = recapSlides("Nov 23-29", [reader("Maya", 105, 2, 0), reader("Leo", 35, 0, 1)]);
  assert.deepEqual(
    slides.map((slide) => [slide.title, slide.note]),
    [
      ["Last week", "Nov 23-29"],
      ["Maya", "105 of 100 min"],
      ["Maya", "2 books"],
      ["Leo", "35 of 100 min"],
      ["Full report", "on back display"],
    ],
  );
  // Each reader's name in their color; a goal met in gold, one not yet met in the soft white.
  assert.equal(slides[1].titleColor, READER_COLORS[0]);
  assert.equal(slides[3].titleColor, READER_COLORS[1]);
  assert.equal(slides[1].noteColor, GOLD);
  assert.equal(slides[3].noteColor, SOFT);
  assert.equal(slides[0].titleColor, WHITE);
});

test("one book, many books; a reader who read nothing still has their slide", () => {
  assert.equal(booksText(1), "1 book");
  assert.equal(booksText(12), "12 books");
  const slides = recapSlides("Nov 23-29", [reader("Zoe", 0, 0)]);
  assert.deepEqual(
    slides.map((slide) => slide.note),
    ["Nov 23-29", "0 of 100 min", "on back display"],
  );
});

type Text = Element & { text: string; font: string; width?: number };

test("every slide stands still on the page: no line scrolls, even with four readers and long made-up names", () => {
  const names = ["Montgomery12", "Leo", "Bartholomew", "Zoe"];
  const readers = names.map((name, place) => reader(name, 999, 12, place));
  const dots = [0, 1, 2, 3, 4].map((at) => ({ shown: at === 4, reading: false }));
  for (const slide of recapSlides("Nov 23-29", readers)) {
    for (const e of lastWeekFront(slide, dots).elements) {
      if (e.type !== "text") continue;
      assert.equal((e as Text).width, undefined, `"${(e as Text).text}" scrolls`);
    }
  }
});

/** A timer the test runs by hand. */
function handTimer(): Timer & { fire(): void; pending(): boolean; ms: number } {
  let then: (() => void) | null = null;
  return {
    ms: 0,
    start(ms, run) {
      this.ms = ms;
      then = run;
    },
    cancel() {
      then = null;
    },
    fire() {
      const run = then;
      then = null;
      run?.();
    },
    pending: () => then !== null,
  };
}

test("the slides move on by themselves while the page is open, from the first each time it opens", () => {
  const timer = handTimer();
  let changes = 0;
  const cycle = createCycle(() => (changes += 1), timer);
  assert.equal(timer.pending(), false, "nothing runs before the page opens");
  cycle.show(true);
  assert.equal(timer.ms, SLIDE_MS);
  timer.fire();
  timer.fire();
  assert.equal(cycle.count, 2);
  assert.equal(changes, 2);
  cycle.show(true);
  assert.equal(cycle.count, 2, "showing the open page again changes nothing");
  cycle.show(false);
  assert.equal(timer.pending(), false, "the slides stop when the page closes");
  cycle.show(true);
  assert.equal(cycle.count, 0, "and start from the first when it opens again");
});

test("Start/Pause or OK: the next slide at once, which then shows its full time", () => {
  const timer = handTimer();
  const cycle = createCycle(() => undefined, timer);
  cycle.next();
  assert.equal(cycle.count, 0, "nothing while the page is closed");
  cycle.show(true);
  cycle.next();
  assert.equal(cycle.count, 1);
  assert.equal(timer.ms, SLIDE_MS);
  assert.ok(timer.pending());
  cycle.stop();
  assert.equal(timer.pending(), false);
});
