#!/usr/bin/env python3
"""Cut unitW=2 isolines into height-monotone segments.

Prominence threshold is 0.02. Cuts follow the locked rule:
- one extremum (转弯) is cut once, into two pieces
- two extrema (将近成环) are both cut, into three pieces
- a topological ring (成环) opens at the global height minimum, then every
  remaining extremum on the opened path is cut
- an already monotone line is kept and oriented low to high

Each endpoint created by a cut or a ring opening is then walked back along
the polyline by 0.4*unitH. unitH is this sheet's stripe spacing (2), the
same spacing the height field uses. The distance is polyline length
(point to point). On this sheet that length is the stored arc parameter s.
It is not mesh Y. Original open ends are not shortened.
"""

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "experiments" / "bunny-exp-open-boundary-stripes"
PROM = 0.02
CLOSURE = 1e-4
UNIT_H = 2.0
RETRACT = 0.4 * UNIT_H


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


def dist(a, b):
    return math.dist(a, b)


def orient(seq):
    if len(seq) >= 2 and seq[-1]["h"] < seq[0]["h"]:
        return list(reversed(seq))
    return list(seq)


def cumulative(seq):
    arc = [0.0]
    for left, right in zip(seq, seq[1:]):
        arc.append(arc[-1] + dist(left["p"], right["p"]))
    return arc


def arc_of(seq, arc, item):
    for i, src in enumerate(seq):
        if dist(src["p"], item["p"]) <= 1e-7 and abs(src["h"] - item["h"]) <= 1e-8:
            return arc[i]
    for i in range(1, len(seq)):
        span = arc[i] - arc[i - 1]
        if span <= 1e-12:
            continue
        delta = [seq[i]["p"][k] - seq[i - 1]["p"][k] for k in range(3)]
        offset = [item["p"][k] - seq[i - 1]["p"][k] for k in range(3)]
        denom = sum(value * value for value in delta)
        if denom <= 1e-18:
            continue
        u = sum(a * b for a, b in zip(offset, delta)) / denom
        if u < -1e-4 or u > 1 + 1e-4:
            continue
        u = min(1.0, max(0.0, u))
        recon = tuple(seq[i - 1]["p"][k] + delta[k] * u for k in range(3))
        if dist(recon, item["p"]) <= 1e-5:
            return arc[i - 1] + u * span
    return None


def mix_point(a, b, u):
    point = tuple(a["p"][k] + (b["p"][k] - a["p"][k]) * u for k in range(3))
    return {
        "sample": None,
        "h": a["h"] + (b["h"] - a["h"]) * u,
        "s": a["s"] + (b["s"] - a["s"]) * u,
        "p": point,
        "text": " ".join(f"{value:.8g}" for value in point),
        "cutTip": True,
        "originEnd": False,
    }


def point_at(seq, arc, target):
    if target <= arc[0] + 1e-12:
        return dict(seq[0])
    if target >= arc[-1] - 1e-12:
        return dict(seq[-1])
    for i in range(1, len(seq)):
        if arc[i - 1] - 1e-12 <= target <= arc[i] + 1e-12:
            span = arc[i] - arc[i - 1]
            u = 0.0 if span <= 1e-12 else (target - arc[i - 1]) / span
            if u <= 1e-8:
                return dict(seq[i - 1])
            if u >= 1 - 1e-8:
                return dict(seq[i])
            return mix_point(seq[i - 1], seq[i], u)
    return dict(seq[-1])


def clip(seq, retract_start, retract_end):
    arc = cumulative(seq)
    total = arc[-1]
    start = RETRACT if retract_start else 0.0
    end = total - (RETRACT if retract_end else 0.0)
    if end - start <= 1e-8:
        return None
    kept = [point_at(seq, arc, start)]
    for i, item in enumerate(seq):
        if start + 1e-8 < arc[i] < end - 1e-8:
            if dist(kept[-1]["p"], item["p"]) > 1e-8:
                kept.append(dict(item))
    end_point = point_at(seq, arc, end)
    if dist(kept[-1]["p"], end_point["p"]) > 1e-8:
        kept.append(end_point)
    if len(kept) < 2 or dist(kept[0]["p"], kept[-1]["p"]) <= 1e-8:
        return None
    return kept


