/**
 * Dense Thin transfer optimizer.
 *
 * The official schedule balances the beds after every increase or decrease.
 * Those racks mostly cancel. Between knits the net move on each bed is one
 * direction and does not cross, so the same yarn sets can be seated with a
 * parallel ±1 sweep plus the net flips. Yarn-feeder splits stay the official
 * planTransfer (#184 / #186). A gap is replaced only when the expanded row
 * count is strictly smaller and the replay matches the official yarn sets.
 *
 *   node scripts/optimize-dense-thin.mjs
 *   node scripts/optimize-dense-thin.mjs --check
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { knitDatMatrix, parseKnitCode } from "../src/knit-code.js";
import { feederFunctionRails, paintFeederFrames, planTransfer, sourceBlocked } from "./build-knitcodes.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHEET_PATH = join(root, "experiments/official-dense-thin-readable-row-schedule/exp-readable-map.json");
const OFFICIAL_PATH = join(root, "experiments/official-dense-thin-readable-row-schedule/exp-knitcode.json");
const OUT_DIR = join(root, "experiments/dense-thin-optimized");
const OUT_JSON = join(OUT_DIR, "exp-knitcode.json");
const OUT_REPORT = join(OUT_DIR, "validation-report.json");
const OUT_DAT = join(root, "public/knitcode-dat/dense-thin-optimized.dat");

const RACK = {
  "F-1": { code: 6, name: "前床左移", role: "transfer-front" },
  F1: { code: 7, name: "前床右移", role: "transfer-front" },
  "B-1": { code: 8, name: "后床左移", role: "transfer-back" },
  B1: { code: 9, name: "后床右移", role: "transfer-back" },
};

function deltaOf(token) {
  if (typeof token === "string" && token.endsWith("←")) return -1;
  if (typeof token === "string" && token.endsWith("→")) return 1;
  return null;
}

function findRoot(owner, id) {
  const seen = new Set();
  let at = id;
  while (owner.get(at) != null && owner.get(at) !== at) {
    if (seen.has(at)) break;
    seen.add(at);
    at = owner.get(at);
  }
  return at;
}

function loadGaps(sheet) {
  const live = new Map();
  const deleted = new Set();
  const gaps = [];
  let cur = null;
  for (const row of sheet) {
    if (row.kind === "knit") {
      if (cur && cur.ops.length) {
        cur.end = new Map([...live].map(([id, v]) => [id, { bed: v.bed, phys: v.phys, hole: v.hole }]));
        gaps.push(cur);
      }
      for (const cell of row.cells) {
        const id = cell.id;
        if (!live.has(id) && !deleted.has(id)) live.set(id, { bed: cell.bed, phys: cell.phys, hole: true });
        const got = live.get(id);
        if (!got || got.bed !== cell.bed || got.phys !== cell.phys) {
          throw new Error(`knit sheet ${row.index} id ${id} drifted`);
        }
        got.hole = false;
      }
      cur = {
        start: new Map(
          [...live].filter(([, v]) => !v.hole).map(([id, v]) => [id, { bed: v.bed, phys: v.phys }]),
        ),
        knitSheet: row.index,
        knitCourse: row.course,
        ops: [],
        merges: [],
      };
      continue;
    }
    if (!cur) continue;
    const moves = row.cells.filter((cell) => deltaOf(cell.token) != null);
    const flips = row.cells.filter((cell) => cell.token === "⬆" || cell.token === "⬇");
    for (const cell of row.cells) {
      if (!live.has(cell.id) && !deleted.has(cell.id)) {
        live.set(cell.id, { bed: cell.bed, phys: cell.phys, hole: true });
      }
    }
    cur.ops.push(row.index);
    if (cur.opCourse == null) cur.opCourse = row.course;
    if (moves.length) {
      const delta = deltaOf(moves[0].token);
      const ordered = [...moves].sort((a, b) => (delta > 0 ? b.phys - a.phys : a.phys - b.phys));
      for (const cell of ordered) {
        const st = live.get(cell.id);
        const dest = st.phys + delta;
        const occ = [...live].find(([id, v]) => id !== cell.id && v.bed === st.bed && v.phys === dest);
        if (cell.stacked) {
          if (!occ) throw new Error(`sheet ${row.index} stack ${cell.id} has no landing`);
          cur.merges.push([cell.id, occ[0]]);
          live.delete(cell.id);
          deleted.add(cell.id);
        } else {
          if (occ) throw new Error(`sheet ${row.index} ${st.bed}${st.phys} hits ${occ[0]}`);
          st.phys = dest;
        }
      }
    }
    for (const cell of flips) {
      const st = live.get(cell.id);
      const other = st.bed === "F" ? "B" : "F";
      const occ = [...live].find(([, v]) => v.bed === other && v.phys === st.phys);
      if (cell.stacked) {
        if (!occ) throw new Error(`sheet ${row.index} flip stack ${cell.id} has no landing`);
        cur.merges.push([cell.id, occ[0]]);
        live.delete(cell.id);
        deleted.add(cell.id);
      } else {
        if (occ) throw new Error(`sheet ${row.index} flip hits ${occ[0]}`);
        st.bed = other;
      }
    }
  }
  if (cur && cur.ops.length) {
    cur.end = new Map([...live].map(([id, v]) => [id, { bed: v.bed, phys: v.phys, hole: v.hole }]));
    gaps.push(cur);
  }
  return gaps;
}

function targetsOf(gap) {
  const owner = new Map();
  for (const id of gap.start.keys()) owner.set(id, id);
  for (const [src, dst] of gap.merges) {
    owner.set(src, findRoot(owner, dst));
    const left = findRoot(owner, src);
    const right = findRoot(owner, dst);
    if (left !== right) owner.set(left, right);
  }
  const target = new Map();
  const groups = new Map();
  for (const [id, start] of gap.start) {
    const root = findRoot(owner, id);
    const end = gap.end.get(root);
    if (!end) throw new Error(`course ${gap.opCourse} lost carrier ${root} of ${id}`);
    const needle = `${end.bed}${end.phys}`;
    target.set(id, { bed: end.bed, phys: end.phys });
    if (!groups.has(needle)) groups.set(needle, { bed: end.bed, phys: end.phys, ids: new Set() });
    groups.get(needle).ids.add(id);
    if (start.bed !== end.bed || start.phys !== end.phys) {
      /* moved */
    }
  }
  return { target, groups };
}

