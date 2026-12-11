#!/usr/bin/env python3
"""Connect columns across adjacent height-cylinder buckets.

The height split writes buckets C0, C1, ... and one open cut curve between
each consecutive pair. This module does not cut the mesh, rebuild stripes,
or rerun per-bucket column optimization. It only reads those results and
writes a new folder.

Column source, per bucket, first file that exists:
  columns.obj, columns_polyline.obj, optimized_columns.obj, optimized_columns.txt
If none of those exist, the bucket isolines are the stand-in columns.
OBJ polylines are vertex runs: a contiguous block of `v` lines followed by
the `l` segments that cite only that block. Each `l` is an edge, not its
own column.

Height judgments use the uncut height field stored beside each bucket
(`height.txt`, one value per mesh vertex, in mesh order). Endpoint order,
which rim a tip lies on, and the height written next to the smoothed
geometry all come from that field. Mesh Y is not a height.

For the cut between Ci and Ci+1 (Ci's upper rim and Ci+1's lower rim, the
same curve), arc length starts at the first vertex of the cut polyline.
The split stores that end as the left seam and the last vertex as the right
seam. The two ends meet in space because the slit banks coincide; arc
length does not wrap around that point.

Pairing, in order:
  1. Project every column tip that lies on the cut. Pair tip A on Ci with
     tip B on Ci+1 only when B is A's nearest opposite tip AND A is B's
     nearest opposite tip. Distance is |sA - sB| along the cut. Mutual
     nearest neighbors are one-to-one. A tip whose nearest neighbor does
     not point back is not paired; that refused claim is reported.
  2. Drop mutual pairs whose along-cut distance is strictly greater than
     --threshold. The default is 0.5 * unitW. unitW is 2, the stripe
     spacing used by the column optimizer, so the default distance is 1.
     That limit is half a stripe spacing. It does not depend on
     measurements from any one model. Those tips stay unconnected.
  3. Among the pairs that remain, a crossing is two pairs whose order along
     the cut on Ci disagrees with their order on Ci+1. Unpair every pair
     that takes part in a crossing, then run mutual nearest neighbor again
     on the still-unpaired tips. Repeat until a pass has no crossing or
     makes no further progress. A pass that only reproduces the same
     crossing does not keep those pairs.
  4. Tips that are still unpaired stay on their own columns. They are new
     column starts or ends at this cut.

Stripe-phase smoothing runs after the matching is final and does not change
which columns are connected. The phase of a tip is its arc length on the
cut. For a connected pair with phases sA and sB the shared phase is

    s* = (sA + sB) / 2

and p* is the point at arc length s* on the cut. Both tips move to p*, so
the chain crosses the cut at one phase. Let d = p* - tip and let σ be the
column's polyline length. The blend length at that tip is

    L_eff = min(--blend-length, σ / 2)

with --blend-length default 4 (two nominal stripe spacings of 2). A sample
at distance t along the column from that tip is shifted by w(t) * d, where

    u = clamp(t / L_eff, 0, 1)
    w(t) = 1 - u^2 * (3 - 2u)

w(0) = 1, w(L_eff) = 0, and w has zero derivative at both ends. The two
ends of one column therefore never move the same sample. Unpaired tips are
not moved. Each shifted sample is then snapped to the closest point of the
bucket mesh when that snap is within 1 length unit; the output height is
the uncut field at the snap. The paired tip is forced back to p* so the
meeting point stays on the cut. Smoothed geometry is written under the
output folder. Inputs are not overwritten.
"""

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Stripe spacing. Same unitW as scripts/build-optimized-columns.py.
UNIT_W = 2.0
# Half a stripe. The pairing limit does not depend on one model.
DEFAULT_THRESHOLD = 0.5 * UNIT_W
DEFAULT_ON_CUT = 0.01
DEFAULT_HEIGHT_TOL = 1e-3
DEFAULT_BLEND = 4.0
SNAP_LIMIT = 1.0
COLUMN_FILENAMES = (
    "columns.obj",
    "columns_polyline.obj",
    "optimized_columns.obj",
    "optimized_columns.txt",
)
FALLBACK_FILENAME = "isolines.obj"


def add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def dist(a, b):
    return math.dist(a, b)


def arc_lengths(pts):
    arc = [0.0]
    for left, right in zip(pts, pts[1:]):
        arc.append(arc[-1] + dist(left, right))
    return arc


def point_at_arc(poly, arc, target):
    if not poly:
        raise SystemExit("cut curve is empty")
    if target <= 0.0:
        return poly[0]
    if target >= arc[-1]:
        return poly[-1]
    for i in range(1, len(arc)):
        if arc[i] + 1e-12 >= target:
            span = arc[i] - arc[i - 1]
            u = 0.0 if span <= 1e-15 else (target - arc[i - 1]) / span
            u = min(1.0, max(0.0, u))
            a, b = poly[i - 1], poly[i]
            return tuple(a[k] + (b[k] - a[k]) * u for k in range(3))
    return poly[-1]


def project_onto(point, poly, arc):
    """Closest point on an open polyline. Earliest segment wins a tie."""
    best_d = 1e300
    best_s = 0.0
    best_q = poly[0]
    for i in range(len(poly) - 1):
        a, b = poly[i], poly[i + 1]
        ab = sub(b, a)
        ap = sub(point, a)
        denom = dot(ab, ab)
        u = 0.0 if denom <= 1e-18 else max(0.0, min(1.0, dot(ap, ab) / denom))
        q = add(a, mul(ab, u))
        gap = dist(point, q)
        if gap < best_d:
            best_d = gap
            best_s = arc[i] + dist(a, q)
            best_q = q
    return best_d, best_s, best_q


def closest_point_triangle(p, a, b, c):
    ab, ac, ap = sub(b, a), sub(c, a), sub(p, a)
    d1, d2 = dot(ab, ap), dot(ac, ap)
    if d1 <= 0.0 and d2 <= 0.0:
        return a, (1.0, 0.0, 0.0)
    bp = sub(p, b)
    d3, d4 = dot(ab, bp), dot(ac, bp)
    if d3 >= 0.0 and d4 <= d3:
        return b, (0.0, 1.0, 0.0)
    vc = d1 * d4 - d3 * d2
    if vc <= 0.0 and d1 >= 0.0 and d3 <= 0.0:
        v = d1 / (d1 - d3)
        return add(a, mul(ab, v)), (1.0 - v, v, 0.0)
    cp = sub(p, c)
    d5, d6 = dot(ab, cp), dot(ac, cp)
    if d6 >= 0.0 and d5 <= d6:
        return c, (0.0, 0.0, 1.0)
    vb = d5 * d2 - d1 * d6
    if vb <= 0.0 and d2 >= 0.0 and d6 <= 0.0:
        w = d2 / (d2 - d6)
        return add(a, mul(ac, w)), (1.0 - w, 0.0, w)
    va = d3 * d6 - d5 * d4
    if va <= 0.0 and (d4 - d3) >= 0.0 and (d5 - d6) >= 0.0:
        w = (d4 - d3) / ((d4 - d3) + (d5 - d6))
        return add(b, mul(sub(c, b), w)), (0.0, 1.0 - w, w)
    denom = va + vb + vc
    v = vb / denom
    w = vc / denom
    u = 1.0 - v - w
    return add(a, add(mul(ab, v), mul(ac, w))), (u, v, w)


