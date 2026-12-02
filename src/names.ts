// The readers' names, kept with their minutes. Each reading of the settings goes through here:
// - until a name box is first filled, the names from before the boxes stay (the old comma list if the bar kept it,
//   else the names the log holds), so nobody's names or minutes are lost when the boxes arrive;
// - when the names change, the log's places move so each reader's minutes follow their name (owners.ts);
// - a name is written onto its place at launch, or once it stayed the same for a few readings: the web page saves
//   while someone is still typing, and half a name must not take a reader's place for good.
// main.ts applies the moves to what is on the screen (the page, a day being fixed, a "Book done?" card).
import { earlierNames } from "./boxes.ts";
import { type Config, withNames } from "./config.ts";
import type { Log } from "./log.ts";
import { adoptNames, followNames } from "./owners.ts";
import { boxesUsed, markBoxesUsed } from "./store.ts";

/** Readings in a row (about 10 s apart from the first) that must agree before names are written onto their places. */
const STEADY_READS = 3;

export interface Followed {
  /** How the places moved: place `p` now holds what `order[p]` held; null when none moved. */
  readonly order: number[] | null;
  /** Whether the log changed and must be saved. */
  readonly save: boolean;
}

export interface Names {
  /** The settings as the app goes by them: the names from before the boxes stand in until a box is filled. */
  carried(loaded: Config): Config;
  /** Moves the log's places for these settings' names, and writes the names on once they stayed put. */
  follow(loaded: Config, launch: boolean): Followed;
}

export function createNames(log: Log, report: (err: unknown) => void): Names {
  let boxesFilled = boxesUsed();
  let lastNames = "";
  let sameReads = 0;
  return {
    carried(loaded) {
      if (loaded.named) {
        if (!boxesFilled) {
          boxesFilled = true;
          try {
            markBoxesUsed();
          } catch (err) {
            report(err);
          }
        }
        return loaded;
      }
      if (boxesFilled) return loaded;
      const names = earlierNames(loaded.earlier, log.owners, log.listed);
      return names.length > 0 ? withNames(loaded, names) : loaded;
    },
    follow(loaded, launch) {
      const names = loaded.named ? loaded.names.slice(0, loaded.readers) : [];
      const order = followNames(log, names);
      const key = names.join(",");
      sameReads = key === lastNames ? sameReads + 1 : 1;
      lastNames = key;
      const adopted = (launch || sameReads === STEADY_READS) && adoptNames(log, names);
      return { order, save: order !== null || adopted };
    },
  };
}
