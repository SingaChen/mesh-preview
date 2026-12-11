#!/usr/bin/env python3
"""Trim the parts of each column that sit against the left or right seam.

A sample is inside the bank when its geodesic distance to the left seam or
to the right seam is strictly under 0.8*unitW. unitW is 2, so the cut is
1.6. The rest of the column stays. A column that is close only in the middle
becomes two columns. A piece is dropped only when it has no length left.
The distance is the same bank field as scripts/order-left-swallow.py, with
the opening jumps between the coincident banks already removed.

The cut is the point on the segment where that distance is exactly 1.6,
by linear interpolation of the sampled distances, then snapped back onto
the mesh. Scale is interpolated at the same parameter and is not resampled.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from column_bank import annotate, prepare_banks  # noqa: E402
from column_stage import (  # noqa: E402
    HEIGHT_FIELD,
    MESH_PATH,
    SCALE_DIR,
    SIDE_DIR,
    STRIPES,
    UNIT_W,
    assert_unchanged,
    dist,
    finish_module,
    load_columns,
    rel,
    watch,
    write_obj,
    write_scalars,
)

TRIM_FACTOR = 0.8
TRIM_LIMIT = TRIM_FACTOR * UNIT_W
ZERO_LENGTH = 1e-8


def polyline_length(points):
    total = 0.0
    for left, right in zip(points, points[1:]):
        total += dist(left, right)
    return total


def lerp(a, b, t):
    return tuple(a[k] + (b[k] - a[k]) * t for k in range(3))


def cross_t(near_value, far_value, limit):
    span = far_value - near_value
    if abs(span) <= 1e-12:
        return 0.0
    return max(0.0, min(1.0, (limit - near_value) / span))


def trim_column(points, scales, left_d, right_d, faces, limit, snap=None):
    """Return kept pieces, trimmed pieces, trimmed arc length, and the sides cut.

    `snap(point, face)` returns `(point_on_mesh, gap)` for an interpolated cut.
    Original samples are already on the mesh and are not snapped.
    """
    count = len(points)
    if count != len(scales) or count != len(left_d) or count != len(right_d):
        raise SystemExit("column samples, scale, and bank distances disagree")
    clear = [min(left_d[i], right_d[i]) for i in range(count)]
    near = [value < limit for value in clear]
    kept_runs = []
    trimmed_runs = []
    current = []
    trimming = []
    trimmed_length = 0.0
    side_length = {"left": 0.0, "right": 0.0, "left-and-right": 0.0}
    snap_gap = 0.0

    def side_at(index, other, t):
        left = left_d[index] + (left_d[other] - left_d[index]) * t
        right = right_d[index] + (right_d[other] - right_d[index]) * t
        on_left = left < limit
        on_right = right < limit
        if on_left and on_right:
            return "left-and-right"
        if on_left:
            return "left"
        if on_right:
            return "right"
        return None

    def push(run, point, scale):
        if run and dist(run[-1][0], point) <= ZERO_LENGTH:
            return
        run.append((point, scale))

    def close(run, sink):
        if len(run) >= 2 and polyline_length([item[0] for item in run]) > ZERO_LENGTH:
            sink.append(list(run))
        run.clear()

    def cut_point(i, t, face):
        nonlocal snap_gap
        if t <= 1e-8:
            return points[i], scales[i]
        if t >= 1.0 - 1e-8:
            return points[i + 1], scales[i + 1]
        point = lerp(points[i], points[i + 1], t)
        scale = scales[i] + (scales[i + 1] - scales[i]) * t
        if snap is None:
            return point, scale
        snapped, gap = snap(point, face)
        snap_gap = max(snap_gap, gap)
        return snapped, scale

    if not near[0]:
        push(current, points[0], scales[0])
    else:
        push(trimming, points[0], scales[0])

    for i in range(count - 1):
        span = dist(points[i], points[i + 1])
        start_near = near[i]
        end_near = near[i + 1]
        if start_near and end_near:
            trimmed_length += span
            label = side_at(i, i + 1, 0.5) or "left"
            side_length[label] += span
            push(trimming, points[i + 1], scales[i + 1])
        elif not start_near and not end_near:
            push(current, points[i + 1], scales[i + 1])
        elif start_near and not end_near:
            t = cross_t(clear[i], clear[i + 1], limit)
            trimmed_length += span * t
            label = side_at(i, i + 1, t * 0.5) or "left"
            side_length[label] += span * t
            cut, cut_scale = cut_point(i, t, faces[i + 1])
            push(trimming, cut, cut_scale)
            close(trimming, trimmed_runs)
            push(current, cut, cut_scale)
            push(current, points[i + 1], scales[i + 1])
        else:
            t = cross_t(clear[i], clear[i + 1], limit)
            trimmed_length += span * (1.0 - t)
            label = side_at(i, i + 1, t + 0.5 * (1.0 - t)) or "right"
            side_length[label] += span * (1.0 - t)
            cut, cut_scale = cut_point(i, t, faces[i])
            push(current, cut, cut_scale)
            close(current, kept_runs)
            push(trimming, cut, cut_scale)
            push(trimming, points[i + 1], scales[i + 1])
    close(current, kept_runs)
    close(trimming, trimmed_runs)
    sides = [name for name in ("left", "right", "left-and-right") if side_length[name] > ZERO_LENGTH]
    return {
        "kept": kept_runs,
        "trimmed": trimmed_runs,
        "trimmedLength": trimmed_length,
        "sideLength": side_length,
        "sides": sides,
        "snapGap": snap_gap,
        "originalLength": polyline_length(points),
    }


def piece_columns(runs):
    columns = []
    for run in runs:
        columns.append({"pts": [item[0] for item in run], "h": [item[1] for item in run]})
    return columns


def side_text(sides):
    names = {"left": "左", "right": "右", "left-and-right": "左右"}
    if not sides:
        return "无"
    return "、".join(names[name] for name in sides)


def markdown(summary):
    lines = [
        "# 剪掉贴左右缝的部分",
        "",
        summary["decision"],
        "",
        "## 数量",
        "",
        f"- 剪之前: {summary['before']}",
        f"- 没剪到的: {summary['untouched']}",
        f"- 剪过但还有剩余: {summary['trimmed']}",
        f"- 其中分成多段的: {summary['split']}",
        f"- 剪光、没有剩余: {summary['consumed']}",
        f"- 剪完的列（含分成的段）: {summary['after']}",
        "",
        "## 剪过的列",
        "",
    ]
    if not summary["trimmedColumns"]:
        lines.append("没有。")
    for item in summary["trimmedColumns"]:
        lines.append(
            f"- sources {item['sources']}: 剪掉{side_text(item['sides'])}，"
            f"弧长 {item['trimmedLength']:.4f}，留下 {item['keptPieces']} 段"
            f"（长度 {' / '.join(f'{value:.4f}' for value in item['keptLengths'])}）"
        )
    lines.extend(["", "## 剪光的列", ""])
    if not summary["consumedColumns"]:
        lines.append("没有。")
    for item in summary["consumedColumns"]:
        lines.append(
            f"- sources {item['sources']}: 整条都在 {summary['limit']:g} 以内，"
            f"剪掉{side_text(item['sides'])}，弧长 {item['trimmedLength']:.4f}"
        )
    lines.append("")
    return "\n".join(lines)


def decision_text():
    return (
        "不再因为贴岸把整条柱删掉。"
        f"离左缝或右缝的测地距离小于 {TRIM_LIMIT:g}（0.8·unitW，unitW = {UNIT_W:g}）的部分剪掉，其余留下。"
        "距离和 scripts/order-left-swallow.py 相同，开口附近从左岸跳到右岸的步已经去掉。"
        "剪开的点是这段折线上距离恰好等于 1.6 的插值点，再投回网格；scale 在同一个参数上插值，不重新采样高度场。"
        "中间靠近缝、两端都远的柱，剪开后两段都各自留下。没有另加长度门槛，只丢掉没有长度的结果。"
        "整条都在 1.6 以内的柱没有剩余。"
    )


def run(source, out, log=print):
    fin = finish_module()
    _summary, columns = load_columns(source)
    prepared = prepare_banks()
    annotate(columns, prepared)
    verts, faces = prepared["verts"], prepared["faces"]
    mesh = fin.SurfaceMesh(verts, faces, cell=2.0)

    def snap(point, face):
        loc = mesh.locate(point, near_face=face)
        return loc.point, loc.gap

    stored = []
    trimmed_draw = []
    trimmed_rows = []
    consumed_rows = []
    untouched = 0
    split = 0
    max_gap = 0.0
    for column in columns:
        sample_faces = [sample["face"] for sample in column["samples"]]
        if len(sample_faces) != len(column["pts"]):
            raise SystemExit(f"face trace does not match {column['sources']}")
        left_d = [
            prepared["sw"].point_distance(sample["point"], sample["face"], prepared["field"], prepared["nodes"], prepared["face_nodes"])
            for sample in column["samples"]
        ]
        right_d = [
            prepared["sw"].point_distance(
                sample["point"], sample["face"], prepared["right_field"], prepared["nodes"], prepared["face_nodes"]
            )
            for sample in column["samples"]
        ]
        # annotate already computed these; recompute explicitly so the cut uses the same function.
        result = trim_column(column["pts"], column["h"], left_d, right_d, sample_faces, TRIM_LIMIT, snap)
        max_gap = max(max_gap, result["snapGap"])
        pieces = piece_columns(result["kept"])
        scraps = piece_columns(result["trimmed"])
        if result["trimmedLength"] <= ZERO_LENGTH and len(pieces) == 1:
            untouched += 1
        elif not pieces:
            consumed_rows.append(
                {
                    "sources": list(column["sources"]),
                    "sides": result["sides"],
                    "trimmedLength": result["trimmedLength"],
                    "originalLength": result["originalLength"],
                    "sideLength": result["sideLength"],
                }
            )
            log(" consumed", column["sources"], result["sides"], round(result["trimmedLength"], 4))
        else:
            if len(pieces) > 1:
                split += 1
            trimmed_rows.append(
                {
                    "sources": list(column["sources"]),
                    "sides": result["sides"],
                    "trimmedLength": result["trimmedLength"],
                    "originalLength": result["originalLength"],
                    "sideLength": result["sideLength"],
                    "keptPieces": len(pieces),
                    "keptLengths": [polyline_length(piece["pts"]) for piece in pieces],
                }
            )
            log(
                " trim",
                column["sources"],
                result["sides"],
                "length",
                round(result["trimmedLength"], 4),
                "pieces",
                len(pieces),
            )
        for index, piece in enumerate(pieces):
            if not fin.monotone(piece["h"]) and fin.monotone(column["h"]):
                raise SystemExit(f"trimming broke a monotone scale on {column['sources']} piece {index}")
            stored.append(
                {
                    "id": len(stored),
                    "sources": list(column["sources"]),
                    "pts": piece["pts"],
                    "h": piece["h"],
                    "piece": index,
                    "pieceCount": len(pieces),
                }
            )
        for scrap in scraps:
            trimmed_draw.append(
                {
                    "pts": scrap["pts"],
                    "sources": list(column["sources"]),
                    "sides": result["sides"],
                }
            )
    kept_rows = []
    for column in stored:
        kept_rows.append(
            {
                "id": column["id"],
                "sources": column["sources"],
                "piece": column["piece"],
                "pieceCount": column["pieceCount"],
                "vertices": len(column["pts"]),
                "length": polyline_length(column["pts"]),
                "scale": column["h"],
                "scaleKind": "height-field-uncut",
            }
        )
    payload = {
        "entry": "python3 scripts/drop-side-columns.py",
        "input": rel(source),
        "decision": decision_text(),
        "unitW": UNIT_W,
        "trimFactor": TRIM_FACTOR,
        "limit": TRIM_LIMIT,
        "predicate": "min(distance to left seam, distance to right seam) < 0.8*unitW, geodesic, opening jumps removed",
        "cut": "linear interpolation of the sampled clearance to exactly the limit, then closest point on the mesh",
        "scale": "interpolated at the same parameter; not resampled from the height field",
        "splitRule": "a near run with far samples on both sides becomes two independent columns; both are kept",
        "shortRule": "no minimum length; only a piece with no remaining length is dropped",
        "before": len(columns),
        "untouched": untouched,
        "trimmed": len(trimmed_rows),
        "split": split,
        "consumed": len(consumed_rows),
        "after": len(stored),
        "trimmedPolylines": len(trimmed_draw),
        "maxSnapGap": max_gap,
        "trimmedColumns": trimmed_rows,
        "consumedColumns": consumed_rows,
        "inputsRewritten": False,
    }
    payload["markdown"] = markdown(payload)
    out.mkdir(parents=True, exist_ok=True)
    write_obj(
        out / "chains.obj",
        stored,
        [
            "# columns after trimming samples within 0.8*unitW of either side seam",
            "# a column split by a near middle is two polylines, low end first",
            "# scale is the closed-mesh height field, interpolated at each cut",
        ],
    )
    write_scalars(out / "chains_scale.txt", stored, "h")
    write_obj(
        out / "trimmed.obj",
        trimmed_draw,
        ["# portions removed because they were within 0.8*unitW of the left or right seam"]
        + [
            f"# sources {' '.join(str(s) for s in item['sources'])}: {' '.join(item['sides'])}"
            for item in trimmed_draw
        ],
    )
    removed = out / "removed.obj"
    if removed.is_file():
        removed.unlink()
    (out / "chains.json").write_text(json.dumps({"chains": kept_rows}, indent=2) + "\n")
    (out / "summary.json").write_text(json.dumps({k: v for k, v in payload.items() if k != "markdown"}, indent=2) + "\n")
    (out / "summary.md").write_text(payload["markdown"])
    return payload


def run_self_test():
    def column(points, clear, scales=None):
        scales = list(range(len(points))) if scales is None else scales
        # Put the clearance on the left bank and keep the right bank far,
        # except where clear is a pair (left, right).
        left, right, faces = [], [], []
        for item in clear:
            if isinstance(item, tuple):
                left.append(item[0])
                right.append(item[1])
            else:
                left.append(item)
                right.append(10.0)
            faces.append(0)
        return points, scales, left, right, faces

    straight = [(0.0, float(i), 0.0) for i in range(4)]
    # Middle is near, both ends are far: two kept pieces.
    points, scales, left, right, faces = column(straight, [3.0, 0.2, 0.2, 3.0])
    result = trim_column(points, scales, left, right, faces, 1.6)
    assert len(result["kept"]) == 2, result["kept"]
    assert result["sides"] == ["left"]
    assert result["trimmedLength"] > 1.0
    # The cuts sit at clearance 1.6. From y=0 (3.0) to y=1 (0.2), t = (1.6-3)/(0.2-3).
    t = (1.6 - 3.0) / (0.2 - 3.0)
    assert abs(result["kept"][0][-1][0][1] - t) < 1e-9
    assert abs(result["kept"][0][-1][1] - t) < 1e-9

    # Entirely inside: nothing left.
    points, scales, left, right, faces = column(straight, [0.4, 0.4, 0.4, 0.4])
    gone = trim_column(points, scales, left, right, faces, 1.6)
    assert gone["kept"] == []
    assert gone["sides"] == ["left"]
    assert abs(gone["trimmedLength"] - 3.0) < 1e-9

    # Untouched.
    points, scales, left, right, faces = column(straight, [3.0, 3.0, 3.0, 3.0])
    same = trim_column(points, scales, left, right, faces, 1.6)
    assert len(same["kept"]) == 1 and same["trimmedLength"] == 0.0
    assert abs(polyline_length([item[0] for item in same["kept"][0]]) - 3.0) < 1e-9

    # A short far stub is kept. No length threshold.
    stub_pts = [(0.0, 0.0, 0.0), (0.0, 0.02, 0.0)]
    points, scales, left, right, faces = column(stub_pts, [4.0, 4.0], scales=[0.2, 0.21])
    stub = trim_column(points, scales, left, right, faces, 1.6)
    assert len(stub["kept"]) == 1
    assert abs(polyline_length([item[0] for item in stub["kept"][0]]) - 0.02) < 1e-9

    # Right bank, and a point exactly on the limit stays.
    both = [(0.0, 0.0, 0.0), (0.0, 2.0, 0.0)]
    on_limit = trim_column(both, [0.0, 1.0], [5.0, 5.0], [0.4, 1.6], [0, 0], 1.6)
    # The far sample is exactly on the limit, so the cut is that sample and
    # the kept side has no length.
    assert on_limit["kept"] == []
    assert on_limit["sides"] == ["right"]

    # A real right-bank partial cut keeps the far end and the interpolated scale.
    partial = trim_column(
        [(0.0, 0.0, 0.0), (0.0, 2.0, 0.0)],
        [0.0, 1.0],
        [8.0, 8.0],
        [0.0, 3.2],
        [0, 0],
        1.6,
    )
    assert len(partial["kept"]) == 1
    assert partial["sides"] == ["right"]
    # t from the far end: near y=0 clearance 0, far y=2 clearance 3.2, t = 1.6/3.2 = 0.5
    assert abs(partial["kept"][0][0][0][1] - 1.0) < 1e-9
    assert abs(partial["kept"][0][0][1] - 0.5) < 1e-9
    assert abs(partial["trimmedLength"] - 1.0) < 1e-9

    def snap(point, _face):
        return (point[0], point[1], 0.0), abs(point[2])

    lifted = trim_column(
        [(0.0, 0.0, 0.4), (0.0, 2.0, 0.4)],
        [0.0, 1.0],
        [0.0, 3.2],
        [9.0, 9.0],
        [1, 1],
        1.6,
        snap,
    )
    assert abs(lifted["kept"][0][0][0][2]) < 1e-12
    assert abs(lifted["snapGap"] - 0.4) < 1e-12
    assert abs(lifted["kept"][0][0][1] - 0.5) < 1e-9
    print("side-trim self-test ok")


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("--source", type=Path, default=SCALE_DIR)
    parser.add_argument("--out", type=Path, default=SIDE_DIR)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    run_self_test()
    if args.self_test:
        return 0
    watched = watch(
        [
            args.source / "chains.obj",
            args.source / "chains.json",
            args.source / "chains_scale.txt",
            args.source / "summary.json",
            HEIGHT_FIELD,
            MESH_PATH,
            STRIPES / "cut_iteration_0_seams.json",
            STRIPES / "cut_iteration_0_mesh.txt",
            STRIPES / "optimized_columns.json",
        ]
    )
    payload = run(args.source, args.out)
    assert_unchanged(watched)
    print(
        f"side trim {payload['before']} -> {payload['after']}  "
        f"trimmed {payload['trimmed']}  split {payload['split']}  consumed {payload['consumed']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
