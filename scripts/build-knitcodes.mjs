/**
 * Build knitting-code tables from the live bed reports.
 *
 * Body rows walk each bed in knitting order. One bed segment is one visual row.
 * `node scripts/build-knitcodes.mjs --official` draws the ten stripe-path
 * tables. `--bunny` rewrites only the Bunny sample table. Both refuse to
 * overwrite the frozen previous-official sample when the bytes would change.
 * `--experiments` draws the eleven live official tables from each new-schedule
 * bed. A shaping 移针, a balance, a whole-bed rack, and a front reseat are one
 * row (6/7/8/9). It does not rewrite sample tables, beds, or experiment beds.
 * Live official tables (`--experiments`) keep the first stitch after a
 * ccw↔cw turn as 1 or 2, and write tuck 11/12 in the previous needle along
 * that row's travel only when that needle already holds a loop. Those tables
 * also insert code 16 yarn-feeder rows around a 移针 when the feeder rests
 * one needle past the last stitch and that rest blocks a source needle.
 * Each of those rows is one 16 on the feeder's current needle, one step to a
 * neighbor, with a 13 in each adjacent cell that already exists. The row
 * copies an ordinary knit row's function rails: L1 and R1 bodies are 6 when
 * that step goes right and 7 when it goes left, and the L13 indicator is 81.
 * Outbound steps go toward the already-knitted side.
 * If that first step still sits on or among the following sources — the same
 * bed, or the other bed at the same needle numbers — the next transfer keeps
 * only the side the feeder just left. The feeder then
 * steps back onto that cleared side — the fewest one-cell 16s that leave every
 * remaining source on the other side — and those sources move in one row. It
 * returns to the original rest only when that step-back did not already land
 * there. It does not walk past the far end of the remaining sources. A
 * one-step park that is already off those sources stays one outbound 16, the
 * whole transfer, and one return.
 * Landing needles are not a conflict. Opening block16 rows stay 13-framed.
 * The frozen
 * sample builders still mark that first stitch itself and do not add feeder
 * rows, so those files stay reproducible. The opening is the locked width adapter (W = the first
 * body row's needle count), left-aligned on needle 0. Body color 13 sits tight
 * against that row's knitted span. Standrad Cylinder is not rewritten.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bedKnitTokens, parseExcelReadableMap } from "../src/excel-map.js";
import { KNIT_FUNCTION_COLORS, bindKnitCodeStitches, parseKnitCode } from "../src/knit-code.js";
import { parseFacesRingLayout } from "../src/stitches.js";

const root = join(import.meta.dirname, "..");
const sampleDir = join(root, "public/sample");
const TOKEN_RE = /(?:[FB][^\s@]*@[FB]-?\d+|⬆@[FB]-?\d+|⬇@[FB]-?\d+)/g;
const LEFT_PAD = 2;
const RIGHT_PAD = 6;

const MODELS = [
  { model: "Dense Standrad Cylinder", dir: "dense-standrad", prefix: "dense_standrad_cylinder", sheet: "dense-standrad-cylinder.json" },
  { model: "Decrease Cylinder", dir: "decrease", prefix: "decrease_cylinder", sheet: "decrease-cylinder.json", draft: true },
  { model: "Increase Cylinder", dir: "increase", prefix: "increase_cylinder", sheet: "increase-cylinder.json" },
  { model: "Thin Cylinder", dir: "thin", prefix: "thin_cylinder", sheet: "thin-cylinder.json" },
  { model: "Fat Cylinder", dir: "fat", prefix: "fat_cylinder", sheet: "fat-cylinder.json" },
  { model: "Dense Increase Cylinder", dir: "dense-increase", prefix: "dense_increase_cylinder", sheet: "dense-increase-cylinder.json" },
  { model: "Dense Thin Cylinder", dir: "dense-thin", prefix: "dense_thin_cylinder", sheet: "dense-thin-cylinder.json" },
  { model: "Dense Fat Cylinder", dir: "dense-fat", prefix: "dense_fat_cylinder", sheet: "dense-fat-cylinder.json" },
  { model: "Dense Decrease Cylinder", dir: "dense-decrease", prefix: "dense_decrease_cylinder", sheet: "dense-decrease-cylinder.json" },
];

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function isOperation(glyph, dir) {
  if (dir === "X" || dir === "X+" || dir === "Flip") return true;
  if (glyph === "⬆" || glyph === "⬇" || glyph.includes("↔")) return true;
  if (/^[←→]/.test(glyph) || /^[FB][←→]/.test(glyph)) return true;
  return false;
}

function parseBedTxt(text) {
  const courses = [];
  const rows = [];
  const ringLine = text.match(/(\d+)\s*环都在这一张表上/);
  const stopped = text.split("\n").find((line) => /未完成|generation stopped|只画到/.test(line)) || null;
  for (const line of text.split("\n")) {
    const course = line.match(/^  course (\d+) ([RL])  start (\S+)  end (\S+)  （(\d+) 针）/);
    if (course) {
      courses.push({
        course: Number(course[1]),
        dir: course[2],
        start: course[3],
        end: course[4],
        n: Number(course[5]),
      });
      continue;
    }
    const head = line.match(/^  row (\d+) (\S+)  /);
    if (head) {
      rows.push({ row: Number(head[1]), dir: head[2], tokens: [] });
      continue;
    }
    if (!rows.length) continue;
    const found = line.match(TOKEN_RE);
    if (!found || !line.trim().startsWith(found[0])) continue;
    const cur = rows[rows.length - 1];
    for (const raw of found) {
      const [glyph, loc] = raw.split("@");
      const at = loc.match(/^([FB])(-?\d+)$/);
      if (!at) throw new Error(`bad token ${raw}`);
      cur.tokens.push({
        raw,
        glyph,
        bed: at[1],
        phys: Number(at[2]),
        op: isOperation(glyph, cur.dir),
      });
    }
  }
  if (!courses.length) throw new Error("bed report has no courses");
  let ci = 0;
  let left = courses[0].n;
  for (const row of rows) {
    if (row.dir !== "R" && row.dir !== "L") continue;
    if (!courses[ci]) throw new Error(`row ${row.row} has no course left`);
    if (row.dir !== courses[ci].dir) {
      throw new Error(`row ${row.row} ${row.dir} is not course ${courses[ci].course} ${courses[ci].dir}`);
    }
    row.course = courses[ci].course;
    const knits = row.tokens.filter((token) => !token.op);
    left -= knits.length;
    if (left < 0) throw new Error(`row ${row.row} overshoots course ${courses[ci].course}`);
    if (left === 0) {
      ci += 1;
      left = courses[ci]?.n ?? 0;
    }
  }
  if (ci !== courses.length) throw new Error(`consumed ${ci} of ${courses.length} courses`);
  return {
    courses,
    rows,
    statedRings: ringLine ? Number(ringLine[1]) : null,
    stopped: stopped ? stopped.trim() : null,
  };
}

function visualRows(bed) {
  const visual = [];
  let prev = null;
  for (const row of bed.rows) {
    if (row.dir !== "R" && row.dir !== "L") continue;
    const knits = row.tokens.filter((token) => !token.op);
    if (!knits.length) continue;
    const winding = row.dir === "R" ? "ccw" : "cw";
    const runs = [];
    for (const token of knits) {
      const last = runs[runs.length - 1];
      if (!last || last.bed !== token.bed) runs.push({ bed: token.bed, tokens: [token] });
      else last.tokens.push(token);
    }
    const reversed = (prev === "ccw" && winding === "cw") || (prev === "cw" && winding === "ccw");
    runs.forEach((run, index) => {
      const turn = reversed && index === 0;
      visual.push({
        bedRow: row.row,
        course: row.course,
        dir: row.dir,
        winding,
        bed: run.bed,
        turn,
        tokens: run.tokens.map((token) => ({
          ...token,
          code: run.bed === "F" ? 1 : 2,
        })),
      });
    });
    prev = winding;
  }
  return visual;
}

/** Frozen sample tables still rewrite the first post-turn stitch. Live tables do not. */
function markLegacyTurns(visual) {
  for (const row of visual) {
    if (!row.turn || !row.tokens.length) continue;
    row.tokens[0].code = row.bed === "F" ? 11 : 12;
  }
}

function moveDelta(token) {
  const match = String(token).match(/[←→](\d+)?$/);
  if (!match) return null;
  const step = match[1] ? Number(match[1]) : 1;
  return String(token).includes("←") ? -step : step;
}

/**
 * Loops sitting on each bed before a sheet row.
 * A knit leaves a loop. A transfer or flip moves that loop; a stacked move
 * drops it onto a needle that already has one. An increase hole is recorded
 * on the transfer, but it is not a loop until a later knit uses that id.
 */
function loopsBeforeRows(sheet) {
  const stitches = new Map();
  const ever = { F: new Set(), B: new Set() };
  const before = new Map();
  for (let index = 0; index < sheet.length; index += 1) {
    const row = sheet[index];
    const occ = { F: new Set(), B: new Set() };
    for (const st of stitches.values()) occ[st.bed].add(st.phys);
    before.set(index, {
      occ,
      ever: { F: new Set(ever.F), B: new Set(ever.B) },
    });
    const remember = () => {
      for (const st of stitches.values()) ever[st.bed].add(st.phys);
    };
    if (row.dir === "R" || row.dir === "L") {
      for (const cell of row.cells) {
        if ((cell.bed !== "F" && cell.bed !== "B") || !Number.isInteger(cell.id) || !Number.isInteger(cell.phys)) {
          continue;
        }
        stitches.set(cell.id, { bed: cell.bed, phys: cell.phys });
      }
      remember();
      continue;
    }
    if (row.dir === "X" || row.dir === "X+") {
      const next = new Map(stitches);
      for (const cell of row.cells) {
        const known = stitches.get(cell.id);
        if (!known) continue;
        const delta = moveDelta(cell.token);
        if (delta == null || known.bed !== cell.bed || known.phys !== cell.phys) {
          throw new Error(`sheet row ${index} cannot move ${cell.token}@${cell.bed}${cell.phys}`);
        }
        if (cell.stacked) next.delete(cell.id);
        else next.set(cell.id, { bed: cell.bed, phys: cell.phys + delta });
      }
      stitches.clear();
      for (const [id, st] of next) stitches.set(id, st);
      remember();
      continue;
    }
    if (row.dir === "Flip") {
      const next = new Map(stitches);
      for (const cell of row.cells) {
        const known = stitches.get(cell.id);
        if (!known) continue;
        const toBed = cell.token === "⬆" ? "B" : cell.token === "⬇" ? "F" : null;
        if (!toBed || known.bed !== cell.bed || known.phys !== cell.phys) {
          throw new Error(`sheet row ${index} cannot flip ${cell.token}@${cell.bed}${cell.phys}`);
        }
        if (cell.stacked) next.delete(cell.id);
        else next.set(cell.id, { bed: toBed, phys: cell.phys });
      }
      stitches.clear();
      for (const [id, st] of next) stitches.set(id, st);
      remember();
      continue;
    }
    throw new Error(`sheet row ${index} dir ${row.dir}`);
  }
  return before;
}

function loadLoopState(bedPath, bed) {
  const sheetPath = bedPath.replace(/\.txt$/, ".json");
  const sheetDoc = JSON.parse(readFileSync(sheetPath, "utf8"));
  const sheet = sheetDoc.sheet;
  if (!Array.isArray(sheet) || sheet.length !== bed.rows.length) {
    throw new Error(`${bedPath} sheet rows ${sheet?.length ?? 0} != bed rows ${bed.rows.length}`);
  }
  sheet.forEach((row, index) => {
    if (row.dir !== bed.rows[index].dir) {
      throw new Error(`${bedPath} sheet row ${index} ${row.dir} != bed ${bed.rows[index].dir}`);
    }
  });
  return loopsBeforeRows(sheet);
}

function geometry(W) {
  const C = LEFT_PAD + 1 + W + 1 + RIGHT_PAD;
  const leftFrame = LEFT_PAD;
  const work0 = leftFrame + 1;
  const work1 = work0 + W - 1;
  const rightFrame = work1 + 1;
  if (rightFrame + RIGHT_PAD + 1 !== C) throw new Error("opening geometry");
  return { C, left_frame: leftFrame, work0, work1, right_frame: rightFrame };
}

function tile(motif, n) {
  if (n <= 0) return [];
  const times = Math.ceil(n / motif.length);
  return Array.from({ length: times }, () => motif).flat().slice(0, n);
}

function putFrames(row, left, right) {
  if (left >= 0 && left < row.length) row[left] = 13;
  if (right >= 0 && right < row.length) row[right] = 13;
}

function placeInner(row, start, values, leftFrame, rightFrame) {
  putFrames(row, leftFrame, rightFrame);
  values.forEach((value, index) => {
    const x = start + index;
    if (x >= 0 && x < row.length) row[x] = value == null ? 0 : value;
  });
}

/** Locked opening adapter. Rails and windings are copied, not produced here. */
function buildOpeningMatrix(W) {
  const g = geometry(W);
  const { C, left_frame: lf, right_frame: rf, work0: w0 } = g;
  const rows = [];
  const blank = () => Array(C).fill(0);
  const add = (kind, matrix) => rows.push({ kind, matrix });
  function fillWork(val, kind, { holeAt = null, lastForce = undefined, firstForce = undefined } = {}) {
    const row = blank();
    putFrames(row, lf, rf);
    const inner = Array.isArray(val) ? tile(val, W) : Array(W).fill(val);
    if (holeAt != null && holeAt >= 0 && holeAt < W) inner[holeAt] = 0;
    if (lastForce !== undefined) inner[inner.length - 1] = lastForce;
    if (firstForce !== undefined) inner[0] = firstForce;
    inner.forEach((value, index) => {
      row[w0 + index] = value == null ? 0 : value;
    });
    add(kind, row);
  }
  {
    const row = blank();
    placeInner(row, w0 + 1, tile([1, null, 2, null, 3, null, 4, null], W - 1), lf + 1, rf);
    add("row1_8cycle", row);
  }
  {
    const row = blank();
    placeInner(row, w0 + 1, tile([1, null, 2, null, 1, null, 2, null], W - 1), lf + 1, rf);
    add("row2_8cycle", row);
  }
  {
    const row = blank();
    const a = rf - 1;
    const b = rf + 2;
    putFrames(row, a, b);
    if (a + 1 >= 0 && a + 1 < C) row[a + 1] = 16;
    if (a + 2 >= 0 && a + 2 < C && a + 2 !== b) row[a + 2] = 16;
    add("row3_right16", row);
  }
  fillWork(16, "all16");
  fillWork(2, "all2");
  fillWork(1, "all1_hole", { holeAt: W - 2 });
  fillWork(2, "all2");
  fillWork(1, "all1");
  fillWork([2, null], "two_dot_end2", { lastForce: 2 });
  fillWork([null, 1], "dot_one_start1", { firstForce: 1 });
  {
    const row = blank();
    for (let x = lf + 3; x < rf - 1; x += 2) if (x >= 0 && x < C) row[x] = 6;
    add("op_6", row);
  }
  {
    const row = blank();
    for (let x = lf + 2; x < rf - 2; x += 2) if (x >= 0 && x < C) row[x] = 8;
    add("op_8", row);
  }
  const edge513 = () => {
    const row = blank();
    const inner = tile([51, null], W - 1);
    inner[inner.length - 1] = 3;
    placeInner(row, w0 + 1, inner, lf + 1, rf);
    add("edge_51_3", row);
  };
  const edge352 = () => {
    const row = blank();
    const inner = tile([52, null], W);
    inner[0] = 3;
    placeInner(row, w0, inner, lf, rf);
    add("edge_3_52", row);
  };
  edge513();
  edge352();
  edge513();
  edge352();
  fillWork(16, "all16");
  fillWork(2, "all2");
  fillWork(1, "all1");
  fillWork([116, 2], "cycle_116_2");
  fillWork([1, 117], "cycle_1_117");
  fillWork([51, null], "cycle_51_dot");
  fillWork([null, 52], "cycle_dot_52");
  fillWork([116, 2], "cycle_116_2");
  fillWork([1, 117], "cycle_1_117");
  const block16 = (left, right, kind) => {
    const row = blank();
    putFrames(row, left, right);
    for (let x = left + 1; x < right; x += 1) if (x >= 0 && x < C) row[x] = 16;
    add(kind, row);
  };
  block16(lf, lf + 2, "left_selvedge16");
  block16(lf, lf + 2, "left_selvedge16");
  block16(rf - 2, rf, "right_selvedge16");
  block16(rf - 2, C - 1, "right_extend16");
  block16(rf - 2, rf, "right_selvedge16");
  block16(rf - 2, C - 1, "right_extend16");
  block16(0, 4, "left_canvas16");
  block16(rf - 2, C - 1, "right_extend16");
  block16(0, 4, "left_canvas16");
  if (rows.length !== 34) throw new Error(`opening produced ${rows.length} rows`);
  return { rows, geometry: g };
}

function ringOf(face, counts) {
  let acc = 0;
  for (let index = 0; index < counts.length; index += 1) {
    if (face < acc + counts[index]) return index;
    acc += counts[index];
  }
  return null;
}

function labelFor(row, ring) {
  const tokens = row.tokens;
  const first = tokens[0];
  const last = tokens[tokens.length - 1];
  const span = tokens.length === 1 ? `${row.bed}${first.phys}` : `${row.bed}${first.phys}→${row.bed}${last.phys}`;
  const bedName = row.bed === "F" ? "前床" : "后床";
  const toRight = row.winding === "ccw" ? row.bed === "F" : row.bed === "B";
  const windText = `${row.winding === "ccw" ? "逆时针" : "顺时针"}${toRight ? "向右" : "向左"}`;
  return `第${ring}环 ${bedName}  ${span}（床图 row ${row.bedRow} / course ${row.course} ${row.dir}，${windText}）`;
}

