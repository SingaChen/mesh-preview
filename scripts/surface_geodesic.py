#!/usr/bin/env python3
"""Exact geodesic distance on a triangle mesh.

Window propagation is the Mitchell–Mount–Papadimitriou algorithm in the form
used by Surazhsky, Surazhsky, Kirsanov, Gortler and Hoppe (2005). The core
queue, cone cut, and window trimming follow the MIT-licensed exposition at
https://algorithm.tamnd.com/mmp-geodesic-algorithm/ (SPDX-License-Identifier:
MIT). This module adds in-face sources, a distance cap, point and segment
queries, and path reconstruction. Those extensions are original to this file.

A shortest path is straight inside a face and straight across an edge in the
unfolding. It passes through a vertex only at a border vertex or a vertex
whose face angles sum to at least 2π. Distances are Euclidean lengths on the
piecewise-flat surface, not straight chords through the volume.
"""

from __future__ import annotations

import heapq
import math
from dataclasses import dataclass

QUEUED, DONE, DEAD = 0, 1, 2
INF = float("inf")


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _norm(a):
    return math.sqrt(_dot(a, a))


def _dist(a, b):
    return math.dist(a, b)


def _lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def _hypot2(x, y):
    return math.hypot(x, y)


def closest_point_triangle(p, a, b, c):
    """Closest point of triangle abc to p, with barycentric weights of a, b, c."""
    ab, ac, ap = _sub(b, a), _sub(c, a), _sub(p, a)
    d1, d2 = _dot(ab, ap), _dot(ac, ap)
    if d1 <= 0.0 and d2 <= 0.0:
        return a, (1.0, 0.0, 0.0)
    bp = _sub(p, b)
    d3, d4 = _dot(ab, bp), _dot(ac, bp)
    if d3 >= 0.0 and d4 <= d3:
        return b, (0.0, 1.0, 0.0)
    vc = d1 * d4 - d3 * d2
    if vc <= 0.0 and d1 >= 0.0 and d3 <= 0.0:
        v = d1 / (d1 - d3)
        return _add(a, _mul(ab, v)), (1.0 - v, v, 0.0)
    cp = _sub(p, c)
    d5, d6 = _dot(ab, cp), _dot(ac, cp)
    if d6 >= 0.0 and d5 <= d6:
        return c, (0.0, 0.0, 1.0)
    vb = d5 * d2 - d1 * d6
    if vb <= 0.0 and d2 >= 0.0 and d6 <= 0.0:
        w = d2 / (d2 - d6)
        return _add(a, _mul(ac, w)), (1.0 - w, 0.0, w)
    va = d3 * d6 - d5 * d4
    if va <= 0.0 and (d4 - d3) >= 0.0 and (d5 - d6) >= 0.0:
        w = (d4 - d3) / ((d4 - d3) + (d5 - d6))
        return _add(b, _mul(_sub(c, b), w)), (0.0, 1.0 - w, w)
    denom = va + vb + vc
    v = vb / denom
    w = vc / denom
    u = 1.0 - v - w
    return _add(a, _add(_mul(ab, v), _mul(ac, w))), (u, v, w)


def _classify_bary(ids, bary):
    """Vertex or edge of this face when the closest point sits on its boundary."""
    weights = [max(0.0, float(w)) for w in bary]
    total = sum(weights)
    if total <= 1e-15:
        return ids[0], None
    weights = [w / total for w in weights]
    if max(weights) >= 1.0 - 1e-7:
        return ids[weights.index(max(weights))], None
    for index, weight in enumerate(weights):
        if weight <= 1e-7:
            a, b = ids[(index + 1) % 3], ids[(index + 2) % 3]
            return None, (min(a, b), max(a, b))
    return None, None


def point_segment_distance(point, a, b):
    ab = _sub(b, a)
    denom = _dot(ab, ab)
    if denom <= 1e-24:
        return _dist(point, a), a
    t = max(0.0, min(1.0, _dot(_sub(point, a), ab) / denom))
    q = _lerp(a, b, t)
    return _dist(point, q), q


# A point this close to a face is still on the mesh. The two copies of the
# side seam sit about 4e-7 apart for a tip that is exactly on one copy, which
# is larger than 1e-8 and smaller than this.
ON_MESH = 1e-5


@dataclass
class Location:
    face: int
    bary: tuple
    point: tuple
    gap: float
    vertex: int | None = None
    edge: tuple | None = None
    # Another face that does not share a vertex is also within ON_MESH.
    # That is the coincident side seam. Such a point must not seed a walk.
    ambiguous: bool = False


