#!/usr/bin/env python3
"""Order the current optimized columns by a left-seam harmonic swallow.

The width field is a positive mean-value harmonic: left seam 0, right seam 1,
top and bottom unlocked. It is not the height field. The swallow does not
grow new polylines. It only assigns index_column to columns that already exist,
after deleting short columns that sit between the left seam and the leftmost FULL.
"""

import importlib.util
import json
import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "experiments" / "bunny-exp-open-boundary-stripes"
UNIT_W = 2.0


def load_mod():
    spec = importlib.util.spec_from_file_location(
        "column_ends", ROOT / "scripts" / "classify-column-ends.py"
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def tan_half(u, v):
    nu = math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2])
    nv = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    if nu <= 1e-15 or nv <= 1e-15:
        return 0.0
    cross = (
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
    )
    sin_a = math.sqrt(cross[0] ** 2 + cross[1] ** 2 + cross[2] ** 2) / (nu * nv)
    cos_a = max(-1.0, min(1.0, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (nu * nv)))
    denom = 1.0 + cos_a
    if denom <= 1e-8:
        return 1e6
    return max(0.0, sin_a / denom)


def boundary_adj(faces, n):
    count = {}
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            key = (u, v) if u < v else (v, u)
            count[key] = count.get(key, 0) + 1
    adj = [[] for _ in range(n)]
    for (a, b), used in count.items():
        if used == 1:
            adj[a].append(b)
            adj[b].append(a)
    return adj


def map_seam(points, verts, adj):
    boundary = [i for i, nbrs in enumerate(adj) if nbrs]
    ids = []
    prev = None
    for point in points:
        pool = adj[prev] if prev is not None else boundary
        best, best_d = None, 1e300
        for index in pool:
            gap = math.dist(verts[index], point)
            if gap < best_d:
                best, best_d = index, gap
        if best is None or best_d > 1e-3:
            best, best_d = None, 1e300
            for index in boundary:
                gap = math.dist(verts[index], point)
                if gap < best_d:
                    best, best_d = index, gap
        if best is None or best_d > 1e-2:
            raise SystemExit(f"seam point is {best_d} from the mesh boundary")
        if not ids or ids[-1] != best:
            ids.append(best)
        prev = best
    return ids


def mean_value_weights(verts, faces):
    acc = {}
    for a, b, c in faces:
        corners = ((a, b, c), (b, c, a), (c, a, b))
        for i, j, k in corners:
            vi, vj, vk = verts[i], verts[j], verts[k]
            acc[(i, j)] = acc.get((i, j), 0.0) + tan_half(
                (vj[0] - vi[0], vj[1] - vi[1], vj[2] - vi[2]),
                (vk[0] - vi[0], vk[1] - vi[1], vk[2] - vi[2]),
            )
    weights = {}
    for (i, j), tan_sum in acc.items():
        length = math.dist(verts[i], verts[j])
        weights[(i, j)] = max(tan_sum / max(length, 1e-15), 1e-12)
    return weights


def solve_width(verts, faces, left, right):
    n = len(verts)
    pinned = {}
    for index in left:
        pinned[index] = 0.0
    for index in right:
        if index in pinned and pinned[index] != 1.0:
            raise SystemExit(f"vertex {index} is on both slits")
        pinned[index] = 1.0
    weights = mean_value_weights(verts, faces)
    free = [i for i in range(n) if i not in pinned]
    index_of = {vertex: i for i, vertex in enumerate(free)}
    nbrs = [[] for _ in range(n)]
    for (i, j), weight in weights.items():
        nbrs[i].append((j, weight))
    matrix = np.zeros((len(free), len(free)), dtype=np.float64)
    rhs = np.zeros(len(free), dtype=np.float64)
    for row, vertex in enumerate(free):
        diag = 0.0
        for other, weight in nbrs[vertex]:
            diag += weight
            if other in pinned:
                rhs[row] += weight * pinned[other]
            else:
                matrix[row, index_of[other]] -= weight
        matrix[row, row] = diag
    solved = np.linalg.solve(matrix, rhs)
    phi = np.zeros(n, dtype=np.float64)
    for vertex, value in pinned.items():
        phi[vertex] = value
    for row, vertex in enumerate(free):
        phi[vertex] = solved[row]
    np.clip(phi, 0.0, 1.0, out=phi)
    for index in left:
        phi[index] = 0.0
    for index in right:
        phi[index] = 1.0
    return phi


