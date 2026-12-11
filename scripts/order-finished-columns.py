#!/usr/bin/env python3
"""Order the columns that survived the bank test, and insert the left seam.

Column 0 is the left seam. Its scale is the arc-length parameter along that
seam, 0 at the lower rim and 1 at the upper rim, not the mesh height. Every
other column keeps the closed-mesh height scale from the previous stage.

The remaining columns are numbered by the absolute-bandwidth swallow in
scripts/order-left-swallow.py. d∞ is the farthest sample's geodesic distance
to the part already numbered. T is the smallest d∞ still waiting. A batch is
every waiting column with d∞ <= T + 0.8*unitW. Inside the batch the order is
increasing d∞. Those samples then join the source.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from column_bank import annotate, order_kept, prepare_banks  # noqa: E402
from column_stage import (  # noqa: E402
    FINISH_DIR,
    HEIGHT_FIELD,
    MESH_PATH,
    ORDER_DIR,
    REJOIN_DIR,
    SCALE_DIR,
    SIDE_DIR,
    SMOOTH_DIR,
    STRIPES,
    UNIT_W,
    assert_unchanged,
    dist,
    finish_module,
    load_columns,
    rel,
    watch,
    write_obj,
    write_scalars,
)

BAND = 0.8


def seam_column(seams, fin):
    points = [tuple(point) for point in seams["left"]]
    lower = tuple(seams["lower"][0])
    upper = tuple(seams["upper"][0])
    if dist(points[0], lower) > 1e-3 or dist(points[-1], upper) > 1e-3:
        if dist(points[-1], lower) <= 1e-3 and dist(points[0], upper) <= 1e-3:
            points.reverse()
        else:
            raise SystemExit("left seam does not run from the lower rim to the upper rim")
    arc = fin.arc_of(points)
    total = arc[-1]
    if total <= 1e-8:
        raise SystemExit("left seam has no length")
    scale = [value / total for value in arc]
    scale[0] = 0.0
    scale[-1] = 1.0
    return {
        "id": 0,
        "sources": [],
        "pts": points,
        "h": scale,
        "scale": scale,
        "scaleKind": "seam-arc-parameter",
        "type": "LEFT",
        "indexColumn": 0,
    }


def read_summary(path):
    file = path / "summary.json"
    if not file.is_file():
        return {}
    return json.loads(file.read_text())


def markdown(summary):
    stages = summary["stages"]
    lines = [
        "# 收尾柱的排序",
        "",
        summary["decision"],
        "",
        "## 各步数量",
        "",
        f"- 收尾前: {stages['finish']['before']}",
        f"- 收尾接上: {stages['finish']['joins']}，拒绝 {stages['finish']['joinsRefused']}",
        f"- 接完: {stages['finish']['afterJoins']}",
        f"- 端点退让: {stages['finish']['endpointsRetreated']}",
        f"- 退让删: {stages['finish']['deletedRetreat']}",
        f"- 贴近删: {stages['finish']['deletedClose']}",
        f"- 收尾后: {stages['finish']['after']}",
        f"- 整体平滑后: {stages['smooth']['after']}（不删）",
        f"- 高度赋值后: {stages['scale']['after']}，单调 {stages['scale']['monotone']}",
        f"- 贴岸修剪前: {stages['side']['before']}",
        f"- 剪过但还有剩余: {stages['side'].get('trimmed')}",
        f"- 分成多段: {stages['side'].get('split')}",
        f"- 剪光: {stages['side'].get('consumed')}",
        f"- 修剪后的列: {stages['side']['after']}",
        f"- 再连接的可接来源: {stages['rejoin'].get('eligibleSources')}",
        f"- 再连接接上: {stages['rejoin'].get('joins')}，拒绝 {stages['rejoin'].get('joinsRefused')}",
        f"- 再连接之后: {stages['rejoin'].get('after')}",
        f"- 加上左缝第 0 条之后: {summary['after']}",
        "",
        "## 第 0 条",
        "",
        "左缝。scale 是沿缝弧长参数 0 到 1，低端在下缘，高端在上缘。不是网格高度。",
        "",
        "## 批次",
        "",
        f"- 轮数: {summary['steps']}",
        f"- 第一轮 T: {summary['rounds'][0]['T'] if summary['rounds'] else '—'}",
        f"- 第一轮条数: {summary['rounds'][0]['count'] if summary['rounds'] else 0}",
        "",
        "## 剪光的列",
        "",
    ]
    consumed = stages["side"].get("consumedColumns") or []
    if not consumed:
        lines.append("没有。")
    for item in consumed:
        lines.append(f"- sources {item['sources']}: 剪掉 {item.get('sides')}，弧长 {item.get('trimmedLength')}")
    lines.extend(["", "## 最早和最晚的柱", ""])
    for item in summary["early"] + summary["late"]:
        lines.append(
            f"- 序号 {item['indexColumn']}: sources {item['sources']}，d∞ {item.get('dInf')}"
        )
    lines.append("")
    return "\n".join(lines)


def decision_text():
    return (
        "左缝是第 0 条列。它的 scale 沿缝的弧长从 0 到 1，不是高度场。"
        "其余柱用 scripts/order-left-swallow.py 的绝对带宽吞噬："
        "从左岸顶点出发，d∞ 是柱上采样到当前已编号部分的最大测地距离，"
        "T 是还没编号的柱里最小的 d∞，d∞ 不超过 T+0.8·unitW 的归为同一批，"
        "批内按 d∞ 从小到大编号，然后这些采样并入已编号部分。"
        "unitW = 2。开口附近左右岸之间的捷径已经去掉，所以不会从左缝直接跳到右缝。"
    )


def run(source, out):
    fin = finish_module()
    _summary, columns = load_columns(source)
    prepared = prepare_banks()
    annotate(columns, prepared)
    # A piece the second join did not bridge still has to stay outside
    # 0.5*unitW. The geodesic bridge is allowed to cross the band the trim
    # removed; that is the same bridge the first finish draws.
    buried = [
        column["sources"]
        for column in columns
        if min(column["dLeft"], column["dRight"]) < 1.0 and not (column.get("meta") or {}).get("rejoined")
    ]
    if buried:
        raise SystemExit(f"unjoined column is still within 0.5*unitW of a bank: {buried[:8]}")
    ordered, rounds = order_kept(columns, prepared)
    if len(ordered) != len(columns):
        raise SystemExit(f"ordered {len(ordered)} of {len(columns)}")
    for rnd in rounds:
        limit = rnd["T"] + BAND * UNIT_W
        batch = [column for column in ordered if rnd["indexFrom"] <= column["indexColumn"] <= rnd["indexTo"]]
        if not batch:
            raise SystemExit(f"empty batch {rnd}")
        if any(column["dInf"] > limit + 1e-5 for column in batch):
            raise SystemExit(f"batch exceeds T+0.8*unitW: {rnd}")
        infs = [column["dInf"] for column in batch]
        if infs != sorted(infs):
            raise SystemExit(f"batch is not ordered by d∞: {rnd}")
    for column in ordered:
        column["indexColumn"] += 1
    for rnd in rounds:
        rnd["indexFrom"] += 1
        rnd["indexTo"] += 1
    seam = seam_column(prepared["seams"], fin)
    stored = [seam]
    brief = [
        {
            "indexColumn": 0,
            "type": "LEFT",
            "sources": [],
            "vertices": len(seam["pts"]),
            "scaleKind": "seam-arc-parameter",
            "scale": seam["scale"],
        }
    ]
    for column in ordered:
        stored.append(
            {
                "id": column["indexColumn"],
                "sources": column["sources"],
                "pts": column["pts"],
                "h": column["h"],
            }
        )
        brief.append(
            {
                "indexColumn": column["indexColumn"],
                "type": "COLUMN",
                "sources": column["sources"],
                "piece": column.get("meta", {}).get("piece"),
                "pieceCount": column.get("meta", {}).get("pieceCount"),
                "vertices": len(column["pts"]),
                "scaleKind": "height-field-uncut",
                "scale": list(column["h"]),
                "dInf": column["dInf"],
                "leftFrac": column["leftFrac"],
                "rightFrac": column["rightFrac"],
                "dLeft": column["dLeft"],
                "dRight": column["dRight"],
            }
        )
    if [row["indexColumn"] for row in brief] != list(range(len(brief))):
        raise SystemExit("column indices are not 0..n-1")
    if brief[0]["scale"][0] != 0.0 or brief[0]["scale"][-1] != 1.0:
        raise SystemExit("column 0 scale is not the seam parameter")
    finish = read_summary(FINISH_DIR)
    smooth = read_summary(SMOOTH_DIR)
    scale = read_summary(SCALE_DIR)
    side = read_summary(SIDE_DIR)
    rejoin = read_summary(REJOIN_DIR)
    stages = {
        "finish": {
            "before": finish.get("before"),
            "joins": finish.get("joins"),
            "joinsRefused": finish.get("joinsRefused"),
            "afterJoins": finish.get("afterJoins"),
            "endpointsRetreated": finish.get("endpointsRetreated"),
            "deletedRetreat": finish.get("deletedRetreat"),
            "deletedClose": finish.get("deletedClose"),
            "after": finish.get("after"),
            "newJoins": finish.get("newJoins"),
            "joinPairs": [
                {"from": pair.get("from"), "to": pair.get("to"), "distance": pair.get("distance")}
                for pair in finish.get("joinPairs") or []
            ],
        },
        "smooth": {
            "before": smooth.get("before"),
            "after": smooth.get("after"),
            "deleted": 0,
            "columnsBackedOff": smooth.get("columnsBackedOff"),
            "monotoneBefore": smooth.get("monotoneBefore"),
            "monotoneAfter": smooth.get("monotoneAfter"),
            "moveMedian": smooth.get("moveMedian"),
            "moveMax": smooth.get("moveMax"),
        },
        "scale": {
            "before": scale.get("before"),
            "after": scale.get("after"),
            "deleted": 0,
            "monotone": scale.get("monotone"),
            "heightField": scale.get("heightField"),
            "maxGap": scale.get("maxGap"),
        },
        "side": {
            "before": side.get("before"),
            "after": side.get("after"),
            "untouched": side.get("untouched"),
            "trimmed": side.get("trimmed"),
            "split": side.get("split"),
            "consumed": side.get("consumed"),
            "limit": side.get("limit"),
            "trimmedColumns": side.get("trimmedColumns") or [],
            "consumedColumns": side.get("consumedColumns") or [],
        },
        "rejoin": {
            "before": rejoin.get("before"),
            "after": rejoin.get("after"),
            "joins": rejoin.get("joins"),
            "joinsRefused": rejoin.get("joinsRefused"),
            "joinTolerance": rejoin.get("joinTolerance"),
            "eligibleSources": rejoin.get("eligibleSources") or [],
            "eligiblePieces": rejoin.get("eligiblePieces"),
            "untouched": rejoin.get("untouched"),
            "untouchedUnchanged": rejoin.get("untouchedUnchanged"),
            "bridgesWithinTrim": rejoin.get("bridgesWithinTrim"),
            "joinRows": [
                {
                    "from": row.get("from"),
                    "to": row.get("to"),
                    "fromPiece": row.get("fromPiece"),
                    "toPiece": row.get("toPiece"),
                    "distance": row.get("distance"),
                    "sameColumn": row.get("sameColumn"),
                    "adjacentFragments": row.get("adjacentFragments"),
                    "passesWithinTrim": row.get("passesWithinTrim"),
                    "minClearance": row.get("minClearance"),
                }
                for row in rejoin.get("joinRows") or []
            ],
        },
    }
    early = [
        {"indexColumn": row["indexColumn"], "sources": row["sources"], "dInf": row.get("dInf")}
        for row in brief[:6]
    ]
    late = [
        {"indexColumn": row["indexColumn"], "sources": row["sources"], "dInf": row.get("dInf")}
        for row in brief[-4:]
    ]
    payload = {
        "entry": "python3 scripts/order-finished-columns.py",
        "input": rel(source),
        "sheet": "bunny-column-finish-order",
        "decision": decision_text(),
        "unitW": UNIT_W,
        "bandwidthScale": BAND,
        "column0": {
            "indexColumn": 0,
            "type": "LEFT",
            "role": "left-seam",
            "scaleKind": "seam-arc-parameter",
            "nVerts": len(seam["pts"]),
        },
        "before": len(columns),
        "ordered": len(ordered),
        "after": len(stored),
        "steps": len(rounds),
        "rounds": rounds,
        "stages": stages,
        "early": early,
        "late": late,
        "inputsRewritten": False,
    }
    payload["markdown"] = markdown(payload)
    out.mkdir(parents=True, exist_ok=True)
    header = [
        "# ordered columns. column 0 is the left seam and is not the seam overlay",
        "# later columns are the bank-filtered finished columns, low index to high",
    ]
    write_obj(out / "columns.obj", stored, header)
    write_scalars(out / "columns_scale.txt", stored, "h")
    preview = []
    for row, column in zip(brief, stored):
        preview.append(
            {
                "indexColumn": row["indexColumn"],
                "type": row["type"],
                "sources": row["sources"],
                "vertices": row["vertices"],
                "scaleKind": row["scaleKind"],
                "dInf": row.get("dInf"),
            }
        )
    (out / "columns.json").write_text(json.dumps({"columns": brief}, indent=2) + "\n")
    focus = trimmed_focus(116) or source_focus(stored, 116)
    (out / "preview.json").write_text(
        json.dumps(
            {
                "sheet": payload["sheet"],
                "count": len(preview),
                "column0": payload["column0"],
                "source116": focus,
                "columns": preview,
            },
            indent=2,
        )
        + "\n"
    )
    (out / "summary.json").write_text(json.dumps({k: v for k, v in payload.items() if k != "markdown"}, indent=2) + "\n")
    (out / "summary.md").write_text(payload["markdown"])
    return payload


def source_focus(columns, source, margin=1.4):
    points = [point for column in columns if source in (column.get("sources") or []) for point in column["pts"]]
    if not points:
        return None
    center = tuple(sum(point[axis] for point in points) / len(points) for axis in range(3))
    span = max(max(point[axis] for point in points) - min(point[axis] for point in points) for axis in range(3))
    return {"source": source, "point": list(center), "distance": max(14.0, span * margin)}


def trimmed_focus(source):
    """Frame the removed gaps of one source, so a close-up shows the rejoined pieces."""
    path = SIDE_DIR / "trimmed.obj"
    if not path.is_file():
        return None
    text = path.read_text()
    labels = []
    for line in text.splitlines():
        if not line.startswith("# sources "):
            continue
        body = line[len("# sources ") :].split(":", 1)[0].strip()
        labels.append([int(part) for part in body.split() if part])
    polys, _runs = finish_module().parse_polylines(text)
    if len(polys) != len(labels):
        return None
    points = []
    for label, poly in zip(labels, polys):
        if source in label:
            points.extend(tuple(point) for point in poly)
    if not points:
        return None
    center = [sum(point[axis] for point in points) / len(points) for axis in range(3)]
    span = max(max(point[axis] for point in points) - min(point[axis] for point in points) for axis in range(3))
    return {"source": source, "point": center, "distance": max(16.0, min(22.0, span * 0.75))}


def run_self_test():
    fin = finish_module()
    seams = {
        "left": [[0.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 3.0, 0.0]],
        "lower": [[0.0, 0.0, 0.0], [1.0, 0.0, 0.0]],
        "upper": [[0.0, 3.0, 0.0], [1.0, 3.0, 0.0]],
    }
    column = seam_column(seams, fin)
    assert column["scale"][0] == 0.0 and column["scale"][-1] == 1.0
    assert abs(column["scale"][1] - 1.0 / 3.0) < 1e-9
    assert column["indexColumn"] == 0 and column["type"] == "LEFT"
    flipped = {
        "left": list(reversed(seams["left"])),
        "lower": seams["lower"],
        "upper": seams["upper"],
    }
    again = seam_column(flipped, fin)
    assert again["scale"][0] == 0.0 and again["pts"][0] == (0.0, 0.0, 0.0)
    focus = trimmed_focus(116)
    assert focus and focus["source"] == 116 and 16.0 <= focus["distance"] <= 22.0, focus
    assert len(focus["point"]) == 3
    print("order self-test ok")


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("--source", type=Path, default=REJOIN_DIR)
    parser.add_argument("--out", type=Path, default=ORDER_DIR)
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
            FINISH_DIR / "summary.json",
            SMOOTH_DIR / "summary.json",
            SCALE_DIR / "summary.json",
            SIDE_DIR / "summary.json",
            REJOIN_DIR / "summary.json",
        ]
    )
    payload = run(args.source, args.out)
    assert_unchanged(watched)
    print(
        f"order {payload['before']} columns + left seam -> {payload['after']}  "
        f"steps {payload['steps']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
