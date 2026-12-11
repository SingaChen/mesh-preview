#!/usr/bin/env python3
"""Run SingaLab extractRows pieces on the approved ordered columns.

unitW = 2 and unitH = 2. Classification, the short-column collapse,
and resampling all read that unitH. first_rows and path_generate do
not read it. Scales already on the columns are kept. Geometry is not
rewritten. If path_generate stops, the first_row lines are still written.
"""

from __future__ import annotations

import colorsys
import json
import os
import sys
import types
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SINGA = Path(os.environ.get("SINGALAB_ROOT", "")).expanduser()
if not (SINGA / "dependence" / "func_knitting_deps" / "knitting_item.py").is_file():
    raise SystemExit(
        "SINGALAB_ROOT must point at SingaChen/SingaLab. "
        "This script only calls extractRows there; it does not invent stitches."
    )
sys.path.insert(0, str(SINGA))

ui = types.ModuleType("ui")
ui_components = types.ModuleType("ui.ui_components")
tree = types.ModuleType("ui.ui_components.tree_widget_item")


class TreeWidgetItem:
    pass


tree.TreeWidgetItem = TreeWidgetItem
sys.modules["ui"] = ui
sys.modules["ui.ui_components"] = ui_components
sys.modules["ui.ui_components.tree_widget_item"] = tree

from dependence.func_knitting_deps.knitting_item import (  # noqa: E402
    Column,
    ColumnType,
    KnittingItem,
    KnittingType,
)
from dependence.func_knitting_deps.stripe_pattern_extractor import (  # noqa: E402
    StripePatternExtractor,
)

UNIT_W = 2.0
UNIT_H = 2.0
GOLDEN = 0.6180339887498949
ORDER = ROOT / "experiments/bunny-height-cylinder-split/column-order"
SEAMS = ROOT / "experiments/bunny-exp-open-boundary-stripes/cut_iteration_0_seams.json"
OUT = ORDER


class Case:
    def __init__(self):
        self.unitW = UNIT_W
        self.unitH = UNIT_H
        self.output_folder = str(OUT / "stitch-work")


class Parent:
    def __init__(self):
        self.knittingCase = Case()
        self.plotter = None
        self.pipeline_verbose = False
        self.scale_mode = "legacy"


def classify(points_bank, lower_ids, upper_ids, poly, unit_h):
    extractor = StripePatternExtractor.__new__(StripePatternExtractor)
    extractor.points = points_bank
    extractor.item = types.SimpleNamespace(
        lower_boundary=lower_ids,
        upper_boundary=upper_ids,
    )
    extractor.parent = Parent()
    return StripePatternExtractor._classify_column_type_from_poly(
        extractor, np.asarray(poly, dtype=float), np.zeros(len(poly)), float(unit_h)
    )


def band_color(index):
    """Same hue walk as the open-boundary first_row bands.

    hue steps by the golden-ratio conjugate. Even bands use saturation
    0.85 and odd bands 0.65. Value is 0.75 when the index mod 6 is 0 or
    3, otherwise 0.95. The first 24 colors match the stored OBJ.
    """
    hue = (index * GOLDEN) % 1.0
    saturation = 0.85 if index % 2 == 0 else 0.65
    value = 0.75 if index % 6 in (0, 3) else 0.95
    return colorsys.hsv_to_rgb(hue, saturation, value)


def _lerp(a, b, t):
    return tuple(a[k] + (b[k] - a[k]) * t for k in range(3))


def _band_index(scale, boundaries):
    for index in range(len(boundaries) - 1):
        if scale < boundaries[index + 1] - 1e-9:
            return index
    return max(0, len(boundaries) - 2)


def _split_by_scale(p0, s0, p1, s1, boundaries):
    cuts = [0.0]
    span = s1 - s0
    if abs(span) > 1e-12:
        for boundary in boundaries:
            if min(s0, s1) + 1e-9 < boundary < max(s0, s1) - 1e-9:
                cuts.append((boundary - s0) / span)
    cuts.append(1.0)
    cuts = sorted(set(round(cut, 8) for cut in cuts))
    pieces = []
    for left, right in zip(cuts, cuts[1:]):
        if right - left <= 1e-8:
            continue
        mid = s0 + 0.5 * (left + right) * span
        pieces.append(
            (
                _lerp(p0, p1, left),
                _lerp(p0, p1, right),
                _band_index(mid, boundaries),
                s0 + left * span,
                s0 + right * span,
            )
        )
    return pieces


