#!/usr/bin/env python3
"""Label optimized columns FULL / SHORT_BEGIN / SHORT_END / SHORT_INNER.

A tip sticks to a rim when its mesh-geodesic distance to that rim is at most
0.5*unitH. On this sheet unitH is 2, so the cut is 1. The low tip is tested
only against the lower rim, the high tip only against the upper rim. No
outward-angle test. The polyline geometry is left as the smoother wrote it.
"""

import heapq
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "experiments" / "bunny-exp-open-boundary-stripes"
UNIT_H = 2.0
STICK = 0.5 * UNIT_H
STEP = 0.15
ON_RIM = 1e-3


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def dist(a, b):
    return math.dist(a, b)


def knit_type(low, high, limit=STICK):
    low_on = low <= limit
    high_on = high <= limit
    if low_on and high_on:
        return "FULL"
    if low_on:
        return "SHORT_BEGIN"
    if high_on:
        return "SHORT_END"
    return "SHORT_INNER"


def poly_distance(point, poly):
    best = 1e300
    for a, b in zip(poly, poly[1:]):
        ab = sub(b, a)
        denom = dot(ab, ab)
        u = 0.0 if denom <= 1e-18 else max(0.0, min(1.0, dot(sub(point, a), ab) / denom))
        best = min(best, dist(point, add(a, mul(ab, u))))
    if len(poly) == 1:
        best = dist(point, poly[0])
    return best


def closest_point_triangle(p, a, b, c):
    ab, ac, ap = sub(b, a), sub(c, a), sub(p, a)
    d1, d2 = dot(ab, ap), dot(ac, ap)
    if d1 <= 0.0 and d2 <= 0.0:
        return a
    bp = sub(p, b)
    d3, d4 = dot(ab, bp), dot(ac, bp)
    if d3 >= 0.0 and d4 <= d3:
        return b
    vc = d1 * d4 - d3 * d2
    if vc <= 0.0 and d1 >= 0.0 and d3 <= 0.0:
        return add(a, mul(ab, d1 / (d1 - d3)))
    cp = sub(p, c)
    d5, d6 = dot(ab, cp), dot(ac, cp)
    if d6 >= 0.0 and d5 <= d6:
        return c
    vb = d5 * d2 - d1 * d6
    if vb <= 0.0 and d2 >= 0.0 and d6 <= 0.0:
        return add(a, mul(ac, d2 / (d2 - d6)))
    va = d3 * d6 - d5 * d4
    if va <= 0.0 and (d4 - d3) >= 0.0 and (d5 - d6) >= 0.0:
        return add(b, mul(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))))
    denom = va + vb + vc
    v = vb / denom
    w = vc / denom
    return add(a, add(mul(ab, v), mul(ac, w)))


def load_mesh():
    verts = []
    faces = []
    for line in (SRC / "cut_iteration_0_mesh.txt").read_text().splitlines():
        if line.startswith("v "):
            verts.append(tuple(float(x) for x in line.split()[1:4]))
        elif line.startswith("f "):
            faces.append(tuple(int(tok.split("/")[0]) - 1 for tok in line.split()[1:4]))
    return verts, faces


def load_columns():
    verts = []
    edges = []
    for line in (SRC / "optimized_columns.txt").read_text().splitlines():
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
    return chains


def build_surface(verts, faces, step):
    """Edge graph refined so no hop is longer than `step`. Face edges keep their samples."""
    seen = {}
    nodes = list(verts)
    graph = [[] for _ in verts]
    face_nodes = []

    def link(i, j):
        w = dist(nodes[i], nodes[j])
        graph[i].append((j, w))
        graph[j].append((i, w))

    def samples(a, b):
        key = (a, b) if a < b else (b, a)
        if key in seen:
            return seen[key]
        pa, pb = verts[a], verts[b]
        span = dist(pa, pb)
        n = max(1, math.ceil(span / step))
        ids = [a]
        for i in range(1, n):
            u = i / n
            ids.append(len(nodes))
            nodes.append(tuple(pa[k] + (pb[k] - pa[k]) * u for k in range(3)))
            graph.append([])
        ids.append(b)
        for left, right in zip(ids, ids[1:]):
            link(left, right)
        seen[key] = ids
        return ids

    for a, b, c in faces:
        ab, bc, ca = samples(a, b), samples(b, c), samples(c, a)
        face_nodes.append((ab, bc, ca))
    return nodes, graph, face_nodes


def multisource(graph, sources):
    best = [math.inf] * len(graph)
    heap = []
    for src in sources:
        if best[src] == 0.0:
            continue
        best[src] = 0.0
        heap.append((0.0, src))
    while heap:
        reached, node = heapq.heappop(heap)
        if reached != best[node]:
            continue
        for nxt, weight in graph[node]:
            cand = reached + weight
            if cand < best[nxt]:
                best[nxt] = cand
                heapq.heappush(heap, (cand, nxt))
    return best


def sources_on(nodes, poly):
    return [i for i, point in enumerate(nodes) if poly_distance(point, poly) <= ON_RIM]


def face_grid(verts, faces, cell):
    grid = {}
    for index, (a, b, c) in enumerate(faces):
        xs = (verts[a][0], verts[b][0], verts[c][0])
        ys = (verts[a][1], verts[b][1], verts[c][1])
        zs = (verts[a][2], verts[b][2], verts[c][2])
        keys = set()
        for x in range(int(math.floor(min(xs) / cell)), int(math.floor(max(xs) / cell)) + 1):
            for y in range(int(math.floor(min(ys) / cell)), int(math.floor(max(ys) / cell)) + 1):
                for z in range(int(math.floor(min(zs) / cell)), int(math.floor(max(zs) / cell)) + 1):
                    keys.add((x, y, z))
        for key in keys:
            grid.setdefault(key, []).append(index)
    return grid


