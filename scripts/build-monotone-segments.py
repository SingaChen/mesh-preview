#!/usr/bin/env python3
"""Cut unitW=2 isolines into height-monotone segments.

Does not label FULL/SHORT types and does not order from the left seam.
A turn is an interior height extremum with prominence >= 0.02.
Closed rings are only geometric or parametric loops, opened at the global
height minimum. Already monotone polylines are kept and oriented ascending.
"""

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "experiments" / "bunny-exp-open-boundary-stripes"
PROM = 0.02
CLOSURE = 1e-4


def prominence(h, index, kind):
    peak = h[index]
    higher = (lambda value: value > peak) if kind == "max" else (lambda value: value < peak)
    worse = (lambda value, base: min(value, base)) if kind == "max" else (lambda value, base: max(value, base))
    left = index
    while left > 0 and not higher(h[left - 1]):
        left -= 1
    left_base = peak
    left_start = left if left > 0 and higher(h[left - 1]) else 0
    for k in range(left_start, index + 1):
        left_base = worse(h[k], left_base)
    right = index
    while right + 1 < len(h) and not higher(h[right + 1]):
        right += 1
    right_base = peak
    right_end = right if right + 1 < len(h) and higher(h[right + 1]) else len(h) - 1
    for k in range(index, right_end + 1):
        right_base = worse(h[k], right_base)
    base = max(left_base, right_base) if kind == "max" else min(left_base, right_base)
    return peak - base if kind == "max" else base - peak


def extrema(h):
    out = []
    n = len(h)
    i = 1
    while i < n - 1:
        j = i
        while j + 1 < n - 1 and h[j + 1] == h[i]:
            j += 1
        right = j + 1
        if right >= n:
            break
        value = h[i]
        mid = i + (j - i) // 2
        if value > h[i - 1] and value > h[right]:
            out.append((mid, "max"))
        elif value < h[i - 1] and value < h[right]:
            out.append((mid, "min"))
        i = j + 1
    return out


def marks(h):
    return [(index, kind, prominence(h, index, kind)) for index, kind in extrema(h) if prominence(h, index, kind) >= PROM]


def load_chains():
    samples = []
    cons = set()
    count = 0
    for line in (SRC / "cut_iteration_0_isolines.txt").read_text().splitlines():
        if line.startswith("v "):
            parts = line.split()
            samples.append((tuple(float(x) for x in parts[1:4]), " ".join(parts[1:4])))
            count += 1
        elif line.startswith("l "):
            ids = [int(tok.split("/")[0]) - 1 for tok in line.split()[1:]]
            for a, b in zip(ids, ids[1:]):
                if abs(a - b) == 1:
                    cons.add(min(a, b))
    chains = []
    i = 0
    while i < count:
        j = i
        while j in cons:
            j += 1
        chains.append(list(range(i, j + 1)))
        i = j + 1
    return samples, chains


def dist(a, b):
    return math.dist(a, b)


def orient(seq):
    if len(seq) >= 2 and seq[-1]["h"] < seq[0]["h"]:
        return list(reversed(seq))
    return seq