function pieceDist(piece) {
  return (piece.bed === piece.target.bed ? 0 : 1) + Math.abs(piece.phys - piece.target.phys);
}

function pieceAt(pieces, bed, phys) {
  return pieces.find((piece) => piece.bed === bed && piece.phys === phys) || null;
}

function canStack(mover, occ, bed, phys) {
  return Boolean(
    occ &&
      mover.target.bed === bed &&
      mover.target.phys === phys &&
      occ.target.bed === bed &&
      occ.target.phys === phys &&
      occ.bed === bed &&
      occ.phys === phys &&
      pieceDist(occ) === 0,
  );
}

function selectLegal(pieces, bed, delta, cands) {
  let selected = [...cands];
  const badOf = (sel) => {
    const bad = new Set();
    const destOwner = new Map();
    const selSet = new Set(sel);
    for (const piece of sel) {
      const dest = piece.phys + delta;
      if (destOwner.has(dest)) {
        bad.add(piece);
        bad.add(destOwner.get(dest));
      } else destOwner.set(dest, piece);
    }
    for (const piece of sel) {
      const dest = piece.phys + delta;
      const occ = pieceAt(pieces, bed, dest);
      if (!occ || occ === piece) continue;
      if (selSet.has(occ)) continue;
      if (canStack(piece, occ, bed, dest)) continue;
      bad.add(piece);
    }
    return [...bad];
  };
  for (let guard = 0; guard < 100 && selected.length; guard += 1) {
    const bad = badOf(selected);
    if (!bad.length) return selected;
    bad.sort((a, b) => Math.abs(a.target.phys - a.phys) - Math.abs(b.target.phys - b.phys) || a.phys - b.phys || a.minId - b.minId);
    const victim = bad[0];
    selected = selected.filter((piece) => piece !== victim);
  }
  return [];
}