class Window:
    __slots__ = ("edge", "face", "b0", "b1", "sx", "sy", "sigma", "state", "ver", "birth")

    def __init__(self, edge, face, b0, b1, sx, sy, sigma, birth):
        self.edge = edge
        self.face = face
        self.b0 = b0
        self.b1 = b1
        self.sx = sx
        self.sy = sy
        self.sigma = sigma
        self.birth = birth
        self.state = QUEUED
        self.ver = 0

    def at(self, x):
        return self.sigma + _hypot2(x - self.sx, self.sy)

    def key(self):
        if self.b0 <= self.sx <= self.b1:
            return self.sigma + abs(self.sy)
        return min(self.at(self.b0), self.at(self.b1))

    def route(self):
        return {
            "edge": self.edge,
            "sx": self.sx,
            "sy": self.sy,
            "sigma": self.sigma,
            "birth": self.birth,
        }


def _crossing_roots(w, other, lo, hi):
    d = other.sigma - w.sigma
    hw, hx = w.sy * w.sy, other.sy * other.sy
    p = -2 * (w.sx - other.sx)
    q = w.sx * w.sx - other.sx * other.sx + hw - hx - d * d
    a2 = p * p - 4 * d * d
    a1 = 2 * p * q + 8 * d * d * other.sx
    a0 = q * q - 4 * d * d * (other.sx * other.sx + hx)
    scale = max(abs(a2), abs(a1), abs(a0), 1e-300)
    roots = []
    if abs(d) <= 1e-13 * (abs(w.sigma) + abs(other.sigma) + 1):
        if p != 0:
            roots.append(-(q + d * d) / p)
    elif abs(a2) <= 1e-12 * scale:
        if abs(a1) > 1e-12 * scale:
            roots.append(-a0 / a1)
    else:
        disc = a1 * a1 - 4 * a2 * a0
        if disc >= -1e-12 * a1 * a1:
            r = math.sqrt(max(disc, 0.0))
            roots.extend([(-a1 - r) / (2 * a2), (-a1 + r) / (2 * a2)])
    return sorted(t for t in roots if lo < t < hi)


def _minus(lo, hi, cuts, tol):
    pieces = [(lo, hi)]
    for c0, c1 in cuts:
        nxt = []
        for a, b in pieces:
            if c1 <= a or c0 >= b:
                nxt.append((a, b))
                continue
            if c0 > a:
                nxt.append((a, c0))
            if c1 < b:
                nxt.append((c1, b))
        pieces = nxt
    return [(a, b) for a, b in pieces if b - a > tol]


