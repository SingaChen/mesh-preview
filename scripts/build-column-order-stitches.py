#!/usr/bin/env python3
"""Run SingaLab extractRows pieces on the approved ordered columns.

unitW = 2 and unitH = 2. Classification, the short-column collapse,
and resampling all read that unitH. first_rows and path_generate do
not read it. After resampling, the copied source polyline and its scale
arrays are discarded. FULL and SHORT_BEGIN first resampled samples are
forced to 0. FULL and SHORT_END last resampled samples are forced to 1.
That 1 is the closed-mesh upper-rim Dirichlet height. SHORT_INNER is
unchanged. Short columns are resampled with floor(length / unitH) + 1
samples instead of round(length / unitH). FULL keeps its parity rule.
Dashed band 0 runs from the minimum scale to the highest scale at the
next resampled sample of the columns recorded on first_row 0. After the
endpoint lock that cell is sample 0 to sample 1. It is not column 0's
own next sample, and it is not the slot max of first_row 0 (every
recorded point there is scale 0) or of first_row 1 (that max includes
columns that are not on the red solid cell). For k >= 1,
boundaries[k+1] is still the slot max of first_row k. The reported
row-0 range is the min and max scale of points recorded on row 0 after
the endpoint lock. Ordered column geometry is not rewritten. If
path_generate stops, the first_row lines are still written.
"""

from __future__ import annotations

import colorsys
import json
import math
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

# SingaLab resample_cols_FULL, short-column branch, the old line 5355:
#   row_num = round(column_length / unitH)
# Point count is floor(arc length / unitH) + 1. FULL still uses
# int(length / unitH) and the parity adjustment above that line.
_SHORT_COUNT_OLD = "                row_num = round(column_length / unitH)\n"
_SHORT_COUNT_NEW = "                row_num = int(math.floor(column_length / unitH)) + 1\n"


def _load_knitting_item():
    path = SINGA / "dependence/func_knitting_deps/knitting_item.py"
    text = path.read_text()
    found = text.count(_SHORT_COUNT_OLD)
    if found != 1:
        raise SystemExit(
            "expected the short-column round(column_length / unitH) "
            f"once in {path}, found {found}"
        )
    if "row_num = int(column_length / unitH)\n" not in text:
        raise SystemExit("FULL resample count is missing; parity rule was not left in place")
    patched = text.replace(_SHORT_COUNT_OLD, _SHORT_COUNT_NEW, 1)
    name = "dependence.func_knitting_deps.knitting_item"
    module = types.ModuleType(name)
    module.__file__ = str(path)
    sys.modules[name] = module
    exec(compile(patched, str(path), "exec"), module.__dict__)
    return module


_knitting = _load_knitting_item()
Column = _knitting.Column
ColumnType = _knitting.ColumnType
KnittingItem = _knitting.KnittingItem
KnittingType = _knitting.KnittingType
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


class OriginalPolylineRead(Exception):
    """A post-resample step touched the discarded source polyline or scale."""


class DiscardedSource:
    """Source polyline or scale removed after resampling."""

    def __init__(self, name):
        self.name = name

    def _reject(self, *_args, **_kwargs):
        raise OriginalPolylineRead(
            f"original {self.name} was read after resampling; use points and scale_values_ori"
        )

    def __iter__(self):
        self._reject()

    def __len__(self):
        self._reject()

    def __getitem__(self, _item):
        self._reject()

    def __bool__(self):
        self._reject()

    def copy(self):
        self._reject()

    def __getattr__(self, _item):
        self._reject()


def discard_source_polyline(columns):
    """Drop the source copies resample_cols_FULL leaves on each column."""
    for column in columns:
        column.smooth_points = DiscardedSource("smooth_points")
        column.scale_values_smooth = DiscardedSource("scale_values_smooth")
        column.scale_field_range = DiscardedSource("scale_field_range")


FORCE_ALREADY = 1e-12


