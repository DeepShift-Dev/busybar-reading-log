// The app's sounds, made by tools/make_sounds.py.
import { play, stopSound } from "./bar.ts";

/**
 * open, close: a reading clock started or stopped; land: a book lands on the stack; goal: the week's goal is met;
 * done: a book was finished; nope: that control does nothing here; edge: a turn past the end of a number being fixed.
 */
export type Sound = "open" | "close" | "land" | "goal" | "done" | "nope" | "edge";

/** How long each sound lasts, in ms: the lengths tools/make_sounds.py prints. */
const LASTS: Record<Sound, number> = { open: 360, close: 360, land: 140, goal: 1700, done: 900, nope: 220, edge: 120 };
/** A sound this close to its end is left to end: a stop that comes too late is refused. */
const NEARLY_OVER_MS = 80;

export interface Player {
  play(sound: Sound): void;
  /** Stops the sound, if one is still playing. */
  stop(): void;
}

export function createPlayer(app: string, enabled: () => boolean, report: (err: unknown) => void): Player {
  /** When the sound that plays now ends, in ms since 1970. */
  let until = 0;
  return {
    play(sound: Sound): void {
      if (!enabled()) return;
      until = Date.now() + LASTS[sound];
      play(app, `sounds/${sound}.snd`).catch(report);
    },
    stop(): void {
      // The bar refuses a stop when no sound plays: ask only while one does.
      if (Date.now() >= until - NEARLY_OVER_MS) return;
      until = 0;
      stopSound().catch(() => undefined);
    },
  };
}
