// The name boxes (src/boxes.ts): a group per reader with a Name and a goal, and the names from before the boxes kept
// until a box is first filled. Every name here is made up. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanName, earlierNames, readBoxes } from "../src/boxes.ts";

test("each filled box is a reader, in the boxes' order; an empty box is left out and its goal goes with its name", () => {
  const boxes = readBoxes({
    reader1: { name: "Maya", goal: 120 },
    reader2: { name: "", goal: 300 },
    reader3: { name: " Otto ", goal: 80 },
    reader4: { name: "", goal: 100 },
  });
  assert.deepEqual(boxes.names, ["Maya", "Otto"]);
  // Otto's own goal comes with him to the second place; a place with no name takes its own box's goal.
  assert.deepEqual(boxes.goals, [120, 80, 80, 100]);
  assert.deepEqual(boxes.earlier, []);
});

test("no boxes, or broken values, read as no names and goals of 100", () => {
  assert.deepEqual(readBoxes({}), { names: [], goals: [100, 100, 100, 100], earlier: [] });
  assert.deepEqual(readBoxes({ reader1: "Maya", reader2: null, reader3: { name: 7, goal: "x" } }).names, []);
  assert.deepEqual(readBoxes({ reader1: { goal: 5000 } }).goals[0], 1000);
});

test("names are cut to 12 printable letters", () => {
  assert.equal(cleanName("Bartholomewsss"), "Bartholomews");
  assert.equal(cleanName("Zoé"), "Zo");
  assert.equal(cleanName(undefined), "");
});

test("the old comma list is read if the bar still has it", () => {
  assert.deepEqual(readBoxes({ names: "Maya, Otto,, Leo" }).earlier, ["Maya", "Otto", "Leo"]);
});

test("the names from before: the old list first, else the names on the places the log showed", () => {
  assert.deepEqual(earlierNames(["Maya", "Otto"], ["Leo", "", "", ""], 1), ["Maya", "Otto"]);
  // A name taken out earlier waits on a place past the ones listed: it does not come back.
  assert.deepEqual(earlierNames([], ["Maya", "Leo", "Otto", ""], 2), ["Maya", "Leo"]);
  assert.deepEqual(earlierNames([], ["", "", "", ""], 0), []);
});