def main():
    samples, chains = load_chains()
    lines = json.loads((SRC / "cut_iteration_0_turns.json").read_text())["lines"]
    if len(chains) != len(lines):
        raise SystemExit(f"chains {len(chains)} != height lines {len(lines)}")

    before = {"monotone": 0, "turn": 0, "ring": 0, "nearly": 0}
    cuts = 0
    opened = 0
    discarded = 0
    segments = []
    texts = ["# height-monotone pieces cut from unitW=2 isolines. prominence 0.02. not a column order."]

    def emit(seq, source, closed_source):
        seq = orient(seq)
        h = [item["h"] for item in seq]
        if marks(h):
            segments.append({"sourceLine": source, "type": "unclassified", "nVerts": len(seq), "samples": [item["sample"] for item in seq], "closedSource": closed_source})
        else:
            segments.append({"sourceLine": source, "type": "monotone", "nVerts": len(seq), "samples": [item["sample"] for item in seq], "closedSource": closed_source})
        for item in seq:
            texts.append(f"v {item['text']}")
        start = 1
        # vertex numbers are local to this chain; the file uses global indices.
        # Caller fills edges after knowing the global start. Store and patch below.

    # rewrite emit to collect point texts then write with global indices
    chunks = []

    def recut(seq, source, closed_source, depth=0):
        nonlocal cuts, discarded
        if len(seq) < 2 or dist(seq[0]["p"], seq[-1]["p"]) <= 1e-12:
            discarded += 1
            return
        seq = orient(seq)
        found = marks([item["h"] for item in seq])
        if not found:
            chunks.append((seq, source, closed_source))
            return
        if depth > 8:
            chunks.append((seq, source, closed_source))
            return
        cuts += len(found)
        bounds = [0] + sorted(index for index, _, _ in found) + [len(seq) - 1]
        for a, b in zip(bounds, bounds[1:]):
            if b <= a:
                discarded += 1
                continue
            recut(seq[a : b + 1], source, closed_source, depth + 1)

    coverage = []
    for ci, idxs in enumerate(chains):
        h = lines[ci]["h"]
        s = lines[ci]["s"]
        seq = [{"sample": t, "h": h[t], "s": s[t], "p": samples[idxs[t]][0], "text": samples[idxs[t]][1]} for t in range(len(idxs))]
        closed = dist(seq[0]["p"], seq[-1]["p"]) <= CLOSURE and len(seq) > 3
        found = marks([item["h"] for item in seq])
        if closed:
            before["ring"] += 1
            opened += 1
            minimum = min(item["h"] for item in seq)
            cand = [t for t, item in enumerate(seq) if item["h"] == minimum]
            i0 = min(cand, key=lambda t: (seq[t]["s"], t))
            opened_seq = seq[i0:] + seq[: i0 + 1]
            if len(opened_seq) > 2 and opened_seq[1]["h"] < opened_seq[0]["h"]:
                opened_seq = [opened_seq[0]] + list(reversed(opened_seq[1:]))
            before_n = len(chunks)
            recut(opened_seq, ci, True)
            coverage.append((ci, len(seq), chunks[before_n:]))
        else:
            if len(found) == 2:
                before["nearly"] += 1
            elif len(found) >= 1:
                before["turn"] += 1
            else:
                before["monotone"] += 1
            before_n = len(chunks)
            recut(seq, ci, False)
            coverage.append((ci, len(seq), chunks[before_n:]))

    vertex = 0
    out_segments = []
    for seq, source, closed_source in chunks:
        h = [item["h"] for item in seq]
        kind = "unclassified" if marks(h) else "monotone"
        start = vertex + 1
        for item in seq:
            texts.append(f"v {item['text']}")
            vertex += 1
        for i in range(len(seq) - 1):
            texts.append(f"l {start + i} {start + i + 1}")
        out_segments.append({
            "sourceLine": source,
            "type": kind,
            "nVerts": len(seq),
            "samples": [item["sample"] for item in seq],
            "hStart": h[0],
            "hEnd": h[-1],
            "closedSource": closed_source,
        })

    # coverage: every original sample index appears at least once
    for ci, nverts, pieces in coverage:
        seen = set()
        for seq, _, _ in pieces:
            for item in seq:
                seen.add(item["sample"])
        if seen != set(range(nverts)):
            raise SystemExit(f"line {ci} samples not fully accounted for: missing {sorted(set(range(nverts)) - seen)[:8]}")

    monotone = sum(1 for seg in out_segments if seg["type"] == "monotone")
    unclassified = sum(1 for seg in out_segments if seg["type"] == "unclassified")
    if unclassified:
        raise SystemExit(f"unclassified {unclassified}")
    payload = {
        "prominence": PROM,
        "closureDistance": CLOSURE,
        "before": {"lines": len(chains), **before},
        "cuts": cuts,
        "ringsOpened": opened,
        "discarded": discarded,
        "after": {"segments": len(out_segments), "monotone": monotone, "unclassified": unclassified},
        "assert": "monotone_set intersect has_reverse = empty",
        "segments": out_segments,
    }
    (SRC / "monotone_segments.txt").write_text("\n".join(texts) + "\n")
    (SRC / "monotone_segments.json").write_text(json.dumps(payload) + "\n")
    print(json.dumps({"before": payload["before"], "cuts": cuts, "ringsOpened": opened, "discarded": discarded, "after": payload["after"]}, indent=2))


if __name__ == "__main__":
    main()