function compact(row) {
  return row.map((code) => (code === 0 ? "." : String(code))).join(" ");
}

function garmentSlice(row, needle0Col, minP, maxP) {
  const out = [];
  for (let phys = minP; phys <= maxP; phys += 1) out.push(row[needle0Col + phys]);
  return out;
}

function rulesFor(spec, info) {
  const plain = info.turns === 0;
  const liveTuck = Boolean(spec.experiment);
  const rowTurn = plain
    ? liveTuck
      ? "本表主体每一行都是 ccw，没有短行折返。前后床分成两行只是视觉换行，不是掉头，所以主体没有 11 或 12。调色板仍保留 11（前床 #FF67BD）和 12（后床 #906CB4）：它们是短行折返后写在新绕向第一针沿行进方向前一格的吊目，而且该针必须已经有线圈。开头行不含 11/12。"
      : "本表主体每一行都是 ccw，没有短行折返。前后床分成两行只是视觉换行，不是掉头，所以主体没有 11 或 12。调色板仍保留 11（前床 #FF67BD）和 12（后床 #906CB4）：它们只标短行折返后、新绕向第一行沿行进方向的第一个非空格。开头行不含 11/12。"
    : liveTuck
      ? "11 和 12 是吊目，不改短行折返后的第一针。短行折返是 row_winding 在 ccw 与 cw 之间反向（床图 R ↔ L），不从颜色推断绕向。前后床换行仍各画一行，但绕向相同，不是折返。反向之后，新绕向第一行沿行进方向的第一针仍是前床 1 或后床 2。吊目写在这一针沿行进方向的前一格：前床 11，后床 12。这一格在本行本来是空的。只有该针在更早的行已经留有线圈时才写入；针床或织物边缘上没有线圈的针不写 11/12。同一折返后面的行，以及下一环沿同一绕向继续的行，仍是 1 或 2。逆时针前床向右、后床向左；顺时针相反。"
      : "11 和 12 只标短行折返后的第一针。短行折返是 row_winding 在 ccw 与 cw 之间反向（床图 R ↔ L），不从颜色推断绕向。前后床换行仍各画一行，但绕向相同，不是折返。反向之后，只改新绕向第一行沿该行行进方向的第一个非空格：前床 1→11，后床 2→12；空位 0 跳过。同一折返课后面的行，以及下一环沿同一绕向继续的行，仍是 1 或 2。逆时针前床向右、后床向左；顺时针相反。";
  const rules = {
    start: "F0 front left",
    front_direction: "a front-bed knit is one knitting-code row; counterclockwise front goes right, clockwise front goes left",
    back_direction: "switching beds starts a new knitting-code row; counterclockwise back goes left, clockwise back goes right",
    codes: {
      front_plain: 1,
      front_turn: 11,
      back_plain: 2,
      back_turn: 12,
      empty: 0,
      frame: 13,
    },
    colors_tiffany_display: KNIT_FUNCTION_COLORS,
    row_turn: rowTurn,
    palette_source:
      "SingaLab single-knitting-compiler dependence/datfile.py DATFile.getDefaultPalette(img_order=True): the full 256-colour display table, after the even/odd byte swap",
    source_bed: `${spec.sourceBed || `${spec.dir}/${spec.prefix}_bed.txt`} sha256 ${info.bedSha}`,
    operations_omitted: "移针、翻针、整床移位（床图 X / Flip 行）整行省略，不插入全 0 占位行；若去掉操作后该编织码行为空则丢弃",
    knit_frames: "每一编织行的 13 紧贴该行实际编织格子的左右两端，不留空档，也不另画外侧第二道 13。色 13 不绑定。开头行的 13 保持适配器原样，主体不回填开头指示。",
    winding: "床图 R → ccw（前床向右、后床向左）；床图 L → cw（前床向左、后床向右）。同一床图行拆成前、后两行时，两行继承该行绕向",
    display: "matrix 按编织时间顺序，index 0 为最先织的一行；彩色表视觉上自下而上（最先织的一行在底部）；物理针号小的在左。空针（代号 0）不是织针也不是操作行，没有方向",
    status: spec.experiment
      ? "由实验床图按编织顺序画出"
      : spec.draft
        ? "矫正稿，已接入预览供矫正，未生成 .dat / .k"
        : "由当前床图按编织顺序画出，未生成 .dat / .k",
  };
  if (!plain) {
    rules.short_row_turns = liveTuck
      ? "短行折返（床图绕向 R↔L，对应 row_winding 的 ccw↔cw）之后，新绕向第一行的第一针保持 1（前床）或 2（后床）。沿该行行进方向的前一格，若该针已有更早织下的线圈，则写入 11（前床）或 12（后床）；若该针没有线圈（织物边缘或空针），则不写。同行其余织针、同一绕向的前后床换行，仍是普通平针 1 或 2。11 与 12 是 DAT 已有代号。"
      : "短行折返（床图绕向 R↔L，对应 row_winding 的 ccw↔cw）之后，只把新绕向第一行沿行进方向的第一个非空格标成 11（前床）或 12（后床）。不是这一格的短行织针，包括同行其余织针、同一绕向的前后床换行，仍是普通平针 1 或 2。11 与 12 是 DAT 已有代号。";
    rules.decreases = liveTuck
      ? "减针格（如 F-R1 / B-R1 / B-L1 及其后的 F· / B·）仍是织针，按所在床普通平针 1 或 2 绘制。短行折返不把减针格改成 11 或 12。吊目只写在折返后第一针沿行进方向的前一格，且该针必须已有线圈。其后的移针/翻针不画。"
      : "减针格（如 F-R1 / B-R1 / B-L1 及其后的 F· / B·）仍是织针，按所在床普通平针 1 或 2 绘制。只有当减针格恰好是短行折返后新绕向第一行的第一个非空格时，才改为 11 或 12。其后的移针/翻针不画。";
  }
  if (info.stopped) rules.bed_stop = info.stopped;
  if (spec.draft) {
    rules.short_row_turns =
      "短行折返（F^R / F^L / B^R / B^L，对应 row_winding 的 ccw↔cw）之后，只把新绕向第一行沿行进方向的第一个非空格标成 11（前床）或 12（后床）。不是这一格的短行织针，包括同行的 Fv / Bv、同一绕向的前后床换行，以及未再反向的课中拆行，仍是普通平针 1 或 2。11 与 12 是 DAT 已有代号。矫正稿，未生成 .dat / .k。";
  }
  return rules;
}

function sourcePaths(spec) {
  if (spec.experiment) {
    const dir = join(root, "experiments", spec.dirName);
    return {
      bedPath: join(dir, "exp-readable-map.txt"),
      xlsPath: join(dir, "exp-readable-map.xls"),
      layoutPath: join(root, spec.layoutRel),
    };
  }
  return {
    bedPath: join(sampleDir, spec.dir, `${spec.prefix}_bed.txt`),
    xlsPath: join(sampleDir, spec.dir, `${spec.prefix}_bed.xls`),
    layoutPath: join(sampleDir, spec.dir, `${spec.prefix}_faces_ring_layout.json`),
  };
}

function buildModel(spec, standradOpening) {
  const paths = sourcePaths(spec);
  const bedText = readFileSync(paths.bedPath, "utf8");
  const bed = parseBedTxt(bedText);
  const visual = visualRows(bed);
  markLegacyTurns(visual);
  if (!visual.length) throw new Error(`${spec.model} has no knit rows`);
  const W = visual[0].tokens.length;
  const firstPhys = visual[0].tokens.map((token) => token.phys);
  if (firstPhys.some((phys, index) => phys !== index)) {
    throw new Error(`${spec.model} first row is not needles 0..${W - 1}: ${firstPhys.join(",")}`);
  }
  const phys = visual.flatMap((row) => row.tokens.map((token) => token.phys));
  const minP = Math.min(0, ...phys);
  const maxP = Math.max(0, ...phys);
  const needle0Col = Math.max(3, 1 - minP);
  const origin = needle0Col - 3;
  const canvas = Math.max(origin + (W + 10), needle0Col + maxP + 2);
  const opening = buildOpeningMatrix(W);
  const xls = parseExcelReadableMap(readFileSync(paths.xlsPath));
  if (xls.rows.length !== bed.rows.length) {
    throw new Error(`${spec.model} xls rows ${xls.rows.length} != txt rows ${bed.rows.length}`);
  }
  const byCell = new Map();
  for (const sheetRow of xls.rows) {
    for (const cell of sheetRow.cells) {
      if (!cell.token || (cell.bed !== "F" && cell.bed !== "B") || !Number.isInteger(cell.phys)) continue;
      const key = `${cell.row},${cell.bed},${cell.phys}`;
      if (byCell.has(key)) throw new Error(`${spec.model} duplicate bed cell ${key}`);
      byCell.set(key, cell);
    }
  }
  const layout = parseFacesRingLayout(readFileSync(paths.layoutPath, "utf8"));
  const labels = [];
  const ringsUsed = new Set();
  for (const row of visual) {
    const rings = new Set();
    for (const token of row.tokens) {
      const cell = byCell.get(`${row.bedRow},${token.bed},${token.phys}`);
      if (!cell || !Number.isInteger(cell.faceIndex)) throw new Error(`${spec.model} row ${row.bedRow} ${token.bed}${token.phys} has no face`);
      const ring = ringOf(cell.faceIndex, layout.termCounts);
      if (ring == null) throw new Error(`${spec.model} face ${cell.faceIndex} is outside term_counts`);
      rings.add(ring);
    }
    if (rings.size !== 1) throw new Error(`${spec.model} row ${row.bedRow} spans rings ${[...rings].join(",")}`);
    const ring = [...rings][0];
    ringsUsed.add(ring);
    labels.push(labelFor(row, ring + 1));
  }
  if (bed.statedRings != null && bed.statedRings !== layout.termCounts.length) {
    throw new Error(`${spec.model} bed says ${bed.statedRings} rings, layout has ${layout.termCounts.length}`);
  }
  const roles = [];
  const needles = [];
  for (let col = 0; col < canvas; col += 1) {
    const p = col - needle0Col;
    if (p >= minP && p <= maxP) {
      roles.push(p);
      needles.push(p);
    } else if (col === origin + 2 || col === origin + 3 + W) roles.push("frame");
    else roles.push("pad");
  }
  const matrix = [];
  const rowLabels = [];
  const windings = [];
  const binds = [];
  const bedRows = [];
  const rails = [];
  opening.rows.forEach((row, index) => {
    const placed = Array(canvas).fill(0);
    row.matrix.forEach((code, col) => {
      placed[origin + col] = code;
    });
    matrix.push(placed);
    rowLabels.push(`开头 ${index + 1}`);
    windings.push(standradOpening.row_winding[index]);
    binds.push(false);
    bedRows.push(null);
    rails.push(standradOpening.function_rails[index]);
  });
  const bodyMatrix = [];
  visual.forEach((row, index) => {
    const line = Array(canvas).fill(0);
    row.tokens.forEach((token) => {
      line[needle0Col + token.phys] = token.code;
    });
    const knitCols = [];
    line.forEach((code, col) => {
      if (code === 1 || code === 2 || code === 11 || code === 12) knitCols.push(col);
    });
    const lo = knitCols[0];
    const hi = knitCols[knitCols.length - 1];
    if (line[lo - 1] !== 0 || line[hi + 1] !== 0) {
      throw new Error(`${spec.model} body row ${index} has no empty cell for a tight 13`);
    }
    line[lo - 1] = 13;
    line[hi + 1] = 13;
    matrix.push(line);
    bodyMatrix.push(line);
    rowLabels.push(labels[index]);
    windings.push(row.winding);
    binds.push(true);
    bedRows.push(row.bedRow);
    rails.push(null);
  });
  const turns11 = visual.reduce((sum, row) => sum + row.tokens.filter((token) => token.code === 11).length, 0);
  const turns12 = visual.reduce((sum, row) => sum + row.tokens.filter((token) => token.code === 12).length, 0);
  const info = {
    bedSha: sha256(bedText),
    turns: turns11 + turns12,
    stopped: bed.stopped,
  };
  const rightFrame = origin + opening.geometry.right_frame;
  const doc = {
    model: spec.model,
    opening: {
      applied: true,
      n_opening_rows: 34,
      source_width: 10,
      target_width: W,
      opening_canvas: opening.geometry.C,
      placed_at_column: origin,
      needle0_column: needle0Col,
      geometry: opening.geometry,
      function_rails: "copied exactly from the unified opening template; not scaled",
      body_alignment: `garment needles ${minP}..${maxP} occupy columns ${needle0Col + minP}..${needle0Col + maxP}; needle 0 is column ${needle0Col}; opening frames stay on the W=${W} block (right frame column ${rightFrame}); later rows may pass that frame`,
      bind: "opening rows do not bind to the stitch mesh",
      kinds: opening.rows.map((row) => row.kind),
    },
    rules: rulesFor(spec, info),
    needles,
    column_roles: roles,
    n_rings: layout.termCounts.length,
    n_opening_rows: 34,
    n_body_rows: visual.length,
    n_rows: matrix.length,
    n_cols: canvas,
    row_labels: rowLabels,
    row_winding: windings,
    row_bind: binds,
    bed_row: bedRows,
    function_rails: rails,
    matrix,
  };
  const knit = parseKnitCode(doc);
  const bound = bindKnitCodeStitches(knit, xls, null, null);
  if (bound.unmatched.length || bound.knitCells !== bound.bedTokens || bound.byKey.size !== bound.knitCells) {
    throw new Error(
      `${spec.model} bind ${bound.byKey.size}/${bound.knitCells} tokens ${bound.bedTokens} unmatched ${JSON.stringify(bound.unmatched.slice(0, 6))}`,
    );
  }
  const xlsTokens = bedKnitTokens(xls).length;
  if (bound.bedTokens !== xlsTokens) throw new Error(`${spec.model} token count`);
  const seenRings = [...ringsUsed].sort((a, b) => a - b);
  const layoutRings = [...Array(layout.termCounts.length).keys()];
  const partial = Boolean(spec.partial || bed.stopped);
  if (partial) {
    if (seenRings.some((ring) => !layoutRings.includes(ring))) {
      throw new Error(`${spec.model} drew a ring outside the layout: ${seenRings.join(",")}`);
    }
    doc.n_rings = seenRings.length ? Math.max(...seenRings) + 1 : 0;
  } else if (seenRings.join(",") !== layoutRings.join(",")) {
    throw new Error(`${spec.model} rings drawn ${seenRings.join(",")} layout 0..${layout.termCounts.length - 1}`);
  }
  return {
    spec,
    doc,
    visual,
    bodyMatrix,
    W,
    minP,
    maxP,
    needle0Col,
    origin,
    canvas,
    rightFrame,
    bed,
    turns11,
    turns12,
    bound,
    layoutRings: layout.termCounts.length,
  };
}

function sameCodesIgnoring13(builtRow, needle0Col, oldRow) {
  if (!oldRow) return false;
  for (let phys = 0; phys < oldRow.length; phys += 1) {
    const code = builtRow[needle0Col + phys];
    const got = code === 13 ? 0 : code;
    if (got !== oldRow[phys]) return false;
  }
  return true;
}

function wireSheet(spec) {
  const path = join(sampleDir, spec.sheet);
  const text = readFileSync(path, "utf8");
  const rel = `${spec.dir}/${spec.prefix}_knitcode.json`;
  if (text.includes(`"knitCode"`)) {
    if (!text.includes(rel)) throw new Error(`${spec.sheet} knitCode is not ${rel}`);
    return;
  }
  const needle = `      "facesRingLayout": "${spec.dir}/${spec.prefix}_faces_ring_layout.json"`;
  if (!text.includes(needle)) throw new Error(`${spec.sheet} has no facesRingLayout line`);
  const next = text.replace(needle, `${needle},\n      "knitCode": "${rel}"`);
  writeFileSync(path, next);
}

function main() {
  const standrad = JSON.parse(readFileSync(join(sampleDir, "cylinder/standrad_cylinder_knitcode.json"), "utf8"));
  const check = buildOpeningMatrix(13);
  check.rows.forEach((row, index) => {
    if (row.matrix.join(",") !== standrad.matrix[index].join(",")) {
      throw new Error(`W=13 opening row ${index} ${row.kind} does not match Standrad`);
    }
  });
  if (standrad.function_rails.slice(0, 34).some((rails) => rails == null)) {
    throw new Error("Standrad opening rails are missing");
  }
  const reports = [];
  for (const spec of MODELS) {
    if (OFFICIAL_SPECS.some((item) => item.dir === spec.dir && item.prefix === spec.prefix)) {
      throw new Error(`${spec.model} is an official stripe-path table; build it with --official`);
    }
    const priorPath = join(sampleDir, spec.dir, `${spec.prefix}_knitcode.json`);
    let prior = null;
    try {
      prior = JSON.parse(readFileSync(priorPath, "utf8"));
    } catch {
      prior = null;
    }
    const built = buildModel(spec, standrad);
    if (prior?.matrix && (spec.dir === "decrease" || spec.dir === "dense-standrad")) {
      if (prior.matrix.length !== built.visual.length) {
        throw new Error(`${spec.model} body rows ${built.visual.length} != locked ${prior.matrix.length}`);
      }
      built.bodyMatrix.forEach((row, index) => {
        if (!sameCodesIgnoring13(row, built.needle0Col, prior.matrix[index])) {
          throw new Error(`${spec.model} body row ${index} changed a locked knit code`);
        }
        if (built.visual[index].winding !== prior.row_winding[index]) {
          throw new Error(`${spec.model} winding ${index} changed`);
        }
      });
      if (spec.dir === "decrease") {
        built.visual.forEach((row, index) => {
          const label = built.doc.row_labels[34 + index];
          if (label !== prior.row_labels[index]) throw new Error(`Decrease label ${index}\n${label}\n${prior.row_labels[index]}`);
        });
      }
    }
    const text = `${JSON.stringify(built.doc, null, 2)}\n`;
    writeFileSync(priorPath, text);
    wireSheet(spec);
    const front = built.visual.find((row) => row.bed === "F");
    const back = built.visual.find((row) => row.bed === "B");
    const turn = built.visual.find((row) => row.turn);
    const wide = built.visual.find((row) => Math.max(...row.tokens.map((token) => token.phys)) >= built.W);
    const show = (row) => (row ? compact(built.bodyMatrix[built.visual.indexOf(row)]) : null);
    reports.push({
      model: spec.model,
      W: built.W,
      minNeedle: built.minP,
      maxNeedle: built.maxP,
      needle0Column: built.needle0Col,
      openingOrigin: built.origin,
      canvas: built.canvas,
      openingCanvas: built.W + 10,
      rightFrameColumn: built.rightFrame,
      openingRows: 34,
      bodyRows: built.visual.length,
      courses: built.bed.courses.length,
      lastCourse: built.bed.courses.at(-1),
      rings: built.layoutRings,
      stopped: built.bed.stopped,
      turn11: built.turns11,
      turn12: built.turns12,
      bindCells: built.bound.knitCells,
      hash: sha256(text.slice(text.indexOf('\n  "matrix": '))),
      front: show(front),
      back: show(back),
      short: show(turn),
      wide: show(wide),
    });
    console.log(
      `${spec.model}: W=${built.W} needles ${built.minP}..${built.maxP} canvas ${built.canvas} origin ${built.origin} body ${built.visual.length} bind ${built.bound.knitCells}`,
    );
  }
  writeFileSync("/tmp/knitcode-report.json", `${JSON.stringify(reports, null, 2)}\n`);
  console.log("wrote /tmp/knitcode-report.json");
}

