#!/usr/bin/env python3
"""Readers and writers for the stages after column finish.

Geometry stays in chains.obj, one polyline per column, in chains.json order.
Scalar samples are one value per vertex: chains_height.txt before scale is
assigned, chains_scale.txt once the height field (or the left-seam parameter)
has been written. Loading prefers chains_scale.txt when it is present.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPLIT = ROOT / "experiments" / "bunny-height-cylinder-split"
FINISH_DIR = SPLIT / "column-finish"
SMOOTH_DIR = SPLIT / "column-smooth"
SCALE_DIR = SPLIT / "column-scale"
SIDE_DIR = SPLIT / "column-side-drop"
REJOIN_DIR = SPLIT / "column-rejoin"
ORDER_DIR = SPLIT / "column-order"
HEIGHT_FIELD = ROOT / "experiments" / "bunny-exp-open-boundary-stripes" / "height_field_uncut.txt"
MESH_PATH = SPLIT / "root_mesh.obj"
STRIPES = ROOT / "experiments" / "bunny-exp-open-boundary-stripes"
UNIT_H = 2.0
UNIT_W = 2.0


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def finish_module():
    return load_module("finish_connected_columns", ROOT / "scripts" / "finish-connected-columns.py")


def sha256(path):
    digest = hashlib.sha256()
    digest.update(Path(path).read_bytes())
    return digest.hexdigest()


def rel(path):
    try:
        return Path(path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def read_scalars(path):
    return [float(line) for line in Path(path).read_text().splitlines() if line.strip()]


def scalar_path(directory):
    scale = directory / "chains_scale.txt"
    if scale.is_file():
        return scale
    height = directory / "chains_height.txt"
    if height.is_file():
        return height
    raise SystemExit(f"{directory} has no chains_scale.txt or chains_height.txt")


def load_columns(directory):
    fin = finish_module()
    summary_path = directory / "summary.json"
    summary = json.loads(summary_path.read_text()) if summary_path.is_file() else {}
    meta = json.loads((directory / "chains.json").read_text())["chains"]
    polys, _runs = fin.parse_polylines((directory / "chains.obj").read_text())
    values = read_scalars(scalar_path(directory))
    if len(polys) != len(meta):
        raise SystemExit(f"{directory} has {len(polys)} polylines and {len(meta)} chain records")
    columns = []
    cursor = 0
    for poly, row in zip(polys, meta):
        count = len(poly)
        if "vertices" in row and row["vertices"] != count:
            raise SystemExit(f"column {row.get('sources')} has {count} points, record says {row['vertices']}")
        part = values[cursor : cursor + count]
        if len(part) != count:
            raise SystemExit(f"scalar file ended inside column {row.get('sources')}")
        cursor += count
        columns.append(
            {
                "id": row.get("id"),
                "sources": list(row.get("sources") or []),
                "pts": [tuple(point) for point in poly],
                "h": part,
                "meta": row,
            }
        )
    if cursor != len(values):
        raise SystemExit(f"scalar file has {len(values) - cursor} trailing samples")
    return summary, columns


def write_obj(path, columns, header):
    finish_module().write_obj(path, [col["pts"] for col in columns], header)


def write_scalars(path, columns, key="h"):
    lines = []
    for col in columns:
        for value in col[key]:
            lines.append(f"{value:.10g}")
    Path(path).write_text("\n".join(lines) + "\n")


def chain_record(col, extra=None):
    fin = finish_module()
    record = {
        "id": col.get("id"),
        "sources": list(col["sources"]),
        "vertices": len(col["pts"]),
        "length": fin.arc_of(col["pts"])[-1],
    }
    if extra:
        record.update(extra)
    return record


def write_stage(directory, columns, summary, header, scalars="h", scalar_name="chains_height.txt"):
    directory.mkdir(parents=True, exist_ok=True)
    write_obj(directory / "chains.obj", columns, header)
    write_scalars(directory / scalar_name, columns, scalars)
    chains = []
    for index, col in enumerate(columns):
        extra = {"index": index}
        if scalars == "h" and scalar_name == "chains_scale.txt":
            extra["scale"] = col["h"]
        elif "scale" in col:
            extra["scale"] = col["scale"]
        chains.append(chain_record(col, extra))
    (directory / "chains.json").write_text(json.dumps({"chains": chains}, indent=2) + "\n")
    (directory / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    (directory / "summary.md").write_text(summary["markdown"])
    return summary


def dist(a, b):
    return math.dist(a, b)


def watch(paths):
    return {Path(path): sha256(path) for path in paths}


def assert_unchanged(before):
    changed = [rel(path) for path, digest in before.items() if sha256(path) != digest]
    if changed:
        raise SystemExit(f"stage rewrote inputs: {changed}")
