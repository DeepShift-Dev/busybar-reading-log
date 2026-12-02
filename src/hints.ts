// The first launch's tips: one card per control, shown one after another. Each control used moves on one card and does
// nothing else, so no card is skipped and nothing happens by accident; Back puts them away and stays in the app. They
// count as seen once the last card has shown or Back put them away: an app closed in the middle shows them again.
// With the Show tips setting on Always, they show at every launch.
import { CARD_MS } from "./cards.ts";
import { HINT_CARDS } from "./front.ts";
import { createTimer } from "./timer.ts";
import { hintSeen, markHintSeen } from "./store.ts";

/**
 * A wheel turn this soon after a card came up does not move it on: one turn of the wheel sends several clicks, and the
 * rest of a turn that moved one card on must not skip the next.
 */
export const TURN_GUARD_MS = 600;

export interface Hints {
  /** The card showing: 0 to HINT_CARDS - 1; -1 when none is. */
  current(): number;
  /** Starts the cards: when they were never seen, or every time with `always`. */
  begin(always: boolean): void;
  /** A control used while a card shows: the next card, or the end after the last. A turn too soon counts for nothing. */
  step(turn: boolean): void;
  /** True for the rest of a turn that ended the cards: those clicks do nothing either. */
  settling(): boolean;
  /** Back: puts the cards away, and they count as seen. */
  end(): void;
  /** The app leaves: puts the cards away without counting them as seen. */
  stop(): void;
}

/**
 * `draw` runs whenever another card (or none) should be drawn; `done` once the cards have ended, however they ended.
 * `seen` and `markSeen` default to the saved flag; `now` to the clock. Tests pass their own.
 */
export function createHints(
  draw: () => void,
  done: () => void,
  report: (err: unknown) => void,
  seen: () => boolean = hintSeen,
  markSeen: () => void = markHintSeen,
  now: () => number = Date.now,
): Hints {
  let card = -1;
  let shownAt = 0;
  /** When a turn last moved the cards on. */
  let turnedAt = -TURN_GUARD_MS;
  const timer = createTimer();

  const finish = (counted: boolean): void => {
    if (card < 0) return;
    card = -1;
    timer.cancel();
    if (counted) {
      try {
        markSeen();
      } catch (err) {
        report(err);
      }
    }
    done();
  };

  const next = (): void => {
    if (card + 1 < HINT_CARDS) {
      card += 1;
      shownAt = now();
      timer.start(CARD_MS, next);
    } else {
      finish(true);
    }
    draw();
  };

  return {
    current: () => card,
    begin(always: boolean): void {
      if (!always && seen()) return;
      card = -1;
      next();
    },
    step(turn: boolean): void {
      if (card < 0) return;
      if (turn && now() - shownAt < TURN_GUARD_MS) return;
      if (turn) turnedAt = now();
      next();
    },
    settling: () => card < 0 && now() - turnedAt < TURN_GUARD_MS,
    end(): void {
      if (card < 0) return;
      finish(true);
      draw();
    },
    stop(): void {
      finish(false);
    },
  };
}
