// What each action does to the log, and the cards that mark it: reading stopped, a book finished, a day fixed, and the
// log brought up to now. Pure apart from the log it changes, so tests/actions.test.ts tries them without a bar.
import type { Card } from "./cards.ts";
import type { Config } from "./config.ts";
import { nextMidnight } from "./days.ts";
import { READER_COLORS } from "./elements.ts";
import { type FixItem, itemLabel } from "./fix.ts";
import {
  READERS,
  type Log,
  addBook,
  goalJustMet,
  rollStreaks,
  runEnd,
  running,
  setMinutes,
  setWeekBooks,
  stopClock,
  weekBooks,
} from "./log.ts";
import { type Who, bookDoneCard, forgottenCards, gainText, goalCards, minutesCard } from "./moments.ts";
import { type Moment, goalMet, readerMinutes, readerTotal, streakNow } from "./reading.ts";

/** A reader's name and goal from the settings, and their color, which moves with their minutes (owners.ts). */
export function who(log: Log, config: Config, place: number): Who {
  return { name: config.names[place], color: READER_COLORS[log.colors[place]], goal: config.goals[place] };
}

/** The goal's cards, when going from `before` to `after` minutes met it for the first time this week. */
function goalReached(log: Log, config: Config, place: number, before: number, after: number, at: Moment): Card[] {
  if (!goalJustMet(log, place, at.week, before, after, config.goals[place])) return [];
  return goalCards(who(log, config, place), streakNow(log, config, place, at));
}

/** Start, while the reader's clock runs: it stops, and the card says what the week's table gained. */
export function stopReading(log: Log, config: Config, place: number, at: Moment): Card[] {
  const before = readerTotal(log, config, place, at.week, at, false);
  // A session past midnight at the week's end puts minutes into both weeks.
  const beforeLastWeek = readerTotal(log, config, place, at.week - 7, at, false);
  stopClock(log, place, at.ms, config.longest);
  const after = readerTotal(log, config, place, at.week, at);
  const gained = after - before + (readerTotal(log, config, place, at.week - 7, at) - beforeLastWeek);
  const text = gained > 0 ? gainText(gained) : "Under a minute";
  return [minutesCard(who(log, config, place), before, after, text), ...goalReached(log, config, place, before, after, at)];
}

/** OK pressed twice on a reader's page: a book is done. */
export function finishBook(log: Log, place: number, at: Moment): Card[] {
  addBook(log, place, at.today);
  return [bookDoneCard(weekBooks(log, place, at.week))];
}

/** A fix item's number as the log holds it: the day's minutes, or the week's books. */
export function fixValue(log: Log, config: Config, place: number, item: FixItem, at: Moment): number {
  if (item.kind === "books") return weekBooks(log, place, at.week);
  return readerMinutes(log, config, place, at.week, at)[item.day - at.week] ?? 0;
}

/** The item with the number saved, "Tue 24 15 min" or "Books 3": what the card after a fix says. */
function fixLabel(item: FixItem, value: number, at: Moment): string {
  return item.kind === "books" ? `Books ${value}` : `${itemLabel(item, at.today)} ${value} min`;
}

/** OK on a fix screen while setting the number: it is saved, and the card shows the stack as it now stands. */
export function saveFix(log: Log, config: Config, place: number, item: FixItem, value: number, at: Moment): Card[] {
  const before = readerTotal(log, config, place, at.week, at);
  if (item.kind === "books") setWeekBooks(log, place, at.week, at.today, value);
  else setMinutes(log, place, item.day, value);
  const after = readerTotal(log, config, place, at.week, at);
  return [minutesCard(who(log, config, place), before, after, fixLabel(item, value, at)), ...goalReached(log, config, place, before, after, at)];
}

/** While a clock runs, the table's minutes are brought up to date this often. */
export const LIVE_EVERY_MS = 20000;

/** How long until the app must wake: for fresh minutes while a clock runs, a forgotten clock, or midnight. */
export function nextWake(log: Log, config: Config, ms: number): number {
  let wait = nextMidnight(ms) - ms + 500;
  for (let place = 0; place < config.readers; place += 1) {
    if (running(log, place)) wait = Math.min(wait, LIVE_EVERY_MS, Math.max(0, runEnd(log, place, config.longest) - ms) + 50);
  }
  return Math.max(100, wait);
}

export interface Settled {
  /** True when the log changed and must be saved. */
  readonly changed: boolean;
  /** The readers whose clocks were stopped: their count-up elements go. */
  readonly stopped: readonly number[];
  readonly cards: readonly Card[];
}

/**
 * Brings the log up to now: a clock past the longest a session may count stops itself (also while the app was
 * closed), a clock whose reader was taken out of the settings stops, and a new week counts the last into the streaks.
 */
export function settleLog(log: Log, config: Config, at: Moment): Settled {
  let changed = false;
  const stopped: number[] = [];
  const cards: Card[] = [];
  for (let place = 0; place < READERS; place += 1) {
    if (!running(log, place)) continue;
    if (place >= config.readers) {
      stopClock(log, place, at.ms, config.longest);
    } else if (at.ms >= runEnd(log, place, config.longest)) {
      const before = readerTotal(log, config, place, at.week, at, false);
      stopClock(log, place, at.ms, config.longest);
      const after = readerTotal(log, config, place, at.week, at);
      cards.push(...forgottenCards(who(log, config, place), before, after, config.longest));
      cards.push(...goalReached(log, config, place, before, after, at));
    } else {
      continue;
    }
    stopped.push(place);
    changed = true;
  }
  if (rollStreaks(log, at.week, (place, first) => goalMet(log, config, place, first, at))) changed = true;
  return { changed, stopped, cards };
}