def split_all(seq):
    """Cut every current prominence extremum. Returns pieces and the cut count."""
    found = marks([item["h"] for item in seq])
    if not found:
        return [seq], 0
    indices = sorted(index for index, _, _ in found)
    bounds = [0] + indices + [len(seq) - 1]
    pieces = []
    for start, end in zip(bounds, bounds[1:]):
        if end <= start:
            continue
        piece = [dict(item) for item in seq[start : end + 1]]
        if start != 0:
            piece[0]["cutTip"] = True
            piece[0]["originEnd"] = False
        if end != len(seq) - 1:
            piece[-1]["cutTip"] = True
            piece[-1]["originEnd"] = False
        pieces.append(piece)
    return pieces, len(indices)


def finish_piece(seq):
    """Return (pieces, extra_cuts, discarded)."""
    seq = orient(seq)
    if len(seq) < 2 or dist(seq[0]["p"], seq[-1]["p"]) <= 1e-8:
        return [], 0, 1
    found = marks([item["h"] for item in seq])
    if found:
        pieces, extra = split_all(seq)
        done = []
        discarded = 0
        for piece in pieces:
            sub, more, dropped = finish_piece(piece)
            done.extend(sub)
            extra += more
            discarded += dropped
        return done, extra, discarded
    start_cut = bool(seq[0].get("cutTip"))
    end_cut = bool(seq[-1].get("cutTip"))
    retracted = clip(seq, start_cut, end_cut)
    if retracted is None:
        return [], 0, 1
    arc = cumulative(seq)
    for is_cut, target, got in (
        (start_cut, RETRACT if start_cut else 0.0, retracted[0]),
        (end_cut, arc[-1] - (RETRACT if end_cut else 0.0), retracted[-1]),
    ):
        if not is_cut:
            if dist(got["p"], point_at(seq, arc, target)["p"]) > 1e-6:
                raise SystemExit("an original open end moved")
            continue
        where = arc_of(seq, arc, got)
        if where is None:
            raise SystemExit("cut tip is not on the polyline")
        moved = abs(where - (0.0 if got is retracted[0] else arc[-1]))
        if abs(moved - RETRACT) > 1e-4:
            raise SystemExit(f"cut tip moved {moved}, expected {RETRACT}")
    kind = "unclassified" if marks([item["h"] for item in retracted]) else "monotone"
    return [{"seq": retracted, "type": kind}], 0, 0


def process(seq, closed):
    """Return (pieces, cuts, opened, kind, n_extrema, discarded)."""
    found = marks([item["h"] for item in seq])
    if closed:
        kind = "ring"
    elif len(found) > 2:
        kind = "multi"
    elif len(found) == 2:
        kind = "nearly"
    elif len(found) == 1:
        kind = "turn"
    else:
        kind = "monotone"
    opened = 0
    if closed:
        opened = 1
        minimum = min(item["h"] for item in seq)
        cand = [i for i, item in enumerate(seq) if item["h"] == minimum]
        i0 = min(cand, key=lambda i: (seq[i]["s"], i))
        seq = seq[i0:] + seq[: i0 + 1]
        if len(seq) > 2 and seq[1]["h"] < seq[0]["h"]:
            seq = [seq[0]] + list(reversed(seq[1:]))
        seq[0]["cutTip"] = True
        seq[0]["originEnd"] = False
        seq[-1]["cutTip"] = True
        seq[-1]["originEnd"] = False
        found = marks([item["h"] for item in seq])
    pieces, cuts = split_all(seq) if found else ([seq], 0)
    if kind == "nearly" and cuts != len(found):
        raise SystemExit("nearly-ring was under-cut")
    if kind == "multi" and cuts != len(found):
        raise SystemExit("open line with several extrema was under-cut")
    if kind == "turn" and cuts != 1:
        raise SystemExit("turn was not cut once")
    if closed and cuts != len(found):
        raise SystemExit("ring extrema were under-cut")
    finished = []
    discarded = 0
    for piece in pieces:
        sub, extra, dropped = finish_piece(piece)
        finished.extend(sub)
        cuts += extra
        discarded += dropped
    return finished, cuts, opened, kind, len(found), discarded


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