function applyRack(pieces, bed, delta, selected) {
  const sel = new Set(selected);
  const stacks = [];
  const moves = [];
  for (const piece of selected) {
    const dest = piece.phys + delta;
    const occ = pieceAt(pieces, bed, dest);
    if (occ && !sel.has(occ)) {
      if (!canStack(piece, occ, bed, dest)) {
        throw new Error(`${bed}${piece.phys}→${bed}${dest} is blocked by ${occ.minId}`);
      }
      stacks.push([piece, occ]);
    } else moves.push(piece);
  }
  for (const [piece, occ] of stacks) {
    for (const id of piece.ids) occ.ids.add(id);
    const index = pieces.indexOf(piece);
    if (index < 0) throw new Error("stacked piece missing");
    pieces.splice(index, 1);
  }
  for (const piece of moves) piece.phys += delta;
  const seen = new Set();
  for (const piece of pieces) {
    const key = `${piece.bed}${piece.phys}`;
    if (seen.has(key)) throw new Error(`two loops on ${key}`);
    seen.add(key);
  }
}

function applyFlip(pieces, fromBed, selected) {
  const destBed = fromBed === "F" ? "B" : "F";
  const sel = new Set(selected);
  const stacks = [];
  const moves = [];
  for (const piece of selected) {
    const occ = pieceAt(pieces, destBed, piece.phys);
    if (occ && !sel.has(occ)) {
      if (!canStack(piece, occ, destBed, piece.phys)) {
        throw new Error(`flip ${fromBed}${piece.phys} is blocked`);
      }
      stacks.push([piece, occ]);
    } else moves.push(piece);
  }
  for (const [piece, occ] of stacks) {
    for (const id of piece.ids) occ.ids.add(id);
    pieces.splice(pieces.indexOf(piece), 1);
  }
  for (const piece of moves) piece.bed = destBed;
  const seen = new Set();
  for (const piece of pieces) {
    const key = `${piece.bed}${piece.phys}`;
    if (seen.has(key)) throw new Error(`two loops on ${key}`);
    seen.add(key);
  }
}

function actionsFor(pieces) {
  const out = [];
  for (const fromBed of ["F", "B"]) {
    const group = [];
    for (const piece of pieces) {
      if (piece.bed !== fromBed || piece.bed === piece.target.bed) continue;
      const destBed = fromBed === "F" ? "B" : "F";
      const occ = pieceAt(pieces, destBed, piece.phys);
      if (!occ || canStack(piece, occ, destBed, piece.phys)) group.push(piece);
    }
    if (group.length) out.push({ kind: "flip", fromBed, selected: group, gain: group.length });
  }
  for (const bed of ["F", "B"]) {
    for (const delta of [-1, 1]) {
      const cands = [];
      for (const piece of pieces) {
        if (piece.bed !== bed) continue;
        const need = piece.target.phys - piece.phys;
        if (!need) continue;
        if (Math.sign(need) !== delta) continue;
        cands.push(piece);
      }
      if (!cands.length) continue;
      const selected = selectLegal(pieces, bed, delta, cands);
      if (selected.length) out.push({ kind: "rack", bed, delta, selected, gain: selected.length });
    }
  }
  return out;
}

function clonePieces(pieces) {
  return pieces.map((piece) => ({
    ids: new Set(piece.ids),
    bed: piece.bed,
    phys: piece.phys,
    target: piece.target,
    minId: piece.minId,
  }));
}

function planPieces(pieces) {
  const rows = [];
  const working = clonePieces(pieces);
  for (let guard = 0; guard < 80; guard += 1) {
    if (working.every((piece) => pieceDist(piece) === 0)) return { pieces: working, rows };
    const options = actionsFor(working);
    if (!options.length) return { pieces: null, rows };
    const best = options.reduce((a, b) => (b.gain > a.gain ? b : a));
    if (best.kind === "rack") {
      const sources = best.selected.map((piece) => piece.phys).sort((a, b) => a - b);
      rows.push({ kind: "rack", bed: best.bed, delta: best.delta, sources });
      applyRack(working, best.bed, best.delta, best.selected);
    } else {
      const sources = best.selected.map((piece) => piece.phys).sort((a, b) => a - b);
      rows.push({ kind: "flip", from: best.fromBed, sources });
      applyFlip(working, best.fromBed, best.selected);
    }
  }
  return { pieces: null, rows };
}