class SurfaceMesh:
    """Manifold triangle mesh with a spatial index for closest-point queries."""

    def __init__(self, points, faces, cell=2.0):
        self.P = [tuple(map(float, p)) for p in points]
        self.F = [tuple(int(i) for i in f) for f in faces]
        self.cell = cell
        n = len(self.P)
        self.edge_faces = {}
        self.vfaces = [[] for _ in range(n)]
        self.angle = [0.0] * n
        for fid, f in enumerate(self.F):
            if len(f) != 3:
                raise ValueError("geodesic mesh faces must be triangles")
            for k in range(3):
                a, b = f[k], f[(k + 1) % 3]
                self.edge_faces.setdefault((min(a, b), max(a, b)), []).append(fid)
                v, c, d = f[k], f[(k + 1) % 3], f[(k + 2) % 3]
                self.vfaces[v].append(fid)
                x, y = _sub(self.P[c], self.P[v]), _sub(self.P[d], self.P[v])
                denom = _norm(x) * _norm(y)
                if denom <= 1e-18:
                    raise ValueError(f"degenerate face {fid}")
                self.angle[v] += math.acos(max(-1.0, min(1.0, _dot(x, y) / denom)))
        for edge, owners in self.edge_faces.items():
            if len(owners) > 2:
                raise ValueError(f"non-manifold edge {edge}")
        self.border = [False] * n
        self.edge_len = {}
        for (a, b), owners in self.edge_faces.items():
            self.edge_len[(a, b)] = _dist(self.P[a], self.P[b])
            if len(owners) == 1:
                self.border[a] = self.border[b] = True
        self.pseudo = [
            self.border[v] or self.angle[v] >= 2 * math.pi - 1e-8 for v in range(n)
        ]
        self.frames = {}
        grid = {}
        for fid, (a, b, c) in enumerate(self.F):
            xs = (self.P[a][0], self.P[b][0], self.P[c][0])
            ys = (self.P[a][1], self.P[b][1], self.P[c][1])
            zs = (self.P[a][2], self.P[b][2], self.P[c][2])
            x0, x1 = math.floor(min(xs) / cell), math.floor(max(xs) / cell)
            y0, y1 = math.floor(min(ys) / cell), math.floor(max(ys) / cell)
            z0, z1 = math.floor(min(zs) / cell), math.floor(max(zs) / cell)
            for x in range(x0, x1 + 1):
                for y in range(y0, y1 + 1):
                    for z in range(z0, z1 + 1):
                        grid.setdefault((x, y, z), []).append(fid)
        self.grid = grid

    def third(self, fid, edge):
        return next(v for v in self.F[fid] if v != edge[0] and v != edge[1])

    def frame(self, edge, fid):
        """(|pq|, x, y) of the third vertex. y > 0 on the interior of fid."""
        key = (edge[0], edge[1], fid)
        hit = self.frames.get(key)
        if hit is None:
            p, q = self.P[edge[0]], self.P[edge[1]]
            r = self.P[self.third(fid, edge)]
            length = _norm(_sub(q, p))
            if length <= 1e-15:
                raise ValueError("zero-length edge")
            u = tuple(c / length for c in _sub(q, p))
            w = _sub(r, p)
            x = _dot(w, u)
            y = math.sqrt(max(_dot(w, w) - x * x, 0.0))
            hit = (length, x, y)
            self.frames[key] = hit
        return hit

    def other_face(self, edge, fid):
        for owner in self.edge_faces[edge]:
            if owner != fid:
                return owner
        return None

    def point_on_edge(self, edge, x):
        length = self.edge_len[edge]
        t = 0.0 if length <= 1e-15 else max(0.0, min(1.0, x / length))
        return _lerp(self.P[edge[0]], self.P[edge[1]], t)

    def edges_of(self, fid):
        f = self.F[fid]
        return [(min(f[k], f[(k + 1) % 3]), max(f[k], f[(k + 1) % 3])) for k in range(3)]

    def locate(self, point, near_face=None):
        """Closest point on the surface.

        Vertices that coincide in space but are distinct on the mesh (the
        left and right seams) both come back within ON_MESH. `near_face`
        keeps a walk on the side that shares a real vertex with the previous
        face. The other copy can be a few 1e-7 closer; that is still the
        same point on this side of the slit, so it does not win.
        """
        base = tuple(int(math.floor(point[k] / self.cell)) for k in range(3))
        best_gap = INF
        best = None
        hits = []
        seen = set()
        for rad in range(0, 24):
            for dx in range(-rad, rad + 1):
                for dy in range(-rad, rad + 1):
                    for dz in range(-rad, rad + 1):
                        if rad and max(abs(dx), abs(dy), abs(dz)) != rad:
                            continue
                        for fid in self.grid.get((base[0] + dx, base[1] + dy, base[2] + dz), ()):
                            if fid in seen:
                                continue
                            seen.add(fid)
                            a, b, c = self.F[fid]
                            q, w = closest_point_triangle(point, self.P[a], self.P[b], self.P[c])
                            gap = _dist(point, q)
                            if gap < best_gap:
                                best_gap = gap
                                best = (gap, fid, q, w)
                            if gap <= ON_MESH:
                                hits.append((gap, fid, q, w))
            if best is not None and best_gap <= rad * self.cell:
                break
        if best is None:
            raise RuntimeError("closest-point query missed every face")
        # Without a previous face, only faces tied with the nearest one count.
        # With a previous face, any face that is still on the mesh and shares
        # a vertex with that face stays in the walk. The other seam copy is
        # excluded because it uses the other vertex chain.
        pool = [hit for hit in hits if hit[0] <= best_gap + 1e-8] or [best]
        if near_face is not None:
            hint = set(self.F[near_face])
            preferred = [hit for hit in hits if hint.intersection(self.F[hit[1]])]
            if preferred:
                pool = preferred
        pool.sort(key=lambda hit: (hit[0], hit[1]))
        gap, fid, q, bary = pool[0]
        vertex, edge = _classify_bary(self.F[fid], bary)
        if vertex is not None:
            q = self.P[vertex]
            gap = _dist(point, q)
        chosen = set(self.F[fid])
        ambiguous = any(
            hit[1] != fid and hit[0] <= ON_MESH and not chosen.intersection(self.F[hit[1]])
            for hit in hits
        )
        return Location(fid, bary, q, gap, vertex, edge, ambiguous)

    def incident_faces(self, loc):
        if loc.vertex is not None:
            return self.vfaces[loc.vertex]
        if loc.edge is not None:
            return self.edge_faces[loc.edge]
        return [loc.face]


