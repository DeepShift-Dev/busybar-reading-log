# Reading Log

Reading minutes for each child, kept on the BUSY Bar for the school's weekly reading log.

<img src="screenshots/front-1@8x.png" width="576" alt="Maya reading: an open book beside the name, Reading in green and the clock counting up at 50:04">
<img src="screenshots/front-2@8x.png" width="576" alt="Leo's page: a low stack of books toward the weekly goal, 35 of 100 min">
<img src="screenshots/front-3@8x.png" width="576" alt="Maya stops reading: +50 min go into the day, beside a full stack of books with a star on top">
<img src="screenshots/front-4@8x.png" width="576" alt="Book done! 2 this week, beside a finished book with a green tick">
<img src="screenshots/front-5@8x.png" width="576" alt="The Last week page at the end of its numbers: Full report on back display, beside the calendar">
<img src="screenshots/back-2@8x.png" width="480" alt="Back display: this week as a table, each day's minutes for Maya and Leo, total minutes against the goal, books and streak, and the controls in words">

A child turns the wheel to their name and presses Start/Pause to begin reading; the clock counts up, and Start/Pause
again puts the minutes into the day. Each child's page shows a stack of books growing toward their weekly goal, a book for
every fifth of it, and meeting the goal sets off GOAL! with confetti, a fanfare and gold lights. The back display
shows the whole week as a table, ready to copy onto the school's log.

App id `io.github.deepshift-dev.reading`, category Utilities. A JavaScript app for the BUSY Bar.

## Controls

| Control | On a child's page | On the Last week page | Fixing a day |
| --- | --- | --- | --- |
| Wheel | the next child, then the Last week page | the children's pages | pick a day or the books; then change the number |
| Start/Pause | start or stop the reading clock | the next of last week's numbers | as OK: choose; save |
| OK | twice: a book is finished | the next of last week's numbers | choose; save |
| Hold OK | fix a day's minutes or the week's books | as OK | |
| Back | leave the app; with a clock running, a card first says who is still reading, and Back again leaves (the clock keeps counting) | back to the child's page it was turned to from | one step back |

A press held a moment too long still counts as a press: only OK has a hold. With a card showing, Back only closes it;
any other control puts it away and then does its job. Back leaves the app only from a child's page. While setting a
number, a turn past 0 or the most moves the number a pixel and back, with a soft low note.

The Last week page goes through last week's numbers by itself, one every three seconds beside the calendar: the
week's dates, each child's minutes against their goal (in gold where it was met) and the books they finished, then
"Full report / on back display", and round again. The back display shows the whole table meanwhile, ready to copy.

The first launch shows one card per control, with a picture of that button: the wheel's ring lit for a turn,
Start/Pause, the wheel's centre lit for OK, amber for a held OK, and Back. Each press moves on one card and does nothing
else, and Back puts them away; they show again if the app is closed in the middle. The back display's last two lines
always say what each control does on the screen showing, and while fixing it lights the row being fixed. Until names
are typed, a card at launch says where: "Type names at" the BUSY Bar's own address.

## Settings

