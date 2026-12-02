// The pictures on the front display, drawn so the BUSY Bar starts each from its first frame: a new picture goes under
// the other of two ids, since the bar keeps playing an element whose id it already has.
import type { Element } from "./bar.ts";
import { type Front, artElement, wideElement } from "./front.ts";

export interface ArtTurns {
  /** The front's elements with its picture at the left. `fresh` names a showing: a new one starts the picture again. */
  place(front: Front, fresh?: string): Element[];
  /** An animation as large as the display, started afresh for each new card `serial`. */
  wide(name: string, serial: number): Element[];
}

export function createArtTurns(): ArtTurns {
  let shown = "";
  let turn = 0;
  let wideTurn = 0;
  let wideSerial = -1;
  return {
    place(front, fresh = "") {
      if (front.art === null) return front.elements;
      const key = `${fresh}/${front.art.name}/${front.art.loop}`;
      if (key !== shown) {
        shown = key;
        turn += 1;
      }
      return [artElement(front.art, turn), ...front.elements];
    },
    wide(name, serial) {
      if (serial !== wideSerial) {
        wideSerial = serial;
        wideTurn += 1;
      }
      shown = "";
      return [wideElement(name, wideTurn)];
    },
  };
}