def write_colored_edges(path, edges):
    lines = ["# first_row bands. rgb is the band color. one edge per l."]
    index = 1
    for p0, p1, rgb in edges:
        lines.append(f"v {p0[0]:.8f} {p0[1]:.8f} {p0[2]:.8f} {rgb[0]:.4f} {rgb[1]:.4f} {rgb[2]:.4f}")
        lines.append(f"v {p1[0]:.8f} {p1[1]:.8f} {p1[2]:.8f} {rgb[0]:.4f} {rgb[1]:.4f} {rgb[2]:.4f}")
        lines.append(f"l {index} {index + 1}")
        index += 2
    Path(path).write_text("\n".join(lines) + "\n")
    return len(edges)


def _recorded_scales(resampled, row):
    return [
        float(resampled[col_index].scale_values_ori[mark])
        for col_index, mark in enumerate(row)
        if mark >= 0
    ]


def dash_boundaries(resampled, rows):
    """Scale cuts for dashed SHORT_END / SHORT_INNER prefixes.

    Band k ends at the maximum scale recorded on first_row k. The old
    open-boundary prefixes use that same slot max: the band is
    count(threshold < scale). ``_band_index`` does not read the slot-max
    list in place. ``boundaries[0]`` is only the start of band 0, and
    ``boundaries[k + 1]`` is band k's upper bound. Putting row k's max
    at ``boundaries[k]`` would paint band 0 up to row 1.
    """
    slot_maxes = []
    for row_index, row in enumerate(rows):
        recorded = _recorded_scales(resampled, row)
        if not recorded:
            raise SystemExit(f"first_row {row_index} has no recorded sample")
        slot_maxes.append(max(recorded))
    for previous, nxt in zip(slot_maxes, slot_maxes[1:]):
        if nxt + 1e-12 < previous:
            raise SystemExit(f"first_row slot max decreased from {previous} to {nxt}")
    start = min(float(value) for column in resampled for value in column.scale_values_ori)
    return [start, *slot_maxes]


def _prefix_segment(scale0, scale1, band):
    rgb = band_color(band)
    return {
        "band": band,
        "scale0": round(scale0, 9),
        "scale1": round(scale1, 9),
        "rgb": [round(channel, 4) for channel in rgb],
        "red": all(abs(channel - target) < 5e-5 for channel, target in zip(rgb, band_color(0))),
    }


def first_row_edges(resampled, rows):
    """Solid band edges, and dashed prefixes for SHORT_END / SHORT_INNER.

    Solid edges keep the row index of the sample recorded on that column.
    Dashed prefixes are cut on the shared first_row slot-max boundaries.
    """
    if rows[0][0] < 0:
        raise SystemExit("column 0 is missing from the first first_row")
    boundaries = dash_boundaries(resampled, rows)
    solid = []
    dashed = []
    prefixes = []
    for col_index, column in enumerate(resampled):
        points = [tuple(map(float, point)) for point in column.points]
        scales = [float(value) for value in column.scale_values_ori]
        marks = [row[col_index] for row in rows]
        recorded = [(row_index, mark) for row_index, mark in enumerate(marks) if mark >= 0]
        if len(points) < 2 or not recorded:
            continue
        first_sample = recorded[0][1]
        kind = column.column_type.name
        segments = []
        if kind in ("SHORT_END", "SHORT_INNER") and first_sample > 0:
            for index in range(first_sample):
                pieces = _split_by_scale(
                    points[index], scales[index], points[index + 1], scales[index + 1], boundaries
                )
                for p0, p1, band, scale0, scale1 in pieces:
                    dashed.append((p0, p1, band))
                    segments.append(_prefix_segment(scale0, scale1, band))
        if segments:
            prefixes.append(
                {
                    "column": col_index,
                    "type": kind,
                    "firstRow": recorded[0][0],
                    "firstSample": first_sample,
                    "startScale": round(scales[0], 9),
                    "segments": segments,
                }
            )
        anchors = recorded
        for index in range(first_sample, len(points) - 1):
            band = anchors[0][0]
            for row_index, mark in anchors:
                if mark <= index:
                    band = row_index
                else:
                    break
            solid.append((points[index], points[index + 1], band_color(band)))
    dashed = [(a, b, band_color(band)) for a, b, band in dashed]
    return solid, dashed, boundaries, prefixes