def barycentric(point, a, b, c):
    v0 = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
    v1 = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
    v2 = (point[0] - a[0], point[1] - a[1], point[2] - a[2])
    d00 = v0[0] * v0[0] + v0[1] * v0[1] + v0[2] * v0[2]
    d01 = v0[0] * v1[0] + v0[1] * v1[1] + v0[2] * v1[2]
    d11 = v1[0] * v1[0] + v1[1] * v1[1] + v1[2] * v1[2]
    d20 = v2[0] * v0[0] + v2[1] * v0[1] + v2[2] * v0[2]
    d21 = v2[0] * v1[0] + v2[1] * v1[1] + v2[2] * v1[2]
    denom = d00 * d11 - d01 * d01
    if abs(denom) <= 1e-18:
        return 1.0, 0.0, 0.0
    v = (d11 * d20 - d01 * d21) / denom
    w = (d00 * d21 - d01 * d20) / denom
    return 1.0 - v - w, v, w


def nearby_faces(point, verts, faces, grid, mod, cell=2.0):
    base = tuple(int(math.floor(point[k] / cell)) for k in range(3))
    found = []
    seen = set()
    for radius in range(0, 3):
        for dx in range(-radius, radius + 1):
            for dy in range(-radius, radius + 1):
                for dz in range(-radius, radius + 1):
                    if radius and max(abs(dx), abs(dy), abs(dz)) != radius:
                        continue
                    for index in grid.get((base[0] + dx, base[1] + dy, base[2] + dz), ()):
                        if index in seen:
                            continue
                        seen.add(index)
                        a, b, c = faces[index]
                        closest = mod.closest_point_triangle(point, verts[a], verts[b], verts[c])
                        found.append((math.dist(point, closest), index, closest))
        found.sort()
        if found and found[0][0] <= (radius + 1) * cell:
            break
    return [item for item in found if item[0] <= 0.75] or found[:1]


def side_gap(options, banks):
    if not options:
        return -1.0
    best_gap, best_face, _closest = options[0]
    other = [gap for gap, face, _closest in options if banks[face] != banks[best_face]]
    if not other:
        return 10.0
    return other[0] - best_gap


def trace_faces(chain, verts, faces, grid, mod, banks):
    """Stay on one bank of the cut. At the coincident slit the nearest face is ambiguous."""
    options = [nearby_faces(point, verts, faces, grid, mod) for point in chain]
    start = max(range(len(chain)), key=lambda index: side_gap(options[index], banks))
    chosen = [None] * len(chain)

    def pick(index, prev):
        pool = options[index]
        if not pool:
            raise SystemExit("column sample missed the mesh")
        if prev is None:
            return pool[0]
        touched = set(faces[prev])
        linked = [item for item in pool if set(faces[item[1]]) & touched]
        use = linked or pool
        best = min(item[0] for item in use)
        close = [item for item in use if item[0] <= best + 0.05]
        same = [item for item in close if banks[prev] not in ("X", None) and banks[item[1]] == banks[prev]]
        return min(same or close, key=lambda item: item[0])

    chosen[start] = pick(start, None)
    for index in range(start - 1, -1, -1):
        chosen[index] = pick(index, chosen[index + 1][1])
    for index in range(start + 1, len(chain)):
        chosen[index] = pick(index, chosen[index - 1][1])
    return chosen


