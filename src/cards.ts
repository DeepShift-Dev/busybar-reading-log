// Cards shown for a moment over the page, one after another, each with its pictures, sound and status lights.
import { createTimer } from "./timer.ts";
import type { Sound } from "./sound.ts";

/** An animation the firmware plays by itself, from the files tools/make_art.py draws. */
export interface Art {
  readonly name: string;
  readonly loop: boolean;
}

export interface Card {
  readonly title: string;
  readonly color: string;
  readonly text: string;
  readonly textColor: string;
  /** The pictures, played one after another, `step` ms apart; the last one stays. */
  readonly arts: readonly Art[];
  readonly step?: number;
  /** The sound of each picture after the first. */
  readonly stepSound?: Sound;
  /** In place of all the rest: an animation as large as the display, played once. */
  readonly wide?: string;
  readonly sound?: Sound;
  /** The status lights blink in this color as the card shows. */
  readonly led?: string;
  /** How long it stays, in ms, when not the usual time. */
  readonly ms?: number;
  /** A card that waits for a second press of OK, for this reader's place. */
  readonly confirm?: number;
  /**
   * The card before leaving: the title, then these words in green, on one line, over the text; both in the small font
   * across the display, with no picture. Back again leaves.
   */
  readonly leave?: string;
}

/** How long a card stays when it does not say otherwise. */
export const CARD_MS = 2600;
const STEP_MS = 650;

export interface Cards {
  /** The card that is showing; undefined when none is. */
  current(): Card | undefined;
  /** Which of the card's pictures is showing. */
  step(): number;
  /** Goes up with every card shown, so a card's pictures start anew even when they are the last card's. */
  serial(): number;
  /** Shows the cards at once, or after the ones already waiting. */
  push(...cards: Card[]): void;
  /** Puts every card away; the caller draws what is under them. */
  clear(): void;
}

export function createCards(play: (sound: Sound) => void, draw: (led?: string) => void): Cards {
  let queue: Card[] = [];
  let step = 0;
  let serial = 0;
  const timer = createTimer();
  const stepTimer = createTimer();

  const nextStep = (card: Card): void => {
    if (step + 1 >= card.arts.length) return;
    stepTimer.start(card.step ?? STEP_MS, () => {
      step += 1;
      if (card.stepSound !== undefined) play(card.stepSound);
      draw();
      nextStep(card);
    });
  };

  const show = (): void => {
    stepTimer.cancel();
    step = 0;
    const card = queue[0];
    if (card === undefined) {
      draw();
      return;
    }
    serial += 1;
    if (card.sound !== undefined) play(card.sound);
    draw(card.led);
    nextStep(card);
    timer.start(card.ms ?? CARD_MS, () => {
      queue.shift();
      show();
    });
  };

  return {
    current: () => queue[0],
    step: () => step,
    serial: () => serial,
    push(...cards: Card[]): void {
      const idle = queue.length === 0;
      queue.push(...cards);
      if (idle && queue.length > 0) show();
    },
    clear(): void {
      queue = [];
      step = 0;
      timer.cancel();
      stepTimer.cancel();
    },
  };
}
