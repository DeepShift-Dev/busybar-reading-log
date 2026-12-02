// The reading log and its rules: the seconds each reader read on each day, the books each finished, the clocks that
// run, the goal and the streaks of weeks with it met. Nothing here talks to the BUSY Bar, so tests/log.test.ts can
// try it without one.
//
// A running clock is not counted up by the app: the log keeps the moment it started, and its seconds are worked out
// whenever they are needed. So a clock keeps counting while the app is closed, and is right when the app comes back.
// A session counts at most `longest` minutes: past that, the clock is taken as forgotten.
//
// Each place in the log belongs to a reader by name (`owners`), and keeps that reader's color: when the names in the
// settings change, owners.ts moves the places so a reader's minutes follow their name.
import { split } from "./days.ts";

/** The most readers the app keeps: places 0 to 3. */
export const READERS = 4;
/** Days kept: enough for this week and last week, whichever day the week starts on. */
export const KEEP_DAYS = 14;
/** The most letters of a name kept on a place: as many as a name may have (boxes.ts), so a long name finds its own. */
const OWNER_LETTERS = 12;
export const MAX_DAY_MINUTES = 24 * 60;
export const MAX_BOOKS = 99;
/** The books of the stack when the goal is met: each one stands for a fifth of the goal. */
export const STACK_BOOKS = 5;
const MAX_STREAK = 999;
/** A day's row holds the seconds of each reader, then the books of each. */
const ROW_LENGTH = READERS * 2;

export interface Log {
  /** Per day number: the seconds each reader read that day, then the books each of them finished. */
  days: Record<string, number[]>;
  /** When each reader's clock started, in ms since 1970 on the app's clock; 0 while it is stopped. */
  run: number[];
  /** Weeks in a row each reader met the goal, up to and with the week that begins on `through`. */
  streak: number[];
  /** The first day of the last week counted into the streaks; 0 before any was. */
  through: number;
  /** For each reader, the first day of the last week whose goal was celebrated; 0 for none. */
  cheered: number[];
  /** The name each place belongs to, as last typed; "" for a place no name has had yet. */
  owners: string[];
  /** Each place's color, 0 to 3: it moves with its reader, so a child keeps their color when the names change. */
  colors: number[];
  /** How many names the settings listed when the places were last arranged: the places past them are not shown. */
  listed: number;
}

const perReader = (): number[] => [0, 0, 0, 0];

export function emptyLog(): Log {
  return {
    days: {},
    run: perReader(),
    streak: perReader(),
    through: 0,
    cheered: perReader(),
    owners: ["", "", "", ""],
    colors: [0, 1, 2, 3],
    listed: 0,
  };
}

function dayRow(log: Log, day: number): number[] | undefined {
  return log.days[String(day)];
}

function ensureDayRow(log: Log, day: number): number[] {
  const key = String(day);
  const found = log.days[key];
  if (found !== undefined) return found;
  const made: number[] = [];
  for (let i = 0; i < ROW_LENGTH; i += 1) made.push(0);
  log.days[key] = made;
  return made;
}

export function running(log: Log, place: number): boolean {
  return log.run[place] > 0;
}

/** The moment a running clock is taken as forgotten and stops counting, in ms since 1970. */
export function runEnd(log: Log, place: number, longest: number): number {
  return log.run[place] + longest * 60000;
}

/**
 * A clock that started later than now is put to now. It can only come from the bar's clock being set back: the time
 * between cannot be known, and a clock that never counts would lose the whole session.
 */
export function settleClocks(log: Log, now: number): boolean {
  let changed = false;
  for (let place = 0; place < READERS; place += 1) {
    if (log.run[place] > now) {
      log.run[place] = now;
      changed = true;
    }
  }
  return changed;
}

export function startClock(log: Log, place: number, now: number): void {
  if (log.run[place] === 0) log.run[place] = now;
}

/** Stops a reader's clock and puts its time into the days it fell on. */
export function stopClock(log: Log, place: number, now: number, longest: number): void {
  const began = log.run[place];
  if (began === 0) return;
  const end = Math.min(now, runEnd(log, place, longest));
  log.run[place] = 0;
  for (const [day, seconds] of split(began, end)) {
    const row = ensureDayRow(log, day);
    row[place] = Math.min(MAX_DAY_MINUTES * 60, row[place] + Math.round(seconds));
  }
}

