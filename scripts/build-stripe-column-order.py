#!/usr/bin/env python3
"""Order the existing unitW=2 postprocess stripe segments for preview.

This does not run extractColumns and does not build faces_ring or cols_resample.
It orients each already-monotone segment bottom to top, keeps the endpoint-label
knit types, and orders the segments by a left-seam swallow: grow a front from
the left-bank segment, always taking the nearest remaining segment, and refuse
a step whose both ends sit on the opening until nothing else remains.
"""

import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "experiments" / "bunny-exp-open-boundary-stripes"
OUT = ROOT / "experiments" / "bunny-exp-stripe-column-order"
SEAM_REJECT = 0.5
TYPE_COLOR = {
    "FULL": (0.957, 1.0, 0.996),
    "SHORT_BEGIN": (0.220, 0.780, 0.420),
    "SHORT_END": (0.980, 0.450, 0.180),
    "SHORT_INNER": (0.557, 0.592, 0.643),
}


def parse_chains(path):
    chains = {}
    cur = None
    verts = []
    for line in path.read_text().splitlines():
        if line.startswith("# ") and "sourceLine=" in line and re.search(r"\bL\d+_S\d+\b", line):
            if cur and verts:
                chains[cur] = verts
            cur = re.search(r"\b(L\d+_S\d+)\b", line).group(1)
            verts = []
        elif line.startswith("v "):
            parts = line.split()
            xyz = tuple(float(p) for p in parts[1:4])
            verts.append((xyz, " ".join(parts[1:4])))
    if cur and verts:
        chains[cur] = verts
    return chains


