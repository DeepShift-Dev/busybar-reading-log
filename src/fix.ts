// Fixing a reader's week: the wheel picks a day of this week or the week's books, OK opens it, the wheel sets the
// number and OK saves. This keeps where the wheel is; main.ts carries out the save.
import { dayLabel } from "./days.ts";
import { type Intent, asPress } from "./input.ts";
import { MAX_BOOKS, MAX_DAY_MINUTES } from "./log.ts";

export type FixItem = { readonly kind: "day"; readonly day: number } | { readonly kind: "books" };

export interface Fixing {
  readonly place: number;
  /** The day fixing was opened on: it closes when the day changes under it, since its list of days changes too. */
  readonly opened: number;
  /** Which item the wheel is on. */
  at: number;
  /** False while the wheel picks an item; true while it sets the number. */
  editing: boolean;
  value: number;
  /** When the wheel last turned, in ms: quick turns move minutes five at a time. */
  lastTurn: number;
}

/** Wheel clicks closer together than this count as a quick turn. */
const QUICK_TURN_MS = 120;
const QUICK_STEP = 5;

/** `index` brought into 0 to count - 1, whatever its sign: a wheel turned past either end comes round. */
export function wrapIndex(index: number, count: number): number {
  return ((index % count) + count) % count;
}

export function startFixing(place: number, today: number): Fixing {
  return { place, opened: today, at: 0, editing: false, value: 0, lastTurn: 0 };
}

/** Today first, then each earlier day of the week, then the books: the day most often fixed is the nearest. */
export function fixItems(today: number, first: number): FixItem[] {
  const items: FixItem[] = [];
  for (let day = today; day >= first; day -= 1) items.push({ kind: "day", day });
  items.push({ kind: "books" });
  return items;
}

/**
 * The wheel while fixing: the next or previous item (the list comes round), or a larger or smaller number. False when
 * the number is already at its end (0, or the most a day or a week can hold) and the turn goes further.
 */
export function turnFix(fixing: Fixing, delta: number, now: number, items: readonly FixItem[]): boolean {
  if (!fixing.editing) {
    fixing.at = wrapIndex(fixing.at + delta, items.length);
    return true;
  }
  const minutes = items[fixing.at].kind === "day";
  const quick = minutes && now - fixing.lastTurn < QUICK_TURN_MS;
  fixing.lastTurn = now;
  const most = minutes ? MAX_DAY_MINUTES : MAX_BOOKS;
  const value = Math.max(0, Math.min(most, fixing.value + delta * (quick ? QUICK_STEP : 1)));
  if (value === fixing.value && delta !== 0) return false;
  fixing.value = value;
  return true;
}

/** "Today", "Tue 24", or "Books": an item as the fix screens name it. */
export function itemLabel(item: FixItem, today: number): string {
  if (item.kind === "books") return "Books";
  return item.day === today ? "Today" : dayLabel(item.day);
}

/**
 * What a control does while fixing: "redraw" after moving the wheel or a step, "edge" for a turn past the number's end,
 * "close" when Back leaves fixing, "save" when the number is saved. Start/Pause does the screen's main thing, as OK does:
 * it opens the day picked, then saves its number. OK held counts as OK: fixing has no hold. `valueOf` is the item's
 * number in the log.
 */
export function fixControl(
  fixing: Fixing,
  intent: Intent,
  now: number,
  items: readonly FixItem[],
  valueOf: (item: FixItem) => number,
): "redraw" | "edge" | "close" | "save" | "ignore" {
  const used = asPress(intent);
  switch (used.kind) {
    case "turn":
      return turnFix(fixing, used.delta, now, items) ? "redraw" : "edge";
    case "back":
      if (!fixing.editing) return "close";
      fixing.editing = false;
      return "redraw";
    case "start":
    case "ok":
      if (fixing.editing) return "save";
      fixing.editing = true;
      fixing.value = valueOf(items[fixing.at]);
      return "redraw";
    default:
      return "ignore";
  }
}