class GeodesicField:
    """Geodesic distance from one surface point, capped at max_dist.

    Queries at or beyond max_dist return max_dist. A result strictly below
    max_dist is the exact surface distance, up to the trimming tolerance.
    """

    def __init__(self, mesh: SurfaceMesh, source: Location, max_dist: float):
        self.mesh = mesh
        self.source = source
        self.source_point = source.point
        self.max_dist = max_dist
        n = len(mesh.P)
        self.dist = [INF] * n
        self.pred = [None] * n
        self.spawned = [False] * n
        self.windows = {edge: [] for edge in mesh.edge_faces}
        self.heap = []
        self._seq = 0
        self._propagate()

    def _push(self, key, item, ver):
        if key > self.max_dist:
            return
        self._seq += 1
        heapq.heappush(self.heap, (key, self._seq, item, ver))

    def _update(self, vertex, distance, pred):
        if distance > self.max_dist or distance >= self.dist[vertex]:
            return
        self.dist[vertex] = distance
        self.pred[vertex] = pred
        self._push(distance, vertex, -1)

    def _insert(self, edge, face, b0, b1, sx, sy, sigma, birth):
        length = self.mesh.frame(edge, face)[0]
        tol = 1e-10 * max(length, 1e-6)
        b0, b1 = max(b0, 0.0), min(b1, length)
        if b1 - b0 <= tol:
            if b0 <= tol:
                self._update(edge[0], sigma + _hypot2(sx, sy), self._edge_pred(edge, 0.0, sx, sy, sigma, birth))
            if b1 >= length - tol:
                self._update(
                    edge[1],
                    sigma + _hypot2(length - sx, sy),
                    self._edge_pred(edge, length, sx, sy, sigma, birth),
                )
            return
        probe = Window(edge, face, b0, b1, sx, sy, sigma, birth)
        if probe.key() > self.max_dist:
            return
        if b0 <= tol:
            self._update(edge[0], probe.at(0.0), self._edge_pred(edge, 0.0, sx, sy, sigma, birth))
        if b1 >= length - tol:
            self._update(edge[1], probe.at(length), self._edge_pred(edge, length, sx, sy, sigma, birth))
        mine = [(b0, b1)]
        for other in list(self.windows[edge]):
            if other.state == DEAD or other.b1 <= b0 or other.b0 >= b1:
                continue
            better = []
            worse = []
            for m0, m1 in mine:
                lo, hi = max(m0, other.b0), min(m1, other.b1)
                if hi - lo <= tol:
                    continue
                cuts = [lo] + _crossing_roots(probe, other, lo, hi) + [hi]
                for c0, c1 in zip(cuts, cuts[1:]):
                    mid = (c0 + c1) / 2
                    (better if probe.at(mid) < other.at(mid) - tol else worse).append((c0, c1))
            if worse:
                mine = [piece for m0, m1 in mine for piece in _minus(m0, m1, worse, tol)]
            if better:
                rest = _minus(other.b0, other.b1, better, tol)
                if not rest:
                    other.state = DEAD
                    self.windows[edge].remove(other)
                else:
                    other.b0, other.b1 = rest[0]
                    other.ver += 1
                    if other.state == QUEUED:
                        self._push(other.key(), other, other.ver)
                    for a, b in rest[1:]:
                        piece = Window(edge, other.face, a, b, other.sx, other.sy, other.sigma, other.birth)
                        piece.state = other.state
                        self.windows[edge].append(piece)
                        if piece.state == QUEUED:
                            self._push(piece.key(), piece, piece.ver)
            if not mine:
                return
        for a, b in mine:
            piece = Window(edge, face, a, b, sx, sy, sigma, birth)
            self.windows[edge].append(piece)
            self._push(piece.key(), piece, piece.ver)

    def _edge_pred(self, edge, x, sx, sy, sigma, birth):
        return {
            "kind": "window",
            "route": {"edge": edge, "sx": sx, "sy": sy, "sigma": sigma, "birth": birth},
            "x": x,
        }

    def _propagate_window(self, window):
        edge, face = window.edge, window.face
        length, rx, ry = self.mesh.frame(edge, face)
        third = self.mesh.third(face, edge)
        sx, sy = window.sx, window.sy

        def hit(px, py):
            return sx + (px - sx) * (-sy) / (py - sy)

        gr = hit(rx, ry)
        tol = 1e-10 * length
        if window.b0 - tol <= gr <= window.b1 + tol:
            distance = window.sigma + _hypot2(rx - sx, ry - sy)
            self._update(third, distance, self._edge_pred(edge, gr, sx, sy, window.sigma, window.birth))
        pairs = (
            ((edge[0], (0.0, 0.0), 0.0), (third, (rx, ry), gr), (length, 0.0)),
            ((third, (rx, ry), gr), (edge[1], (length, 0.0), length), (0.0, 0.0)),
        )
        for (i, (ax, ay), ga), (j, (bx, by), gb), (ox, oy) in pairs:
            ne = (min(i, j), max(i, j))
            nxt = self.mesh.other_face(ne, face)
            if nxt is None:
                continue
            lo, hi = max(window.b0, min(ga, gb)), min(window.b1, max(ga, gb))
            if hi - lo <= tol:
                continue
            ex, ey = bx - ax, by - ay

            def at(xv, ax=ax, ay=ay, ex=ex, ey=ey, ga=ga, gb=gb):
                if abs(xv - ga) <= tol * 0.1:
                    return 0.0
                if abs(xv - gb) <= tol * 0.1:
                    return 1.0
                dx, dy = xv - sx, -sy
                wx, wy = ax - sx, ay - sy
                denom = dx * ey - dy * ex
                if abs(denom) <= 1e-18:
                    return 0.0
                return (wx * dy - wy * dx) / denom

            t0, t1 = at(lo), at(hi)
            if i > j:
                ax, ay, bx, by, t0, t1 = bx, by, ax, ay, 1.0 - t0, 1.0 - t1
            ln = _hypot2(bx - ax, by - ay)
            if ln <= 1e-15:
                continue
            ux, uy = (bx - ax) / ln, (by - ay) / ln
            vx, vy = -uy, ux
            if (ox - ax) * vx + (oy - ay) * vy > 0:
                vx, vy = -vx, -vy
            nsx = (sx - ax) * ux + (sy - ay) * uy
            nsy = (sx - ax) * vx + (sy - ay) * vy
            if nsy > -1e-12 * ln:
                continue
            birth = {
                "kind": "window",
                "route": window.route(),
                "ax": ax,
                "ay": ay,
                "bx": bx,
                "by": by,
                "ln": ln,
            }
            self._insert(ne, nxt, min(t0, t1) * ln, max(t0, t1) * ln, nsx, nsy, window.sigma, birth)

    def _spawn(self, vertex):
        birth = {"kind": "vertex", "vertex": vertex}
        for face in self.mesh.vfaces[vertex]:
            others = [v for v in self.mesh.F[face] if v != vertex]
            a, b = others
            edge = (min(a, b), max(a, b))
            length, x, y = self.mesh.frame(edge, face)
            nxt = self.mesh.other_face(edge, face)
            if nxt is None:
                self._update(edge[0], self.dist[vertex] + _hypot2(x, y), {"kind": "vertex_face", "vertex": vertex})
                self._update(
                    edge[1],
                    self.dist[vertex] + _hypot2(length - x, y),
                    {"kind": "vertex_face", "vertex": vertex},
                )
            else:
                self._insert(edge, nxt, 0.0, length, x, -y, self.dist[vertex], birth)

    def _seed(self):
        loc = self.source
        if loc.vertex is not None:
            self.dist[loc.vertex] = 0.0
            self.pred[loc.vertex] = {"kind": "origin"}
            self._push(0.0, loc.vertex, -1)
            return
        birth = {"kind": "source"}
        faces = self.mesh.incident_faces(loc)
        seeded = set()
        for face in faces:
            for edge in self.mesh.edges_of(face):
                if loc.edge is not None and edge == loc.edge:
                    self._update(edge[0], _dist(loc.point, self.mesh.P[edge[0]]), {"kind": "source_face"})
                    self._update(edge[1], _dist(loc.point, self.mesh.P[edge[1]]), {"kind": "source_face"})
                    continue
                nxt = self.mesh.other_face(edge, face)
                if nxt is None or (edge, nxt) in seeded:
                    continue
                length = self.mesh.edge_len[edge]
                # Unfold the source across this edge into the neighbor. Both
                # frames share the edge parameter; the neighbor interior is
                # y > 0, so the source face lies at y < 0. Projecting the 3D
                # point into the neighbor plane is wrong once the faces fold.
                sx, sy_own = self._coords_in_frame(edge, face, loc.point)
                sy = -sy_own
                if sy > -1e-10 * max(length, 1.0):
                    continue
                seeded.add((edge, nxt))
                self._insert(edge, nxt, 0.0, length, sx, sy, 0.0, birth)
            for vertex in self.mesh.F[face]:
                self._update(vertex, _dist(loc.point, self.mesh.P[vertex]), {"kind": "source_face"})

    def _coords_in_frame(self, edge, face, point):
        """2D coords with edge[0] at (0, 0), edge[1] at (L, 0), face interior y > 0."""
        origin = self.mesh.P[edge[0]]
        dest = self.mesh.P[edge[1]]
        length = self.mesh.edge_len[edge]
        u = _mul(_sub(dest, origin), 1.0 / length)
        _length, rx, ry = self.mesh.frame(edge, face)
        third = self.mesh.P[self.mesh.third(face, edge)]
        normal_side = _sub(third, _add(origin, _mul(u, rx)))
        ny = _norm(normal_side)
        if ny <= 1e-15:
            v = (0.0, 0.0, 0.0)
        else:
            v = _mul(normal_side, 1.0 / ny)
        w = _sub(point, origin)
        return _dot(w, u), _dot(w, v)

    def _propagate(self):
        self._seed()
        mesh = self.mesh
        while self.heap:
            key, _seq, item, ver = heapq.heappop(self.heap)
            if key > self.max_dist:
                break
            if ver == -1:
                vertex = item
                if key > self.dist[vertex] + 1e-12 or self.spawned[vertex]:
                    continue
                if vertex == self.source.vertex or mesh.pseudo[vertex]:
                    self.spawned[vertex] = True
                    self._spawn(vertex)
            else:
                if item.state != QUEUED or item.ver != ver:
                    continue
                item.state = DONE
                self._propagate_window(item)

    def _direct(self, loc):
        if loc.face in self.mesh.incident_faces(self.source) or self.source.face == loc.face:
            if self.source.vertex is not None and loc.face not in self.mesh.vfaces[self.source.vertex]:
                return None
            if self.source.edge is not None and loc.face not in self.mesh.edge_faces[self.source.edge]:
                if loc.face != self.source.face:
                    return None
            return _dist(self.source_point, loc.point)
        return None

    def distance_to_location(self, loc: Location) -> float:
        direct = self._direct(loc)
        best = self.max_dist if direct is None else min(self.max_dist, direct)
        if loc.vertex is not None:
            best = min(best, self.dist[loc.vertex])
        if loc.edge is not None:
            # The point already lies on the edge, so the distance is the
            # window value there. A ray test into the face has no height.
            best = min(best, self._edge_value(loc.edge, loc.point))
        for vertex in self.mesh.F[loc.face]:
            if self.dist[vertex] <= self.max_dist:
                best = min(best, self.dist[vertex] + _dist(self.mesh.P[vertex], loc.point))
        for edge in self.mesh.edges_of(loc.face):
            px, py = self._coords_in_frame(edge, loc.face, loc.point)
            if py <= 1e-12:
                continue
            for window in self.windows[edge]:
                if window.state == DEAD or window.face != loc.face or window.sy >= -1e-12:
                    continue
                denom = py - window.sy
                if abs(denom) <= 1e-15:
                    continue
                g = window.sx + (px - window.sx) * (-window.sy) / denom
                length = self.mesh.edge_len[edge]
                tol = 1e-8 * max(length, 1.0)
                if window.b0 - tol <= g <= window.b1 + tol:
                    best = min(best, window.sigma + _hypot2(px - window.sx, py - window.sy))
        return best

    def distance_to_segment(self, face, a, b) -> float:
        """Surface distance from the source to the segment ab lying in one face."""
        chord, _ = point_segment_distance(self.source_point, a, b)
        if chord >= self.max_dist:
            return self.max_dist
        best = self.max_dist
        if face in self.mesh.incident_faces(self.source):
            best = min(best, chord)
        for vertex in self.mesh.F[face]:
            if self.dist[vertex] <= self.max_dist:
                gap, _ = point_segment_distance(self.mesh.P[vertex], a, b)
                best = min(best, self.dist[vertex] + gap)
        for edge in self.mesh.edges_of(face):
            for window in self.windows[edge]:
                if window.state == DEAD or window.face != face or window.key() >= best:
                    continue
                best = min(best, self._window_segment(window, a, b, best))
        return best

    def _edge_parameter(self, edge, point):
        length = self.mesh.edge_len[edge]
        if length <= 1e-15:
            return 0.0
        origin = self.mesh.P[edge[0]]
        dest = self.mesh.P[edge[1]]
        span = _sub(dest, origin)
        denom = _dot(span, span)
        if denom <= 1e-18:
            return 0.0
        t = _dot(_sub(point, origin), span) / denom
        return max(0.0, min(length, t * length))

    def _edge_value(self, edge, point):
        x = self._edge_parameter(edge, point)
        best = self.max_dist
        length = self.mesh.edge_len[edge]
        tol = 1e-8 * max(length, 1.0)
        for window in self.windows[edge]:
            if window.state == DEAD:
                continue
            if window.b0 - tol <= x <= window.b1 + tol:
                best = min(best, window.at(x))
        return best

    def _window_segment(self, window, a, b, best):
        lo, hi = window.b0, window.b1
        if hi - lo <= 1e-12:
            return best

        def value(x):
            point = self.mesh.point_on_edge(window.edge, x)
            gap, _ = point_segment_distance(point, a, b)
            return window.at(x) + gap

        left, right = value(lo), value(hi)
        current = min(best, left, right)
        for _ in range(60):
            m1 = left_t = lo + (hi - lo) / 3
            m2 = lo + 2 * (hi - lo) / 3
            f1, f2 = value(m1), value(m2)
            current = min(current, f1, f2)
            if f1 < f2:
                hi = m2
            else:
                lo = m1
        return current

    def distance_to_segments(self, segments) -> float:
        """segments are (face, p, q) lying in that face. Returns a value capped at max_dist."""
        best = self.max_dist
        for face, a, b in segments:
            if best <= 1e-12:
                break
            gap = self.distance_to_segment(face, a, b)
            if gap < best:
                best = gap
        return best

    def _parent_param(self, birth, child_x):
        ln = birth["ln"]
        t = 0.0 if ln <= 1e-15 else child_x / ln
        t = min(1.0, max(0.0, t))
        px = birth["ax"] + t * (birth["bx"] - birth["ax"])
        py = birth["ay"] + t * (birth["by"] - birth["ay"])
        route = birth["route"]
        sx, sy = route["sx"], route["sy"]
        denom = py - sy
        if abs(denom) <= 1e-15:
            return sx
        return sx + (px - sx) * (-sy) / denom

    def _path_route(self, route, xparam):
        points = []
        guard = 0
        current = route
        cx = xparam
        while current is not None and guard < 4096:
            guard += 1
            points.append(self.mesh.point_on_edge(current["edge"], cx))
            birth = current["birth"]
            if birth["kind"] == "source":
                points.append(self.source_point)
                break
            if birth["kind"] == "vertex":
                vertex = birth["vertex"]
                points.append(self.mesh.P[vertex])
                pred = self.pred[vertex]
                if pred is None or pred.get("kind") == "origin":
                    break
                if pred.get("kind") == "source_face":
                    points.append(self.source_point)
                    break
                if pred.get("kind") == "vertex_face":
                    points.append(self.mesh.P[pred["vertex"]])
                    pred = self.pred[pred["vertex"]]
                    if pred is None or pred.get("kind") in ("origin", "source_face"):
                        if pred and pred.get("kind") == "source_face":
                            points.append(self.source_point)
                        break
                if pred.get("kind") != "window":
                    break
                current = pred["route"]
                cx = pred["x"]
                continue
            if birth["kind"] == "window":
                cx = self._parent_param(birth, cx)
                current = birth["route"]
                continue
            break
        points.reverse()
        return _dedup(points)

    def _path_from_vertex(self, vertex):
        if vertex == self.source.vertex or (self.pred[vertex] or {}).get("kind") == "origin":
            return [self.mesh.P[vertex]]
        pred = self.pred[vertex]
        if pred is None:
            return [self.mesh.P[vertex]]
        if pred.get("kind") == "source_face":
            return _dedup([self.source_point, self.mesh.P[vertex]])
        if pred.get("kind") == "vertex_face":
            earlier = self._path_from_vertex(pred["vertex"])
            return _dedup(earlier + [self.mesh.P[vertex]])
        if pred.get("kind") == "window":
            earlier = self._path_route(pred["route"], pred["x"])
            return _dedup(earlier + [self.mesh.P[vertex]])
        return [self.mesh.P[vertex]]

    def path_to_location(self, loc: Location):
        """Polyline from the source to loc. Length matches distance_to_location when that is below the cap."""
        direct = self._direct(loc)
        distance = self.distance_to_location(loc)
        if direct is not None and direct <= distance + 1e-8:
            return _dedup([self.source_point, loc.point])
        best = INF
        choice = None
        if loc.edge is not None:
            x = self._edge_parameter(loc.edge, loc.point)
            length = self.mesh.edge_len[loc.edge]
            tol = 1e-8 * max(length, 1.0)
            for window in self.windows[loc.edge]:
                if window.state == DEAD or not (window.b0 - tol <= x <= window.b1 + tol):
                    continue
                gap = window.at(x)
                if gap < best:
                    best = gap
                    choice = ("on_edge", window, x)
        if loc.vertex is not None and self.dist[loc.vertex] < best:
            best = self.dist[loc.vertex]
            choice = ("vertex", loc.vertex)
        for vertex in self.mesh.F[loc.face]:
            if self.dist[vertex] > self.max_dist:
                continue
            gap = self.dist[vertex] + _dist(self.mesh.P[vertex], loc.point)
            if gap < best:
                best = gap
                choice = ("vertex", vertex)
        winning = None
        for edge in self.mesh.edges_of(loc.face):
            px, py = self._coords_in_frame(edge, loc.face, loc.point)
            if py <= 1e-12:
                continue
            for window in self.windows[edge]:
                if window.state == DEAD or window.face != loc.face or window.sy >= -1e-12:
                    continue
                denom = py - window.sy
                if abs(denom) <= 1e-15:
                    continue
                g = window.sx + (px - window.sx) * (-window.sy) / denom
                length = self.mesh.edge_len[edge]
                tol = 1e-8 * max(length, 1.0)
                if window.b0 - tol <= g <= window.b1 + tol:
                    gap = window.sigma + _hypot2(px - window.sx, py - window.sy)
                    if gap < best:
                        best = gap
                        winning = (window, g)
                        choice = ("window",)
        if choice and choice[0] == "on_edge":
            _kind, window, x = choice
            return _dedup(self._path_route(window.route(), x))
        if choice and choice[0] == "vertex":
            path = self._path_from_vertex(choice[1]) + [loc.point]
            return _dedup(path)
        if winning is not None:
            window, g = winning
            path = self._path_route(window.route(), g) + [loc.point]
            return _dedup(path)
        return _dedup([self.source_point, loc.point])