def write_stitch_obj(path, rings, cols_resample):
    ps = []
    faces = []
    rgbs = []
    hist = {}
    for ring_index, ring in enumerate(rings):
        rgb = band_color(ring_index)
        for term in ring:
            pts = getattr(term, "points", None) or []
            if len(pts) < 3:
                continue
            kind = int(getattr(term, "Type", -1))
            hist[kind] = hist.get(kind, 0) + 1
            idxs = []
            for coupler in pts:
                idxs.append(len(ps))
                point = cols_resample[int(coupler[0])].points[int(coupler[1])]
                ps.append(np.asarray(point, dtype=float).reshape(3))
            faces.append(idxs)
            rgbs.append(rgb)
    vert_rgb = [(0.55, 0.55, 0.55)] * len(ps)
    for idxs, rgb in zip(faces, rgbs):
        for vi in idxs:
            vert_rgb[vi] = rgb
    lines = [
        "# KnittingStitches from SingaLab extractRows on the ordered columns",
        f"# unitW={UNIT_W} unitH={UNIT_H}",
    ]
    for point, rgb in zip(ps, vert_rgb):
        lines.append(
            f"v {point[0]:.8f} {point[1]:.8f} {point[2]:.8f} {rgb[0]:.4f} {rgb[1]:.4f} {rgb[2]:.4f}"
        )
    for idxs in faces:
        lines.append("f " + " ".join(str(i + 1) for i in idxs))
    Path(path).write_text("\n".join(lines) + "\n")
    return {"vertices": len(ps), "faces": len(faces), "typeHist": {str(k): hist[k] for k in sorted(hist)}}