def _near(value, target):
    return abs(float(value) - float(target)) <= FORCE_ALREADY


def _force_sample(scales, index, target, bucket, rewritten, column, name, end):
    before = float(scales[index])
    scales[index] = target
    if _near(before, target):
        key = "endAlready" if end else "startAlready"
        bucket[key] += 1
        return False, abs(before - target)
    key = "endRewritten" if end else "startRewritten"
    bucket[key] += 1
    rewritten.append(
        {"column": int(column.index_column), "type": name, "before": before, "after": target}
    )
    return True, 0.0


def force_resampled_endpoints(columns):
    """Force resampled endpoints. SHORT_INNER is not modified.

    FULL and SHORT_BEGIN: sample 0 becomes 0.
    FULL and SHORT_END: the last sample becomes 1.
    """
    counts = {
        name: {
            "columns": 0,
            "changedColumns": 0,
            "startRewritten": 0,
            "startAlready": 0,
            "endRewritten": 0,
            "endAlready": 0,
        }
        for name in ("FULL", "SHORT_BEGIN", "SHORT_END", "SHORT_INNER")
    }
    rewritten_starts = []
    rewritten_ends = []
    non_monotone = []
    already_slack = 0.0
    for column in columns:
        name = column.column_type.name
        bucket = counts[name]
        bucket["columns"] += 1
        scales = column.scale_values_ori
        if name == "SHORT_INNER":
            continue
        if not scales:
            raise SystemExit(f"column {column.index_column} has no resampled scale")
        changed = False
        if name in ("FULL", "SHORT_BEGIN"):
            wrote, slack = _force_sample(
                scales, 0, 0.0, bucket, rewritten_starts, column, name, False
            )
            changed = changed or wrote
            already_slack = max(already_slack, slack)
        if name in ("FULL", "SHORT_END"):
            if name == "FULL" and len(scales) < 2:
                raise SystemExit(f"FULL column {column.index_column} has one resampled sample")
            wrote, slack = _force_sample(
                scales, -1, 1.0, bucket, rewritten_ends, column, name, True
            )
            changed = changed or wrote
            already_slack = max(already_slack, slack)
        if changed:
            bucket["changedColumns"] += 1
        values = [float(value) for value in scales]
        if any(values[index] > values[index + 1] + 1e-8 for index in range(len(values) - 1)):
            non_monotone.append(int(column.index_column))
    return {
        "startTarget": 0.0,
        "endTarget": 1.0,
        "alreadyTolerance": FORCE_ALREADY,
        "maxAlreadyAbsDelta": already_slack,
        "endTargetSource": (
            "1, the Dirichlet height of the closed-mesh upper rim. "
            "FULL and SHORT_END last resampled samples are set to this 1 "
            "even when that sample was not already 1."
        ),
        "counts": counts,
        "rewrittenStarts": rewritten_starts,
        "rewrittenEnds": rewritten_ends,
        "nonMonotoneAfter": non_monotone,
    }


def endpoint_scales(column, attr):
    scales = [float(value) for value in getattr(column, attr)]
    return {"count": len(scales), "start": scales[0], "end": scales[-1]}


def arc_length(points):
    total = 0.0
    previous = None
    for point in points:
        current = np.asarray(point, dtype=float)
        if previous is not None:
            total += float(np.linalg.norm(current - previous))
        previous = current
    return total


def point_xyz(point):
    values = np.asarray(point, dtype=float).reshape(-1)
    return [float(values[0]), float(values[1]), float(values[2])]


def recorded_points(resampled, rows, row_index):
    found = []
    for col_index, mark in enumerate(rows[row_index]):
        sample = int(mark)
        if sample < 0:
            continue
        found.append(
            {
                "column": col_index,
                "sample": sample,
                "scale": float(resampled[col_index].scale_values_ori[sample]),
            }
        )
    return found