def sample_column(chain, h, mod, verts, faces, grid, nodes, face_nodes, phi, d_left, d_right, banks):
    samples = []
    traced = trace_faces(chain, verts, faces, grid, mod, banks)
    for (_gap, face, closest), height in zip(traced, h):
        a, b, c = faces[face]
        u, v, w = barycentric(closest, verts[a], verts[b], verts[c])
        samples.append(
            {
                "phi": float(u * phi[a] + v * phi[b] + w * phi[c]),
                "h": float(height),
                "dLeft": float(mod.geodesic_to(closest, d_left, nodes, face_nodes, face)),
                "dRight": float(mod.geodesic_to(closest, d_right, nodes, face_nodes, face)),
                "face": face,
                "point": closest,
            }
        )
    return samples


def median(values):
    ordered = sorted(values)
    return ordered[len(ordered) // 2]


def front_nodes(dist_field, d_right, graph):
    found = []
    seen = set()
    for node, reached in enumerate(dist_field):
        if not math.isfinite(reached) or reached >= UNIT_W:
            continue
        for nxt, _weight in graph[node]:
            far = dist_field[nxt]
            if far < UNIT_W or not math.isfinite(far):
                continue
            if d_right[nxt] <= UNIT_W or not math.isfinite(d_right[nxt]):
                continue
            if nxt in seen:
                continue
            seen.add(nxt)
            # The level set crosses this edge. Place the sample at distance unitW.
            span = far - reached
            u = 0.0 if span <= 1e-12 else (UNIT_W - reached) / span
            found.append((nxt, u, reached, far))
    return found


def node_phi(node, n_verts, phi, parent):
    if node < n_verts:
        return float(phi[node])
    a, b, u = parent[node]
    return float((1.0 - u) * phi[a] + u * phi[b])


def order_columns(records, nodes, graph, n_verts, phi, d_right, parent):
    alive = [rec for rec in records if not rec["deletedLeft"]]
    source = []
    # Left seam is every graph node already at d_right's opposite: φ exactly 0.
    for index, value in enumerate(phi_on_nodes(nodes, n_verts, phi, parent)):
        if value <= 1e-8:
            source.append(index)
    if not source:
        raise SystemExit("width field has no left-seam source")
    ordered = []
    threshold = None
    guard = 0
    while alive and guard < 80:
        guard += 1
        dist_field = mod_multisource(graph, source)
        front = front_nodes(dist_field, d_right, graph)
        if not front:
            print(f"step {guard} empty front, ordered {len(ordered)}")
            break
        front_phi = [node_phi(item[0], n_verts, phi, parent) for item in front]
        source_phi = max(node_phi(node, n_verts, phi, parent) for node in source)
        if threshold is None or min(front_phi) > threshold - 1e-8:
            swallowed = list(front)
            threshold = max(front_phi)
            mode = "raise"
        else:
            swallowed = [item for item, value in zip(front, front_phi) if value < threshold]
            mode = "partial"
            if not swallowed:
                print(f"step {guard} no partial, front phi {min(front_phi):.4f} {max(front_phi):.4f} X {threshold:.4f}")
                break
        new_source = [item[0] for item in swallowed]
        if guard <= 6 or guard % 10 == 0:
            print(
                f"step {guard} {mode} source {len(source)} front {len(front)} take {len(swallowed)} "
                f"phi {min(front_phi):.4f}-{max(front_phi):.4f} srcPhi {source_phi:.4f} X {threshold:.4f}"
            )
        reached = []
        still = []
        for rec in alive:
            center = rec["centerDist"](dist_field)
            if center <= UNIT_W:
                reached.append(rec)
            else:
                still.append(rec)
        reached.sort(key=lambda rec: (rec["medianPhi"], rec["medianH"]))
        for rec in reached:
            rec["indexColumn"] = len(ordered)
            ordered.append(rec)
        alive = still
        source = new_source
    return ordered, alive, threshold, guard


def phi_on_nodes(nodes, n_verts, phi, parent):
    values = [0.0] * len(nodes)
    for index in range(len(nodes)):
        values[index] = node_phi(index, n_verts, phi, parent)
    return values


def mod_multisource(graph, source):
    best = [math.inf] * len(graph)
    heap = []
    for node in source:
        if best[node] == 0.0:
            continue
        best[node] = 0.0
        heap.append((0.0, node))
    while heap:
        reached, node = heapq_pop(heap)
        if reached != best[node]:
            continue
        for nxt, weight in graph[node]:
            cand = reached + weight
            if cand < best[nxt]:
                best[nxt] = cand
                heapq_push(heap, (cand, nxt))
    return best


import heapq as _heapq


def heapq_pop(heap):
    return _heapq.heappop(heap)


def heapq_push(heap, item):
    _heapq.heappush(heap, item)


def build_with_parents(verts, faces, step):
    seen = {}
    nodes = list(verts)
    graph = [[] for _ in verts]
    parent = [None] * len(verts)

    def link(i, j):
        weight = math.dist(nodes[i], nodes[j])
        graph[i].append((j, weight))
        graph[j].append((i, weight))

    def chain(a, b):
        lo, hi = (a, b) if a < b else (b, a)
        if (lo, hi) not in seen:
            pa, pb = verts[lo], verts[hi]
            span = math.dist(pa, pb)
            pieces = max(1, math.ceil(span / step))
            ids = [lo]
            for i in range(1, pieces):
                u = i / pieces
                ids.append(len(nodes))
                nodes.append(tuple(pa[k] + (pb[k] - pa[k]) * u for k in range(3)))
                graph.append([])
                parent.append((lo, hi, u))
            ids.append(hi)
            for left, right in zip(ids, ids[1:]):
                link(left, right)
            seen[(lo, hi)] = ids
        ids = seen[(lo, hi)]
        return ids if a == lo else list(reversed(ids))

    face_nodes = []
    for a, b, c in faces:
        face_nodes.append((chain(a, b), chain(b, c), chain(c, a)))
    return nodes, graph, face_nodes, parent


def opening_distance(point, left_poly, right_poly):
    return min(mod_poly(point, left_poly), mod_poly(point, right_poly))


def mod_poly(point, poly):
    best = 1e300
    for a, b in zip(poly, poly[1:]):
        ab = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
        ap = (point[0] - a[0], point[1] - a[1], point[2] - a[2])
        denom = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]
        u = 0.0 if denom <= 1e-18 else max(0.0, min(1.0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / denom))
        q = (a[0] + ab[0] * u, a[1] + ab[1] * u, a[2] + ab[2] * u)
        best = min(best, math.dist(point, q))
    return best


