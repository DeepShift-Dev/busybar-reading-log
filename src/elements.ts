// The palette and the small element builders both displays share.
//
// The palette gives each color one meaning: green for a clock that runs, gold for a goal met or a book done, amber
// for something to fix or a control that does nothing here, and one cover color per reader for their name.
import type { Element } from "./bar.ts";
import { normalWidth, smallWidth } from "./widths.ts";

export const WHITE = "#FFFFFFFF";
export const SOFT = "#FFFFFFB0";
export const DIM = "#FFFFFF70";
export const FAINT = "#FFFFFF40";
export const GREEN = "#50E080FF";
export const DIM_GREEN = "#50E08070";
export const GOLD = "#FFD040FF";
export const AMBER = "#FFB020FF";
export const VIOLET = "#B890FFFF";

/**
 * A color for each reader's name, like the covers of four books. The blue is a deep one, well apart from the sky blue
 * of the controls' names (buttons.ts), so a name never reads as a control.
 */
export const READER_COLORS: readonly string[] = ["#FF7A5CFF", "#7C7CFFFF", "#FFC850FF", "#E07CFFFF"];

export type Font = "small" | "normal";
export type Align = "top_left" | "top_right" | "bottom_left" | "bottom_right";

/** How a text too long for its room scrolls: px a minute, and the waits before it starts and repeats, in ms. */
const SCROLL = { scroll_rate: 900, scroll_start_delay: 900, scroll_repeat_delay: 1500 };

export function text(id: string, value: string, font: Font, color: string, x: number, y: number, align: Align = "top_left"): Element {
  return { id, type: "text", text: value, font, color, x, y, align };
}

/** A text on the back display, in the small font. */
export function backText(id: string, value: string, color: string, x: number, y: number, align: Align = "top_left"): Element {
  return { id, type: "text", display: "back", text: value, font: "small", color, x, y, align };
}

/** A text that may be longer than its room: the BUSY Bar scrolls it by itself when it is. */
export function line(id: string, value: string, font: Font, color: string, x: number, y: number, align: Align, room: number): Element {
  const width = font === "small" ? smallWidth(value) : normalWidth(value);
  if (width <= room) return text(id, value, font, color, x, y, align);
  return { id, type: "text", text: value, font, color, x, y, align, width: room, ...SCROLL };
}

export function box(id: string, x: number, y: number, width: number, height: number, color: string, onBack = false): Element {
  const element: Element = { id, type: "rectangle", x, y, width, height, fill: "solid", fill_colors: [color], border_width: 0, align: "top_left" };
  return onBack ? { ...element, display: "back" } : element;
}