def point_seq(h, s, pts, texts=None):
    seq = []
    for i, value in enumerate(h):
        text = texts[i] if texts else " ".join(f"{v:.8g}" for v in pts[i])
        seq.append({
            "sample": i,
            "h": value,
            "s": s[i],
            "p": tuple(pts[i]),
            "text": text,
            "cutTip": False,
            "originEnd": i == 0 or i == len(h) - 1,
        })
    return seq


def self_test():
    def run(h, closed=False, step=5.0):
        s = [i * step for i in range(len(h))]
        pts = [(i * step, value * 10.0, 0.0) for i, value in enumerate(h)]
        if closed:
            pts[-1] = pts[0]
        seq = point_seq(h, s, pts)
        pieces, cuts, opened, kind, n_ext, _dropped = process(seq, closed)
        return pieces, cuts, opened, kind, n_ext

    pieces, cuts, opened, kind, n_ext = run([0.0, 0.2, 0.5, 0.8, 1.0])
    assert kind == "monotone" and cuts == 0 and opened == 0 and len(pieces) == 1, (kind, cuts, pieces)
    assert pieces[0]["seq"][0]["sample"] == 0 and pieces[0]["seq"][-1]["sample"] == 4
    pieces, cuts, opened, kind, n_ext = run([0.0, 0.3, 0.8, 0.3, 0.0])
    assert kind == "turn" and n_ext == 1 and cuts == 1 and len(pieces) == 2, (kind, n_ext, cuts, len(pieces))
    ends = {item["sample"] for piece in pieces for item in piece["seq"]}
    assert 0 in ends and 4 in ends
    for piece in pieces:
        tip = piece["seq"][-1]
        assert tip["sample"] is None
        assert abs(dist(tip["p"], (10.0, 8.0, 0.0)) - RETRACT) < 1e-4
    pieces, cuts, opened, kind, n_ext = run([0.0, 0.6, 0.2, 0.5])
    assert kind == "nearly" and n_ext == 2 and cuts == 2 and len(pieces) == 3, (kind, n_ext, cuts, len(pieces))
    ring_h = [0.2, 0.5, 0.9, 0.4, 0.05, 0.2]
    pieces, cuts, opened, kind, n_ext = run(ring_h, closed=True)
    assert kind == "ring" and opened == 1 and cuts == n_ext and cuts >= 1 and len(pieces) == cuts + 1, (kind, opened, cuts, n_ext, len(pieces))
    for piece in pieces:
        hh = [item["h"] for item in piece["seq"]]
        assert not marks(hh), hh
        assert hh[-1] + 1e-9 >= hh[0]


