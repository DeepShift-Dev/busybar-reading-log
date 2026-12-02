// The week table on the back display, worked out from the log: which week it shows, and each reader's column.
import type { Config } from "./config.ts";
import { dayLabel } from "./days.ts";
import type { FixItem, Fixing } from "./fix.ts";
import { type Log, running, sum, weekBooks } from "./log.ts";
import { type Moment, readerMinutes, readerTotal, streakNow } from "./reading.ts";

/** A reader as the week's table needs it. */
export interface TableReader {
  readonly name: string;
  /** Minutes each day of the week; null for a day still to come. */
  readonly minutes: ReadonlyArray<number | null>;
  readonly total: number;
  readonly goal: number;
  readonly books: number;
  /** Weeks in a row with the goal met. */
  readonly streak: number;
  readonly reading: boolean;
}

/** A row of the table to light: a day of the week (0 to 6), or the books. */
export type Lit = { readonly row: "day"; readonly index: number } | { readonly row: "books" } | null;

export interface Table {
  /** "This week" or "Last week". */
  readonly label: string;
  /** "Mon 23" for each day of the week. */
  readonly days: readonly string[];
  readonly lit: Lit;
  /** Days after this one (0 to 6) are still to come; 7 when none are. */
  readonly todayIndex: number;
  readonly readers: readonly TableReader[];
  /** What the controls do on the screen showing: two lines at the foot of the back display. */
  readonly help: readonly [string, string];
}

/**
 * Whether the table shows last week: on the Last week page, and on the new week's first days until anyone reads,
 * so the school's log can still be copied from it.
 */
export function showsLastWeek(log: Log, config: Config, at: Moment, onLastPage: boolean): boolean {
  if (onLastPage) return true;
  const someone = (first: number): boolean => {
    for (let place = 0; place < config.readers; place += 1) {
      if (running(log, place) || readerTotal(log, config, place, first, at) > 0) return true;
    }
    return false;
  };
  return !someone(at.week) && someone(at.week - 7);
}

/**
 * The table: last week's or this week's, with the row being fixed lit and the number being set in its cell, and the
 * help for the screen showing.
 */
export function weekTable(
  log: Log,
  config: Config,
  at: Moment,
  last: boolean,
  fixing: Fixing | null,
  item: FixItem | null,
  help: readonly [string, string],
): Table {
  const first = last ? at.week - 7 : at.week;
  const days: string[] = [];
  for (let d = 0; d < 7; d += 1) days.push(dayLabel(first + d));
  const readers: TableReader[] = [];
  for (let place = 0; place < config.readers; place += 1) {
    let minutes = readerMinutes(log, config, place, first, at);
    let books = weekBooks(log, place, first);
    if (fixing !== null && fixing.editing && fixing.place === place && item !== null) {
      if (item.kind === "books") books = fixing.value;
      else minutes = minutes.map((each, d) => (first + d === item.day ? fixing.value : each));
    }
    readers.push({
      name: config.names[place],
      minutes,
      total: sum(minutes),
      goal: config.goals[place],
      books,
      streak: last ? log.streak[place] : streakNow(log, config, place, at),
      reading: running(log, place),
    });
  }
  let lit: Lit = last ? null : { row: "day", index: at.today - first };
  if (fixing !== null && item !== null) lit = item.kind === "books" ? { row: "books" } : { row: "day", index: item.day - first };
  return {
    label: last ? "Last week" : "This week",
    days,
    lit,
    todayIndex: last ? 7 : at.today - first,
    readers,
    help,
  };
}
