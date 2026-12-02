// The moments the app marks with a card: minutes going into the week with books landing on the stack, the goal met,
// a book finished, the words for a control that has nothing to do, who is still reading before leaving, and where to
// type the readers' names. Pure: each returns the cards to show.
import type { Art, Card } from "./cards.ts";
import { AMBER, GOLD, GREEN, VIOLET, WHITE } from "./elements.ts";
import { STACK_BOOKS, stackLevel } from "./log.ts";

/** A reader as the cards name them. */
export interface Who {
  readonly name: string;
  readonly color: string;
  readonly goal: number;
}

/** How far apart the books land on the stack: about the length of one landing. */
const LAND_STEP_MS = 650;
/** How long "Book done? press OK again" waits for the second press. */
const CONFIRM_MS = 4000;

const still = (name: string): Art => ({ name, loop: true });
const once = (name: string): Art => ({ name, loop: false });

/** The stack of books for a level from 0 to 5; at 5 the goal is met and a star sits on top. */
export const stackArt = (level: number): Art => still(`stack${level}`);

/** The pictures for a week that went from `before` to `after` minutes: the stack, then each new book landing. */
function landing(who: Who, before: number, after: number): Art[] {
  const from = stackLevel(before, who.goal);
  const arts: Art[] = [stackArt(from)];
  for (let level = from + 1; level <= stackLevel(after, who.goal); level += 1) arts.push(once(`land${level}`));
  return arts;
}

/** "+15 min", or "-5 min" after a fix; "No change" when the table did not move. */
export function gainText(gained: number): string {
  if (gained === 0) return "No change";
  return gained > 0 ? `+${gained} min` : `${gained} min`;
}

/** Minutes went into a reader's week: the stack, with a book landing for each fifth of the goal passed. */
export function minutesCard(who: Who, before: number, after: number, text: string, textColor = GREEN, led?: string): Card {
  const arts = landing(who, before, after);
  return {
    title: who.name,
    color: who.color,
    text,
    textColor,
    arts,
    step: LAND_STEP_MS,
    stepSound: "land",
    sound: "close",
    led,
    ms: Math.max(2600, arts.length * LAND_STEP_MS + 1400),
  };
}

/** The goal is met: GOAL! with confetti, gold lights, a fanfare, the star on the books; then the streak. */
export function goalCards(who: Who, streak: number): Card[] {
  const full = [stackArt(STACK_BOOKS)];
  const cards: Card[] = [
    { title: "", color: WHITE, text: "", textColor: WHITE, arts: [], wide: "goal", sound: "goal", led: GOLD, ms: 2700 },
    { title: who.name, color: who.color, text: "Goal met!", textColor: GOLD, arts: full, led: GOLD },
  ];
  if (streak >= 2) cards.push({ title: who.name, color: who.color, text: `${streak} weeks in a row`, textColor: WHITE, arts: full, ms: 3200 });
  return cards;
}

/** "2 h", "1.5 h": how long a clock may run before it counts as forgotten. */
function hoursText(minutes: number): string {
  return minutes < 60 ? `${minutes} min` : `${Math.round((minutes / 60) * 10) / 10} h`;
}

/** A clock ran past the longest a session may count: it stopped itself; the next card says how to fix the day. */
export function forgottenCards(who: Who, before: number, after: number, longestMinutes: number): Card[] {
  return [
    minutesCard(who, before, after, `Stopped at ${hoursText(longestMinutes)}`, AMBER, AMBER),
    { title: who.name, color: who.color, text: "Hold OK to fix", textColor: WHITE, arts: [still("fix")], ms: 3000 },
  ];
}

/** OK pressed once on a reader's page: a second press counts a book, so a stray press counts nothing. */
export function askBookCard(place: number): Card {
  return { title: "Book done?", color: WHITE, text: "press OK again", textColor: WHITE, arts: [still("book")], ms: CONFIRM_MS, confirm: place };
}

export function bookDoneCard(booksThisWeek: number): Card {
  return {
    title: "Book done!",
    color: GOLD,
    text: booksThisWeek === 1 ? "1st this week" : `${booksThisWeek} this week`,
    textColor: WHITE,
    arts: [once("done")],
    sound: "done",
    led: VIOLET,
    ms: 2800,
  };
}

/** How long the card before leaving waits for Back again: then it goes, and the app stays. */
export const LEAVE_MS = 4000;

/**
 * Back pressed while clocks run: they count on while the app is closed, so the first Back says who is still reading and
 * Back again leaves. One reader in their color; several by name when the line has room (`fits`), else "2 still
 * reading". Null when no clock runs: then Back leaves at once.
 */
export function leaveCard(reading: readonly Who[], fits: (line: string) => boolean): Card | null {
  const first = reading[0];
  if (first === undefined) return null;
  const one = reading.length === 1;
  const names = reading.length === 2 ? `${first.name} & ${reading[1].name}` : reading.map((who) => who.name).join(", ");
  const card = (title: string, color: string, leave: string): Card => ({
    title,
    color,
    leave,
    text: "Back again: leave",
    textColor: WHITE,
    arts: [],
    ms: LEAVE_MS,
  });
  for (const words of ["still reading", "reading"]) {
    if (fits(`${names} ${words}`)) return card(names, one ? first.color : WHITE, words);
  }
  return one ? card("", WHITE, "Still reading") : card(String(reading.length), WHITE, "still reading");
}

/**
 * No names typed yet, so the readers are Reader 1 and Reader 2: where to type them, the BUSY Bar's own web page at its
 * address. `fits` says whether a note has room; without an address, or with one too long, "bar's web page" (the most
 * of "the bar's web page" that fits beside the pen).
 */
export function namesCard(address: string | null, fits: (note: string) => boolean): Card {
  let where = "bar's web page";
  if (address !== null && fits(`at ${address}`)) where = `at ${address}`;
  else if (address !== null && fits(address)) where = address;
  return { title: "Type names", color: WHITE, text: where, textColor: WHITE, arts: [still("pen")], ms: 4000 };
}

/** Fixing asked for while the reader's clock runs: the minutes are still moving. */
export function stopFirstCard(who: Who): Card {
  return { title: who.name, color: who.color, text: "Press Start first", textColor: AMBER, arts: [still("read")], sound: "nope" };
}
