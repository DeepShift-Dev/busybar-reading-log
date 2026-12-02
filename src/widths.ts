// The fonts' own letter widths, written by tools/make_widths.py from busy-lib's font maps. Do not edit by hand.
// One character for each code from 32 to 126: its char code less 48 is how far that letter moves the pen.

const SMALL = "22464552334423234344444444234444555555555245465555554546444333444444443442342644443434464444245";
const NORMAL = "53466872334634456666666666234646866666666456586666666668666353655555555554454655554555666554346";

function measure(text: string, table: string): number {
  let width = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    width += code >= 32 && code <= 126 ? table.charCodeAt(code - 32) - 48 : 4;
  }
  return width;
}

/** How wide a text is in the small font, in px. */
export function smallWidth(text: string): number {
  return measure(text, SMALL);
}

/** How wide a text is in the normal font, in px. */
export function normalWidth(text: string): number {
  return measure(text, NORMAL);
}
