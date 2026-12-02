// The readers as the settings give them: a group for each reader (Reader 1 to Reader 4), each with a Name box and the
// reader's weekly goal. On the BUSY Bar's Setup screen each group is one row that opens to the two. Pure, so
// tests/boxes.test.ts can try it away from the bar.
//
// Before the boxes, every name was in one comma list. The app cannot write settings, and the new settings file starts
// with empty boxes, so until a box is first filled the names from before stay: the old list if the bar kept it, else
// the names the log holds (names.ts). Each reader's minutes follow their name either way (owners.ts).
import { READERS } from "./log.ts";

/** The most letters kept of a name: the pages show 12 whole, in the small font when the normal one has no room. */
const MAX_NAME = 12;
/** A reader's weekly goal until one is set, in minutes. */
export const GOAL = 100;

/** A name as the BUSY Bar's fonts can draw it: printable ASCII only, at most 12 letters. */
export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "";
  let out = "";
  for (const letter of value) {
    const code = letter.charCodeAt(0);
    if (code >= 32 && code <= 126) out += letter;
  }
  return out.trim().slice(0, MAX_NAME).trim();
}

/** A whole number within `min` and `max`; `fallback` for anything that is not a number. */
export function whole(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

export interface Boxes {
  /** The names typed, in the boxes' order, an empty box left out. */
  readonly names: readonly string[];
  /** A goal for each of the four places on the display: a named reader's own box's, else the box at that place's. */
  readonly goals: readonly number[];
  /** The names in the old comma list, if the bar still has it; empty otherwise. */
  readonly earlier: readonly string[];
}

/** The four groups read from the settings' values. */
export function readBoxes(values: Record<string, unknown>): Boxes {
  const group = (box: number): Record<string, unknown> => {
    const value = values[`reader${box + 1}`];
    return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  };
  const boxes = [0, 1, 2, 3].map((box) => ({ name: cleanName(group(box).name), goal: whole(group(box).goal, 10, 1000, GOAL) }));
  const named = boxes.filter((box) => box.name !== "");
  return {
    names: named.map((box) => box.name),
    goals: boxes.map((box, place) => named[place]?.goal ?? box.goal),
    earlier: (typeof values.names === "string" ? values.names.split(",") : []).map(cleanName).filter((name) => name !== ""),
  };
}

/**
 * The names from before the boxes, while no box was ever filled: the old list if the bar kept it, else the names on
 * the places the log showed last (`owners`, the first `listed` of them). Empty when there are none.
 */
export function earlierNames(earlier: readonly string[], owners: readonly string[], listed: number): string[] {
  const names = earlier.length > 0 ? earlier : owners.slice(0, listed).filter((name) => name !== "");
  return names.slice(0, READERS);
}
