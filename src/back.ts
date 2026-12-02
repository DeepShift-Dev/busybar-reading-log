// The back display (160x80, grey): the week as a table, ready to copy onto a school's reading log. A row per day,
// a column per reader, then the week's total, books and streak, and at the foot two lines saying what each control does.
import type { Element } from "./bar.ts";
import { DIM, SOFT, WHITE, backText, box } from "./elements.ts";
import type { Table } from "./table.ts";
import { smallWidth } from "./widths.ts";

/** The right 12 px of the back display are the BUSY Bar's own status bar. */
const RIGHT = 146;
/** The day labels take the left; the readers share the rest. */
const COLUMNS_LEFT = 38;
const LABEL_X = 2;
/** The names' capitals on rows 1 to 5; the tails of y and g reach row 7. */
const HEADER_Y = -1;
/** Row pitch: small capitals are 5 px tall, with a pixel between rows, so the week, its sums and the help all fit. */
const ROW = 6;
/** The days' capitals from row 8, under the names' tails. */
const DAYS_Y = 6;
/** The total, the books and the streak, right under the days. */
const SUMS_Y = DAYS_Y + 7 * ROW;
/** The two lines of help under the streak: capitals on rows 68 to 72 and 74 to 78, and the last row stays clear. */
const HELP_Y = SUMS_Y + 3 * ROW;
const LIGHT = "#FFFFFF30";
/** The widest a line of help may be: a width counts the space after the last letter, so it ends on column RIGHT. */
export const HELP_ROOM = RIGHT - LABEL_X + 2;
/** The reading dot before a name, and the room it takes from the name. */
const DOT = 2;
const DOT_ROOM = 3;

/** A name cut to fit a column, letter by letter. */
function fit(name: string, room: number): string {
  let out = name;
  while (out.length > 1 && smallWidth(out) > room) out = out.slice(0, -1);
  return out.trim();
}

function rowY(lit: NonNullable<Table["lit"]>): number {
  return lit.row === "books" ? SUMS_Y + ROW : DAYS_Y + lit.index * ROW;
}

export function weekBack(table: Table): Element[] {
  const count = Math.max(1, table.readers.length);
  const column = Math.floor((RIGHT - COLUMNS_LEFT) / count);
  const room = column - 4;
  const frame: Element[] = [backText("bh", table.label, WHITE, LABEL_X, HEADER_Y)];
  // The lit row: from a pixel above its capitals to a pixel below, up to the next row's.
  if (table.lit !== null) frame.push(box("blit", 0, rowY(table.lit) + 1, RIGHT + 1, ROW + 1, LIGHT, true));
  table.days.forEach((day, d) => {
    const color = d === table.todayIndex ? WHITE : d > table.todayIndex ? DIM : SOFT;
    frame.push(backText(`bd${d}`, day, color, LABEL_X, DAYS_Y + d * ROW));
  });
  // The unit for the whole table: the days above add up to these minutes.
  frame.push(backText("bl0", "Total min", SOFT, LABEL_X, SUMS_Y));
  frame.push(backText("bl1", "Books", SOFT, LABEL_X, SUMS_Y + ROW));
  frame.push(backText("bl2", "Streak", SOFT, LABEL_X, SUMS_Y + 2 * ROW));
  // The help a step dimmer than the table, so the two read apart with a pixel between them.
  table.help.forEach((help, i) => frame.push(backText(`bhelp${i}`, help, DIM, LABEL_X, HELP_Y + i * ROW)));
  // Totals with their goals where every column has room for that, else totals alone: one way for every column.
  const withGoals = table.readers.every((reader) => smallWidth(`${reader.total}/${reader.goal}`) <= room);
  table.readers.forEach((reader, r) => {
    const right = COLUMNS_LEFT + column * (r + 1) - 1;
    const name = fit(reader.name, reader.reading ? room - DOT_ROOM : room);
    frame.push(backText(`bn${r}`, name, WHITE, right, HEADER_Y, "top_right"));
    if (reader.reading) frame.push(box(`bk${r}`, right - smallWidth(name) - DOT, 3, DOT, DOT, WHITE, true));
    reader.minutes.forEach((minutes, d) => {
      if (minutes === null) return;
      frame.push(backText(`bv${r}${d}`, minutes === 0 ? "-" : String(minutes), d === table.todayIndex ? WHITE : SOFT, right, DAYS_Y + d * ROW, "top_right"));
    });
    const total = withGoals ? `${reader.total}/${reader.goal}` : String(reader.total);
    frame.push(backText(`bt${r}`, total, reader.total >= reader.goal ? WHITE : SOFT, right, SUMS_Y, "top_right"));
    frame.push(backText(`bb${r}`, String(reader.books), SOFT, right, SUMS_Y + ROW, "top_right"));
    const weeks = reader.streak === 1 ? "1 week" : `${reader.streak} weeks`;
    const streak = reader.streak === 0 ? "-" : smallWidth(weeks) <= room ? weeks : `${reader.streak} wk`;
    frame.push(backText(`bs${r}`, streak, reader.streak > 0 ? WHITE : SOFT, right, SUMS_Y + 2 * ROW, "top_right"));
  });
  return frame;
}
