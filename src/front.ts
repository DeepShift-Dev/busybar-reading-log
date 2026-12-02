// The front display (72x16): one page at a time, a page per reader and then last week, with a picture at the left,
// two lines of words, and a dot per page at the right edge. Cards and the fix screens use the same layout; the first
// launch's tips put a picture of the button in its place, with two lines in the small font.
import type { Element } from "./bar.ts";
import { type Button, buttonLine, buttonPicture, namesControl } from "./buttons.ts";
import type { Art, Card } from "./cards.ts";
import { AMBER, DIM_GREEN, FAINT, GOLD, GREEN, SOFT, WHITE, box, line, text } from "./elements.ts";
import { stackLevel } from "./log.ts";
import { stackArt } from "./moments.ts";
import type { Slide } from "./recap.ts";
import { normalWidth, smallWidth } from "./widths.ts";

/** The front display apart from its picture, and the picture at its left. */
export interface Front {
  readonly art: Art | null;
  readonly elements: Element[];
}

const TEXT_X = 15;
/**
 * The room a line has: on a page, to 2 px short of the page dots; on a card, to 1 px short of the display's edge.
 * A width counts the space after the last letter, so the last lit column is TEXT_X + room - 2.
 */
const PAGE_ROOM = 52;
const CARD_ROOM = 57;
/** A line in the small font across the whole display, from x = 1 to the last lit column, 70. */
const LINE_X = 1;
const LINE_ROOM = 71;
/**
 * The two lines, centred like the picture beside them: the title's capitals on rows 1 to 7, the note's on rows 10
 * to 14, a pixel of margin above and below.
 */
const TOP_Y = -1;
const BOTTOM_Y = 17;
/** A first line in the small font: its capitals on rows 1 to 5, over the note's on rows 10 to 14. */
const SMALL_TOP_Y = -1;
/** The display's own clocks sit two pixels higher than a text with the same y: the bottom row asks for two more. */
const CLOCK_BOTTOM = 19;
/** The clock's digits end on column 65, 2 px short of a running reader's dot. */
const CLOCK_RIGHT = 67;
/**
 * The page dots: 2 px each, 3 px apart, a pixel in from the right edge; a running reader's dot is a pixel wider, to
 * the left, so it differs in shape too.
 */
const DOTS_X = 69;
const DOT = 2;
const DOT_PITCH = 3;
const DISPLAY_HEIGHT = 16;

const still = (name: string): Art => ({ name, loop: true });

/**
 * The picture at the left. A new picture goes under the other of two ids, so the BUSY Bar starts it from its first
 * frame even when it is the same file as before.
 */
export function artElement(art: Art, turn: number): Element {
  return { id: `art${turn % 2}`, type: "animation", path: `animations/${art.name}.anim`, loop: art.loop, section: "default", x: 1, y: 1, align: "top_left" };
}

/** An animation as large as the front display, played once. */
export function wideElement(name: string, turn: number): Element {
  return { id: `wide${turn % 2}`, type: "animation", path: `animations/${name}.anim`, loop: false, section: "default", x: 0, y: 0, align: "top_left", z_index: 1 };
}

/**
 * The first line, in the normal font. A name too wide for it (up to 12 letters may be typed) is drawn whole in the
 * small font instead, standing still; only a line too wide even for that scrolls.
 */
function title(value: string, color: string, room = CARD_ROOM): Element {
  if (normalWidth(value) > room && smallWidth(value) <= room) return text("top", value, "small", color, TEXT_X, SMALL_TOP_Y);
  if (normalWidth(value) > room) return line("top", value, "small", color, TEXT_X, SMALL_TOP_Y, "top_left", room);
  return line("top", value, "normal", color, TEXT_X, TOP_Y, "top_left", room);
}

function note(value: string, color: string, room = CARD_ROOM, x = TEXT_X): Element {
  return line("note", value, "small", color, x, BOTTOM_Y, "bottom_left", room);
}

/**
 * The second line, with every control it names ("press OK again", "Back again: leave") in button blue and the rest in
 * `color`. A line too long for its room scrolls as one element in its own color: splitting it would break the scroll.
 */
function said(value: string, color: string, room = CARD_ROOM, x = TEXT_X): Element[] {
  if (namesControl(value) && smallWidth(value) <= room) return buttonLine("note", value, color, x, BOTTOM_Y, "bottom_left");
  return [note(value, color, room, x)];
}

/** A page dot: the page shown is bright, a reader whose clock runs is green. */
export interface Dot {
  readonly shown: boolean;
  readonly reading: boolean;
}

/** A dot per reader, then one for the Last week page. */
export function pageDots(readers: number, page: number, reading: (place: number) => boolean): Dot[] {
  const list: Dot[] = [];
  for (let place = 0; place < readers; place += 1) list.push({ shown: place === page, reading: reading(place) });
  list.push({ shown: page === readers, reading: false });
  return list;
}

function dots(list: readonly Dot[]): Element[] {
  const top = Math.floor((DISPLAY_HEIGHT - (list.length * DOT_PITCH - 1)) / 2);
  return list.map((dot, at) => {
    const y = top + at * DOT_PITCH;
    if (dot.reading) return box(`dot${at}`, DOTS_X - 1, y, DOT + 1, DOT, dot.shown ? GREEN : DIM_GREEN);
    return box(`dot${at}`, DOTS_X, y, DOT, DOT, dot.shown ? WHITE : FAINT);
  });
}

