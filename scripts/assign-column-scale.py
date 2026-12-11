#!/usr/bin/env python3
"""Assign the closed-mesh height field to every sample of every smoothed column.

The value is called scale. It is the uncut (closed-mesh) height, barycentric
on the face that contains the sample. That is the same sampling the finish
stage uses when it builds a geodesic bridge: SurfaceMesh.locate, then the
barycentric weights of that face against height_field_uncut.txt. The walk
passes the previous face as a hint so a sample on the open side seam stays
on the same side. The file is the closed-mesh mean-value field written in
the cut mesh's vertex order.

The left seam is not a column yet. Its scale is the arc-length parameter
along the seam, from 0 at the lower rim to 1 at the upper rim, and it is
written when that seam is inserted as column 0.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from column_stage import (  # noqa: E402
    HEIGHT_FIELD,
    MESH_PATH,
    SCALE_DIR,
    SMOOTH_DIR,
    assert_unchanged,
    finish_module,
    load_columns,
    read_scalars,
    rel,
    watch,
    write_obj,
    write_scalars,
)

HEIGHT_NAME = "experiments/bunny-exp-open-boundary-stripes/height_field_uncut.txt"


def assign_scales(mesh, field, columns):
    fin = finish_module()
    assigned = []
    max_gap = 0.0
    for column in columns:
        values = []
        face = None
        gap = 0.0
        for point in column["pts"]:
            loc = mesh.locate(point, near_face=face)
            values.append(fin.sample_height(mesh, field, loc))
            gap = max(gap, loc.gap)
            face = loc.face
        max_gap = max(max_gap, gap)
        assigned.append(
            {
                "id": column.get("id"),
                "sources": list(column["sources"]),
                "pts": column["pts"],
                "h": values,
                "scale": values,
                "gap": gap,
                "monotone": fin.monotone(values),
                "low": values[0],
                "high": values[-1],
            }
        )
    return assigned, max_gap


def markdown(summary):
    lines = [
        "# 高度场赋值",
        "",
        summary["decision"],
        "",
        "## 数量",
        "",
        f"- 赋值前: {summary['before']}",
        f"- 赋值后: {summary['after']}",
        f"- 删掉: 0（这一步不删柱）",
        f"- 高度单调: {summary['monotone']}",
        f"- 高度不单调: {summary['notMonotone']}",
        f"- 采样到网格的最大距离: {summary['maxGap']:.6g}",
        f"- 和整体平滑时那份检查高度的最大差: {summary['maxDiffFromSmoothCheck']:.6g}",
        "",
        "左缝还没有作为第 0 条列插进来。它的 scale 在排序那一步按缝的弧长参数写成 0 到 1。",
        "",
    ]
    if summary["notMonotone"]:
        lines.append("## 不单调的柱")
        lines.append("")
        for item in summary["notMonotoneColumns"]:
            lines.append(f"- sources {item['sources']}: {item['low']:.6f} -> {item['high']:.6f}")
        lines.append("")
    return "\n".join(lines)


def decision_text():
    return (
        "每个采样点的 scale 是封闭网格高度场在该点的值。"
        f"文件是 {HEIGHT_NAME}。"
        "这是未切开（封闭）网格上的 mean-value 调和高度，按切开网格 root_mesh 的顶点顺序存放，"
        "和收尾、跨桶连接用的是同一个文件。"
        "采样方法和收尾桥接相同：在 root_mesh 上用 SurfaceMesh.locate 找点所在的面，"
        "沿折线把上一面当作 near_face，避免左右缝重合时跳到另一侧，"
        "再用这个面的重心坐标插值顶点上的高度。"
        "几何不改。左缝第 0 列不在这一步；它的 scale 不是网格高度。"
    )


def run(source, out):
    fin = finish_module()
    _summary, columns = load_columns(source)
    verts, faces = fin.load_mesh(MESH_PATH)
    mesh = fin.SurfaceMesh(verts, faces, cell=2.0)
    field = read_scalars(HEIGHT_FIELD)
    if len(field) != len(verts):
        raise SystemExit(f"height field {len(field)} != mesh {len(verts)}")
    assigned, max_gap = assign_scales(mesh, field, columns)
    if max_gap > 1e-3:
        raise SystemExit(f"a smoothed sample is {max_gap} off the mesh")
    previous = [value for column in columns for value in column["h"]]
    current = [value for column in assigned for value in column["scale"]]
    if len(previous) != len(current):
        raise SystemExit("smooth check heights and new scales differ in length")
    max_diff = max(abs(a - b) for a, b in zip(previous, current))
    records = []
    for column in assigned:
        records.append(
            {
                "id": column["id"],
                "sources": column["sources"],
                "vertices": len(column["pts"]),
                "length": fin.arc_of(column["pts"])[-1],
                "scale": column["scale"],
                "scaleKind": "height-field-uncut",
                "heightField": HEIGHT_NAME,
                "monotone": column["monotone"],
                "low": column["low"],
                "high": column["high"],
                "gap": column["gap"],
            }
        )
    not_mono = [row for row in records if not row["monotone"]]
    payload = {
        "entry": "python3 scripts/assign-column-scale.py",
        "input": rel(source),
        "heightField": HEIGHT_NAME,
        "mesh": rel(MESH_PATH),
        "decision": decision_text(),
        "method": (
            "SurfaceMesh.locate with the previous sample's face as near_face, "
            "then barycentric interpolation of height_field_uncut.txt. "
            "Same sampler as the geodesic bridge in scripts/finish-connected-columns.py."
        ),
        "before": len(columns),
        "after": len(assigned),
        "deleted": 0,
        "monotone": len(records) - len(not_mono),
        "notMonotone": len(not_mono),
        "notMonotoneColumns": [{"sources": row["sources"], "low": row["low"], "high": row["high"]} for row in not_mono],
        "maxGap": max_gap,
        "maxDiffFromSmoothCheck": max_diff,
        "leftSeamScale": "not assigned here; column 0 uses seam arc length 0 to 1 at the order stage",
        "inputsRewritten": False,
    }
    payload["markdown"] = markdown(payload)
    out.mkdir(parents=True, exist_ok=True)
    header = [
        "# smoothed columns with scale = closed-mesh height field",
        f"# {HEIGHT_NAME}",
        "# barycentric sample on the face located along the polyline",
    ]
    stored = [{"id": col["id"], "sources": col["sources"], "pts": col["pts"], "h": col["scale"]} for col in assigned]
    write_obj(out / "chains.obj", stored, header)
    write_scalars(out / "chains_scale.txt", stored, "h")
    (out / "chains.json").write_text(json.dumps({"chains": records}, indent=2) + "\n")
    (out / "summary.json").write_text(json.dumps({k: v for k, v in payload.items() if k != "markdown"}, indent=2) + "\n")
    (out / "summary.md").write_text(payload["markdown"])
    if not_mono:
        raise SystemExit(f"{len(not_mono)} columns are not height-monotone after scale assignment")
    return payload


def run_self_test():
    fin = finish_module()
    pts, faces, heights = fin.grid_mesh(4, 4, 8.0, 8.0)
    mesh = fin.SurfaceMesh(pts, faces, cell=2.0)
    columns = [
        {"id": 0, "sources": [1], "pts": [(2.0, 0.0, 0.0), (2.0, 4.0, 0.0), (2.0, 8.0, 0.0)], "h": [0.0, 0.0, 0.0]}
    ]
    assigned, gap = assign_scales(mesh, heights, columns)
    assert gap < 1e-6
    assert assigned[0]["monotone"]
    assert abs(assigned[0]["scale"][0] - 0.0) < 1e-8
    assert abs(assigned[0]["scale"][1] - 0.5) < 1e-8
    assert abs(assigned[0]["scale"][-1] - 1.0) < 1e-8
    print("scale self-test ok")


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("--source", type=Path, default=SMOOTH_DIR)
    parser.add_argument("--out", type=Path, default=SCALE_DIR)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    run_self_test()
    if args.self_test:
        return 0
    watched = watch(
        [
            args.source / "chains.obj",
            args.source / "chains.json",
            args.source / "chains_height.txt",
            args.source / "summary.json",
            HEIGHT_FIELD,
            MESH_PATH,
        ]
    )
    payload = run(args.source, args.out)
    assert_unchanged(watched)
    print(
        f"scale {payload['before']} -> {payload['after']}  "
        f"monotone {payload['monotone']}  gap {payload['maxGap']:.3g}  "
        f"diff {payload['maxDiffFromSmoothCheck']:.3g}  field {payload['heightField']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