const EXPERIMENT_SHEETS = [
  ["official-bunny-readable-row-schedule", "Bunny 实验（新时序）", "bunny-exp-readable-row-schedule"],
  ["official-standrad-readable-row-schedule", "Standrad Cylinder 实验（新时序）", "standrad-exp-readable-row-schedule"],
  ["official-increase-readable-row-schedule", "Increase Cylinder 实验（新时序）", "increase-exp-readable-row-schedule"],
  ["official-decrease-readable-row-schedule", "Decrease Cylinder 实验（新时序）", "decrease-exp-readable-row-schedule"],
  ["official-thin-readable-row-schedule", "Thin Cylinder 实验（新时序）", "thin-exp-readable-row-schedule"],
  ["official-fat-readable-row-schedule", "Fat Cylinder 实验（新时序）", "fat-exp-readable-row-schedule"],
  ["official-dense-standrad-readable-row-schedule", "Dense Standrad Cylinder 实验（新时序）", "dense-standrad-exp-readable-row-schedule"],
  ["official-dense-increase-readable-row-schedule", "Dense Increase Cylinder 实验（新时序）", "dense-increase-exp-readable-row-schedule"],
  ["official-dense-decrease-readable-row-schedule", "Dense Decrease Cylinder 实验（新时序）", "dense-decrease-exp-readable-row-schedule"],
  ["official-dense-thin-readable-row-schedule", "Dense Thin Cylinder 实验（新时序）", "dense-thin-exp-readable-row-schedule"],
  ["official-dense-fat-readable-row-schedule", "Dense Fat Cylinder 实验（新时序）", "dense-fat-exp-readable-row-schedule"],
];

const SKIPPED_KNIT_SHEETS = [
  {
    id: "dense-bunny-4split",
    reason: "Dense Bunny 没有 faces_ring，也没有实验床图",
  },
  {
    id: "dense-bunny-le",
    reason: "Dense Bunny 没有 faces_ring，也没有实验床图",
  },
  {
    sheetId: "bunny-corridor-field-swallow",
    reason: "走廊抽列只有三维列线，没有床图，不生成编织码",
  },
  {
    sheetId: "bunny-exp-side-neumann-swallow",
    reason: "Side-Neumann 抽列没有实验床图",
  },
  {
    sheetId: "bunny-exp-side-neumann-uniform-swallow",
    reason: "Side-Neumann 一次吞列没有实验床图",
  },
  {
    sheetId: "bunny-exp-side-neumann-weighted-swallow",
    reason: "Side-Neumann σ 加权吞列没有实验床图",
  },
];

function assertBodyCodes(spec, built) {
  const bodyCodes = new Set([0, 1, 2, 11, 12, 13]);
  built.bodyMatrix.forEach((row, index) => {
    for (const code of row) {
      if (!bodyCodes.has(code)) throw new Error(`${spec.model} body row ${index} has code ${code}`);
    }
    const live = [];
    row.forEach((code, col) => {
      if (code === 1 || code === 2 || code === 11 || code === 12) live.push(col);
    });
    if (!live.length) throw new Error(`${spec.model} body row ${index} has no knit`);
    if (row[live[0] - 1] !== 13 || row[live[live.length - 1] + 1] !== 13) {
      throw new Error(`${spec.model} body row ${index} 13 is not tight against the knit span`);
    }
  });
  built.visual.forEach((row, index) => {
    const turns = row.tokens.filter((token) => token.code === 11 || token.code === 12);
    if (row.turn) {
      if (turns.length !== 1 || row.tokens[0].code !== (row.bed === "F" ? 11 : 12)) {
        throw new Error(`${spec.model} turn row ${index} does not mark only its first stitch`);
      }
    } else if (turns.length) {
      throw new Error(`${spec.model} row ${index} has 11/12 without a winding reversal`);
    }
  });
  if (built.doc.n_opening_rows !== 34) throw new Error(`${spec.model} opening rows`);
  if (built.doc.function_rails.slice(34).some((rails) => rails != null)) {
    throw new Error(`${spec.model} copied opening rails onto a body row`);
  }
  if (built.doc.row_winding.slice(34).some((wind) => wind !== "ccw" && wind !== "cw")) {
    throw new Error(`${spec.model} body row has no travel direction`);
  }
}

function remember(map, path) {
  if (!existsSync(path)) throw new Error(`missing protected file ${path}`);
  map.set(path, sha256(readFileSync(path)));
}

/** Official tables, beds, and the experiment beds stay byte-identical. */
function protectedExperimentInputs() {
  const kept = new Map();
  remember(kept, join(sampleDir, "cylinder/faces_ring0_knitcode.json"));
  remember(kept, join(sampleDir, "cylinder/standrad_cylinder_knitcode.json"));
  remember(kept, join(sampleDir, "cylinder/standrad_cylinder.dat"));
  remember(kept, join(sampleDir, "cylinder/standrad_cylinder.k"));
  remember(kept, join(sampleDir, "cylinder/standrad_cylinder_bed.txt"));
  remember(kept, join(sampleDir, "cylinder/standrad_cylinder_bed.xls"));
  remember(kept, join(sampleDir, "cylinder/faces_ring0_v2.dat"));
  remember(kept, join(sampleDir, "cylinder/faces_ring0_v2.k"));
  remember(kept, join(sampleDir, "cylinder/faces_ring0_step4_bed.txt"));
  remember(kept, join(sampleDir, "cylinder/faces_ring0_step4_bed.xls"));
  remember(kept, join(sampleDir, "cylinder/faces_ring_layout.json"));
  for (const spec of MODELS) {
    for (const name of [
      `${spec.prefix}_knitcode.json`,
      `${spec.prefix}.dat`,
      `${spec.prefix}.k`,
      `${spec.prefix}_bed.txt`,
      `${spec.prefix}_bed.xls`,
      `${spec.prefix}_faces_ring_layout.json`,
    ]) {
      const path = join(sampleDir, spec.dir, name);
      if (existsSync(path)) remember(kept, path);
    }
  }
  const datDir = join(root, "public/knitcode-dat");
  for (const name of readdirSync(datDir)) {
    if (!name.endsWith(".dat") || name.includes("-exp-readable-row-schedule")) continue;
    remember(kept, join(datDir, name));
  }
  for (const [dirName] of EXPERIMENT_SHEETS) {
    const dir = join(root, "experiments", dirName);
    remember(kept, join(dir, "exp-readable-map.txt"));
    remember(kept, join(dir, "exp-readable-map.xls"));
    remember(kept, join(dir, "exp-readable-map.json"));
  }
  return kept;
}

function assertUntouched(kept) {
  for (const [path, hash] of kept) {
    if (sha256(readFileSync(path)) !== hash) throw new Error(`protected file changed: ${path}`);
  }
}

function balanceWords(labels) {
  const words = { 平衡: 0, 整床横移: 0, 回座: 0, loop: 0 };
  const seen = new Map();
  for (const label of labels) {
    if (!label.startsWith("移针  ")) continue;
    const bedRow = label.match(/床图 row (\d+)/);
    const key = bedRow ? bedRow[1] : label;
    const kind = label.includes("，回座")
      ? "回座"
      : label.includes("，整床横移")
        ? "整床横移"
        : label.includes("，平衡")
          ? "平衡"
          : "loop";
    const prev = seen.get(key);
    if (prev && prev !== kind) throw new Error(`bed row ${key} mixes ${prev} and ${kind}`);
    seen.set(key, kind);
  }
  for (const kind of seen.values()) words[kind] += 1;
  return words;
}

/**
 * Put a saved 收尾 back after the body is regenerated. The ending rows
 * themselves stay the prior bytes. A longer body is the split transfer rows
 * inserted earlier; the last body label still has to match.
 */
function reattachSavedEnding(doc, prior, label) {
  const start = prior.row_labels.findIndex((rowLabel) => String(rowLabel).startsWith("收尾"));
  if (start < 0 || prior.n_ending_rows !== prior.row_labels.length - start) {
    throw new Error(`${label} ending is missing`);
  }
  const added = doc.row_labels.length - start;
  if (added < 0 || doc.row_labels.at(-1) !== prior.row_labels[start - 1]) {
    throw new Error(`${label} body tail changed to ${doc.row_labels.at(-1)} (${doc.row_labels.length} rows, ending was at ${start})`);
  }
  if (doc.n_cols !== prior.n_cols || doc.opening?.needle0_column !== prior.opening?.needle0_column) {
    throw new Error(`${label} canvas changed; not reattaching the ending`);
  }
  for (const key of ["matrix", "row_labels", "row_winding", "row_bind", "row_role", "bed_row", "function_rails"]) {
    doc[key].push(...prior[key].slice(start));
  }
  doc.n_rows = doc.matrix.length;
  doc.n_ending_rows = prior.n_ending_rows;
  doc.n_ending_part1 = prior.n_ending_part1;
  doc.n_ending_part2 = prior.n_ending_part2;
  doc.ending = prior.ending;
  const note = "收尾接在主体最后一行之后，不改开头和主体针码。";
  if (doc.rules.flip_rows.includes("没有收针结尾。")) {
    doc.rules.flip_rows = doc.rules.flip_rows.replace("没有收针结尾。", note);
  }
  if (doc.rules.flip_rows !== prior.rules.flip_rows) {
    throw new Error(`${label} flip_rows note did not match the saved ending`);
  }
  if (doc.n_rows !== prior.n_rows + added || doc.n_body_rows !== prior.n_body_rows + added) {
    throw new Error(
      `${label} row counts drifted: body ${doc.n_body_rows} total ${doc.n_rows} (prior body ${prior.n_body_rows} total ${prior.n_rows}, added ${added})`,
    );
  }
}

function buildExperiments() {
  const standradPath = join(sampleDir, "cylinder/standrad_cylinder_knitcode.json");
  const standradBefore = readFileSync(standradPath);
  const standrad = JSON.parse(standradBefore.toString("utf8"));
  const check = buildOpeningMatrix(13);
  check.rows.forEach((row, index) => {
    if (row.matrix.join(",") !== standrad.matrix[index].join(",")) {
      throw new Error(`W=13 opening row ${index} ${row.kind} does not match Standrad`);
    }
  });
  const kept = protectedExperimentInputs();
  const kelvinRails = JSON.parse(
    readFileSync(join(root, "experiments/official-bunny-readable-row-schedule/exp-knitcode.json"), "utf8"),
  ).function_rails.slice(0, 34);
  if (kelvinRails.length !== 34 || kelvinRails.some((rails) => rails == null) || kelvinRails[0].L_ind["20"] !== 6) {
    throw new Error("Kelvin opening rails are missing");
  }
  const reports = [];
  for (const [dirName, model, sheetId] of EXPERIMENT_SHEETS) {
    const schedulePath = join(root, "experiments", dirName, "exp-readable-map.json");
    const schedule = JSON.parse(readFileSync(schedulePath, "utf8"));
    const spec = {
      model,
      experiment: true,
      allowPartial: Boolean(schedule.partialStop),
      forbidStopped: !schedule.partialStop,
      sheetId,
      dirName,
      baseDir: root,
      bedRel: `experiments/${dirName}/exp-readable-map.txt`,
      xlsRel: `experiments/${dirName}/exp-readable-map.xls`,
      layoutRel: schedule.input.path,
      sourceBed: `experiments/${dirName}/exp-readable-map.txt`,
    };
    const built = buildOperationTable(standrad, spec);
    if (built.doc.n_transfer_rows_omitted !== 0) {
      throw new Error(`${sheetId} omitted ${built.doc.n_transfer_rows_omitted} transfer rows`);
    }
    if (built.doc.row_labels.some((label) => label.includes("花色"))) {
      throw new Error(`${sheetId} invented an ending`);
    }
    const transferRows = built.transferSegments;
    if (built.doc.n_rows !== 34 + built.knitRows + built.flipCount + transferRows + built.feederRows) {
      throw new Error(`${sheetId} row count drifted`);
    }
    const words = balanceWords(built.doc.row_labels);
    const namedBalance = words.平衡 + words.整床横移 + words.回座;
    if (words.loop !== built.loopMoves + built.stepPairs || namedBalance !== built.balances) {
      throw new Error(`${sheetId} balance labels ${namedBalance} loop labels ${words.loop} do not match the pairs`);
    }
    if (built.twoRowPairs !== 0) {
      throw new Error(`${sheetId} kept ${built.twoRowPairs} two-row pairs; 整床 ${words.整床横移} and 回座 ${words.回座} are one row`);
    }
    if (sheetId === "bunny-exp-readable-row-schedule") {
      // The live Bunny opening is Kelvin's function rails, not the Standrad template.
      const prior = JSON.parse(readFileSync(join(root, "experiments", dirName, "exp-knitcode.json"), "utf8"));
      const openingRails = prior.function_rails?.slice(0, 34);
      if (!openingRails || openingRails.length !== 34 || openingRails.some((rails) => rails == null)) {
        throw new Error("Bunny opening rails are missing");
      }
      const sameOpening = built.doc.matrix.slice(0, 34).every((row, index) => row.join(",") === prior.matrix[index].join(","));
      if (!sameOpening) throw new Error("Bunny opening matrix changed; not replacing its function rails");
      for (let index = 0; index < 34; index += 1) built.doc.function_rails[index] = openingRails[index];
    }
    const priorKnit = JSON.parse(readFileSync(join(root, "experiments", dirName, "exp-knitcode.json"), "utf8"));
    if (sheetId === "decrease-exp-readable-row-schedule") {
      // Width-12 cast-on stays on Decrease's needles. Kelvin's rails are not scaled.
      const sameOpening = built.doc.matrix
        .slice(0, 34)
        .every((row, index) => row.join(",") === priorKnit.matrix[index].join(","));
      if (!sameOpening) throw new Error("Decrease opening matrix changed; not copying Kelvin rails");
      for (let index = 0; index < 34; index += 1) built.doc.function_rails[index] = kelvinRails[index];
    }
    if (sheetId === "dense-thin-exp-readable-row-schedule") {
      // Width-24 cast-on stays on Dense Thin's needles. Kelvin's rails are not scaled.
      const sameOpening = built.doc.matrix
        .slice(0, 34)
        .every((row, index) => row.join(",") === priorKnit.matrix[index].join(","));
      if (!sameOpening) throw new Error("Dense Thin opening matrix changed; not copying Kelvin rails");
      for (let index = 0; index < 34; index += 1) built.doc.function_rails[index] = kelvinRails[index];
    }
    if (priorKnit.n_cols !== built.canvas) {
      throw new Error(`${sheetId} columns changed from ${priorKnit.n_cols} to ${built.canvas}`);
    }
    if (priorKnit.opening?.needle0_column !== built.doc.opening.needle0_column) {
      throw new Error(`${sheetId} needle 0 column changed`);
    }
    if (built.doc.feeder?.axis_shift !== 0) {
      throw new Error(`${sheetId} axis shift is ${built.doc.feeder?.axis_shift}`);
    }
    const bodyRows = built.doc.n_rows;
    if (
      sheetId === "bunny-exp-readable-row-schedule" ||
      sheetId === "decrease-exp-readable-row-schedule" ||
      sheetId === "dense-thin-exp-readable-row-schedule"
    ) {
      reattachSavedEnding(built.doc, priorKnit, sheetId);
    }
    const text = `${JSON.stringify(built.doc, null, 2)}\n`;
    writeFileSync(join(root, "experiments", dirName, "exp-knitcode.json"), text);
    const axisExtended = built.minP < 0 || built.maxP >= built.W;
    reports.push({
      sheetId,
      model,
      partial: Boolean(schedule.partialStop),
      W: built.W,
      openingRows: 34,
      knitRows: built.knitRows,
      flipRows: built.flipCount,
      loopMovePairs: built.loopMoves,
      balancePairs: built.balances,
      balanceWords: { 平衡: words.平衡, 整床横移: words.整床横移, 回座: words.回座 },
      transferPairs: built.transfersDrawn,
      transferSegments: built.transferSegments,
      feederRows: built.feederRows,
      feeder: built.doc.feeder,
      omitted: built.transfersOmitted,
      rows: bodyRows,
      needles: `${built.minP}..${built.maxP}`,
      axisExtended,
      openingShifted: built.doc.opening.placed_at_column !== 0,
      cols: built.canvas,
      rings: built.doc.n_rings,
      bindCells: built.bound.knitCells,
      closeCalls: built.closeCalls,
      reversals: built.tuckNotes.filter((note) => note.action).length,
      converted: built.tuckNotes.filter((note) => note.action === "convert").length,
      skipped: built.tuckNotes.filter((note) => note.action === "skip").map((note) => ({
        bedRow: note.bedRow,
        course: note.course,
        bed: note.bed,
        first: note.first.phys,
        prev: note.prev,
        travel: note.travel,
        reason: note.reason,
      })),
    });
    const feeder = built.feederStats;
    console.log(
      `${sheetId}: opening 34 + knit ${built.knitRows} + flip ${built.flipCount} + transfer segments ${built.transferSegments} + feeder ${built.feederRows} = ${bodyRows}; actions rack ${built.loopMoves} step ${built.stepPairs} balance ${words.平衡} whole-bed ${words.整床横移} reseat ${words.回座}; split ${feeder.split} wrapped-all ${feeder.wrappedAll} wrapped-toward ${feeder.wrappedToward} clear ${feeder.clear} step-back ${feeder.walk} (+${feeder.walks.reduce((sum, site) => sum + site.addedFeederRows, 0)} feeder rows, +${feeder.walks.reduce((sum, site) => sum + site.addedTransfers, 0)} transfers); axis shift ${built.doc.feeder.axis_shift}; needles ${built.minP}..${built.maxP}; cols ${built.canvas}; rings ${built.doc.n_rings}`,
    );
    if (feeder.toward.length) {
      console.log(
        feeder.toward
          .map((item) => `  toward bed row ${item.bedRow} ${item.bed} code ${item.code} stop ${item.stop} park ${item.park} free ${item.free} blocked ${item.blocked}`)
          .join("\n"),
      );
    }
    if (feeder.walks.length) {
      console.log(
        feeder.walks
          .map(
            (item) =>
              `  step-back bed row ${item.bedRow} course ${item.course} ${item.previously} ${item.name} ${item.code} stop ${item.stop} park ${item.park} back ${item.back} (${item.backSteps}) clear ${item.clear || "—"} ahead ${item.ahead}${item.lead ? ` lead ${item.lead}` : ""} +${item.addedFeederRows} 16 +${item.addedTransfers} transfer${item.word ? ` ${item.word}` : ""}`,
          )
          .join("\n"),
      );
    }
    if (feeder.crossBed.length) {
      console.log(
        feeder.crossBed
          .map(
            (item) =>
              `  cross-bed bed row ${item.bedRow} course ${item.course} feeder ${item.stop}→${item.park} transfer ${item.transferBed} ${item.name} ${item.sources}${item.word ? ` ${item.word}` : ""}`,
          )
          .join("\n"),
      );
    }
    if (built.closeCalls.length) console.log(built.closeCalls.map((line) => `  ${line}`).join("\n"));
    const converted = built.tuckNotes.filter((note) => note.action === "convert").length;
    const skipped = built.tuckNotes.filter((note) => note.action === "skip");
    console.log(`  short-row turns ${built.tuckNotes.length}: convert ${converted}, skip ${skipped.length}`);
    for (const note of skipped) {
      console.log(
        `  skip bed row ${note.bedRow} course ${note.course} ${note.bed}${note.first.phys} prev ${note.bed}${note.prev} ${note.travel}: ${note.reason}`,
      );
    }
  }
  assertUntouched(kept);
  if (sha256(readFileSync(standradPath)) !== sha256(standradBefore)) {
    throw new Error("Standrad knitting code changed");
  }
  const summary = { reports, skipped: SKIPPED_KNIT_SHEETS };
  writeFileSync("/tmp/exp-knitcode-report.json", `${JSON.stringify(summary, null, 2)}\n`);
  console.log("wrote /tmp/exp-knitcode-report.json");
}

