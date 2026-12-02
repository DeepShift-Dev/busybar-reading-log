// Days and weeks on the BUSY Bar's own calendar. A day is told by its number: days since 1 January 1970, counted in
// local time, so the number changes at local midnight. A week is told by the number of its first day.

export const DAY_MS = 86400000;

const DAY_NAMES: readonly string[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS: readonly string[] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The number of the day a moment (ms since 1970) falls on, in local time. */
export function dayOf(ms: number): number {
  const at = new Date(ms);
  return Math.floor(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / DAY_MS);
}

/** 0 for Sunday to 6 for Saturday. 1 January 1970 was a Thursday. */
export function weekday(day: number): number {
  return (((day + 4) % 7) + 7) % 7;
}

/** The first day of the week a day is in, for weeks that begin on `start` (0 for Sunday to 6 for Saturday). */
export function weekOf(day: number, start: number): number {
  return day - ((weekday(day) - start + 7) % 7);
}

/** The first local midnight after a moment, in ms. */
export function nextMidnight(ms: number): number {
  const at = new Date(ms);
  at.setHours(24, 0, 0, 0);
  return at.getTime();
}

/** A stretch of time cut at local midnights: the day and the seconds of each piece. */
export function split(from: number, to: number): Array<[number, number]> {
  const pieces: Array<[number, number]> = [];
  let at = from;
  // A month of pieces is far more than a capped reading session can span.
  for (let guard = 0; at < to && guard < 31; guard += 1) {
    const end = Math.min(to, nextMidnight(at));
    pieces.push([dayOf(at), (end - at) / 1000]);
    at = end;
  }
  return pieces;
}

function dateOf(day: number): Date {
  return new Date(day * DAY_MS);
}

/** "Mon 23": the day of the week and the date. */
export function dayLabel(day: number): string {
  return `${DAY_NAMES[weekday(day)]} ${dateOf(day).getUTCDate()}`;
}

/** "Nov 16-22", or "Nov 30-Dec 6" across a month's end: a week from its first day. */
export function weekLabel(first: number): string {
  const a = dateOf(first);
  const b = dateOf(first + 6);
  const from = `${MONTHS[a.getUTCMonth()]} ${a.getUTCDate()}`;
  return a.getUTCMonth() === b.getUTCMonth() ? `${from}-${b.getUTCDate()}` : `${from}-${MONTHS[b.getUTCMonth()]} ${b.getUTCDate()}`;
}