function groupsMatch(pieces, groups) {
  const got = new Map();
  for (const piece of pieces) {
    if (piece.bed !== piece.target.bed || piece.phys !== piece.target.phys) return "a loop stopped short of its needle";
    const key = `${piece.bed}${piece.phys}`;
    if (got.has(key)) return `two groups still share ${key}`;
    got.set(key, piece.ids);
  }
  if (got.size !== groups.size) return "needle count differs";
  for (const group of groups.values()) {
    const key = `${group.bed}${group.phys}`;
    const ids = got.get(key);
    if (!ids || ids.size !== group.ids.size || [...group.ids].some((id) => !ids.has(id))) {
      return `${key} does not hold the official loops`;
    }
  }
  return null;
}

function spanText(bed, sources) {
  const runs = [];
  let start = sources[0];
  let prev = sources[0];
  for (const phys of sources.slice(1)) {
    if (phys === prev + 1) {
      prev = phys;
      continue;
    }
    runs.push(start === prev ? `${bed}${start}` : `${bed}${start}…${bed}${prev}`);
    start = phys;
    prev = phys;
  }
  runs.push(start === prev ? `${bed}${start}` : `${bed}${start}…${bed}${prev}`);
  return runs.join("、");
}

function feederFromKnitRow(row, winding, needle0) {
  const stitches = [];
  row.forEach((code, col) => {
    if (code === 1 || code === 11 || code === 2 || code === 12) {
      stitches.push({ bed: code === 1 || code === 11 ? "F" : "B", phys: col - needle0 });
    }
  });
  if (!stitches.length) throw new Error("knit row has no stitch");
  const bed = stitches[0].bed;
  if (stitches.some((stitch) => stitch.bed !== bed)) throw new Error("knit row mixes beds");
  const toRight = winding === "ccw" ? bed === "F" : bed === "B";
  const phys = stitches.map((stitch) => stitch.phys);
  const extreme = toRight ? Math.max(...phys) : Math.min(...phys);
  return { stop: extreme + (toRight ? 1 : -1), bed, residualRight: toRight };
}

function piecesFrom(start, target) {
  return [...start].map(([id, pos]) => ({
    ids: new Set([id]),
    bed: pos.bed,
    phys: pos.phys,
    target: target.get(id),
    minId: id,
  }));
}

function replay(parts, pieces) {
  for (const part of parts) {
    if (part.kind === "feeder") continue;
    if (part.kind === "flip") {
      const selected = part.sources.map((phys) => {
        const piece = pieceAt(pieces, part.from, phys);
        if (!piece) throw new Error(`flip ${part.from}${phys} has no loop`);
        return piece;
      });
      applyFlip(pieces, part.from, selected);
      continue;
    }
    const selected = part.sources.map((phys) => {
      const piece = pieceAt(pieces, part.bed, phys);
      if (!piece) throw new Error(`rack ${part.bed}${phys} has no loop`);
      return piece;
    });
    applyRack(pieces, part.bed, part.delta, selected);
  }
}

function feederPart(feeder, from, to, course) {
  if (Math.abs(to - from) !== 1) throw new Error(`course ${course} feeder step ${from}→${to} is not one needle`);
  return {
    kind: "feeder",
    from,
    park: to,
    at: from,
    rest: feeder.stop,
    feederBed: feeder.bed,
    course,
  };
}

function sourceInside(park, sources) {
  if (!sources.length) return false;
  return park >= Math.min(...sources) && park <= Math.max(...sources);
}

/** A flip moves no rack, but a blocked source still cannot pass under the feeder. */
function expandFlip(row, feeder, course) {
  const sources = [...row.sources];
  const blocked = sources.filter((source) => sourceBlocked(source, feeder));
  const plain = [{ kind: "flip", from: row.from, sources, course }];
  if (!blocked.length) return plain;
  const step = feeder.residualRight ? -1 : 1;
  const park = feeder.stop + step;
  const flip = (needles) => ({ kind: "flip", from: row.from, sources: [...needles].sort((a, b) => a - b), course });
  if (!sourceInside(park, sources)) {
    return [feederPart(feeder, feeder.stop, park, course), flip(sources), feederPart(feeder, park, feeder.stop, course)];
  }
  const clear = sources.filter((source) => (step > 0 ? source < park : source > park));
  const ahead = sources.filter((source) => (step > 0 ? source >= park : source <= park));
  if (!ahead.length) throw new Error(`course ${course} flip step-back has no remaining sources`);
  const parts = [feederPart(feeder, feeder.stop, park, course)];
  if (clear.length) parts.push(flip(clear));
  let at = park;
  const back = -step;
  const far = step > 0 ? Math.max(...ahead) : Math.min(...ahead);
  const cleared = (pos) => !ahead.includes(pos) && ahead.every((source) => (step > 0 ? source > pos : source < pos));
  while (!cleared(at)) {
    const next = at + back;
    if ((step > 0 ? next >= far : next <= far) || parts.length > ahead.length + 4) {
      throw new Error(`course ${course} flip retreat does not clear the feeder`);
    }
    parts.push(feederPart(feeder, at, next, course));
    at = next;
  }
  parts.push(flip(ahead));
  if (at !== feeder.stop) parts.push(feederPart(feeder, at, feeder.stop, course));
  return parts;
}