function rowBlocks(text) {
  const blocks = new Map();
  for (const part of text.split(/\n(?=  row )/)) {
    const head = part.match(/^  row (\d+) (\S+)/);
    if (head) blocks.set(Number(head[1]), part);
  }
  return blocks;
}

/** ⬆@F is front→back (20). ⬇@B is back→front (30). The note has to name the same beds. */
function rotationFlip(token, line, course) {
  const direct = line.match(/([FB])(\d+)\s*翻到\s*([FB])(\d+)/);
  const backLast = line.match(/后床最后一针\s*B(\d+)\s*翻到前床/);
  const frontLast = line.match(/前床最后一针\s*F(\d+)\s*翻到后床/);
  let fromBed;
  let fromPhys;
  let toBed;
  let toPhys;
  if (direct) {
    fromBed = direct[1];
    fromPhys = Number(direct[2]);
    toBed = direct[3];
    toPhys = Number(direct[4]);
  } else if (backLast) {
    fromBed = "B";
    fromPhys = Number(backLast[1]);
    toBed = "F";
    toPhys = fromPhys;
  } else if (frontLast) {
    fromBed = "F";
    fromPhys = Number(frontLast[1]);
    toBed = "B";
    toPhys = fromPhys;
  } else {
    throw new Error(`flip ${token.raw} 转筒 note has no beds: ${line.trim()}`);
  }
  if (fromPhys !== token.phys || toPhys !== token.phys) {
    throw new Error(`flip ${token.raw} 转筒 changes needle: ${line.trim()}`);
  }
  if (token.glyph === "⬆" && token.bed === "F" && fromBed === "F" && toBed === "B") {
    return { code: 20, course, motion: `转筒 前床翻后床 F${token.phys}→B${token.phys}` };
  }
  if (token.glyph === "⬇" && token.bed === "B" && fromBed === "B" && toBed === "F") {
    return { code: 30, course, motion: `转筒 后床翻前床 B${token.phys}→F${token.phys}` };
  }
  throw new Error(`unrecognized 转筒 flip ${token.raw} (${line.trim()})`);
}

function flipSpec(token, block, fallbackCourse = null) {
  const lines = block.split("\n");
  const courseLine = lines.find((line) => /course \d+:/.test(line));
  const rotationLine = lines.find((line) => line.includes("转筒"));
  if (!courseLine && rotationLine) {
    if (!Number.isInteger(fallbackCourse)) throw new Error(`flip ${token.raw} 转筒 has no course`);
    return rotationFlip(token, rotationLine, fallbackCourse);
  }
  if (!courseLine) throw new Error(`flip ${token.raw} has no course note`);
  const course = Number(courseLine.match(/course (\d+):/)[1]);
  const arrow = courseLine.match(/([FB])(\d+)→([FB])(\d+)/);
  const verbal = courseLine.match(/([FB])(\d+)\s*翻到(前床|后床)，套到\s*([FB])(\d+)/);
  let fromBed;
  let fromPhys;
  let toBed;
  let toPhys;
  if (arrow) {
    fromBed = arrow[1];
    fromPhys = Number(arrow[2]);
    toBed = arrow[3];
    toPhys = Number(arrow[4]);
  } else if (verbal) {
    fromBed = verbal[1];
    fromPhys = Number(verbal[2]);
    toBed = verbal[4];
    toPhys = Number(verbal[5]);
    const named = verbal[3] === "前床" ? "F" : "B";
    if (toBed !== named) throw new Error(`flip ${token.raw} 翻到 ${verbal[3]} but lands on ${toBed}`);
  } else {
    throw new Error(`flip note has no bed arrow: ${courseLine.trim()}`);
  }
  if (fromPhys !== token.phys || toPhys !== token.phys) {
    throw new Error(`flip ${token.raw} note changes needle: ${courseLine.trim()}`);
  }
  if (token.glyph === "⬆" && token.bed === "F" && fromBed === "F" && toBed === "B") {
    return { code: 20, course, motion: `前床翻后床 F${token.phys}→B${token.phys}` };
  }
  if (token.glyph === "⬇" && token.bed === "B" && fromBed === "B" && toBed === "F") {
    return { code: 30, course, motion: `后床翻前床 B${token.phys}→F${token.phys}` };
  }
  throw new Error(`unrecognized flip ${token.raw} (${courseLine.trim()})`);
}

const SHIFT = {
  "F←": { code: 21, companion: 30, delta: -1, bed: "F", name: "前床左移" },
  "F→": { code: 24, companion: 30, delta: 1, bed: "F", name: "前床右移" },
  "B←": { code: 31, companion: 20, delta: -1, bed: "B", name: "后床左移" },
  "B→": { code: 34, companion: 20, delta: 1, bed: "B", name: "后床右移" },
};

/** Shaping 移针, 平衡, 整床横移, and 回座 are one cell. The two-row codes above are the old reading. */
const RACK_CODE = {
  "F-1": 6,
  F1: 7,
  "B-1": 8,
  B1: 9,
};

function rackCodeFor(shift) {
  const code = RACK_CODE[`${shift.bed}${shift.delta}`];
  if (!code) throw new Error(`no single-row rack code for ${shift.bed} by ${shift.delta}`);
  return code;
}

function courseNote(block, row, fallbackCourse = null) {
  const lines = String(block || "").split("\n");
  const line = lines.find((item) => /course \d+:/.test(item));
  if (line) return { course: Number(line.match(/course (\d+):/)[1]), line: line.trim() };
  const rotation = lines.find((item) => item.includes("转筒"));
  if (rotation && Number.isInteger(fallbackCourse)) return { course: fallbackCourse, line: rotation.trim() };
  throw new Error(`row ${row} has no course note`);
}

/** Occupancy written on the next sheet row, after this move has landed. */
function statedSpan(block, bed) {
  const head = String(block || "").split("\n")[0] || "";
  const patterns = bed === "F"
    ? [/前\d+\[(-?\d+)…(-?\d+)\]/, /F\d+\[(-?\d+)…(-?\d+)\]/]
    : [/后\d+\[(-?\d+)…(-?\d+)\]/, /B\d+\[(-?\d+)…(-?\d+)\]/];
  for (const pattern of patterns) {
    const match = head.match(pattern);
    if (match) return { lo: Number(match[1]), hi: Number(match[2]) };
  }
  return null;
}

/** Balance, whole-bed rack, and front reseat use the same words as a transfer label. */
function balanceWord(line) {
  if (/转筒/.test(line)) return "整床横移";
  if (/front seats toward/.test(line)) return "回座";
  if (/rack the back \+1|rack B \+1|clear B\d+ with a/i.test(line)) return "整床横移";
  return "平衡";
}

function shiftFor(bed, delta) {
  const picked = {
    "F-1": { code: 21, companion: 30, delta, bed, name: "前床左移" },
    F1: { code: 24, companion: 30, delta, bed, name: "前床右移" },
    "B-1": { code: 31, companion: 20, delta, bed, name: "后床左移" },
    B1: { code: 34, companion: 20, delta, bed, name: "后床右移" },
  }[`${bed}${delta}`];
  if (!picked) throw new Error(`no one-needle ${bed} shift by ${delta}`);
  return picked;
}

function notedBedWindow(fragment) {
  const out = {};
  for (const bed of ["F", "B"]) {
    const match = String(fragment || "").match(new RegExp(`${bed}\\d+\\[(-?\\d+)…(-?\\d+)\\]`));
    if (match) out[bed] = { lo: Number(match[1]), hi: Number(match[2]) };
  }
  return out.F && out.B ? out : null;
}

/** A note may name the landing window when the next sheet header counts an empty needle too. */
function notedAfterWindow(line) {
  const text = String(line || "");
  const arrow = text.match(/(F\d+\[[^\]]+\] \/ B\d+\[[^\]]+\]) → (F\d+\[[^\]]+\] \/ B\d+\[[^\]]+\])/);
  if (arrow) return notedBedWindow(arrow[2]);
  const paren = text.match(/\((F\d+\[[^\]]+\] \/ B\d+\[[^\]]+\])\)/);
  if (paren) return notedBedWindow(paren[1]);
  return null;
}

function uniformShift(before, after) {
  if (!before?.F || !before?.B || !after?.F || !after?.B) return null;
  const changed = [];
  for (const bed of ["F", "B"]) {
    if (before[bed].lo !== after[bed].lo || before[bed].hi !== after[bed].hi) changed.push(bed);
  }
  if (changed.length !== 1) return null;
  const bed = changed[0];
  const delta = after[bed].lo - before[bed].lo;
  if (delta !== after[bed].hi - before[bed].hi || (delta !== 1 && delta !== -1)) return null;
  return { bed, delta, before: before[bed], after: after[bed] };
}

/**
 * A balance row moves one whole bed by one knitting-code needle. The direction
 * is the change in needle index between this row's window and the next row's
 * window. The bed-txt arrow is not that direction.
 */
function balanceFromWindow(sheetRow, block, nextBlock, noteLine) {
  const before = { F: statedSpan(block, "F"), B: statedSpan(block, "B") };
  const headerAfter = { F: statedSpan(nextBlock, "F"), B: statedSpan(nextBlock, "B") };
  if (!before.F || !before.B) throw new Error(`row ${sheetRow.row} has no bed window`);
  const fromHeader = headerAfter.F && headerAfter.B ? uniformShift(before, headerAfter) : null;
  const noteAfter = notedAfterWindow(noteLine);
  const fromNote = noteAfter ? uniformShift(before, noteAfter) : null;
  if (
    fromHeader &&
    fromNote &&
    (fromHeader.bed !== fromNote.bed ||
      fromHeader.delta !== fromNote.delta ||
      fromHeader.after.lo !== fromNote.after.lo ||
      fromHeader.after.hi !== fromNote.after.hi)
  ) {
    throw new Error(`row ${sheetRow.row} note window and the next header disagree`);
  }
  let chosen = fromHeader;
  let close = null;
  if (!chosen && fromNote) {
    const destLo = fromNote.before.lo + fromNote.delta;
    const destHi = fromNote.before.hi + fromNote.delta;
    const next = headerAfter[fromNote.bed];
    if (next && (destLo < next.lo || destHi > next.hi)) {
      throw new Error(`row ${sheetRow.row} note landing ${destLo}…${destHi} is outside the next header`);
    }
    chosen = fromNote;
    const landing = `${fromNote.bed}${fromNote.after.lo}…${fromNote.bed}${fromNote.after.hi}`;
    close = next
      ? `床图 row ${sheetRow.row} 的下一行窗不是整床一针横移，按注记落在 ${landing}`
      : `床图 row ${sheetRow.row} 是最后一行，按注记落在 ${landing}`;
  }
  if (!chosen) {
    throw new Error(`row ${sheetRow.row} balance is not a one-needle shift of one bed; not given a new code`);
  }
  const { bed, delta, before: span } = chosen;
  const windowNeedles = [];
  for (let phys = span.lo; phys <= span.hi; phys += 1) windowNeedles.push(phys);
  const marked = sheetRow.tokens.map((token) => token.phys).sort((a, b) => a - b);
  if (marked.join(",") !== windowNeedles.join(",")) {
    throw new Error(`row ${sheetRow.row} marks ${marked.join(",")} but the ${bed} window is ${windowNeedles.join(",")}`);
  }
  const picked = shiftFor(bed, delta);
  const landed = marked.map((phys) => phys + delta);
  if (landed[0] !== chosen.after.lo || landed[landed.length - 1] !== chosen.after.hi) {
    throw new Error(`row ${sheetRow.row} does not land on the next ${bed} window`);
  }
  return { shift: picked, sources: marked, word: balanceWord(noteLine), close };
}

/**
 * A drawn transfer moves loops one needle. An increase opening (X+) and a
 * decrease whose note says 移圈 / 套到 keep the loop-move reading and become
 * one row: 6 front-left, 7 front-right, 8 back-left, 9 back-right.
 * Balance, a whole-bed rack, and a front reseat use that same one row, including
 * a note that says only … steps to …. Left/right for those racks is the
 * needle-index change of the window. The return row is not drawn.
 */
