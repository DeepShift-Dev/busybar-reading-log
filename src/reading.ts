// The questions the app asks of the log, with the settings applied: which day and week it is, a reader's minutes and
// total, whether the goal is met, and the streak. Pure.
import type { Config } from "./config.ts";
import { dayOf, weekOf } from "./days.ts";
import { type Log, sum, weekMinutes } from "./log.ts";

/** A moment, with the day and the week it falls in. */
export interface Moment {
  readonly ms: number;
  readonly today: number;
  /** The first day of the week `today` is in. */
  readonly week: number;
}

export function momentOf(ms: number, config: Config): Moment {
  const today = dayOf(ms);
  return { ms, today, week: weekOf(today, config.weekStart) };
}

/** A reader's minutes each day of the week that begins on `first`; a running clock's included unless `withClock` is false. */
export function readerMinutes(log: Log, config: Config, place: number, first: number, at: Moment, withClock = true): Array<number | null> {
  return weekMinutes(log, place, first, at.today, at.ms, config.longest, withClock);
}

export function readerTotal(log: Log, config: Config, place: number, first: number, at: Moment, withClock = true): number {
  return sum(readerMinutes(log, config, place, first, at, withClock));
}

export function goalMet(log: Log, config: Config, place: number, first: number, at: Moment): boolean {
  return readerTotal(log, config, place, first, at) >= config.goals[place];
}

/** Weeks in a row with the goal met: the weeks before this one, and this one once it is met. */
export function streakNow(log: Log, config: Config, place: number, at: Moment): number {
  return log.streak[place] + (goalMet(log, config, place, at.week, at) ? 1 : 0);
}
