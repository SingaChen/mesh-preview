#!/usr/bin/env python3
"""Pack a SingaLab dense-thin rerun into the step-page experiment folder.

The rerun is diagnostics/rerun_preview_stitchmesh.py with PREVIEW_MODELS=dense-thin.
unitW and unitH stay 2.5, the values already stored for this model.
This script does not rerun knitting and does not touch bunny-step-pages
or public/sample/dense-thin.
"""

from __future__ import annotations

import json
import math
import os
import shutil
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_RUN = Path(
    os.environ.get(
        "DENSE_THIN_RUN",
        "/agent/repos/SingaLab/diagnostics/preview_stitchmesh_rerun_dense-thin-step/dense-thin",
    )
)
OUT = ROOT / "experiments" / "dense-thin-step-pages"
UNIT_W = 2.5
UNIT_H = 2.5
STOP = (
    "SingaLab knittingMapGenerate_Auto path_generate stopped after ring 23 "
    "(131 terms) with: ERROR: No valid parity adjustment for left range. "
    "[extractRows] path_generate failed. "
    "RuntimeError: Row/path generation failed for iteration_0_cut. "
    "Special short-column endpoint pairing, the readable map, and knitting code 3.0 were not run."
)


def parse_obj(path: Path):
    verts = []
    faces = []
    lines = []
    for raw in path.read_text().splitlines():
        if raw.startswith("v "):
            p = raw.split()
            verts.append((float(p[1]), float(p[2]), float(p[3])))
        elif raw.startswith("f "):
            ids = [int(tok.split("/")[0]) - 1 for tok in raw.split()[1:]]
            for k in range(1, len(ids) - 1):
                faces.append((ids[0], ids[k], ids[k + 1]))
        elif raw.startswith("l "):
            ids = [int(tok.split("/")[0]) - 1 for tok in raw.split()[1:]]
            for a, b in zip(ids, ids[1:]):
                lines.append((a, b))
    return verts, faces, lines


def chains_from_lines(n_verts, lines):
    """SingaLab writes one column as a contiguous vertex block and (i, i+1) edges."""
    linked = {tuple(sorted(pair)) for pair in lines}
    chains = []
    current = [0]
    for index in range(1, n_verts):
        if (index - 1, index) in linked:
            current.append(index)
        else:
            chains.append(current)
            current = [index]
    chains.append(current)
    if any(len(chain) < 2 for chain in chains):
        raise SystemExit("a resampled column has no edge")
    return chains


def boundary_loops(verts, faces):
    counts = defaultdict(int)
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            counts[tuple(sorted((u, v)))] += 1
    adj = defaultdict(list)
    for (u, v), n in counts.items():
        if n == 1:
            adj[u].append(v)
            adj[v].append(u)
    seen = set()
    loops = []
    for start in list(adj):
        if start in seen:
            continue
        loop = [start]
        seen.add(start)
        prev = None
        cur = start
        while True:
            nxt = [v for v in adj[cur] if v != prev and v not in seen]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            seen.add(cur)
            loop.append(cur)
            if cur == start:
                break
        if len(loop) > 2:
            loops.append(loop)
    return loops


def key_of(p):
    return (round(p[0], 5), round(p[1], 5), round(p[2], 5))


def seam_chains(verts, loop):
    groups = defaultdict(list)
    for vid in loop:
        groups[key_of(verts[vid])].append(vid)
    seam = {vid for vid in loop if len(groups[key_of(verts[vid])]) >= 2}
    # maximal runs along the loop
    n = len(loop)
    runs = []
    i = 0
    # rotate so index 0 is not inside a seam run, if possible
    if all(v in seam for v in loop):
        raise SystemExit("the whole boundary is a seam")
    while loop[0] in seam:
        loop = loop[1:] + loop[:1]
    while i < n:
        if loop[i] not in seam:
            i += 1
            continue
        j = i
        run = []
        while j < n and loop[j] in seam:
            run.append(loop[j])
            j += 1
        runs.append(run)
        i = j
    return runs


def orient_low_to_high(verts, chain):
    if verts[chain[0]][1] > verts[chain[-1]][1]:
        return list(reversed(chain))
    return chain