function transferAction(sheetRow, block, nextBlock, fallbackCourse = null) {
  const note = courseNote(block, sheetRow.row, fallbackCourse);
  const beds = new Set(sheetRow.tokens.map((token) => token.bed));
  const glyphs = new Set(sheetRow.tokens.map((token) => token.glyph));
  if (beds.size !== 1 || glyphs.size !== 1) {
    throw new Error(`row ${sheetRow.row} mixes beds or arrows`);
  }
  const key = [...glyphs][0];
  const shift = SHIFT[key];
  if (!shift) throw new Error(`row ${sheetRow.row} arrow ${key} is not a one-needle shift`);
  if ([...beds][0] !== shift.bed) throw new Error(`row ${sheetRow.row} ${key} sits on bed ${[...beds][0]}`);
  const move = /移圈|套到/.test(note.line);
  // Official beds say "partial increase move". Experiment beds say 开口 for that
  // same one-needle opening. Direction still comes from the needle window.
  const increase =
    sheetRow.dir === "X+" && /partial increase move|Transfer this increase|开口/.test(note.line);
  const rack = /rack|clear B\d+ with a|front seats toward|counts match and the beds are one needle apart|counts match and the front is already|转筒/i.test(note.line);
  const step = note.line.match(/only ([FB])(\d+) steps to ([FB])(\d+)/);
  if (move && rack) throw new Error(`row ${sheetRow.row} is both a loop move and a rack`);
  if (sheetRow.dir === "X+" && rack) throw new Error(`increase row ${sheetRow.row} reads as a rack`);
  if (!move && !increase && !rack && !step) throw new Error(`row ${sheetRow.row} is not a loop move or a rack: ${note.line}`);
  let drawn = shift;
  let sources = sheetRow.tokens.map((token) => token.phys);
  let word = "";
  let close = null;
  if (step && !move && !increase) {
    const fromBed = step[1];
    const from = Number(step[2]);
    const toBed = step[3];
    const to = Number(step[4]);
    const delta = to - from;
    if (fromBed !== toBed || fromBed !== shift.bed || (delta !== 1 && delta !== -1)) {
      throw new Error(`row ${sheetRow.row} steps ${step[0]}; a map row that moves more than one needle is not given a new code`);
    }
    if (sources.length !== 1 || sources[0] !== from) {
      throw new Error(`row ${sheetRow.row} token is not ${fromBed}${from}`);
    }
    drawn = shiftFor(shift.bed, delta);
    const before = statedSpan(block, drawn.bed);
    if (before && (from < before.lo || from > before.hi)) {
      close = `床图 row ${sheetRow.row} 的针 ${fromBed}${from} 在这一行窗 ${before.lo}…${before.hi} 之外，按注记 ${step[0]} 画`;
    }
  } else if (!move && !increase) {
    const balanced = balanceFromWindow(sheetRow, block, nextBlock, note.line);
    drawn = balanced.shift;
    sources = balanced.sources;
    word = balanced.word;
    close = balanced.close;
  } else {
    if (new Set(sources).size !== sources.length) throw new Error(`row ${sheetRow.row} repeats a needle`);
    if (move) {
      const landed = note.line.match(/([FB])(\d+) 套到 ([FB])(\d+)/);
      if (!landed) throw new Error(`row ${sheetRow.row} 移圈 note has no 套到`);
      const from = Number(landed[2]);
      const to = Number(landed[4]);
      const delta = to - from;
      if (landed[1] !== shift.bed || landed[3] !== shift.bed || (delta !== 1 && delta !== -1)) {
        throw new Error(`row ${sheetRow.row} 套到 ${landed[0]} is not a one-needle move on ${shift.bed}`);
      }
      const edge = delta < 0 ? Math.min(...sources) : Math.max(...sources);
      if (from !== edge || to !== edge + delta) {
        throw new Error(`row ${sheetRow.row} 套到 ${landed[0]} is not ${shift.bed}${edge} → ${edge + delta}`);
      }
      drawn = shiftFor(shift.bed, delta);
    } else {
      const before = statedSpan(block, shift.bed);
      const after = statedSpan(nextBlock, shift.bed);
      const hi = Math.max(...sources);
      const lo = Math.min(...sources);
      const plus = Boolean(
        before && after && sources.every((phys) => phys + 1 >= after.lo && phys + 1 <= after.hi) && hi + 1 === after.hi && after.hi === before.hi + 1,
      );
      const minus = Boolean(
        before && after && sources.every((phys) => phys - 1 >= after.lo && phys - 1 <= after.hi) && lo - 1 === after.lo && after.lo === before.lo - 1,
      );
      if (plus === minus) {
        throw new Error(`row ${sheetRow.row} increase direction is not one needle from the window`);
      }
      drawn = shiftFor(shift.bed, plus ? 1 : -1);
    }
    const before = statedSpan(block, drawn.bed);
    if (!before || sources.some((phys) => phys < before.lo || phys > before.hi)) {
      throw new Error(`row ${sheetRow.row} sources are outside its own ${drawn.bed} window`);
    }
  }
  const dests = sources.map((phys) => phys + drawn.delta);
  const after = statedSpan(nextBlock, drawn.bed);
  const followingRow = /^\s*row \d+/.test(String(nextBlock || ""));
  if (after) {
    if (dests.some((phys) => phys < after.lo || phys > after.hi)) {
      throw new Error(`row ${sheetRow.row} destinations ${dests.join(",")} are outside the next ${drawn.bed} window`);
    }
  } else if (!followingRow && !move) {
    const noted = notedAfterWindow(note.line)?.[drawn.bed];
    const lo = Math.min(...dests);
    const hi = Math.max(...dests);
    if (!noted || noted.lo !== lo || noted.hi !== hi) {
      throw new Error(`row ${sheetRow.row} destinations ${dests.join(",")} are outside the next ${drawn.bed} window`);
    }
    const span = lo === hi ? `${drawn.bed}${lo}` : `${drawn.bed}${lo}…${drawn.bed}${hi}`;
    close = close || `床图 row ${sheetRow.row} 是最后一行，按注记落到 ${span}`;
  } else if (followingRow || !move) {
    throw new Error(`row ${sheetRow.row} destinations ${dests.join(",")} are outside the next ${drawn.bed} window`);
  } else {
    close = close || `床图 row ${sheetRow.row} 是最后一行，按注记落到 ${drawn.bed}${dests.join(",")}`;
  }
  const spanText = (values) => {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    return lo === hi ? `${drawn.bed}${lo}` : `${drawn.bed}${lo}…${drawn.bed}${hi}`;
  };
  // 平衡, an unlabeled "only N steps to M" step, 整床横移, and 回座 are the same
  // one-row rack as a shaping 移针. The generator only reaches here for a single
  // rack code whose return lands on source ±1.
  const stepPair = Boolean(step && !move && !increase);
  const single = true;
  drawn = { ...drawn, code: rackCodeFor(drawn) };
  const clause = word ? `，${word}` : "";
  const rotation = /转筒/.test(note.line);
  const rotationMark = rotation ? "，转筒" : "";
  return {
    draw: true,
    balance: Boolean(word),
    stepPair,
    single,
    close,
    shift: drawn,
    sources,
    dests,
    course: note.course,
    word,
    rotation,
    labelShift: `移针  ${drawn.name} ${drawn.code} · ${spanText(sources)}（床图 row ${sheetRow.row} / course ${note.course} ${sheetRow.dir}${clause}${rotationMark}，操作行，无方向）`,
    labelCompanion: single
      ? null
      : `移针回翻  ${drawn.companion === 30 ? "后床翻前床" : "前床翻后床"} ${drawn.companion} · 落在 ${spanText(dests)}（床图 row ${sheetRow.row} / course ${note.course} ${sheetRow.dir}${clause}${rotationMark}，操作行，无方向）`,
  };
}

function needleSpanText(bed, values) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return lo === hi ? `${bed}${lo}` : `${bed}${lo}…${bed}${hi}`;
}

/**
 * Stop of one knit row. Tokens are in carriage order, so the last token is
 * the last knitted stitch. The feeder rests one needle past that stitch, in
 * this row's travel direction. Travel comes from winding plus bed: ccw front
 * goes right, ccw back goes left, clockwise the other way. Residual yarn is
 * the side not yet knitted, which is that same travel direction.
 */
function feederFromKnit(visual) {
  const last = visual.tokens[visual.tokens.length - 1];
  const toRight = visual.winding === "ccw" ? visual.bed === "F" : visual.bed === "B";
  const phys = visual.tokens.map((token) => token.phys);
  const extreme = toRight ? Math.max(...phys) : Math.min(...phys);
  if (!last || last.phys !== extreme) {
    throw new Error(
      `knit bed row ${visual.bedRow} last needle ${visual.bed}${last?.phys} is not the travel end ${visual.bed}${extreme}`,
    );
  }
  const stop = extreme + (toRight ? 1 : -1);
  return { stop, bed: visual.bed, residualRight: toRight, bedRow: visual.bedRow };
}

/** A source is blocked when it is the feeder rest or on the residual-yarn side. Landings are not blocked. */
export function sourceBlocked(source, feeder) {
  return feeder.residualRight ? source >= feeder.stop : source <= feeder.stop;
}

/**
 * The first park is always the adjacent needle on the already-knitted side.
 * One step leaves the residual zone. If that neighbor is still on or among
 * the following same-bed sources, later one-cell steps go back onto the
 * cleared side instead of onward past those sources.
 */
function parkOneStep(feeder) {
  return feeder.stop + (feeder.residualRight ? -1 : 1);
}

function transferPiece(item, sources) {
  const clause = item.word ? `，${item.word}` : "";
  const rotationMark = item.rotation ? "，转筒" : "";
  return {
    ...item,
    sources,
    dests: sources.map((needle) => needle + item.shift.delta),
    labelShift: `移针  ${item.shift.name} ${item.shift.code} · ${needleSpanText(item.shift.bed, sources)}（床图 row ${item.bedRow} / course ${item.course} ${item.dir}${clause}${rotationMark}，操作行，无方向）`,
  };
}

function feederMotion(bed, from, to, rest) {
  if (to === rest) return `回到停针 ${bed}${rest}`;
  if (from === rest) return `停针 ${bed}${rest} 移到 ${bed}${to}`;
  return `${bed}${from} 移到 ${bed}${to}`;
}

/** One 16 on the feeder's current needle, stepping exactly one needle. */
function feederStep(item, feeder, from, to) {
  if (Math.abs(to - from) !== 1) {
    throw new Error(`bed row ${item.bedRow} feeder step ${feeder.bed}${from} to ${feeder.bed}${to} is not one needle`);
  }
  const returning = Math.abs(to - feeder.stop) < Math.abs(from - feeder.stop);
  return {
    kind: "feeder",
    bedRow: item.bedRow,
    from,
    park: to,
    at: from,
    returning,
    feederBed: feeder.bed,
    rest: feeder.stop,
    label: `纱嘴移动  16 · ${feederMotion(feeder.bed, from, to, feeder.stop)}（床图 row ${item.bedRow} / course ${item.course} ${item.dir}，操作行，无方向）`,
  };
}

function feederWalk(item, feeder, from, to) {
  const step = Math.sign(to - from);
  if (!step) return [];
  const rows = [];
  for (let at = from; at !== to; at += step) rows.push(feederStep(item, feeder, at, at + step));
  return rows;
}

function sameNeedles(left, right) {
  return [...left].sort((a, b) => a - b).join(",") === [...right].sort((a, b) => a - b).join(",");
}

function sourceInside(park, sources) {
  if (!sources.length) return false;
  return park >= Math.min(...sources) && park <= Math.max(...sources);
}

/** Feeder at `pos` is off every remaining source, and those sources are all strictly on the far side. */
function aheadCleared(pos, ahead, step) {
  if (ahead.includes(pos)) return false;
  return ahead.every((source) => (step > 0 ? source > pos : source < pos));
}

/**
 * After the one-step 16, transfer `sources` unless the feeder now sits on or
 * among them. The other bed counts when the needle numbers are the same
 * columns. In that case transfer only the side just left behind, then step
 * back onto that cleared side until every remaining source lies strictly on
 * the far side. Transfer those in one row. Return to the original rest only
 * when the retreat did not already land there. Never walk past the far end
 * of the remaining sources. Each 16 is still one cell.
 */
function planParkedTransfer(item, feeder, park, sources) {
  const step = park - feeder.stop;
  const simple = [
    feederStep(item, feeder, feeder.stop, park),
    transferPiece(item, sources),
    feederStep(item, feeder, park, feeder.stop),
  ];
  if (!sourceInside(park, sources)) {
    return { walked: false, crossBed: false, parts: simple };
  }
  const clear = sources.filter((source) => (step > 0 ? source < park : source > park));
  const ahead = sources.filter((source) => (step > 0 ? source >= park : source <= park));
  if (!ahead.length) throw new Error(`bed row ${item.bedRow} step-back has no remaining sources`);
  if (Math.sign(item.shift.delta) === step) {
    throw new Error(`bed row ${item.bedRow} steps back while the rack still moves toward the safe side`);
  }
  for (const source of clear) {
    if (ahead.includes(source + item.shift.delta)) {
      throw new Error(`bed row ${item.bedRow} clear ${item.shift.bed}${source} lands on a coil that still has to move`);
    }
  }
  const far = step > 0 ? Math.max(...ahead) : Math.min(...ahead);
  const back = -step;
  let at = park;
  const retreat = [];
  while (!aheadCleared(at, ahead, step)) {
    const next = at + back;
    const towardFar = step > 0 ? next >= far : next <= far;
    if (towardFar || retreat.length > ahead.length) {
      throw new Error(
        `bed row ${item.bedRow} retreat ${feeder.bed}${at}→${feeder.bed}${next} does not leave remaining sources short of ${feeder.bed}${far}`,
      );
    }
    retreat.push(feederStep(item, feeder, at, next));
    at = next;
  }
  const parts = [
    feederStep(item, feeder, feeder.stop, park),
    ...(clear.length ? [transferPiece(item, clear)] : []),
    ...retreat,
    transferPiece(item, ahead),
    ...(at !== feeder.stop ? feederWalk(item, feeder, at, feeder.stop) : []),
  ];
  const outbound = Math.sign(step);
  for (const part of parts) {
    if (part.kind !== "feeder") continue;
    if (Math.sign(part.park - feeder.stop) === outbound && Math.abs(part.park - feeder.stop) > Math.abs(park - feeder.stop)) {
      throw new Error(`bed row ${item.bedRow} walks the feeder past ${feeder.bed}${park} toward ${feeder.bed}${part.park}`);
    }
  }
  if (!aheadCleared(at, ahead, step)) {
    throw new Error(`bed row ${item.bedRow} still sits among remaining sources at ${feeder.bed}${at}`);
  }
  const feederRows = parts.filter((part) => part.kind === "feeder").length;
  return {
    walked: true,
    crossBed: false,
    parts,
    clear,
    ahead,
    back: at,
    backSteps: retreat.length,
    feederRows,
  };
}

/**
 * Split or wrap one 移针 so a blocked source is not transferred while the
 * feeder still rests on it. Landings do not count. Away from the residual
 * side: unaffected coils first, then 16, then the blocked coils, then 16
 * back. Toward the residual side: 16 first (so an early coil does not land
 * on a coil that still has to move), then the transfer, then 16 back. The
 * first 16 always steps exactly one needle toward the knitted side. If that
 * step still sits on or among the sources of the transfer that follows, on
 * the same bed or the other bed at the same needle numbers, that transfer
 * keeps only the clear side, steps the feeder back onto the cleared side,
 * and moves the rest in one row. A row whose sources are all clear stays
 * one row.
 */
export function planTransfer(item, feeder, stats) {
  const delta = item.shift.delta;
  if (delta !== 1 && delta !== -1) {
    throw new Error(`bed row ${item.bedRow} shifts by ${delta}; feeder avoidance is a one-needle move`);
  }
  const movingToward = feeder.residualRight ? delta > 0 : delta < 0;
  const free = [];
  const blocked = [];
  for (const source of item.sources) {
    if (sourceBlocked(source, feeder)) blocked.push(source);
    else free.push(source);
  }
  if (!blocked.length) {
    stats.clear += 1;
    return [item];
  }
  const park = parkOneStep(feeder);
  const step = feeder.residualRight ? -1 : 1;
  if (park !== feeder.stop + step) {
    throw new Error(
      `bed row ${item.bedRow} parks the feeder at ${park} from ${feeder.bed}${feeder.stop}, not one needle toward the knitted side`,
    );
  }
  const lead = !movingToward && free.length;
  if (lead) {
    for (const source of free) {
      if (blocked.includes(source + delta)) {
        throw new Error(`bed row ${item.bedRow} free ${item.shift.bed}${source} lands on a coil that still has to move`);
      }
    }
  }
  const following = lead ? blocked : item.sources;
  const parked = planParkedTransfer(item, feeder, park, following);
  if (parked.crossBed) {
    stats.crossBed.push({
      bedRow: item.bedRow,
      course: item.course,
      dir: item.dir,
      word: item.word || "",
      feederBed: feeder.bed,
      stop: `${feeder.bed}${feeder.stop}`,
      park: `${feeder.bed}${park}`,
      transferBed: item.shift.bed,
      code: item.shift.code,
      name: item.shift.name,
      sources: needleSpanText(item.shift.bed, following),
    });
  }
  let parts;
  if (parked.walked) {
    const transferRows = (lead ? 1 : 0) + parked.parts.filter((part) => part.kind === "transfer").length;
    const previously = lead ? "split" : movingToward && free.length ? "wrapped-toward" : "wrapped-all";
    stats.walk += 1;
    stats.walkExtraSegments += transferRows - 1;
    stats.walkFeederRows += parked.feederRows;
    stats.walks.push({
      bedRow: item.bedRow,
      course: item.course,
      dir: item.dir,
      word: item.word || "",
      previously,
      bed: item.shift.bed,
      code: item.shift.code,
      name: item.shift.name,
      stop: `${feeder.bed}${feeder.stop}`,
      park: `${feeder.bed}${park}`,
      back: `${feeder.bed}${parked.back}`,
      backSteps: parked.backSteps,
      lead: lead ? needleSpanText(item.shift.bed, free) : "",
      clear: parked.clear.length ? needleSpanText(item.shift.bed, parked.clear) : "",
      ahead: needleSpanText(item.shift.bed, parked.ahead),
      parkOnSource: parked.ahead.includes(park),
      feederRows: parked.feederRows,
      addedFeederRows: parked.feederRows - 2,
      transferRows,
      addedTransfers: transferRows - (previously === "split" ? 2 : 1),
    });
    parts = lead ? [transferPiece(item, free), ...parked.parts] : parked.parts;
  } else if (lead) {
    stats.split += 1;
    parts = [transferPiece(item, free), ...parked.parts];
  } else {
    if (movingToward && free.length) {
      stats.wrappedToward += 1;
      stats.toward.push({
        bedRow: item.bedRow,
        bed: item.shift.bed,
        code: item.shift.code,
        stop: `${feeder.bed}${feeder.stop}`,
        park: `${feeder.bed}${park}`,
        free: needleSpanText(item.shift.bed, free),
        blocked: needleSpanText(item.shift.bed, blocked),
      });
    } else stats.wrappedAll += 1;
    parts = parked.parts;
  }
  const drawn = parts.filter((part) => part.kind === "transfer").flatMap((part) => part.sources);
  if (!sameNeedles(drawn, item.sources)) {
    throw new Error(`bed row ${item.bedRow} feeder split dropped a needle`);
  }
  return parts;
}

