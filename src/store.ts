// What the app keeps between launches: the reading log, and whether the first launch's hint was shown. The log is
// written when something happens (a clock started or stopped, a book, a fix, a new week), never while a clock runs.
import { type Log, logText, parseLog, prune } from "./log.ts";

const LOG = "log";
const HINT = "hint";
const BOXES = "boxes";

export function loadLog(): Log {
  try {
    return parseLog(localStorage.getItem(LOG));
  } catch {
    return parseLog(null);
  }
}

/** Writes the log, without the days too old to keep; a failure is reported, and the app goes on with the log it has. */
export function saveLog(log: Log, today: number, report: (err: unknown) => void): void {
  prune(log, today);
  try {
    localStorage.setItem(LOG, logText(log));
  } catch (err) {
    report(err);
  }
}

export function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT) !== null;
  } catch {
    return true;
  }
}

export function markHintSeen(): void {
  localStorage.setItem(HINT, "1");
}

/** Whether a name box was ever filled: until then, the names from before the boxes stay. */
export function boxesUsed(): boolean {
  try {
    return localStorage.getItem(BOXES) !== null;
  } catch {
    return false;
  }
}

export function markBoxesUsed(): void {
  localStorage.setItem(BOXES, "1");
}
