// Control names in button blue on the front display (src/buttons.ts), and long names on the pages and cards
// (src/front.ts). Every name used here is made up. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Element } from "../src/bar.ts";
import { BUTTON_BLUE, buttonLine, controlParts } from "../src/buttons.ts";
import { AMBER, READER_COLORS, SOFT, WHITE } from "../src/elements.ts";
import { HINTS, cardFront, fitsLine, hintFront, readerFront } from "../src/front.ts";
import { askBookCard, forgottenCards, leaveCard, minutesCard, stopFirstCard } from "../src/moments.ts";
import { normalWidth, smallWidth } from "../src/widths.ts";

type Text = Element & { text: string; font: string; color: string };

const who = (name: string) => ({ name, color: "#7C7CFFFF", goal: 100 });
/** The text elements of a front. */
const texts = (elements: readonly Element[]): Text[] => elements.filter((e) => e.type === "text") as Text[];
/** Each line of a front, its parts in order: the elements that share a y and an alignment. */
function lines(elements: readonly Element[]): Text[][] {
  const out = new Map<string, Text[]>();
  for (const e of texts(elements)) {
    const key = `${e.y}/${e.align}`;
    out.set(key, [...(out.get(key) ?? []), e]);
  }
  return [...out.values()].map((parts) => parts.sort((a, b) => a.x - b.x));
}

test("every control name is blue and the rest keeps the line's color; the parts sit where one line would put them", () => {
  const fronts = [
    ...HINTS.map((_, card) => hintFront(card).elements),
    cardFront(askBookCard(0), 0).elements,
    ...forgottenCards(who("Maya"), 30, 150, 60).map((card) => cardFront(card, 0).elements),
    cardFront(stopFirstCard(who("Maya")), 0).elements,
    cardFront(leaveCard([who("Maya")], fitsLine) ?? askBookCard(0), 0).elements,
    cardFront(leaveCard([who("Maya"), who("Otto")], fitsLine) ?? askBookCard(0), 0).elements,
  ];
  let named = 0;
  for (const front of fronts) {
    for (const parts of lines(front)) {
      const whole = parts.map((part) => part.text).join(" ");
      const expected = controlParts(whole);
      // One element per part, the controls in blue, the rest all one other color.
      const others = new Set(parts.filter((part) => part.color !== BUTTON_BLUE).map((part) => part.color));
      if (expected.some((part) => part.control)) assert.ok(others.size <= 1, `${whole}: one color for the words around the controls`);
      parts.forEach((part) => assert.equal(part.color === BUTTON_BLUE, controlParts(part.text)[0].control, `${whole}: "${part.text}"`));
      if (expected.some((part) => part.control)) named += 1;
      // Each part starts where the whole line, drawn as one, would have put it.
      let prefix = "";
      parts.forEach((part, i) => {
        assert.equal(part.x, parts[0].x + smallWidth(prefix), `${whole}: "${part.text}" at ${part.x}`);
        // Punctuation right after a control ("Start: yes") follows it with no space.
        prefix += /^[:,.!?]/.test(parts[i + 1]?.text ?? "") ? part.text : `${part.text} `;
      });
    }
  }
  assert.ok(named >= 9, `${named} lines name a control`);
});

test("what turns blue: the control's name only, a hold as a whole phrase", () => {
  const blue = (value: string): string[] => buttonLine("x", value, WHITE, 0, 0, "top_left").filter((e) => (e as Text).color === BUTTON_BLUE).map((e) => (e as Text).text);
  assert.deepEqual(blue("Turn wheel"), ["Turn"]);
  assert.deepEqual(blue("Press Start"), ["Start"]);
  assert.deepEqual(blue("press OK again"), ["OK"]);
  assert.deepEqual(blue("Hold OK to fix"), ["Hold OK"]);
  assert.deepEqual(blue("Back again: leave"), ["Back"]);
  assert.deepEqual(blue("start reading"), [], "an action, not the button's name");
  assert.deepEqual(blue("a book is done"), []);
});

test("the cards' colors stay: amber around a control on a warning, white on the leave card", () => {
  const warn = texts(cardFront(stopFirstCard(who("Maya")), 0).elements).filter((e) => e.id.startsWith("note"));
  assert.deepEqual(warn.map((e) => [e.text, e.color]), [["Press", AMBER], ["Start", BUTTON_BLUE], ["first", AMBER]]);
  const leave = texts(cardFront(leaveCard([who("Maya")], fitsLine) ?? askBookCard(0), 0).elements).filter((e) => e.id.startsWith("note"));
  assert.deepEqual(leave.map((e) => [e.text, e.color]), [["Back", BUTTON_BLUE], ["again: leave", WHITE]]);
  // A line with no control stays one element in its own color.
  const plain = texts(cardFront(minutesCard(who("Maya"), 0, 15, "+15 min"), 0).elements).filter((e) => e.id.startsWith("note"));
  assert.equal(plain.length, 1);
});

/** A reader's page for a name. */
const page = (name: string) => readerFront({ name, color: "#7C7CFFFF", total: 64, goal: 100, since: 0, clockTurn: 0, hours: false }, [{ shown: true, reading: false }]);
const titleOf = (elements: readonly Element[]): Text => texts(elements).find((e) => e.id === "top") as Text;

test("names up to 12 letters show whole: big when they fit, else in the small font, standing still", () => {
  // Nine letters stay big on a reader's page.
  assert.equal(titleOf(page("Gwendolyn").elements).font, "normal");
  // The widest ten letters tried: 1 px too wide for the big font beside the page dots, so small and whole.
  const wide = titleOf(page("Montgomery").elements);
  assert.equal(normalWidth("Montgomery") > 52, true);
  assert.equal(wide.font, "small");
  assert.equal(wide.text, "Montgomery");
  assert.equal("width" in wide, false, "it does not scroll");
  // Twelve letters, small and whole.
  const twelve = titleOf(page("Bartholomews").elements);
  assert.equal(twelve.font, "small");
  assert.equal("width" in twelve, false);
  // On a card the room is wider: ten letters stay big.
  assert.equal(titleOf(cardFront(minutesCard(who("Montgomery"), 0, 15, "+15 min"), 0).elements).font, "normal");
  assert.equal(titleOf(cardFront(minutesCard(who("Maximilianne"), 0, 15, "+15 min"), 0).elements).font, "small");
});

test("the page's small first line keeps its place: capitals on rows 1 to 5, above the note", () => {
  const wide = titleOf(page("Montgomery").elements);
  assert.equal(wide.y, -1);
  assert.equal(wide.x, 15);
  const note = texts(page("Montgomery").elements).find((e) => e.id === "note") as Text;
  assert.equal(note.text, "64 of 100 min");
  assert.equal(note.color, SOFT);
});

test("a clock past an hour has the line to itself: the word Reading goes before the hours come", () => {
  const reading = (hours: boolean) => readerFront({ name: "Maya", color: "#7C7CFFFF", total: 64, goal: 100, since: 1000, clockTurn: 0, hours }, [{ shown: true, reading: true }]);
  assert.equal(texts(reading(false).elements).some((e) => e.text === "Reading"), true);
  assert.equal(texts(reading(true).elements).some((e) => e.text === "Reading"), false);
  assert.equal(reading(true).elements.some((e) => e.type === "countdown"), true);
});

test("no reader's color is close to the button blue", () => {
  const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const blue = rgb(BUTTON_BLUE);
  for (const color of READER_COLORS) {
    const distance = Math.hypot(...rgb(color).map((v, i) => v - blue[i]));
    assert.ok(distance > 80, `${color} is ${Math.round(distance)} from the button blue`);
  }
});
