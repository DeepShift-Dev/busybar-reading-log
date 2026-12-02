// The back display's help: what each control does on the screen showing, in the format all DeepShift-Dev apps
// share. Two lines in capitals, each pair CONTROL: ACTION with three spaces between pairs: presses first (Start/Pause,
// then OK), then the wheel, then holds, then Back. A pair that does not fit the first line moves to the second.
// tests/help.test.ts measures every line against the room the back display has.

/** The screen the help is for. */
export type HelpScreen =
  | { readonly kind: "reader"; readonly reading: boolean }
  | { readonly kind: "last" }
  | { readonly kind: "choose" }
  | { readonly kind: "set"; readonly books: boolean };

/** The holds and Back on a reader's page; the wheel goes with them, since the first line has no room for it. */
const READER_SECOND = "TURN: PICK   HOLD OK: FIX   BACK: LEAVE";

export function helpLines(screen: HelpScreen): readonly [string, string] {
  switch (screen.kind) {
    case "reader":
      return [`START: ${screen.reading ? "STOP" : "READ"}   OK: BOOK DONE`, READER_SECOND];
    case "last":
      return ["START: NEXT   OK: NEXT   TURN: PICK", "BACK: TO THE NAMES"];
    case "choose":
      return ["START: CHANGE   OK: CHANGE", "TURN: DAY OR BOOKS   BACK: DONE"];
    case "set":
      return ["START: SAVE   OK: SAVE", `TURN: ${screen.books ? "BOOKS" : "MINUTES"}   BACK: CANCEL`];
  }
}
