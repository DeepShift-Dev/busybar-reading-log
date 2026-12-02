// Minutes follow names. The log keeps each reader's data in a place of its own and remembers whose name each place
// belongs to. When the names in the settings change (a name taken out, the list put in another order, a name added),
// the places move so that each reader's minutes, books, clock, streak and color stay with their name. Pure, so
// tests/owners.test.ts can try it away from the bar.
//
// Names are written onto their places only once they have stayed the same for a while (main.ts): the web page saves
// while someone is still typing, and half a name must not take a reader's place for good.
import { type Log, READERS, hasReading, reorder } from "./log.ts";

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/**
 * For each name, in the order typed, the place whose data it gets; then the places no name took, in their old order.
 * - A name the log already has keeps its place's data, wherever the name moved in the list.
 * - A new name where a name was shown before, and that name is no longer listed, takes that place's data: the same
 *   reader with the spelling fixed, or the first names typed over Reader 1 and Reader 2.
 * - Any other new name takes a place no listed name has, one with nothing in it first, so a new reader starts afresh.
 * `listed` is how many places were shown before; `used` says whether a place holds any reading.
 */
export function arrange(
  owners: readonly string[],
  names: readonly string[],
  listed: number,
  used: (place: number) => boolean,
): number[] {
  const taken = owners.map(() => false);
  const from = names.map(() => -1);
  const named = (owner: string): boolean => owner !== "" && names.some((name) => same(name, owner));
  const take = (at: number, place: number): void => {
    from[at] = place;
    taken[place] = true;
  };
  names.forEach((name, at) => {
    const place = owners.findIndex((owner, p) => !taken[p] && owner !== "" && same(owner, name));
    if (place >= 0) take(at, place);
  });
  names.forEach((_, at) => {
    const owner = owners[at];
    if (from[at] < 0 && at < owners.length && !taken[at] && !named(owner) && (owner === "" || at < listed)) take(at, at);
  });
  names.forEach((_, at) => {
    if (from[at] >= 0) return;
    const free = (fits: (place: number) => boolean): number => owners.findIndex((_, p) => !taken[p] && fits(p));
    let place = free((p) => !named(owners[p]) && !used(p));
    if (place < 0) place = free((p) => !named(owners[p]));
    if (place < 0) place = free(() => true);
    if (place >= 0) take(at, place);
  });
  const order = from.filter((place) => place >= 0);
  owners.forEach((_, place) => {
    if (!taken[place]) order.push(place);
  });
  return order;
}

/**
 * Moves the log's places so each name typed (at most four, in order) finds its reader's data at its own place in the
 * list. Returns the order the places moved in (place `p` now holds what `order[p]` held), or null when none moved.
 * With no names typed, Reader 1 and Reader 2 stay on the first two places and nothing moves.
 */
export function followNames(log: Log, names: readonly string[]): number[] | null {
  if (names.length === 0) return null;
  const order = arrange(log.owners, names.slice(0, READERS), log.listed, (place) => hasReading(log, place));
  log.listed = Math.min(READERS, names.length);
  if (order.every((from, place) => from === place)) return null;
  reorder(log, order);
  return order;
}

/** Writes each name onto the place it now has, so the place stays that reader's. True when a name changed. */
export function adoptNames(log: Log, names: readonly string[]): boolean {
  let changed = false;
  names.slice(0, READERS).forEach((name, place) => {
    if (log.owners[place] === name) return;
    log.owners[place] = name;
    changed = true;
  });
  return changed;
}