def smooth_weight(t, length):
    if length <= 1e-12:
        return 1.0 if t <= 1e-12 else 0.0
    if t >= length:
        return 0.0
    if t <= 0.0:
        return 1.0
    u = t / length
    return 1.0 - u * u * (3.0 - 2.0 * u)


def chain_paths(n, edges):
    """Order each path inside one vertex run. A branch is an error."""
    if not edges:
        return []
    adj = [[] for _ in range(n)]
    for a, b in edges:
        if a == b or not (0 <= a < n and 0 <= b < n):
            raise SystemExit("column edge leaves its vertex run or is a loop")
        adj[a].append(b)
        adj[b].append(a)
    for nbrs in adj:
        if len(nbrs) != len(set(nbrs)) or len(nbrs) > 2:
            raise SystemExit("column vertex run is branched or has a repeated edge")
    visited = set()
    paths = []

    def walk(start):
        path = [start]
        prev = None
        cur = start
        visited.add(start)
        while True:
            nxts = [j for j in adj[cur] if j != prev]
            if len(nxts) > 1:
                raise SystemExit("column vertex run is branched")
            if not nxts:
                break
            nxt = nxts[0]
            if nxt in visited:
                break
            path.append(nxt)
            visited.add(nxt)
            prev, cur = cur, nxt
        return path

    starts = [i for i in range(n) if len(adj[i]) == 1]
    seeds = starts if starts else [i for i in range(n) if adj[i]]
    for start in seeds:
        if start not in visited and adj[start]:
            path = walk(start)
            if len(path) >= 2:
                paths.append(path)
    return paths


def parse_polylines(text):
    """Group an OBJ into one polyline per vertex run, then per path in that run."""
    polylines = []
    extra_components = 0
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
            if len(parts) < 4:
                raise SystemExit("vertex line needs xyz")
            pts.append((float(parts[1]), float(parts[2]), float(parts[3])))
            vertex_base += 1
            i += 1
        local = []
        while i < len(lines) and lines[i].strip().startswith("l "):
            toks = lines[i].split()[1:]
            if len(toks) < 2:
                raise SystemExit("line segment needs two vertices")
            a = int(toks[0].split("/")[0])
            b = int(toks[1].split("/")[0])
            if not (start < a <= start + len(pts) and start < b <= start + len(pts)):
                raise SystemExit(f"segment {a} {b} leaves its vertex run")
            local.append((a - start - 1, b - start - 1))
            i += 1
        paths = chain_paths(len(pts), local)
        if len(paths) > 1:
            extra_components += len(paths) - 1
        for path in paths:
            polylines.append([pts[k] for k in path])
    return polylines, extra_components


def load_obj_polylines(path):
    return parse_polylines(path.read_text())


def load_mesh(path):
    verts = []
    faces = []
    for line in path.read_text().splitlines():
        if line.startswith("v "):
            parts = line.split()
            verts.append((float(parts[1]), float(parts[2]), float(parts[3])))
        elif line.startswith("f "):
            idx = tuple(int(tok.split("/")[0]) - 1 for tok in line.split()[1:])
            if len(idx) != 3:
                raise SystemExit(f"{path} has a non-triangle face")
            faces.append(idx)
    return verts, faces


def load_heights(path, n_verts):
    values = [float(line) for line in path.read_text().splitlines() if line.strip()]
    if len(values) != n_verts:
        raise SystemExit(f"{path} has {len(values)} heights for {n_verts} vertices")
    return values


class HeightMesh:
    """Uncut height sampled by closest-point barycentric interpolation."""

    def __init__(self, verts, faces, heights, cell=2.0):
        self.verts = verts
        self.faces = faces
        self.heights = heights
        self.cell = cell
        grid = {}
        for fi, (a, b, c) in enumerate(faces):
            xs = (verts[a][0], verts[b][0], verts[c][0])
            ys = (verts[a][1], verts[b][1], verts[c][1])
            zs = (verts[a][2], verts[b][2], verts[c][2])
            x0, x1 = int(math.floor(min(xs) / cell)), int(math.floor(max(xs) / cell))
            y0, y1 = int(math.floor(min(ys) / cell)), int(math.floor(max(ys) / cell))
            z0, z1 = int(math.floor(min(zs) / cell)), int(math.floor(max(zs) / cell))
            for x in range(x0, x1 + 1):
                for y in range(y0, y1 + 1):
                    for z in range(z0, z1 + 1):
                        grid.setdefault((x, y, z), []).append(fi)
        self.grid = grid

    def _eval_face(self, point, fi):
        a, b, c = self.faces[fi]
        q, w = closest_point_triangle(point, self.verts[a], self.verts[b], self.verts[c])
        weight = [max(0.0, value) for value in w]
        total = sum(weight)
        if total <= 1e-15:
            height = self.heights[a]
        else:
            ids = (a, b, c)
            height = sum(weight[k] / total * self.heights[ids[k]] for k in range(3))
        return dist(point, q), height, q

    def closest(self, point):
        base = tuple(int(math.floor(point[k] / self.cell)) for k in range(3))
        best = (1e300, None, None)
        seen = set()
        for rad in range(0, 16):
            for dx in range(-rad, rad + 1):
                for dy in range(-rad, rad + 1):
                    for dz in range(-rad, rad + 1):
                        if rad and max(abs(dx), abs(dy), abs(dz)) != rad:
                            continue
                        for fi in self.grid.get((base[0] + dx, base[1] + dy, base[2] + dz), ()):
                            if fi in seen:
                                continue
                            seen.add(fi)
                            gap, height, q = self._eval_face(point, fi)
                            if gap < best[0]:
                                best = (gap, height, q)
            if best[0] <= rad * self.cell:
                break
        if best[1] is None:
            raise SystemExit("height query missed every face")
        return best

    def closest_brute(self, point):
        best = (1e300, None, None)
        for fi in range(len(self.faces)):
            gap, height, q = self._eval_face(point, fi)
            if gap < best[0]:
                best = (gap, height, q)
        return best


def vertex_height_error(mesh):
    worst_d = 0.0
    worst_h = 0.0
    for index, point in enumerate(mesh.verts):
        gap, height, _q = mesh.closest(point)
        worst_d = max(worst_d, gap)
        worst_h = max(worst_h, abs(height - mesh.heights[index]))
    return worst_d, worst_h


def column_source(bucket_dir):
    for name in COLUMN_FILENAMES:
        path = bucket_dir / name
        if path.is_file():
            return path, "columns"
    path = bucket_dir / FALLBACK_FILENAME
    if not path.is_file():
        raise SystemExit(f"{bucket_dir} has no column file and no {FALLBACK_FILENAME}")
    return path, "isolines"


def orient_column(pts, heights):
    """Low uncut-height tip first. Equal tips keep file order."""
    if heights[-1] < heights[0]:
        return list(reversed(pts)), list(reversed(heights)), True
    return list(pts), list(heights), False