def main():
    seams = json.loads(SEAMS.read_text())
    lower = [tuple(p) for p in seams["lower"]]
    upper = [tuple(p) for p in seams["upper"]]
    bank = np.asarray(lower + upper, dtype=float)
    lower_ids = list(range(len(lower)))
    upper_ids = list(range(len(lower), len(lower) + len(upper)))

    columns_json = json.loads((ORDER / "columns.json").read_text())["columns"]
    sys.path.insert(0, str(ROOT / "scripts"))
    from column_stage import finish_module

    fin = finish_module()
    polys, _runs = fin.parse_polylines((ORDER / "columns.obj").read_text())
    if len(polys) != len(columns_json):
        raise SystemExit(f"obj {len(polys)} != json {len(columns_json)}")

    parent = Parent()
    item = KnittingItem(
        parent,
        "column-order",
        np.zeros((3, 3)),
        None,
        np.array([3, 0, 1, 2]),
        level=2,
        isShow=False,
        knitting_type=KnittingType.CUT,
    )
    item.parent = parent

    built = []
    type_counts = {}
    for index, (poly, row) in enumerate(zip(polys, columns_json)):
        scales = [float(v) for v in row["scale"]]
        pts = [list(map(float, p)) for p in poly]
        if len(pts) != len(scales):
            raise SystemExit(f"column {index} points {len(pts)} scales {len(scales)}")
        if scales[-1] < scales[0]:
            pts.reverse()
            scales.reverse()
        kind = classify(bank, lower_ids, upper_ids, pts, UNIT_H)
        type_counts[kind.name] = type_counts.get(kind.name, 0) + 1
        col = Column(index_column=index, column_type=kind)
        col.smooth_points = pts
        col.points = [list(p) for p in pts]
        col.scale_values_smooth = scales
        col.scale_values_ori = list(scales)
        col.scale_field_range = [scales[0], scales[-1]]
        col.scale_values_exist = True
        col.sources = list(row.get("sources") or [])
        built.append(col)
        if index == 0 and kind is not ColumnType.FULL:
            raise SystemExit(f"column 0 classified {kind}")

    print("types", type_counts, "n", len(built))
    os.makedirs(parent.knittingCase.output_folder, exist_ok=True)
    collapsed_count = item.collapse_very_short_columns(built)
    parity = item.parity_determine(built)
    resampled = item.resample_cols_FULL(built, parity)
    rows = item.first_rows_generate(resampled)
    if not rows:
        raise SystemExit("first_rows_generate returned nothing")
    solid, dashed, boundaries, prefixes = first_row_edges(resampled, rows)
    solid_count = write_colored_edges(OUT / "first_row_solid.obj", solid)
    dash_count = write_colored_edges(OUT / "first_row_dash.obj", dashed)
    print("first_rows", len(rows), "solid", solid_count, "dash", dash_count, "parity", parity)
    paths = None
    stop = None
    try:
        paths = item.path_generate(resampled, rows)
    except RuntimeError as exc:
        stop = str(exc)
        print(stop)
    missing = []
    stitch = None
    if paths:
        used = set()
        for ring in paths:
            for term in ring:
                for coupler in getattr(term, "points", None) or []:
                    used.add(int(coupler[0]))
        for index, col in enumerate(resampled):
            if index not in used:
                missing.append(
                    {
                        "indexColumn": index,
                        "type": col.column_type.name,
                        "sources": list(getattr(built[index], "sources", []) or []),
                        "resampledPoints": len(col.points),
                    }
                )
        stitch = write_stitch_obj(OUT / "KnittingStitches.obj", paths, resampled)
    else:
        stale = OUT / "KnittingStitches.obj"
        if stale.is_file():
            stale.unlink()
    collapsed = list(getattr(item, "short_column_collapse_log", []) or [])
    summary = {
        "generator": "SingaLab dependence/func_knitting_deps/knitting_item.py",
        "steps": [
            "StripePatternExtractor._classify_column_type_from_poly",
            "KnittingItem.collapse_very_short_columns",
            "KnittingItem.parity_determine",
            "KnittingItem.resample_cols_FULL",
            "KnittingItem.first_rows_generate",
            "KnittingItem.path_generate",
        ],
        "unitW": UNIT_W,
        "unitH": UNIT_H,
        "unitHUses": [
            {"step": "classify", "expression": "1*unitH", "threshold": UNIT_H, "ran": True},
            {"step": "collapse", "expression": "0.5*unitH", "threshold": 0.5 * UNIT_H, "ran": True},
            {"step": "parity", "expression": "target segment unitH", "threshold": UNIT_H, "ran": True, "choice": parity},
            {"step": "resample", "expression": "int or round of length/unitH", "threshold": UNIT_H, "ran": True},
            {"step": "FULL shorter than two samples", "expression": "2*unitH", "threshold": 2 * UNIT_H, "ran": True},
            {"step": "first_rows_generate", "expression": "does not read unitH", "threshold": None, "ran": True},
            {"step": "path_generate", "expression": "does not read unitH", "threshold": None, "ran": True},
            {"step": "short merge", "expression": "2*unitH, skipped after numbering", "threshold": 2 * UNIT_H, "ran": False},
        ],
        "classification": "endpoint distance to the lower/upper seam polylines <= 1*unitH",
        "columns": len(built),
        "typeCounts": type_counts,
        "collapsedCount": collapsed_count,
        "collapsed": collapsed,
        "columnsWithoutStitches": missing,
        "rows": len(rows),
        "dashBoundaryRule": (
            "Dashed prefixes use the max recorded scale on each first_row. "
            "boundaries[0] is the start of band 0. boundaries[k+1] is the upper bound of band k."
        ),
        "rowScales": [round(value, 6) for value in boundaries],
        "slotMax": [round(value, 12) for value in boundaries[1:]],
        "solidEdges": solid_count,
        "dashEdges": dash_count,
        "redDashEdges": sum(1 for row in prefixes for segment in row["segments"] if segment["red"]),
        "dashPrefixes": prefixes,
        "terms": None if paths is None else sum(len(row) for row in paths),
        "resampledColumns": len(resampled),
        "stitch": stitch,
        "pathGenerate": "ok" if paths else "stopped",
        "pathGenerateStop": stop,
        "column0": "left seam, closed-mesh height, classified FULL",
        "approvedGeometry": "ordered column polylines were not rewritten",
    }
    (OUT / "stitch-summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps({k: summary[k] for k in summary if k != "collapsed"}, indent=2))
    print("collapsed", len(collapsed))
    for row in collapsed:
        print(" ", row)


if __name__ == "__main__":
    main()
