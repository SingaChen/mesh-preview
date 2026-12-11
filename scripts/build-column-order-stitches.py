#!/usr/bin/env python3
"""Run SingaLab extractRows pieces on the approved ordered columns.

unitW = 2 and unitH = 2. Classification, the short-column collapse,
and resampling all read that unitH. Short columns take
floor(arc length / unitH) + 1 points. That rule is
scripts/short-column-resample-floor.patch, applied to a copy of
SingaLab knitting_item.py before import. FULL columns keep
int(length / unitH) and the existing parity adjustment. A short
column whose floor count is 1 stays one point. Endpoint scales are
not forced. first_rows and path_generate do not read unitH. Scales
already on the columns are kept. Geometry is not rewritten. If
path_generate stops, the first_row lines are still written.
"""

from __future__ import annotations

import colorsys
import json
import os
import shutil
import subprocess
import sys
import tempfile
import types
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SINGA = Path(os.environ.get("SINGALAB_ROOT", "")).expanduser()
PATCH = ROOT / "scripts" / "short-column-resample-floor.patch"
FULL_COUNT = "row_num = int(column_length / unitH)\n"
SHORT_ROUND = "row_num = round(column_length / unitH)"
SHORT_FLOOR = "row_num = int(column_length / unitH) + 1"
if not (SINGA / "dependence" / "func_knitting_deps" / "knitting_item.py").is_file():
    raise SystemExit(
        "SINGALAB_ROOT must point at SingaChen/SingaLab. "
        "This script only calls extractRows there; it does not invent stitches."
    )
if not PATCH.is_file():
    raise SystemExit(f"missing short-column resample patch: {PATCH}")


def patched_singalab_root(singa: Path) -> Path:
    """Copy SingaLab's knitting package and apply the short-column count patch.

    mesh-preview does not contain knitting_item.py. The copy is a regular
    package so it is imported ahead of scripts/dependence. SingaLab itself
    is not modified. FULL's int line is checked before and after the patch.
    """
    dest = Path(tempfile.mkdtemp(prefix="mesh-preview-short-resample-"))
    package = dest / "dependence"
    package.mkdir()
    (package / "__init__.py").write_text("")
    shutil.copytree(
        singa / "dependence" / "func_knitting_deps",
        package / "func_knitting_deps",
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
    )
    init = package / "func_knitting_deps" / "__init__.py"
    if not init.exists():
        init.write_text("")
    source_path = package / "func_knitting_deps" / "knitting_item.py"
    source = source_path.read_text()
    if SHORT_ROUND not in source:
        raise SystemExit(
            "SingaLab short-column resample is not round(column_length / unitH)"
        )
    if source.count(FULL_COUNT) != 1:
        raise SystemExit("FULL resample is not a single int(column_length / unitH)")
    proc = subprocess.run(
        ["patch", "--forward", "--batch", "-p1", "-d", str(dest), "-i", str(PATCH)],
        check=False,
        capture_output=True,
    )
    if proc.returncode != 0:
        detail = (proc.stdout + proc.stderr).decode()
        raise SystemExit(f"short-column resample patch failed:\n{detail}")
    patched = source_path.read_text()
    if SHORT_ROUND in patched or SHORT_FLOOR not in patched:
        raise SystemExit("short-column floor+1 count was not installed")
    if patched.count(FULL_COUNT) != 1:
        raise SystemExit("FULL int(column_length / unitH) line changed")
    if "单段短列需要保留首尾两个点" in patched:
        raise SystemExit("old two-point short-column branch is still present")
    return dest


sys.path.insert(0, str(patched_singalab_root(SINGA)))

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
        pieces.append((_lerp(p0, p1, left), _lerp(p0, p1, right), _band_index(mid, boundaries)))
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


