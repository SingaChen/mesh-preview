#!/usr/bin/env python3
"""Optimize endpoints of the unitW=2 height-monotone columns.

unitH on this sheet is the stripe spacing, 2. Pipeline, in order:
1. Orient every column along harmonic height, low tip then high tip.
2. Concatenate two columns into one longer column when the high tip of one
   meets the low tip of the other. This is end-to-end, not side-by-side.
3. If a low tip is within 1*unitH of the lower boundary, extend it to the
   nearest point on that boundary. A high tip may only extend to the upper
   boundary. Skip the extension when that boundary point lies within
   0.5*unitW of a side slit (left or right). The two rims are never crossed.
4. If an endpoint is within 0.5*unitH of another column, walk it back along
   its own column until that distance is 0.5*unitH. Stop earlier when the
   walk would reverse height or eat the column.
5. Delete a column whose tips cannot reach that clearance because the whole
   column stays closer than 0.5*unitH to a neighbor.
6. Smooth the remaining polyline with a short Laplacian. Endpoints stay put.
   Samples within 1.5 of a stripe singularity are smoothed harder. Height
   samples are not moved, so a monotone column stays monotone.

Discard a piece only when it has no length left, or when it is the
alongside-neighbor case above. Every kept column must stay height-monotone
at prominence 0.02.
"""

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "experiments" / "bunny-exp-open-boundary-stripes"
UNIT_H = 2.0
UNIT_W = 2.0
JOIN_TOL = 0.5 * UNIT_H
ALIGN = 0.9
EDGE_TOL = 1.0 * UNIT_H
SIDE_TOL = 0.5 * UNIT_W
CLEAR = 0.5 * UNIT_H
SMOOTH_ITERS = 3
SMOOTH_LAMBDA = 0.35
SMOOTH_LAMBDA_SING = 0.85
SING_RADIUS = 1.5
PROM = 0.02
EPS = 1e-4
MIN_KEEP = 1e-3


def dist(a, b):
    return math.dist(a, b)


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def unit(v):
    length = math.sqrt(dot(v, v))
    if length <= 1e-12:
        return None
    return mul(v, 1.0 / length)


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
    return [index for index, kind in extrema(h) if prominence(h, index, kind) >= PROM]


def monotone(h):
    return len(h) >= 2 and h[-1] + 1e-9 >= h[0] and not marks(h)


def arc_of(pts):
    arc = [0.0]
    for left, right in zip(pts, pts[1:]):
        arc.append(arc[-1] + dist(left, right))
    return arc


def length_of(col):
    return arc_of(col["p"])[-1]


def point_at(col, target):
    pts, hs, texts = col["p"], col["h"], col["text"]
    arc = arc_of(pts)
    if target <= 1e-12:
        return pts[0], hs[0], texts[0], 0
    if target >= arc[-1] - 1e-12:
        return pts[-1], hs[-1], texts[-1], len(pts) - 1
    for i in range(1, len(pts)):
        if arc[i] + 1e-12 >= target:
            span = arc[i] - arc[i - 1]
            u = 0.0 if span <= 1e-12 else (target - arc[i - 1]) / span
            u = min(1.0, max(0.0, u))
            if u <= 1e-8:
                return pts[i - 1], hs[i - 1], texts[i - 1], i - 1
            if u >= 1 - 1e-8:
                return pts[i], hs[i], texts[i], i
            point = tuple(pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * u for k in range(3))
            height = hs[i - 1] + (hs[i] - hs[i - 1]) * u
            text = " ".join(f"{value:.8g}" for value in point)
            return point, height, text, i
    return pts[-1], hs[-1], texts[-1], len(pts) - 1


def trim(col, low, high):
    total = length_of(col)
    if low < 0 or high < 0 or low + high > total - MIN_KEEP:
        return None
    arc = arc_of(col["p"])
    stop = total - high
    start, sh, st, _ = point_at(col, low)
    end, eh, et, _ = point_at(col, stop)
    pts = [start]
    hs = [sh]
    texts = [st]
    for i, (point, height, text, at) in enumerate(zip(col["p"], col["h"], col["text"], arc)):
        if at <= low + 1e-7 or at >= stop - 1e-7:
            continue
        if dist(pts[-1], point) <= 1e-8:
            continue
        pts.append(point)
        hs.append(height)
        texts.append(text)
    if dist(pts[-1], end) > 1e-8:
        pts.append(end)
        hs.append(eh)
        texts.append(et)
    if len(pts) < 2 or dist(pts[0], pts[-1]) <= EPS or length_of({"p": pts}) <= EPS:
        return None
    return {**col, "p": pts, "h": hs, "text": texts}