def build():
    samples, chains = load_chains()
    lines = json.loads((SRC / "cut_iteration_0_turns.json").read_text())["lines"]
    if len(chains) != len(lines):
        raise SystemExit(f"chains {len(chains)} != height lines {len(lines)}")
    before = {"monotone": 0, "turn": 0, "ring": 0, "nearly": 0}
    per_type = {
        "monotone": {"lines": 0, "cuts": 0, "pieces": 0},
        "turn": {"lines": 0, "cuts": 0, "pieces": 0},
        "nearly": {"lines": 0, "cuts": 0, "pieces": 0},
        "ring": {"lines": 0, "opened": 0, "cuts": 0, "pieces": 0},
    }
    discarded = 0
    out_segments = []
    texts = [
        "# height-monotone pieces. prominence 0.02.",
        f"# cut tips retracted by {RETRACT} arc-length units = 0.4*unitH, unitH={UNIT_H}. not mesh Y.",
    ]
    for ci, idxs in enumerate(chains):
        line = lines[ci]
        seq = []
        for local, index in enumerate(idxs):
            point, text = samples[index]
            seq.append({
                "sample": local,
                "h": line["h"][local],
                "s": line["s"][local],
                "p": point,
                "text": text,
                "cutTip": False,
                "originEnd": local == 0 or local == len(idxs) - 1,
            })
        closed = dist(seq[0]["p"], seq[-1]["p"]) <= CLOSURE and len(seq) > 3
        pieces, cuts, opened, kind, n_ext, dropped = process(seq, closed)
        before[kind] = before.get(kind, 0) + 1
        if kind == "nearly" and cuts != n_ext:
            raise SystemExit(f"line {ci} nearly-ring cuts {cuts} extrema {n_ext}")
        if kind == "multi" and cuts != n_ext:
            raise SystemExit(f"line {ci} cuts {cuts} extrema {n_ext}")
        if kind == "turn" and cuts != 1:
            raise SystemExit(f"line {ci} turn cuts {cuts}")
        if kind == "ring" and cuts != n_ext:
            raise SystemExit(f"line {ci} ring cuts {cuts} extrema {n_ext}")
        discarded += dropped
        produced = len(pieces)
        per_type.setdefault(kind, {"lines": 0, "cuts": 0, "pieces": 0, "opened": 0})
        per_type[kind]["lines"] += 1
        per_type[kind]["cuts"] += cuts
        if kind == "ring":
            per_type[kind]["opened"] += opened
        per_type[kind]["pieces"] += produced
        out_segments.extend((ci, piece) for piece in pieces)

    vertex = 0
    payload_segments = []
    unclassified = 0
    for source, piece in out_segments:
        seq = piece["seq"]
        hh = [item["h"] for item in seq]
        if piece["type"] != "monotone" or marks(hh) or hh[-1] + 1e-9 < hh[0]:
            unclassified += 1
            piece["type"] = "unclassified"
        start = vertex + 1
        for item in seq:
            texts.append(f"v {item['text']}")
            vertex += 1
        for i in range(len(seq) - 1):
            texts.append(f"l {start + i} {start + i + 1}")
        payload_segments.append({
            "sourceLine": source,
            "type": piece["type"],
            "nVerts": len(seq),
            "h": hh,
            "hStart": hh[0],
            "hEnd": hh[-1],
        })
    monotone = sum(1 for seg in payload_segments if seg["type"] == "monotone")
    if unclassified:
        raise SystemExit(f"unclassified {unclassified}")
    payload = {
        "prominence": PROM,
        "closureDistance": CLOSURE,
        "unitH": UNIT_H,
        "retract": RETRACT,
        "retractMeasure": "isoline arc length s; 0.4*unitH with unitH = unitW = 2; not mesh Y",
        "before": {"lines": len(chains), **before},
        "perType": per_type,
        "cuts": sum(item["cuts"] for item in per_type.values()),
        "ringsOpened": per_type["ring"]["opened"],
        "discarded": discarded,
        "after": {"segments": len(payload_segments), "monotone": monotone, "unclassified": unclassified},
        "assert": "monotone_set intersect has_reverse = empty",
        "segments": payload_segments,
    }
    (SRC / "monotone_segments.txt").write_text("\n".join(texts) + "\n")
    (SRC / "monotone_segments.json").write_text(json.dumps(payload) + "\n")
    print(json.dumps({k: payload[k] for k in ("before", "perType", "cuts", "ringsOpened", "discarded", "after")}, indent=2))


if __name__ == "__main__":
    self_test()
    if "--check" in sys.argv:
        print("synthetic cuts ok")
    else:
        build()
