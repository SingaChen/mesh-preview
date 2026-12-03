#!/usr/bin/env python3
"""Append a width-scaled bind-off (收尾) to official Bunny knitting code.

The two Excel templates are painted bottom-first, the same way the opening
templates were: the last occupied Excel row is the first knit row. Part 1 is
``ending-part1.xlsx``. Its first knit row is the full-width row on the left,
direction code 6 (ccw / 向右), so it can follow a body course that finished on
the back bed going left. Part 2 is ``ending-part2.xlsx`` and continues from
the right edge, where part 1 stops, back toward the left.

Native template width is W0 = 12 work needles (the run of 214s between the
side marks, and the twelve 16s inside the 13 frames).

Loop counts, each iteration a 10-row motif that steps 2 needles:

  part 1 loops = W // 2
      anchors 0, 2, ..., greatest even number <= W-2
      (left to right; the first anchor is the left edge)

  part 2 loops = (W - 2) // 2
      anchors W-2, W-4, ... while the anchor is still >= 2
      (right to left; the left edge after that is the fixed lead-out)

For the native sheet, W = 12, so part 1 repeats the loop 6 times (66 rows =
6 lead-in + 6*10) and part 2 repeats it 5 times (83 railed rows = 10
lead-in + 5*10 + 23 lead-out). After that lead-out, part 2 still has the
four no-rail rows at the top of the sheet (Excel 4, then 3, then 2, then 1).
Bunny's opening target width is 19, so part 1 uses 9 loops and part 2 uses
8, then those same four rows.

Work-area stitches are placed on the opening geometry: needle 0 is
``opening.needle0_column``, needle -1 is the left frame, needle W is the
right frame. Full-width lead-in / lead-out rows tile across 0..W-1. The
moving motif is not stretched; only the iteration count changes.

Function rails are not scaled. A loop iteration whose placed motif still
matches the template at that same needle anchor keeps that template row's
rails. Any other iteration copies the rails of the middle full iteration
(part 1 anchor 4, part 2 anchor 8). Lead-in and lead-out rails are copied
verbatim from those template rows.

The template writes the carriage code (6 ccw, 7 cw, 1 none) on the L1
indicator and, except in part 2's lead-out, also on the R1 body. L1's own
body cell is empty. Rails are stored that way. ``row_winding`` follows the
L1 indicator.

Every ending row has ``row_bind`` false. The opening does the same, including
rows whose cells are knit codes 1 and 2: these rows are not on the stitch
mesh, so binding them would try to pair them with bed-chart stitches that
are not there. Operation rows in the body are unbound for the same kind of
reason (they are not knit stitches); ending rows are all unbound.

Requires openpyxl to read the templates. The knitting-code JSON this script
writes is what the preview loads; regenerating the DAT is a separate step.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import openpyxl

HERE = Path(__file__).resolve().parent
PART1_XLSX = HERE / "ending-part1.xlsx"
PART2_XLSX = HERE / "ending-part2.xlsx"
KNIT_PATH = HERE / "exp-knitcode.json"

NATIVE_W = 12
PART1_LEADIN = 6
PART2_LEADIN = 10
PART2_LEADOUT = 23
PART2_CAP = 4
# Middle full iteration used when an anchor is not in the native template.
PART1_CANON_ANCHOR = 4
PART2_CANON_ANCHOR = 8


def load_rows(path: Path):
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb.active
    return [[ws.cell(r, c).value for c in range(1, ws.max_column + 1)] for r in range(1, ws.max_row + 1)]


def as_int(value):
    if value is None or value == "":
        return None
    return int(value)


def find_left_origin(row):
    for i, value in enumerate(row):
        if value == 20 and i + 4 < len(row) and row[i + 2] == 19 and row[i + 4] == 18:
            return i - 1
    raise ValueError("left function rail not found")


def find_r20_body(row):
    for i in range(len(row) - 1, 4, -1):
        if row[i] == 20 and row[i - 2] == 19 and row[i - 4] == 18:
            return i
    raise ValueError("right function rail not found")


def read_rails(row, origin, r20):
    def bag(body_at):
        body = {}
        ind = {}
        for pair in range(1, 21):
            if body_at == "L":
                ind_i = origin + (20 - pair) * 2
                body_i = ind_i + 1
            else:
                body_i = r20 - (20 - pair) * 2
                ind_i = body_i + 1
            body[str(pair)] = as_int(row[body_i]) if 0 <= body_i < len(row) else None
            ind[str(pair)] = as_int(row[ind_i]) if 0 <= ind_i < len(row) else None
        return {"body": body, "ind": ind}

    left = bag("L")
    right = bag("R")
    return {
        "L_body": left["body"],
        "L_ind": left["ind"],
        "R_body": right["body"],
        "R_ind": right["ind"],
    }


def work_needle0(rows, header_index):
    cols = [i for i, value in enumerate(rows[header_index]) if value == 214]
    if len(cols) != NATIVE_W:
        raise ValueError(f"expected {NATIVE_W} work needles marked 214, found {len(cols)}")
    return cols[0]


def parse_part(path: Path, header_index: int, first_excel_row: int, last_excel_row: int):
    """Chronological knit rows. Excel is bottom-first."""
    sheet = load_rows(path)
    needle0 = work_needle0(sheet, header_index)
    parsed = []
    for excel_row in range(first_excel_row, last_excel_row + 1):
        row = sheet[excel_row - 1]
        origin = find_left_origin(row)
        r20 = find_r20_body(row)
        rails = read_rails(row, origin, r20)
        # Pattern sits between the left rail (40 columns) and R1's body.
        left_end = origin + 40
        r1_body = r20 - 19 * 2
        cells = {}
        for index in range(left_end, r1_body):
            value = as_int(row[index])
            if value is None:
                continue
            cells[index - needle0] = value
        parsed.append({"cells": cells, "rails": rails, "excel_row": excel_row})
    return list(reversed(parsed))


_TEMPLATES = {}


def part1_template():
    # Knit rows are Excel 10..75. Header marks are Excel row 8.
    if "part1" not in _TEMPLATES:
        _TEMPLATES["part1"] = parse_part(PART1_XLSX, 7, 10, 75)
    return _TEMPLATES["part1"]


def part2_template():
    # Railed knit rows are Excel 6..88. Excel row 4 is also the 214 needle mark.
    if "part2" not in _TEMPLATES:
        _TEMPLATES["part2"] = parse_part(PART2_XLSX, 3, 6, 88)
    return _TEMPLATES["part2"]


def empty_rails():
    blank = {str(pair): None for pair in range(1, 21)}
    return {"L_body": dict(blank), "L_ind": dict(blank), "R_body": dict(blank), "R_ind": dict(blank)}


def part2_cap_native():
    """Excel rows 4, 3, 2, 1 in knit order. They have stitches and no rails.

    Row 5 is empty, so these sit after the railed sheet (Excel 88..6) once
    the sheet is read bottom-first. Needle 0 is the first 214 on Excel row 4.
    """
    if "part2-cap" not in _TEMPLATES:
        sheet = load_rows(PART2_XLSX)
        needle0 = work_needle0(sheet, 3)
        parsed = []
        for excel_row in (4, 3, 2, 1):
            cells = {}
            for index, value in enumerate(sheet[excel_row - 1]):
                code = as_int(value)
                if code is None:
                    continue
                cells[index - needle0] = code
            parsed.append({"cells": cells, "rails": empty_rails(), "excel_row": excel_row})
        _TEMPLATES["part2-cap"] = parsed
    return _TEMPLATES["part2-cap"]


def part2_cap_cells(index, width):
    """Scale the four no-rail rows. Full-width courses grow; local motifs do not.

    Excel 4: two 248 marks, twelve 214s, two 248 marks. The 214s tile across
    0..W-1 and the two marks stay on each side (-2, -1 and W, W+1).
    Excel 3: 4 across that same span, so it tiles from -2 through W+1.
    Excel 2: 1 only on needles 3 and 4.
    Excel 1: 10 only on needles 3..7.
    """
    if index == 0:
        cells = {needle: 214 for needle in range(width)}
        for needle in (-2, -1, width, width + 1):
            cells[needle] = 248
        return cells
    if index == 1:
        return {needle: 4 for needle in range(-2, width + 2)}
    if index == 2:
        return {needle: 1 for needle in (3, 4) if 0 <= needle < width}
    if index == 3:
        return {needle: 10 for needle in range(3, 8) if 0 <= needle < width}
    raise IndexError(index)


def part1_anchors(width: int):
    if width < 2:
        raise ValueError("width must be at least 2")
    return list(range(0, width - 1, 2))


def part2_anchors(width: int):
    anchors = []
    anchor = width - 2
    while anchor >= 2:
        anchors.append(anchor)
        anchor -= 2
    return anchors


def motif_from(rows, anchor, phases=10):
    motif = []
    for phase in range(phases):
        cells = rows[phase]["cells"]
        motif.append(sorted((needle - anchor, code) for needle, code in cells.items()))
    return motif


def place(offsets, anchor, width, *, allow_left_frame):
    cells = {}
    for offset, code in offsets:
        needle = anchor + offset
        if 0 <= needle < width or (allow_left_frame and needle == -1):
            cells[needle] = code
    return cells


def part1_loop_cells(motif, anchor, phase, width):
    offsets = []
    for offset, code in motif[phase]:
        needle = anchor + offset
        if phase == 8 and code == 16 and needle == 1:
            code = 1
        if phase == 7 and code == 24 and needle == width - 1:
            code = 20
        offsets.append((offset, code))
    cells = place(offsets, anchor, width, allow_left_frame=True)
    if phase == 9 and not cells:
        return part1_loop_cells(motif, anchor, 8, width)
    return cells


def part2_loop_cells(motif, anchor, phase, width):
    offsets = []
    for offset, code in motif[phase]:
        needle = anchor + offset
        if phase == 8 and code == 16 and needle == 1:
            code = 1
        offsets.append((offset, code))
    # The native sheet drops a 20 that would land on the left frame.
    return place(offsets, anchor, width, allow_left_frame=False)


def part1_leadin_cells(index, width):
    if index in (0, 2):
        cells = {needle: 16 for needle in range(width)}
        cells[-1] = 13
        cells[width] = 13
        return cells
    if index == 1:
        return {needle: 30 for needle in range(width)}
    if index == 3:
        return {needle: 20 for needle in range(width)}
    if index == 4:
        return {2: 30} if 2 < width else {}
    if index == 5:
        return {0: 20}
    raise IndexError(index)


def part2_leadin_cells(index, width):
    if index == 0:
        return {needle: 20 for needle in range(0, width, 2)}
    if index == 1:
        return {needle: 20 for needle in range(1, width - 1, 2)}
    if index == 2:
        needle = width - 3
        return {needle: 20} if 0 <= needle < width else {}
    # Rows 3..9 stay pinned to the right edge. Offsets are from needle W-1.
    right = NATIVE_W - 1
    native = part2_template()[index]["cells"]
    cells = {}
    for needle, code in native.items():
        shifted = (width - 1) + (needle - right)
        if 0 <= shifted < width or shifted == -1:
            cells[shifted] = code
    return cells


def part2_leadout_cells(index, width):
    """index is 0-based inside the 23-row lead-out."""
    native = part2_template()[PART2_LEADIN + len(part2_anchors(NATIVE_W)) * 10 + index]["cells"]
    if native and all(code == 162 for code in native.values()) and set(native) == set(range(NATIVE_W)):
        return {needle: 162 for needle in range(width)}
    if native and all(code == 161 for code in native.values()) and set(native) == set(range(1, NATIVE_W)):
        return {needle: 161 for needle in range(1, width)}
    cells = {}
    for needle, code in native.items():
        if needle == -1 or 0 <= needle < width or needle == width:
            cells[needle] = code
    return cells


def rails_for_anchor(template_rows, start, anchor, phase, cells, canon_anchor, native_anchors):
    native_index = native_anchors.index(anchor) if anchor in native_anchors else None
    if native_index is not None:
        native_cells = template_rows[start + native_index * 10 + phase]["cells"]
        if native_cells == cells:
            return template_rows[start + native_index * 10 + phase]["rails"]
    canon_index = native_anchors.index(canon_anchor)
    return template_rows[start + canon_index * 10 + phase]["rails"]


def build_part1(width: int):
    template = part1_template()
    if len(template) != PART1_LEADIN + len(part1_anchors(NATIVE_W)) * 10:
        raise AssertionError(f"part 1 template has {len(template)} rows")
    motif = motif_from(template[PART1_LEADIN + part1_anchors(NATIVE_W).index(PART1_CANON_ANCHOR) * 10 :], PART1_CANON_ANCHOR)
    rows = []
    for index in range(PART1_LEADIN):
        rows.append(
            {
                "part": 1,
                "section": "lead-in",
                "cells": part1_leadin_cells(index, width),
                "rails": template[index]["rails"],
                "loop": None,
                "phase": None,
            }
        )
    anchors = part1_anchors(width)
    for loop, anchor in enumerate(anchors):
        for phase in range(10):
            cells = part1_loop_cells(motif, anchor, phase, width)
            rails = rails_for_anchor(
                template,
                PART1_LEADIN,
                anchor,
                phase,
                cells,
                PART1_CANON_ANCHOR,
                part1_anchors(NATIVE_W),
            )
            rows.append(
                {
                    "part": 1,
                    "section": "loop",
                    "cells": cells,
                    "rails": rails,
                    "loop": loop + 1,
                    "loops": len(anchors),
                    "phase": phase,
                    "anchor": anchor,
                }
            )
    return rows


def build_part2(width: int):
    template = part2_template()
    native_loops = part2_anchors(NATIVE_W)
    leadout_at = PART2_LEADIN + len(native_loops) * 10
    if len(template) != leadout_at + PART2_LEADOUT:
        raise AssertionError(f"part 2 template has {len(template)} rows")
    motif = motif_from(template[PART2_LEADIN + native_loops.index(PART2_CANON_ANCHOR) * 10 :], PART2_CANON_ANCHOR)
    rows = []
    for index in range(PART2_LEADIN):
        rows.append(
            {
                "part": 2,
                "section": "lead-in",
                "cells": part2_leadin_cells(index, width),
                "rails": template[index]["rails"],
                "loop": None,
                "phase": None,
            }
        )
    anchors = part2_anchors(width)
    for loop, anchor in enumerate(anchors):
        for phase in range(10):
            cells = part2_loop_cells(motif, anchor, phase, width)
            rails = rails_for_anchor(
                template,
                PART2_LEADIN,
                anchor,
                phase,
                cells,
                PART2_CANON_ANCHOR,
                native_loops,
            )
            rows.append(
                {
                    "part": 2,
                    "section": "loop",
                    "cells": cells,
                    "rails": rails,
                    "loop": loop + 1,
                    "loops": len(anchors),
                    "phase": phase,
                    "anchor": anchor,
                }
            )
    for index in range(PART2_LEADOUT):
        rows.append(
            {
                "part": 2,
                "section": "lead-out",
                "cells": part2_leadout_cells(index, width),
                "rails": template[leadout_at + index]["rails"],
                "loop": None,
                "phase": None,
            }
        )
    # Excel 4, 3, 2, 1. No rails. They follow the lead-out because the sheet
    # is bottom-first and row 5 is empty.
    for index in range(PART2_CAP):
        rows.append(
            {
                "part": 2,
                "section": "cap",
                "cells": part2_cap_cells(index, width),
                "rails": empty_rails(),
                "loop": None,
                "phase": None,
            }
        )
    return rows


def build_ending(width: int):
    return build_part1(width) + build_part2(width)


SECTION_NAME = {"lead-in": "引入", "loop": "循环", "lead-out": "引出", "cap": "无轨"}


def row_label(row, section_index, section_count):
    part = row["part"]
    section = SECTION_NAME[row["section"]]
    if row["section"] == "loop":
        return f"收尾 part{part} {section} {row['loop']}/{row['loops']} 相位 {row['phase']}"
    return f"收尾 part{part} {section} {section_index}/{section_count}"


def winding_of(rails):
    if not rails:
        return "none"
    code = rails["L_ind"].get("1")
    return {6: "ccw", 7: "cw", 1: "none"}.get(code, "none")


def section_counts(rows):
    counts = []
    index = 0
    while index < len(rows):
        section = (rows[index]["part"], rows[index]["section"])
        end = index + 1
        while end < len(rows) and (rows[end]["part"], rows[end]["section"]) == section:
            end += 1
        counts.append((index, end))
        index = end
    return counts


def place_on_canvas(cells, needle0, n_cols):
    row = [0] * n_cols
    for needle, code in cells.items():
        column = needle0 + needle
        if column < 0 or column >= n_cols:
            raise ValueError(f"needle {needle} falls outside the canvas at column {column}")
        row[column] = code
    return row


def rails_are_empty(rails):
    return rails is not None and all(value is None for bag in rails.values() for value in bag.values())


def roundtrip_native():
    part2_built = build_part2(NATIVE_W)
    part2_railed = part2_template()
    part2_cap = part2_cap_native()
    checks = (
        ("part1", part1_template(), build_part1(NATIVE_W)),
        ("part2", part2_railed + part2_cap, part2_built),
    )
    for name, template, built in checks:
        if len(template) != len(built):
            raise SystemExit(f"{name} generated {len(built)} rows, template has {len(template)}")
        for index, (src, out) in enumerate(zip(template, built)):
            if src["cells"] != out["cells"]:
                raise SystemExit(f"{name} row {index} pattern\n  template {src['cells']}\n  built    {out['cells']}")
            if src["rails"] != out["rails"]:
                raise SystemExit(f"{name} row {index} rails differ")
    if len(part2_cap) != PART2_CAP or part2_built[-PART2_CAP:][0]["section"] != "cap":
        raise SystemExit("part 2 cap is not the last four rows")
    if any(not rails_are_empty(row["rails"]) or winding_of(row["rails"]) != "none" for row in part2_built[-PART2_CAP:]):
        raise SystemExit("part 2 cap rows must have empty rails and no winding")
    part1_loops = len(part1_anchors(19))
    part2_loops = len(part2_anchors(19))
    if part1_loops != 19 // 2 or part2_loops != (19 - 2) // 2:
        raise SystemExit("W=19 loop count formula mismatch")
    ending = build_ending(19)
    if not ending or ending[0]["part"] != 1 or ending[0]["section"] != "lead-in":
        raise SystemExit("part 1 does not start with its lead-in")
    if winding_of(ending[0]["rails"]) != "ccw":
        raise SystemExit("part 1 first row is not ccw")
    if -1 not in ending[0]["cells"] or 0 not in ending[0]["cells"]:
        raise SystemExit("part 1 first row does not start on the left")
    part2 = [row for row in ending if row["part"] == 2]
    if winding_of(part2[0]["rails"]) != "none":
        raise SystemExit("part 2 does not start with an operation row")
    # The first local stitch after part 2's full-width lead-in sits on the right edge.
    right = max(part2[3]["cells"])
    if right != 18:
        raise SystemExit(f"part 2 lead-in does not meet the right edge, max needle {right}")
    print(
        f"native roundtrip ok; W=19 part1 loops {part1_loops} ({PART1_LEADIN + part1_loops * 10} rows), "
        f"part2 loops {part2_loops} "
        f"({PART2_LEADIN + part2_loops * 10 + PART2_LEADOUT + PART2_CAP} rows, including {PART2_CAP} no-rail rows)"
    )


BUNNY_TAIL = "第6环 后床  B3→B0（床图 row 147 / course 61 R，逆时针向左）"
DECREASE_TAIL = "移针  后床左移 8 · B1…B7（床图 row 37 / course 14 X，平衡，操作行，无方向）"
DENSE_THIN_TAIL = "第24环 后床  B11→B1（床图 row 265 / course 147 R，逆时针向左）"
DECREASE_KNIT = HERE.parent / "official-decrease-readable-row-schedule" / "exp-knitcode.json"
DENSE_THIN_KNIT = HERE.parent / "official-dense-thin-readable-row-schedule" / "exp-knitcode.json"
BUNNY_CONNECTION = (
    "Last body row is 第6环 后床 B3→B0, ccw, carriage at the back-bed left. "
    "Part 1 row 1 is the full-width left-anchored course, L1 indicator 6 (ccw, 向右). "
    "Part 1 walks to the right edge. Part 2 begins with an operation row (code 1, no direction) "
    "whose following lead-in sits on that same right edge, then walks back to the left."
)
DECREASE_CONNECTION = (
    "Appended after the saved Decrease body. The last body row stays the back-bed balance "
    "移针 后床左移 8 · B1…B7 (bed row 37) and is not rewritten. The last knit course before those "
    "trailing transfers is 第5环 后床 B8→B0, ccw, carriage on the back-bed left, the same side part 1 "
    "was written to follow. Part 1 row 1 is the full-width left-anchored course, L1 indicator 6 "
    "(ccw, 向右). Part 1 walks to the right edge. Part 2 begins with an operation row (code 1, no "
    "direction) whose following lead-in sits on that same right edge, then walks back to the left."
)
DENSE_THIN_CONNECTION = (
    "Appended after the saved Dense Thin body. The last body row stays 第24环 后床 B11→B1, ccw, "
    "carriage on the back-bed left, and is not rewritten. Part 1 row 1 is the full-width left-anchored "
    "course, L1 indicator 6 (ccw, 向右). Part 1 walks to the right edge. Part 2 begins with an operation "
    "row (code 1, no direction) whose following lead-in sits on that same right edge, then walks back to the left."
)


def copy_kelvin_opening(doc, bunny_path: Path):
    """Copy Bunny's 34 opening rails. The stitch pattern stays on the target's needles."""
    bunny = json.loads(Path(bunny_path).read_text())
    rails = bunny["function_rails"][: bunny["n_opening_rows"]]
    if bunny["n_opening_rows"] != 34 or len(rails) != 34 or any(row is None for row in rails):
        raise SystemExit("Bunny opening rails are missing")
    if rails[0]["L_ind"].get("20") != 6 or rails[1]["L_ind"].get("20") != 6:
        raise SystemExit("Kelvin L_ind 20 on opening rows 1–2 is not 6")
    if rails[16]["L_ind"].get("9") is not None or rails[17]["L_ind"].get("9") != 1:
        raise SystemExit("Kelvin L_ind 9 on opening rows 17–18 is not the swapped pair")
    if doc.get("n_opening_rows") != 34 or len(doc["function_rails"]) < 34:
        raise SystemExit("target opening is not 34 rows")
    doc["function_rails"][:34] = rails


def strip_ending(doc):
    keep = len(doc["row_labels"])
    for index, label in enumerate(doc["row_labels"]):
        if str(label).startswith("收尾"):
            keep = index
            break
    for key in ("matrix", "row_labels", "row_winding", "row_bind", "row_role", "bed_row", "function_rails"):
        doc[key] = doc[key][:keep]
    doc["n_rows"] = keep
    for key in ("ending", "n_ending_rows", "n_ending_part1", "n_ending_part2"):
        doc.pop(key, None)
    return keep


def apply_to_knitcode(width: int, knit_path: Path, *, expect_tail: str | None = None, kelvin_opening: Path | None = None):
    doc = json.loads(knit_path.read_text())
    if kelvin_opening is not None:
        copy_kelvin_opening(doc, kelvin_opening)
    if doc["n_opening_rows"] != 34:
        raise SystemExit("opening is not 34 rows")
    opening_matrix = json.dumps(doc["matrix"][:34], ensure_ascii=False)
    keep = strip_ending(doc)
    body_keys = ("matrix", "row_labels", "row_winding", "row_bind", "row_role", "bed_row", "function_rails")
    body_before = json.dumps({key: doc[key][:keep] for key in body_keys}, ensure_ascii=False)
    tail = doc["row_labels"][-1]
    if expect_tail is None:
        expect_tail = BUNNY_TAIL
    if tail != expect_tail:
        raise SystemExit(f"refusing to append: last body row is {tail}")
    if expect_tail == BUNNY_TAIL and doc["row_winding"][-1] != "ccw":
        raise SystemExit("body tail is not the ccw back-bed finish this ending connects to")
    if doc["opening"]["target_width"] != width:
        raise SystemExit(
            f"ending width {width} does not match opening target_width {doc['opening']['target_width']}"
        )
    needle0 = doc["opening"]["needle0_column"]
    n_cols = doc["n_cols"]
    rows = build_ending(width)
    spans = section_counts(rows)
    span_of = {}
    for start, end in spans:
        for offset, index in enumerate(range(start, end)):
            span_of[index] = (offset + 1, end - start)

    part_rows = {1: 0, 2: 0}
    for index, row in enumerate(rows):
        part_rows[row["part"]] += 1
        section_index, section_count = span_of[index]
        doc["matrix"].append(place_on_canvas(row["cells"], needle0, n_cols))
        doc["row_labels"].append(row_label(row, section_index, section_count))
        doc["row_winding"].append(winding_of(row["rails"]))
        doc["row_bind"].append(False)
        doc["row_role"].append("ending")
        doc["bed_row"].append(None)
        doc["function_rails"].append(row["rails"])

    part1_loops = len(part1_anchors(width))
    part2_loops = len(part2_anchors(width))
    doc["n_rows"] = len(doc["matrix"])
    doc["n_ending_rows"] = len(rows)
    doc["n_ending_part1"] = part_rows[1]
    doc["n_ending_part2"] = part_rows[2]
    doc["ending"] = {
        "applied": True,
        "bottom_first": True,
        "part1_template": "experiments/official-bunny-readable-row-schedule/ending-part1.xlsx",
        "part2_template": "experiments/official-bunny-readable-row-schedule/ending-part2.xlsx",
        "part_order": "ending-part1.xlsx is part 1 (left start); ending-part2.xlsx is part 2 and follows it",
        "native_width": NATIVE_W,
        "target_width": width,
        "formula_part1": "loops = W // 2; anchors 0,2,..., greatest even <= W-2; each anchor is 10 rows stepping +2 needles",
        "formula_part2": "loops = (W - 2) // 2; anchors W-2, W-4, ... while >= 2; each anchor is 10 rows stepping -2 needles",
        "part1_loops": part1_loops,
        "part2_loops": part2_loops,
        "part1_rows": part_rows[1],
        "part2_rows": part_rows[2],
        "part1_leadin_rows": PART1_LEADIN,
        "part2_leadin_rows": PART2_LEADIN,
        "part2_leadout_rows": PART2_LEADOUT,
        "part2_cap_rows": PART2_CAP,
        "native_part1_rows": 66,
        "native_part2_rows": 87,
        "part2_cap": "After the 23-row lead-out, Excel rows 4, 3, 2, 1 in that order. No function rails (every rail cell is null, so the preview does not invent body rails) and winding none. Excel 4 tiles 214 across 0..W-1 with 248 on needles -2, -1, W, and W+1. Excel 3 tiles 4 from -2 through W+1. Excel 2 keeps 1 on needles 3 and 4. Excel 1 keeps 10 on needles 3..7.",
        "part1_cap_not_inserted": "Part 1 Excel rows 5-8 are a similar no-rail block and are not inserted, so part 1 stays contiguous with part 2. Side marks are 247 rather than 248. The 4s and 214s cover the same -2..W+1 span. The two 1s sit on needles 5 and 6, and there are four 10s on needles 3..6.",
        "rails": "copied from the template row at the same needle anchor when the placed motif still matches; otherwise the middle full iteration (part1 anchor 4, part2 anchor 8). Not scaled with width.",
        "bind": "row_bind is false on every ending row, same as the opening. Ending rows are not on the stitch mesh; binding knit-like 1/2 cells would look for bed-chart stitches that do not exist. Body operation rows are unbound for the same reason.",
        "winding": "L1 indicator 6=ccw, 7=cw, 1=none, matching the opening's L1 codes. The template leaves L1 body empty and writes that code on the L1 indicator; R1 body carries the same code except in part 2's lead-out, where R1 body stays 1.",
        "connection": {
            BUNNY_TAIL: BUNNY_CONNECTION,
            DECREASE_TAIL: DECREASE_CONNECTION,
            DENSE_THIN_TAIL: DENSE_THIN_CONNECTION,
        }[expect_tail],
    }
    if json.dumps(doc["matrix"][:34], ensure_ascii=False) != opening_matrix:
        raise SystemExit("opening stitch pattern changed")
    if json.dumps({key: doc[key][:keep] for key in body_keys}, ensure_ascii=False) != body_before:
        raise SystemExit("opening or body changed while appending the ending")
    note = "收尾接在主体最后一行之后，不改开头和主体针码。"
    flip = doc["rules"]["flip_rows"]
    if "没有收针结尾。" in flip:
        doc["rules"]["flip_rows"] = flip.replace("没有收针结尾。", note)
    elif note not in flip:
        doc["rules"]["flip_rows"] = flip.rstrip() + note
    knit_path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n")
    print(
        f"wrote {knit_path.name}: ending {len(rows)} rows "
        f"(part1 {part_rows[1]} = lead-in {PART1_LEADIN} + {part1_loops} loops, "
        f"part2 {part_rows[2]} = lead-in {PART2_LEADIN} + {part2_loops} loops + lead-out {PART2_LEADOUT} + cap {PART2_CAP}); "
        f"total {doc['n_rows']}"
    )


def main():
    parser = argparse.ArgumentParser(description="Build the Bunny bind-off and optionally write it into a knitting-code JSON")
    parser.add_argument("--width", type=int, default=19)
    parser.add_argument("--check", action="store_true", help="round-trip the native templates and stop")
    parser.add_argument("--knit", type=Path, default=KNIT_PATH)
    parser.add_argument("--profile", choices=("bunny", "decrease", "dense-thin"), default=None)
    args = parser.parse_args()
    roundtrip_native()
    if args.check:
        return
    if args.profile == "decrease":
        apply_to_knitcode(12, DECREASE_KNIT, expect_tail=DECREASE_TAIL, kelvin_opening=KNIT_PATH)
        return
    if args.profile == "dense-thin":
        apply_to_knitcode(24, DENSE_THIN_KNIT, expect_tail=DENSE_THIN_TAIL, kelvin_opening=KNIT_PATH)
        return
    apply_to_knitcode(args.width, args.knit)


if __name__ == "__main__":
    main()