/** Live tables only. Frozen sample builders keep one transfer row and no code 16 in the body. */
function expandBodyTransfers(sequence) {
  const rows = [];
  const stats = {
    split: 0,
    wrappedAll: 0,
    wrappedToward: 0,
    clear: 0,
    walk: 0,
    walkExtraSegments: 0,
    walkFeederRows: 0,
    toward: [],
    walks: [],
    crossBed: [],
  };
  let feeder = null;
  for (const item of sequence) {
    if (item.kind === "knit") {
      feeder = feederFromKnit(item.visual);
      rows.push(item);
      continue;
    }
    if (item.kind !== "transfer") {
      rows.push(item);
      continue;
    }
    if (!feeder) throw new Error(`transfer bed row ${item.bedRow} has no previous knit to place the feeder`);
    rows.push(...planTransfer(item, feeder, stats));
  }
  return { rows, stats };
}

/**
 * Function rails of one yarn-feeder step.
 * `L_body` / `R_body` are 本体, `L_ind` / `R_ind` are 指示.
 *
 * An ordinary knit row leaves `function_rails` null. `knitFunctionValue` then
 * paints L1 and R1 bodies 6 (向右) or 7 (向左), bodies 2–20 as the pair number,
 * L7/L10/L11 indicators 12/4/14, L13 indicator 81 on the front bed and 82 on
 * the back, R3 indicator 6 and R5 empty while the row has knitting, and R6/R11
 * indicators 5/1. Decrease idx 38 (front, 向右) is that layout with L13 81;
 * idx 63 (back, 向左) is the same layout with L13 82.
 *
 * A feeder row has no knit stitch and winding `none`, so the null-rail
 * fallback would draw L1/R1 as 1 and leave L13 empty. The step's own direction
 * sets both L1 and R1 bodies. L13's indicator stays 81 on either bed. L13's
 * body stays the pair number 13.
 */
export function feederFunctionRails(toRight) {
  const direction = toRight ? 6 : 7;
  const body = () => {
    const bag = {};
    for (let pair = 1; pair <= 20; pair += 1) bag[String(pair)] = pair === 1 ? direction : pair;
    return bag;
  };
  const marks = () => {
    const bag = {};
    for (let pair = 1; pair <= 20; pair += 1) bag[String(pair)] = null;
    return bag;
  };
  const lInd = marks();
  const rInd = marks();
  lInd["7"] = 12;
  lInd["10"] = 4;
  lInd["11"] = 14;
  lInd["13"] = 81;
  rInd["3"] = 6;
  rInd["6"] = 5;
  rInd["11"] = 1;
  return { L_body: body(), L_ind: lInd, R_body: body(), R_ind: rInd };
}

/** True when the only nonzero cells are one 16 and a 13 on each in-canvas side. */
function feederFramesFit(line, at) {
  if (!Number.isInteger(at) || at < 0 || at >= line.length || line[at] !== 16) return false;
  if (line.filter((code) => code === 16).length !== 1) return false;
  for (let col = 0; col < line.length; col += 1) {
    const code = line[col];
    if (code === 0 || col === at) continue;
    if (code === 13 && (col === at - 1 || col === at + 1)) continue;
    return false;
  }
  if (at > 0 && line[at - 1] !== 13) return false;
  if (at + 1 < line.length && line[at + 1] !== 13) return false;
  return true;
}

/** 13s tight against a 16. A side that is already off this canvas is skipped. */
export function paintFeederFrames(line, at) {
  for (const col of [at - 1, at + 1]) {
    if (col < 0 || col >= line.length) continue;
    if (line[col] !== 0) return false;
    line[col] = 13;
  }
  return feederFramesFit(line, at);
}

const FEEDER_RULE =
  "纱嘴停在上一织行最后一针沿行进方向的下一针。上一织行从左织来时，左边已经没有残纱，只挡住停针和它右边；从右织来则挡住停针和它左边。停针取上一行 1/2/11/12 里沿行进方向的最后一针，再沿同一方向跨过一针。逆时针前床向右、后床向左，顺时针相反。冲突只算这一行真正被移走的源针；落点针不算挡住，也不能单独让这一行插入 16，或把纱嘴再挪远。" +
  "离开残留纱的移针：先移源针没被挡住的线圈，再插一行 16，把纱嘴往已织的安全侧挪一针。然后移剩下的线圈，再插一行 16 把纱嘴移回停针。若没有可先移的线圈，就先插 16，再移全部线圈，再插 16 移回。往残留纱方向移时也是先插 16，再移针，再插 16 移回，避免先移的线圈落到还没移的线圈上。第一步永远只走相邻的一针，朝已经织过、没有残纱的那一侧。这一步可以落在落点针上。没有任何源针被挡住时不插 16，也不拆行。平衡、整床横移和回座同样处理。翻针格子不动。" +
  "若这一步之后，纱嘴停在紧接着要移的源针上，或停在这些源针最小号和最大号之间，随后那一段不再整段移完。前床纱嘴对后床源针、后床纱嘴对前床源针，按同一针号列算。先只移纱嘴刚离开的那一侧：严格在纱嘴现在这一针的反方向，不含纱嘴脚下，也不含还在前进方向上的源针。然后往回、朝已经移完的这一侧，用最少的一格 16 把纱嘴挪离还没移的源针，让剩下的源针全部落在纱嘴另一侧，再把剩下的源针一次移完。这一步若已经回到原来的停针，就不再走；否则再以一格 16 走回停针。不要沿着还没移的源针走到最外侧再原路走回。一步已经让纱嘴离开随后全部源针时，不加这些退回，也不再拆行。离开残留纱时，一步之后剩下的源针通常已经离开纱嘴；只有仍撞上时才同样拆开。" +
  "移针前后的纱嘴移动行只在纱嘴当前这一针写一格 16（#51FFDE），并在这一格左右、还在现有画布里的空格各写一格 13，跟普通编织行紧贴编织段的 13 一样。画布外面的那一侧不写，也不加宽、不改 axis_shift。每一格 16 都表示往相邻针走一步，不沿路径铺 16。出去的第一格写在停针。退回已清空侧时，每一格写在纱嘴现在的针上；回到停针的那一格写在相邻针。功能行跟普通编织行一样写进 function_rails：L_body 与 R_body 的 1 是这一步的本体，右移 6、左移 7，2 到 20 仍是序号；L_ind 的 7/10/11 仍是 12/4/14，13 恒为 81（不按后床写成 82），L_body 的 13 仍是 13；R_ind 的 3/6/11 仍是 6/5/1，5 仍空。16 行的 row_winding 仍是 none。移回之后纱嘴仍停在上一织行的停针，直到下一织行或下一次 16。起针里的 16 仍用 block16，由 13 夹住那段行程，不改成这种一格 16。";

function nonzeroCells(row) {
  const parts = [];
  row.forEach((code, col) => {
    if (code) parts.push(`${col}=${code}`);
  });
  return parts.join(",");
}

/** Acceptance sites on Decrease: course 2 parks one needle onto a landing, and course 8 leaves an unblocked transfer alone. */
function assertDecreaseFeederSite(doc) {
  const labels = doc.row_labels;
  const at = labels.findIndex((label) => label.startsWith("第3环 前床  F0→F4（床图 row 2 /"));
  if (doc.opening.needle0_column !== 3) {
    throw new Error(`Decrease needle 0 column is ${doc.opening.needle0_column}`);
  }
  if (at !== 38) throw new Error(`Decrease feeder example knit is at ${at}, expected 38`);
  const expectLabels = [
    "移针  前床左移 6 · F3…F4（床图 row 3 / course 2 X，操作行，无方向）",
    "纱嘴移动  16 · 停针 F5 移到 F4（床图 row 3 / course 2 X，操作行，无方向）",
    "移针  前床左移 6 · F5…F11（床图 row 3 / course 2 X，操作行，无方向）",
    "纱嘴移动  16 · 回到停针 F5（床图 row 3 / course 2 X，操作行，无方向）",
    "移针  后床左移 8 · B1…B4（床图 row 4 / course 2 X，平衡，操作行，无方向）",
    "纱嘴移动  16 · 停针 F5 移到 F4（床图 row 4 / course 2 X，操作行，无方向）",
    "移针  后床左移 8 · B5…B11（床图 row 4 / course 2 X，平衡，操作行，无方向）",
    "纱嘴移动  16 · 回到停针 F5（床图 row 4 / course 2 X，操作行，无方向）",
  ];
  const expectCells = [
    "2=13,3=1,4=1,5=1,6=1,7=1,8=13",
    "6=6,7=6",
    "7=13,8=16,9=13",
    "8=6,9=6,10=6,11=6,12=6,13=6,14=6",
    "6=13,7=16,8=13",
    "4=8,5=8,6=8,7=8",
    "7=13,8=16,9=13",
    "8=8,9=8,10=8,11=8,12=8,13=8,14=8",
    "6=13,7=16,8=13",
  ];
  for (let index = 0; index < expectLabels.length; index += 1) {
    if (labels[at + 1 + index] !== expectLabels[index]) {
      throw new Error(`Decrease row ${at + 1 + index} is「${labels[at + 1 + index]}」, expected「${expectLabels[index]}」`);
    }
  }
  for (let index = 0; index < expectCells.length; index += 1) {
    const got = nonzeroCells(doc.matrix[at + index]);
    if (got !== expectCells[index]) {
      throw new Error(`Decrease cells at ${at + index} are ${got}, expected ${expectCells[index]}`);
    }
  }
  const back = labels.findIndex((label) => label.startsWith("第3环 后床  B10→B8（床图 row 13 /"));
  if (back !== 63) throw new Error(`Decrease feeder example back knit is at ${back}, expected 63`);
  const expectBack = [
    "移针  前床左移 6 · F8…F10（床图 row 14 / course 8 X，操作行，无方向）",
    "纱嘴移动  16 · 停针 B7 移到 B8（床图 row 15 / course 8 X，操作行，无方向）",
    "移针  后床左移 8 · B1…B7（床图 row 15 / course 8 X，平衡，操作行，无方向）",
    "纱嘴移动  16 · 回到停针 B7（床图 row 15 / course 8 X，操作行，无方向）",
    "移针  后床左移 8 · B8…B10（床图 row 15 / course 8 X，平衡，操作行，无方向）",
  ];
  const expectBackCells = [
    "10=13,11=2,12=2,13=2,14=13",
    "11=6,12=6,13=6",
    "9=13,10=16,11=13",
    "4=8,5=8,6=8,7=8,8=8,9=8,10=8",
    "10=13,11=16,12=13",
    "11=8,12=8,13=8",
  ];
  for (let index = 0; index < expectBack.length; index += 1) {
    if (labels[back + 1 + index] !== expectBack[index]) {
      throw new Error(`Decrease row ${back + 1 + index} is「${labels[back + 1 + index]}」, expected「${expectBack[index]}」`);
    }
  }
  for (let index = 0; index < expectBackCells.length; index += 1) {
    const got = nonzeroCells(doc.matrix[back + index]);
    if (got !== expectBackCells[index]) {
      throw new Error(`Decrease cells at ${back + index} are ${got}, expected ${expectBackCells[index]}`);
    }
  }
  if (labels.some((label) => label.startsWith("纱嘴") && label.includes("床图 row 14 /"))) {
    throw new Error("Decrease bed row 14 inserted a feeder row for a landing-only conflict");
  }
  const right = labels.findIndex((label) => label.startsWith("纱嘴移动  16 · 停针 B7 移到 B6（床图 row 20 /"));
  const expectRight = [
    "纱嘴移动  16 · 停针 B7 移到 B6（床图 row 20 / course 11 X，操作行，无方向）",
    "移针  后床右移 9 · B7…B8（床图 row 20 / course 11 X，整床横移，操作行，无方向）",
    "纱嘴移动  16 · 回到停针 B7（床图 row 20 / course 11 X，操作行，无方向）",
    "移针  后床右移 9 · B0…B6（床图 row 20 / course 11 X，整床横移，操作行，无方向）",
  ];
  const expectRightCells = [
    "9=13,10=16,11=13",
    "10=9,11=9",
    "8=13,9=16,10=13",
    "3=9,4=9,5=9,6=9,7=9,8=9,9=9",
  ];
  if (right < 0) throw new Error("Decrease bed row 20 lost its one-step 16");
  for (let index = 0; index < expectRight.length; index += 1) {
    if (labels[right + index] !== expectRight[index]) {
      throw new Error(`Decrease row ${right + index} is「${labels[right + index]}」, expected「${expectRight[index]}」`);
    }
  }
  for (let index = 0; index < expectRightCells.length; index += 1) {
    const got = nonzeroCells(doc.matrix[right + index]);
    if (got !== expectRightCells[index]) {
      throw new Error(`Decrease cells at ${right + index} are ${got}, expected ${expectRightCells[index]}`);
    }
  }
  const railsOf = (index, toRight) => {
    const got = JSON.stringify(doc.function_rails[index]);
    const want = JSON.stringify(feederFunctionRails(toRight));
    if (got !== want) {
      throw new Error(`Decrease row ${index} rails are not the ${toRight ? "right" : "left"} knit-row copy`);
    }
  };
  railsOf(at + 2, false);
  railsOf(at + 4, true);
  railsOf(back + 2, true);
  railsOf(back + 4, false);
  railsOf(right, false);
  railsOf(right + 2, true);
}

/**
 * Stripe-path table. Knit rows and the opening stay on the locked builder.
 * True flips stay one row. A shaping 移针, a balance, a whole-bed rack, and a
 * front reseat are one row of 6/7/8/9 in the old shift row's place.
 * On a live table, code 16 rows move the yarn feeder around a blocked 移针.
 */
function bedAsset(spec, relKey) {
  const base = spec.baseDir || sampleDir;
  return join(base, spec[relKey]);
}