| Setting | Default |
| --- | --- |
| Reader 1 to Reader 4: a Name box (up to 12 letters, typed in the BUSY Bar's web page) and a Weekly goal in minutes | no names: Reader 1 and Reader 2; goals 100 |
| Week starts on | Monday |
| Auto stop: a reading clock nobody stopped stops itself after 15 min to 3 hours | 60 min |
| Sounds | on |
| Show tips: Once (the first time the app opens) or Always (every time) | Once |

The app reads its settings again every five seconds, so changes made in the web page show without a restart. A
reader's minutes, books, clock, streak and color stay with their name when the names change: clear a box, move names
to other boxes or add one, and everyone keeps their own. A name spelled anew in the same place keeps its minutes; a new
name starts afresh. Each goal is in its reader's box. On the bar's Setup screen each reader is one row that opens to
the two. Names typed before the boxes (one comma list) stay until a box is first filled.

## How it is built

`main.ts` only wires the parts together: the app's state, what each control does to it, and when to draw. The rules
are pure functions with tests; the rest turns state into elements or talks to the bar.

| Module | Job |
| --- | --- |
| `main.ts` | The state, the controls, the timers and drawing: the table of contents. |
| `input.ts` | What a control means: a turn, a press of Start/Pause, OK or Back, or OK held; a slow press counts as a press. |
| `actions.ts` | What each action does to the log and the cards that mark it: reading stopped, a book done, a day fixed, a forgotten clock, the next time to wake. |
| `log.ts` | The reading log and its rules: seconds per day, books, running clocks, the goal, streaks; reading and checking saved data. |
| `owners.ts` | Minutes follow names: which place in the log each name typed gets when the names change. |
| `reading.ts` | The questions asked of the log with the settings applied: today, this week, a reader's minutes, the goal, the streak. |
| `days.ts` | Days and weeks in local time; splitting a session at midnight. |
| `fix.ts` | Fixing a day: the list of days, where the wheel is, quick turns, what each control does there. |
| `table.ts` | The week table worked out from the log: which week to show, each reader's column. |
| `recap.ts` | The Last week page's slides: last week's numbers one at a time, and the clock that moves them on. |
| `moments.ts` | The cards for the moments that matter: minutes in, books landing, the goal, a book done, who is still reading before leaving, where to type names. |
| `front.ts`, `back.ts`, `art.ts` | What the front (72x16) and back (160x80) displays show, and the pictures started afresh. |
| `elements.ts` | The palette, one meaning per color, and small element builders. |
| `screen.ts` | One draw request at a time; only changed elements are sent, with the ones going away moved off the display in the same request and cleared after, so old and new never mix; the back table is built only when it changes; a frame the bar refuses is sent again, whole, until it takes it. |
| `cards.ts`, `hints.ts` | Cards shown one after another; the first launch's tips, one control each, moved on one per press. |
| `buttons.ts` | The pictures of the bar's buttons on the tips, one bitmap each, and the controls' names in button blue on the front display, the same in all DeepShift-Dev apps. |
| `help.ts` | The back display's two lines of help for each screen, in the format all DeepShift-Dev apps share. |
| `config.ts` | The settings, read at start and every five seconds; a failure to read them is reported once. |
| `boxes.ts` | Each reader's group of settings (Name and Weekly goal), and the names from before the boxes. |
| `bar.ts` | The six calls the app makes to the bar's HTTP API (display, sound, settings, time, its address), with plain `fetch`. |
| `store.ts`, `sound.ts`, `skew.ts`, `timer.ts`, `widths.ts` | Saved data, sounds, the bar's clock, one-shot timers, text widths. |

**Time.** A running clock is saved as the moment it started, and the display's own count-up element shows it, so a
clock keeps counting while the app is closed and the app wakes only when something changes. A session counts at most
the "Auto stop" time. Minutes are kept per day for 14 days; each day is rounded to the nearest minute,
and a week's total is the sum of its days as shown, so the table always adds up.

**Memory.** The app talks to the bar through `bar.ts` instead of busy-lib's client, which covers the whole API: in the
emulator, with four readers, four clocks running and the Last week page going through its numbers, the app peaks at
about 113 KiB of the 160 KiB heap its manifest asks for, and it ran out of memory (124 KiB of 128) through busy-lib.
The back table is built only when it changes, and no draw request carries more than 20 elements: a whole frame with
four readers' week (about 70 elements) goes in slices.

**Saved data** is written when something happens (a clock started or stopped, a book, a fix, a new week), never
while a clock merely runs, and is checked number by number when it is read back.

## Building and testing

The project was made by BUSY Bar Emulator; see `AGENTS.md`. With the emulator:

```sh
busy-emulator typecheck
busy-emulator dev --once
```

or, with Node 24 and a BUSY Bar: `npm install`, `npm run build`, `npm run app:install`, `npm run app:run`.

The rules have tests in `tests/` that run with Node 24 and no bar; `npm test` typechecks the app and runs them all:

```sh
npm test
```

Emulator-tested on firmware 1.5.1 and 1.4.1. Firmware 1.5.1 refuses an app's draws while a BUSY timer runs or is
paused; the app then keeps its newest frame and sends it again every five seconds until the bar takes it. That case is
tested against a stand-in bar in `tests/screen.test.ts`.

## Art and sound

Everything the app shows and plays is made by code in `tools/`, with no files drawn by hand:

- `tools/make_art.py`: every animation in `src/animations`, pixel by pixel (the stacks of books, a book landing,
  the open book turning its pages, GOAL! with confetti), and the two menu icons in `src/appmeta`. The tips' button
  pictures are small bitmaps in `src/buttons.ts`.
  It needs Pillow and the firmware's `seq2anim.py` encoder; `--icons` draws the icons alone, with Pillow only.
- `tools/make_sounds.py`: every sound in `src/sounds`, computed as plucked notes in plain Python.
- `tools/make_widths.py`: `src/widths.ts`, the fonts' letter widths, from busy-lib's font maps.

Letter widths are measured from the BUSY Bar's built-in fonts (SIL Open Font License 1.1, based on Ark Pixel Font,
© 2021 TakWolf, © 2024-2026 Flipper FZCO).

## Privacy

Reading Log works offline, needs no account and sends nothing anywhere. The names and minutes stay on the BUSY Bar.

## Support

Questions, bugs and ideas are welcome: open an issue in this repository on GitHub.

## Licence

MIT.
