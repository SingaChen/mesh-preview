#!/usr/bin/env python3
"""Finish connected columns: join open tips, retreat crowded ends, drop close runs.

This stage reads the smoothed cross-bucket chains and does not rewrite the
split, the stripe pattern, the per-bucket optimizer, or the cross-bucket
connection. Height is the uncut field on the root mesh. Distance between an
end and a start is the geodesic on that mesh. Clearance to another column is
the same geodesic, from the sample to the nearest point of the other column.

unitH = unitW = 2. A finishing join requires surface distance strictly under
1.5*unitH (3). Clearance and the closeness check stay at 0.5*unitW (1).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from surface_geodesic import (  # noqa: E402
    GeodesicField,
    SurfaceMesh,
    point_segment_distance,
    polyline_length,
    run_self_tests as geodesic_self_tests,
)

UNIT_H = 2.0
UNIT_W = 2.0
JOIN_FACTOR = 1.5
JOIN_TOL = JOIN_FACTOR * UNIT_H
CLEAR = 0.5 * UNIT_W
CLOSE_FRACTION = 1.0 / 5.0
PROM = 0.02
RIM_ON = 1e-3
MIN_KEEP = 1e-3
EPS = 1e-8


def dist(a, b):
    return math.dist(a, b)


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


def monotone(h):
    return len(h) >= 2 and h[-1] + 1e-9 >= h[0] and not [
        index for index, kind in extrema(h) if prominence(h, index, kind) >= PROM
    ]


def arc_of(pts):
    arc = [0.0]
    for left, right in zip(pts, pts[1:]):
        arc.append(arc[-1] + dist(left, right))
    return arc


def point_at(pts, hs, target):
    arc = arc_of(pts)
    if target <= 1e-12:
        return pts[0], hs[0], 0.0
    if target >= arc[-1] - 1e-12:
        return pts[-1], hs[-1], arc[-1]
    for i in range(1, len(pts)):
        if arc[i] + 1e-12 >= target:
            span = arc[i] - arc[i - 1]
            u = 0.0 if span <= 1e-12 else (target - arc[i - 1]) / span
            u = min(1.0, max(0.0, u))
            point = tuple(pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * u for k in range(3))
            height = hs[i - 1] + (hs[i] - hs[i - 1]) * u
            return point, height, target
    return pts[-1], hs[-1], arc[-1]


def trim_column(col, low, high):
    total = arc_of(col["pts"])[-1]
    if low < 0 or high < 0 or low + high > total - MIN_KEEP:
        return None
    stop = total - high
    start, sh, _ = point_at(col["pts"], col["h"], low)
    end, eh, _ = point_at(col["pts"], col["h"], stop)
    arc = arc_of(col["pts"])
    pts = [start]
    hs = [sh]
    for point, height, at in zip(col["pts"], col["h"], arc):
        if at <= low + 1e-7 or at >= stop - 1e-7:
            continue
        if dist(pts[-1], point) <= 1e-8:
            continue
        pts.append(point)
        hs.append(height)
    if dist(pts[-1], end) > 1e-8:
        pts.append(end)
        hs.append(eh)
    if len(pts) < 2 or arc_of(pts)[-1] <= MIN_KEEP:
        return None
    return {**col, "pts": pts, "h": hs}


def parse_polylines(text):
    """One polyline per vertex run, walked from the earlier endpoint."""
    polylines = []
    index_runs = []
    vertex_base = 0
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        raw = lines[i].strip()
        if (
            not raw
            or raw.startswith("#")
            or raw.startswith("vn ")
            or raw.startswith("vt ")
            or raw.startswith("vp ")
            or raw.startswith("o ")
            or raw.startswith("g ")
            or raw.startswith("usemtl")
            or raw.startswith("s ")
            or raw.startswith("mtllib")
        ):
            i += 1
            continue
        if not raw.startswith("v "):
            raise SystemExit(f"unexpected OBJ line: {raw[:80]}")
        pts = []
        start = vertex_base
        while i < len(lines) and lines[i].strip().startswith("v "):
            parts = lines[i].split()
            pts.append((float(parts[1]), float(parts[2]), float(parts[3])))
            vertex_base += 1
            i += 1
        local = []
        while i < len(lines) and lines[i].strip().startswith("l "):
            toks = lines[i].split()[1:]
            a = int(toks[0].split("/")[0])
            b = int(toks[1].split("/")[0])
            local.append((a - start - 1, b - start - 1))
            i += 1
        adj = [[] for _ in pts]
        for a, b in local:
            adj[a].append(b)
            adj[b].append(a)
        visited = set()

        def walk(origin):
            path = [origin]
            prev = None
            cur = origin
            visited.add(origin)
            while True:
                nxts = [j for j in adj[cur] if j != prev]
                if len(nxts) != 1 and path != [origin]:
                    break
                if not nxts:
                    break
                nxt = nxts[0]
                if nxt in visited:
                    break
                path.append(nxt)
                visited.add(nxt)
                prev, cur = cur, nxt
            return path

        starts = [k for k in range(len(pts)) if len(adj[k]) == 1]
        for origin in starts or [k for k in range(len(pts)) if adj[k]]:
            if origin in visited or not adj[origin]:
                continue
            path = walk(origin)
            if len(path) >= 2:
                polylines.append([pts[k] for k in path])
                index_runs.append([start + k for k in path])
    return polylines, index_runs


def load_mesh(path):
    verts = []
    faces = []
    for line in Path(path).read_text().splitlines():
        if line.startswith("v "):
            parts = line.split()
            verts.append((float(parts[1]), float(parts[2]), float(parts[3])))
        elif line.startswith("f "):
            faces.append(tuple(int(tok.split("/")[0]) - 1 for tok in line.split()[1:]))
    return verts, faces


def boundary_rims(mesh, heights):
    """Top and bottom rims are the boundary arcs at uncut height 1 and 0.

    The root mesh has one boundary loop. Dirichlet height pins the lower rim
    at 0 and the upper rim at 1. The two side seams are the remaining boundary
    arcs; they are not rims.
    """
    bottom = []
    top = []
    for (a, b), owners in mesh.edge_faces.items():
        if len(owners) != 1:
            continue
        if heights[a] == 0.0 and heights[b] == 0.0:
            bottom.append((mesh.P[a], mesh.P[b]))
        elif heights[a] == 1.0 and heights[b] == 1.0:
            top.append((mesh.P[a], mesh.P[b]))
    if not bottom or not top:
        raise SystemExit("the uncut mesh has no top or bottom rim at height 0 and 1")
    return {"bottom": bottom, "top": top}


def rim_distance(point, edges):
    best = math.inf
    for a, b in edges:
        gap, _ = point_segment_distance(point, a, b)
        if gap < best:
            best = gap
    return best


def snap_points(mesh, points):
    """Locate every sample on the bank the column already occupies.

    A tip that sits on the side seam is within ON_MESH of both copies.
    The other copy can be a few 1e-7 closer, so it must not seed the walk
    and it must not replace the face reached from the interior.
    """
    n = len(points)
    if n == 0:
        return []
    preliminary = [mesh.locate(point) for point in points]
    anchor = min(
        range(n),
        key=lambda i: (preliminary[i].ambiguous, preliminary[i].gap, preliminary[i].vertex is not None, i),
    )
    locs = [None] * n
    locs[anchor] = preliminary[anchor]
    for i in range(anchor + 1, n):
        locs[i] = mesh.locate(points[i], near_face=locs[i - 1].face)
    for i in range(anchor - 1, -1, -1):
        locs[i] = mesh.locate(points[i], near_face=locs[i + 1].face)
    if n >= 2:
        neighbor = 1 if anchor == 0 else anchor - 1
        locs[anchor] = mesh.locate(points[anchor], near_face=locs[neighbor].face)
    return locs


def chop_pair(mesh, a, b, depth, stats):
    common = set(mesh.incident_faces(a)) & set(mesh.incident_faces(b))
    if common:
        face = a.face if a.face in common else min(common)
        return [(face, a.point, b.point)]
    if depth >= 8:
        stats["chopLimit"] += 1
        return [(a.face, a.point, b.point)]
    mid_xyz = tuple(0.5 * (a.point[k] + b.point[k]) for k in range(3))
    mid = mesh.locate(mid_xyz, near_face=a.face)
    if dist(mid.point, a.point) <= 1e-6 or dist(mid.point, b.point) <= 1e-6:
        stats["chopLimit"] += 1
        return [(a.face, a.point, b.point)]
    return chop_pair(mesh, a, mid, depth + 1, stats) + chop_pair(mesh, mid, b, depth + 1, stats)


def densify(pts, hs, step=0.25):
    """Samples used only to pin the column to faces. The stored polyline is unchanged."""
    total = arc_of(pts)[-1]
    out = [pts[0]]
    t = step
    while t < total - 1e-4:
        point, _height, _at = point_at(pts, hs, t)
        if dist(out[-1], point) > 1e-6:
            out.append(point)
        t += step
    if dist(out[-1], pts[-1]) > 1e-6:
        out.append(pts[-1])
    return out


def embed(mesh, columns, rims):
    stats = {"maxGap": 0.0, "vertexGap": 0.0, "chopLimit": 0, "segments": 0, "maxSegment": 0.0}
    for col in columns:
        col["locs"] = snap_points(mesh, col["pts"])
        for loc in col["locs"]:
            stats["vertexGap"] = max(stats["vertexGap"], loc.gap)
        dense = snap_points(mesh, densify(col["pts"], col["h"], 0.25))
        segs = []
        for left, right in zip(dense, dense[1:]):
            stats["maxGap"] = max(stats["maxGap"], left.gap, right.gap)
            for face, p, q in chop_pair(mesh, left, right, 0, stats):
                if dist(p, q) > 1e-8:
                    segs.append((face, p, q))
                    stats["maxSegment"] = max(stats["maxSegment"], dist(p, q))
        col["segs"] = segs
        stats["segments"] += len(segs)
        col["startRimDist"] = rim_distance(col["locs"][0].point, rims["bottom"])
        col["endRimDist"] = rim_distance(col["locs"][-1].point, rims["top"])
        col["startOnBottom"] = col["startRimDist"] <= RIM_ON
        col["endOnTop"] = col["endRimDist"] <= RIM_ON
    return stats


class SegmentIndex:
    def __init__(self, columns, cell=1.0):
        self.cell = cell
        self.grid = {}
        self.items = []
        for col in columns:
            for face, p, q in col["segs"]:
                index = len(self.items)
                self.items.append((col["id"], face, p, q))
                xs = (p[0], q[0])
                ys = (p[1], q[1])
                zs = (p[2], q[2])
                x0, x1 = math.floor(min(xs) / cell), math.floor(max(xs) / cell)
                y0, y1 = math.floor(min(ys) / cell), math.floor(max(ys) / cell)
                z0, z1 = math.floor(min(zs) / cell), math.floor(max(zs) / cell)
                for x in range(x0, x1 + 1):
                    for y in range(y0, y1 + 1):
                        for z in range(z0, z1 + 1):
                            self.grid.setdefault((x, y, z), []).append(index)

    def nearby(self, point, skip, limit):
        best = math.inf
        found = []
        seen = set()
        radius = int(math.ceil(limit / self.cell)) + 1
        base = tuple(int(math.floor(point[k] / self.cell)) for k in range(3))
        for dx in range(-radius, radius + 1):
            for dy in range(-radius, radius + 1):
                for dz in range(-radius, radius + 1):
                    for index in self.grid.get((base[0] + dx, base[1] + dy, base[2] + dz), ()):
                        if index in seen:
                            continue
                        seen.add(index)
                        owner, face, p, q = self.items[index]
                        if owner == skip:
                            continue
                        gap, _ = point_segment_distance(point, p, q)
                        if gap < best:
                            best = gap
                        if gap < limit:
                            found.append((face, p, q))
        return best, found


def surface_clearance(mesh, loc, index, owner, limit):
    """Geodesic distance to any other column, capped at `limit`.

    A chord already at least `limit` long cannot hide a shorter surface path,
    so those samples skip the geodesic. Otherwise the value is the exact
    surface distance to the embedded segments of the other columns.
    """
    chord, near = index.nearby(loc.point, owner, limit)
    if chord >= limit or not near:
        return limit
    field = GeodesicField(mesh, loc, limit)
    return field.distance_to_segments(near)


def sample_height(mesh, heights, loc):
    if loc.vertex is not None:
        return heights[loc.vertex]
    ids = mesh.F[loc.face]
    weights = [max(0.0, float(w)) for w in loc.bary]
    total = sum(weights)
    if total <= 1e-15:
        return heights[ids[0]]
    return sum(weights[k] / total * heights[ids[k]] for k in range(3))


def column_at(mesh, col, target):
    point, height, at = point_at(col["pts"], col["h"], target)
    hint = col["locs"][0].face if col.get("locs") else None
    arc = arc_of(col["pts"])
    # The nearest embedded sample keeps the walk on the same side of a seam.
    if col.get("locs"):
        best = 0
        for i, value in enumerate(arc):
            if abs(value - at) < abs(arc[best] - at):
                best = i
        hint = col["locs"][best].face
    loc = mesh.locate(point, near_face=hint)
    return loc, height


def open_end_nearest(mesh, columns, limit):
    """Nearest open start for each open end, and the reverse, under `limit`.

    A start on the bottom rim and an end on the top rim are not candidates.
    The pool is exactly `columns`: callers that only want some pieces pass
    only those pieces. Distance is the geodesic, and a chord already at
    least `limit` long is not shorter on the surface.
    """
    ends = [col for col in columns if not col["endOnTop"]]
    starts = [col for col in columns if not col["startOnBottom"]]
    nearest_start = {}
    nearest_end = {}

    def consider(src, pool, src_point, key_of_pool):
        if not pool:
            return None
        field = None
        best = None
        for other in pool:
            if other["id"] == src["id"]:
                continue
            target = other["locs"][0] if key_of_pool == "start" else other["locs"][-1]
            chord = dist(src_point, target.point)
            if chord >= limit:
                continue
            if field is None:
                origin = src["locs"][-1] if key_of_pool == "start" else src["locs"][0]
                field = GeodesicField(mesh, origin, limit)
            gap = field.distance_to_location(target)
            if gap >= limit:
                continue
            if best is None or gap < best[0] - 1e-8 or (abs(gap - best[0]) <= 1e-8 and other["id"] < best[1]):
                best = (gap, other["id"], other)
        return best

    for col in ends:
        hit = consider(col, starts, col["locs"][-1].point, "start")
        if hit is not None:
            nearest_start[col["id"]] = hit
    for col in starts:
        hit = consider(col, ends, col["locs"][0].point, "end")
        if hit is not None:
            nearest_end[col["id"]] = hit
    return nearest_start, nearest_end


def finishing_joins(mesh, heights, columns, limit=None):
    """Mutual nearest open end/start pairs closer than `limit` on the surface.

    `limit` defaults to 1.5*unitH. A start on the bottom rim and an end on
    the top rim are not candidates. They already terminate on the model
    boundary. Side-seam endpoints stay candidates, on the bank their own
    column occupies. The bridge is the geodesic. A pair whose joined heights
    would not stay monotone is refused and reported.
    """
    if limit is None:
        limit = JOIN_TOL
    nearest_start, nearest_end = open_end_nearest(mesh, columns, limit)

    accepted = []
    refused = []
    by_id = {col["id"]: col for col in columns}
    for end_id, (gap, start_id, _start) in nearest_start.items():
        back = nearest_end.get(start_id)
        if back is None or back[1] != end_id:
            continue
        if abs(back[0] - gap) > 1e-5:
            gap = min(gap, back[0])
        left = by_id[end_id]
        right = by_id[start_id]
        field = GeodesicField(mesh, left["locs"][-1], limit + 1e-4)
        distance = field.distance_to_location(right["locs"][0])
        path = field.path_to_location(right["locs"][0])
        path_error = abs(polyline_length(path) - distance)
        interior = path[1:-1] if len(path) >= 2 else []
        bridge_h = []
        hint = left["locs"][-1].face
        for point in interior:
            loc = mesh.locate(point, near_face=hint)
            bridge_h.append(sample_height(mesh, heights, loc))
            hint = loc.face
        joined_h = left["h"] + bridge_h + right["h"]
        record = {
            "from": list(left["sources"]),
            "to": list(right["sources"]),
            "fromId": left["id"],
            "toId": right["id"],
            "distance": distance,
            "chord": dist(left["pts"][-1], right["pts"][0]),
            "height": [left["h"][-1], right["h"][0]],
            "bridgePoints": len(interior),
            "pathError": path_error,
        }
        if path_error > 1e-3 * max(1.0, distance):
            record["reason"] = "geodesic bridge did not reconstruct"
            refused.append(record)
            continue
        if not monotone(joined_h):
            record["reason"] = "joined heights would not stay monotone"
            refused.append(record)
            continue
        record["bridge"] = interior
        record["bridgeH"] = bridge_h
        accepted.append(record)

    accepted.sort(key=lambda item: (item["fromId"], item["toId"]))
    return accepted, refused


def merge_joins(columns, accepted):
    nxt = {}
    prv = {}
    bridge = {}
    for pair in accepted:
        if pair["fromId"] in nxt or pair["toId"] in prv:
            raise SystemExit("finishing join is not a matching")
        nxt[pair["fromId"]] = pair["toId"]
        prv[pair["toId"]] = pair["fromId"]
        bridge[pair["fromId"]] = pair
    by_id = {col["id"]: col for col in columns}
    # A cycle would return height to an earlier column. Drop the longest edge.
    dropped = []
    seen_nodes = set()
    for col in columns:
        node = col["id"]
        if node in seen_nodes:
            continue
        stack = []
        stack_set = set()
        while node is not None and node not in seen_nodes:
            if node in stack_set:
                cycle = stack[stack.index(node) :]
                longest = max(cycle, key=lambda item: bridge[item]["distance"])
                dropped.append(dict(bridge[longest]))
                victim = longest
                del nxt[victim]
                del prv[bridge[victim]["toId"]]
                del bridge[victim]
                break
            stack.append(node)
            stack_set.add(node)
            node = nxt.get(node)
        seen_nodes.update(stack)

    merged = []
    used = set()
    for col in columns:
        if col["id"] in used or col["id"] in prv:
            continue
        node = col["id"]
        pts = list(by_id[node]["pts"])
        hs = list(by_id[node]["h"])
        sources = list(by_id[node]["sources"])
        used.add(node)
        while node in nxt:
            link = bridge[node]
            nxt_id = nxt[node]
            for point, height in zip(link["bridge"], link["bridgeH"]):
                if dist(pts[-1], point) > 1e-8:
                    pts.append(point)
                    hs.append(height)
            piece = by_id[nxt_id]
            if dist(pts[-1], piece["pts"][0]) <= 1e-6:
                pts.extend(piece["pts"][1:])
                hs.extend(piece["h"][1:])
            else:
                pts.extend(piece["pts"])
                hs.extend(piece["h"])
            sources.extend(piece["sources"])
            used.add(nxt_id)
            node = nxt_id
        if not monotone(hs):
            raise SystemExit(f"merged column {sources} lost monotonicity after an accepted join")
        merged.append({"pts": pts, "h": hs, "sources": sources})
    cleaned = []
    for pair in dropped:
        record = {k: v for k, v in pair.items() if k not in ("bridge", "bridgeH")}
        record["reason"] = "join would close a cycle"
        cleaned.append(record)
    return merged, cleaned


def assign_ids(columns):
    for i, col in enumerate(columns):
        col["id"] = i
    return columns


def plan_retreat(mesh, columns, index):
    """Retreat every free endpoint against the columns as they stand after joins.

    Plans are simultaneous: moving one tip does not open a gap that saves its
    neighbor. An endpoint already at clearance stays. A rim endpoint stays.
    If the walk reaches the far end and is still too close, or the two walks
    consume the column, the column is deleted.
    """
    plans = []
    for col in columns:
        total = arc_of(col["pts"])[-1]
        low = walk_retreat(mesh, col, index, "low", total)
        high = walk_retreat(mesh, col, index, "high", total)
        plans.append((low, high, total))
    return plans


def walk_retreat(mesh, col, index, end, total):
    if end == "low" and col["startOnBottom"]:
        return {"end": "low", "arc": 0.0, "before": None, "after": None, "kind": "rim"}
    if end == "high" and col["endOnTop"]:
        return {"end": "high", "arc": 0.0, "before": None, "after": None, "kind": "rim"}

    def at(offset):
        target = offset if end == "low" else total - offset
        target = min(max(target, 0.0), total)
        loc, _height = column_at(mesh, col, target)
        return loc

    start = surface_clearance(mesh, at(0.0), index, col["id"], CLEAR)
    if start >= CLEAR - 1e-6:
        return {"end": end, "arc": 0.0, "before": start, "after": start, "kind": "clear"}
    step = 0.05
    prev = 0.0
    offset = step
    found = None
    while offset < total - MIN_KEEP:
        gap = surface_clearance(mesh, at(offset), index, col["id"], CLEAR)
        if gap >= CLEAR - 1e-6:
            lo, hi = prev, offset
            for _ in range(18):
                mid = 0.5 * (lo + hi)
                if surface_clearance(mesh, at(mid), index, col["id"], CLEAR) >= CLEAR - 1e-6:
                    hi = mid
                else:
                    lo = mid
            found = hi
            break
        prev = offset
        offset += step
    if found is None:
        far = surface_clearance(mesh, at(max(0.0, total - MIN_KEEP)), index, col["id"], CLEAR)
        if far >= CLEAR - 1e-6:
            found = max(0.0, total - MIN_KEEP)
        else:
            return {"end": end, "arc": total, "before": start, "after": far, "kind": "fail"}
    after = surface_clearance(mesh, at(found), index, col["id"], CLEAR)
    kind = "move" if found > 1e-4 else "clear"
    return {"end": end, "arc": found, "before": start, "after": after, "kind": kind}


def apply_retreat(columns, plans):
    kept = []
    deleted = []
    moved = []
    for col, (low, high, total) in zip(columns, plans):
        fail = low["kind"] == "fail" or high["kind"] == "fail" or low["arc"] + high["arc"] > total - MIN_KEEP
        record = {
            "sources": list(col["sources"]),
            "low": {k: low[k] for k in ("arc", "before", "after", "kind")},
            "high": {k: high[k] for k in ("arc", "before", "after", "kind")},
            "length": total,
        }
        if fail:
            record["reason"] = "retreat could not reach 0.5*unitW"
            record["pts"] = col["pts"]
            record["h"] = col["h"]
            deleted.append(record)
            continue
        updated = col
        if low["arc"] > 1e-4 or high["arc"] > 1e-4:
            updated = trim_column(col, low["arc"], high["arc"])
            if updated is None or not monotone(updated["h"]):
                record["reason"] = "retreat could not reach 0.5*unitW"
                record["pts"] = col["pts"]
                record["h"] = col["h"]
                deleted.append(record)
                continue
            if low["kind"] == "move":
                moved.append({"sources": list(col["sources"]), "end": "low", "arc": low["arc"], "before": low["before"], "after": low["after"]})
            if high["kind"] == "move":
                moved.append({"sources": list(col["sources"]), "end": "high", "arc": high["arc"], "before": high["before"], "after": high["after"]})
        kept.append(updated)
    return kept, deleted, moved


def close_fraction(mesh, col, index):
    total = arc_of(col["pts"])[-1]
    if total <= MIN_KEEP:
        return 0.0, total
    step = min(0.05, total / 25.0)
    samples = []
    t = 0.0
    while t < total - 1e-8:
        samples.append(t)
        t += step
    samples.append(total)

    def is_close(target):
        loc, _height = column_at(mesh, col, target)
        return surface_clearance(mesh, loc, index, col["id"], CLEAR) < CLEAR - 1e-6

    flags = [is_close(target) for target in samples]
    measure = 0.0
    for i in range(len(samples) - 1):
        span = samples[i + 1] - samples[i]
        if flags[i] and flags[i + 1]:
            measure += span
            continue
        if flags[i] == flags[i + 1]:
            continue
        lo, hi = samples[i], samples[i + 1]
        left_close = flags[i]
        for _ in range(14):
            mid = 0.5 * (lo + hi)
            if is_close(mid) == left_close:
                lo = mid
            else:
                hi = mid
        measure += (lo - samples[i]) if left_close else (samples[i + 1] - hi)
    return measure, total


def drop_close(mesh, columns, index):
    kept = []
    deleted = []
    fractions = []
    for col in columns:
        measure, total = close_fraction(mesh, col, index)
        fraction = 0.0 if total <= MIN_KEEP else measure / total
        fractions.append({"sources": list(col["sources"]), "closeLength": measure, "length": total, "fraction": fraction})
        if fraction > CLOSE_FRACTION + 1e-8:
            deleted.append(
                {
                    "sources": list(col["sources"]),
                    "reason": "closer than 0.5*unitW over more than 1/5 of its length",
                    "closeLength": measure,
                    "length": total,
                    "fraction": fraction,
                    "pts": col["pts"],
                    "h": col["h"],
                }
            )
        else:
            col["closeLength"] = measure
            col["closeFraction"] = fraction
            kept.append(col)
    return kept, deleted, fractions


def probe_seam_pairs(mesh, columns, log=print):
    """Surface distance of the five tips that sit on or off the side seam.

    These are measured after the walk has placed every sample, so a tip that
    used to jump to the other copy now keeps its own face.
    """
    by_source = {}
    for column in columns:
        if len(column.get("sources") or []) == 1:
            by_source[column["sources"][0]] = column
    pairs = (
        (90, "high", 112, "low"),
        (96, "high", 53, "low"),
        (108, "high", 96, "low"),
        (102, "high", 103, "low"),
        (105, "high", 64, "low"),
    )
    rows = []
    for source_a, end_a, source_b, end_b in pairs:
        left = by_source.get(source_a)
        right = by_source.get(source_b)
        if left is None or right is None:
            continue
        loc_a = left["locs"][-1] if end_a == "high" else left["locs"][0]
        loc_b = right["locs"][-1] if end_b == "high" else right["locs"][0]
        field = GeodesicField(mesh, loc_a, max(JOIN_TOL, 160.0))
        distance = field.distance_to_location(loc_b)
        row = {
            "from": [source_a],
            "to": [source_b],
            "fromEnd": end_a,
            "toEnd": end_b,
            "fromFace": loc_a.face,
            "toFace": loc_b.face,
            "distance": distance,
            "chord": dist(loc_a.point, loc_b.point),
            "withinJoin": distance < JOIN_TOL,
        }
        rows.append(row)
        log(
            f"seam tip {source_a} {end_a} face {loc_a.face} -> {source_b} {end_b} "
            f"face {loc_b.face}: {distance:.4f}"
        )
    return rows


def finish_columns(mesh, heights, columns, rims, log=print):
    before = len(columns)
    embed_stats = embed(mesh, columns, rims)
    log(f"embedded {before} columns, max snap gap {embed_stats['maxGap']:.6g}, segments {embed_stats['segments']}")
    probes = probe_seam_pairs(mesh, columns, log)
    accepted, refused = finishing_joins(mesh, heights, columns)
    log(f"finishing joins {len(accepted)}, refused {len(refused)}")
    merged, dropped = merge_joins(columns, accepted)
    refused.extend(dropped)
    assign_ids(merged)
    embed(mesh, merged, rims)
    index = SegmentIndex(merged)
    log(f"retreat on {len(merged)} columns")
    plans = plan_retreat(mesh, merged, index)
    kept, deleted_retreat, moved = apply_retreat(merged, plans)
    assign_ids(kept)
    embed(mesh, kept, rims)
    index = SegmentIndex(kept)
    log(f"closeness on {len(kept)} columns")
    kept, deleted_close, fractions = drop_close(mesh, kept, index)
    assign_ids(kept)
    return {
        "before": before,
        "afterJoins": len(merged),
        "after": len(kept),
        "kept": kept,
        "joins": [{k: v for k, v in pair.items() if k not in ("bridge", "bridgeH")} for pair in accepted],
        "refused": refused,
        "seamTipDistances": probes,
        "retreated": moved,
        "deletedRetreat": deleted_retreat,
        "deletedClose": deleted_close,
        "closeFractions": fractions,
        "embed": embed_stats,
    }


def write_obj(path, polylines, header):
    lines = list(header)
    index = 1
    for poly in polylines:
        start = index
        for point in poly:
            lines.append(f"v {point[0]:.8f} {point[1]:.8f} {point[2]:.8f}")
            index += 1
        for i in range(len(poly) - 1):
            lines.append(f"l {start + i} {start + i + 1}")
    Path(path).write_text("\n".join(lines) + "\n")


def sha256(path):
    digest = hashlib.sha256()
    digest.update(Path(path).read_bytes())
    return digest.hexdigest()


def rel(path):
    try:
        return Path(path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def load_input(split, cross, height_path):
    verts, faces = load_mesh(split / "root_mesh.obj")
    heights = [float(line) for line in Path(height_path).read_text().splitlines() if line.strip()]
    if len(heights) != len(verts):
        raise SystemExit(f"uncut height has {len(heights)} values for {len(verts)} vertices")
    mesh = SurfaceMesh(verts, faces, cell=2.0)
    chains = json.loads((cross / "chains.json").read_text())["chains"]
    buckets = {}
    for name in ("C0", "C1", "C2", "C3", "C4"):
        polys, runs = parse_polylines((cross / "smoothed" / f"{name}.obj").read_text())
        samples = [float(line) for line in (cross / "smoothed" / f"{name}_height.txt").read_text().splitlines() if line.strip()]
        buckets[name] = (polys, runs, samples)
    columns = []
    for chain in chains:
        pts = []
        hs = []
        for item in chain["columns"]:
            polys, runs, samples = buckets[item["bucket"]]
            poly = polys[item["column"]]
            indices = runs[item["column"]]
            part_h = [samples[i] for i in indices]
            if pts and dist(pts[-1], poly[0]) <= 1e-6:
                pts.extend(poly[1:])
                hs.extend(part_h[1:])
            else:
                pts.extend(poly)
                hs.extend(part_h)
        if hs[-1] < hs[0]:
            pts.reverse()
            hs.reverse()
        columns.append({"id": chain["id"], "pts": pts, "h": hs, "sources": [chain["id"]]})
    return mesh, heights, columns


def render_summary(payload):
    lines = [
        "# Column finish",
        "",
        payload["decision"],
        "",
        "## Run",
        "",
        f"- Entry: `{payload['entry']}`",
        f"- Input: `{payload['input']}`",
        f"- Join threshold: {JOIN_TOL} = {JOIN_FACTOR} * unitH, unitH = {UNIT_H}, strict surface distance",
        f"- Clearance: {CLEAR} = 0.5 * unitW, unitW = {UNIT_W}",
        f"- Close fraction: more than {CLOSE_FRACTION} of the column's own arc length",
        "",
        "## Counts",
        "",
        f"- Chains before: {payload['before']}",
        f"- Finishing joins: {payload['joins']}",
        f"- Joins refused: {payload['joinsRefused']}",
        f"- Chains after joins: {payload['afterJoins']}",
        f"- Endpoints retreated: {payload['endpointsRetreated']}",
        f"- Columns deleted because retreat could not reach 0.5*unitW: {payload['deletedRetreat']}",
        f"- Columns deleted by the 1/5 closeness check: {payload['deletedClose']}",
        f"- Chains after: {payload['after']}",
        "",
        "## Refused joins",
        "",
    ]
    if not payload["refused"]:
        lines.append("None.")
    for item in payload["refused"]:
        lines.append(
            f"- {item['from']} -> {item['to']}: {item['reason']}, surface distance {item.get('distance', float('nan')):.4f}, "
            f"heights {item.get('height')}"
        )
    lines.extend(["", "## Accepted joins", ""])
    compared = {tuple(item["from"] + item["to"]): item for item in payload.get("joinPairsCompared") or []}
    if not payload["joinPairs"]:
        lines.append("None.")
    for item in payload["joinPairs"]:
        key = tuple(list(item["from"]) + list(item["to"]))
        mark = "new at 1.5*unitH" if compared.get(key, {}).get("newSinceHalfUnitH") else "already connected at 0.5*unitH"
        lines.append(
            f"- {item['from']} -> {item['to']}: surface distance {item['distance']:.4f} ({mark})"
        )
    lines.extend(["", "## Joins new at 1.5*unitH", ""])
    fresh = payload.get("newJoins") or []
    if not fresh:
        lines.append("None. Every accepted pair was already connected at 0.5*unitH.")
    for item in fresh:
        lines.append(
            f"- {item['from']} -> {item['to']}: surface distance {item['distance']:.4f}"
        )
    lines.extend(["", "## Retreat", ""])
    if not payload["retreatedDetail"]:
        lines.append("No endpoint moved.")
    for item in payload["retreatedDetail"]:
        lines.append(
            f"- sources {item['sources']} {item['end']}: arc {item['arc']:.4f}, clearance {item['before']:.4f} -> {item['after']:.4f}"
        )
    lines.append("")
    return "\n".join(lines) + "\n"


def decision_text():
    return (
        "Input geometry is the smoothed cross-bucket chains "
        "(smoothed/C*.obj and the sibling height files, assembled in chains.json order, "
        "low uncut height to high). The uncut height field is height_field_uncut.txt on root_mesh.obj, "
        "the same vertex order as the open-boundary mesh. "
        "Finishing connection measures surface distance, the geodesic on that mesh, "
        "between one column's high end and another column's low start. "
        "Mutual nearest is only among those endpoints. "
        "The surface distance has to be strictly under 1.5*unitH. unitH is 2, so the limit is 3. "
        "A start that already lies on the bottom rim, and an end that already lies on the top rim, "
        "are not candidates: those tips terminate on the model boundary, and the retreat step "
        "also leaves them in place. "
        "Column samples are located by walking from an interior sample. "
        "A tip on the side seam stays on the face reached from that walk, "
        "even when the other copy of the seam is a few 1e-7 closer. "
        "Side-seam endpoints stay candidates. "
        "The gap is bridged by the geodesic. Edge crossings are inserted so the polyline stays on the mesh. "
        "A pair is refused, and reported, when the joined uncut heights would not stay monotone "
        "at prominence 0.02. "
        "Clearance of a point is the geodesic from that point to the nearest point of any other column, "
        "not the straight chord. The chord is only a lower bound: when it is already at least 0.5*unitW, "
        "the surface distance is too and the geodesic is not computed. "
        "unitW is a length on the surface, and the same mesh distance is used for the join, "
        "so a fold or the open side seam cannot make two columns look crowded when the walk between them is long. "
        "Retreat is planned against the joined columns before any endpoint moves. "
        "An endpoint on the top or bottom rim does not move. "
        "Any other endpoint closer than 0.5*unitW walks back along its own column to the first place "
        "its surface clearance reaches 0.5*unitW. "
        "If the walk reaches the far end and is still too close, or the two walks consume the column, the column is deleted. "
        "The closeness check then runs on the columns that remain. "
        "A column is deleted when the portion of its own arc length that stays closer than 0.5*unitW "
        "to some other remaining column is more than one fifth. A single touching point has no length."
    )


def run_bunny(split, cross, height_path, out):
    mesh, heights, columns = load_input(split, cross, height_path)
    rims = boundary_rims(mesh, heights)
    result = finish_columns(mesh, heights, columns, rims)
    out.mkdir(parents=True, exist_ok=True)
    kept_polys = [col["pts"] for col in result["kept"]]
    kept_h = [value for col in result["kept"] for value in col["h"]]
    header = [
        "# finished columns after cross-bucket connection",
        "# low uncut height to high; bridges are geodesic samples on the root mesh",
    ]
    for col in result["kept"]:
        header.append(f"# column {col['id']}: sources {' '.join(str(s) for s in col['sources'])}")
    write_obj(out / "chains.obj", kept_polys, header)
    (out / "chains_height.txt").write_text("\n".join(f"{value:.10g}" for value in kept_h) + "\n")
    removed = result["deletedRetreat"] + result["deletedClose"]
    write_obj(
        out / "removed.obj",
        [item["pts"] for item in removed],
        ["# columns deleted by retreat or by the 1/5 closeness check"]
        + [
            f"# {item['reason']}: sources {' '.join(str(s) for s in item['sources'])}"
            for item in removed
        ],
    )
    bridges = []
    # Bridge polylines are recovered from the join records' endpoints in the kept columns.
    # The accepted join list no longer stores the interior samples; write them from the
    # kept geometry by recording bridges before stripping. They were stripped in finish.
    # Re-read is unnecessary: store bridges on the result if present.
    chain_records = []
    for col in result["kept"]:
        chain_records.append(
            {
                "id": col["id"],
                "sources": col["sources"],
                "length": arc_of(col["pts"])[-1],
                "lowHeight": col["h"][0],
                "highHeight": col["h"][-1],
                "startOnBottom": col["startOnBottom"],
                "endOnTop": col["endOnTop"],
                "startRimDist": col["startRimDist"],
                "endRimDist": col["endRimDist"],
                "closeLength": col.get("closeLength", 0.0),
                "closeFraction": col.get("closeFraction", 0.0),
                "vertices": len(col["pts"]),
            }
        )
    def clean_deleted(item):
        return {k: v for k, v in item.items() if k not in ("pts", "h")}

    payload = {
        "entry": "python3 scripts/finish-connected-columns.py",
        "input": rel(cross),
        "heightField": rel(height_path),
        "mesh": rel(split / "root_mesh.obj"),
        "decision": decision_text(),
        "parameters": {
            "unitH": UNIT_H,
            "unitW": UNIT_W,
            "joinFactor": JOIN_FACTOR,
            "joinTolerance": JOIN_TOL,
            "joinToleranceExpression": "1.5 * unitH",
            "clearance": CLEAR,
            "closeFraction": CLOSE_FRACTION,
            "prominence": PROM,
            "rimOn": RIM_ON,
            "distance": "geodesic on root_mesh, capped at the threshold",
            "clearanceDistance": "geodesic from the point to the nearest embedded point of any other column",
            "rimRule": "starts on the bottom rim and ends on the top rim are not join candidates and are not retreated",
        },
        "before": result["before"],
        "afterJoins": result["afterJoins"],
        "after": result["after"],
        "joins": len(result["joins"]),
        "joinsRefused": len(result["refused"]),
        "endpointsRetreated": len(result["retreated"]),
        "deletedRetreat": len(result["deletedRetreat"]),
        "deletedClose": len(result["deletedClose"]),
        "embed": result["embed"],
        "joinPairs": result["joins"],
        "refused": result["refused"],
        "seamTipDistances": result["seamTipDistances"],
        "retreatedDetail": result["retreated"],
        "deletedRetreatDetail": [clean_deleted(item) for item in result["deletedRetreat"]],
        "deletedCloseDetail": [clean_deleted(item) for item in result["deletedClose"]],
        "chains": chain_records,
        "inputsRewritten": False,
        "previousJoinTolerance": 1.0,
        "previousJoinPairs": [
            {"from": [90], "to": [112]},
            {"from": [102], "to": [103]},
        ],
    }
    previous = {tuple(item["from"] + item["to"]) for item in payload["previousJoinPairs"]}
    current = []
    for pair in result["joins"]:
        key = tuple(list(pair["from"]) + list(pair["to"]))
        current.append(
            {
                "from": pair["from"],
                "to": pair["to"],
                "distance": pair["distance"],
                "newSinceHalfUnitH": key not in previous,
            }
        )
    payload["joinPairsCompared"] = current
    payload["newJoins"] = [item for item in current if item["newSinceHalfUnitH"]]
    (out / "summary.json").write_text(json.dumps(payload, indent=2) + "\n")
    (out / "summary.md").write_text(render_summary(payload))
    (out / "chains.json").write_text(json.dumps({"chains": chain_records}, indent=2) + "\n")
    return payload


def grid_mesh(nx, ny, x1, y1):
    pts = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            pts.append((x1 * i / nx, y1 * j / ny, 0.0))
    faces = []

    def idx(i, j):
        return j * (nx + 1) + i

    for j in range(ny):
        for i in range(nx):
            a, b, c, d = idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)
            faces.extend([(a, b, c), (a, c, d)])
    heights = [point[1] / y1 for point in pts]
    return pts, faces, heights


def col(cid, pts, y1, sources=None):
    return {
        "id": cid,
        "pts": [tuple(p) for p in pts],
        "h": [p[1] / y1 for p in pts],
        "sources": [cid] if sources is None else sources,
    }


def run_self_tests():
    geodesic_self_tests()
    # The tip is 4e-7 onto the other copy of the seam. The walk starts in
    # the interior and the tip has to stay on the first lip.
    shift = 4.0e-7
    lip_pts = [
        (0.0, 0.0, 0.0),
        (0.0, 1.0, 0.0),
        (-1.0, 0.5, 0.0),
        (0.0, 0.0, shift),
        (0.0, 1.0, shift),
        (1.0, 0.5, shift),
    ]
    lip_mesh = SurfaceMesh(lip_pts, [(0, 1, 2), (3, 4, 5)], cell=1.0)
    stayed = snap_points(lip_mesh, [(-0.2, 0.5, 0.0), (0.0, 0.5, shift)])
    assert stayed[0].face == 0 and stayed[1].face == 0, (stayed[0].face, stayed[1].face)
    pts, faces, heights = grid_mesh(12, 16, 24.0, 32.0)
    mesh = SurfaceMesh(pts, faces, cell=2.0)
    rims = boundary_rims(mesh, heights)

    def go(columns):
        copied = [{**c, "pts": list(c["pts"]), "h": list(c["h"]), "sources": list(c["sources"])} for c in columns]
        return finish_columns(mesh, heights, copied, rims, log=lambda *_args, **_kwargs: None)

    y1 = 32.0
    joined = go(
        [
            col(0, [(1, 2, 0), (1, 4, 0)], y1),
            col(1, [(1, 4.4, 0), (1, 7, 0)], y1),
        ]
    )
    assert joined["joins"] and len(joined["joins"]) == 1, joined["joins"]
    assert joined["after"] == 1, joined["after"]
    assert monotone(joined["kept"][0]["h"])
    assert abs(joined["joins"][0]["distance"] - 0.4) < 1e-3

    # A gap between the old 0.5*unitH limit and the current 1.5*unitH limit joins.
    wider = go(
        [
            col(0, [(2, 2, 0), (2, 6, 0)], y1),
            col(1, [(2, 8.5, 0), (2, 14, 0)], y1),
        ]
    )
    assert len(wider["joins"]) == 1, wider["joins"]
    assert wider["after"] == 1
    assert abs(wider["joins"][0]["distance"] - 2.5) < 2e-2
    assert monotone(wider["kept"][0]["h"])

    # The comparison is strict. A chord of exactly 1.5*unitH is not a join.
    exact = go(
        [
            col(0, [(4, 2, 0), (4, 6, 0)], y1),
            col(1, [(4, 9.0, 0), (4, 14, 0)], y1),
        ]
    )
    assert exact["joins"] == [] or len(exact["joins"]) == 0
    assert exact["after"] == 2

    refused = go(
        [
            col(0, [(3, 2, 0), (3, 10, 0)], y1),
            col(1, [(3, 9.2, 0), (3, 12, 0)], y1),
        ]
    )
    assert refused["joins"] == [] or len(refused["joins"]) == 0
    assert len(refused["refused"]) == 1, refused["refused"]
    assert "monotone" in refused["refused"][0]["reason"]
    assert refused["after"] == 2

    mutual = go(
        [
            col(0, [(6, 1, 0), (6, 4, 0)], y1),
            col(1, [(6.15, 1, 0), (6.15, 4, 0)], y1),
            col(2, [(6.1, 4.25, 0), (6.1, 7, 0)], y1),
        ]
    )
    assert len(mutual["joins"]) == 1, mutual["joins"]
    assert mutual["joins"][0]["from"] == [1] and mutual["joins"][0]["to"] == [2]

    rim = go(
        [
            col(0, [(8, 20, 0), (8, 32, 0)], y1),
            col(1, [(8.4, 32, 0), (10, 32, 0)], y1),
        ]
    )
    assert rim["joins"] == [] or len(rim["joins"]) == 0
    assert rim["refused"] == [] or len(rim["refused"]) == 0
    assert rim["after"] == 2

    retreated = go(
        [
            col(0, [(14, 2, 0), (14, 12, 0)], y1),
            col(1, [(14.4, 11, 0), (14.4, 13, 0)], y1),
        ]
    )
    main = next(col for col in retreated["kept"] if 0 in col["sources"])
    assert any(item["sources"] == [0] and item["end"] == "high" and item["arc"] > 1.0 for item in retreated["retreated"]), retreated["retreated"]
    assert main["pts"][-1][1] < 11.0
    # The stub's own high end is crowded by the long column and may move or be deleted.
    assert all(item["end"] != "low" or item["sources"] != [0] for item in retreated["retreated"])

    crowded = go(
        [
            col(0, [(18, 4, 0), (18, 9, 0)], y1),
            col(1, [(18.4, 4, 0), (18.4, 9, 0)], y1),
        ]
    )
    assert crowded["after"] == 0, crowded["after"]
    assert len(crowded["deletedRetreat"]) == 2

    close = go(
        [
            col(0, [(5, 0, 0), (5, 32, 0)], y1),
            col(
                1,
                [(0, 5, 0), (0, 10, 0), (5.5, 10, 0), (5.5, 13, 0), (0, 13, 0), (0, 18, 0)],
                y1,
            ),
        ]
    )
    deleted_sources = [item["sources"] for item in close["deletedClose"]]
    kept_sources = [col["sources"] for col in close["kept"]]
    assert [1] in deleted_sources, (deleted_sources, close["closeFractions"])
    assert [0] in kept_sources, (kept_sources, close["closeFractions"])
    fraction = next(item for item in close["closeFractions"] if item["sources"] == [0])
    assert fraction["fraction"] <= CLOSE_FRACTION + 1e-8, fraction


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("--split", type=Path, default=ROOT / "experiments" / "bunny-height-cylinder-split")
    parser.add_argument("--cross", type=Path, default=None)
    parser.add_argument(
        "--height",
        type=Path,
        default=ROOT / "experiments" / "bunny-exp-open-boundary-stripes" / "height_field_uncut.txt",
    )
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    run_self_tests()
    if args.self_test:
        print("self-test ok")
        return 0
    cross = args.cross or (args.split / "cross-bucket-columns")
    out = args.out or (args.split / "column-finish")
    watched = [
        cross / "chains.json",
        cross / "chains.obj",
        args.split / "root_mesh.obj",
        args.height,
    ]
    for name in ("C0", "C1", "C2", "C3", "C4"):
        watched.append(cross / "smoothed" / f"{name}.obj")
        watched.append(cross / "smoothed" / f"{name}_height.txt")
    before = {path: sha256(path) for path in watched}
    payload = run_bunny(args.split, cross, args.height, out)
    changed = [rel(path) for path in watched if sha256(path) != before[path]]
    if changed:
        raise SystemExit(f"finish rewrote inputs: {changed}")
    print(
        f"chains {payload['before']} -> {payload['after']}  joins {payload['joins']}  "
        f"refused {payload['joinsRefused']}  retreated {payload['endpointsRetreated']}  "
        f"retreat-deleted {payload['deletedRetreat']}  close-deleted {payload['deletedClose']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
