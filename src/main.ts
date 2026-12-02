// Reading Log: each child's reading minutes, day by day, kept on the BUSY Bar for the school's weekly reading log.
//
//   A reader's page   wheel: next page (readers, then last week)   Start: start or stop reading   OK twice: a book done
//                     hold OK: fix minutes   Back: leave (with a clock running, a card says who is still reading, and
//                     Back again leaves: the clock counts on while the app is closed)
//   Last week         last week's numbers one at a time, by themselves (recap.ts)   Start or OK: the next at once
//                     wheel: the pages   Back: to the reader's page it was turned to from
//   Fixing            wheel: a day or the books, then the number   Start or OK: change, then save   Back: one step back
//   Any card          any control puts it away and then does its job
//   The tips          each control moves on one card; Back puts them away
//   Names changed     each reader's minutes, clock, streak and color follow their name (owners.ts)
//
// This file only wires the parts together: the state, what each control does to it, and when to draw. The rules are
// in actions.ts, log.ts and reading.ts, the displays in front.ts, back.ts and table.ts, the controls in input.ts.
import { LIVE_EVERY_MS, finishBook, fixValue, nextWake, saveFix, settleLog, stopReading, who } from "./actions.ts";
import manifest from "./appmeta/manifest.json";
import { createArtTurns } from "./art.ts";
import { type Element, address, clear, draw as drawElements } from "./bar.ts";
import { weekBack } from "./back.ts";
import { type Card, createCards } from "./cards.ts";
import { DEFAULTS, loadConfig, sameConfig, watchConfig, type Config } from "./config.ts";
import { weekLabel } from "./days.ts";
import { GREEN } from "./elements.ts";
import { type FixItem, type Fixing, fixControl, fixItems, itemLabel, startFixing, wrapIndex } from "./fix.ts";
import { cardFront, fitsLine, fitsNote, fixFront, hintFront, lastWeekFront, pageDots, readerFront } from "./front.ts";
import { type HelpScreen, helpLines } from "./help.ts";
import { createHints } from "./hints.ts";
import { createNames } from "./names.ts";
import { type Intent, decode } from "./input.ts";
import { READERS, running, settleClocks, startClock, weekBooks } from "./log.ts";
import { type Who, askBookCard, leaveCard, namesCard, stopFirstCard } from "./moments.ts";
import { type Moment, momentOf, readerTotal } from "./reading.ts";
import { type RecapReader, type Slide, createCycle, recapSlides } from "./recap.ts";
import { createScreen } from "./screen.ts";
import { measureSkew } from "./skew.ts";
import { createPlayer } from "./sound.ts";
import { loadLog, saveLog } from "./store.ts";
import { showsLastWeek, weekTable } from "./table.ts";
import { createTimer } from "./timer.ts";

const APP = manifest.id;
/** A turn past the end of a number being fixed moves the number a pixel for this long. */
const NUDGE_MS = 180;
/** An hour: from then on a reader's clock shows hours. */
const HOUR_MS = 3600000;