def _dedup(points, tol=1e-8):
    out = []
    for point in points:
        if not out or _dist(out[-1], point) > tol:
            out.append(tuple(point))
    return out


def polyline_length(points):
    total = 0.0
    for a, b in zip(points, points[1:]):
        total += _dist(a, b)
    return total


def run_self_tests():
    def grid(m):
        pts = [(i / m, j / m, 0.0) for j in range(m + 1) for i in range(m + 1)]
        faces = []
        for j in range(m):
            for i in range(m):
                a = j * (m + 1) + i
                b = a + 1
                c = a + m + 2
                d = a + m + 1
                faces += [(a, b, c), (a, c, d)]
        return pts, faces

    pts, faces = grid(4)
    mesh = SurfaceMesh(pts, faces, cell=0.5)
    src = mesh.locate((0.0, 0.0, 0.0))
    assert src.vertex == 0
    field = GeodesicField(mesh, src, max_dist=3.0)
    for index, point in enumerate(pts):
        loc = mesh.locate(point)
        distance = field.distance_to_location(loc)
        assert abs(distance - _dist(point, pts[0])) < 1e-6, (index, distance)
        if distance < 2.5:
            path = field.path_to_location(loc)
            assert abs(polyline_length(path) - distance) < 1e-5, (index, polyline_length(path), distance)

    def box(a, b, c):
        corners = [(x, y, z) for z in (0, c) for y in (0, b) for x in (0, a)]
        quads = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
        faces = [t for q, r, s, u in quads for t in ((q, r, s), (q, s, u))]
        return corners, faces

    corners, faces = box(1, 1, 1)
    cube = SurfaceMesh(corners, faces, cell=0.5)
    field = GeodesicField(cube, cube.locate(corners[0]), max_dist=4.0)
    far = cube.locate(corners[7])
    assert abs(field.distance_to_location(far) - math.sqrt(5)) < 1e-8
    path = field.path_to_location(far)
    assert abs(polyline_length(path) - math.sqrt(5)) < 1e-5
    corners, faces = box(1, 2, 3)
    brick = SurfaceMesh(corners, faces, cell=1.0)
    field = GeodesicField(brick, brick.locate(corners[0]), max_dist=6.0)
    assert abs(field.distance_to_location(brick.locate(corners[7])) - math.sqrt(18)) < 1e-8

    folded_pts = [(0.0, 0.0, 0.0), (2.0, 0.0, 0.0), (1.0, 1.0, 0.0), (1.0, 0.0, 1.0)]
    folded_faces = [(0, 1, 2), (0, 3, 1)]
    folded = SurfaceMesh(folded_pts, folded_faces, cell=1.0)
    a = folded.locate((1.0, 0.5, 0.0))
    b = folded.locate((1.0, 0.0, 0.5))
    assert a.face != b.face
    field = GeodesicField(folded, a, max_dist=3.0)
    distance = field.distance_to_location(b)
    assert abs(distance - 1.0) < 1e-6, distance
    assert distance > _dist(a.point, b.point) + 0.2
    path = field.path_to_location(b)
    assert abs(polyline_length(path) - distance) < 1e-5, (path, polyline_length(path))

    # The segment sits 0.2 into the far face, and the source sits 0.5 on the
    # near side, so the unfolding distance is 0.7, not the 0.5 gap to the edge.
    segment = field.distance_to_segment(b.face, (0.2, 0.0, 0.2), (1.8, 0.0, 0.2))
    assert abs(segment - 0.7) < 1e-4, segment
    on_edge = field.distance_to_segment(b.face, (0.2, 0.0, 0.0), (1.8, 0.0, 0.0))
    assert abs(on_edge - 0.5) < 1e-4, on_edge

    # Cap: a far corner beyond max_dist reports the cap, a near one does not.
    field = GeodesicField(cube, cube.locate(corners[0]), max_dist=1.2)
    assert field.distance_to_location(cube.locate((1.0, 0.0, 0.0))) < 1.2
    assert field.distance_to_location(cube.locate((1.0, 1.0, 1.0))) >= 1.2 - 1e-9

    # Two copies of one seam edge, 4e-7 apart. The query sits on the right
    # copy. A walk that arrived on the left copy has to stay there.
    shift = 4.0e-7
    lip_pts = [
        (0.0, 0.0, 0.0),
        (0.0, 1.0, 0.0),
        (-1.0, 0.5, 0.0),
        (0.0, 0.0, shift),
        (0.0, 1.0, shift),
        (1.0, 0.5, shift),
    ]
    lip = SurfaceMesh(lip_pts, [(0, 1, 2), (3, 4, 5)], cell=1.0)
    seam_point = (0.0, 0.5, shift)
    jumped = lip.locate(seam_point)
    assert jumped.face == 1, jumped.face
    kept = lip.locate(seam_point, near_face=0)
    assert kept.face == 0, (kept.face, kept.gap)
    assert kept.gap < ON_MESH
    assert jumped.gap < kept.gap
    interior = lip.locate((-0.2, 0.5, 0.0))
    assert interior.face == 0 and not interior.ambiguous
    assert kept.ambiguous


if __name__ == "__main__":
    run_self_tests()
    print("surface geodesic self-test ok")
