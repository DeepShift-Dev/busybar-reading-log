// The app's one way to the displays. It keeps a single request in flight, sends only the elements that changed,
// and takes away the ones a new frame no longer has.
//
// One request swaps the screen: the elements a new frame no longer has go in the same draw request as the new ones,
// moved off the display (x OFF_X), and are cleared after. The bar applies a request whole, so the next thing it shows
// is the new frame alone: never the old and new mixed, never a moment of an empty display.
//
// The back display's table is large and changes seldom, so it is a layer of its own: it is built and compared only
// when its key changes, not with every step of a card on the front.
//
// A request can be refused. Firmware 1.5.1 answers 409 to every draw and clear of an app while a BUSY or custom timer
// runs or is paused (its timer screen then holds the displays). Nothing breaks: the newest frame is kept and sent
// again, after a clear and whole, every RETRY_MS until the bar takes it. Refusals are expected, so they are not
// reported; any other failure is reported once until a request goes through.
import type { Element } from "./bar.ts";
import { createTimer } from "./timer.ts";

/** The two calls the screen makes: bar.ts's, or a stand-in in the tests. */
export interface Displays {
  draw(app: string, elements: readonly Element[], led?: string): Promise<unknown>;
  clear(app: string, ids?: readonly string[]): Promise<unknown>;
}

/** How long a frame the bar did not take waits before it is sent again. */
export const RETRY_MS = 5000;
/** Where an element the new frame no longer has goes, in the same request as the new frame, before it is cleared. */
export const OFF_X = -1000;
/**
 * The most elements one draw request carries: a request of about 75 ran a 128 KiB app out of memory, and a whole frame
 * here (four readers' week on the back) is about 70.
 */
export const MAX_PER_REQUEST = 20;

/** Whether the bar refused a request because something of higher priority holds the displays. */
export function refused(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;
  const { status, message } = err as { status?: unknown; message?: unknown };
  return status === 409 || (typeof message === "string" && /low priority/i.test(message));
}

export interface Frame {
  readonly front: readonly Element[];
  /** Names what the back display shows: the same key, the same table. */
  readonly backKey: string;
  /** Builds the back display's elements; called only when `backKey` changed. */
  readonly back: () => readonly Element[];
  /** The status lights blink in this color (#RRGGBBAA) as the frame goes out. */
  readonly led?: string;
}

export interface Screen {
  /** Shows this frame. Frames asked for while one is being sent are skipped, except the newest. */
  show(frame: Frame): void;
  /**
   * The displays may have lost the app's elements (firmware 1.3.1 clears them on a short Back): the next frame is
   * sent whole, with everything else the app drew moved off and cleared, and no clear before it.
   */
  reset(): void;
  /** Stops sending. */
  close(): void;
}

/** What one layer of the displays shows, as far as the app knows: element id to the JSON last sent. */
type Shown = Map<string, string>;

/** The elements of `elements` that differ from `shown`; `next` gets every element's JSON. */
function changes(elements: readonly Element[], shown: Shown, next: Shown): Element[] {
  const changed: Element[] = [];
  for (const element of elements) {
    const json = JSON.stringify(element);
    next.set(element.id, json);
    if (shown.get(element.id) !== json) changed.push(element);
  }
  return changed;
}

/** The elements of `shown` that `next` no longer has: their ids into `gone`, each as last drawn but off the display. */
function leaving(shown: Shown, next: Shown, gone: string[]): Element[] {
  const away: Element[] = [];
  shown.forEach((json, id) => {
    if (next.has(id)) return;
    gone.push(id);
    away.push({ ...(JSON.parse(json) as Element), x: OFF_X });
  });
  return away;
}