export function buildOperationTable(standrad, spec) {
  const bedPath = bedAsset(spec, "bedRel");
  const xlsPath = bedAsset(spec, "xlsRel");
  const layoutPath = bedAsset(spec, "layoutRel");
  const bedBytes = readFileSync(bedPath);
  const xlsBytes = readFileSync(xlsPath);
  if (spec.bedTxtHash && sha256(bedBytes) !== spec.bedTxtHash) throw new Error(`${spec.model} bed txt changed`);
  if (spec.bedXlsHash && sha256(xlsBytes) !== spec.bedXlsHash) throw new Error(`${spec.model} bed xls changed`);
  const bedText = bedBytes.toString("utf8");
  const bed = parseBedTxt(bedText);
  if (spec.forbidStopped && bed.stopped) throw new Error(`${spec.model} bed is unfinished: ${bed.stopped}`);
  const visual = visualRows(bed);
  const loopState = spec.experiment ? loadLoopState(bedPath, bed) : null;
  const sheetCourses = spec.experiment
    ? JSON.parse(readFileSync(bedPath.replace(/\.txt$/, ".json"), "utf8")).sheet.map((row) => row.course)
    : null;
  const courseOf = (row) => (sheetCourses ? sheetCourses[row] : null);
  if (!spec.experiment) markLegacyTurns(visual);
  const tuckNotes = [];
  if (!visual.length) throw new Error(`${spec.model} has no knit rows`);
  const xls = parseExcelReadableMap(xlsBytes);
  if (xls.rows.length !== bed.rows.length) {
    throw new Error(`${spec.model} xls rows ${xls.rows.length} != txt rows ${bed.rows.length}`);
  }
  for (let index = 0; index < bed.rows.length; index += 1) {
    if (bed.rows[index].row !== index) throw new Error(`bed row number ${bed.rows[index].row} is not ${index}`);
    if (xls.rows[index].dir !== bed.rows[index].dir) {
      throw new Error(`row ${index} xls ${xls.rows[index].dir} != txt ${bed.rows[index].dir}`);
    }
  }
  const byCell = new Map();
  for (const sheetRow of xls.rows) {
    for (const cell of sheetRow.cells) {
      if (!cell.token || (cell.bed !== "F" && cell.bed !== "B") || !Number.isInteger(cell.phys)) continue;
      const key = `${cell.row},${cell.bed},${cell.phys}`;
      if (byCell.has(key)) throw new Error(`${spec.model} duplicate bed cell ${key}`);
      byCell.set(key, cell);
    }
  }
  const layout = parseFacesRingLayout(readFileSync(layoutPath, "utf8"));
  if (bed.statedRings != null && bed.statedRings !== layout.termCounts.length) {
    throw new Error(`${spec.model} bed says ${bed.statedRings} rings, layout has ${layout.termCounts.length}`);
  }
  const ringsUsed = new Set();
  for (const row of visual) {
    const rings = new Set();
    for (const token of row.tokens) {
      const cell = byCell.get(`${row.bedRow},${token.bed},${token.phys}`);
      if (!cell || !Number.isInteger(cell.faceIndex)) {
        throw new Error(`${spec.model} row ${row.bedRow} ${token.bed}${token.phys} has no face`);
      }
      const ring = ringOf(cell.faceIndex, layout.termCounts);
      if (ring == null) throw new Error(`${spec.model} face ${cell.faceIndex} is outside term_counts`);
      rings.add(ring);
    }
    if (rings.size !== 1) throw new Error(`${spec.model} row ${row.bedRow} spans rings ${[...rings].join(",")}`);
    row.ring = [...rings][0];
    ringsUsed.add(row.ring);
    row.label = labelFor(row, row.ring + 1);
  }
  const knitsByRow = new Map();
  for (const row of visual) {
    const list = knitsByRow.get(row.bedRow) || [];
    list.push(row);
    knitsByRow.set(row.bedRow, list);
  }
  const blocks = rowBlocks(bedText);
  const sequence = [];
  const closeCalls = [];
  let transfersDrawn = 0;
  let transfersOmitted = 0;
  let loopMoves = 0;
  let stepPairs = 0;
  let balances = 0;
  let twoRowPairs = 0;
  for (const sheetRow of bed.rows) {
    if (sheetRow.dir === "R" || sheetRow.dir === "L") {
      const parts = knitsByRow.get(sheetRow.row) || [];
      if (!parts.length) throw new Error(`knit row ${sheetRow.row} produced no visual row`);
      for (const part of parts) sequence.push({ kind: "knit", visual: part });
      continue;
    }
    if (sheetRow.dir === "X" || sheetRow.dir === "X+") {
      const action = transferAction(
        sheetRow,
        blocks.get(sheetRow.row) || "",
        blocks.get(sheetRow.row + 1) || "",
        courseOf(sheetRow.row),
      );
      if (!action.draw) {
        transfersOmitted += 1;
        continue;
      }
      if (action.balance) balances += 1;
      else if (action.stepPair) stepPairs += 1;
      else loopMoves += 1;
      if (!action.single) twoRowPairs += 1;
      if (action.close) closeCalls.push(action.close);
      const occupied = xls.rows[sheetRow.row].cells.filter(
        (item) => item.token && (item.bed === "F" || item.bed === "B"),
      );
      const expected = sheetRow.tokens.map((token) => `${token.bed}${token.phys}`).sort().join(",");
      const found = occupied.map((item) => `${item.bed}${item.phys}`).sort().join(",");
      if (found !== expected || occupied.some((item) => item.kind !== "transfer")) {
        throw new Error(`transfer row ${sheetRow.row} xls ${found} is not ${expected}`);
      }
      transfersDrawn += 1;
      sequence.push({
        kind: "transfer",
        single: action.single,
        bedRow: sheetRow.row,
        dir: sheetRow.dir,
        course: action.course,
        word: action.word,
        shift: action.shift,
        sources: action.sources,
        dests: action.dests,
        labelShift: action.labelShift,
        labelCompanion: action.labelCompanion,
      });
      continue;
    }
    if (sheetRow.dir !== "Flip") throw new Error(`row ${sheetRow.row} dir ${sheetRow.dir}`);
    if (sheetRow.tokens.length !== 1) {
      throw new Error(`flip row ${sheetRow.row} has ${sheetRow.tokens.length} tokens`);
    }
    const token = sheetRow.tokens[0];
    const flip = flipSpec(token, blocks.get(sheetRow.row) || "", courseOf(sheetRow.row));
    const cell = byCell.get(`${sheetRow.row},${token.bed},${token.phys}`);
    const occupied = xls.rows[sheetRow.row].cells.filter(
      (item) => item.token && (item.bed === "F" || item.bed === "B"),
    );
    if (occupied.length !== 1 || !cell || cell.bed !== token.bed || cell.phys !== token.phys) {
      throw new Error(`flip row ${sheetRow.row} ${token.raw} is not on the xls`);
    }
    if (cell.token !== token.glyph && cell.token !== token.raw) {
      throw new Error(`flip row ${sheetRow.row} xls token ${cell.token} is not ${token.raw}`);
    }
    if (cell.kind !== "flip") throw new Error(`flip row ${sheetRow.row} xls kind ${cell.kind}`);
    let ring = null;
    if (Number.isInteger(cell.faceIndex)) {
      ring = ringOf(cell.faceIndex, layout.termCounts);
      if (ring == null) throw new Error(`flip face ${cell.faceIndex} is outside the layout`);
    }
    const ringText = ring == null ? "" : `第${ring + 1}环 `;
    sequence.push({
      kind: "flip",
      bedRow: sheetRow.row,
      token,
      code: flip.code,
      label: `${ringText}翻针  ${flip.motion}（床图 row ${sheetRow.row} / course ${flip.course} Flip，操作行，无方向）`,
    });
  }
  if (spec.pin) {
    if (
      loopMoves !== spec.pin.loopMoves ||
      balances !== spec.pin.balances ||
      transfersOmitted !== 0 ||
      transfersDrawn !== spec.pin.loopMoves + spec.pin.balances
    ) {
      throw new Error(
        `${spec.model} transfers drawn ${transfersDrawn} (${loopMoves} loop moves, ${balances} balance rows), omitted ${transfersOmitted}`,
      );
    }
  } else if (transfersOmitted !== 0) {
    throw new Error(`${spec.model} omitted ${transfersOmitted} transfer rows`);
  }
  const expanded = spec.experiment ? expandBodyTransfers(sequence) : { rows: sequence, stats: null };
  const draw = expanded.rows;
  const feederStats = expanded.stats;
  if (draw[0]?.kind !== "knit") throw new Error(`${spec.model} knitting code does not start with a knit row`);
  const W = draw[0].visual.tokens.length;
  const firstPhys = draw[0].visual.tokens.map((token) => token.phys);
  if (firstPhys.some((phys, index) => phys !== index)) {
    throw new Error(`${spec.model} first row is not needles 0..${W - 1}: ${firstPhys.join(",")}`);
  }
  const phys = [];
  for (const item of draw) {
    if (item.kind === "knit") phys.push(...item.visual.tokens.map((token) => token.phys));
    else if (item.kind === "flip") phys.push(item.token.phys);
    else if (item.kind === "transfer") phys.push(...item.sources, ...item.dests);
  }
  const minP = Math.min(0, ...phys);
  const maxP = Math.max(0, ...phys);
  let edgeLo = minP;
  let edgeHi = maxP;
  for (const item of draw) {
    if (item.kind !== "feeder") continue;
    edgeLo = Math.min(edgeLo, item.at);
    edgeHi = Math.max(edgeHi, item.at);
  }
  const needle0Col = Math.max(3, 1 - minP, -edgeLo);
  const origin = needle0Col - 3;
  const canvas = Math.max(origin + (W + 10), needle0Col + maxP + 2, needle0Col + edgeHi + 1);
  const opening = buildOpeningMatrix(W);
  const roles = [];
  const needles = [];
  for (let col = 0; col < canvas; col += 1) {
    const p = col - needle0Col;
    if (p >= minP && p <= maxP) {
      roles.push(p);
      needles.push(p);
    } else if (col === origin + 2 || col === origin + 3 + W) roles.push("frame");
    else roles.push("pad");
  }
  const matrix = [];
  const rowLabels = [];
  const windings = [];
  const binds = [];
  const bedRows = [];
  const rails = [];
  const rowRoles = [];
  opening.rows.forEach((row, index) => {
    const placed = Array(canvas).fill(0);
    row.matrix.forEach((code, col) => {
      placed[origin + col] = code;
    });
    matrix.push(placed);
    rowLabels.push(`开头 ${index + 1}`);
    windings.push(standrad.row_winding[index]);
    binds.push(false);
    bedRows.push(null);
    rails.push(standrad.function_rails[index]);
    rowRoles.push(null);
  });
  const pushRow = (line, label, winding, bind, bedRow, role, rowRails = null) => {
    matrix.push(line);
    rowLabels.push(label);
    windings.push(winding);
    binds.push(bind);
    bedRows.push(bedRow);
    rails.push(rowRails);
    rowRoles.push(role);
  };
  for (const item of draw) {
    if (item.kind === "knit") {
      const line = Array(canvas).fill(0);
      const row = item.visual;
      row.tokens.forEach((token) => {
        line[needle0Col + token.phys] = token.code;
      });
      if (spec.experiment && row.turn) {
        const first = row.tokens[0];
        const toRight = row.winding === "ccw" ? row.bed === "F" : row.bed === "B";
        const prev = toRight ? first.phys - 1 : first.phys + 1;
        const code = row.bed === "F" ? 11 : 12;
        const state = loopState.get(row.bedRow);
        if (!state) throw new Error(`${spec.model} bed row ${row.bedRow} has no loop state`);
        const col = needle0Col + prev;
        const note = {
          bedRow: row.bedRow,
          course: row.course,
          label: row.label,
          bed: row.bed,
          first,
          prev,
          travel: toRight ? "向右" : "向左",
          code,
        };
        const hasLoop = state.occ[row.bed].has(prev);
        if (hasLoop) {
          if (col < 0 || col >= line.length || line[col] !== 0) {
            throw new Error(`${spec.model} bed row ${row.bedRow} cannot hang ${code} on ${row.bed}${prev}`);
          }
          line[col] = code;
          tuckNotes.push({ ...note, action: "convert" });
        } else {
          const reason = state.ever[row.bed].has(prev)
            ? "这支针从前有过线圈，但线圈已经移走，现在没有线圈"
            : "这支针从未有过线圈（织物或针床边缘）";
          tuckNotes.push({ ...note, action: "skip", reason });
        }
      }
      const knitCols = [];
      line.forEach((code, col) => {
        if (code === 1 || code === 2 || code === 11 || code === 12) knitCols.push(col);
      });
      const lo = knitCols[0];
      const hi = knitCols[knitCols.length - 1];
      if (line[lo - 1] !== 0 || line[hi + 1] !== 0) {
        throw new Error(`${spec.model} bed row ${row.bedRow} has no empty cell for a tight 13`);
      }
      line[lo - 1] = 13;
      line[hi + 1] = 13;
      pushRow(line, row.label, row.winding, true, row.bedRow, null);
      continue;
    }
    if (item.kind === "flip") {
      const line = Array(canvas).fill(0);
      line[needle0Col + item.token.phys] = item.code;
      if (line.some((code) => code === 13 || (code !== 0 && code !== item.code))) {
        throw new Error(`${spec.model} flip row ${item.bedRow} is not a single ${item.code}`);
      }
      pushRow(line, item.label, "none", false, item.bedRow, "flip");
      continue;
    }
    if (item.kind === "feeder") {
      const line = Array(canvas).fill(0);
      const at = needle0Col + item.at;
      if (!Number.isInteger(item.at) || at < 0 || at >= canvas) {
        throw new Error(`${spec.model} feeder row ${item.bedRow} needle ${item.at} does not fit`);
      }
      if (Math.abs(item.park - item.from) !== 1) {
        throw new Error(`${spec.model} feeder row ${item.bedRow} steps ${item.from} to ${item.park}`);
      }
      if (item.at !== item.from) {
        throw new Error(`${spec.model} feeder row ${item.bedRow} writes 16 at ${item.at}, not the current needle ${item.from}`);
      }
      if (item.park === item.rest && !item.label.includes(`回到停针 ${item.feederBed}${item.rest}`)) {
        throw new Error(`${spec.model} feeder row ${item.bedRow} lands on the rest needle without saying so`);
      }
      if (item.from === item.rest && !item.label.includes(`停针 ${item.feederBed}${item.rest} 移到`)) {
        throw new Error(`${spec.model} feeder row ${item.bedRow} leaves the rest needle without saying so`);
      }
      line[at] = 16;
      if (!paintFeederFrames(line, at)) {
        throw new Error(`${spec.model} feeder row ${item.bedRow} 13 frames are not tight against the 16`);
      }
      pushRow(line, item.label, "none", false, item.bedRow, "feeder", feederFunctionRails(item.park > item.from));
      continue;
    }
    const shiftLine = Array(canvas).fill(0);
    for (const needle of item.sources) shiftLine[needle0Col + needle] = item.shift.code;
    const only = (line, code) => line.every((value) => value === 0 || value === code) && line.includes(code);
    if (!only(shiftLine, item.shift.code)) {
      throw new Error(`${spec.model} transfer row ${item.bedRow} did not land on its own needles`);
    }
    const role = item.shift.bed === "F" ? "transfer-front" : "transfer-back";
    pushRow(shiftLine, item.labelShift, "none", false, item.bedRow, role);
    if (item.single) continue;
    const companionLine = Array(canvas).fill(0);
    for (const needle of item.dests) companionLine[needle0Col + needle] = item.shift.companion;
    if (!only(companionLine, item.shift.companion)) {
      throw new Error(`${spec.model} transfer row ${item.bedRow} companion did not land on its own needles`);
    }
    pushRow(companionLine, item.labelCompanion, "none", false, item.bedRow, role);
  }
  const placedTucks = tuckNotes.filter((note) => note.action === "convert");
  const reversals = visual.filter((row) => row.turn).length;
  const turns11 = spec.experiment
    ? placedTucks.filter((note) => note.code === 11).length
    : visual.reduce((sum, row) => sum + row.tokens.filter((token) => token.code === 11).length, 0);
  const turns12 = spec.experiment
    ? placedTucks.filter((note) => note.code === 12).length
    : visual.reduce((sum, row) => sum + row.tokens.filter((token) => token.code === 12).length, 0);
  const info = {
    bedSha: sha256(bedText),
    turns: spec.experiment ? reversals : turns11 + turns12,
    stopped: bed.stopped,
  };
  const rules = rulesFor(spec, info);
  rules.operations_omitted =
    "床图 X / X+ 行全部画出，包括加针开口、移圈减针、平衡、整床横移和回座。没有省略的移针行。翻针（床图 Flip 行）画成一行操作。";
  rules.codes.front_to_back = 20;
  rules.codes.back_to_front = 30;
  rules.codes.front_rack_left = 6;
  rules.codes.front_rack_right = 7;
  rules.codes.back_rack_left = 8;
  rules.codes.back_rack_right = 9;
  rules.codes.front_shift_left = 21;
  rules.codes.front_shift_right = 24;
  rules.codes.back_shift_left = 31;
  rules.codes.back_shift_right = 34;
  rules.flip_rows =
    "床图 Flip 行画成一行操作。⬆@F 是前床翻后床，格子为 20。⬇@B 是后床翻前床，格子为 30。前后床翻针不拆行，也没有行进方向。空针保持 0，不加 13。没有收针结尾。";
  rules.transfer_rows =
    "移针是一行。前床左移 6，前床右移 7，后床左移 8，后床右移 9。左/右是编织码针号变高或变低（针号小在左），不是生长图箭头，也不是床图上的 ←/→ 记号本身。这一行占原来移针行的位置，不再另画回翻。平衡、整床横移和回座用同样的一行，功能行沿用原来那一格移针行。注记写明是平衡、而且是 only … steps to … 的单针步进，也改成这一行。操作行无方向、不加 13。";
  if (spec.experiment) {
    rules.codes.yarn_feeder = 16;
    rules.transfer_rows +=
      " 纱嘴只看源针：源针落在停针或残纱一侧才算被挡住，落点不算。离开残留纱的方向把这一行拆成两段 6/7/8/9，中间和末尾各加一行 16；往残留纱方向则先加 16，再移针，再加 16。一步 16 若仍停在随后源针的针号范围内（同一床，或另一床的同一针号列），随后那一段再拆开：先移已经离开的一侧，再用最少的一格 16 退回已清空侧，让剩下的源针都在另一侧，然后一次移完。退回若已经停在原停针上就不再走回。不要走到源针外侧再原路返回。一步已经离开全部源针时不另拆。没有任何源针被挡住时仍是一行。移针段本身不加 13。";
    rules.feeder_rows = FEEDER_RULE;
    rules.knit_frames += " 移针前后的纱嘴移动行在 16 左右、画布内的空格紧贴 13，跟编织行一样；画布外不写、不加宽。起针里的 16 仍由 13 夹住。";
  }
  rules.flip_palette =
    "颜色是 DATFile.getDefaultPalette(img_order=True) 的全部 256 色。6 为 #00FFFF，7 为 #FFFFFF，8 为 #4A8999，9 为 #6C2490。20 为 #B276B2，21 为 #FCB46C，22 为 #FC9463，24 为 #FCD8FC，30 为 #7373B2，31 为 #90D848，34 为 #EBEBAC。真翻针的 30 用 #7373B2。";
  rules.flip_rails =
    "真翻针行沿用织行功能轨，只改五处：L13 指示为 0，L1 本体为 1，R1 本体为 1，R3 指示为 0，R5 指示为 1。移针的一行（含平衡、整床横移和回座）同样，但 L13 指示按床位为 81（前床）或 82（后床）。0 是功能指示，不是空针。未指定的问号仍空。织行的 L13 仍是 81/82，L1/R1 仍按方向为 6 或 7，有编织时 R3 为 6、R5 为空。纱嘴移动行沿用这套织行功能轨并写入 function_rails：L1 与 R1 的本体按这一步右移为 6、左移为 7，L13 指示恒为 81。";
  rules.knit_frames += " 翻针行和移针行不加 13。";
  if (spec.model !== "Bunny" && rules.decreases) {
    rules.decreases = rules.decreases.replace("其后的移针/翻针不画。", "其后的移针和翻针画成操作行。");
  }
  const rightFrame = origin + opening.geometry.right_frame;
  const flipCount = sequence.filter((item) => item.kind === "flip").length;
  const doc = {
    model: spec.model,
    opening: {
      applied: true,
      n_opening_rows: 34,
      source_width: 10,
      target_width: W,
      opening_canvas: opening.geometry.C,
      placed_at_column: origin,
      needle0_column: needle0Col,
      geometry: opening.geometry,
      function_rails: "copied exactly from the unified opening template; not scaled",
      body_alignment: `garment needles ${minP}..${maxP} occupy columns ${needle0Col + minP}..${needle0Col + maxP}; needle 0 is column ${needle0Col}; opening frames stay on the W=${W} block (right frame column ${rightFrame}); later rows may pass that frame`,
      bind: "opening rows do not bind to the stitch mesh",
      kinds: opening.rows.map((row) => row.kind),
    },
    rules,
    needles,
    column_roles: roles,
    n_rings: layout.termCounts.length,
    n_opening_rows: 34,
    n_knit_rows: visual.length,
    n_flip_rows: flipCount,
    n_transfer_pairs: transfersDrawn,
    n_loop_move_pairs: loopMoves,
    n_step_pairs: stepPairs,
    n_balance_pairs: balances,
    n_two_row_pairs: twoRowPairs,
    n_transfer_rows_omitted: transfersOmitted,
    ...(feederStats
      ? {
          n_transfer_segments: loopMoves + stepPairs + balances + twoRowPairs + feederStats.split + feederStats.walkExtraSegments,
          n_feeder_rows: 2 * (feederStats.split + feederStats.wrappedAll + feederStats.wrappedToward) + feederStats.walkFeederRows,
          n_transfer_splits: feederStats.split,
          n_transfer_wrapped: feederStats.wrappedAll + feederStats.wrappedToward,
          n_transfer_walks: feederStats.walk,
          n_transfer_walk_extra_segments: feederStats.walkExtraSegments,
          n_feeder_walk_rows: feederStats.walkFeederRows,
          n_transfer_clear: feederStats.clear,
          feeder: {
            split: feederStats.split,
            wrapped_all_blocked: feederStats.wrappedAll,
            wrapped_toward: feederStats.wrappedToward,
            clear: feederStats.clear,
            walks: feederStats.walk,
            walk_extra_segments: feederStats.walkExtraSegments,
            walk_feeder_rows: feederStats.walkFeederRows,
            added_feeder_rows: feederStats.walks.reduce((sum, site) => sum + site.addedFeederRows, 0),
            added_transfers: feederStats.walks.reduce((sum, site) => sum + site.addedTransfers, 0),
            axis_shift: needle0Col - Math.max(3, 1 - minP),
            toward: feederStats.toward,
            walk_sites: feederStats.walks,
            cross_bed: feederStats.crossBed,
          },
        }
      : {}),
    n_body_rows: matrix.length - 34,
    n_rows: matrix.length,
    n_cols: canvas,
    row_labels: rowLabels,
    row_winding: windings,
    row_bind: binds,
    row_role: rowRoles,
    bed_row: bedRows,
    function_rails: rails,
    matrix,
  };
  const knit = parseKnitCode(doc);
  const bound = bindKnitCodeStitches(knit, xls, null, null);
  const placedKeys = new Set(placedTucks.map((note) => `${note.bedRow},${note.bed},${note.prev}`));
  const stray = bound.unmatched.filter((cell) => {
    const bedRow = knit.rows[cell.rowIndex]?.bedRow;
    return !placedKeys.has(`${bedRow},${cell.bed},${cell.phys}`);
  });
  if (
    stray.length ||
    bound.byKey.size !== bound.bedTokens ||
    bound.knitCells !== bound.bedTokens + placedTucks.length ||
    bound.unmatched.length !== placedTucks.length
  ) {
    throw new Error(
      `${spec.model} bind ${bound.byKey.size}/${bound.knitCells} tokens ${bound.bedTokens} unmatched ${JSON.stringify(stray.slice(0, 6))}`,
    );
  }
  if (spec.experiment) {
    const found = [];
    for (let index = 34; index < matrix.length; index += 1) {
      matrix[index].forEach((code, col) => {
        if (code === 11 || code === 12) found.push({ col, code, bedRow: bedRows[index] });
      });
    }
    if (found.length !== placedTucks.length) {
      throw new Error(`${spec.model} wrote ${found.length} tucks, expected ${placedTucks.length}`);
    }
    for (const note of placedTucks) {
      const hit = found.find(
        (item) => item.bedRow === note.bedRow && item.col === needle0Col + note.prev && item.code === note.code,
      );
      if (!hit) throw new Error(`${spec.model} missing tuck ${note.bed}${note.prev} on bed row ${note.bedRow}`);
    }
    for (const row of visual) {
      if (!row.turn) continue;
      if (row.tokens[0].code !== (row.bed === "F" ? 1 : 2)) {
        throw new Error(`${spec.model} turn bed row ${row.bedRow} rewrote its first stitch`);
      }
    }
    if (matrix.slice(0, 34).some((row) => row.includes(11) || row.includes(12))) {
      throw new Error(`${spec.model} opening gained a tuck`);
    }
  }
  const xlsTokens = bedKnitTokens(xls).length;
  if (bound.bedTokens !== xlsTokens) throw new Error(`${spec.model} token count`);
  const seenRings = [...ringsUsed].sort((a, b) => a - b);
  const layoutRings = [...Array(layout.termCounts.length).keys()];
  if (seenRings.join(",") !== layoutRings.join(",")) {
    if (!spec.allowPartial || seenRings.some((ring) => !layoutRings.includes(ring))) {
      throw new Error(`${spec.model} rings drawn ${seenRings.join(",")} layout 0..${layout.termCounts.length - 1}`);
    }
    doc.n_rings = seenRings.length ? Math.max(...seenRings) + 1 : 0;
    if (!doc.rules.bed_stop) {
      doc.rules.bed_stop = `官方床图只画到已有的行，不补后面的环。已画第 ${seenRings.map((ring) => ring + 1).join("、")} 环。`;
    }
  }
  if (closeCalls.length) doc.close_calls = closeCalls;
  const flipRows = knit.rows.filter((row) => row.role === "flip");
  if (flipRows.length !== flipCount) throw new Error(`${spec.model} flip row count drifted`);
  for (const row of flipRows) {
    const live = row.cells.filter((code) => code !== 0);
    if (row.winding !== "none" || live.length !== 1 || (live[0] !== 20 && live[0] !== 30) || row.cells.includes(13)) {
      throw new Error(`${spec.model} flip bed row ${row.bedRow} is not one 20 or 30`);
    }
  }
  const transferRows = knit.rows.filter((row) => row.role === "transfer-front" || row.role === "transfer-back");
  const feederDrawn = knit.rows.filter((row) => row.role === "feeder");
  const actions = loopMoves + stepPairs + balances + twoRowPairs;
  const extraSegments = feederStats ? feederStats.split + feederStats.walkExtraSegments : 0;
  if (transferRows.length !== actions + extraSegments) {
    throw new Error(`${spec.model} transfer segments ${transferRows.length} drifted from ${actions} actions plus ${extraSegments} splits`);
  }
  if (feederStats) {
    const wraps = feederStats.wrappedAll + feederStats.wrappedToward;
    if (feederDrawn.length !== 2 * (feederStats.split + wraps) + feederStats.walkFeederRows) {
      throw new Error(`${spec.model} feeder rows ${feederDrawn.length} do not match the splits, wraps, and walks`);
    }
    if (feederStats.clear + feederStats.split + wraps + feederStats.walk !== actions) {
      throw new Error(`${spec.model} feeder classes do not cover every transfer`);
    }
    if (
      doc.n_transfer_segments !== transferRows.length ||
      doc.n_feeder_rows !== feederDrawn.length ||
      doc.n_transfer_splits !== feederStats.split ||
      doc.n_transfer_wrapped !== wraps ||
      doc.n_transfer_walks !== feederStats.walk ||
      doc.n_transfer_walk_extra_segments !== feederStats.walkExtraSegments ||
      doc.n_feeder_walk_rows !== feederStats.walkFeederRows ||
      doc.n_transfer_clear !== feederStats.clear
    ) {
      throw new Error(`${spec.model} feeder counts do not match the drawn rows`);
    }
    for (let index = 34; index < matrix.length; index += 1) {
      const sixteens = matrix[index].filter((code) => code === 16).length;
      const has16 = sixteens > 0;
      if (has16 !== (rowRoles[index] === "feeder")) {
        throw new Error(`${spec.model} row ${index} code 16 and feeder role disagree`);
      }
      if (rowRoles[index] === "feeder") {
        const at = matrix[index].indexOf(16);
        const rails = doc.function_rails[index];
        const body = rails?.L_body?.["1"];
        if (
          sixteens !== 1 ||
          !feederFramesFit(matrix[index], at) ||
          (body !== 6 && body !== 7) ||
          JSON.stringify(rails) !== JSON.stringify(feederFunctionRails(body === 6))
        ) {
          throw new Error(`${spec.model} row ${index} feeder is not a framed 16 with knit-row rails`);
        }
      }
    }
    if (spec.sheetId === "decrease-exp-readable-row-schedule") assertDecreaseFeederSite(doc);
  } else if (feederDrawn.length) {
    throw new Error(`${spec.model} frozen table grew feeder rows`);
  }
  let transferCursor = 0;
  while (transferCursor < transferRows.length) {
    const shiftRow = transferRows[transferCursor];
    const shiftCodes = [...new Set(shiftRow.cells.filter((code) => code !== 0))];
    if (
      shiftRow.winding !== "none" ||
      shiftRow.bind !== false ||
      shiftCodes.length !== 1 ||
      shiftRow.cells.includes(13)
    ) {
      throw new Error(`${spec.model} transfer bed row ${shiftRow.bedRow} is not one operation code`);
    }
    const code = shiftCodes[0];
    const front = code === 6 || code === 7;
    const back = code === 8 || code === 9;
    if (
      (!front && !back) ||
      (front && shiftRow.role !== "transfer-front") ||
      (back && shiftRow.role !== "transfer-back") ||
      !shiftRow.label.startsWith("移针  ")
    ) {
      throw new Error(`${spec.model} rack bed row ${shiftRow.bedRow} is not a single 6/7/8/9 row`);
    }
    transferCursor += 1;
  }
  return {
    doc,
    flipCount,
    transfersDrawn,
    transfersOmitted,
    transferSegments: transferRows.length,
    feederRows: feederDrawn.length,
    feederStats,
    loopMoves,
    stepPairs,
    balances,
    twoRowPairs,
    knitRows: visual.length,
    W,
    minP,
    maxP,
    bound,
    closeCalls,
    canvas,
    tuckNotes,
  };
}