def seg_query(point, a, b):
    ab = sub(b, a)
    ap = sub(point, a)
    denom = dot(ab, ab)
    u = 0.0 if denom <= 1e-18 else max(0.0, min(1.0, dot(ap, ab) / denom))
    closest = add(a, mul(ab, u))
    return dist(point, closest), closest


def poly_query(point, poly):
    best = 1e300
    where = poly[0]
    if len(poly) == 1:
        return dist(point, poly[0]), poly[0]
    for a, b in zip(poly, poly[1:]):
        gap, closest = seg_query(point, a, b)
        if gap < best:
            best = gap
            where = closest
    return best, where


def clearance(point, cols, skip):
    best = 1e300
    for j, other in enumerate(cols):
        if j == skip:
            continue
        gap, _ = poly_query(point, other["p"])
        if gap < best:
            best = gap
    return best


def outward(col, end, look=1.0):
    total = length_of(col)
    look = min(look, total)
    if look <= 1e-8:
        return None
    if end == "high":
        origin, _, _, _ = point_at(col, total - look)
        return unit(sub(col["p"][-1], origin))
    origin, _, _, _ = point_at(col, look)
    return unit(sub(origin, col["p"][0]))


def can_join(a, b):
    if length_of(a) <= EPS or length_of(b) <= EPS:
        return False
    gap_vec = sub(b["p"][0], a["p"][-1])
    gap = math.sqrt(dot(gap_vec, gap_vec))
    if gap > JOIN_TOL or gap <= 1e-8:
        # Zero gap is still a join; a negative test is unnecessary. Touching tips
        # are concatenated below. Reject only a gap that is not a meeting.
        if gap > JOIN_TOL:
            return False
    direction = unit(gap_vec) if gap > 1e-8 else outward(a, "high")
    a_out = outward(a, "high")
    b_forward = outward(b, "low")
    if direction is None or a_out is None or b_forward is None:
        return False
    if dot(a_out, direction) < ALIGN or dot(b_forward, direction) < ALIGN or dot(a_out, b_forward) < ALIGN:
        return False
    if b["h"][0] + 1e-8 < a["h"][-1]:
        return False
    merged = a["h"] + b["h"]
    return monotone(merged)


def column_tags(col):
    return set(col.get("tags") or ())


def tag(col, name):
    return {**col, "tags": column_tags(col) | {name}}


def concat(a, b):
    if dist(a["p"][-1], b["p"][0]) <= 1e-7:
        pts = a["p"] + b["p"][1:]
        hs = a["h"] + b["h"][1:]
        texts = a["text"] + b["text"][1:]
    else:
        pts = a["p"] + b["p"]
        hs = a["h"] + b["h"]
        texts = a["text"] + b["text"]
    return {
        "p": pts,
        "h": hs,
        "text": texts,
        "sources": a["sources"] + b["sources"],
        "id": a["id"],
        "tags": column_tags(a) | column_tags(b) | {"joined"},
    }


PRIORITY = ("joined", "edge", "retract", "unchanged")


def primary_type(col):
    tags = column_tags(col)
    for name in PRIORITY:
        if name in tags:
            return name
    return "unchanged"


def orient(col):
    if len(col["h"]) >= 2 and col["h"][-1] < col["h"][0]:
        return {
            **col,
            "p": list(reversed(col["p"])),
            "h": list(reversed(col["h"])),
            "text": list(reversed(col["text"])),
        }
    return col