def smooth_column(pts, targets, blend, mesh):
    """Slide paired tips to the shared cut phase and blend the tail.

    `targets` maps 'low' or 'high' to the cut point p*. Returns the snapped
    polyline, uncut heights, the largest pre-snap distance to the mesh, and
    how many samples were left unsnapped because the closest face was not local.
    """
    arc = arc_lengths(pts)
    total = arc[-1]
    disp = [(0.0, 0.0, 0.0) for _ in pts]
    for end, target in targets.items():
        index = 0 if end == "low" else len(pts) - 1
        delta = sub(target, pts[index])
        length = min(blend, total * 0.5)
        for i in range(len(pts)):
            t = arc[i] if end == "low" else total - arc[i]
            weight = smooth_weight(t, length)
            disp[i] = add(disp[i], mul(delta, weight))
        disp[index] = delta
    moved = []
    heights = []
    max_before = 0.0
    refused = 0
    for i, (point, delta) in enumerate(zip(pts, disp)):
        shifted = add(point, delta)
        gap, height, snapped = mesh.closest(shifted)
        max_before = max(max_before, gap)
        forced = None
        if i == 0 and "low" in targets:
            forced = targets["low"]
        elif i == len(pts) - 1 and "high" in targets:
            forced = targets["high"]
        if forced is not None:
            _gap, height, _q = mesh.closest(forced)
            moved.append(forced)
            heights.append(height)
            continue
        if gap <= SNAP_LIMIT:
            moved.append(snapped)
        else:
            moved.append(shifted)
            refused += 1
        heights.append(height)
    return moved, heights, max_before, refused


def mutual_pairs(arc_a, arc_b, free_a, free_b):
    """Pairs where each tip is the other's nearest free opposite tip."""
    free_a = list(free_a)
    free_b = list(free_b)
    if not free_a or not free_b:
        return []

    def nearest(src_ids, src, dst_ids, dst):
        out = {}
        for i in src_ids:
            best = None
            for j in dst_ids:
                gap = abs(src[i] - dst[j])
                if best is None or gap < best[0] or (gap == best[0] and j < best[1]):
                    best = (gap, j)
            out[i] = best
        return out

    na = nearest(free_a, arc_a, free_b, arc_b)
    nb = nearest(free_b, arc_b, free_a, arc_a)
    pairs = []
    for i, (gap, j) in na.items():
        if nb[j][1] == i:
            pairs.append((i, j, gap))
    pairs.sort()
    return pairs


def crossing_indices(pairs, arc_a, arc_b):
    bad = set()
    for u in range(len(pairs)):
        ia, ib, _ga = pairs[u]
        for v in range(u + 1, len(pairs)):
            ja, jb, _gb = pairs[v]
            if (arc_a[ia] - arc_a[ja]) * (arc_b[ib] - arc_b[jb]) < 0.0:
                bad.add(u)
                bad.add(v)
    return bad


def resolve_matching(arc_a, arc_b, threshold, pair_fn=None):
    """Mutual nearest neighbor, then threshold, then crossing retries.

    Returns accepted pairs, threshold discards, crossing removals, and a
    short log. A pair is (index on A, index on B, along-cut distance).
    """
    propose = pair_fn or mutual_pairs
    free_a = set(range(len(arc_a)))
    free_b = set(range(len(arc_b)))
    accepted = []
    discarded = []
    cross_events = []
    seen = set()
    log = []
    while free_a and free_b:
        state = (tuple(sorted(free_a)), tuple(sorted(free_b)))
        if state in seen:
            log.append({"stop": "no_progress"})
            break
        seen.add(state)
        raw = list(propose(arc_a, arc_b, free_a, free_b))
        if not raw:
            log.append({"stop": "no_mutual"})
            break
        over = [pair for pair in raw if pair[2] > threshold]
        under = [pair for pair in raw if pair[2] <= threshold]
        for pair in over:
            discarded.append(pair)
            free_a.discard(pair[0])
            free_b.discard(pair[1])
        bad = crossing_indices(under, arc_a, arc_b)
        stable = [under[k] for k in range(len(under)) if k not in bad]
        crossed = [under[k] for k in range(len(under)) if k in bad]
        log.append(
            {
                "mutual": len(raw),
                "overThreshold": len(over),
                "stable": len(stable),
                "crossing": len(crossed),
            }
        )
        for pair in stable:
            accepted.append(pair)
            free_a.discard(pair[0])
            free_b.discard(pair[1])
        if not crossed:
            break
        cross_events.extend(crossed)
        if not stable:
            # The same mutual crossing is still the nearest assignment.
            log.append({"stop": "crossing_unchanged"})
            break
    accepted_keys = {(pair[0], pair[1]) for pair in accepted}
    removed = []
    seen_cross = set()
    for pair in cross_events:
        key = (pair[0], pair[1])
        if key in accepted_keys or key in seen_cross:
            continue
        seen_cross.add(key)
        removed.append(pair)
    return accepted, discarded, removed, log


def one_to_one(pairs):
    left = [pair[0] for pair in pairs]
    right = [pair[1] for pair in pairs]
    return len(left) == len(set(left)) and len(right) == len(set(right))


def has_crossing(pairs, arc_a, arc_b):
    return bool(crossing_indices(pairs, arc_a, arc_b))


def non_reciprocated(arc_a, arc_b):
    """Tips whose nearest opposite tip does not name them back."""
    if not arc_a or not arc_b:
        return 0, 0
    pairs = mutual_pairs(arc_a, arc_b, range(len(arc_a)), range(len(arc_b)))
    mutual_a = {pair[0] for pair in pairs}
    mutual_b = {pair[1] for pair in pairs}
    return len(arc_a) - len(mutual_a), len(arc_b) - len(mutual_b)


