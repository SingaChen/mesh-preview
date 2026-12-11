#!/usr/bin/env python3
"""Smooth every column that the finish stage kept, as one polyline.

The earlier column smoother (scripts/build-optimized-columns.py) is three
passes of a 3-point Laplacian. Endpoints stay pinned. Samples within 1.5 of
a stripe singularity use λ = 0.85; the rest use λ = 0.35. That move is a
chord in space, so it can leave the mesh. The cross-bucket phase smoother
only blends a tail at a cut, then snaps the sample back onto the mesh.

This stage is the one overall pass on the finished chains. Joins, retreats,
and bridges are already in the polyline, so the Laplacian runs on the whole
chain and can ease the kink at a join. Endpoints stay where finish left them:
rim tips and retreated tips do not move. Each interior sample is then
projected to the closest point on the local neighborhood of the previous
face, so the written point lies on the mesh. The uncut height field is
sampled only to refuse a step that would make a monotone column non-monotone
or deepen an existing reversal. The official scale assignment is the next
stage; it reads this geometry and samples the same field again.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from dataclasses import replace
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from column_stage import (  # noqa: E402
    FINISH_DIR,
    HEIGHT_FIELD,
    MESH_PATH,
    SMOOTH_DIR,
    STRIPES,
    assert_unchanged,
    dist,
    finish_module,
    load_columns,
    rel,
    watch,
    write_obj,
    write_scalars,
)
from surface_geodesic import closest_point_triangle  # noqa: E402

SMOOTH_ITERS = 3
SMOOTH_LAMBDA = 0.35
SMOOTH_LAMBDA_SING = 0.85
SING_RADIUS = 1.5
LOCAL_SLACK = 0.35


def load_singular_points():
    """Same singularity samples the per-column smoother uses."""
    turns = json.loads((STRIPES / "cut_iteration_0_turns.json").read_text())["lines"]
    fin = finish_module()
    polys, _runs = fin.parse_polylines((STRIPES / "cut_iteration_0_isolines.txt").read_text())
    if len(polys) != len(turns):
        raise SystemExit(f"isolines {len(polys)} != turn records {len(turns)}")
    points = []
    for line, chain in zip(turns, polys):
        flags = line.get("sing") or []
        for index, flag in enumerate(flags):
            if flag and index < len(chain):
                points.append(tuple(chain[index]))
    cell = SING_RADIUS
    grid = {}
    for point in points:
        key = tuple(int(math.floor(point[k] / cell)) for k in range(3))
        grid.setdefault(key, []).append(point)
    limit = SING_RADIUS * SING_RADIUS

    def near(point):
        base = tuple(int(math.floor(point[k] / cell)) for k in range(3))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for other in grid.get((base[0] + dx, base[1] + dy, base[2] + dz), ()):
                        if sum((point[k] - other[k]) ** 2 for k in range(3)) <= limit:
                            return True
        return False

    return near, len(points)


def worst_reversal(fin, heights):
    """Largest prominence, plus a drop from the first sample to the last."""
    worst = 0.0
    for index, kind in fin.extrema(heights):
        worst = max(worst, fin.prominence(heights, index, kind))
    if heights[-1] + 1e-9 < heights[0]:
        worst = max(worst, heights[0] - heights[-1])
    return worst


def acceptable(fin, before, after):
    if fin.monotone(before):
        return fin.monotone(after)
    return worst_reversal(fin, after) <= worst_reversal(fin, before) + 1e-5


def ring_faces(mesh, face, radius):
    found = {face}
    frontier = {face}
    for _ in range(radius):
        nxt = set()
        for fid in frontier:
            for vertex in mesh.F[fid]:
                nxt.update(mesh.vfaces[vertex])
        nxt -= found
        found.update(nxt)
        frontier = nxt
    return found


def location_on_face(mesh, point, face):
    a, b, c = mesh.F[face]
    closest, bary = closest_point_triangle(point, mesh.P[a], mesh.P[b], mesh.P[c])
    return dist(point, closest), face, closest, bary


def project_point(mesh, point, near_face):
    """Closest point that stays on the previous sample's side of the slit.

    A global closest-point query can hop the open side seam when the chord
    leaves the surface. Faces in a 2-ring around the previous face win when
    they are within LOCAL_SLACK of that global distance.
    """
    global_loc = mesh.locate(point, near_face=near_face)
    if near_face is None:
        return global_loc
    best = None
    for face in ring_faces(mesh, near_face, 2):
        gap, fid, closest, bary = location_on_face(mesh, point, face)
        if best is None or gap < best[0] - 1e-12 or (abs(gap - best[0]) <= 1e-12 and fid < best[1]):
            best = (gap, fid, closest, bary)
    if best is not None and best[0] <= global_loc.gap + LOCAL_SLACK:
        gap, fid, closest, _bary = best
        pinned = mesh.locate(closest, near_face=fid)
        # `gap` is the distance from the off-surface sample to the mesh.
        # The located point is the coordinate that gets written.
        if pinned.gap <= 1e-5:
            return replace(pinned, gap=gap)
        return replace(global_loc, gap=min(global_loc.gap, gap))
    return global_loc


def sample_column(mesh, heights, points, hint=None):
    fin = finish_module()
    locs = []
    values = []
    gaps = []
    face = hint
    for point in points:
        loc = project_point(mesh, point, face)
        locs.append(loc)
        values.append(fin.sample_height(mesh, heights, loc))
        gaps.append(loc.gap)
        face = loc.face
    return locs, values, max(gaps) if gaps else 0.0


def laplacian(points, hot):
    moved = [points[0]]
    for index in range(1, len(points) - 1):
        lam = SMOOTH_LAMBDA_SING if hot[index] else SMOOTH_LAMBDA
        average = tuple(0.5 * (points[index - 1][k] + points[index + 1][k]) for k in range(3))
        moved.append(tuple((1.0 - lam) * points[index][k] + lam * average[k] for k in range(3)))
    moved.append(points[-1])
    return moved


def mix(left, right, alpha):
    blended = [left[0]]
    for a, b in zip(left[1:-1], right[1:-1]):
        blended.append(tuple((1.0 - alpha) * a[k] + alpha * b[k] for k in range(3)))
    blended.append(left[-1])
    return blended


def smooth_one(mesh, field, fin, column, hot_at):
    points = [tuple(point) for point in column["pts"]]
    hot = [False] * len(points)
    for index in range(1, len(points) - 1):
        hot[index] = hot_at(points[index])
    hint = mesh.locate(points[0]).face
    _locs, base_h, _gap = sample_column(mesh, field, points, hint)
    current = points
    current_h = base_h
    backed = 0
    pre_snap = 0.0
    for _iteration in range(SMOOTH_ITERS):
        proposed = laplacian(current, hot)
        proposal_gap = 0.0

        def placed(alpha):
            nonlocal proposal_gap
            candidate = mix(current, proposed, alpha)
            locs, values, gap = sample_column(mesh, field, candidate, hint)
            proposal_gap = max(proposal_gap, gap)
            snapped = [current[0]]
            snapped.extend(loc.point for loc in locs[1:-1])
            snapped.append(current[-1])
            # Heights follow the surface points, with pinned endpoints.
            heights = [current_h[0]]
            heights.extend(values[1:-1])
            heights.append(current_h[-1])
            return snapped, heights

        snapped, heights = placed(1.0)
        alpha = 1.0
        if not acceptable(fin, current_h, heights):
            backed += 1
            lo, hi = 0.0, 1.0
            best = None
            for _ in range(12):
                mid = 0.5 * (lo + hi)
                trial_pts, trial_h = placed(mid)
                if acceptable(fin, current_h, trial_h):
                    best = (trial_pts, trial_h, mid)
                    lo = mid
                else:
                    hi = mid
            if best is None:
                continue
            snapped, heights, alpha = best
        current = snapped
        current_h = heights
        pre_snap = max(pre_snap, proposal_gap)
        if alpha < 1.0 - 1e-6:
            backed += 0  # already counted
    movement = [dist(a, b) for a, b in zip(points, current)]
    return {
        "pts": current,
        "h": current_h,
        "sources": list(column["sources"]),
        "id": column.get("id"),
        "hot": sum(hot),
        "backedOff": backed,
        "maxMove": max(movement) if movement else 0.0,
        "moves": movement,
        "preSnapGap": pre_snap,
        "reversalBefore": worst_reversal(fin, base_h),
        "reversalAfter": worst_reversal(fin, current_h),
        "monotoneBefore": fin.monotone(base_h),
        "monotoneAfter": fin.monotone(current_h),
        "endpointsFixed": current[0] == points[0] and current[-1] == points[-1],
    }


def percentile(values, fraction):
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, int(round(fraction * (len(ordered) - 1)))))
    return ordered[index]


def markdown(summary):
    lines = [
        "# 收尾柱的整体平滑",
        "",
        summary["decision"],
        "",
        "## 数量",
        "",
        f"- 平滑前: {summary['before']}",
        f"- 平滑后: {summary['after']}",
        f"- 删掉: 0（这一步不删柱）",
        f"- 端点退让或连接: 没有。端点钉在收尾结果上",
        f"- 高度反向变严重而把整步缩回去的柱: {summary['columnsBackedOff']}",
        f"- 平滑前高度单调: {summary['monotoneBefore']}",
        f"- 平滑后高度单调: {summary['monotoneAfter']}",
        f"- 离奇异点 1.5 以内、用了 0.85 的采样: {summary['hotSamples']}",
        f"- 采样移动中位数: {summary['moveMedian']:.4f}",
        f"- 采样移动九成: {summary['moveP90']:.4f}",
        f"- 采样移动最大: {summary['moveMax']:.4f}",
        f"- 平滑弦到网格的最大距离（写回前）: {summary['preSnapGap']:.4f}",
        f"- 写回的点都在网格上: {summary['onSurface']}",
        "",
    ]
    return "\n".join(lines)


def decision_text():
    return (
        "对收尾后留下的每一条柱各做一次整体平滑，不重做跨桶相位对齐。"
        "做法跟 scripts/build-optimized-columns.py 的列平滑相同：三遍三点拉普拉斯，"
        "端点钉住，离条纹奇异点 1.5 以内的采样用 0.85，其余用 0.35。"
        "奇异点仍是 cut_iteration_0 等值线上的 sing 标记。"
        "拉普拉斯是空间里的弦，会离开表面。跨桶相位平滑会把移动后的点投回网格，"
        "所以这里每一遍之后也投回去：优先用上一采样所在面的两圈邻域，"
        "避免开缝两侧贴在一起时跳到另一侧；写出的坐标就是这个表面上的点。"
        "高度用未切开网格的高度场做检查。原来单调的柱，平滑后必须仍然单调"
        "（突出度 0.02，跟收尾相同）。原来就不单调的，反向不能变得更大。"
        "做不到就缩小这一遍的步长，缩到 0 就保持原样。这一步不改 scale 的正式赋值。"
    )


def run(source, out, log=print):
    fin = finish_module()
    summary_in, columns = load_columns(source)
    verts, faces = fin.load_mesh(MESH_PATH)
    mesh = fin.SurfaceMesh(verts, faces, cell=2.0)
    field = [float(line) for line in HEIGHT_FIELD.read_text().splitlines() if line.strip()]
    if len(field) != len(verts):
        raise SystemExit(f"height field {len(field)} != mesh {len(verts)}")
    hot_at, singular = load_singular_points()
    smoothed = []
    moves = []
    for index, column in enumerate(columns):
        item = smooth_one(mesh, field, fin, column, hot_at)
        if not item["endpointsFixed"]:
            raise SystemExit(f"endpoints moved on {item['sources']}")
        if item["monotoneBefore"] and not item["monotoneAfter"]:
            raise SystemExit(f"smoothing broke monotonicity on {item['sources']}")
        if item["reversalAfter"] > item["reversalBefore"] + 1e-5:
            raise SystemExit(f"smoothing deepened a reversal on {item['sources']}")
        smoothed.append(
            {
                "id": item["id"] if item["id"] is not None else index,
                "sources": item["sources"],
                "pts": item["pts"],
                "h": item["h"],
            }
        )
        moves.extend(point for point in item["moves"][1:-1])
        item["columnIndex"] = index
        columns[index]["smooth"] = item
        if index % 20 == 0:
            log(f"smoothed {index + 1}/{len(columns)}")
    on_surface = True
    for column in smoothed:
        _locs, _values, gap = sample_column(mesh, field, column["pts"])
        if gap > 1e-4:
            on_surface = False
            break
    records = []
    for column, raw in zip(smoothed, columns):
        info = raw["smooth"]
        records.append(
            {
                "id": column["id"],
                "sources": column["sources"],
                "vertices": len(column["pts"]),
                "length": fin.arc_of(column["pts"])[-1],
                "hotSamples": info["hot"],
                "iterationsBackedOff": info["backedOff"],
                "maxMove": info["maxMove"],
                "preSnapGap": info["preSnapGap"],
                "reversalBefore": info["reversalBefore"],
                "reversalAfter": info["reversalAfter"],
                "monotoneBefore": info["monotoneBefore"],
                "monotoneAfter": info["monotoneAfter"],
            }
        )
    payload = {
        "entry": "python3 scripts/smooth-finished-columns.py",
        "input": rel(source),
        "heightField": rel(HEIGHT_FIELD),
        "mesh": rel(MESH_PATH),
        "singularities": rel(STRIPES / "cut_iteration_0_turns.json"),
        "decision": decision_text(),
        "method": {
            "iterations": SMOOTH_ITERS,
            "lambda": SMOOTH_LAMBDA,
            "lambdaNearSingularity": SMOOTH_LAMBDA_SING,
            "singularityRadius": SING_RADIUS,
            "endpoints": "pinned to the finish polyline",
            "projection": "closest point on the 2-ring of the previous face when it is within 0.35 of the global closest point; otherwise the global closest point",
            "monotonicity": "prominence 0.02 on the uncut height field; a monotone column must stay monotone",
            "scale": "not assigned here",
        },
        "before": len(columns),
        "after": len(smoothed),
        "deleted": 0,
        "singularSamples": singular,
        "hotSamples": sum(row["hotSamples"] for row in records),
        "columnsBackedOff": sum(1 for row in records if row["iterationsBackedOff"]),
        "monotoneBefore": sum(1 for row in records if row["monotoneBefore"]),
        "monotoneAfter": sum(1 for row in records if row["monotoneAfter"]),
        "moveMedian": percentile(moves, 0.5),
        "moveP90": percentile(moves, 0.9),
        "moveMax": max(moves) if moves else 0.0,
        "preSnapGap": max(row["preSnapGap"] for row in records) if records else 0.0,
        "onSurface": on_surface,
        "finishAfter": summary_in.get("after"),
        "columns": records,
        "inputsRewritten": False,
    }
    payload["markdown"] = markdown(payload)
    out.mkdir(parents=True, exist_ok=True)
    header = [
        "# finished columns after one overall Laplacian smooth",
        "# endpoints pinned; interior samples projected back onto the root mesh",
        "# heights in chains_height.txt are the uncut field samples used to keep monotonicity",
    ]
    write_obj(out / "chains.obj", smoothed, header)
    write_scalars(out / "chains_height.txt", smoothed, "h")
    (out / "chains.json").write_text(json.dumps({"chains": records}, indent=2) + "\n")
    (out / "summary.json").write_text(json.dumps({k: v for k, v in payload.items() if k != "markdown"}, indent=2) + "\n")
    (out / "summary.md").write_text(payload["markdown"])
    return payload


def run_self_test():
    fin = finish_module()
    pts, faces, heights = fin.grid_mesh(8, 8, 16.0, 16.0)
    mesh = fin.SurfaceMesh(pts, faces, cell=2.0)
    column = {
        "id": 0,
        "sources": [7],
        "pts": [(2.0, 2.0, 0.0), (2.0, 8.0, 1.5), (2.0, 14.0, 0.0)],
        "h": [0.0, 0.0, 0.0],
    }
    item = smooth_one(mesh, heights, fin, column, lambda _point: False)
    assert item["endpointsFixed"]
    assert item["pts"][1][2] == 0.0 or abs(item["pts"][1][2]) < 1e-8
    assert item["monotoneAfter"]
    assert abs(item["pts"][1][1] - 8.0) < 1e-6
    assert item["maxMove"] > 1.0
    # A singularity weight still pins the ends.
    hot = smooth_one(mesh, heights, fin, column, lambda _point: True)
    assert hot["endpointsFixed"] and hot["monotoneAfter"]
    print("smooth self-test ok")


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("--source", type=Path, default=FINISH_DIR)
    parser.add_argument("--out", type=Path, default=SMOOTH_DIR)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    run_self_test()
    if args.self_test:
        return 0
    watched = watch(
        [
            args.source / "chains.obj",
            args.source / "chains.json",
            args.source / "chains_height.txt",
            args.source / "summary.json",
            HEIGHT_FIELD,
            MESH_PATH,
            STRIPES / "cut_iteration_0_turns.json",
            STRIPES / "cut_iteration_0_isolines.txt",
        ]
    )
    payload = run(args.source, args.out)
    assert_unchanged(watched)
    print(
        f"smooth {payload['before']} -> {payload['after']}  "
        f"backed {payload['columnsBackedOff']}  "
        f"monotone {payload['monotoneBefore']} -> {payload['monotoneAfter']}  "
        f"move median {payload['moveMedian']:.4f} max {payload['moveMax']:.4f}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