def near_seam(point, seam, thr):
    limit = thr * thr
    x, y, z = point
    for q in seam:
        d = (x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2
        if d <= limit:
            return True
    return False


def subsample(chain, k=24):
    n = len(chain)
    if n <= k:
        return [p for p, _ in chain]
    return [chain[int(round(i * (n - 1) / (k - 1)))][0] for i in range(k)]


def classify(end_types, h_ends):
    labels = list(end_types)
    if h_ends[1] < h_ends[0]:
        labels = labels[::-1]
    bottom, top = labels
    if {bottom, top} == {"lower", "upper"}:
        return "FULL"
    if bottom == "lower" and top != "upper":
        return "SHORT_BEGIN"
    if top == "upper" and bottom != "lower":
        return "SHORT_END"
    return "SHORT_INNER"


def main():
    record = json.loads((SRC / "columns.json").read_text())
    segments = record["segments"]
    by_id = {seg["id"]: seg for seg in segments}
    chains = parse_chains(SRC / "columns_full.txt")
    chains.update(parse_chains(SRC / "columns_short.txt"))
    if set(chains) != set(by_id):
        raise SystemExit("segment ids in the txt files do not match columns.json")

    oriented = {}
    for seg in segments:
        chain = chains[seg["id"]]
        if seg["hEnds"][1] < seg["hEnds"][0]:
            chain = list(reversed(chain))
        oriented[seg["id"]] = chain
        got = classify(seg["endTypes"], seg["hEnds"])
        if got != seg["knitType"]:
            raise SystemExit(f"{seg['id']} knitType {seg['knitType']} != {got}")
        if not seg["monotone"] or seg["remainingTurns"]:
            raise SystemExit(f"{seg['id']} is not a clean monotone piece")

    seams = json.loads((SRC / "cut_iteration_0_seams.json").read_text())
    seam = [tuple(p) for p in seams["left"] + seams["right"]]
    samples = {sid: subsample(chain) for sid, chain in oriented.items()}
    seeds = sorted(
        [seg["id"] for seg in segments if set(seg["endTypes"]) == {"left"}],
        key=lambda sid: by_id[sid]["hMin"],
    )
    if not seeds:
        raise SystemExit("no left-bank segment to start the swallow")

    remaining = set(oriented) - set(seeds)
    front = []
    order = []
    slit_fallbacks = []
    for sid in seeds:
        order.append(sid)
        front.extend(samples[sid])
    while remaining:
        best = None
        raw = None
        for cid in remaining:
            best_d = 1e300
            pair = None
            for p in front:
                for q in samples[cid]:
                    d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2
                    if d < best_d:
                        best_d = d
                        pair = (p, q)
            dist = math.sqrt(best_d)
            key = (dist, by_id[cid]["hMin"], cid)
            if raw is None or key < raw[0]:
                raw = (key, cid)
            across = pair is not None and dist < 1.0 and near_seam(pair[0], seam, SEAM_REJECT) and near_seam(pair[1], seam, SEAM_REJECT)
            if across:
                continue
            if best is None or key < best[0]:
                best = (key, cid)
        if best is None:
            cid = raw[1]
            dist = raw[0][0]
            slit_fallbacks.append({"segment_id": cid, "distance": dist})
        else:
            cid = best[1]
            dist = best[0][0]
        order.append(cid)
        remaining.remove(cid)
        front.extend(samples[cid])

    columns = []
    poly_lines = [
        "# unitW=2 stripe segments ordered from the left seam. not extractColumns.",
        "# color_mode=none",
    ]
    type_lines = [
        "# unitW=2 stripe segments ordered from the left seam. not extractColumns.",
        "# color_mode=type",
    ]
    field_lines = [
        "# unitW=2 stripe segments ordered from the left seam. not extractColumns.",
        "# color_mode=swallow_index",
    ]
    vertex = 0
    n = len(order)
    for index, sid in enumerate(order):
        seg = by_id[sid]
        chain = oriented[sid]
        color = TYPE_COLOR[seg["knitType"]]
        t = 0 if n == 1 else index / (n - 1)
        field = (t, 0.25, 1 - t)
        start = vertex + 1
        for xyz, text in chain:
            vertex += 1
            poly_lines.append(f"v {text}")
            type_lines.append(f"v {text} {color[0]:.3f} {color[1]:.3f} {color[2]:.3f}")
            field_lines.append(f"v {text} {field[0]:.6f} {field[1]:.6f} {field[2]:.6f}")
        for i in range(len(chain) - 1):
            edge = f"l {start + i} {start + i + 1}"
            poly_lines.append(edge)
            type_lines.append(edge)
            field_lines.append(edge)
        h0, h1 = seg["hEnds"]
        if h1 < h0:
            h0, h1 = h1, h0
        columns.append({
            "index_column": index,
            "type": seg["knitType"],
            "n_points": len(chain),
            "segment_id": sid,
            "source_line": seg["sourceLine"],
            "h_start": h0,
            "h_end": h1,
            "end_types_bottom_to_top": list(reversed(seg["endTypes"])) if seg["hEnds"][1] < seg["hEnds"][0] else list(seg["endTypes"]),
        })

    type_counts = {}
    for col in columns:
        type_counts[col["type"]] = type_counts.get(col["type"], 0) + 1
    payload = {
        "method": "left_seam_swallow_order",
        "used_extract_columns": False,
        "source_columns": "experiments/bunny-exp-open-boundary-stripes/columns.json",
        "n_exported": n,
        "n_full": type_counts.get("FULL", 0),
        "n_short": n - type_counts.get("FULL", 0),
        "type_counts": type_counts,
        "point_source": "postprocess_kept_samples_bottom_to_top",
        "field_written": True,
        "field_source": "left_seam_swallow_index",
        "scale_ran": False,
        "phagocytosis": {
            "n": n,
            "n_raw": n,
            "n_in_batch_merges": 0,
            "source": "segments whose both ends are the left slit bank",
            "n_slit_fallbacks": len(slit_fallbacks),
            "slit_fallbacks": slit_fallbacks,
            "rule": "Grow a front from the left-bank segment. Repeatedly swallow the nearest remaining segment. Reject a step shorter than 1 whose both ends lie within 0.5 of the opening, until no other segment remains.",
        },
        "columns": columns,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "columns_polyline.obj").write_text("\n".join(poly_lines) + "\n")
    (OUT / "columns_type.obj").write_text("\n".join(type_lines) + "\n")
    (OUT / "columns_field.obj").write_text("\n".join(field_lines) + "\n")
    (OUT / "columns_order.json").write_text(json.dumps(payload, indent=2) + "\n")
    print("wrote", n, "columns", type_counts)
    print("first", order[0], "last", order[-1], "slit", len(slit_fallbacks))


if __name__ == "__main__":
    main()