def search_retreat(col, end, cols, skip):
    """Smallest inward arc that reaches CLEAR. If the target is never reached,
    stop where clearance stops improving, including the far end of the column."""
    total = length_of(col)
    if total <= EPS:
        return 0.0, clearance(col["p"][0], cols, skip), "none"

    def tip_at(t):
        if end == "low":
            point, _, _, _ = point_at(col, t)
        else:
            point, _, _, _ = point_at(col, total - t)
        return point

    start_d = clearance(tip_at(0.0), cols, skip)
    if start_d >= CLEAR - 1e-4:
        return 0.0, start_d, "none"
    step = 0.05
    prev_t = 0.0
    prev_d = start_d
    best_d = start_d
    t = step
    while t < total - MIN_KEEP:
        gap = clearance(tip_at(t), cols, skip)
        if gap >= CLEAR and prev_d < CLEAR:
            lo, hi = prev_t, t
            for _ in range(18):
                mid = 0.5 * (lo + hi)
                if clearance(tip_at(mid), cols, skip) >= CLEAR:
                    hi = mid
                else:
                    lo = mid
            reached = clearance(tip_at(hi), cols, skip)
            return hi, reached, "full"
        if gap > best_d:
            best_d = gap
        prev_t, prev_d = t, gap
        t += step
    # The target was never reached. Shorten to the far end only when that end
    # is the clearest place on the column. An interior peak means the neighbor
    # runs alongside, so the tip stays where it is.
    far_t = max(0.0, total - MIN_KEEP)
    far_d = clearance(tip_at(far_t), cols, skip)
    if far_d >= CLEAR - 1e-4:
        return far_t, far_d, "full"
    if far_d > start_d + 0.02 and far_d + 0.02 >= best_d:
        return far_t, far_d, "partial"
    return 0.0, start_d, "none"


def plan_column(col, cols, skip):
    total = length_of(col)
    low_t, low_d, low_kind = search_retreat(col, "low", cols, skip)
    high_t, high_d, high_kind = search_retreat(col, "high", cols, skip)
    if low_t + high_t > total - MIN_KEEP:
        if low_kind == "full" and high_kind != "full":
            high_t = 0.0
        elif high_kind == "full" and low_kind != "full":
            low_t = 0.0
        elif low_kind == "full" and high_kind == "full":
            scale = (total - MIN_KEEP) / max(low_t + high_t, 1e-8)
            low_t *= scale
            high_t *= scale
        elif low_t > 1e-4 and high_t <= 1e-4:
            low_t = min(low_t, max(0.0, total - MIN_KEEP))
        elif high_t > 1e-4 and low_t <= 1e-4:
            high_t = min(high_t, max(0.0, total - MIN_KEEP))
        else:
            return 0.0, 0.0, "blocked", low_d, high_d
        if low_t + high_t > total - MIN_KEEP:
            return 0.0, 0.0, "blocked", low_d, high_d
    return low_t, high_t, "move" if low_t > 1e-4 or high_t > 1e-4 else "none", low_d, high_d


def extend_tip(col, end, boundary, boundary_h, sides):
    tip = col["p"][0] if end == "low" else col["p"][-1]
    gap, where = poly_query(tip, boundary)
    if gap >= EDGE_TOL or gap <= 1e-5:
        return col, False, "far"
    side_gap = min(poly_query(where, side)[0] for side in sides)
    if side_gap < SIDE_TOL:
        return col, False, "side"
    text = " ".join(f"{value:.8g}" for value in where)
    if end == "low":
        nxt = {
            **col,
            "p": [where] + col["p"],
            "h": [boundary_h] + col["h"],
            "text": [text] + col["text"],
        }
    else:
        nxt = {
            **col,
            "p": col["p"] + [where],
            "h": col["h"] + [boundary_h],
            "text": col["text"] + [text],
        }
    if not monotone(nxt["h"]):
        return col, False, "reverse"
    return nxt, True, "extended"


def smooth_points(pts, hot):
    """Three passes of a 3-point Laplacian. Endpoints are pinned.

    Away from stripe singularities the blend is 0.35 toward the neighbor
    average. Within SING_RADIUS of a singular sample it is 0.85, enough to
    take out the local zigzag without sliding the column onto a neighbor.
    """
    cur = [tuple(p) for p in pts]
    for _ in range(SMOOTH_ITERS):
        nxt = [cur[0]]
        for i in range(1, len(cur) - 1):
            lam = SMOOTH_LAMBDA_SING if hot[i] else SMOOTH_LAMBDA
            avg = tuple(0.5 * (cur[i - 1][k] + cur[i + 1][k]) for k in range(3))
            nxt.append(tuple((1.0 - lam) * cur[i][k] + lam * avg[k] for k in range(3)))
        nxt.append(cur[-1])
        cur = nxt
    return cur