function main(): void {
  const report = (err: unknown): void => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);

  const screen = createScreen(APP, { draw: drawElements, clear }, report);
  const log = loadLog();
  const names = createNames(log, report);
  const art = createArtTurns();
  const tick = createTimer();
  const nudgeTimer = createTimer();
  let config: Config = DEFAULTS;
  /** False until the bar has answered with the real settings: until then nothing is judged against the defaults. */
  let configKnown = false;
  /** The page shown: a reader's place, or `config.readers` for last week. */
  let page = 0;
  let fixing: Fixing | null = null;
  /** Per reader: goes up whenever its clock is set anew, so the display's count-up element is drawn anew. */
  const clockTurns = [0, 0, 0, 0];
  /** How far the BUSY Bar's clock, which counts the display's clocks, is ahead of the app's, in ms. */
  let skew = 0;
  let ready = false;
  /** A turn past the end of the number being fixed: -1 or 1 for a moment, else 0. */
  let nudge = 0;
  /** Cards that came while the tips showed: they show once the tips end, so none runs out unseen under a tip. */
  let waiting: Card[] = [];
  /** The reader's page Last week was turned to from: Back there goes back to it. */
  let readerPage = 0;
  let stopped = false;

  const player = createPlayer(APP, () => config.sounds, report);
  const cards = createCards((sound) => player.play(sound), (led) => draw(led));
  const cycle = createCycle(() => draw());
  const hints = createHints(
    () => draw(),
    () => {
      if (stopped || waiting.length === 0) return;
      const list = waiting;
      waiting = [];
      cards.push(...list);
    },
    report,
  );
  const settingsWatch = watchConfig((read) => {
    const loaded = names.carried(read);
    follow(loaded, false);
    take(loaded);
  }, report);

  const now = (): Moment => momentOf(Date.now(), config);

  const save = (): void => saveLog(log, now().today, report);

  /** Shows cards, or keeps them until the tips end. */
  const show = (list: readonly Card[]): void => {
    if (list.length === 0) return;
    if (hints.current() >= 0) waiting.push(...list);
    else cards.push(...list);
  };

  // ------------------------------------------------------------ drawing

  const fixItemAt = (at: Moment): FixItem | null => (fixing === null ? null : (fixItems(at.today, at.week)[fixing.at] ?? null));

  /** The Last week page's slide now: last week's numbers for each reader, in turn. */
  function lastWeekSlide(at: Moment): Slide {
    const first = at.week - 7;
    const readers: RecapReader[] = [];
    for (let place = 0; place < config.readers; place += 1) {
      const total = readerTotal(log, config, place, first, at);
      readers.push({ name: config.names[place], color: who(log, config, place).color, total, goal: config.goals[place], books: weekBooks(log, place, first) });
    }
    const slides = recapSlides(weekLabel(first), readers);
    return slides[cycle.count % slides.length];
  }

  function frontAt(at: Moment, item: FixItem | null): Element[] {
    const hint = hints.current();
    if (hint >= 0) return art.place(hintFront(hint));
    const card = cards.current();
    if (card?.wide !== undefined) return art.wide(card.wide, cards.serial());
    if (card !== undefined) return art.place(cardFront(card, cards.step()), `c${cards.serial()}s${cards.step()}`);
    if (fixing !== null && item !== null) {
      const { name, color } = who(log, config, fixing.place);
      const value = fixing.editing ? fixing.value : fixValue(log, config, fixing.place, item, at);
      const label = itemLabel(item, at.today);
      return art.place(fixFront({ name, color, label, value, books: item.kind === "books", editing: fixing.editing, nudge }));
    }
    const dots = pageDots(config.readers, page, (place) => running(log, place));
    if (page >= config.readers) return art.place(lastWeekFront(lastWeekSlide(at), dots));
    const started = log.run[page];
    const reader = {
      name: config.names[page],
      color: who(log, config, page).color,
      total: readerTotal(log, config, page, at.week, at),
      goal: config.goals[page],
      since: started > 0 ? Math.round((started + skew) / 1000) : 0,
      clockTurn: clockTurns[page],
      // The app redraws at least every LIVE_EVERY_MS while a clock runs: the word goes before the hours come.
      hours: started > 0 && at.ms - started >= HOUR_MS - LIVE_EVERY_MS - 1000,
    };
    return art.place(readerFront(reader, dots));
  }

  /** The screen the back display's help is for. */
  function helpScreen(item: FixItem | null): HelpScreen {
    if (fixing !== null && item !== null) return fixing.editing ? { kind: "set", books: item.kind === "books" } : { kind: "choose" };
    if (page >= config.readers) return { kind: "last" };
    return { kind: "reader", reading: running(log, page) };
  }

  /** Draws both displays. The back's table is its own key: the screen builds its elements only when it changed. */
  function draw(led?: string): void {
    if (!ready || stopped) return;
    // The slides run while the Last week page is open, from the first each time it opens.
    cycle.show(page >= config.readers);
    const at = now();
    const item = fixItemAt(at);
    const fixNow = fixing === null ? null : { ...fixing };
    const last = fixNow === null && showsLastWeek(log, config, at, page >= config.readers);
    const table = weekTable(log, config, at, last, fixNow, item, helpLines(helpScreen(item)));
    screen.show({ front: frontAt(at, item), backKey: JSON.stringify(table), back: () => weekBack(table), led });
  }

  // ------------------------------------------------------------ time

  /** Brings the log up to now, once the real settings are known; fixing closes when the day changed under it. */
  const settle = (): void => {
    if (!configKnown) return;
    const at = now();
    const settled = settleLog(log, config, at);
    for (const place of settled.stopped) clockTurns[place] += 1;
    if (fixing !== null && fixing.opened !== at.today) fixing = null;
    if (settled.changed) save();
    show(settled.cards);
  };

  /** Wakes the app for what comes next: a forgotten clock, fresh minutes for the table, midnight. */
  const plan = (): void => {
    if (!ready || stopped) return;
    tick.start(nextWake(log, config, Date.now()), () => {
      settle();
      draw();
      plan();
    });
  };

  // ------------------------------------------------------------ the controls

  const toggle = (place: number): void => {
    const at = now();
    clockTurns[place] += 1;
    if (running(log, place)) {
      const shown = stopReading(log, config, place, at);
      save();
      plan();
      cards.push(...shown);
      return;
    }
    startClock(log, place, at.ms);
    save();
    plan();
    player.play("open");
    draw(GREEN);
  };

  const openFix = (place: number): void => {
    if (running(log, place)) cards.push(stopFirstCard(who(log, config, place)));
    else {
      fixing = startFixing(place, now().today);
      draw();
    }
  };

  /** A turn past the end of the number being fixed: the number moves a pixel that way and back, with a soft low note. */
  const nudgeEdge = (delta: number): void => {
    player.play("edge");
    nudge = delta > 0 ? 1 : -1;
    draw();
    nudgeTimer.start(NUDGE_MS, () => {
      nudge = 0;
      draw();
    });
  };

  /** A control while fixing. Start has nothing to do here, and says so with a low note and amber lights. */
  const fixInput = (intent: Intent): void => {
    const current = fixing;
    const at = now();
    const item = fixItemAt(at);
    if (current === null || item === null) return;
    const items = fixItems(at.today, at.week);
    const outcome = fixControl(current, intent, at.ms, items, (each) => fixValue(log, config, current.place, each, at));
    if (outcome === "edge" && intent.kind === "turn") {
      nudgeEdge(intent.delta);
      return;
    }
    nudge = 0;
    nudgeTimer.cancel();
    if (outcome === "close" || outcome === "save") fixing = null;
    if (outcome === "save") {
      const shown = saveFix(log, config, current.place, item, current.value, at);
      save();
      cards.push(...shown);
    } else if (outcome !== "ignore") draw();
  };

  /** A control on a page. On the Last week page, Start/Pause and OK (held or not) show the next of its numbers. */
  const pageInput = (intent: Intent, confirming: boolean): void => {
    const onReader = page < config.readers;
    if (intent.kind === "turn") {
      if (onReader) readerPage = page;
      page = wrapIndex(page + intent.delta, config.readers + 1);
      draw();
    } else if (intent.kind === "back" && !onReader) {
      // Back on Last week goes back to the reader's page it came from; only a reader's page leaves.
      page = Math.min(readerPage, config.readers - 1);
      draw();
    } else if (intent.kind === "back") goodbye();
    else if (!onReader) {
      cycle.next();
      draw();
    } else if (intent.kind === "start") toggle(page);
    else if (confirming) {
      const shown = finishBook(log, page, now());
      save();
      cards.push(...shown);
    } else if (intent.kind === "hold") openFix(page);
    else cards.push(askBookCard(page));
  };

  const unbind = listen("input", (event) => {
    if (stopped || !ready) return;
    const intent = decode(event);
    if (intent === null) return;
    // Firmware 1.3.1 clears the app's elements on a short Back: start from a clean display.
    if (intent.kind === "back") screen.reset();
    // The tips: each control moves on one card and does nothing else; Back puts them away, and the app stays.
    if (hints.current() >= 0) {
      if (intent.kind === "back") hints.end();
      else hints.step(intent.kind === "turn");
      return;
    }
    if (intent.kind === "turn" && hints.settling()) return;
    const card = cards.current();
    // OK, held or not, answers "Book done? press OK again".
    const confirming = card?.confirm === page && (intent.kind === "ok" || intent.kind === "hold");
    if (card !== undefined) {
      // Back closes the card and does nothing else; on the card before leaving, Back again leaves. Any other control
      // puts the card away and then does its job.
      cards.clear();
      if (intent.kind === "back") {
        if (card.leave !== undefined) leave();
        else draw();
        return;
      }
    }
    if (fixing !== null) fixInput(intent);
    else pageInput(intent, confirming);
  });

  // ------------------------------------------------------------ settings, starting and leaving

  /**
   * Applies a reading of the settings' names: the log's places move so each reader's minutes follow their name, and the
   * page shown, a day being fixed and a "Book done?" card stay with the reader they were for.
   */
  function follow(loaded: Config, launch: boolean): void {
    const lastWeek = page >= config.readers;
    const { order, save: changed } = names.follow(loaded, launch);
    if (order !== null) {
      const placeNow = (place: number): number => order.indexOf(place);
      // At launch the app opens on the first reader; later, the page shown follows its reader.
      if (!launch && !lastWeek && placeNow(page) < loaded.readers) page = placeNow(page);
      if (fixing !== null) fixing = { ...fixing, place: placeNow(fixing.place) };
      if (cards.current()?.confirm !== undefined) cards.clear();
      for (let place = 0; place < READERS; place += 1) clockTurns[place] += 1;
    }
    if (lastWeek && !launch) page = loaded.readers;
    if (changed) save();
  }

  /** Takes the settings as read; null when the bar did not answer, and the defaults stand in until it does. */
  function take(loaded: Config | null): void {
    const first = !ready;
    ready = true;
    if (loaded !== null) {
      const changed = !configKnown || !sameConfig(config, loaded);
      config = loaded;
      configKnown = true;
      if (!changed && !first) return;
    }
    page = Math.min(page, config.readers);
    if (fixing !== null && fixing.place >= config.readers) fixing = null;
    settle();
    plan();
    draw();
  }

  /**
   * Back on a page: the app leaves. With clocks running it first says whose clock counts on while it is closed, and
   * Back again leaves; anything else stays.
   */
  function goodbye(): void {
    const reading: Who[] = [];
    for (let place = 0; place < config.readers; place += 1) if (running(log, place)) reading.push(who(log, config, place));
    const card = leaveCard(reading, fitsLine);
    if (card === null) leave();
    else cards.push(card);
  }

  /** No names typed yet: where to type them, the bar's own web page at its address. */
  function askNames(): void {
    address()
      .catch(() => null)
      .then((ip) => {
        if (!stopped && !config.named) show([namesCard(ip, fitsNote)]);
      })
      .catch(report);
  }

  function leave(): void {
    stopped = true;
    hints.stop();
    waiting = [];
    cards.clear();
    tick.cancel();
    nudgeTimer.cancel();
    cycle.stop();
    settingsWatch.stop();
    player.stop();
    screen.close();
    // Not from inside the handler: with nothing else left, the unbind ends the app while this still runs.
    setTimeout(unbind, 0);
  }

  loadConfig()
    .then((read) => names.carried(read))
    .catch((err: unknown) => {
      report(err);
      return null;
    })
    .then((loaded) => {
      if (stopped) return;
      if (settleClocks(log, Date.now())) save();
      if (loaded !== null) follow(loaded, true);
      // Settings that could not be read count as Show tips: Once.
      hints.begin(loaded?.alwaysTips === true);
      // Open on the page of a reader whose clock runs, so Start stops it at once.
      const readers = (loaded ?? DEFAULTS).readers;
      const reading = log.run.findIndex((began, place) => began > 0 && place < readers);
      if (reading >= 0) page = reading;
      take(loaded);
      settingsWatch.start();
      if (loaded !== null && !loaded.named) askNames();
      // Measured after the first frame, so its requests do not hold that frame up.
      return measureSkew().then((measured) => {
        if (stopped || measured === skew) return;
        skew = measured;
        for (let place = 0; place < READERS; place += 1) clockTurns[place] += 1;
        draw();
      });
    })
    .catch(report);
}

main();
