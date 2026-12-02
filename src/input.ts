// What a control means: the wheel turned, or a button used. Pure, so tests/input.test.ts can try it away from the bar.

/** A control used: the wheel turned by `delta` clicks, a press of a button, or OK held. */
export type Intent =
  | { readonly kind: "turn"; readonly delta: number }
  | { readonly kind: "start" }
  | { readonly kind: "ok" }
  | { readonly kind: "back" }
  | { readonly kind: "hold" };

/** The part of a BUSY Bar input event the app reads. */
export interface InputEvent {
  readonly key: "encoder" | "ok" | "start" | "back";
  readonly action: string;
  readonly delta?: number;
}

/**
 * A button sends press, then short or long, then release, and repeats while held: only short and long count, so a
 * press counts once. OK held is its own control (fixing a day). Start/Pause and Back have no hold, so a press held a
 * moment too long still counts as the press: no slow press is lost.
 */
export function decode(event: InputEvent): Intent | null {
  if (event.key === "encoder") return { kind: "turn", delta: event.delta ?? 0 };
  if (event.action !== "short" && event.action !== "long") return null;
  if (event.key === "ok" && event.action === "long") return { kind: "hold" };
  return { kind: event.key };
}

/** Where OK held has no job of its own (fixing, the "Book done?" card), it counts as a press of OK. */
export function asPress(intent: Intent): Intent {
  return intent.kind === "hold" ? { kind: "ok" } : intent;
}