const BUNNY_SPEC = {
  model: "Bunny",
  dir: "cylinder",
  prefix: "faces_ring0_step4",
  sourceBed: "cylinder/faces_ring0_step4_bed.txt",
  bedRel: "cylinder/faces_ring0_step4_bed.txt",
  xlsRel: "cylinder/faces_ring0_step4_bed.xls",
  layoutRel: "cylinder/faces_ring_layout.json",
  bedTxtHash: "061985c9a5b659ff5b6064997741778a8b3249231c817231f4096f2b31034a6d",
  bedXlsHash: "170e217b55d30ad35011d2b45c82e25a2f3fe38d9b7f2662324f1a2d85537335",
  forbidStopped: true,
  pin: { loopMoves: 33, balances: 35 },
};

const OFFICIAL_SPECS = [
  { model: "Standrad Cylinder", dir: "cylinder", prefix: "standrad_cylinder", layoutRel: "cylinder/standrad_cylinder_rings.json" },
  { model: "Increase Cylinder", dir: "increase", prefix: "increase_cylinder" },
  { model: "Decrease Cylinder", dir: "decrease", prefix: "decrease_cylinder" },
  { model: "Thin Cylinder", dir: "thin", prefix: "thin_cylinder" },
  { model: "Fat Cylinder", dir: "fat", prefix: "fat_cylinder" },
  { model: "Dense Standrad Cylinder", dir: "dense-standrad", prefix: "dense_standrad_cylinder" },
  { model: "Dense Increase Cylinder", dir: "dense-increase", prefix: "dense_increase_cylinder" },
  { model: "Dense Decrease Cylinder", dir: "dense-decrease", prefix: "dense_decrease_cylinder" },
  { model: "Dense Thin Cylinder", dir: "dense-thin", prefix: "dense_thin_cylinder" },
  { model: "Dense Fat Cylinder", dir: "dense-fat", prefix: "dense_fat_cylinder" },
].map((spec) => ({
  ...spec,
  sourceBed: `${spec.dir}/${spec.prefix}_bed.txt`,
  bedRel: `${spec.dir}/${spec.prefix}_bed.txt`,
  xlsRel: `${spec.dir}/${spec.prefix}_bed.xls`,
  layoutRel: spec.layoutRel || `${spec.dir}/${spec.prefix}_faces_ring_layout.json`,
  allowPartial: true,
}));

function buildBunny(standrad) {
  return buildOperationTable(standrad, BUNNY_SPEC);
}

function writeOfficial() {
  const standradPath = join(sampleDir, "cylinder/standrad_cylinder_knitcode.json");
  const bunnyPath = join(sampleDir, "cylinder/faces_ring0_knitcode.json");
  const standradBefore = readFileSync(standradPath);
  const bunnyBefore = readFileSync(bunnyPath);
  const standrad = JSON.parse(standradBefore.toString("utf8"));
  const check = buildOpeningMatrix(13);
  check.rows.forEach((row, index) => {
    if (row.matrix.join(",") !== standrad.matrix[index].join(",")) {
      throw new Error(`W=13 opening row ${index} ${row.kind} does not match Standrad`);
    }
  });
  const protectedPaths = new Map();
  protectedPaths.set(bunnyPath, sha256(bunnyBefore));
  const experimentDirs = [
    "official-standrad-readable-row-schedule",
    "official-increase-readable-row-schedule",
    "official-decrease-readable-row-schedule",
    "official-thin-readable-row-schedule",
    "official-fat-readable-row-schedule",
    "official-dense-standrad-readable-row-schedule",
    "official-dense-increase-readable-row-schedule",
    "official-dense-decrease-readable-row-schedule",
    "official-dense-thin-readable-row-schedule",
    "official-dense-fat-readable-row-schedule",
    "official-bunny-readable-row-schedule",
  ];
  for (const dirName of experimentDirs) {
    const path = join(root, "experiments", dirName, "exp-knitcode.json");
    protectedPaths.set(path, sha256(readFileSync(path)));
  }
  const untouched = [];
  for (const spec of OFFICIAL_SPECS) {
    for (const rel of [spec.bedRel, spec.xlsRel, spec.layoutRel, `${spec.dir}/${spec.prefix}.dat`, `${spec.dir}/${spec.prefix}.k`]) {
      const path = join(sampleDir, rel);
      if (existsSync(path)) untouched.push(path);
    }
  }
  untouched.push(join(sampleDir, "cylinder/faces_ring0_step4_bed.txt"));
  untouched.push(join(sampleDir, "cylinder/faces_ring0_step4_bed.xls"));
  untouched.push(join(sampleDir, "cylinder/faces_ring0_v2.dat"));
  untouched.push(join(sampleDir, "cylinder/faces_ring0_v2.k"));
  const before = new Map(untouched.map((path) => [path, sha256(readFileSync(path))]));
  const bunnyBuilt = buildBunny(standrad);
  const bunnyText = `${JSON.stringify(bunnyBuilt.doc, null, 2)}\n`;
  if (sha256(bunnyText) !== sha256(bunnyBefore)) throw new Error("Official Bunny knit code would change");
  for (const spec of OFFICIAL_SPECS) {
    const built = buildOperationTable(standrad, spec);
    const text = `${JSON.stringify(built.doc, null, 2)}\n`;
    writeFileSync(join(sampleDir, spec.dir, `${spec.prefix}_knitcode.json`), text);
    console.log(
      `${spec.model}: opening 34 + knit ${built.knitRows} + flip ${built.flipCount} + one-row ${built.loopMoves + built.stepPairs + built.balances - built.twoRowPairs} + two-row ${built.twoRowPairs * 2} = ${built.doc.n_rows}; loop ${built.loopMoves} step ${built.stepPairs} balance ${built.balances} two-row ${built.twoRowPairs} omitted ${built.transfersOmitted}; needles ${built.minP}..${built.maxP}; cols ${built.canvas}; rings ${built.doc.n_rings}`,
    );
    if (built.closeCalls.length) console.log(built.closeCalls.map((line) => `  ${line}`).join("\n"));
  }
  for (const [path, hash] of protectedPaths) {
    if (sha256(readFileSync(path)) !== hash) throw new Error(`protected knit code changed: ${path}`);
  }
  for (const [path, hash] of before) {
    if (sha256(readFileSync(path)) !== hash) throw new Error(`official bed asset changed: ${path}`);
  }
  console.log("no dense-bunny knit code: the repo has no official Dense Bunny bed");
}

function writeBunny() {
  const standradPath = join(sampleDir, "cylinder/standrad_cylinder_knitcode.json");
  const standradBefore = readFileSync(standradPath);
  const standrad = JSON.parse(standradBefore.toString("utf8"));
  const check = buildOpeningMatrix(13);
  check.rows.forEach((row, index) => {
    if (row.matrix.join(",") !== standrad.matrix[index].join(",")) {
      throw new Error(`W=13 opening row ${index} ${row.kind} does not match Standrad`);
    }
  });
  const official = new Map();
  official.set(standradPath, sha256(standradBefore));
  for (const spec of MODELS) {
    const path = join(sampleDir, spec.dir, `${spec.prefix}_knitcode.json`);
    official.set(path, sha256(readFileSync(path)));
  }
  const built = buildBunny(standrad);
  const outPath = join(sampleDir, "cylinder/faces_ring0_knitcode.json");
  writeFileSync(outPath, `${JSON.stringify(built.doc, null, 2)}\n`);
  for (const [path, hash] of official) {
    if (sha256(readFileSync(path)) !== hash) throw new Error(`official knit code changed: ${path}`);
  }
  const flips = built.doc.row_labels.filter((label) => label.includes("翻针  "));
  const moves = built.doc.row_labels.filter((label) => label.startsWith("移针"));
  console.log(
    `Bunny: opening 34 + knit ${built.knitRows} + flip ${built.flipCount} + transfer ${moves.length} = ${built.doc.n_rows} rows; ${built.loopMoves} loop-move pairs + ${built.balances} balance pairs; omitted ${built.transfersOmitted}; needles ${built.minP}..${built.maxP}; cols ${built.doc.n_cols}; bind ${built.bound.knitCells}`,
  );
  console.log(flips.join("\n"));
  console.log(moves.filter((label) => !label.startsWith("移针回翻")).join("\n"));
}

const invokedDirectly = process.argv[1]?.endsWith("build-knitcodes.mjs");
if (invokedDirectly) {
  if (process.argv.includes("--experiments")) buildExperiments();
  else if (process.argv.includes("--bunny")) writeBunny();
  else if (process.argv.includes("--official")) writeOfficial();
  else main();
}