def scale_span(points):
    if not points:
        return None
    ordered = sorted(points, key=lambda item: (item["scale"], item["column"], item["sample"]))
    low = ordered[0]
    high_scale = ordered[-1]["scale"]
    highs = [item for item in points if item["scale"] == high_scale]
    highs.sort(key=lambda item: (item["column"], item["sample"]))
    return {
        "count": len(points),
        "min": low["scale"],
        "minColumn": low["column"],
        "minSample": low["sample"],
        "max": high_scale,
        "maxColumn": highs[0]["column"],
        "maxSample": highs[0]["sample"],
        "maxTies": len(highs),
    }


def recorded_mark(resampled, rows, row_index, col_index):
    sample = int(rows[row_index][col_index])
    if sample < 0:
        return {"recorded": False, "sample": sample}
    return {
        "recorded": True,
        "sample": sample,
        "scale": float(resampled[col_index].scale_values_ori[sample]),
    }


def _recorded_scales(resampled, row):
    return [
        float(resampled[col_index].scale_values_ori[mark])
        for col_index, mark in enumerate(row)
        if mark >= 0
    ]


def _band0_cell_ends(resampled, rows):
    """Scale at the far end of each solid band-0 cell.

    The 0th circle is one resampled cell: the sample recorded on
    first_row 0, then the next resampled sample. Endpoint locking puts
    every recorded first_row 0 scale at 0, so that row's slot max is the
    bottom of the cell. The top is the scale at the next sample. Columns
    first recorded on a later row are not on this solid cell, so their
    scales do not move the boundary.
    """
    if len(rows) < 2:
        raise SystemExit("band 0 needs a following first_row")
    found = []
    for col_index, mark in enumerate(rows[0]):
        sample = int(mark)
        if sample < 0:
            continue
        if sample != 0:
            raise SystemExit(
                f"column {col_index} first_row 0 is sample {sample}, not sample 0"
            )
        nxt = sample + 1
        scales = resampled[col_index].scale_values_ori
        if nxt >= len(scales):
            raise SystemExit(
                f"column {col_index} has no resampled sample after first_row 0"
            )
        row1 = int(rows[1][col_index])
        if row1 != nxt:
            raise SystemExit(
                f"column {col_index} first_row 1 sample {row1} is not sample {nxt}"
            )
        found.append(
            {
                "column": col_index,
                "type": resampled[col_index].column_type.name,
                "fromSample": sample,
                "sample": nxt,
                "scale": float(scales[nxt]),
            }
        )
    if not found:
        raise SystemExit("first_row 0 recorded no column")
    found.sort(key=lambda item: (item["scale"], item["column"]))
    return found