def smooth_column(col, hot_at):
    hot = [False] * len(col["p"])
    for i in range(1, len(col["p"]) - 1):
        hot[i] = hot_at(col["p"][i])
    pts = smooth_points(col["p"], hot)
    texts = list(col["text"])
    for i in range(1, len(pts) - 1):
        texts[i] = " ".join(f"{value:.8g}" for value in pts[i])
    return {**col, "p": pts, "text": texts}


def load_columns():
    verts = []
    edges = []
    for line in (SRC / "monotone_segments.txt").read_text().splitlines():
        if line.startswith("v "):
            parts = line.split()
            verts.append((tuple(float(x) for x in parts[1:4]), " ".join(parts[1:4])))
        elif line.startswith("l "):
            a, b = (int(tok.split("/")[0]) for tok in line.split()[1:3])
            edges.append((a - 1, b - 1))
    chains = []
    i = 0
    while i < len(edges):
        a, b = edges[i]
        chain = [verts[a], verts[b]]
        end = b
        j = i + 1
        while j < len(edges) and edges[j][0] == end:
            chain.append(verts[edges[j][1]])
            end = edges[j][1]
            j += 1
        chains.append(chain)
        i = j
    meta = json.loads((SRC / "monotone_segments.json").read_text())
    if len(chains) != len(meta["segments"]):
        raise SystemExit(f"chains {len(chains)} != segments {len(meta['segments'])}")
    cols = []
    for n, (chain, seg) in enumerate(zip(chains, meta["segments"])):
        if len(chain) != len(seg["h"]):
            raise SystemExit(f"segment {n} vertices {len(chain)} != heights {len(seg['h'])}")
        cols.append(
            {
                "id": n,
                "p": [item[0] for item in chain],
                "text": [item[1] for item in chain],
                "h": list(seg["h"]),
                "sources": [seg["sourceLine"]],
            }
        )
    return cols