def cut_opening_jumps(nodes, graph, parent, n_verts, left_ids, right_ids, shared_ids, left_poly, right_poly):
    """Drop steps that hop from the left bank onto the coincident right bank.

    Both ends have to sit within 0.5 of the opening. Same-side edges stay, so
    the front can still leave the left seam into the cut interior. The corner
    bridge is longer than 1, so a length check alone would keep it.
    """
    open_d = [None] * len(nodes)

    def opening_at(node):
        if open_d[node] is None:
            open_d[node] = opening_distance(nodes[node], left_poly, right_poly)
        return open_d[node]

    vertex_side = {}

    def side_of(vertex):
        if vertex in vertex_side:
            return vertex_side[vertex]
        if vertex in left_ids or vertex in shared_ids:
            label = "L"
        elif vertex in right_ids:
            label = "R"
        else:
            point = nodes[vertex]
            best_l = min(math.dist(point, nodes[i]) for i in left_ids)
            best_r = min(math.dist(point, nodes[i]) for i in right_ids)
            if abs(best_l - best_r) <= 1e-4:
                label = "S"
            else:
                label = "L" if best_l < best_r else "R"
        vertex_side[vertex] = label
        return label

    def banks_of(node):
        if node < n_verts:
            return {side_of(node)}
        a, b, _u = parent[node]
        return {side_of(a), side_of(b)}

    drop = set()
    seen = set()
    for i, nbrs in enumerate(graph):
        for j, _weight in nbrs:
            a, b = (i, j) if i < j else (j, i)
            if (a, b) in seen:
                continue
            seen.add((a, b))
            if opening_at(a) > 0.5 or opening_at(b) > 0.5:
                continue
            union = banks_of(a) | banks_of(b)
            if "L" in union and "R" in union:
                drop.add((a, b))
    for i, nbrs in enumerate(graph):
        graph[i] = [(j, weight) for j, weight in nbrs if (min(i, j), max(i, j)) not in drop]
    print(f"removed {len(drop)} opening jumps")


