// The app's settings: who reads, each reader's weekly goal, the day the week starts, how long a forgotten clock may
// run, sounds, and whether the first launch's tips show every time. The app reads them when it starts and again every few seconds, so a change made in the BUSY Bar's
// web page shows without a restart.
import manifest from "./appmeta/manifest.json";
import { settings } from "./bar.ts";
import { GOAL, readBoxes, whole } from "./boxes.ts";
import { READERS } from "./log.ts";
import { createTimer } from "./timer.ts";

/** How often the settings are read again, for changes made in the web page. */
const SETTINGS_EVERY_MS = 5000;

/** The readers when no names are typed. */
const FIRST_READERS = 2;

export interface Config {
  /** How many readers there are: 1 to 4. */
  readonly readers: number;
  /** A name for each of the four places, whether used or not. */
  readonly names: readonly string[];
  /** Each place's goal, in minutes a week. */
  readonly goals: readonly number[];
  /** The day weeks begin on: 0 for Sunday to 6 for Saturday. */
  readonly weekStart: number;
  /** The most minutes one reading session counts; a clock still running then stops itself. */
  readonly longest: number;
  readonly sounds: boolean;
  /** Whether any names were typed: until they are, the readers are Reader 1 and Reader 2. */
  readonly named: boolean;
  /** Show tips: Always. The tips show at every launch, not only the first. */
  readonly alwaysTips: boolean;
  /** The names in the comma list of the settings before the name boxes, if the bar still has it. */
  readonly earlier: readonly string[];
}

const NAMES: readonly string[] = ["Reader 1", "Reader 2", "Reader 3", "Reader 4"];
const DAYS: readonly string[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const DEFAULTS: Config = {
  readers: FIRST_READERS,
  names: NAMES,
  goals: [GOAL, GOAL, GOAL, GOAL],
  weekStart: 1,
  longest: 60,
  sounds: true,
  named: false,
  alwaysTips: false,
  earlier: [],
};

/** The settings as saved. Rejects when the BUSY Bar does not answer with them. */
export async function loadConfig(): Promise<Config> {
  const values = await settings(manifest.id);
  // A group for each reader, a Name box and a goal: the names typed say how many readers there are; with none, two
  // readers with numbers for names.
  const boxes = readBoxes(values);
  const typed = boxes.names;
  const readers = typed.length > 0 ? Math.min(READERS, typed.length) : FIRST_READERS;
  const start = DAYS.indexOf(String(values.weekstart));
  const longest = whole(values.longest, 15, 180, DEFAULTS.longest);
  return {
    readers,
    names: NAMES.map((name, place) => typed[place] ?? name),
    goals: boxes.goals,
    weekStart: start >= 0 ? start : DEFAULTS.weekStart,
    longest,
    sounds: values.sounds !== false,
    named: typed.length > 0,
    alwaysTips: values.show_tips === "always",
    earlier: boxes.earlier,
  };
}

/** The settings with these names for the readers, as if typed in the boxes in this order. */
export function withNames(config: Config, names: readonly string[]): Config {
  return { ...config, readers: Math.min(READERS, names.length), names: NAMES.map((name, place) => names[place] ?? name), named: true };
}

/** Whether two readings of the settings say the same. */
export function sameConfig(a: Config, b: Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export interface ConfigWatch {
  start(): void;
  stop(): void;
}

/**
 * Reads the settings again every few seconds and hands each reading to `onConfig`. A failure is reported once, not
 * every few seconds while the bar does not answer, and the watching goes on.
 */
export function watchConfig(onConfig: (config: Config) => void, report: (err: unknown) => void): ConfigWatch {
  const timer = createTimer();
  let failing = false;
  let stopped = false;
  const next = (): void => {
    timer.start(SETTINGS_EVERY_MS, () => {
      loadConfig()
        .then(
          (config) => {
            failing = false;
            if (!stopped) onConfig(config);
          },
          (err: unknown) => {
            if (!failing) report(err);
            failing = true;
          },
        )
        .then(() => {
          if (!stopped) next();
        })
        .catch(report);
    });
  };
  return {
    start: next,
    stop(): void {
      stopped = true;
      timer.cancel();
    },
  };
}