def dash_boundaries(resampled, rows):
    """Scale cuts for dashed SHORT_END / SHORT_INNER prefixes.

    ``boundaries[0]`` is only the start of band 0. ``boundaries[1]`` is
    the highest scale at the upper end of the solid band-0 cell, not the
    slot max of first_row 0 and not the slot max of first_row 1. For
    ``k >= 1``, ``boundaries[k + 1]`` stays the maximum scale recorded on
    first_row k. Putting first_row 1's slot max at ``boundaries[1]``
    would paint band 0 up through columns that are not on the red solid
    cell. Putting first_row 0's slot max there collapses band 0, because
    the endpoint lock records scale 0 on every point of that row.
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
    cells = _band0_cell_ends(resampled, rows)
    band0_upper = cells[-1]["scale"]
    start = min(float(value) for column in resampled for value in column.scale_values_ori)
    if band0_upper + 1e-12 < start:
        raise SystemExit(f"band 0 upper {band0_upper} is below the start {start}")
    later = slot_maxes[1:]
    if later and later[0] + 1e-12 < band0_upper:
        raise SystemExit(
            f"band 0 upper {band0_upper} is above the first_row 1 slot max {later[0]}"
        )
    boundaries = [start, band0_upper, *later]
    for previous, nxt in zip(boundaries, boundaries[1:]):
        if nxt + 1e-12 < previous:
            raise SystemExit(f"dashed boundary decreased from {previous} to {nxt}")
    return boundaries, {
        "slotMax": slot_maxes,
        "band0Columns": len(cells),
        "band0Upper": cells[-1],
    }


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
    Dashed prefixes follow the stitch circle that joins the short column.
    When a short column first appears on firstRow k, path_generate takes
    samples from 0 through the recorded mark, and those samples lie on
    stitch circle k. Stitch circle k is colored as band k-1, so the whole
    prefix uses band firstRow-1, not firstRow. dash_boundaries are still
    computed for reporting; they no longer recolor the prefix.
    """
    if rows[0][0] < 0:
        raise SystemExit("column 0 is missing from the first first_row")
    boundaries, band_info = dash_boundaries(resampled, rows)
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
        first_row, first_sample = recorded[0]
        kind = column.column_type.name
        segments = []
        if kind in ("SHORT_END", "SHORT_INNER") and first_sample > 0:
            # The prefix is the stitch circle that joins this column.
            # Stitch circle k is the course whose upper record is firstRow k,
            # and that circle uses band color k-1 (circle 1 red, circle 2 blue).
            # Coloring by firstRow itself paints the next circle's color.
            band = max(first_row - 1, 0)
            for index in range(first_sample):
                dashed.append((points[index], points[index + 1], band))
                segments.append(
                    _prefix_segment(scales[index], scales[index + 1], band)
                )
        if segments:
            prefixes.append(
                {
                    "column": col_index,
                    "type": kind,
                    "firstRow": first_row,
                    "firstSample": first_sample,
                    "startScale": round(scales[0], 9),
                    "connectBand": max(first_row - 1, 0),
                    "connectRule": "prefix lies on stitch circle firstRow, whose band color is firstRow-1",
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
    return solid, dashed, boundaries, prefixes, band_info


def write_stitch_obj(path, rings, cols_resample):
    """Write KnittingStitches.obj. Face fill keeps the circle band color;
    the preview draws triangle edges in gray #8c8c8c at 2px separately.

    Each path_generate ring is one circle (first_rows row 1, 2, ...).
    circleFaceOffsets[i] is the first face index of circle i (0-based);
    circleFaceOffsets[-1] == face count. faceCircles[f] is the 1-based
    circle number of face f.
    """
    ps = []
    faces = []
    rgbs = []
    face_circles = []
    circle_offsets = [0]
    hist = {}
    for ring_index, ring in enumerate(rings):
        rgb = band_color(ring_index)
        circle_number = ring_index + 1  # path_generate skips first_rows[0]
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
            face_circles.append(circle_number)
        circle_offsets.append(len(faces))
    vert_rgb = [(0.55, 0.55, 0.55)] * len(ps)
    for idxs, rgb in zip(faces, rgbs):
        for vi in idxs:
            vert_rgb[vi] = rgb
    lines = [
        "# KnittingStitches from SingaLab extractRows on the ordered columns",
        f"# unitW={UNIT_W} unitH={UNIT_H}",
        f"# circles={len(rings)} faces={len(faces)}",
        "# circleFaceOffsets=" + ",".join(str(v) for v in circle_offsets),
    ]
    for point, rgb in zip(ps, vert_rgb):
        lines.append(
            f"v {point[0]:.8f} {point[1]:.8f} {point[2]:.8f} {rgb[0]:.4f} {rgb[1]:.4f} {rgb[2]:.4f}"
        )
    for idxs in faces:
        lines.append("f " + " ".join(str(i + 1) for i in idxs))
    Path(path).write_text("\n".join(lines) + "\n")
    return {
        "vertices": len(ps),
        "faces": len(faces),
        "circles": len(rings),
        "circleFaceOffsets": circle_offsets,
        "circleFaceCounts": [
            circle_offsets[i + 1] - circle_offsets[i] for i in range(len(rings))
        ],
        "faceCircles": face_circles,
        "typeHist": {str(k): hist[k] for k in sorted(hist)},
    }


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
    short_counts = []
    formula_is_one = []
    for index, column in enumerate(resampled):
        kind = column.column_type.name
        if kind == "FULL":
            continue
        length = arc_length(built[index].smooth_points)
        formula = int(math.floor(length / UNIT_H)) + 1
        actual = len(column.points)
        entry = {
            "column": index,
            "type": kind,
            "arcLength": length,
            "formulaPoints": formula,
            "actualPoints": actual,
        }
        if formula == 1:
            entry["actualBecause"] = (
                "floor(arc/unitH)+1 is 1, and the old row_num==1 branch "
                "keeps the first and last sample, so the column has 2 points"
            )
            formula_is_one.append(entry)
        elif actual != formula:
            raise SystemExit(
                f"column {index} short count formula {formula} but resampled {actual}"
            )
        short_counts.append(entry)
    watched = (0, 5, 13, 20, 25)
    before_resample = {
        str(index): {
            "type": built[index].column_type.name,
            "sources": list(built[index].sources),
            **endpoint_scales(built[index], "scale_values_smooth"),
        }
        for index in watched
    }
    before_force = {
        str(index): endpoint_scales(resampled[index], "scale_values_ori") for index in watched
    }
    short_inner_before = {
        index: [float(value) for value in column.scale_values_ori]
        for index, column in enumerate(resampled)
        if column.column_type.name == "SHORT_INNER"
    }
    discard_source_polyline(resampled)
    force_report = force_resampled_endpoints(resampled)
    after_force = {
        str(index): endpoint_scales(resampled[index], "scale_values_ori") for index in watched
    }
    short_inner_changed = [
        index
        for index, before in short_inner_before.items()
        if [float(value) for value in resampled[index].scale_values_ori] != before
    ]
    if short_inner_changed:
        raise SystemExit(f"SHORT_INNER scales changed: {short_inner_changed}")
    sample_points = []
    locked_scales = []
    for index, column in enumerate(resampled):
        scales = [float(value) for value in column.scale_values_ori]
        locked_scales.append(scales)
        sample_points.append(
            {"column": index, "points": [point_xyz(point) for point in column.points]}
        )
    points_before_rows = {str(index): len(resampled[index].points) for index in watched}
    rows = item.first_rows_generate(resampled)
    if not rows:
        raise SystemExit("first_rows_generate returned nothing")
    points_after_rows = {str(index): len(resampled[index].points) for index in watched}
    after_rows = {
        str(index): endpoint_scales(resampled[index], "scale_values_ori") for index in watched
    }
    solid, dashed, boundaries, prefixes, band_info = first_row_edges(resampled, rows)
    solid_count = write_colored_edges(OUT / "first_row_solid.obj", solid)
    dash_count = write_colored_edges(OUT / "first_row_dash.obj", dashed)
    print("first_rows", len(rows), "solid", solid_count, "dash", dash_count, "parity", parity)
    row0 = scale_span(recorded_points(resampled, rows, 0))
    column20_row0 = recorded_mark(resampled, rows, 0, 20)
    first_row_columns = []
    for index, column in enumerate(resampled):
        marks = [int(row[index]) for row in rows]
        record_scales = []
        for mark in marks:
            if mark < 0:
                record_scales.append(None)
            else:
                record_scales.append(float(column.scale_values_ori[mark]))
        locked = locked_scales[index]
        first_row_columns.append(
            {
                "column": index,
                "type": column.column_type.name,
                "sources": list(built[index].sources),
                "resampledPoints": len(locked),
                "pointsAfterFirstRows": len(column.points),
                "startScale": locked[0],
                "endScale": locked[-1],
                "samples": marks,
                "scales": record_scales,
            }
        )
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
            "KnittingItem.resample_cols_FULL with short columns at floor(length/unitH)+1",
            "discard smooth_points, scale_values_smooth, scale_field_range",
            "force resampled FULL/SHORT_BEGIN start to 0 and FULL/SHORT_END end to 1",
            "KnittingItem.first_rows_generate",
            "dashed band 0 ends at the next-sample max of the solid columns; later rows keep the recorded slot max",
            "KnittingItem.path_generate",
        ],
        "unitW": UNIT_W,
        "unitH": UNIT_H,
        "unitHUses": [
            {"step": "classify", "expression": "1*unitH", "threshold": UNIT_H, "ran": True},
            {"step": "collapse", "expression": "0.5*unitH", "threshold": 0.5 * UNIT_H, "ran": True},
            {"step": "parity", "expression": "target segment unitH", "threshold": UNIT_H, "ran": True, "choice": parity},
            {"step": "resample FULL", "expression": "int(length/unitH), then the existing parity adjustment", "threshold": UNIT_H, "ran": True},
            {"step": "resample short", "expression": "floor(length/unitH)+1", "threshold": UNIT_H, "ran": True},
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
            "Band 0 runs from the minimum resampled scale to the highest scale "
            "at the next resampled sample of columns recorded on first_row 0. "
            "boundaries[0] is that start. boundaries[1] is that cell's upper end. "
            "For k >= 1, boundaries[k+1] is the max recorded scale on first_row k."
        ),
        "rowScales": [round(value, 6) for value in boundaries],
        "slotMax": [round(value, 12) for value in band_info["slotMax"]],
        "band0Upper": {
            "scale": band_info["band0Upper"]["scale"],
            "column": band_info["band0Upper"]["column"],
            "type": band_info["band0Upper"]["type"],
            "fromSample": band_info["band0Upper"]["fromSample"],
            "sample": band_info["band0Upper"]["sample"],
            "columns": band_info["band0Columns"],
            "note": (
                "Highest scale at resampled sample 1 among the columns recorded "
                "on first_row 0. Those columns form the red solid band 0. "
                "Not column 0's own sample 1, and not the max recorded scale on first_row 1."
            ),
        },
        "row0ScaleRange": {
            "min": None if row0 is None else row0["min"],
            "max": None if row0 is None else row0["max"],
            "minColumn": None if row0 is None else row0["minColumn"],
            "minSample": None if row0 is None else row0["minSample"],
            "maxColumn": None if row0 is None else row0["maxColumn"],
            "maxSample": None if row0 is None else row0["maxSample"],
            "count": None if row0 is None else row0["count"],
            "maxTies": None if row0 is None else row0["maxTies"],
            "note": "min and max scale of points recorded on first_row 0 after resampling and endpoint lock",
        },
        "row0Recorded": row0,
        "column20Row0": column20_row0,
        "shortColumnCount": {
            "formula": "floor(arcLength/unitH)+1",
            "replaces": "round(arcLength/unitH) in SingaLab knitting_item.py resample_cols_FULL",
            "fullUnchanged": "int(arcLength/unitH) plus the parity adjustment",
            "formulaIsOne": formula_is_one,
        },
        "firstRowsFile": "experiments/bunny-height-cylinder-split/column-order/first-rows.json",
        "resampledPointsFile": "experiments/bunny-height-cylinder-split/column-order/resampled-points.json",
        "endpointForce": force_report,
        "shortInnerUnchanged": len(short_inner_before),
        "sixDecimalRewrites": {
            "starts": [
                row for row in force_report["rewrittenStarts"] if round(row["before"], 6) != 0.0
            ],
            "ends": [
                row for row in force_report["rewrittenEnds"] if round(row["before"], 6) != 1.0
            ],
        },
        "watchedColumns": {
            str(index): {
                "type": built[index].column_type.name,
                "beforeResample": before_resample[str(index)],
                "resampledBeforeForce": before_force[str(index)],
                "resampledAfterForce": after_force[str(index)],
                "afterFirstRows": after_rows[str(index)],
                "pointsBeforeFirstRows": points_before_rows[str(index)],
                "pointsAfterFirstRows": points_after_rows[str(index)],
            }
            for index in watched
        },
        "sourcePolylineAudit": {
            "copiedByResample": [
                "smooth_points",
                "scale_values_smooth",
                "scale_field_range",
            ],
            "discardedBeforeFirstRows": True,
            "readers": [
                {
                    "step": "KnittingItem.resample_cols_FULL",
                    "readsOriginal": True,
                    "detail": "reads smooth_points and scale_values_smooth to place the resampled samples, then copies both plus scale_field_range onto the resampled column",
                },
                {
                    "step": "KnittingItem.first_rows_generate",
                    "readsOriginal": False,
                    "detail": "reads points and scale_values_ori only",
                },
                {
                    "step": "dashed preview",
                    "readsOriginal": False,
                    "detail": (
                        "dash_boundaries: boundaries[0] starts band 0; "
                        "boundaries[1] is the max scale at the next resampled sample "
                        "of columns recorded on first_row 0; for k >= 1, "
                        "boundaries[k+1] is the max scale recorded on first_row k"
                    ),
                },
                {
                    "step": "KnittingItem.path_generate",
                    "readsOriginal": False,
                    "detail": "couplers index column.points and scale_values_ori",
                },
            ],
        },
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
    first_rows_doc = {
        "unitW": UNIT_W,
        "unitH": UNIT_H,
        "shortColumnPoints": "floor(arcLength/unitH)+1",
        "fullColumnPoints": "int(arcLength/unitH), then the existing parity adjustment",
        "rowCount": len(rows),
        "row0ScaleRange": summary["row0ScaleRange"],
        "formulaIsOne": formula_is_one,
        "columns": first_row_columns,
    }
    (OUT / "first-rows.json").write_text(json.dumps(first_rows_doc, indent=2) + "\n")
    (OUT / "resampled-points.json").write_text(
        json.dumps(
            {
                "unitW": UNIT_W,
                "unitH": UNIT_H,
                "note": "resampled sample positions after endpoint lock, before first_rows trims a point",
                "columns": sample_points,
            },
            indent=2,
        )
        + "\n"
    )
    (OUT / "stitch-summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    report = {
        "rows": summary["rows"],
        "solidEdges": summary["solidEdges"],
        "dashEdges": summary["dashEdges"],
        "pathGenerate": summary["pathGenerate"],
        "endpointCounts": force_report["counts"],
        "endTarget": force_report["endTarget"],
        "nonMonotoneAfter": force_report["nonMonotoneAfter"],
        "watchedColumns": summary["watchedColumns"],
        "boundaries": [round(value, 6) for value in boundaries],
        "band0Upper": summary["band0Upper"],
        "slotMax0": band_info["slotMax"][0],
        "redDashEdges": summary["redDashEdges"],
        "watchedPrefixes": {
            str(index): next(
                (
                    {
                        "type": row["type"],
                        "startScale": row["startScale"],
                        "segments": [
                            {
                                "band": segment["band"],
                                "scale0": segment["scale0"],
                                "scale1": segment["scale1"],
                                "red": segment["red"],
                            }
                            for segment in row["segments"]
                        ],
                    }
                    for row in prefixes
                    if row["column"] == index
                ),
                None,
            )
            for index in (75, 62, 84, 96, 72)
        },
        "row0ScaleRange": summary["row0ScaleRange"],
        "formulaIsOne": [
            {
                "column": row["column"],
                "type": row["type"],
                "formulaPoints": row["formulaPoints"],
                "actualPoints": row["actualPoints"],
            }
            for row in formula_is_one
        ],
        "row0Recorded": row0,
        "column20Row0": column20_row0,
        "rewrittenStartCount": len(force_report["rewrittenStarts"]),
        "rewrittenEndCount": len(force_report["rewrittenEnds"]),
    }
    print(json.dumps(report, indent=2))
    print("collapsed", len(collapsed))
    for row in collapsed:
        print(" ", row)


if __name__ == "__main__":
    main()