function expandLogical(logical, feeder, course) {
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
  const parts = [];
  for (const row of logical) {
    if (row.kind === "flip") {
      let pos = feeder.stop;
      for (const part of expandFlip(row, feeder, course)) {
        if (part.kind === "feeder") {
          if (part.from !== pos) throw new Error(`course ${course} feeder jumps ${pos}→${part.from}`);
          pos = part.park;
        } else if (part.sources.includes(pos)) {
          throw new Error(`course ${course} flips ${row.from}${pos} under the feeder`);
        }
        parts.push(part);
      }
      if (pos !== feeder.stop) throw new Error(`course ${course} leaves the feeder at ${pos} after a flip`);
      continue;
    }
    const rack = RACK[`${row.bed}${row.delta}`];
    const item = {
      kind: "transfer",
      bedRow: course,
      course,
      dir: "X",
      word: "合并",
      shift: { bed: row.bed, delta: row.delta, code: rack.code, name: rack.name },
      sources: [...row.sources],
    };
    const expanded = planTransfer(item, feeder, stats);
    let pos = feeder.stop;
    for (const part of expanded) {
      if (part.kind === "feeder") {
        if (part.from !== pos) throw new Error(`course ${course} feeder jumps ${pos}→${part.from}`);
        if (Math.abs(part.park - part.from) !== 1) throw new Error(`course ${course} feeder step is not one needle`);
        pos = part.park;
        parts.push({
          kind: "feeder",
          from: part.from,
          park: part.park,
          at: part.at,
          rest: part.rest,
          feederBed: part.feederBed,
          course,
        });
        continue;
      }
      for (const source of part.sources) {
        if (source === pos) throw new Error(`course ${course} transfers ${row.bed}${source} under the feeder`);
        if (sourceBlocked(source, feeder) && pos === feeder.stop) {
          throw new Error(`course ${course} transfers blocked ${row.bed}${source} before the feeder moves`);
        }
      }
      parts.push({
        kind: "rack",
        bed: part.shift.bed,
        delta: part.shift.delta,
        code: part.shift.code,
        sources: [...part.sources],
        course,
      });
    }
    if (pos !== feeder.stop) throw new Error(`course ${course} leaves the feeder at ${pos}`);
  }
  return parts;
}

function isKnitMatrix(row) {
  return row.some((code) => code === 1 || code === 2 || code === 11 || code === 12);
}

function bodyRuns(doc) {
  const bodyEnd = doc.n_rows - doc.n_ending_rows;
  const runs = [];
  for (let index = doc.n_opening_rows; index < bodyEnd; index += 1) {
    const knit = isKnitMatrix(doc.matrix[index]);
    const last = runs[runs.length - 1];
    if (!last || last.knit !== knit) runs.push({ knit, indexes: [index] });
    else last.indexes.push(index);
  }
  return runs;
}

