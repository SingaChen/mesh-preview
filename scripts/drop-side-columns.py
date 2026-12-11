#!/usr/bin/env python3
"""Drop finished columns that stay against the left or right bank.

A column is removed when at least half of its own arc length is within
0.5*unitW of the left bank or of the right bank. unitW is 2, so the distance
is 1. This is the seam test in scripts/order-left-swallow.py
(leftFrac >= 0.5 or rightFrac >= 0.5). The left seam itself is not in this
set; it is inserted later as column 0 and is not eligible for this drop.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from column_bank import annotate, prepare_banks, swallow_module  # noqa: E402
from column_stage import (  # noqa: E402
    HEIGHT_FIELD,
    MESH_PATH,
    SCALE_DIR,
    SIDE_DIR,
    STRIPES,
    assert_unchanged,
    finish_module,
    load_columns,
    rel,
    watch,
    write_obj,
    write_scalars,
)


def markdown(summary):
    lines = [
        "# 删掉贴左右岸的柱",
        "",
        summary["decision"],
        "",
        "## 数量",
        "",
        f"- 删除前: {summary['before']}",
        f"- 删掉: {summary['dropped']}",
        f"- 留下: {summary['after']}",
        "",
        "## 删掉的柱",
        "",
    ]
    if not summary["droppedColumns"]:
        lines.append("没有。")
    for item in summary["droppedColumns"]:
        lines.append(
            f"- sources {item['sources']}: {item['reason']}，"
            f"贴左弧长 {item['leftFrac']:.4f}，贴右弧长 {item['rightFrac']:.4f}，"
            f"最近左 {item['dLeft']:.4f}，最近右 {item['dRight']:.4f}"
        )
    lines.append("")
    return "\n".join(lines)


def decision_text(limit, fraction):
    return (
        "跟 scripts/order-left-swallow.py 的去缝一样。"
        f"到左岸或右岸的测地距离小于 {limit:g}（0.5·unitW，unitW = 2）的弧长，"
        f"占到自身弧长的 {fraction:g} 或以上，整条删除。"
        "只蹭到端点、其余更远的柱留下。左缝还不是这些柱里的一条，所以不会在这里被删。"
        "距离是切开网格上的测地距离，开口附近从左岸跳到右岸的步已经去掉。"
    )


def run(source, out, log=print):
    fin = finish_module()
    _summary, columns = load_columns(source)
    prepared = prepare_banks()
    annotate(columns, prepared)
    kept = []
    dropped = []
    for column in columns:
        if column["seamDropped"]:
            dropped.append(column)
        else:
            kept.append(column)
    log(f"seam drop {len(dropped)} of {len(columns)}")
    dropped_rows = []
    for column in dropped:
        reason = {
            "left": "一半以上的弧长离左岸不到 0.5·unitW",
            "right": "一半以上的弧长离右岸不到 0.5·unitW",
            "left-and-right": "一半以上的弧长离左岸和右岸都不到 0.5·unitW",
        }[column["dropSide"]]
        dropped_rows.append(
            {
                "sources": column["sources"],
                "reason": reason,
                "side": column["dropSide"],
                "leftFrac": column["leftFrac"],
                "rightFrac": column["rightFrac"],
                "dLeft": column["dLeft"],
                "dRight": column["dRight"],
                "vertices": len(column["pts"]),
            }
        )
        log(
            " drop",
            column["sources"],
            column["dropSide"],
            "leftFrac",
            round(column["leftFrac"], 4),
            "rightFrac",
            round(column["rightFrac"], 4),
        )
    kept_rows = []
    stored = []
    for index, column in enumerate(kept):
        stored.append(
            {
                "id": index,
                "sources": column["sources"],
                "pts": column["pts"],
                "h": column["h"],
            }
        )
        kept_rows.append(
            {
                "id": index,
                "sources": column["sources"],
                "vertices": len(column["pts"]),
                "length": fin.arc_of(column["pts"])[-1],
                "scale": column["h"],
                "scaleKind": "height-field-uncut",
                "leftFrac": column["leftFrac"],
                "rightFrac": column["rightFrac"],
                "dLeft": column["dLeft"],
                "dRight": column["dRight"],
                "seamDropped": False,
            }
        )
    payload = {
        "entry": "python3 scripts/drop-side-columns.py",
        "input": rel(source),
        "decision": decision_text(prepared["seamLimit"], prepared["seamFraction"]),
        "unitW": 2.0,
        "seamProximity": prepared["seamLimit"],
        "seamArcFraction": prepared["seamFraction"],
        "predicate": "leftFrac >= 0.5 or rightFrac >= 0.5, geodesic distance along the column",
        "before": len(columns),
        "dropped": len(dropped),
        "after": len(kept),
        "droppedColumns": dropped_rows,
        "inputsRewritten": False,
    }
    payload["markdown"] = markdown(payload)
    out.mkdir(parents=True, exist_ok=True)
    write_obj(
        out / "chains.obj",
        stored,
        ["# columns kept after the left/right bank arc-length test", "# scale is the closed-mesh height field"],
    )
    write_scalars(out / "chains_scale.txt", stored, "h")
    write_obj(
        out / "removed.obj",
        [{"pts": column["pts"]} for column in dropped],
        ["# columns deleted because half or more of the arc length is within 0.5*unitW of a side bank"]
        + [f"# {row['reason']}: sources {' '.join(str(s) for s in row['sources'])}" for row in dropped_rows],
    )
    (out / "chains.json").write_text(json.dumps({"chains": kept_rows}, indent=2) + "\n")
    (out / "summary.json").write_text(json.dumps({k: v for k, v in payload.items() if k != "markdown"}, indent=2) + "\n")
    (out / "summary.md").write_text(payload["markdown"])
    return payload


def run_self_test():
    sw = swallow_module()
    straight = [(0.0, float(i), 0.0) for i in range(5)]
    near = [0.2, 0.2, 0.2, 0.2, 0.2]
    far = [2.0, 2.0, 2.0, 2.0, 2.0]
    touch = [0.2, 2.0, 2.0, 2.0, 2.0]
    assert sw.near_arc_fraction(straight, near, 1.0) == 1.0
    assert sw.near_arc_fraction(straight, far, 1.0) == 0.0
    # Only the first vertex is inside the limit, so the fraction stays under half.
    assert sw.near_arc_fraction(straight, touch, 1.0) < 0.5
    half = [0.2, 0.2, 0.2, 2.0, 2.0]
    # Three of five samples, but the arc crosses once: from the third to the fourth.
    fraction = sw.near_arc_fraction(straight, half, 1.0)
    assert fraction >= 0.5
    print("side-drop self-test ok")


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("--source", type=Path, default=SCALE_DIR)
    parser.add_argument("--out", type=Path, default=SIDE_DIR)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    run_self_test()
    if args.self_test:
        return 0
    watched = watch(
        [
            args.source / "chains.obj",
            args.source / "chains.json",
            args.source / "chains_scale.txt",
            args.source / "summary.json",
            HEIGHT_FIELD,
            MESH_PATH,
            STRIPES / "cut_iteration_0_seams.json",
            STRIPES / "cut_iteration_0_mesh.txt",
            STRIPES / "optimized_columns.json",
        ]
    )
    payload = run(args.source, args.out)
    assert_unchanged(watched)
    print(f"side drop {payload['before']} -> {payload['after']}  dropped {payload['dropped']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