def optimize(cols, lower, upper, sides, hot_at=None):
    oriented = 0
    kept = []
    for col in cols:
        col = orient(col)
        if not monotone(col["h"]) or length_of(col) <= EPS:
            continue
        if col["h"][-1] < cols[col["id"]]["h"][-1] - 1e-12 or col["p"][0] != cols[col["id"]]["p"][0]:
            oriented += 1
        kept.append(col)
    cols = kept

    joins = []
    while True:
        best = None
        for i, left in enumerate(cols):
            for j, right in enumerate(cols):
                if i == j or not can_join(left, right):
                    continue
                gap = dist(left["p"][-1], right["p"][0])
                if best is None or gap < best[0]:
                    best = (gap, i, j)
        if best is None:
            break
        gap, i, j = best
        left, right = cols[i], cols[j]
        joins.append(
            {
                "distance": gap,
                "from": list(left["sources"]),
                "to": list(right["sources"]),
                "h": [left["h"][-1], right["h"][0]],
            }
        )
        merged = concat(left, right)
        nxt = []
        for k, col in enumerate(cols):
            if k == i:
                nxt.append(merged)
            elif k == j:
                continue
            else:
                nxt.append(col)
        cols = nxt

    extended = {"lower": 0, "upper": 0}
    side_skips = {"lower": 0, "upper": 0}
    nxt = []
    for col in cols:
        col, did_low, why_low = extend_tip(col, "low", lower, 0.0, sides)
        col, did_high, why_high = extend_tip(col, "high", upper, 1.0, sides)
        extended["lower"] += int(did_low)
        extended["upper"] += int(did_high)
        side_skips["lower"] += int(why_low == "side")
        side_skips["upper"] += int(why_high == "side")
        if did_low or did_high:
            col = tag(col, "edge")
        nxt.append(col)
    cols = nxt

    moved = []
    blocked = []
    skipped = set()
    guard = 0
    while guard < 10000:
        guard += 1
        worst = None
        for i, col in enumerate(cols):
            if i in skipped:
                continue
            for end, point in (("low", col["p"][0]), ("high", col["p"][-1])):
                gap = clearance(point, cols, i)
                if gap < CLEAR - 1e-4 and (worst is None or gap < worst[0]):
                    worst = (gap, i, end)
        if worst is None:
            break
        _, i, _ = worst
        low_t, high_t, kind, low_d, high_d = plan_column(cols[i], cols, i)
        if kind != "move":
            blocked.append({"sources": list(cols[i]["sources"]), "low": low_d, "high": high_d})
            cols[i] = tag(cols[i], "stuck")
            skipped.add(i)
            continue
        before_low = clearance(cols[i]["p"][0], cols, i)
        before_high = clearance(cols[i]["p"][-1], cols, i)
        updated = trim(cols[i], low_t, high_t)
        if updated is None or not monotone(updated["h"]):
            blocked.append({"sources": list(cols[i]["sources"]), "low": before_low, "high": before_high, "degenerate": True})
            cols[i] = tag(cols[i], "stuck")
            skipped.add(i)
            continue
        after_low = clearance(updated["p"][0], [updated if k == i else col for k, col in enumerate(cols)], i)
        after_high = clearance(updated["p"][-1], [updated if k == i else col for k, col in enumerate(cols)], i)
        if low_t > 1e-4:
            moved.append({"end": "low", "sources": list(cols[i]["sources"]), "before": before_low, "after": after_low, "arc": low_t})
        if high_t > 1e-4:
            moved.append({"end": "high", "sources": list(cols[i]["sources"]), "before": before_high, "after": after_high, "arc": high_t})
        if low_t > 1e-4 or high_t > 1e-4:
            updated = tag(updated, "retract")
        cols[i] = updated
        if after_low < CLEAR - 1e-3 or after_high < CLEAR - 1e-3:
            skipped.add(i)
            cols[i] = tag(cols[i], "stuck")
            blocked.append({"sources": list(updated["sources"]), "low": after_low, "high": after_high})

    discarded = 0
    deleted = []
    final = []
    moves = []
    heat = hot_at or (lambda _point: False)
    for col in cols:
        if "stuck" in column_tags(col):
            deleted.append({"sources": list(col["sources"])})
            continue
        if len(col["p"]) < 2 or length_of(col) <= EPS or not monotone(col["h"]):
            discarded += 1
            continue
        smoothed = smooth_column(col, heat)
        if dist(smoothed["p"][0], col["p"][0]) > 1e-8 or dist(smoothed["p"][-1], col["p"][-1]) > 1e-8:
            raise SystemExit("smoothing moved an optimized endpoint")
        if not monotone(smoothed["h"]):
            raise SystemExit(f"smoothing broke monotonicity {col['sources']}")
        for before, after in zip(col["p"][1:-1], smoothed["p"][1:-1]):
            moves.append(dist(before, after))
        final.append(smoothed)
    moves.sort()
    smooth_stats = {
        "method": "3-point Laplacian, endpoints pinned",
        "iterations": SMOOTH_ITERS,
        "lambda": SMOOTH_LAMBDA,
        "lambdaNearSingularity": SMOOTH_LAMBDA_SING,
        "singularityRadius": SING_RADIUS,
        "movedSamples": len(moves),
        "medianMove": moves[len(moves) // 2] if moves else 0.0,
        "p90Move": moves[int(0.9 * (len(moves) - 1))] if moves else 0.0,
        "maxMove": moves[-1] if moves else 0.0,
    }
    return {
        "columns": final,
        "oriented": oriented,
        "joins": joins,
        "extended": extended,
        "sideSkips": side_skips,
        "moved": moved,
        "blocked": blocked,
        "deleted": deleted,
        "discarded": discarded,
        "smooth": smooth_stats,
        "before": len(cols) if False else None,
    }


def column_from(h, pts):
    return {
        "id": 0,
        "p": [tuple(p) for p in pts],
        "h": list(h),
        "text": [" ".join(f"{v:.8g}" for v in p) for p in pts],
        "sources": [0],
    }


def self_test():
    straight = column_from([0.0, 0.2, 0.6], [(0, 0, 0), (0, 2, 0), (0, 6, 0)])
    flipped = orient(column_from([1.0, 0.4, 0.0], [(0, 10, 0), (0, 4, 0), (0, 0, 0)]))
    assert flipped["h"][0] == 0.0 and flipped["h"][-1] == 1.0
    assert flipped["p"][0][1] == 0.0

    upper = column_from([0.63, 0.8, 0.95], [(0, 6.3, 0), (0, 8, 0), (0, 9.5, 0)])
    # Gap of 0.3 along the same line. Heights continue. Tangents agree.
    assert can_join(straight, upper)
    merged = concat(straight, upper)
    assert monotone(merged["h"]) and len(merged["sources"]) == 2

    # Side by side: the high tip is not at the other column's low tip.
    parallel = column_from([0.0, 0.5, 1.0], [(0.4, 0, 0), (0.4, 5, 0), (0.4, 10, 0)])
    assert not can_join(straight, parallel)
    assert not can_join(parallel, straight)

    # A meeting far past half a stripe spacing is not a join.
    far = column_from([0.7, 0.9], [(0, 8, 0), (0, 10, 0)])
    assert dist(straight["p"][-1], far["p"][0]) > JOIN_TOL
    assert not can_join(straight, far)

    lower_edge = [(x, 0.0, 0.0) for x in range(-5, 6)]
    upper_edge = [(x, 10.0, 0.0) for x in range(-5, 6)]
    far_sides = [[(20.0, y, 0.0) for y in range(0, 11)], [(-20.0, y, 0.0) for y in range(0, 11)]]
    low_near = column_from([0.05, 0.4, 0.8], [(0.2, 0.4, 0), (0.2, 4, 0), (0.2, 8, 0)])
    extended, did, why = extend_tip(low_near, "low", lower_edge, 0.0, far_sides)
    assert did and why == "extended" and abs(extended["p"][0][1]) < 1e-8 and extended["h"][0] == 0.0
    untouched, did_high, _why = extend_tip(low_near, "high", upper_edge, 1.0, far_sides)
    assert not did_high and untouched["p"][-1] == low_near["p"][-1]
    # High tip near the lower edge must not jump down onto it.
    short = column_from([0.01, 0.02], [(1, 0.4, 0), (1, 0.9, 0)])
    same, did_wrong, _why = extend_tip(short, "high", lower_edge, 0.0, far_sides)
    assert not did_wrong
    # A rim point within 0.5*unitW of a side slit is not extended.
    side_wall = [[(0.0, y, 0.0) for y in range(0, 6)]]
    corner = column_from([0.04, 0.4], [(0.2, 0.4, 0), (0.2, 4, 0)])
    skipped, did_corner, why_corner = extend_tip(corner, "low", lower_edge, 0.0, side_wall)
    assert not did_corner and why_corner == "side" and skipped["p"][0] == corner["p"][0]
    clear = column_from([0.04, 0.4], [(3.0, 0.4, 0), (3.0, 4, 0)])
    snapped, did_clear, why_clear = extend_tip(clear, "low", lower_edge, 0.0, side_wall)
    assert did_clear and why_clear == "extended" and abs(snapped["p"][0][0] - 3.0) < 1e-6 and abs(snapped["p"][0][1]) < 1e-6

    # A tip 0.3 away from a neighbor walks back until the gap is 0.5*unitH.
    spine = column_from([i / 20 for i in range(21)], [(0, y, 0) for y in range(21)])
    jab = column_from([0.2, 0.5, 0.8], [(0.3, 10, 0), (3, 10, 0), (5, 12, 0)])
    cols = [spine, jab]
    low_t, high_t, kind, _, _ = plan_column(jab, cols, 1)
    assert kind == "move" and low_t > 0.5 and high_t == 0.0, (low_t, high_t, kind)
    trimmed = trim(jab, low_t, high_t)
    gap = clearance(trimmed["p"][0], [spine, trimmed], 1)
    assert abs(gap - CLEAR) < 0.03, gap
    assert monotone(trimmed["h"])

    # A parallel neighbor never reaches the clearance, so neither tip moves.
    beside = column_from([0.0, 0.5, 1.0], [(0.4, 0, 0), (0.4, 5, 0), (0.4, 10, 0)])
    low_t, high_t, kind, _, _ = plan_column(beside, [spine, beside], 1)
    assert kind != "move" and low_t == 0.0 and high_t == 0.0, (low_t, high_t, kind)
    # A short tip that gets clearer all the way to the other end, but never
    # reaches the target, walks as far as a non-degenerate piece allows.
    short_jab = column_from([0.1, 0.2], [(0.6, 0, 0), (0.85, 0.4, 0)])
    low_t, high_t, kind, _, _ = plan_column(short_jab, [spine, short_jab], 1)
    assert kind == "move" and low_t > 0.0 and high_t == 0.0, (low_t, high_t, kind)
    kept = trim(short_jab, low_t, high_t)
    assert kept is not None and monotone(kept["h"]) and length_of(kept) >= MIN_KEEP
    kink = column_from(
        [0.0, 0.25, 0.5, 0.75, 1.0],
        [(0, 0, 0), (1, 1, 0), (2, 0, 0), (3, 1, 0), (4, 0, 0)],
    )
    smoothed = smooth_column(kink, lambda _point: False)
    assert smoothed["p"][0] == kink["p"][0] and smoothed["p"][-1] == kink["p"][-1]
    assert smoothed["h"] == kink["h"] and monotone(smoothed["h"])
    assert smoothed["p"][1][1] < 0.85 and smoothed["p"][3][1] < 0.85
    beside["sources"] = [84]
    twin = column_from([0.0, 0.5, 1.0], [(0.0, 0, 0), (0.0, 5, 0), (0.0, 10, 0)])
    far_lower = [(x, -30.0, 0.0) for x in range(-5, 6)]
    far_upper = [(x, 40.0, 0.0) for x in range(-5, 6)]
    walls = [[(-40.0, y, 0.0) for y in range(-5, 41)], [(40.0, y, 0.0) for y in range(-5, 41)]]
    result = optimize([twin, beside], far_lower, far_upper, walls)
    assert [84] in [item["sources"] for item in result["deleted"]]
    assert all(84 not in col["sources"] for col in result["columns"])
    assert all(monotone(col["h"]) for col in result["columns"])
    print("synthetic endpoint optimization ok")


def load_singular_points():
    turns = json.loads((SRC / "cut_iteration_0_turns.json").read_text())["lines"]
    verts = []
    edges = []
    for line in (SRC / "cut_iteration_0_isolines.txt").read_text().splitlines():
        if line.startswith("v "):
            verts.append(tuple(float(x) for x in line.split()[1:4]))
        elif line.startswith("l "):
            a, b = (int(tok.split("/")[0]) for tok in line.split()[1:3])
            edges.append((a - 1, b - 1))
    chains = []
    i = 0
    while i < len(edges):
        a, b = edges[i]
        chain = [verts[a], verts[b]]
        end = b
        j = i + 1
        while j < len(edges) and edges[j][0] == end:
            chain.append(verts[edges[j][1]])
            end = edges[j][1]
            j += 1
        chains.append(chain)
        i = j
    points = []
    for line, chain in zip(turns, chains):
        for index, flag in enumerate(line["sing"]):
            if flag and index < len(chain):
                points.append(chain[index])
    cell = SING_RADIUS
    grid = {}
    for point in points:
        key = tuple(int(point[k] // cell) for k in range(3))
        grid.setdefault(key, []).append(point)
    limit = SING_RADIUS * SING_RADIUS

    def near(point):
        base = tuple(int(point[k] // cell) for k in range(3))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for other in grid.get((base[0] + dx, base[1] + dy, base[2] + dz), ()):
                        if sum((point[k] - other[k]) ** 2 for k in range(3)) <= limit:
                            return True
        return False

    return near, len(points)


def build():
    cols = load_columns()
    before = len(cols)
    seams = json.loads((SRC / "cut_iteration_0_seams.json").read_text())
    lower = [tuple(p) for p in seams["lower"]]
    upper = [tuple(p) for p in seams["upper"]]
    sides = [[tuple(p) for p in seams["left"]], [tuple(p) for p in seams["right"]]]
    hot_at, singular_samples = load_singular_points()
    result = optimize(cols, lower, upper, sides, hot_at)
    final = result["columns"]
    bad = [col["sources"] for col in final if not monotone(col["h"])]
    if bad:
        raise SystemExit(f"unclassified {bad}")
    texts = [
        "# optimized height-monotone columns. unitH = stripe spacing = 2.",
        "# orient, join end to end, extend to the matching rim, retract crowded tips, delete alongside columns, Laplacian smooth.",
    ]
    payload_segments = []
    vertex = 0
    for col in final:
        start = vertex + 1
        for text in col["text"]:
            texts.append(f"v {text}")
            vertex += 1
        for i in range(len(col["p"]) - 1):
            texts.append(f"l {start + i} {start + i + 1}")
        kind = primary_type(col)
        payload_segments.append(
            {
                "sources": col["sources"],
                "type": kind,
                "tags": sorted(column_tags(col)),
                "nVerts": len(col["p"]),
                "h": col["h"],
                "hStart": col["h"][0],
                "hEnd": col["h"][-1],
            }
        )
    reached = sum(1 for item in result["moved"] if item["after"] + 1e-3 >= CLEAR)
    colors = {name: 0 for name in PRIORITY}
    tag_counts = {name: 0 for name in PRIORITY if name != "unchanged"}
    for seg in payload_segments:
        colors[seg["type"]] += 1
        for name in seg["tags"]:
            tag_counts[name] += 1
    if sum(colors.values()) != len(payload_segments):
        raise SystemExit(f"color counts {colors} != {len(payload_segments)}")
    payload = {
        "unitH": UNIT_H,
        "joinTolerance": JOIN_TOL,
        "joinAlign": ALIGN,
        "unitW": UNIT_W,
        "edgeTolerance": EDGE_TOL,
        "sideClearance": SIDE_TOL,
        "clearance": CLEAR,
        "joinCriteria": (
            "End-to-end only: high tip of one column to low tip of another, "
            "Euclidean gap <= 0.5*unitH, both travel directions align with the gap "
            "(cosine >= 0.9), harmonic height does not drop, and the merged column "
            "stays monotone. Not a side-by-side pairing."
        ),
        "before": {"segments": before},
        "oriented": result["oriented"],
        "joins": len(result["joins"]),
        "joinPairs": result["joins"],
        "edgeExtends": result["extended"],
        "sideSkips": result["sideSkips"],
        "clearanceMoves": len(result["moved"]),
        "clearanceReached": reached,
        "clearanceBlocked": len(result["blocked"]),
        "clearanceDetail": result["moved"],
        "blocked": result["blocked"],
        "deleted": result["deleted"],
        "stuckDeleted": len(result["deleted"]),
        "discarded": result["discarded"],
        "smooth": {**result["smooth"], "singularSamples": singular_samples},
        "colorPriority": list(PRIORITY),
        "colors": colors,
        "tagCounts": tag_counts,
        "colorHex": {
            "joined": "#3DDCFF",
            "edge": "#3DDC97",
            "retract": "#FFB020",
            "unchanged": "#9AA6B2",
        },
        "after": {
            "segments": len(payload_segments),
            "monotone": len(payload_segments),
            "unclassified": 0,
        },
        "assert": "monotone_set intersect has_reverse = empty",
        "segments": payload_segments,
    }
    (SRC / "optimized_columns.txt").write_text("\n".join(texts) + "\n")
    (SRC / "optimized_columns.json").write_text(json.dumps(payload) + "\n")
    summary = {
        key: payload[key]
        for key in (
            "unitH",
            "before",
            "oriented",
            "joins",
            "joinPairs",
            "unitW",
            "edgeTolerance",
            "sideClearance",
            "edgeExtends",
            "sideSkips",
            "clearanceMoves",
            "clearanceReached",
            "clearanceBlocked",
            "stuckDeleted",
            "deleted",
            "discarded",
            "smooth",
            "colors",
            "tagCounts",
            "colorHex",
            "after",
        )
    }
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    self_test()
    if "--check" not in sys.argv:
        build()