function labelFor(part) {
  const course = part.course;
  if (part.kind === "feeder") {
    const motion =
      part.park === part.rest
        ? `回到停针 ${part.feederBed}${part.rest}`
        : part.from === part.rest
          ? `停针 ${part.feederBed}${part.rest} 移到 ${part.feederBed}${part.park}`
          : `${part.feederBed}${part.from} 移到 ${part.feederBed}${part.park}`;
    return `纱嘴移动  16 · ${motion}（course ${course} 合并，操作行，无方向）`;
  }
  if (part.kind === "flip") {
    const to = part.from === "F" ? "B" : "F";
    const motion = part.sources.map((phys) => `${part.from}${phys}→${to}${phys}`).join("、");
    const name = part.from === "F" ? "前床翻后床" : "后床翻前床";
    return `翻针  ${name} ${motion}（course ${course} 合并，操作行，无方向）`;
  }
  const rack = RACK[`${part.bed}${part.delta}`];
  return `移针  ${rack.name} ${rack.code} · ${spanText(part.bed, part.sources)}（course ${course} 合并，操作行，无方向）`;
}

function paintPart(part, needle0, width) {
  const line = Array(width).fill(0);
  const place = (phys, code) => {
    const col = needle0 + phys;
    if (col < 0 || col >= width) throw new Error(`needle ${phys} falls outside the canvas`);
    if (line[col] !== 0) throw new Error(`needle ${phys} already holds ${line[col]}`);
    line[col] = code;
  };
  if (part.kind === "feeder") {
    place(part.at, 16);
    if (!paintFeederFrames(line, needle0 + part.at)) throw new Error(`feeder ${part.at} has no tight 13`);
    return line;
  }
  if (part.kind === "flip") {
    const code = part.from === "F" ? 20 : 30;
    for (const phys of part.sources) place(phys, code);
    return line;
  }
  for (const phys of part.sources) place(phys, part.code);
  return line;
}

function roleFor(part) {
  if (part.kind === "feeder") return "feeder";
  if (part.kind === "flip") return "flip";
  return RACK[`${part.bed}${part.delta}`].role;
}

