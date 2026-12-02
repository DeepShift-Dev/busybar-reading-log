// The card before leaving and the card that says where to type names (src/moments.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { WHITE } from "../src/elements.ts";
import { fitsLine, fitsNote } from "../src/front.ts";
import { LEAVE_MS, type Who, leaveCard, namesCard } from "../src/moments.ts";

const maya: Who = { name: "Maya", color: "#FF8080FF", goal: 100 };
const otto: Who = { name: "Otto", color: "#80C0FFFF", goal: 100 };
const leo: Who = { name: "Leo", color: "#FFD060FF", goal: 100 };
const reader = (n: number): Who => ({ name: `Reader ${n}`, color: WHITE, goal: 100 });
const short = (name: string): Who => ({ ...otto, name });
/** The card's first line as it reads. */
const line = (card: ReturnType<typeof leaveCard>): string => (card === null ? "" : `${card.title} ${card.leave ?? ""}`.trim());

test("no clock running: no card, Back leaves at once", () => {
  assert.equal(leaveCard([], fitsLine), null);
});

test("one reader: their name in their color, still reading; Back again: leave; it waits 4 s", () => {
  const card = leaveCard([maya], fitsLine);
  assert.ok(card !== null);
  assert.equal(line(card), "Maya still reading");
  assert.equal(card.color, maya.color);
  assert.equal(card.text, "Back again: leave");
  assert.deepEqual(card.arts, []);
  assert.equal(card.sound, undefined, "asking makes no sound");
  assert.equal(card.ms, LEAVE_MS);
  assert.equal(LEAVE_MS, 4000);
});

test("several readers are named when the line has room, else counted", () => {
  assert.equal(line(leaveCard([maya, otto], fitsLine)), "Maya & Otto reading");
  assert.equal(leaveCard([maya, otto], fitsLine)?.color, WHITE);
  assert.equal(line(leaveCard([short("Jo"), short("Al"), short("Bo")], fitsLine)), "Jo, Al, Bo reading");
  assert.equal(line(leaveCard([maya, otto, leo], fitsLine)), "3 still reading");
  assert.equal(line(leaveCard([reader(1), reader(2)], fitsLine)), "2 still reading");
  assert.equal(line(leaveCard([reader(1)], fitsLine)), "Reader 1 still reading");
  assert.equal(line(leaveCard([short("MMMMMMMM")], fitsLine)), "Still reading");
});

test("every leave card's lines fit the display without scrolling", () => {
  const lists = [[maya], [maya, otto], [maya, otto, leo], [reader(1)], [reader(1), reader(2), reader(3), reader(4)], [short("WWWWWWWW")]];
  for (const list of lists) {
    const card = leaveCard(list, fitsLine);
    assert.ok(card !== null && fitsLine(line(card)) && fitsLine(card.text), line(card));
  }
});

test("names: the bar's own address when it has room, else the web page", () => {
  const card = namesCard("192.168.1.100", fitsNote);
  assert.equal(card.title, "Type names");
  assert.equal(card.text, "at 192.168.1.100");
  assert.equal(namesCard(null, fitsNote).text, "bar's web page");
  assert.equal(namesCard("255.255.255.255", fitsNote).text, "255.255.255.255");
  assert.equal(namesCard("a-very-long-address.home.example", fitsNote).text, "bar's web page");
  for (const each of [card, namesCard(null, fitsNote), namesCard("255.255.255.255", fitsNote)]) assert.ok(fitsNote(each.text), each.text);
});