def order_by_shells(columns):
    """Walk geodesic shells of width unitW from the left seam and apply threshold X."""
    alive = [col for col in columns if not col["deletedLeft"]]
    if not alive:
        return [], [], None, 0
    max_left = max(col["medianLeft"] for col in alive)
    ordered = []
    threshold = None
    k = 1
    while alive and (k - 1) * UNIT_W <= max_left + UNIT_W and k <= 400:
        slab = [
            col
            for col in alive
            if (k - 1) * UNIT_W < col["medianLeft"] <= k * UNIT_W and col["medianRight"] > UNIT_W
        ]
        phis = [col["medianPhi"] for col in slab]
        raised = False
        if phis and (threshold is None or min(phis) > threshold):
            threshold = max(phis)
            raised = True
        if threshold is not None:
            limit = k * UNIT_W
            if raised or threshold is None:
                take = [col for col in alive if col["medianLeft"] <= limit and col["medianRight"] > UNIT_W]
            else:
                take = [
                    col
                    for col in alive
                    if col["medianLeft"] <= limit and col["medianPhi"] < threshold and col["medianRight"] > UNIT_W
                ]
            take.sort(key=lambda col: (col["medianPhi"], col["medianH"], col["medianLeft"]))
            chosen = {id(col) for col in take}
            for col in take:
                col["indexColumn"] = len(ordered)
                ordered.append(col)
            alive = [col for col in alive if id(col) not in chosen]
        k += 1
    # Existing columns that sit on the right bank are not inside a front with
    # d_right > unitW. Append them in the same left-to-right key; do not invent one.
    tail = [col for col in alive if col["medianRight"] <= UNIT_W]
    tail.sort(key=lambda col: (col["medianPhi"], col["medianH"]))
    chosen = {id(col) for col in tail}
    for col in tail:
        col["indexColumn"] = len(ordered)
        ordered.append(col)
    alive = [col for col in alive if id(col) not in chosen]
    return ordered, alive, threshold, k