export function createScreen(app: string, displays: Displays, report: (err: unknown) => void): Screen {
  let front: Shown = new Map();
  let back: Shown = new Map();
  let backKey: string | null = null;
  let wanted: Frame | null = null;
  let blink: string | undefined;
  let busy = false;
  let closed = false;
  /** After a failed request the displays are in an unknown state: the next frame clears them first. */
  let clearFirst = false;
  /** After reset(): the next frame is sent whole, without a clear first. */
  let whole = false;
  /** Elements moved off whose clear was refused: they wait, unseen, for the next clear. */
  let offIds: string[] = [];
  /** Goes up with every reset(): a request on its way when the displays were cleared may well fail. */
  let resets = 0;
  /** From a failed request until one goes through: a run of the same failure is reported once. */
  let failing = false;
  /** While a refused frame waits for its retry, newer frames only take its place. */
  let waiting = false;
  const retry = createTimer();

  async function send(frame: Frame): Promise<void> {
    if (clearFirst) {
      front = new Map();
      back = new Map();
      backKey = null;
      offIds = [];
      await displays.clear(app);
      clearFirst = false;
    }
    const fresh = whole;
    whole = false;
    const nextFront: Shown = new Map();
    const changed = changes(frame.front, fresh ? new Map() : front, nextFront);
    const gone: string[] = [];
    const away = leaving(front, nextFront, gone);
    let nextBack = back;
    if (fresh || frame.backKey !== backKey) {
      nextBack = new Map();
      changed.push(...changes(frame.back(), fresh ? new Map() : back, nextBack));
      away.push(...leaving(back, nextBack, gone));
    }
    // The old elements moved off the display first, then the new and changed ones, at most MAX_PER_REQUEST to a
    // request. A usual change is one request; a whole frame takes the old screen away and draws the front in the first
    // request, and the back's table follows in the next ones.
    const request = [...away, ...changed];
    const led = frame.front.length > 0 ? blink : undefined;
    blink = undefined;
    // The blink rides on a draw: send one even when no element changed.
    if (request.length === 0 && led !== undefined) request.push(frame.front[0]);
    for (let at = 0; at < request.length; at += MAX_PER_REQUEST) {
      await displays.draw(app, request.slice(at, at + MAX_PER_REQUEST), at === 0 ? led : undefined);
    }
    front = nextFront;
    back = nextBack;
    backKey = frame.backKey;
    // The old elements are off the display now, so clearing them shows nothing. An element wanted again is not cleared.
    const clear = [...offIds.filter((id) => !nextFront.has(id) && !nextBack.has(id) && !gone.includes(id)), ...gone];
    if (clear.length === 0) return;
    try {
      await displays.clear(app, clear);
      offIds = [];
    } catch (err) {
      // Refused: they stay off the display, unseen, and go with the next clear.
      if (!refused(err)) throw err;
      offIds = clear;
    }
  }

  async function pump(): Promise<void> {
    if (busy || waiting) return;
    busy = true;
    while (wanted !== null && !closed) {
      const frame = wanted;
      wanted = null;
      const began = resets;
      try {
        await send(frame);
        failing = false;
      } catch (err) {
        // The displays are in an unknown state now: the newest frame goes again, after a clear and whole. A blink
        // belongs to its moment, which has passed.
        clearFirst = true;
        blink = undefined;
        if (wanted === null) wanted = frame;
        if (closed) break;
        // Overtaken by a reset: firmware 1.3.1 takes the app's elements away on Back, and removing one of them
        // again is refused. Not worth a word, and the frame goes again at once.
        if (began !== resets) continue;
        if (!failing && !refused(err)) report(err);
        failing = true;
        waiting = true;
        retry.start(RETRY_MS, () => {
          waiting = false;
          void pump();
        });
        break;
      }
    }
    busy = false;
  }

  return {
    show(frame: Frame): void {
      if (frame.led !== undefined && !waiting) blink = frame.led;
      wanted = frame;
      void pump();
    },
    reset(): void {
      whole = true;
      resets += 1;
    },
    close(): void {
      closed = true;
      retry.cancel();
    },
  };
}