def first_row_edges(resampled, rows):
    """Solid band edges, and dashed prefixes for SHORT_END / SHORT_INNER."""
    if rows[0][0] < 0:
        raise SystemExit("column 0 is missing from the first first_row")
    boundaries = [float(resampled[0].scale_values_ori[row[0]]) for row in rows]
    solid = []
    dashed = []
    for col_index, column in enumerate(resampled):
        points = [tuple(map(float, point)) for point in column.points]
        scales = [float(value) for value in column.scale_values_ori]
        marks = [row[col_index] for row in rows]
        recorded = [(row_index, mark) for row_index, mark in enumerate(marks) if mark >= 0]
        if len(points) < 2 or not recorded:
            continue
        first_sample = recorded[0][1]
        kind = column.column_type.name
        if kind in ("SHORT_END", "SHORT_INNER") and first_sample > 0:
            for index in range(first_sample):
                dashed.extend(
                    _split_by_scale(points[index], scales[index], points[index + 1], scales[index + 1], boundaries)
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
    return solid, dashed, boundaries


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


def _arc_length(points):
    total = 0.0
    for left, right in zip(points, points[1:]):
        total += float(np.linalg.norm(np.asarray(right, dtype=float) - np.asarray(left, dtype=float)))
    return total


def _cumulative(points):
    distances = [0.0]
    for left, right in zip(points, points[1:]):
        distances.append(distances[-1] + float(np.linalg.norm(np.asarray(right, dtype=float) - np.asarray(left, dtype=float))))
    return distances


def _interpolate_scale(points, scales, distances, target):
    if not points:
        return 0.5
    if len(points) == 1 or distances[-1] <= 0 or target <= 0:
        return float(scales[0])
    if target >= distances[-1]:
        return float(scales[-1])
    index = int(np.searchsorted(distances, target, side="right") - 1)
    index = max(0, min(index, len(points) - 2))
    span = distances[index + 1] - distances[index]
    if span <= 0:
        return float(scales[index])
    ratio = (target - distances[index]) / span
    return float(scales[index] + ratio * (scales[index + 1] - scales[index]))


def _format_scales(values):
    return [f"{float(value):.6f}" for value in values]


def legacy_short_scales(points, scales):
    """Previous short-column rule: round(length / unitH), with the 0 and 1 branches.

    row_num == 0 wrote one centroid sample. row_num == 1 kept both endpoints.
    This is only the comparison baseline. The generator no longer calls it.
    """
    length = _arc_length(points)
    row_num = round(length / UNIT_H)
    distances = _cumulative(points)
    if row_num == 0:
        value = float(np.mean(scales)) if scales else 0.5
        return length, row_num, 1, [value]
    if row_num == 1:
        return length, row_num, 2, [
            _interpolate_scale(points, scales, distances, 0.0),
            _interpolate_scale(points, scales, distances, length),
        ]
    samples = []
    for index in range(row_num):
        target = index * float(length / (row_num - 1))
        samples.append(_interpolate_scale(points, scales, distances, target))
    return length, row_num, row_num, samples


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
    expected_after = {
        13: ["0.000000", "0.015018", "0.031929"],
        25: ["0.000000", "0.016298", "0.034262"],
    }
    expected_before = {
        13: ["0.000000", "0.031929"],
        25: ["0.000000", "0.034262"],
    }
    resample_columns = {}
    one_point = []
    for index, column in enumerate(resampled):
        if column.column_type is ColumnType.FULL:
            continue
        source = built[index]
        length, old_count, old_points, old_scales = legacy_short_scales(
            source.smooth_points, source.scale_values_smooth
        )
        new_count = int(length / UNIT_H) + 1
        after = _format_scales(column.scale_values_ori)
        if len(column.points) != new_count or len(after) != new_count:
            raise SystemExit(
                f"column {index} resampled {len(column.points)} points, floor+1 is {new_count}"
            )
        if new_count == 1:
            one_point.append(index)
            if len(column.points) != 1:
                raise SystemExit(f"column {index} floor+1 is 1 but wrote {len(column.points)} points")
        if index in expected_after and (after != expected_after[index] or _format_scales(old_scales) != expected_before[index]):
            raise SystemExit(
                f"column {index} scales before {_format_scales(old_scales)} after {after}"
            )
        if index in (13, 25, 49) or new_count == 1:
            resample_columns[str(index)] = {
                "type": column.column_type.name,
                "sources": list(getattr(source, "sources", []) or []),
                "arcLength": round(length, 6),
                "beforeCount": old_count,
                "beforePoints": old_points,
                "beforeScales": _format_scales(old_scales),
                "afterCount": new_count,
                "afterPoints": len(column.points),
                "afterScales": after,
            }
    if sorted(one_point) != [49]:
        raise SystemExit(f"floor+1 == 1 columns are {one_point}, expected only 49")
    if resample_columns["13"]["afterPoints"] != 3 or resample_columns["25"]["afterPoints"] != 3:
        raise SystemExit("columns 13 and 25 must resample to 3 points")
    sample_rows = []
    for column in resampled:
        sample_rows.append(
            {
                "column": int(column.index_column),
                "points": [
                    [round(float(coord), 8) for coord in np.asarray(point, dtype=float).reshape(-1)[:3]]
                    for point in column.points
                ],
                "scales": _format_scales(column.scale_values_ori),
            }
        )
    (OUT / "resampled-points.json").write_text(
        json.dumps(
            {
                "unitW": UNIT_W,
                "unitH": UNIT_H,
                "note": "resampled samples before first_rows. endpoint scales are not forced.",
                "columns": sample_rows,
            },
            indent=2,
        )
        + "\n"
    )
    rows = item.first_rows_generate(resampled)
    for index in (13, 25, 49):
        resample_columns[str(index)]["pointsAfterFirstRows"] = len(resampled[index].points)
        resample_columns[str(index)]["scalesAfterFirstRows"] = _format_scales(resampled[index].scale_values_ori)
    if not rows:
        raise SystemExit("first_rows_generate returned nothing")
    solid, dashed, boundaries = first_row_edges(resampled, rows)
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
            {
                "step": "resample",
                "expression": "short columns floor(length/unitH)+1; FULL stays int then parity",
                "threshold": UNIT_H,
                "ran": True,
            },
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
        "rowScales": [round(value, 6) for value in boundaries],
        "solidEdges": solid_count,
        "dashEdges": dash_count,
        "terms": None if paths is None else sum(len(row) for row in paths),
        "resampledColumns": len(resampled),
        "stitch": stitch,
        "pathGenerate": "ok" if paths else "stopped",
        "pathGenerateStop": stop,
        "column0": "left seam, closed-mesh height, classified FULL",
        "approvedGeometry": "ordered column polylines were not rewritten",
        "shortColumnResample": {
            "rule": "floor(arcLength / unitH) + 1",
            "patch": "scripts/short-column-resample-floor.patch",
            "patchedFile": "dependence/func_knitting_deps/knitting_item.py",
            "singaLabCommit": subprocess.run(
                ["git", "-C", str(SINGA), "rev-parse", "HEAD"],
                check=False,
                capture_output=True,
                text=True,
            ).stdout.strip(),
            "fullUnchanged": "int(arcLength / unitH), then the existing odd/even adjustment, minimum 2",
            "endpointScaleForced": False,
            "onePointNotExpanded": True,
            "onePointColumns": one_point,
            "onePointNote": (
                "floor+1 == 1 writes the old row_num == 0 centroid and is not expanded to two endpoints. "
                "first_rows_generate already records a one-point SHORT_BEGIN, and path_generate treats "
                "previous == current == 0 on row 1 as a valid one-point segment. "
                "Columns 13 and 25 are not this case."
            ),
            "columns": resample_columns,
        },
    }
    (OUT / "stitch-summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps({k: summary[k] for k in summary if k != "collapsed"}, indent=2))
    print("collapsed", len(collapsed))
    for row in collapsed:
        print(" ", row)


if __name__ == "__main__":
    main()
