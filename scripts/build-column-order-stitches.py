#!/usr/bin/env python3
"""Run SingaLab extractRows on the approved ordered columns.

unitW and unitH are the Bunny values in knittingMapGenerate_Auto:
unit_w=2, unit_h=1. Classification is StripePatternExtractor's
polyline test, distance <= 1*unitH. Scales already on the columns
are kept.
"""

from __future__ import annotations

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
UNIT_H = 1.0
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


def write_stitch_obj(path, rings, cols_resample):
    colors = {
        0: (0.55, 0.55, 0.55),
        1: (1.0, 1.0, 1.0),
        2: (0.0, 0.0, 0.0),
        3: (1.0, 0.0, 0.0),
        4: (0.0, 1.0, 0.0),
        5: (1.0, 1.0, 0.0),
        6: (0.0, 0.0, 1.0),
        7: (1.0, 0.4, 0.7),
        8: (1.0, 0.4, 0.7),
        9: (1.0, 0.4, 0.7),
    }
    ps = []
    faces = []
    rgbs = []
    hist = {}
    for ring in rings:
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
            rgbs.append(colors.get(kind, (1.0, 0.35, 0.8)))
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
    paths, resampled = item.extractRows(built)
    if paths is None or resampled is None:
        raise SystemExit("extractRows returned None")
    used = set()
    for ring in paths:
        for term in ring:
            for coupler in getattr(term, "points", None) or []:
                used.add(int(coupler[0]))
    missing = []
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
    collapsed = list(getattr(item, "short_column_collapse_log", []) or [])
    stitch = write_stitch_obj(OUT / "KnittingStitches.obj", paths, resampled)
    summary = {
        "generator": "SingaLab dependence/func_knitting_deps/knitting_item.py extractRows",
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
        "classification": "endpoint distance to the lower/upper seam polylines <= 1*unitH",
        "columns": len(built),
        "typeCounts": type_counts,
        "collapsed": collapsed,
        "columnsWithoutStitches": missing,
        "rows": len(paths),
        "terms": sum(len(row) for row in paths),
        "resampledColumns": len(resampled),
        "stitch": stitch,
        "column0": "left seam, scale is the seam arc parameter, classified FULL",
        "approvedGeometry": "ordered column polylines were not rewritten",
    }
    (OUT / "stitch-summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps({k: summary[k] for k in summary if k != "collapsed"}, indent=2))
    print("collapsed", len(collapsed))
    for row in collapsed:
        print(" ", row)


if __name__ == "__main__":
    main()
