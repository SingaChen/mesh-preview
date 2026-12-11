#!/usr/bin/env python3
"""Join trimmed column pieces again after the side-bank trim.

Only pieces that the side trim actually cut are eligible. An eligible high
end may meet an eligible low start. Untouched columns are copied through
and are not candidates, so a trimmed piece cannot join one of them.

The surface distance has to be strictly under 2*unitH. unitH is 2, so the
limit is 4. Mutual nearest is computed only inside the eligible pool.
The bridge is the same geodesic bridge as the first finish. Samples stay
on the bank reached by walking from the interior of their own piece.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from column_bank import prepare_banks  # noqa: E402
from column_stage import (  # noqa: E402
    HEIGHT_FIELD,
    MESH_PATH,
    REJOIN_DIR,
    SIDE_DIR,
    STRIPES,
    UNIT_H,
    assert_unchanged,
    dist,
    finish_module,
    load_columns,
    read_scalars,
    rel,
    watch,
    write_obj,
    write_scalars,
)

JOIN_FACTOR = 2.0
JOIN_LIMIT = JOIN_FACTOR * UNIT_H
TRIM_LIMIT = 0.8 * 2.0
REPORT_CAP = 40.0


def source_key(column):
    return tuple(column.get("sources") or [])


def piece_index(column):
    meta = column.get("meta") or {}
    if "piece" in meta and meta["piece"] is not None:
        return int(meta["piece"])
    return 0


def piece_count(column):
    meta = column.get("meta") or {}
    if meta.get("pieceCount"):
        return int(meta["pieceCount"])
    return 1


def trimmed_keys(summary):
    return {tuple(row["sources"]) for row in summary.get("trimmedColumns") or []}


def same_sequence(left, right):
    if len(left) != len(right):
        return False
    for a, b in zip(left, right):
        if isinstance(a, tuple):
            if dist(a, b) > 0.0:
                return False
        elif a != b:
            return False
    return True


def extend_sources(acc, extra):
    extra = list(extra)
    if extra and len(extra) <= len(acc) and acc[-len(extra) :] == extra:
        return acc
    return acc + extra


def lerp(a, b, t):
    return tuple(a[k] + (b[k] - a[k]) * t for k in range(3))


def samples_along(points, step):
    if not points:
        return []
    out = [points[0]]
    for left, right in zip(points, points[1:]):
        span = dist(left, right)
        if span <= 1e-8:
            continue
        traveled = step
        while traveled < span - 1e-8:
            out.append(lerp(left, right, traveled / span))
            traveled += step
        if dist(out[-1], right) > 1e-8:
            out.append(right)
    return out


def surface_between(mesh, origin, target, cap):
    """Geodesic from origin to target, searched out to `cap`.

    A result within 1e-4 of the cap was not reached: the distance is at least
    the cap. Surface distance is never shorter than the chord, so a chord
    already past the cap is reported the same way.
    """
    fin = finish_module()
    chord = dist(origin.point, target.point)
    if chord >= cap:
        return {"distance": cap, "reached": False, "chord": chord, "path": [origin.point, target.point]}
    field = fin.GeodesicField(mesh, origin, cap)
    distance = field.distance_to_location(target)
    reached = distance < cap - 1e-4
    path = field.path_to_location(target) if reached else [origin.point, target.point]
    return {"distance": distance, "reached": reached, "chord": chord, "path": path}


def bridge_clearance(mesh, prepared, path, face):
    """Minimum bank clearance of the bridge interior, and of the two tips."""
    if prepared is None or len(path) < 2:
        return None
    samples = samples_along(path, 0.15)
    if len(samples) == 2 and dist(samples[0], samples[1]) > 1e-6:
        samples = [samples[0], lerp(samples[0], samples[1], 0.5), samples[1]]
    sw = prepared["sw"]
    hint = face
    located = []
    for point in samples:
        loc = mesh.locate(point, near_face=hint)
        hint = loc.face
        left = sw.point_distance(loc.point, loc.face, prepared["field"], prepared["nodes"], prepared["face_nodes"])
        right = sw.point_distance(loc.point, loc.face, prepared["right_field"], prepared["nodes"], prepared["face_nodes"])
        located.append(min(left, right))
    interior = located[1:-1] if len(located) > 2 else located
    minimum = min(interior) if interior else min(located)
    return {
        "minClearance": minimum,
        "endpointClearance": [located[0], located[-1]],
        "passesWithinTrim": minimum < TRIM_LIMIT,
        "samples": len(located),
    }


def fragment_groups(eligible):
    groups = {}
    for column in eligible:
        groups.setdefault(source_key(column), []).append(column)
    pairs = []
    for key, pieces in groups.items():
        pieces.sort(key=lambda column: (piece_index(column), column["id"]))
        for lower, upper in zip(pieces, pieces[1:]):
            if piece_index(upper) != piece_index(lower) + 1:
                continue
            pairs.append((key, lower, upper))
    return pairs


def describe_hit(hit):
    if hit is None:
        return None
    gap, other_id, other = hit
    return {
        "id": other_id,
        "sources": list(other["sources"]),
        "piece": piece_index(other),
        "distance": gap,
    }


def apart_reason(distance, reached, lower, upper, nearest_start, nearest_end, refused_by_id):
    if not reached or distance >= JOIN_LIMIT:
        shown = distance if reached else None
        if shown is None:
            return f"表面距离至少 {REPORT_CAP:g}，不小于 2·unitH = {JOIN_LIMIT:g}"
        return f"表面距离 {shown:.4f}，不小于 2·unitH = {JOIN_LIMIT:g}"
    if lower.get("endOnTop"):
        return "高端在顶缘上，不参与连接"
    if upper.get("startOnBottom"):
        return "低端在底缘上，不参与连接"
    refused = refused_by_id.get((lower["id"], upper["id"]))
    if refused is not None:
        return refused
    forward = nearest_start.get(lower["id"])
    backward = nearest_end.get(upper["id"])
    forward_id = None if forward is None else forward[1]
    backward_id = None if backward is None else backward[1]
    if forward_id != upper["id"] or backward_id != lower["id"]:
        parts = []
        if forward_id != upper["id"]:
            who = describe_hit(forward)
            if who is None:
                parts.append("高端在可接的低端里没有近于 4 的对象")
            else:
                parts.append(
                    f"高端最近的是 sources {who['sources']} 段 {who['piece']}，表面距离 {who['distance']:.4f}"
                )
        if backward_id != lower["id"]:
            who = describe_hit(backward)
            if who is None:
                parts.append("低端在可接的高端里没有近于 4 的对象")
            else:
                parts.append(
                    f"低端最近的是 sources {who['sources']} 段 {who['piece']}，表面距离 {who['distance']:.4f}"
                )
        return "不是互为最近：" + "；".join(parts)
    return "没有接上"


def rejoin_columns(mesh, heights, rims, columns, keys, banks=None, log=print):
    fin = finish_module()
    eligible = []
    untouched = []
    for column in columns:
        column["pts"] = [tuple(point) for point in column["pts"]]
        column["h"] = list(column["h"])
        if source_key(column) in keys:
            if column["h"][-1] + 1e-9 < column["h"][0]:
                raise SystemExit(f"trimmed piece {column['sources']} piece {piece_index(column)} is not stored low to high")
            eligible.append(column)
        else:
            untouched.append(column)
    embed_stats = fin.embed(mesh, columns, rims)
    log(f"embedded {len(columns)} pieces, eligible {len(eligible)}, untouched {len(untouched)}")
    nearest_start, nearest_end = fin.open_end_nearest(mesh, eligible, JOIN_LIMIT)
    accepted, refused = fin.finishing_joins(mesh, heights, eligible, JOIN_LIMIT)
    merged, dropped = fin.merge_joins(eligible, accepted)
    refused.extend(dropped)
    dropped_ids = {(item["fromId"], item["toId"]) for item in dropped}
    surviving = [pair for pair in accepted if (pair["fromId"], pair["toId"]) not in dropped_ids]
    by_id = {column["id"]: column for column in eligible}
    nxt = {pair["fromId"]: pair for pair in surviving}
    prv = {pair["toId"]: pair["fromId"] for pair in surviving}
    members = {}
    for column in eligible:
        if column["id"] in prv:
            continue
        chain = [column]
        node = column["id"]
        while node in nxt:
            node = nxt[node]["toId"]
            chain.append(by_id[node])
        members[column["id"]] = chain
    if len(merged) != len(members):
        raise SystemExit(f"merged {len(merged)} chains from {len(members)} starts")
    merged_by_start = {}
    for column in eligible:
        if column["id"] in prv:
            continue
        merged_by_start[column["id"]] = merged.pop(0)
    if merged:
        raise SystemExit("merge order did not match the surviving chains")

    refused_by_id = {}
    for item in refused:
        if "fromId" in item and "toId" in item:
            refused_by_id[(item["fromId"], item["toId"])] = item.get("reason") or "refused"

    fragment_rows = []
    for key, lower, upper in fragment_groups(eligible):
        measured = surface_between(mesh, lower["locs"][-1], upper["locs"][0], REPORT_CAP)
        link = nxt.get(lower["id"])
        joined = link is not None and link["toId"] == upper["id"]
        reason = "接上" if joined else apart_reason(
            measured["distance"],
            measured["reached"],
            lower,
            upper,
            nearest_start,
            nearest_end,
            refused_by_id,
        )
        fragment_rows.append(
            {
                "sources": list(key),
                "fromPiece": piece_index(lower),
                "toPiece": piece_index(upper),
                "fromId": lower["id"],
                "toId": upper["id"],
                "distance": measured["distance"] if measured["reached"] else None,
                "distanceAtLeast": None if measured["reached"] else REPORT_CAP,
                "chord": measured["chord"],
                "fromFace": lower["locs"][-1].face,
                "toFace": upper["locs"][0].face,
                "joined": joined,
                "reason": reason,
            }
        )
        log(
            " fragment",
            list(key),
            piece_index(lower),
            "->",
            piece_index(upper),
            "distance",
            None if not measured["reached"] else round(measured["distance"], 4),
            "joined" if joined else reason,
        )

    join_rows = []
    for pair in surviving:
        left = by_id[pair["fromId"]]
        right = by_id[pair["toId"]]
        path = [left["pts"][-1], *pair["bridge"], right["pts"][0]]
        clearance = bridge_clearance(mesh, banks, path, left["locs"][-1].face)
        same = source_key(left) == source_key(right)
        adjacent = same and piece_index(right) == piece_index(left) + 1
        row = {
            "from": list(left["sources"]),
            "to": list(right["sources"]),
            "fromPiece": piece_index(left),
            "toPiece": piece_index(right),
            "fromId": left["id"],
            "toId": right["id"],
            "distance": pair["distance"],
            "chord": pair["chord"],
            "bridgePoints": pair["bridgePoints"],
            "sameColumn": same,
            "adjacentFragments": adjacent,
            "height": pair["height"],
        }
        if clearance is not None:
            row["minClearance"] = clearance["minClearance"]
            row["endpointClearance"] = clearance["endpointClearance"]
            row["passesWithinTrim"] = clearance["passesWithinTrim"]
        join_rows.append(row)
        log(
            " join",
            row["from"],
            "piece",
            row["fromPiece"],
            "->",
            row["to"],
            "piece",
            row["toPiece"],
            round(row["distance"], 4),
            "same" if same else "other",
            "within" if row.get("passesWithinTrim") else "outside",
        )

    stored = []
    for column in columns:
        if source_key(column) not in keys:
            stored.append(
                {
                    "id": len(stored),
                    "sources": list(column["sources"]),
                    "pts": list(column["pts"]),
                    "h": list(column["h"]),
                    "piece": piece_index(column),
                    "pieceCount": piece_count(column),
                    "rejoined": False,
                    "eligible": False,
                    "unchanged": True,
                    "fragments": [
                        {
                            "sources": list(column["sources"]),
                            "piece": piece_index(column),
                            "pieceCount": piece_count(column),
                        }
                    ],
                }
            )
            continue
        if column["id"] in prv:
            continue
        geometry = merged_by_start[column["id"]]
        chain = members[column["id"]]
        sources = []
        fragments = []
        for part in chain:
            sources = extend_sources(sources, part["sources"])
            fragments.append(
                {
                    "sources": list(part["sources"]),
                    "piece": piece_index(part),
                    "pieceCount": piece_count(part),
                }
            )
        rejoined = len(chain) > 1
        if not rejoined:
            if not same_sequence(geometry["pts"], chain[0]["pts"]) or not same_sequence(geometry["h"], chain[0]["h"]):
                raise SystemExit(f"unjoined piece {chain[0]['sources']} changed")
        if not fin.monotone(geometry["h"]):
            raise SystemExit(f"rejoined column {sources} is not monotone")
        stored.append(
            {
                "id": len(stored),
                "sources": sources,
                "pts": geometry["pts"],
                "h": geometry["h"],
                "piece": fragments[0]["piece"],
                "pieceCount": len(fragments),
                "rejoined": rejoined,
                "eligible": True,
                "unchanged": not rejoined,
                "fragments": fragments,
            }
        )

    untouched_ok = True
    produced = {(source_key(column), piece_index(column)): column for column in stored if not column["rejoined"]}
    for column in untouched:
        found = produced.get((source_key(column), piece_index(column)))
        if found is None or not same_sequence(found["pts"], column["pts"]) or not same_sequence(found["h"], column["h"]):
            untouched_ok = False
            break
    if not untouched_ok:
        raise SystemExit("an untouched column was joined or moved")
    return {
        "before": len(columns),
        "after": len(stored),
        "eligiblePieces": len(eligible),
        "untouched": len(untouched),
        "untouchedUnchanged": untouched_ok,
        "joins": len(join_rows),
        "joinsRefused": len(refused),
        "stored": stored,
        "joinRows": join_rows,
        "refused": [{k: v for k, v in item.items() if k not in ("bridge", "bridgeH")} for item in refused],
        "fragmentPairs": fragment_rows,
        "embed": embed_stats,
        "bridgesWithinTrim": sum(1 for row in join_rows if row.get("passesWithinTrim")),
    }


def decision_text():
    return (
        "贴左右岸剪完之后，只在被剪过的列上再做一次首尾连接。"
        "没被剪的列不参与，几何保持剪完时的样子。"
        "一段被剪列只能接到另一段被剪列，不能接到没被剪的列。"
        "高端接低端。互为最近只在这些可接的端点里计算。"
        f"表面距离是切开网格上的测地线，必须严格小于 {JOIN_LIMIT:g}，也就是 2·unitH，unitH = {UNIT_H:g}。"
        "缝上的点留在这一段自己的岸上，不另加跨缝规则；跨缝的表面距离本身就会远大于 4。"
        "桥是收尾连接原来用的测地线桥，不把剪掉的采样点放回去。"
        "底缘上的起点和顶缘上的终点不参与。接完的未切开高度要保持单调，突出度 0.02。"
    )


def markdown(summary):
    lines = [
        "# 剪完之后再连接被剪的列",
        "",
        summary["decision"],
        "",
        "## 数量",
        "",
        f"- 剪完的段: {summary['before']}",
        f"- 可接的来源: {summary['eligibleSources']}",
        f"- 可接的段: {summary['eligiblePieces']}",
        f"- 没被剪、原样留下: {summary['untouched']}",
        f"- 接上: {summary['joins']}",
        f"- 拒绝: {summary['joinsRefused']}",
        f"- 再连接之后: {summary['after']}",
        f"- 桥经过 0.8·unitW 以内: {summary['bridgesWithinTrim']}",
        "",
        "## 接上的",
        "",
    ]
    if not summary["joinRows"]:
        lines.append("没有。")
    for item in summary["joinRows"]:
        kind = "同一条被剪列的相邻段" if item["adjacentFragments"] else ("同一来源" if item["sameColumn"] else "不同的被剪列")
        clearance = item.get("minClearance")
        clearance_text = "—" if clearance is None else f"{clearance:.4f}"
        lines.append(
            f"- sources {item['from']} 段 {item['fromPiece']} → sources {item['to']} 段 {item['toPiece']}: "
            f"表面距离 {item['distance']:.4f}，{kind}，桥到左右缝的最近距离 {clearance_text}"
        )
    lines.extend(["", "## 同一条被剪列上、隔着剪口的相邻段", ""])
    if not summary["fragmentPairs"]:
        lines.append("没有分成多段的被剪列。")
    for item in summary["fragmentPairs"]:
        if item["distance"] is None:
            distance = f"至少 {item['distanceAtLeast']:g}"
        else:
            distance = f"{item['distance']:.4f}"
        lines.append(
            f"- sources {item['sources']} 段 {item['fromPiece']} → 段 {item['toPiece']}: "
            f"表面距离 {distance}，{item['reason']}"
        )
    lines.append("")
    return "\n".join(lines)


def run(source, out, log=print):
    fin = finish_module()
    side = json.loads((source / "summary.json").read_text())
    _summary, columns = load_columns(source)
    keys = trimmed_keys(side)
    prepared = prepare_banks()
    mesh = fin.SurfaceMesh(prepared["verts"], prepared["faces"], cell=2.0)
    heights = read_scalars(HEIGHT_FIELD)
    if len(heights) != len(prepared["verts"]):
        raise SystemExit(f"uncut height has {len(heights)} values for {len(prepared['verts'])} vertices")
    rims = fin.boundary_rims(mesh, heights)
    result = rejoin_columns(mesh, heights, rims, columns, keys, prepared, log)
    eligible_sources = [list(key) for key in sorted(keys, key=lambda item: item[0] if item else -1)]
    payload = {
        "entry": "python3 scripts/rejoin-trimmed-columns.py",
        "input": rel(source),
        "heightField": rel(HEIGHT_FIELD),
        "mesh": rel(MESH_PATH),
        "decision": decision_text(),
        "unitH": UNIT_H,
        "joinFactor": JOIN_FACTOR,
        "joinTolerance": JOIN_LIMIT,
        "joinToleranceExpression": "2 * unitH",
        "pool": "pieces whose sources are in column-side-drop trimmedColumns; untouched columns are not candidates",
        "before": result["before"],
        "after": result["after"],
        "eligibleSources": eligible_sources,
        "eligiblePieces": result["eligiblePieces"],
        "untouched": result["untouched"],
        "untouchedUnchanged": result["untouchedUnchanged"],
        "joins": result["joins"],
        "joinsRefused": result["joinsRefused"],
        "bridgesWithinTrim": result["bridgesWithinTrim"],
        "trimLimit": TRIM_LIMIT,
        "joinRows": result["joinRows"],
        "refused": result["refused"],
        "fragmentPairs": result["fragmentPairs"],
        "embed": {k: result["embed"][k] for k in ("maxGap", "segments", "chopLimit")},
        "inputsRewritten": False,
    }
    payload["markdown"] = markdown(payload)
    out.mkdir(parents=True, exist_ok=True)
    write_obj(
        out / "chains.obj",
        result["stored"],
        [
            "# trimmed pieces joined again when the surface distance is under 2*unitH",
            "# untouched columns are copied and are not join candidates",
            "# bridges are the geodesic samples used by the first finish",
        ],
    )
    write_scalars(out / "chains_scale.txt", result["stored"], "h")
    records = []
    for index, column in enumerate(result["stored"]):
        records.append(
            {
                "id": index,
                "sources": column["sources"],
                "piece": column["piece"],
                "pieceCount": column["pieceCount"],
                "rejoined": column["rejoined"],
                "eligible": column["eligible"],
                "unchanged": column["unchanged"],
                "fragments": column["fragments"],
                "vertices": len(column["pts"]),
                "length": fin.arc_of(column["pts"])[-1],
                "scale": column["h"],
                "scaleKind": "height-field-uncut",
            }
        )
    (out / "chains.json").write_text(json.dumps({"chains": records}, indent=2) + "\n")
    (out / "summary.json").write_text(json.dumps({k: v for k, v in payload.items() if k != "markdown"}, indent=2) + "\n")
    (out / "summary.md").write_text(payload["markdown"])
    return payload


def run_self_test():
    fin = finish_module()
    pts, faces, heights = fin.grid_mesh(8, 8, 16.0, 16.0)
    mesh = fin.SurfaceMesh(pts, faces, cell=2.0)
    rims = fin.boundary_rims(mesh, heights)

    def piece(pid, sources, index, count, points):
        return {
            "id": pid,
            "sources": list(sources),
            "pts": [tuple(point) for point in points],
            "h": [point[1] / 16.0 for point in points],
            "meta": {"piece": index, "pieceCount": count, "sources": list(sources)},
        }

    # 3.5 is under 4 and not under 3. An untouched start sits closer, at 1.0,
    # off to the side so it does not also become the neighbor of the upper piece.
    columns = [
        piece(0, [7], 0, 2, [(1.0, 2.0, 0.0), (1.0, 4.0, 0.0)]),
        piece(1, [7], 1, 2, [(1.0, 7.5, 0.0), (1.0, 10.0, 0.0)]),
        piece(2, [1], 0, 1, [(1.0, 5.0, 0.0), (4.0, 5.0, 0.0)]),
    ]
    eligible_only = [{**column, "pts": list(column["pts"]), "h": list(column["h"])} for column in columns[:2]]
    fin.embed(mesh, eligible_only, rims)
    wide, _refused = fin.finishing_joins(mesh, heights, eligible_only, JOIN_LIMIT)
    assert len(wide) == 1 and wide[0]["fromId"] == 0 and wide[0]["toId"] == 1, wide
    narrow, _refused = fin.finishing_joins(mesh, heights, eligible_only, 3.0)
    assert narrow == [], narrow
    everyone = [{**column, "pts": list(column["pts"]), "h": list(column["h"])} for column in columns]
    fin.embed(mesh, everyone, rims)
    stolen, _refused = fin.finishing_joins(mesh, heights, everyone, JOIN_LIMIT)
    assert len(stolen) == 1 and stolen[0]["toId"] == 2, stolen

    result = rejoin_columns(mesh, heights, rims, columns, {(7,)}, banks=None, log=lambda *_a, **_k: None)
    assert result["joins"] == 1, result["joinRows"]
    assert result["joinRows"][0]["adjacentFragments"] is True
    assert result["untouched"] == 1 and result["untouchedUnchanged"] is True
    assert result["after"] == 2
    pair = result["fragmentPairs"][0]
    assert pair["joined"] is True and abs(pair["distance"] - 3.5) < 1e-3, pair
    untouched = next(column for column in result["stored"] if column["sources"] == [1])
    assert same_sequence(untouched["pts"], columns[2]["pts"])
    assert same_sequence(untouched["h"], columns[2]["h"])

    exact = [
        piece(0, [7], 0, 1, [(3.0, 2.0, 0.0), (3.0, 4.0, 0.0)]),
        piece(1, [8], 0, 1, [(3.0, 8.0, 0.0), (3.0, 10.0, 0.0)]),
    ]
    on_limit = rejoin_columns(mesh, heights, rims, exact, {(7,), (8,)}, banks=None, log=lambda *_a, **_k: None)
    assert on_limit["joins"] == 0, on_limit["joinRows"]

    other_sources = [
        piece(0, [7], 0, 1, [(5.0, 2.0, 0.0), (5.0, 4.0, 0.0)]),
        piece(1, [8], 0, 1, [(5.0, 6.0, 0.0), (5.0, 8.0, 0.0)]),
    ]
    other = rejoin_columns(mesh, heights, rims, other_sources, {(7,), (8,)}, banks=None, log=lambda *_a, **_k: None)
    assert other["joins"] == 1, other["joinRows"]
    assert other["joinRows"][0]["from"] == [7] and other["joinRows"][0]["to"] == [8]
    assert other["joinRows"][0]["sameColumn"] is False
    assert abs(other["joinRows"][0]["distance"] - 2.0) < 1e-3
    print("rejoin self-test ok")


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("--source", type=Path, default=SIDE_DIR)
    parser.add_argument("--out", type=Path, default=REJOIN_DIR)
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
    print(
        f"rejoin {payload['before']} -> {payload['after']}  "
        f"joins {payload['joins']}  untouched {payload['untouched']} unchanged"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