function build() {
  const sheet = JSON.parse(readFileSync(SHEET_PATH, "utf8")).sheet;
  const official = JSON.parse(readFileSync(OFFICIAL_PATH, "utf8"));
  const gaps = loadGaps(sheet);
  const runs = bodyRuns(official);
  const opRuns = runs.filter((run) => !run.knit);
  if (opRuns.length !== gaps.length) {
    throw new Error(`official operation runs ${opRuns.length} != sheet gaps ${gaps.length}`);
  }
  const needle0 = official.opening.needle0_column;
  const width = official.n_cols;
  const matrix = [];
  const rowLabels = [];
  const windings = [];
  const binds = [];
  const bedRows = [];
  const rails = [];
  const rowRoles = [];
  const pushOfficial = (index) => {
    matrix.push(official.matrix[index].slice());
    rowLabels.push(official.row_labels[index]);
    windings.push(official.row_winding[index]);
    binds.push(official.row_bind[index]);
    bedRows.push(official.bed_row[index]);
    rails.push(official.function_rails[index]);
    rowRoles.push(official.row_role[index]);
  };
  for (let index = 0; index < official.n_opening_rows; index += 1) pushOfficial(index);

  const reportGaps = [];
  let runCursor = 0;
  let gapCursor = 0;
  for (const run of runs) {
    if (run.knit) {
      for (const index of run.indexes) pushOfficial(index);
      runCursor += 1;
      continue;
    }
    const gap = gaps[gapCursor];
    gapCursor += 1;
    const officialCount = run.indexes.length;
    const first = run.indexes[0];
    const lastKnit = first - 1;
    let replaced = null;
    let reason = "";
    try {
      const { target, groups } = targetsOf(gap);
      const planned = planPieces(piecesFrom(gap.start, target));
      if (!planned.pieces) throw new Error(`stuck after ${planned.rows.length} rows`);
      const mismatch = groupsMatch(planned.pieces, groups);
      if (mismatch) throw new Error(mismatch);
      const feeder = feederFromKnitRow(official.matrix[lastKnit], official.row_winding[lastKnit], needle0);
      const replayPieces = piecesFrom(gap.start, target);
      const parts = expandLogical(planned.rows, feeder, gap.opCourse);
      replay(parts, replayPieces);
      const again = groupsMatch(replayPieces, groups);
      if (again) throw new Error(`after feeder split, ${again}`);
      if (parts.length >= officialCount) {
        reason = `净位移 ${planned.rows.length} 行，加上纱嘴后 ${parts.length} 行，不少于官方 ${officialCount} 行`;
      } else {
        replaced = { parts, logical: planned.rows.length };
      }
    } catch (err) {
      reason = err instanceof Error ? err.message : String(err);
    }
    if (!replaced) {
      for (const index of run.indexes) pushOfficial(index);
      reportGaps.push({
        opCourse: gap.opCourse,
        knitCourse: gap.knitCourse,
        sheetRows: [gap.ops[0], gap.ops[gap.ops.length - 1]],
        officialIndex: [first, run.indexes[run.indexes.length - 1]],
        officialRows: officialCount,
        optimizedRows: officialCount,
        merged: false,
        reason,
      });
      runCursor += 1;
      continue;
    }
    const startIndex = matrix.length;
    for (const part of replaced.parts) {
      matrix.push(paintPart(part, needle0, width));
      rowLabels.push(labelFor(part));
      windings.push("none");
      binds.push(false);
      bedRows.push(null);
      rails.push(part.kind === "feeder" ? feederFunctionRails(part.park > part.from) : null);
      rowRoles.push(roleFor(part));
    }
    reportGaps.push({
      opCourse: gap.opCourse,
      knitCourse: gap.knitCourse,
      sheetRows: [gap.ops[0], gap.ops[gap.ops.length - 1]],
      officialIndex: [first, run.indexes[run.indexes.length - 1]],
      officialRows: officialCount,
      optimizedRows: replaced.parts.length,
      optimizedIndex: [startIndex, matrix.length - 1],
      logicalRows: replaced.logical,
      merged: true,
      reason: "同向不交叉的净位移，省掉逐步平衡和互相抵消的翻针",
    });
    runCursor += 1;
  }
  if (runCursor !== runs.length || gapCursor !== gaps.length) throw new Error("run cursor drifted");
  const bodyEnd = matrix.length;
  for (let index = official.n_rows - official.n_ending_rows; index < official.n_rows; index += 1) pushOfficial(index);

  const knitOfficial = [];
  const knitNext = [];
  for (let index = official.n_opening_rows; index < official.n_rows - official.n_ending_rows; index += 1) {
    if (isKnitMatrix(official.matrix[index])) knitOfficial.push(index);
  }
  for (let index = official.n_opening_rows; index < bodyEnd; index += 1) {
    if (isKnitMatrix(matrix[index])) knitNext.push(index);
  }
  if (knitOfficial.length !== knitNext.length) {
    throw new Error(`knit rows ${knitNext.length} != official ${knitOfficial.length}`);
  }
  for (let k = 0; k < knitOfficial.length; k += 1) {
    const a = knitOfficial[k];
    const b = knitNext[k];
    if (official.matrix[a].join(",") !== matrix[b].join(",")) {
      throw new Error(`knit row ${a} cells differ at optimized ${b}`);
    }
    if (official.row_labels[a] !== rowLabels[b] || official.row_winding[a] !== windings[b]) {
      throw new Error(`knit row ${a} label differs`);
    }
    if (official.bed_row[a] !== bedRows[b] || official.row_bind[a] !== binds[b]) {
      throw new Error(`knit row ${a} bed binding differs`);
    }
  }
  const openingSame = official.matrix.slice(0, 34).every((row, index) => row.join(",") === matrix[index].join(","));
  const endingStart = official.n_rows - official.n_ending_rows;
  const endingSame = official.matrix.slice(endingStart).every((row, index) => row.join(",") === matrix[bodyEnd + index].join(","));
  if (!openingSame || !endingSame) throw new Error("opening or ending matrix changed");

  const countRole = (role) => rowRoles.filter((item) => item === role).length;
  const nFlip = countRole("flip");
  const nTransfer = countRole("transfer-front") + countRole("transfer-back");
  const nFeeder = countRole("feeder");
  const doc = {
    model: "Dense Thin Cylinder 实验（合并移针）",
    optimization: {
      baseline: "experiments/official-dense-thin-readable-row-schedule/exp-knitcode.json",
      baseline_n_rows: official.n_rows,
      baseline_body_rows: official.n_body_rows,
      method:
        "Between knits, seat the official yarn sets with parallel one-needle racks. Same-bed moves in one gap do not cross and share one direction, so stepwise balance racks cancel. A flip stays only when the loop's bed actually changes. Feeder 16 splits use the official planner. A gap stays official when the expanded program is not shorter.",
      gaps: reportGaps,
    },
    opening: official.opening,
    rules: {
      ...official.rules,
      optimized_transfers:
        "优化表只改 Dense Thin 主体里、两次编织之间的移针和翻针。每一课织行（含吊目 11/12）、开头和收尾的格子与官方相同。合并后的移针仍是 6/7/8/9 的一针横移，翻针仍是 20/30。纱嘴 16 沿用官方拆行。标成「合并」的行是净位移，不是逐步平衡。",
    },
    needles: official.needles,
    column_roles: official.column_roles,
    n_rings: official.n_rings,
    n_opening_rows: official.n_opening_rows,
    n_knit_rows: official.n_knit_rows,
    n_flip_rows: nFlip,
    n_transfer_segments: nTransfer,
    n_feeder_rows: nFeeder,
    n_body_rows: bodyEnd - official.n_opening_rows,
    n_rows: matrix.length,
    n_cols: width,
    row_labels: rowLabels,
    row_winding: windings,
    row_bind: binds,
    row_role: rowRoles,
    bed_row: bedRows,
    function_rails: rails,
    matrix,
    n_ending_rows: official.n_ending_rows,
    n_ending_part1: official.n_ending_part1,
    n_ending_part2: official.n_ending_part2,
    ending: official.ending,
  };
  if (doc.n_rows !== doc.n_opening_rows + doc.n_body_rows + doc.n_ending_rows) {
    throw new Error("row equation does not add up");
  }
  if (doc.n_knit_rows + nFlip + nTransfer + nFeeder !== doc.n_body_rows) {
    throw new Error("body rows are not knit + flip + transfer + feeder");
  }
  return { doc, reportGaps, official };
}

