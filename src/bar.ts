// The six calls this app makes to the BUSY Bar's own HTTP API, made with plain fetch.
//
// Why not busy-lib's BusyBar client, as the template's shared/device.ts uses: it covers the whole API, and that weighs
// on the 128 KiB heap. Measured in BUSY Bar Emulator with four readers and four clocks running, the same app peaked at
// 82 KiB through this file and ran out of memory (124 of 128 KiB, the bar's supervisor took over) through busy-lib;
// the package's scripts are 21 KB against 49 KB. The endpoints are the bar's documented ones, the same busy-lib calls.
// __BUSY_ADDR__ is the bar's address that busy-cli builds in (localhost on the bar itself), as the template's client
// reads it too.
import type { DisplayDrawParams } from "@busy-app/busy-lib";

export type Element = NonNullable<DisplayDrawParams["elements"]>[number];

const API = `http://${__BUSY_ADDR__}/api`;

async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const init: RequestInit = body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(`${API}${path}`, init);
  const text = await res.text();
  if (!res.ok) {
    // The status goes with the error: a 409 is the bar saying something of higher priority holds the displays.
    const err = new Error(`${method} ${path} answered ${res.status}: ${text.slice(0, 120)}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return text === "" ? null : (JSON.parse(text) as unknown);
}

/** Draws or redraws elements; with `led`, the status lights blink in that color (#RRGGBBAA). */
export function draw(app: string, elements: readonly Element[], led?: string): Promise<unknown> {
  const body = { application_name: app, priority: 50, elements, ...(led === undefined ? {} : { led_notification_color: led }) };
  return request("POST", "/display/draw", body);
}

/** Takes the app's elements off the displays: the ones named, or all of them. */
export function clear(app: string, ids?: readonly string[]): Promise<unknown> {
  return request("DELETE", "/display/draw", ids === undefined ? { application_name: app } : { application_name: app, element_ids: ids });
}

/** Plays a sound from the app's package, such as "sounds/goal.snd". */
export function play(app: string, path: string): Promise<unknown> {
  return request("POST", "/audio/play", { application_name: app, path });
}

/** Stops the sound that plays. The bar refuses this when nothing plays. */
export function stopSound(): Promise<unknown> {
  return request("DELETE", "/audio/play");
}

/** The app's settings: every field, saved or default. Rejects when the bar does not answer with them. */
export async function settings(app: string): Promise<Record<string, unknown>> {
  const answer = (await request("GET", `/apps/settings?app_id=${encodeURIComponent(app)}`)) as { values?: unknown } | null;
  const values = answer?.values;
  if (values === null || typeof values !== "object") throw new Error("the bar answered without the app's settings");
  return values as Record<string, unknown>;
}

/** The bar's clock, in whole seconds since 1970; null when it did not answer. */
export async function barSeconds(): Promise<number | null> {
  const answer = (await request("GET", "/time")) as { timestamp?: unknown } | null;
  const at = typeof answer?.timestamp === "string" ? Date.parse(answer.timestamp) : NaN;
  return Number.isFinite(at) ? Math.round(at / 1000) : null;
}

/** The bar's address on the home network, where its web page is; null when it is not on Wi-Fi or did not answer. */
export async function address(): Promise<string | null> {
  const answer = (await request("GET", "/wifi/status")) as { ip_config?: { address?: unknown } } | null;
  const ip = answer?.ip_config?.address;
  return typeof ip === "string" && ip !== "" ? ip : null;
}