/**
 * The minutes a reader read on each day of a week, from its first day; null for a day still to come. A running
 * clock's time so far is included unless `withClock` is false. Each day is rounded to the nearest minute, as it
 * would be written on a reading log.
 */
export function weekMinutes(
  log: Log,
  place: number,
  first: number,
  today: number,
  now: number,
  longest: number,
  withClock = true,
): Array<number | null> {
  const seconds = [0, 0, 0, 0, 0, 0, 0];
  if (withClock && running(log, place)) {
    for (const [day, piece] of split(log.run[place], Math.min(now, runEnd(log, place, longest)))) {
      if (day >= first && day < first + 7) seconds[day - first] += piece;
    }
  }
  const minutes: Array<number | null> = [];
  for (let d = 0; d < 7; d += 1) {
    const day = first + d;
    minutes.push(day > today ? null : Math.round(((dayRow(log, day)?.[place] ?? 0) + seconds[d]) / 60));
  }
  return minutes;
}

/** A week's minutes: the sum of its days as shown, so the total always matches the days written down. */
export function sum(minutes: ReadonlyArray<number | null>): number {
  let total = 0;
  for (const each of minutes) total += each ?? 0;
  return total;
}

/** How many books of the stack a week's minutes come to: 0 to 5, a book for each fifth of the goal. */
export function stackLevel(total: number, goal: number): number {
  return goal > 0 ? Math.min(STACK_BOOKS, Math.floor((STACK_BOOKS * total) / goal)) : 0;
}

/**
 * Whether going from `before` to `after` minutes meets the goal for the first time this week: then the week is
 * marked, so fixing a day down and up again does not celebrate twice.
 */
export function goalJustMet(log: Log, place: number, week: number, before: number, after: number, goal: number): boolean {
  if (before >= goal || after < goal || log.cheered[place] === week) return false;
  log.cheered[place] = week;
  return true;
}

/** The books a reader finished in a week. */
export function weekBooks(log: Log, place: number, first: number): number {
  let books = 0;
  for (let d = 0; d < 7; d += 1) books += dayRow(log, first + d)?.[READERS + place] ?? 0;
  return books;
}

export function addBook(log: Log, place: number, day: number): void {
  const row = ensureDayRow(log, day);
  row[READERS + place] = Math.min(MAX_BOOKS, row[READERS + place] + 1);
}

/** Sets the minutes a reader read on a day: what a parent fixes. */
export function setMinutes(log: Log, place: number, day: number, minutes: number): void {
  ensureDayRow(log, day)[place] = Math.max(0, Math.min(MAX_DAY_MINUTES, Math.round(minutes))) * 60;
}

/** Sets how many books a reader finished in a week: more are put on `today`, fewer taken from the latest days first. */
export function setWeekBooks(log: Log, place: number, first: number, today: number, count: number): void {
  const wanted = Math.max(0, Math.min(MAX_BOOKS, Math.round(count)));
  let change = wanted - weekBooks(log, place, first);
  if (change > 0) {
    const row = ensureDayRow(log, today);
    row[READERS + place] = Math.min(MAX_BOOKS, row[READERS + place] + change);
    return;
  }
  for (let day = first + 6; day >= first && change < 0; day -= 1) {
    const row = dayRow(log, day);
    if (row === undefined) continue;
    const taken = Math.min(row[READERS + place], -change);
    row[READERS + place] -= taken;
    change += taken;
  }
}

/** Whether a place holds anything of a reader's: a clock, a streak, or minutes or books on a day kept. */
export function hasReading(log: Log, place: number): boolean {
  if (log.run[place] > 0 || log.streak[place] > 0) return true;
  for (const key of Object.keys(log.days)) {
    const row = log.days[key];
    if (row[place] > 0 || row[READERS + place] > 0) return true;
  }
  return false;
}