function writeDat(doc) {
  const knit = parseKnitCode(doc);
  if (!knit) throw new Error("optimized table did not parse");
  const matrix = knitDatMatrix(knit);
  if (matrix.length !== knit.rows.length) throw new Error("dat row count drifted");
  const payload = join(OUT_DIR, ".dat-job.json");
  writeFileSync(payload, JSON.stringify([{ path: OUT_DAT, matrix }]));
  const result = spawnSync("python3", [join(root, "scripts/save_knitcode_dat.py"), payload], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PYTHONPATH: join(root, "scripts") },
  });
  if (result.status !== 0) throw new Error("DAT export failed");
}

function canonical(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function main() {
  const check = process.argv.includes("--check");
  const { doc, reportGaps } = build();
  const text = canonical(doc);
  const report = {
    baseline_n_rows: 712,
    optimized_n_rows: doc.n_rows,
    rows_removed: 712 - doc.n_rows,
    merged_gaps: reportGaps.filter((gap) => gap.merged),
    unchanged_gaps: reportGaps.filter((gap) => !gap.merged),
  };
  if (check) {
    const have = readFileSync(OUT_JSON, "utf8");
    if (have !== text) throw new Error("exp-knitcode.json is stale; rerun scripts/optimize-dense-thin.mjs");
    const haveReport = readFileSync(OUT_REPORT, "utf8");
    if (haveReport !== `${JSON.stringify(report, null, 2)}\n`) {
      throw new Error("validation-report.json is stale");
    }
    console.log(`optimized Dense Thin ok: ${doc.n_rows} rows, ${report.rows_removed} fewer than official`);
    return;
  }
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_JSON, text);
  writeFileSync(OUT_REPORT, `${JSON.stringify(report, null, 2)}\n`);
  writeDat(doc);
  const merged = report.merged_gaps
    .map(
      (gap) =>
        `  course ${gap.opCourse}: official idx ${gap.officialIndex[0]}–${gap.officialIndex[1]} (${gap.officialRows}) → idx ${gap.optimizedIndex[0]}–${gap.optimizedIndex[1]} (${gap.optimizedRows})`,
    )
    .join("\n");
  const kept = report.unchanged_gaps
    .map((gap) => `  course ${gap.opCourse}: idx ${gap.officialIndex[0]}–${gap.officialIndex[1]} (${gap.officialRows}) ${gap.reason}`)
    .join("\n");
  console.log(`wrote ${doc.n_rows} rows (−${report.rows_removed})\nmerged:\n${merged}\nkept:\n${kept}`);
  console.log(`sha ${createHash("sha256").update(text).digest("hex")}`);
}

main();