def angle0_generatrix(verts, faces):
    edges = set()
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            edges.add(tuple(sorted((u, v))))
    # boundary loops, pick lowest and highest mean Y
    loops = boundary_loops(verts, faces)
    if len(loops) != 2:
        raise SystemExit(f"source mesh boundary loops: {len(loops)}")

    def mean_y(loop):
        return sum(verts[i][1] for i in loop) / len(loop)

    loops.sort(key=mean_y)
    bottom, top = loops[0], loops[1]

    def closest(loop):
        best = None
        best_key = None
        for vid in loop:
            x, y, z = verts[vid]
            ang = math.atan2(z, x)
            ang = (ang + math.pi) % (2 * math.pi) - math.pi
            key = (abs(ang), abs(z), vid)
            if best_key is None or key < best_key:
                best_key = key
                best = vid
        return best

    b = closest(bottom)
    t = closest(top)
    a0 = math.atan2(verts[b][2], verts[b][0])
    chain = []
    for vid, (x, y, z) in enumerate(verts):
        ang = math.atan2(z, x)
        delta = (ang - a0 + math.pi) % (2 * math.pi) - math.pi
        if abs(delta) <= 1e-5:
            chain.append(vid)
    chain.sort(key=lambda vid: (verts[vid][1], vid))
    if b not in chain or t not in chain:
        raise SystemExit("angle-0 generatrix missed an end")
    path = chain[chain.index(b) : chain.index(t) + 1]
    for u, v in zip(path, path[1:]):
        if tuple(sorted((u, v))) not in edges:
            raise SystemExit("angle-0 generatrix is not an edge chain")
    return path


def hue_rgb(index, n):
    h = (index * 47) % 360
    s, l = 0.62, 0.52
    a = s * min(l, 1 - l)
    def f(n_off):
        k = (n_off + h / 30) % 12
        return l - a * max(min(k - 3, 9 - k, 1), -1)
    return f(0), f(8), f(4)


def write_colored_segments(path, segments):
    lines = ["# first_rows sample links. rgb is the row color."]
    vid = 1
    for ax, ay, az, bx, by, bz, r, g, b in segments:
        lines.append(f"v {ax} {ay} {az} {r} {g} {b}")
        lines.append(f"v {bx} {by} {bz} {r} {g} {b}")
        lines.append(f"l {vid} {vid + 1}")
        vid += 2
    path.write_text("\n".join(lines) + "\n")


