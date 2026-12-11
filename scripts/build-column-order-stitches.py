#!/usr/bin/env python3
"""Run SingaLab extractRows pieces on the approved ordered columns.

unitW = 2 and unitH = 2. Classification, the short-column collapse,
and resampling all read that unitH. first_rows does not. Dashed
SHORT_END / SHORT_INNER prefixes are colored from the ring
path_generate actually connects each sample into. That run uses
scripts/path-generate-finished-column.patch on a copy of SingaLab so
the generator can finish; the stitch mesh from that run is not written.
The unpatched path_generate still stops, and the preview keeps no faces.
Scales already on the columns are kept. Geometry is not rewritten.
"""

from __future__ import annotations

import colorsys
import copy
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
PATCH = ROOT / "scripts" / "path-generate-finished-column.patch"
BANDS_ONLY = "--connection-bands" in sys.argv
if not (SINGA / "dependence" / "func_knitting_deps" / "knitting_item.py").is_file():
    raise SystemExit(
        "SINGALAB_ROOT must point at SingaChen/SingaLab. "
        "This script only calls extractRows there; it does not invent stitches."
    )
if BANDS_ONLY and not PATCH.is_file():
    raise SystemExit(f"missing {PATCH}")


def patched_singalab(upstream: Path) -> Path:
    """Copy SingaLab's dependence package and apply the finish patch."""
    work = Path(tempfile.mkdtemp(prefix="singalab-dash-"))
    shutil.copytree(
        upstream / "dependence",
        work / "dependence",
        ignore=shutil.ignore_patterns("__pycache__"),
    )
    result = subprocess.run(
        ["patch", "-d", str(work), "-p1", "--forward", "--batch"],
        input=PATCH.read_text(),
        text=True,
        capture_output=True,
    )
    if result.returncode != 0:
        raise SystemExit(
            "path_generate patch did not apply to this SingaLab checkout.\n"
            + result.stdout
            + result.stderr
        )
    return work


# This file lives next to scripts/dependence, a regular package. That
# package would hide SingaLab's namespace package of the same name.
_SCRIPT_DIR = str(Path(__file__).resolve().parent)
sys.path[:] = [entry for entry in sys.path if entry != _SCRIPT_DIR]
sys.path.insert(0, str(patched_singalab(SINGA) if BANDS_ONLY else SINGA))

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
        # Stuck-row dumps stay out of the preview tree. The stitch mesh is not written.
        self.output_folder = "/tmp/column-order-connection-bands" if BANDS_ONLY else "/tmp/column-order-stitch-work"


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


def first_row_edges(resampled, rows, sample_bands):
    """Solid band edges, and dashed prefixes for SHORT_END / SHORT_INNER.

    Solid edges keep the recorded first_row index. A dashed sample takes
    the band in ``sample_bands``, which comes from the path_generate ring
    that contains that sample. The edge from sample i to i + 1 uses the
    band of sample i, the same lower-end rule as the solid edges.
    """
    if rows[0][0] < 0:
        raise SystemExit("column 0 is missing from the first first_row")
    boundaries = [float(resampled[0].scale_values_ori[row[0]]) for row in rows]
    solid = []
    dashed = []
    for col_index, column in enumerate(resampled):
        points = [tuple(map(float, point)) for point in column.points]
        marks = [row[col_index] for row in rows]
        recorded = [(row_index, mark) for row_index, mark in enumerate(marks) if mark >= 0]
        if len(points) < 2 or not recorded:
            continue
        first_sample = recorded[0][1]
        kind = column.column_type.name
        if kind in ("SHORT_END", "SHORT_INNER") and first_sample > 0:
            for index in range(first_sample):
                band = sample_bands.get((col_index, index))
                if band is None:
                    raise SystemExit(f"column {col_index} sample {index} has no path_generate ring")
                dashed.append((points[index], points[index + 1], band))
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


def assemble():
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

    print("types", type_counts, "n", len(built), file=sys.stderr)
    os.makedirs(parent.knittingCase.output_folder, exist_ok=True)
    collapsed_count = item.collapse_very_short_columns(built)
    parity = item.parity_determine(built)
    resampled = item.resample_cols_FULL(built, parity)
    rows = item.first_rows_generate(resampled)
    if not rows:
        raise SystemExit("first_rows_generate returned nothing")
    return item, built, type_counts, collapsed_count, parity, resampled, rows


