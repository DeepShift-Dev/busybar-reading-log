// The Last week page's front: last week's numbers, one at a time and by themselves, then where the whole table is.
//
//   Last week / Nov 23-29  ->  for each reader: their minutes against the goal, then their books if they finished any
//   ->  Full report / on back display  ->  and round again
//
// A slide follows the one before every SLIDE_MS; Start/Pause or OK shows the next at once. The slides are pure, so
// tests/recap.test.ts can try them away from the bar; the cycle is a timer and a count.
import { GOLD, SOFT, WHITE } from "./elements.ts";
import { type Timer, createTimer } from "./timer.ts";

/** How long a slide shows: time to read two short lines at a glance, and calm. */
export const SLIDE_MS = 3000;

/** A reader as the slides need them: last week's numbers. */
export interface RecapReader {
  readonly name: string;
  readonly color: string;
  readonly total: number;
  readonly goal: number;
  readonly books: number;
}

/** One slide: the big line and the line under it, each in its color. */
export interface Slide {
  readonly title: string;
  readonly titleColor: string;
  readonly note: string;
  readonly noteColor: string;
}

/** "1 book", "2 books". */
export function booksText(books: number): string {
  return books === 1 ? "1 book" : `${books} books`;
}

/** Last week's slides, in order: the week, each reader's minutes and books, then where the full report is. */
export function recapSlides(dates: string, readers: readonly RecapReader[]): Slide[] {
  const slides: Slide[] = [{ title: "Last week", titleColor: WHITE, note: dates, noteColor: SOFT }];
  for (const reader of readers) {
    const met = reader.total >= reader.goal;
    slides.push({ title: reader.name, titleColor: reader.color, note: `${reader.total} of ${reader.goal} min`, noteColor: met ? GOLD : SOFT });
    if (reader.books > 0) slides.push({ title: reader.name, titleColor: reader.color, note: booksText(reader.books), noteColor: WHITE });
  }
  slides.push({ title: "Full report", titleColor: WHITE, note: "on back display", noteColor: SOFT });
  return slides;
}

export interface Cycle {
  /** How many slides on since the page opened; the slide shown is this, round the list. */
  readonly count: number;
  /** Starts the slides from the first when the page opens, and stops them when it closes; else nothing. */
  show(open: boolean): void;
  /** The next slide at once, which then shows its full time. */
  next(): void;
  /** Stops for good. */
  stop(): void;
}

/** The slides' clock: `changed` runs whenever the slide shown changes by itself. */
export function createCycle(changed: () => void, timer: Timer = createTimer()): Cycle {
  let count = 0;
  let open = false;
  const wait = (): void =>
    timer.start(SLIDE_MS, () => {
      count += 1;
      changed();
      wait();
    });
  return {
    get count() {
      return count;
    },
    show(now) {
      if (now === open) return;
      open = now;
      count = 0;
      if (open) wait();
      else timer.cancel();
    },
    next() {
      if (!open) return;
      count += 1;
      wait();
    },
    stop() {
      open = false;
      timer.cancel();
    },
  };
}
