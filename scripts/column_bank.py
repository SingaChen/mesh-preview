#!/usr/bin/env python3
"""Left and right bank distances for the finished columns.

The graph, the opening-jump cut, and the arc-length seam test are the ones
in scripts/order-left-swallow.py. This module only prepares that graph and
does not rewrite the open-boundary column order.
"""

from __future__ import annotations

import json
import math

from column_stage import STRIPES, load_module

SEAM_FRACTION = 0.5


def swallow_module():
    from pathlib import Path

    root = Path(__file__).resolve().parents[1]
    return load_module("order_left_swallow", root / "scripts" / "order-left-swallow.py")


def prepare_banks():
    sw = swallow_module()
    ends = sw.load_mod()
    seams = json.loads((STRIPES / "cut_iteration_0_seams.json").read_text())
    verts, faces = ends.load_mesh()
    adj = sw.boundary_adj(faces, len(verts))
    left = sw.map_seam([tuple(point) for point in seams["left"]], verts, adj)
    right = sw.map_seam([tuple(point) for point in seams["right"]], verts, adj)
    shared = set(left) & set(right)
    left_pin = [index for index in left if index not in shared]
    right_pin = [index for index in right if index not in shared]
    print(f"slit shared {sorted(shared)} left {len(left_pin)} right {len(right_pin)}")
    nodes, graph, face_nodes, parent = sw.build_with_parents(verts, faces, ends.STEP)
    for index, info in enumerate(parent):
        if info is None:
            continue
        a, b, u = info
        predict = tuple(verts[a][k] + (verts[b][k] - verts[a][k]) * u for k in range(3))
        if math.dist(predict, nodes[index]) > 1e-6:
            raise SystemExit(f"steiner parent mismatch at {index}")
    left_poly = [tuple(point) for point in seams["left"]]
    right_poly = [tuple(point) for point in seams["right"]]
    left_ids = set(left_pin)
    right_ids = set(right_pin)
    sw.cut_opening_jumps(nodes, graph, parent, len(verts), left_ids, right_ids, shared, left_poly, right_poly)
    field = _seed(sw, nodes, graph, left)
    right_field = _seed(sw, nodes, graph, right)
    finite_right = sum(1 for index in right_pin if math.isfinite(field[index]))
    print(f"right-bank vertices reached from the left seam {finite_right}/{len(right_pin)}")
    vertex_side = [
        "L" if index in left_ids or index in shared else "R" if index in right_ids else None
        for index in range(len(verts))
    ]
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
    return {
        "sw": sw,
        "ends": ends,
        "seams": seams,
        "verts": verts,
        "faces": faces,
        "nodes": nodes,
        "graph": graph,
        "face_nodes": face_nodes,
        "left": left,
        "right": right,
        "field": field,
        "right_field": right_field,
        "banks": banks,
        "grid": ends.face_grid(verts, faces, 2.0),
        "seamLimit": 0.5 * sw.UNIT_W,
        "seamFraction": SEAM_FRACTION,
    }


def _seed(sw, nodes, graph, sources):
    field = [math.inf] * len(nodes)
    heap = []
    for node in sources:
        if field[node] == 0.0:
            continue
        field[node] = 0.0
        heap.append((0.0, node))
    sw.relax_field(field, graph, heap)
    return field


def annotate(columns, prepared):
    """Attach face samples and the arc-length fraction inside 0.5*unitW of each bank."""
    sw = prepared["sw"]
    ends = prepared["ends"]
    limit = prepared["seamLimit"]
    for column in columns:
        traced = sw.trace_faces(
            column["pts"],
            prepared["verts"],
            prepared["faces"],
            prepared["grid"],
            ends,
            prepared["banks"],
        )
        column["samples"] = [{"face": face, "point": closest} for _gap, face, closest in traced]
        column["chain"] = column["pts"]
        left_d = sw.sample_distances(column, prepared["field"], prepared["nodes"], prepared["face_nodes"])
        right_d = sw.sample_distances(column, prepared["right_field"], prepared["nodes"], prepared["face_nodes"])
        column["dLeft"] = min(left_d) if left_d else math.inf
        column["dRight"] = min(right_d) if right_d else math.inf
        column["leftFrac"] = sw.near_arc_fraction(column["pts"], left_d, limit)
        column["rightFrac"] = sw.near_arc_fraction(column["pts"], right_d, limit)
        column["seamDropped"] = column["leftFrac"] >= prepared["seamFraction"] or column["rightFrac"] >= prepared["seamFraction"]
        if column["seamDropped"]:
            if column["leftFrac"] >= prepared["seamFraction"] and column["rightFrac"] >= prepared["seamFraction"]:
                column["dropSide"] = "left-and-right"
            elif column["leftFrac"] >= prepared["seamFraction"]:
                column["dropSide"] = "left"
            else:
                column["dropSide"] = "right"
        else:
            column["dropSide"] = None
    return columns


def order_kept(columns, prepared):
    """Absolute-bandwidth swallow. Returned indices start at 0; the caller adds the seam."""
    sw = prepared["sw"]
    # order_by_bandwidth absorbs samples into the field. Copy it.
    field = list(prepared["field"])
    ordered, rounds = sw.order_by_bandwidth(
        columns,
        field,
        prepared["graph"],
        prepared["nodes"],
        prepared["face_nodes"],
    )
    return ordered, rounds