/** Moves every reader's data: place `p` gets what place `order[p]` held. `order` lists each place once. */
export function reorder(log: Log, order: readonly number[]): void {
  const moved = <T>(list: readonly T[]): T[] => order.map((from) => list[from]);
  for (const key of Object.keys(log.days)) {
    const row = log.days[key];
    log.days[key] = [...moved(row.slice(0, READERS)), ...moved(row.slice(READERS))];
  }
  log.run = moved(log.run);
  log.streak = moved(log.streak);
  log.cheered = moved(log.cheered);
  log.owners = moved(log.owners);
  log.colors = moved(log.colors);
}

/** Forgets the days older than the ones kept. */
export function prune(log: Log, today: number): void {
  for (const key of Object.keys(log.days)) {
    if (Number(key) <= today - KEEP_DAYS) delete log.days[key];
  }
}

/**
 * Brings the streaks up to the week before the one that begins on `current`. `met` says whether a reader met the
 * goal in the week that begins on a day; a week the log has no days of was not met. True when anything changed.
 */
export function rollStreaks(log: Log, current: number, met: (place: number, first: number) => boolean): boolean {
  const last = current - 7;
  if (log.through === last) return false;
  const gap = last - log.through;
  for (let place = 0; place < READERS; place += 1) {
    let streak = log.streak[place];
    if (log.through === 0 || gap > 7 * 3) {
      // Nothing to carry over: the first week, or weeks so long ago that the log no longer has them.
      streak = met(place, last) ? 1 : 0;
    } else if (gap > 0 && gap % 7 === 0) {
      for (let week = log.through + 7; week <= last; week += 7) streak = met(place, week) ? streak + 1 : 0;
    } else {
      // The day the week starts on was changed: the streak carries over if last week was met.
      streak = met(place, last) ? Math.max(1, streak) : 0;
    }
    log.streak[place] = Math.min(MAX_STREAK, streak);
  }
  log.through = last;
  return true;
}

function wholeNumber(value: unknown, most: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(most, Math.max(0, Math.round(n))) : 0;
}

function wholeNumbers(value: unknown, length: number, most: number): number[] {
  const list: unknown[] = Array.isArray(value) ? value : [];
  const out: number[] = [];
  for (let i = 0; i < length; i += 1) out.push(wholeNumber(list[i], most));
  return out;
}

/** The log as saved, with whatever is not a sane number put right; an empty one when there is nothing usable. */
export function parseLog(text: string | null): Log {
  if (text === null) return emptyLog();
  try {
    const saved = JSON.parse(text) as {
      d?: unknown;
      r?: unknown;
      k?: unknown;
      t?: unknown;
      c?: unknown;
      n?: unknown;
      o?: unknown;
      l?: unknown;
    };
    const log = emptyLog();
    if (saved.d !== null && typeof saved.d === "object") {
      const days = saved.d as Record<string, unknown>;
      for (const key of Object.keys(days)) {
        const day = Number(key);
        if (!Number.isInteger(day) || day <= 0) continue;
        const row = wholeNumbers(days[key], ROW_LENGTH, MAX_DAY_MINUTES * 60);
        for (let i = READERS; i < ROW_LENGTH; i += 1) row[i] = Math.min(MAX_BOOKS, row[i]);
        log.days[String(day)] = row;
      }
    }
    log.run = wholeNumbers(saved.r, READERS, Number.MAX_SAFE_INTEGER);
    log.streak = wholeNumbers(saved.k, READERS, MAX_STREAK);
    log.through = wholeNumber(saved.t, 1e7);
    log.cheered = wholeNumbers(saved.c, READERS, 1e7);
    const owners: unknown[] = Array.isArray(saved.n) ? saved.n : [];
    log.owners = log.owners.map((_, place) => (typeof owners[place] === "string" ? String(owners[place]).slice(0, OWNER_LETTERS) : ""));
    const colors = wholeNumbers(saved.o, READERS, READERS - 1);
    // The colors must be the four, each once; anything else starts again from one color per place.
    if (colors.every((color) => colors.indexOf(color) === colors.lastIndexOf(color))) log.colors = colors;
    log.listed = wholeNumber(saved.l, READERS);
    return log;
  } catch {
    return emptyLog();
  }
}

export function logText(log: Log): string {
  return JSON.stringify({
    d: log.days,
    r: log.run,
    k: log.streak,
    t: log.through,
    c: log.cheered,
    n: log.owners,
    o: log.colors,
    l: log.listed,
  });
}