def spacing_stats(values):
    ordered = sorted(values)
    if len(ordered) < 2:
        return None
    gaps = [b - a for a, b in zip(ordered, ordered[1:])]
    gaps.sort()
    return {
        "n": len(ordered),
        "min": gaps[0],
        "median": gaps[len(gaps) // 2],
        "max": gaps[-1],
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
    path.write_text("\n".join(lines) + "\n")


def sha256(path):
    digest = hashlib.sha256()
    digest.update(path.read_bytes())
    return digest.hexdigest()


def rel(path, root):
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def discover(split):
    index = json.loads((split / "index.json").read_text())
    names = sorted(index["aliases"], key=lambda name: int(name[1:]))
    for name in names:
        if not name.startswith("C") or not name[1:].isdigit():
            raise SystemExit(f"unexpected bucket name {name}")
    cuts = sorted((split / "cuts").glob("round_*/level_set.obj"))
    heights = index["cut_heights"]
    if len(cuts) != len(heights) or len(names) != len(cuts) + 1:
        raise SystemExit(
            f"expected {len(names) - 1} cuts for {len(names)} buckets, found {len(cuts)} files and {len(heights)} heights"
        )
    return index, names, cuts, heights


def load_buckets(split, names):
    buckets = []
    for name in names:
        folder = split / name
        mesh_path = folder / "mesh.obj"
        verts, faces = load_mesh(mesh_path)
        heights = load_heights(folder / "height.txt", len(verts))
        mesh = HeightMesh(verts, faces, heights)
        worst_d, worst_h = vertex_height_error(mesh)
        if worst_d > 1e-4 or worst_h > 1e-4:
            raise SystemExit(f"{name} height field does not match its mesh ({worst_d}, {worst_h})")
        source_path, kind = column_source(folder)
        raw, extra = load_obj_polylines(source_path)
        if kind == "isolines":
            stats = json.loads((folder / "stats.json").read_text())
            if stats.get("polylines") != len(raw):
                raise SystemExit(
                    f"{name} isolines parsed as {len(raw)} columns, stats.json says {stats.get('polylines')}"
                )
        columns = []
        for local_id, pts in enumerate(raw):
            samples = [mesh.closest(point) for point in pts]
            sample_h = [item[1] for item in samples]
            oriented, oriented_h, reversed_order = orient_column(pts, sample_h)
            columns.append(
                {
                    "column": local_id,
                    "pts": oriented,
                    "h": oriented_h,
                    "reversed": reversed_order,
                }
            )
        buckets.append(
            {
                "name": name,
                "folder": folder,
                "mesh": mesh,
                "sourcePath": source_path,
                "sourceKind": kind,
                "extraComponents": extra,
                "vertexHeightError": {"distance": worst_d, "height": worst_h},
                "columns": columns,
            }
        )
    return buckets


def candidate_tips(bucket, cut_poly, cut_arc, cut_h, on_cut, height_tol, end):
    tips = []
    misses = []
    for column in bucket["columns"]:
        point = column["pts"][0] if end == "low" else column["pts"][-1]
        height = column["h"][0] if end == "low" else column["h"][-1]
        gap, arc, _proj = project_onto(point, cut_poly, cut_arc)
        record = {
            "bucket": bucket["name"],
            "column": column["column"],
            "end": end,
            "point": point,
            "height": height,
            "cutDistance": gap,
            "arc": arc,
            "heightDelta": height - cut_h,
        }
        if gap <= on_cut and abs(height - cut_h) <= height_tol:
            tips.append(record)
        elif gap <= 1.0:
            misses.append(
                {
                    "column": column["column"],
                    "end": end,
                    "cutDistance": gap,
                    "heightDelta": height - cut_h,
                }
            )
    return tips, misses


def build_cut(lower, upper, cut_path, cut_h, on_cut, height_tol, threshold):
    polys, extra = load_obj_polylines(cut_path)
    if len(polys) != 1:
        raise SystemExit(f"{cut_path} has {len(polys)} polylines, expected one open cut")
    poly = polys[0]
    arc = arc_lengths(poly)
    low_tips, low_miss = candidate_tips(lower, poly, arc, cut_h, on_cut, height_tol, "high")
    high_tips, high_miss = candidate_tips(upper, poly, arc, cut_h, on_cut, height_tol, "low")
    arc_a = [tip["arc"] for tip in low_tips]
    arc_b = [tip["arc"] for tip in high_tips]
    accepted, discarded, removed, log = resolve_matching(arc_a, arc_b, threshold)
    if not one_to_one(accepted):
        raise SystemExit(f"{cut_path} pairing is not one-to-one")
    if has_crossing(accepted, arc_a, arc_b):
        raise SystemExit(f"{cut_path} pairing still crosses")
    if any(pair[2] > threshold for pair in accepted):
        raise SystemExit(f"{cut_path} kept a pair past the threshold")
    refused_a, refused_b = non_reciprocated(arc_a, arc_b)
    used_a = {pair[0] for pair in accepted}
    used_b = {pair[1] for pair in accepted}
    discard_a = {pair[0] for pair in discarded}
    discard_b = {pair[1] for pair in discarded}
    cross_a = {pair[0] for pair in removed}
    cross_b = {pair[1] for pair in removed}

    def reason(index, used, discarded_ids, crossed_ids):
        if index in used:
            return "connected"
        if index in discarded_ids:
            return "over_threshold"
        if index in crossed_ids:
            return "crossing"
        return "no_mutual_neighbor"

    pairs = []
    for ia, ib, gap in accepted:
        tip_a = low_tips[ia]
        tip_b = high_tips[ib]
        s_star = 0.5 * (tip_a["arc"] + tip_b["arc"])
        pairs.append(
            {
                "lowerBucket": lower["name"],
                "lowerColumn": tip_a["column"],
                "lowerEnd": tip_a["end"],
                "lowerArc": tip_a["arc"],
                "lowerHeight": tip_a["height"],
                "upperBucket": upper["name"],
                "upperColumn": tip_b["column"],
                "upperEnd": tip_b["end"],
                "upperArc": tip_b["arc"],
                "upperHeight": tip_b["height"],
                "arcDistance": gap,
                "euclidean": dist(tip_a["point"], tip_b["point"]),
                "phase": s_star,
                "phaseOffset": tip_b["arc"] - tip_a["arc"],
            }
        )
    pairs.sort(key=lambda item: item["lowerArc"])

    def unpaired(tips, used, discarded_ids, crossed_ids):
        rows = []
        for index, tip in enumerate(tips):
            why = reason(index, used, discarded_ids, crossed_ids)
            if why == "connected":
                continue
            rows.append(
                {
                    "bucket": tip["bucket"],
                    "column": tip["column"],
                    "end": tip["end"],
                    "arc": tip["arc"],
                    "height": tip["height"],
                    "reason": why,
                }
            )
        return rows

    connected_low = {item["lowerColumn"] for item in pairs}
    connected_high = {item["upperColumn"] for item in pairs}
    return {
        "cutFile": cut_path,
        "cutHeight": cut_h,
        "cutLength": arc[-1],
        "endsCoincide": dist(poly[0], poly[-1]),
        "extraCutComponents": extra,
        "poly": poly,
        "arc": arc,
        "lowerTips": low_tips,
        "upperTips": high_tips,
        "pairs": pairs,
        "discarded": [
            {
                "lowerColumn": low_tips[ia]["column"],
                "upperColumn": high_tips[ib]["column"],
                "arcDistance": gap,
            }
            for ia, ib, gap in discarded
        ],
        "removedCrossing": [
            {
                "lowerColumn": low_tips[ia]["column"],
                "upperColumn": high_tips[ib]["column"],
                "arcDistance": gap,
            }
            for ia, ib, gap in removed
        ],
        "unpairedLower": unpaired(low_tips, used_a, discard_a, cross_a),
        "unpairedUpper": unpaired(high_tips, used_b, discard_b, cross_b),
        "nearMisses": {"lower": low_miss, "upper": high_miss},
        "nonReciprocated": {"lower": refused_a, "upper": refused_b},
        "spacing": {
            "lower": spacing_stats(arc_a),
            "upper": spacing_stats(arc_b),
        },
        "iterations": log,
        "connectedColumns": {"lower": connected_low, "upper": connected_high},
        "oneToOne": True,
        "crossingFree": True,
    }


def apply_smoothing(buckets, cuts, blend):
    """Attach smoothed polylines onto each column. Pairing stays as built."""
    targets = [{} for _ in buckets]
    for index, cut in enumerate(cuts):
        for pair in cut["pairs"]:
            point = point_at_arc(cut["poly"], cut["arc"], pair["phase"])
            low_key = (pair["lowerColumn"], "high")
            high_key = (pair["upperColumn"], "low")
            if low_key in targets[index] or high_key in targets[index + 1]:
                raise SystemExit(f"cut {index} assigns two phases to one column tip")
            targets[index][low_key] = point
            targets[index + 1][high_key] = point
    max_before = 0.0
    refused = 0
    for bi, bucket in enumerate(buckets):
        for column in bucket["columns"]:
            end_targets = {}
            low = targets[bi].get((column["column"], "low"))
            high = targets[bi].get((column["column"], "high"))
            if low is not None:
                end_targets["low"] = low
            if high is not None:
                end_targets["high"] = high
            smoothed, heights, before, skipped = smooth_column(
                column["pts"], end_targets, blend, bucket["mesh"]
            )
            column["smoothed"] = smoothed
            column["smoothedHeight"] = heights
            column["snapBefore"] = before
            column["snapRefused"] = skipped
            max_before = max(max_before, before)
            refused += skipped
    return {"maxPreSnapDistance": max_before, "snapRefused": refused}


def build_chains(buckets, cuts):
    link_high = {}
    link_low = {}
    for index, cut in enumerate(cuts):
        for pair in cut["pairs"]:
            low_key = (index, pair["lowerColumn"])
            high_key = (index + 1, pair["upperColumn"])
            link_high[low_key] = (high_key, pair)
            link_low[high_key] = (low_key, pair)
    by_id = [{column["column"]: column for column in bucket["columns"]} for bucket in buckets]
    nodes = [(bi, column["column"]) for bi, bucket in enumerate(buckets) for column in bucket["columns"]]
    starts = [node for node in nodes if node not in link_low]
    seen = set()
    chains = []
    for start in starts:
        if start in seen:
            continue
        columns = []
        links = []
        node = start
        while node is not None:
            if node in seen:
                raise SystemExit("column chain revisits a column")
            seen.add(node)
            bi, cid = node
            column = by_id[bi][cid]
            columns.append(
                {
                    "bucket": buckets[bi]["name"],
                    "column": cid,
                    "reversed": column["reversed"],
                    "lowHeight": column["h"][0],
                    "highHeight": column["h"][-1],
                    "openLow": node not in link_low,
                    "openHigh": node not in link_high,
                }
            )
            nxt = link_high.get(node)
            if nxt is None:
                node = None
                continue
            node, pair = nxt
            links.append(
                {
                    "cut": bi,
                    "fromBucket": pair["lowerBucket"],
                    "fromColumn": pair["lowerColumn"],
                    "toBucket": pair["upperBucket"],
                    "toColumn": pair["upperColumn"],
                    "arcDistance": pair["arcDistance"],
                    "phase": pair["phase"],
                    "phaseOffset": pair["phaseOffset"],
                }
            )
        chains.append({"columns": columns, "links": links})
    if len(seen) != len(nodes):
        raise SystemExit("a column is missing from the chain partition")
    name_to_i = {bucket["name"]: i for i, bucket in enumerate(buckets)}
    chains.sort(key=lambda chain: (name_to_i[chain["columns"][0]["bucket"]], chain["columns"][0]["column"]))
    for i, chain in enumerate(chains):
        chain["id"] = i
        chain["buckets"] = [item["bucket"] for item in chain["columns"]]
        chain["span"] = len(chain["columns"])
    return chains


def verify_smoothed_joints(buckets, cuts):
    worst = 0.0
    phase_worst = 0.0
    height_worst = 0.0
    for index, cut in enumerate(cuts):
        low = {column["column"]: column for column in buckets[index]["columns"]}
        high = {column["column"]: column for column in buckets[index + 1]["columns"]}
        for pair in cut["pairs"]:
            lower = low[pair["lowerColumn"]]
            upper = high[pair["upperColumn"]]
            a = lower["smoothed"][-1]
            b = upper["smoothed"][0]
            worst = max(worst, dist(a, b))
            target = point_at_arc(cut["poly"], cut["arc"], pair["phase"])
            phase_worst = max(phase_worst, dist(a, target), dist(b, target))
            height_worst = max(
                height_worst,
                abs(lower["smoothedHeight"][-1] - cut["cutHeight"]),
                abs(upper["smoothedHeight"][0] - cut["cutHeight"]),
            )
    return {"jointGap": worst, "phaseGap": phase_worst, "endpointHeightError": height_worst}


def _threshold_line(params):
    rule = (
        "Along-cut arc length; a mutual pair whose distance is greater than this is discarded. "
        "The limit is half a stripe spacing, independent of any one model."
    )
    if params["threshold"] == params["thresholdDefault"]:
        return (
            f"- Threshold: {params['threshold']} = {params['thresholdDefaultExpression']} "
            f"(unitW = {params['unitW']}). {rule}"
        )
    return (
        f"- Threshold: {params['threshold']} (override; default is {params['thresholdDefault']} = "
        f"{params['thresholdDefaultExpression']}, unitW = {params['unitW']}). {rule}"
    )


def render_summary(payload):
    lines = [
        "# Cross-bucket column connections",
        "",
        payload["phaseSmoothing"],
        "",
        "## Run",
        "",
        f"- Entry: `{payload['entry']}`",
        _threshold_line(payload["parameters"]),
        f"- On-cut distance: {payload['parameters']['onCut']}",
        f"- Height tolerance: {payload['parameters']['heightTol']} (uncut height versus the cut value)",
        f"- Blend length: {payload['parameters']['blendLength']}",
        f"- Column source: {payload['sourceSummary']}",
        "",
        "## Per cut",
        "",
        "| cut | buckets | candidates | connected | discarded by threshold | removed for crossing | unpaired | one-to-one | crossing-free |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for cut in payload["cuts"]:
        lines.append(
            "| {cut} | {buckets} | {lo} / {hi} | {n} | {disc} | {cross} | {ulo} / {uhi} | {one} | {free} |".format(
                cut=cut["index"],
                buckets=f"{cut['lowerBucket']}–{cut['upperBucket']}",
                lo=cut["candidates"]["lower"],
                hi=cut["candidates"]["upper"],
                n=cut["connected"],
                disc=cut["discardedByThreshold"],
                cross=cut["removedForCrossing"],
                ulo=cut["unpaired"]["lower"],
                uhi=cut["unpaired"]["upper"],
                one="yes" if cut["oneToOne"] else "no",
                free="yes" if cut["crossingFree"] else "no",
            )
        )
    lines.extend(["", "## Notes", ""])
    lines.append(
        "Unpaired counts are candidate tips that stayed unconnected. "
        "A tip whose nearest opposite tip does not point back is not a pair. "
        "The threshold then drops mutual pairs whose along-cut distance is greater than the threshold, "
        "and the crossing pass drops pairs whose order disagrees across the cut."
    )
    lines.append("")
    for cut in payload["cuts"]:
        dist = cut["arcDistance"]
        if dist["min"] is None:
            span = "none"
        else:
            span = f"{dist['min']:.4f} to {dist['max']:.4f}"
        lines.append(
            f"- Cut {cut['index']}: connected arc distance {span}; "
            f"columns with no tip on this cut {cut['columnsWithNoTipOnThisCut']['lower']} / "
            f"{cut['columnsWithNoTipOnThisCut']['upper']}; "
            f"one-sided claims refused {cut['nonReciprocatedNearest']['lower']} / "
            f"{cut['nonReciprocatedNearest']['upper']}."
        )
    lines.extend(
        [
            "",
            "## Chains",
            "",
            f"- Chains: {payload['chains']['count']}",
            f"- Single-bucket: {payload['chains']['singleton']}",
            f"- Crossing at least one cut: {payload['chains']['linked']}",
            f"- Spanning every bucket: {payload['chains']['fullSpan']}",
            "",
            "## Checks",
            "",
            f"- Final pairing is one-to-one: {payload['verification']['oneToOne']}",
            f"- Final pairing is crossing-free: {payload['verification']['crossingFree']}",
            f"- Smoothed joint gap: {payload['verification']['jointGap']}",
            f"- Smoothed phase gap: {payload['verification']['phaseGap']}",
            f"- Paired-tip height error against the cut: {payload['verification']['endpointHeightError']}",
            f"- Inputs rewritten: {payload['verification']['inputsRewritten']}",
            "",
        ]
    )
    return "\n".join(lines) + "\n"


def input_files(split, names, cut_paths):
    paths = [split / "index.json"]
    for name in names:
        for filename in ("mesh.obj", "height.txt", "isolines.obj", "stats.json", "turns.json"):
            paths.append(split / name / filename)
    paths.extend(cut_paths)
    return paths


def run(split, out, threshold, on_cut, height_tol, blend):
    index, names, cut_paths, cut_heights = discover(split)
    watched = input_files(split, names, cut_paths)
    before_hash = {path: sha256(path) for path in watched}
    buckets = load_buckets(split, names)
    cuts = []
    for i, (path, height) in enumerate(zip(cut_paths, cut_heights)):
        cut = build_cut(buckets[i], buckets[i + 1], path, height, on_cut, height_tol, threshold)
        cut["index"] = i
        cut["lowerBucket"] = buckets[i]["name"]
        cut["upperBucket"] = buckets[i + 1]["name"]
        cuts.append(cut)
    snap = apply_smoothing(buckets, cuts, blend)
    chains = build_chains(buckets, cuts)
    joints = verify_smoothed_joints(buckets, cuts)
    if joints["jointGap"] > 1e-5 or joints["phaseGap"] > 1e-4:
        raise SystemExit(f"smoothed columns do not meet on the cut: {joints}")
    if joints["endpointHeightError"] > 1e-3:
        raise SystemExit(f"paired tip height left the cut value: {joints['endpointHeightError']}")
    rewritten = [rel(path, ROOT) for path in watched if sha256(path) != before_hash[path]]
    if rewritten:
        raise SystemExit(f"input files changed while connecting columns: {rewritten}")
    out.mkdir(parents=True, exist_ok=True)
    (out / "cuts").mkdir(exist_ok=True)
    (out / "smoothed").mkdir(exist_ok=True)
    for cut in cuts:
        record = {
            "cut": cut["index"],
            "lowerBucket": cut["lowerBucket"],
            "upperBucket": cut["upperBucket"],
            "cutHeight": cut["cutHeight"],
            "cutLength": cut["cutLength"],
            "cutFile": rel(cut["cutFile"], ROOT),
            "arcOrigin": "first vertex of the level-set polyline (left seam); arc length does not wrap",
            "candidates": {
                "lower": len(cut["lowerTips"]),
                "upper": len(cut["upperTips"]),
            },
            "connected": len(cut["pairs"]),
            "discardedByThreshold": len(cut["discarded"]),
            "removedForCrossing": len(cut["removedCrossing"]),
            "unpaired": {"lower": len(cut["unpairedLower"]), "upper": len(cut["unpairedUpper"])},
            "nonReciprocatedNearest": cut["nonReciprocated"],
            "oneToOne": cut["oneToOne"],
            "crossingFree": cut["crossingFree"],
            "spacing": cut["spacing"],
            "iterations": cut["iterations"],
            "pairs": cut["pairs"],
            "discarded": cut["discarded"],
            "removedCrossing": cut["removedCrossing"],
            "unpairedLower": cut["unpairedLower"],
            "unpairedUpper": cut["unpairedUpper"],
            "nearMisses": cut["nearMisses"],
        }
        (out / "cuts" / f"cut_{cut['index']:02d}.json").write_text(json.dumps(record, indent=2) + "\n")
        table = [
            "lowerBucket\tlowerColumn\tlowerArc\tupperBucket\tupperColumn\tupperArc\tarcDistance\tphase\tphaseOffset"
        ]
        for pair in cut["pairs"]:
            table.append(
                "\t".join(
                    [
                        pair["lowerBucket"],
                        str(pair["lowerColumn"]),
                        f"{pair['lowerArc']:.6f}",
                        pair["upperBucket"],
                        str(pair["upperColumn"]),
                        f"{pair['upperArc']:.6f}",
                        f"{pair['arcDistance']:.6f}",
                        f"{pair['phase']:.6f}",
                        f"{pair['phaseOffset']:.6f}",
                    ]
                )
            )
        (out / "cuts" / f"cut_{cut['index']:02d}.tsv").write_text("\n".join(table) + "\n")
    chain_header = [
        "# connected column chains, low uncut height to high, one object per chain",
        "# joints are the shared stripe phase on the cut; singleton chains were not paired",
    ]
    chain_polys = []
    for chain in chains:
        poly = []
        for item in chain["columns"]:
            bi = names.index(item["bucket"])
            pts = buckets[bi]["columns"][item["column"]]["smoothed"]
            if poly and dist(poly[-1], pts[0]) <= 1e-6:
                poly.extend(pts[1:])
            else:
                poly.extend(pts)
        chain_polys.append(poly)
        chain_header.append(
            f"# chain {chain['id']}: " + " ".join(f"{item['bucket']}:{item['column']}" for item in chain["columns"])
        )
    write_obj(out / "chains.obj", chain_polys, chain_header)
    (out / "chains.json").write_text(json.dumps({"chains": chains}, indent=2) + "\n")
    for bucket in buckets:
        header = [
            f"# smoothed stand-in columns for {bucket['name']}",
            f"# source {bucket['sourceKind']} {rel(bucket['sourcePath'], ROOT)}",
            "# oriented low uncut height to high; paired tips sit on the shared cut phase",
            "# height samples are in the sibling *_height.txt, one uncut-field value per vertex",
        ]
        polys = []
        heights = []
        for column in bucket["columns"]:
            header.append(f"# column {column['column']} reversed={str(column['reversed']).lower()}")
            polys.append(column["smoothed"])
            heights.extend(column["smoothedHeight"])
        write_obj(out / "smoothed" / f"{bucket['name']}.obj", polys, header)
        height_lines = [f"{value:.10g}" for value in heights]
        (out / "smoothed" / f"{bucket['name']}_height.txt").write_text("\n".join(height_lines) + "\n")
    sources = [
        {
            "bucket": bucket["name"],
            "kind": bucket["sourceKind"],
            "path": rel(bucket["sourcePath"], ROOT),
            "columns": len(bucket["columns"]),
            "extraComponentsInAVertexRun": bucket["extraComponents"],
            "vertexHeightError": bucket["vertexHeightError"],
        }
        for bucket in buckets
    ]
    if any(item["kind"] != "isolines" for item in sources):
        source_summary = ", ".join(f"{item['bucket']}={item['kind']}" for item in sources)
    else:
        source_summary = "isolines for every bucket (no per-bucket column file was present)"
    phase_text = (
        "Stripe phase of a tip is its arc length on the cut, measured from the left-seam end. "
        "After pairing, each connected pair with phases sA and sB meets at s* = (sA + sB) / 2, "
        "the point p* at that arc length. The tip moves to p*. A sample at distance t from the tip "
        f"is shifted by w(t) * (p* - tip) with w(t) = 1 - u^2 (3 - 2u), u = clamp(t / L, 0, 1), "
        f"and L = min(blend length {blend}, half the column). The other end uses the same rule and "
        "does not overlap this tail. Unpaired tips stay put. Shifted samples snap to the bucket mesh "
        f"when the closest face is within {SNAP_LIMIT}; the paired tip is forced back to p*. "
        "The height file is the uncut field at those points. This pass does not change the pairs."
    )
    cut_summaries = []
    for cut in cuts:
        distances = [pair["arcDistance"] for pair in cut["pairs"]]
        cut_summaries.append(
            {
                "index": cut["index"],
                "lowerBucket": cut["lowerBucket"],
                "upperBucket": cut["upperBucket"],
                "cutHeight": cut["cutHeight"],
                "cutLength": cut["cutLength"],
                "candidates": {"lower": len(cut["lowerTips"]), "upper": len(cut["upperTips"])},
                "connected": len(cut["pairs"]),
                "discardedByThreshold": len(cut["discarded"]),
                "removedForCrossing": len(cut["removedCrossing"]),
                "unpaired": {"lower": len(cut["unpairedLower"]), "upper": len(cut["unpairedUpper"])},
                "nonReciprocatedNearest": cut["nonReciprocated"],
                "oneToOne": True,
                "crossingFree": True,
                "arcDistance": {
                    "min": min(distances) if distances else None,
                    "max": max(distances) if distances else None,
                },
                "spacing": cut["spacing"],
                "columnsWithNoTipOnThisCut": {
                    "lower": len(buckets[cut["index"]]["columns"]) - len(cut["lowerTips"]),
                    "upper": len(buckets[cut["index"] + 1]["columns"]) - len(cut["upperTips"]),
                },
            }
        )
    payload = {
        "entry": "python3 scripts/connect-cross-bucket-columns.py",
        "parameters": {
            "unitW": UNIT_W,
            "threshold": threshold,
            "thresholdDefault": DEFAULT_THRESHOLD,
            "thresholdDefaultExpression": "0.5 * unitW",
            "thresholdMeaning": (
                "Mutual pairs whose along-cut distance is strictly greater than this "
                "are not connected. The default is 0.5 * unitW, half a stripe spacing, "
                "and does not depend on measurements from one model. "
                f"unitW is {UNIT_W:g}, the stripe spacing used by the column optimizer."
            ),
            "onCut": on_cut,
            "heightTol": height_tol,
            "blendLength": blend,
            "snapLimit": SNAP_LIMIT,
            "heightField": "per-bucket height.txt, the uncut mesh height restricted to that piece",
        },
        "phaseSmoothing": phase_text,
        "sourceSummary": source_summary,
        "sources": sources,
        "cuts": cut_summaries,
        "chains": {
            "count": len(chains),
            "singleton": sum(1 for chain in chains if chain["span"] == 1),
            "linked": sum(1 for chain in chains if chain["span"] > 1),
            "fullSpan": sum(1 for chain in chains if chain["span"] == len(buckets)),
        },
        "smoothing": snap,
        "verification": {
            "oneToOne": all(cut["oneToOne"] for cut in cuts),
            "crossingFree": all(cut["crossingFree"] for cut in cuts),
            "jointGap": joints["jointGap"],
            "phaseGap": joints["phaseGap"],
            "endpointHeightError": joints["endpointHeightError"],
            "inputsRewritten": bool(rewritten),
            "rewrittenInputs": rewritten,
        },
        "inputSha256": {rel(path, ROOT): before_hash[path] for path in watched},
        "split": rel(split, ROOT),
        "output": rel(out, ROOT),
    }
    (out / "summary.json").write_text(json.dumps(payload, indent=2) + "\n")
    (out / "summary.md").write_text(render_summary(payload))
    return payload


def run_self_tests():
    text = "\n".join(
        [
            "# two runs",
            "v 0 0 0",
            "v 1 0 0",
            "v 2 0 0",
            "l 1 2",
            "l 2 3",
            "v 0 1 0",
            "v 1 1 0",
            "l 4 5",
        ]
    )
    polys, extra = parse_polylines(text)
    assert extra == 0 and len(polys) == 2 and len(polys[0]) == 3 and len(polys[1]) == 2
    scrambled = "\n".join(
        [
            "v 0 0 0",
            "v 1 0 0",
            "v 2 0 0",
            "l 2 3",
            "l 1 2",
        ]
    )
    polys, extra = parse_polylines(scrambled)
    assert len(polys) == 1 and polys[0] == [(0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (2.0, 0.0, 0.0)]

    assert UNIT_W == 2.0 and DEFAULT_THRESHOLD == 0.5 * UNIT_W
    # A at 0 and 0.3, B at 0.1: only the closer A is mutual. The other claim is refused.
    accepted, discarded, removed, _log = resolve_matching([0.0, 0.3], [0.1], DEFAULT_THRESHOLD)
    assert accepted == [(0, 0, 0.1)] and discarded == [] and removed == []
    refused_a, refused_b = non_reciprocated([0.0, 0.3], [0.1])
    assert refused_a == 1 and refused_b == 0

    # Far mutual pair is discarded; the near pair stays.
    accepted, discarded, removed, _log = resolve_matching([0.0, 5.0], [0.2, 7.0], DEFAULT_THRESHOLD)
    assert accepted == [(0, 0, 0.2)]
    assert discarded == [(1, 1, 2.0)] and removed == []
    assert one_to_one(accepted) and not has_crossing(accepted, [0.0, 5.0], [0.2, 7.0])

    # Injected proposals: a stable pair plus a crossing, then a non-crossing retry.
    calls = {"n": 0}

    def fake(_arc_a, _arc_b, free_a, free_b):
        calls["n"] += 1
        if calls["n"] == 1:
            return [(0, 0, 0.1), (1, 1, 0.1), (2, 2, 0.1)]
        assert free_a == {1, 2} and free_b == {1, 2}
        return [(1, 2, 0.2), (2, 1, 0.2)]

    arc_a = [0.0, 1.0, 2.0]
    arc_b = [0.0, 2.0, 1.0]
    assert has_crossing([(1, 1, 0.1), (2, 2, 0.1)], arc_a, arc_b)
    accepted, discarded, removed, _log = resolve_matching(arc_a, arc_b, DEFAULT_THRESHOLD, fake)
    assert discarded == []
    assert (0, 0, 0.1) in accepted
    assert (1, 2, 0.2) in accepted and (2, 1, 0.2) in accepted
    assert {(1, 1), (2, 2)} == {(pair[0], pair[1]) for pair in removed}
    assert one_to_one(accepted) and not has_crossing(accepted, arc_a, arc_b)

    calls["n"] = 0

    def stuck(_arc_a, _arc_b, free_a, _free_b):
        calls["n"] += 1
        if 0 in free_a:
            return [(0, 0, 0.05), (1, 1, 0.1), (2, 2, 0.1)]
        return [(1, 1, 0.1), (2, 2, 0.1)]

    accepted, _discarded, removed, log = resolve_matching(arc_a, arc_b, DEFAULT_THRESHOLD, stuck)
    kept, dropped, _, _ = resolve_matching([0.0], [0.95], DEFAULT_THRESHOLD)
    assert kept == [(0, 0, 0.95)] and dropped == []
    kept, dropped, _, _ = resolve_matching([0.0], [1.05], DEFAULT_THRESHOLD)
    assert kept == [] and dropped == [(0, 0, 1.05)]
    assert accepted == [(0, 0, 0.05)]
    assert {(pair[0], pair[1]) for pair in removed} == {(1, 1), (2, 2)}
    assert log[-1]["stop"] == "crossing_unchanged"

    pts = [(0.0, float(i), 0.0) for i in range(5)]
    mesh = HeightMesh(
        [(0.0, 0.0, 0.0), (0.0, 4.0, 0.0), (1.0, 2.0, 0.0)],
        [(0, 1, 2)],
        [0.0, 1.0, 0.5],
    )
    # The test mesh is a stand-in; smoothing math is checked on the raw shift
    # before relying on a snap. Use a mesh that contains the shifted samples.
    slab_verts = []
    slab_faces = []
    slab_h = []
    for y in range(5):
        for x in (0.0, 1.0):
            slab_verts.append((x, float(y), 0.0))
            slab_h.append(float(y) / 4.0)
    for y in range(4):
        a = y * 2
        slab_faces.append((a, a + 2, a + 1))
        slab_faces.append((a + 1, a + 2, a + 3))
    mesh = HeightMesh(slab_verts, slab_faces, slab_h, cell=1.0)
    moved, heights, _before, refused = smooth_column(
        pts, {"high": (1.0, 4.0, 0.0)}, 4.0, mesh
    )
    assert refused == 0
    assert moved[-1] == (1.0, 4.0, 0.0)
    assert moved[0] == (0.0, 0.0, 0.0)
    assert moved[2] == (0.0, 2.0, 0.0)
    assert abs(moved[3][0] - 0.5) < 1e-9 and abs(moved[3][1] - 3.0) < 1e-9
    assert abs(heights[-1] - 1.0) < 1e-9
    gap, height, _q = mesh.closest((0.25, 0.0, 0.0))
    assert gap < 1e-9 and abs(height - 0.0) < 1e-9
    brute = mesh.closest_brute((0.25, 2.0, 0.2))
    fast = mesh.closest((0.25, 2.0, 0.2))
    assert abs(brute[0] - fast[0]) < 1e-9 and abs(brute[1] - fast[1]) < 1e-9

    poly = [(0.0, 0.0, 0.0), (2.0, 0.0, 0.0), (2.0, 2.0, 0.0)]
    arc = arc_lengths(poly)
    gap, s, q = project_onto((1.0, 0.1, 0.0), poly, arc)
    assert abs(gap - 0.1) < 1e-9 and abs(s - 1.0) < 1e-9 and dist(q, (1.0, 0.0, 0.0)) < 1e-9
    assert dist(point_at_arc(poly, arc, 3.0), (2.0, 1.0, 0.0)) < 1e-9
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        (folder / "isolines.obj").write_text("v 0 0 0\nv 1 0 0\nl 1 2\n")
        (folder / "columns.obj").write_text("v 0 0 0\nv 0 1 0\nl 1 2\n")
        path, kind = column_source(folder)
        assert kind == "columns" and path.name == "columns.obj"
        path.unlink()
        path, kind = column_source(folder)
        assert kind == "isolines" and path.name == "isolines.obj"
    assert abs(smooth_weight(0.0, 2.0) - 1.0) < 1e-12
    assert abs(smooth_weight(2.0, 2.0)) < 1e-12
    assert abs(smooth_weight(1.0, 2.0) - 0.5) < 1e-12


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument(
        "--split",
        type=Path,
        default=ROOT / "experiments" / "bunny-height-cylinder-split",
        help="height-cylinder split directory (default: experiments/bunny-height-cylinder-split)",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="output directory (default: <split>/cross-bucket-columns)",
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=DEFAULT_THRESHOLD,
        help=(
            "discard a mutual pair when its along-cut distance is greater than this. "
            f"Default {DEFAULT_THRESHOLD:g} = 0.5 * unitW, with unitW = {UNIT_W:g}. "
            "The limit is half a stripe spacing, independent of any one model."
        ),
    )
    parser.add_argument(
        "--on-cut",
        type=float,
        default=DEFAULT_ON_CUT,
        help=f"a tip is on the cut when its distance to the cut polyline is at most this (default {DEFAULT_ON_CUT})",
    )
    parser.add_argument(
        "--height-tol",
        type=float,
        default=DEFAULT_HEIGHT_TOL,
        help=f"and its uncut height is within this of the cut value (default {DEFAULT_HEIGHT_TOL})",
    )
    parser.add_argument(
        "--blend-length",
        type=float,
        default=DEFAULT_BLEND,
        help=f"phase-smoothing tail length along the column, capped at half the column (default {DEFAULT_BLEND})",
    )
    parser.add_argument("--self-test", action="store_true", help="run the built-in checks and exit")
    args = parser.parse_args(argv)
    run_self_tests()
    if args.self_test:
        print("self-test ok")
        return 0
    out = args.out or (args.split / "cross-bucket-columns")
    payload = run(args.split, out, args.threshold, args.on_cut, args.height_tol, args.blend_length)
    print(f"source: {payload['sourceSummary']}")
    print(f"threshold: {payload['parameters']['threshold']}")
    print("cut  buckets  candidates  connected  threshold  crossing  unpaired  1-1  no-cross")
    for cut in payload["cuts"]:
        print(
            f"{cut['index']}  {cut['lowerBucket']}-{cut['upperBucket']}  "
            f"{cut['candidates']['lower']}/{cut['candidates']['upper']}  "
            f"{cut['connected']}  {cut['discardedByThreshold']}  {cut['removedForCrossing']}  "
            f"{cut['unpaired']['lower']}/{cut['unpaired']['upper']}  "
            f"{cut['oneToOne']}  {cut['crossingFree']}"
        )
    print(
        f"chains {payload['chains']['count']} linked {payload['chains']['linked']} "
        f"full {payload['chains']['fullSpan']} joint {payload['verification']['jointGap']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