def main():
    mod = load_mod()
    verts, faces = mod.load_mesh()
    chains = mod.load_columns()
    record = json.loads((SRC / "optimized_columns.json").read_text())
    if len(chains) != len(record["segments"]):
        raise SystemExit("column file and json disagree")
    seams = json.loads((SRC / "cut_iteration_0_seams.json").read_text())
    adj = boundary_adj(faces, len(verts))
    left = map_seam([tuple(p) for p in seams["left"]], verts, adj)
    right = map_seam([tuple(p) for p in seams["right"]], verts, adj)
    shared = set(left) & set(right)
    # The slit banks meet at the lower corner. Those vertices are not one side or the other.
    left_pin = [index for index in left if index not in shared]
    right_pin = [index for index in right if index not in shared]
    phi = solve_width(verts, faces, left_pin, right_pin)
    print(f"slit shared {sorted(shared)} left {len(left_pin)} right {len(right_pin)}")
    print(
        f"phi exclusive left {phi[left_pin].min():.3e} {phi[left_pin].max():.3e} "
        f"right {phi[right_pin].min():.3e} {phi[right_pin].max():.3e} range {phi.min():.4f} {phi.max():.4f}"
    )
    nodes, graph, face_nodes, parent = build_with_parents(verts, faces, mod.STEP)
    # Parent u must be from endpoint a when node was created from a->b with a < b.
    # build_with_parents stores (a, b, u) only when a < b because samples() creates along key order.
    # Verify a parent node sits on the segment.
    for index, info in enumerate(parent):
        if info is None:
            continue
        a, b, u = info
        predict = tuple(verts[a][k] + (verts[b][k] - verts[a][k]) * u for k in range(3))
        if math.dist(predict, nodes[index]) > 1e-6:
            raise SystemExit(f"steiner parent mismatch at {index}")
    left_poly = [tuple(p) for p in seams["left"]]
    right_poly = [tuple(p) for p in seams["right"]]
    # Seed only the left-bank vertices. Euclidean proximity would also mark the
    # coincident right bank, and the swallow would grow on both sides at once.
    left_ids = set(left_pin)
    right_ids = set(right_pin)
    cut_opening_jumps(nodes, graph, parent, len(verts), left_ids, right_ids, shared, left_poly, right_poly)
    d_left = mod.multisource(graph, left_pin)
    d_right = mod.multisource(graph, right_pin)
    finite_right = sum(1 for index in right_pin if math.isfinite(d_left[index]))
    print(f"right-bank vertices reached from the left seam {finite_right}/{len(right_pin)}")
    vertex_side = ["L" if index in left_ids or index in shared else "R" if index in right_ids else None for index in range(len(verts))]
    left_pts = [verts[index] for index in left_pin]
    right_pts = [verts[index] for index in right_pin]
    for index, point in enumerate(verts):
        if vertex_side[index] is not None:
            continue
        best_l = min(math.dist(point, item) for item in left_pts)
        best_r = min(math.dist(point, item) for item in right_pts)
        vertex_side[index] = "L" if best_l <= best_r else "R"
    banks = []
    for face in faces:
        has_l = any(vertex in left_ids for vertex in face)
        has_r = any(vertex in right_ids for vertex in face)
        if has_l and has_r:
            banks.append("X")
        elif has_l:
            banks.append("L")
        elif has_r:
            banks.append("R")
        else:
            votes_l = sum(vertex_side[vertex] == "L" for vertex in face)
            banks.append("L" if votes_l >= 2 else "R")
    grid = mod.face_grid(verts, faces, 2.0)
    columns = []
    for chain, seg in zip(chains, record["segments"]):
        samples = sample_column(chain, seg["h"], mod, verts, faces, grid, nodes, face_nodes, phi, d_left, d_right, banks)
        columns.append(
            {
                "segment": seg,
                "type": seg["type"],
                "sources": seg["sources"],
                "samples": samples,
                "medianPhi": median(item["phi"] for item in samples),
                "minPhi": min(item["phi"] for item in samples),
                "maxPhi": max(item["phi"] for item in samples),
                "minLeft": min(item["dLeft"] for item in samples),
                "maxLeft": max(item["dLeft"] for item in samples),
                "medianLeft": median(item["dLeft"] for item in samples),
                "medianRight": median(item["dRight"] for item in samples),
                "medianH": median(item["h"] for item in samples),
                "deletedLeft": False,
                "indexColumn": None,
            }
        )
        columns[-1]["centerDist"] = None  # filled during swallow via closure

    fulls = [col for col in columns if col["type"] == "FULL"]
    if not fulls:
        raise SystemExit("no FULL column")
    anchor = min(fulls, key=lambda col: (col["minLeft"], col["medianPhi"]))
    deleted = []
    for col in columns:
        if col is anchor or col["type"] == "FULL":
            continue
        # Entirely on the seam side of the anchor: every sample is closer to the
        # left slit than the anchor's nearest sample.
        # A short sits between the seam and the anchor when its middle is closer
        # to the left slit than the anchor's middle.
        if col["medianLeft"] < anchor["medianLeft"] - 1e-6 or col["medianPhi"] < anchor["medianPhi"] - 1e-4:
            col["deletedLeft"] = True
            deleted.append(col)
    print(
        "anchor",
        anchor["sources"],
        anchor["type"],
        "minLeft",
        round(anchor["minLeft"], 3),
        "medianPhi",
        round(anchor["medianPhi"], 4),
        "deleted",
        len(deleted),
        [col["sources"] for col in deleted],
    )

    def bind_center(col):
        def center_dist(dist_field):
            best = math.inf
            # The center is the sample nearest the median φ.
            target = col["medianPhi"]
            sample = min(col["samples"], key=lambda item: abs(item["phi"] - target))
            face = sample["face"]
            for chain in face_nodes[face]:
                for node in chain:
                    best = min(best, math.dist(sample["point"], nodes[node]) + dist_field[node])
            return best
        col["centerDist"] = center_dist

    for col in columns:
        bind_center(col)

    ordered, leftover, threshold, steps = order_by_shells(columns)
    def brief(col, index):
        return (
            index,
            col["type"],
            col["sources"],
            round(col["medianPhi"], 3),
            round(col["medianLeft"], 2),
            round(col["medianRight"], 2),
        )
    print("early", [brief(col, index) for index, col in enumerate(ordered[:12])])
    print("late", [brief(col, len(ordered) - 12 + index) for index, col in enumerate(ordered[-12:])])
    early_max_phi = max(col["medianPhi"] for col in ordered[:12])
    late_min_phi = min(col["medianPhi"] for col in ordered[-12:])
    early_min_right = min(col["medianRight"] for col in ordered[:20])
    if early_max_phi > 0.35 or late_min_phi < 0.75 or early_min_right < 5:
        raise SystemExit(
            f"order still touches both banks early={early_max_phi:.3f} late={late_min_phi:.3f} right={early_min_right:.2f}"
        )
    if not ordered or ordered[0] is not anchor:
        raise SystemExit(
            "first ordered column is not the leftmost FULL: "
            + str(None if not ordered else (ordered[0]["sources"], ordered[0]["type"]))
        )
    for index, col in enumerate(ordered):
        col["segment"]["indexColumn"] = index
        col["segment"]["deletedLeft"] = False
    for col in deleted:
        col["segment"]["indexColumn"] = None
        col["segment"]["deletedLeft"] = True
    for col in leftover:
        col["segment"]["indexColumn"] = None
        col["segment"]["deletedLeft"] = False
    visible = {"FULL": 0, "SHORT_BEGIN": 0, "SHORT_END": 0, "SHORT_INNER": 0}
    for col in columns:
        if col["deletedLeft"]:
            continue
        visible[col["type"]] += 1
    record["order"] = {
        "method": "left-bank geodesic shells of width unitW, no jump across the opening, harmonic threshold X",
        "unitW": UNIT_W,
        "widthField": "mean-value harmonic, left Dirichlet 0, right Dirichlet 1, top and bottom Neumann",
        "anchorSources": anchor["sources"],
        "deletedLeft": len(deleted),
        "deletedLeftSources": [col["sources"] for col in deleted],
        "ordered": len(ordered),
        "firstIndex": 0,
        "firstIsFull": True,
        "unassigned": len(leftover),
        "unassignedSources": [col["sources"] for col in leftover],
        "threshold": threshold,
        "steps": steps,
        "earlyMaxPhi": round(early_max_phi, 4),
        "lateMinPhi": round(late_min_phi, 4),
        "earlyMinRight": round(early_min_right, 3),
        "visibleCounts": visible,
    }
    (SRC / "optimized_columns.json").write_text(json.dumps(record) + "\n")
    print(json.dumps(record["order"], indent=2))


if __name__ == "__main__":
    main()