/** A reader as their page needs them. */
export interface ReaderPage {
  readonly name: string;
  readonly color: string;
  /** Minutes read this week, a running clock's included. */
  readonly total: number;
  readonly goal: number;
  /** When the running clock started, in seconds since 1970 on the BUSY Bar's clock; 0 while it is stopped. */
  readonly since: number;
  /** Goes up whenever the clock is set anew, so the count-up element is drawn anew. */
  readonly clockTurn: number;
  /**
   * The running clock shows hours, or will before the next redraw: "01:10:06" takes the whole line, so the word
   * "Reading" goes (the open book and the green dot still say it).
   */
  readonly hours: boolean;
}

/** A reader's page: the stack of books and the week's minutes, or an open book and the clock while reading. */
export function readerFront(reader: ReaderPage, pages: readonly Dot[]): Front {
  const frame: Element[] = [title(reader.name, reader.color, PAGE_ROOM), ...dots(pages)];
  if (reader.since > 0) {
    if (!reader.hours) frame.push(text("note", "Reading", "small", GREEN, TEXT_X, BOTTOM_Y, "bottom_left"));
    frame.push({
      id: `clk${reader.clockTurn % 2}`,
      type: "countdown",
      timestamp: String(reader.since),
      direction: "time_since",
      show_hours: "when_non_zero",
      color: WHITE,
      x: CLOCK_RIGHT,
      y: CLOCK_BOTTOM,
      align: "bottom_right",
    });
    return { art: still("read"), elements: frame };
  }
  const met = reader.total >= reader.goal;
  frame.push(note(`${reader.total} of ${reader.goal} min`, met ? GOLD : SOFT, PAGE_ROOM));
  return { art: stackArt(stackLevel(reader.total, reader.goal)), elements: frame };
}

/**
 * The last page: last week, one of its numbers at a time beside the calendar (recap.ts), while the back display shows
 * the whole table.
 */
export function lastWeekFront(slide: Slide, pages: readonly Dot[]): Front {
  return { art: still("week"), elements: [title(slide.title, slide.titleColor, PAGE_ROOM), note(slide.note, slide.noteColor, PAGE_ROOM), ...dots(pages)] };
}

/** Whether a note fits a card's second line, beside the picture, without scrolling. */
export function fitsNote(value: string): boolean {
  return smallWidth(value) <= CARD_ROOM;
}

/** Whether a line in the small font fits across the whole display without scrolling. */
export function fitsLine(value: string): boolean {
  return smallWidth(value) <= LINE_ROOM;
}

export function cardFront(card: Card, step: number): Front {
  if (card.leave !== undefined) return leaveFront(card.title, card.color, card.leave, card.text, card.textColor);
  const art = card.arts[Math.min(step, card.arts.length - 1)] ?? null;
  return { art, elements: [title(card.title, card.color), ...said(card.text, card.textColor)] };
}

/**
 * The card before leaving, as all DeepShift-Dev apps have it: what keeps going ("Maya still reading", the names in
 * their color and the rest in green), and "Back again: leave" below; two small lines across the display, no picture.
 */
function leaveFront(who: string, color: string, words: string, below: string, belowColor: string): Front {
  const after = who === "" ? LINE_X : LINE_X + smallWidth(`${who} `);
  const elements: Element[] = [];
  if (who !== "") elements.push(text("top", who, "small", color, LINE_X, SMALL_TOP_Y));
  elements.push(text("top2", words, "small", GREEN, after, SMALL_TOP_Y));
  elements.push(...said(below, belowColor, LINE_ROOM, LINE_X));
  return { art: null, elements };
}

/** What a fix screen shows: the reader, the item ("Today", "Tue 24", "Books"), its number, and the step. */
export interface FixPage {
  readonly name: string;
  readonly color: string;
  readonly label: string;
  readonly value: number;
  readonly books: boolean;
  readonly editing: boolean;
  /** A turn past the number's end: -1 or 1 moves the number a pixel that way for a moment; 0 otherwise. */
  readonly nudge: number;
}

export function fixFront(fix: FixPage): Front {
  const value = fix.books ? `${fix.label} ${fix.value}` : `${fix.label} ${fix.value} min`;
  if (fix.editing) {
    return { art: still("pen"), elements: [title(fix.books ? "Set books" : "Set minutes", WHITE), note(value, AMBER, CARD_ROOM, TEXT_X + fix.nudge)] };
  }
  // "Fix Maya"; a name too long for that gives "Fix minutes", in the reader's color.
  const head = normalWidth(`Fix ${fix.name}`) <= CARD_ROOM ? `Fix ${fix.name}` : "Fix minutes";
  return { art: still("fix"), elements: [title(head, fix.color), note(value, WHITE)] };
}

/**
 * The first launch's cards, one control each: the button's picture in the corner at the left, as in all DeepShift-Dev
 * apps, then the control (its name in button blue) and what it does in the soft white, both in the small font.
 */
export const HINTS: readonly { readonly button: Button; readonly control: string; readonly effect: string }[] = [
  { button: "turn", control: "Turn wheel", effect: "pick a reader" },
  { button: "start", control: "Press Start", effect: "start reading" },
  { button: "ok", control: "Press OK", effect: "a book is done" },
  { button: "hold", control: "Hold OK", effect: "fix minutes" },
  { button: "back", control: "Back", effect: "close or go back" },
];

export const HINT_CARDS = HINTS.length;

export function hintFront(card: number): Front {
  const hint = HINTS[card] ?? HINTS[0];
  return {
    art: null,
    elements: [
      buttonPicture(hint.button),
      ...buttonLine("top", hint.control, WHITE, TEXT_X, SMALL_TOP_Y, "top_left"),
      text("note", hint.effect, "small", SOFT, TEXT_X, BOTTOM_Y, "bottom_left"),
    ],
  };
}