def main():
    run = DEFAULT_RUN
    meta = json.loads((run / "run_meta.json").read_text())
    if meta["unit_w"] != UNIT_W or meta["unit_h"] != UNIT_H:
        raise SystemExit(f"run units {meta['unit_w']} {meta['unit_h']} are not 2.5")
    if meta["mesh"]["generatrix"] != "angle0" or meta["mesh"]["generatrix_n"] != 65:
        raise SystemExit("generatrix is not the established angle-0 chain of 65 points")
    layout = json.loads((run / "faces_ring_layout.json").read_text())
    if layout["n_faces_ring"] != 23 or layout["term_total"] != 1153:
        raise SystemExit("expected the stalled 23-ring stitch, not a completed later page")

    OUT.mkdir(parents=True, exist_ok=True)
    run_dir = OUT / "run"
    if run_dir.exists():
        shutil.rmtree(run_dir)
    run_dir.mkdir()

    shutil.copyfile(run / "source_mainBranch.obj", run_dir / "uncut.obj")
    shutil.copyfile(run / "dense_thin_cylinder_cut.obj", run_dir / "cut.obj")
    shutil.copyfile(run / "dense_thin_cylinder_cols_resample_field.obj", run_dir / "columns.obj")
    shutil.copyfile(run / "dense_thin_cylinder_KnittingStitches.obj", run_dir / "stitch.obj")
    shutil.copyfile(run / "dense_thin_cylinder_first_rows.xls", run_dir / "first_rows.xls")

    src_verts, src_faces, _ = parse_obj(run_dir / "uncut.obj")
    path = angle0_generatrix(src_verts, src_faces)
    if len(path) != 65:
        raise SystemExit(f"generatrix length {len(path)}")
    points = [list(src_verts[i]) for i in path]
    if points[0][0] != 20 or points[-1][1] != 80:
        raise SystemExit(f"generatrix ends {points[0]} {points[-1]}")
    (run_dir / "centerline.json").write_text(
        json.dumps(
            {
                "kind": "angle0",
                "n_points": len(path),
                "vertex_ids": path,
                "points_xyz": points,
                "source": "Dense Thin Cylinder mainBranch.obj. Straight generatrix at angle 0, from (20, 0, 0) to (20, 80, 0). Same selector as diagnostics/rerun_preview_stitchmesh.py _angle0_generatrix.",
                "unit_w": UNIT_W,
                "unit_h": UNIT_H,
            },
            indent=2,
        )
        + "\n"
    )

    cut_verts, cut_faces, _ = parse_obj(run_dir / "cut.obj")
    loops = boundary_loops(cut_verts, cut_faces)
    if len(loops) != 1:
        raise SystemExit(f"cut boundary loops {len(loops)}")
    runs = seam_chains(cut_verts, loops[0])
    if len(runs) != 2:
        raise SystemExit(f"expected two seam banks, got {len(runs)}")
    banks = [orient_low_to_high(cut_verts, run) for run in runs]
    # The two banks occupy the same places. Keep both identities.
    (run_dir / "cut_boundaries.json").write_text(
        json.dumps(
            {
                "source": "Boundary of dense_thin_cylinder_cut.obj. Seam vertices are the duplicated positions. Banks are oriented from the lower opening to the upper opening.",
                "unit_w": UNIT_W,
                "unit_h": UNIT_H,
                "left": banks[0],
                "right": banks[1],
            }
        )
        + "\n"
    )

    col_verts, _, col_lines = parse_obj(run_dir / "columns.obj")
    chains = chains_from_lines(len(col_verts), col_lines)
    if len(chains) != meta["columns"]["n"]:
        raise SystemExit(f"columns {len(chains)} != {meta['columns']['n']}")
    columns = []
    for index, chain in enumerate(chains):
        columns.append(
            {
                "indexColumn": index,
                "vertices": len(chain),
                "points": [list(col_verts[i]) for i in chain],
            }
        )
    (run_dir / "columns.json").write_text(
        json.dumps({"count": len(columns), "unitW": UNIT_W, "unitH": UNIT_H, "columns": columns})
        + "\n"
    )

    import xlrd

    book = xlrd.open_workbook(run_dir / "first_rows.xls")
    sheet = book.sheet_by_index(0)
    headers = [sheet.cell_value(0, c) for c in range(1, sheet.ncols)]
    segments = []
    row_records = []
    for r in range(1, sheet.nrows):
        col = int(sheet.cell_value(r, 0))
        samples = []
        for c, name in enumerate(headers, start=1):
            value = sheet.cell_value(r, c)
            if value == "" or value is None:
                continue
            sample = int(value)
            if sample < 0:
                continue
            samples.append({"row": c - 1, "sample": sample})
        row_records.append({"column": col, "hits": samples})
    by_col = {col["indexColumn"]: col["points"] for col in columns}
    n_rows = len(headers)
    overflow = []
    for row in range(n_rows):
        rgb = hue_rgb(row, n_rows)
        present = []
        for rec in row_records:
            hit = next((item for item in rec["hits"] if item["row"] == row), None)
            if hit is None:
                continue
            pts = by_col[rec["column"]]
            if hit["sample"] >= len(pts):
                overflow.append({"column": rec["column"], "row": row, "sample": hit["sample"], "points": len(pts)})
                continue
            present.append((rec["column"], pts[hit["sample"]]))
        present.sort()
        for (c0, p0), (c1, p1) in zip(present, present[1:]):
            if c1 != c0 + 1:
                continue
            segments.append((*p0, *p1, *rgb))
    if segments:
        write_colored_segments(run_dir / "first_row_solid.obj", segments)
    (run_dir / "first-rows.json").write_text(
        json.dumps(
            {
                "unitW": UNIT_W,
                "unitH": UNIT_H,
                "source": "dense_thin_cylinder_first_rows.xls. A cell is drawn only when the recorded index lands on that column's resampled polyline.",
                "rowCount": n_rows,
                "columns": row_records,
                "segmentCount": len(segments),
                "overflowCount": len(overflow),
                "overflow": overflow[:24],
            }
        )
        + "\n"
    )

    (OUT / "meta.json").write_text(
        json.dumps(
            {
                "sheet": "dense-thin-step-pages",
                "model": "dense_thin_cylinder",
                "sourceObj": "SingaLab input/Dense Thin Cylinder/mainBranch.obj",
                "meshSourceCommit": meta["mesh_source_commit"],
                "generatrix": "angle0",
                "generatrixN": 65,
                "generatrixStart": meta["mesh"]["generatrix_start"],
                "generatrixEnd": meta["mesh"]["generatrix_end"],
                "unitW": UNIT_W,
                "unitH": UNIT_H,
                "unitSource": "SingaLab knittingCase for Dense Thin Cylinder, also public/sample/dense-thin/dense_thin_cylinder_faces_ring_layout.json unit_w/unit_h, and input/Dense Thin Cylinder/NOTE.txt knittingMapGenerate_Auto(unit_w=2.5, unit_h=2.5). Not the bunny values.",
                "pipeline": "diagnostics/rerun_preview_stitchmesh.py PREVIEW_MODELS=dense-thin on current SingaLab master. Heat cut along the angle-0 generatrix, then stripe columns, resample, first_rows, and path_generate.",
                "pipelineStatus": meta["status"],
                "completedPages": [0, 1, 2, 3, 4],
                "stoppedBeforePage": 5,
                "stop": STOP,
                "ringsCompleted": layout["term_counts"],
                "termTotal": layout["term_total"],
                "columns": meta["columns"]["n"],
                "columnTypes": meta["columns"]["types"],
            },
            indent=2,
        )
        + "\n"
    )
    (run_dir / "rings.json").write_text(
        json.dumps({"termCounts": layout["term_counts"], "termTotal": layout["term_total"]}) + "\n"
    )
    print(json.dumps({"pages": [0, 1, 2, 3, 4], "stop": STOP, "columns": len(columns), "segments": len(segments)}))


if __name__ == "__main__":
    main()
