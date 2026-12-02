#!/usr/bin/env python3
"""
Makes Reading Log's sounds: every .snd under src/sounds.

    python3 tools/make_sounds.py

A .snd file is plain samples with no header: 16-bit little-endian, one channel, 44100 a second. The sounds are
plucked notes computed outright: open and close (a clock started or stopped, up and down), land (a book on the
stack, a soft wooden knock), goal (a rising arpeggio and a chord), done (a book finished, two chimes), nope (a
control with nothing to do), edge (a turn past the end of a number being fixed, a soft low note).
"""

import math
import struct
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src/sounds"


def pluck(hz, seconds, volume=0.55, decay=5.0):
    count = int(RATE * seconds)
    attack = int(RATE * 0.003)
    out = []
    for i in range(count):
        env = min(1.0, i / attack) * math.exp(-decay * i / count) * min(1.0, (count - i) / (RATE * 0.01))
        wave = math.sin(2 * math.pi * hz * i / RATE) + 0.3 * math.sin(4 * math.pi * hz * i / RATE) + 0.12 * math.sin(6 * math.pi * hz * i / RATE)
        out.append(volume * env * wave / 1.42)
    return out


def knock(seconds=0.14, volume=0.6):
    count = int(RATE * seconds)
    out = []
    for i in range(count):
        env = math.exp(-28 * i / RATE * 10 / 2.8)
        hz = 180 - 60 * i / count
        out.append(volume * env * (math.sin(2 * math.pi * hz * i / RATE) + 0.4 * math.sin(2 * math.pi * 2.3 * hz * i / RATE)) / 1.4)
    return out


def at(parts):
    length = max(int(RATE * start) + len(s) for start, s in parts)
    out = [0.0] * length
    for start, s in parts:
        o = int(RATE * start)
        for i, v in enumerate(s):
            out[o + i] += v
    return out


SOUNDS = {
    "open": at([(0, pluck(587.3, 0.18)), (0.12, pluck(880.0, 0.24))]),
    "close": at([(0, pluck(880.0, 0.18)), (0.12, pluck(587.3, 0.24))]),
    "land": knock(),
    "goal": at([(0, pluck(523.3, 0.3)), (0.13, pluck(659.3, 0.3)), (0.26, pluck(784.0, 0.3)), (0.39, pluck(1046.5, 0.5)),
                (0.62, pluck(523.3, 1.0, 0.3, 3)), (0.62, pluck(659.3, 1.0, 0.3, 3)), (0.62, pluck(784.0, 1.0, 0.3, 3)), (0.62, pluck(1046.5, 1.08, 0.3, 3))]),
    "done": at([(0, pluck(784.0, 0.5, 0.5, 4)), (0.2, pluck(1046.5, 0.7, 0.5, 4))]),
    # A refusal is a cue (house range -16 to -11 dBFS, the loudest 100 ms): about -15, between open/close and done.
    # land stays soft (about -23): a background knock under the stack's animation, up to five in a row after close.
    "nope": pluck(196.0, 0.22, 0.85, 6),
    # The end of a number being fixed: soft (house range -24 to -17), near land, and lower and shorter than nope, so a
    # turn past the end does not sound like a refusal.
    "edge": pluck(147.0, 0.12, 0.62, 7),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, samples in SOUNDS.items():
        peak = max(1.0, max(abs(v) for v in samples))
        data = b"".join(struct.pack("<h", int(v / peak * 32767)) for v in samples)
        (OUT / f"{name}.snd").write_bytes(data)
        print(f"  src/sounds/{name}.snd: {len(samples) / RATE * 1000:.0f} ms")


if __name__ == "__main__":
    main()