def nearest_face(point, verts, faces, grid, cell):
    base = tuple(int(math.floor(point[k] / cell)) for k in range(3))
    best = (1e300, None)
    seen = set()
    for radius in range(0, 4):
        for dx in range(-radius, radius + 1):
            for dy in range(-radius, radius + 1):
                for dz in range(-radius, radius + 1):
                    if max(abs(dx), abs(dy), abs(dz)) != radius and radius:
                        continue
                    for index in grid.get((base[0] + dx, base[1] + dy, base[2] + dz), ()):
                        if index in seen:
                            continue
                        seen.add(index)
                        a, b, c = faces[index]
                        q = closest_point_triangle(point, verts[a], verts[b], verts[c])
                        gap = dist(point, q)
                        if gap < best[0]:
                            best = (gap, index)
        if best[1] is not None and best[0] <= (radius + 1) * cell:
            break
    return best


def geodesic_to(point, field, nodes, face_node_ids, face_index):
    best = math.inf
    for chain in face_node_ids[face_index]:
        for node in chain:
            best = min(best, dist(point, nodes[node]) + field[node])
    return best


def self_test():
    assert knit_type(0.2, 0.2) == "FULL"
    assert knit_type(0.0, STICK) == "FULL"
    assert knit_type(STICK, 0.4) == "FULL"
    assert knit_type(0.2, 5.0) == "SHORT_BEGIN"
    assert knit_type(5.0, 0.2) == "SHORT_END"
    assert knit_type(5.0, 5.0) == "SHORT_INNER"
    assert knit_type(STICK + 1e-6, 0.0) == "SHORT_END"
    assert knit_type(0.0, STICK + 1e-4) == "SHORT_BEGIN"
    print("synthetic stick labels ok")


def classify():
    verts, faces = load_mesh()
    chains = load_columns()
    record = json.loads((SRC / "optimized_columns.json").read_text())
    if len(chains) != len(record["segments"]):
        raise SystemExit(f"chains {len(chains)} != segments {len(record['segments'])}")
    seams = json.loads((SRC / "cut_iteration_0_seams.json").read_text())
    lower = [tuple(p) for p in seams["lower"]]
    upper = [tuple(p) for p in seams["upper"]]
    nodes, graph, face_nodes = build_surface(verts, faces, STEP)
    lower_src = sources_on(nodes, lower)
    upper_src = sources_on(nodes, upper)
    if len(lower_src) < 10 or len(upper_src) < 10:
        raise SystemExit(f"rim samples too small lower {len(lower_src)} upper {len(upper_src)}")
    lower_field = multisource(graph, lower_src)
    upper_field = multisource(graph, upper_src)
    grid = face_grid(verts, faces, 2.0)
    counts = {"FULL": 0, "SHORT_BEGIN": 0, "SHORT_END": 0, "SHORT_INNER": 0}
    off_mesh = 0
    for chain, seg in zip(chains, record["segments"]):
        if seg["h"][-1] + 1e-9 < seg["h"][0]:
            raise SystemExit(f"column {seg['sources']} is not low to high")
        distances = {}
        straight = {}
        for end, name, field, rim in (
            (chain[0], "lower", lower_field, lower),
            (chain[-1], "upper", upper_field, upper),
        ):
            straight[name] = poly_distance(end, rim)
            if straight[name] <= ON_RIM:
                distances[name] = straight[name]
                continue
            gap, face = nearest_face(end, verts, faces, grid, 2.0)
            if face is None:
                raise SystemExit(f"tip has no face {seg['sources']} {name}")
            if gap > 0.05:
                off_mesh += 1
            distances[name] = geodesic_to(end, field, nodes, face_nodes, face)
        kind = knit_type(distances["lower"], distances["upper"])
        counts[kind] += 1
        if "optType" not in seg:
            seg["optType"] = seg.get("type")
        seg["type"] = kind
        seg["stick"] = {
            "lower": distances["lower"],
            "upper": distances["upper"],
            "euclideanLower": straight["lower"],
            "euclideanUpper": straight["upper"],
        }
    if sum(counts.values()) != len(record["segments"]):
        raise SystemExit("counts do not cover every column")
    record["stickRule"] = {
        "metric": "mesh geodesic: Dijkstra on edges subdivided to 0.15, then the straight hop across the tip face",
        "unitH": UNIT_H,
        "threshold": STICK,
        "lowerTip": "lower rim only",
        "upperTip": "upper rim only",
        "angleTest": False,
    }
    record["knitCounts"] = counts
    record["colorHex"] = {
        "FULL": "#FFE14A",
        "SHORT_BEGIN": "#2BD47A",
        "SHORT_END": "#FF5C8A",
        "SHORT_INNER": "#6C8CFF",
    }
    (SRC / "optimized_columns.json").write_text(json.dumps(record) + "\n")
    print(json.dumps({"counts": counts, "total": sum(counts.values()), "offMeshTips": off_mesh, "lowerSources": len(lower_src), "upperSources": len(upper_src)}, indent=2))


if __name__ == "__main__":
    self_test()
    if "--check" not in sys.argv:
        classify()