def ring_owners(paths):
    """Map (column, sample) to the faces_allin rings whose faces include it.

    Ring k is built at path_generate index_r = k + 1, the segment between
    first_row k and first_row k + 1. Solid coloring uses k as the band.
    """
    owners = {}
    for ring_index, ring in enumerate(paths):
        for term in ring:
            seen = set()
            for coupler in getattr(term, "points", None) or []:
                key = (int(coupler[0]), int(coupler[1]))
                if key in seen:
                    continue
                seen.add(key)
                owners.setdefault(key, set()).add(ring_index)
    return owners


def dashed_column_report(built, resampled, rows, owners, scales_before):
    """Band of every dashed prefix sample.

    One ring: that ring. A sample shared by two rings is the junction and
    belongs to the later ring, the next segment up the column.
    """
    columns = []
    for col_index, column in enumerate(resampled):
        marks = [row[col_index] for row in rows]
        recorded = [(row_index, mark) for row_index, mark in enumerate(marks) if mark >= 0]
        if len(column.points) < 2 or not recorded:
            continue
        first_sample = recorded[0][1]
        kind = column.column_type.name
        if kind not in ("SHORT_END", "SHORT_INNER") or first_sample <= 0:
            continue
        scales = scales_before[col_index]
        samples = []
        for sample in range(first_sample):
            rings = sorted(owners.get((col_index, sample), ()))
            if not rings:
                raise SystemExit(f"column {col_index} sample {sample} is not in any path_generate ring")
            samples.append(
                {
                    "sample": sample,
                    "scale": round(scales[sample], 6),
                    "rings": rings,
                    "band": max(rings),
                }
            )
        columns.append(
            {
                "column": col_index,
                "type": kind,
                "sources": list(getattr(built[col_index], "sources", []) or []),
                "firstSample": first_sample,
                "firstRow": recorded[0][0],
                "samples": samples,
            }
        )
    return columns


def emit_connection_bands():
    item, built, _type_counts, _collapsed_count, _parity, resampled, rows = assemble()
    # path_generate rewrites first_rows and some scales. The dashed prefix is
    # the samples before the first recorded mark on the rows it was given.
    rows_before = copy.deepcopy(rows)
    scales_before = {
        index: [float(value) for value in column.scale_values_ori]
        for index, column in enumerate(resampled)
    }
    paths = item.path_generate(resampled, rows)
    if not paths:
        raise SystemExit("patched path_generate returned nothing")
    report = dashed_column_report(built, resampled, rows_before, ring_owners(paths), scales_before)
    json.dump({"rings": len(paths), "columns": report}, sys.stdout)
    sys.stdout.write("\n")


def load_connection_bands():
    env = os.environ.copy()
    env["SINGALAB_ROOT"] = str(SINGA)
    proc = subprocess.run(
        [sys.executable, str(Path(__file__).resolve()), "--connection-bands"],
        check=False,
        capture_output=True,
        text=True,
        env=env,
    )
    if proc.returncode != 0:
        raise SystemExit(proc.stderr or proc.stdout or "connection-bands failed")
    try:
        return json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        raise SystemExit(f"connection-bands did not return JSON: {exc}\n{proc.stdout}\n{proc.stderr}") from exc


def main():
    item, built, type_counts, collapsed_count, parity, resampled, rows = assemble()
    connection = load_connection_bands()
    sample_bands = {}
    for column in connection["columns"]:
        for sample in column["samples"]:
            sample_bands[(column["column"], sample["sample"])] = sample["band"]
    solid, dashed, boundaries = first_row_edges(resampled, rows, sample_bands)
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
        "rowScales": [round(value, 6) for value in boundaries],
        "solidEdges": solid_count,
        "dashEdges": dash_count,
        "dashAttribution": (
            "Each dashed prefix sample takes the path_generate ring that contains it. "
            "faces_allin[k] is the segment between first_row k and first_row k+1, "
            "and k is the solid band. A sample shared by two rings is the junction "
            "and belongs to the later ring. "
            "scripts/path-generate-finished-column.patch is applied only on a copy "
            "so this membership can be read; that run does not write a stitch mesh."
        ),
        "dashBands": connection["columns"],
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
    if BANDS_ONLY:
        emit_connection_bands()
    else:
        main()
