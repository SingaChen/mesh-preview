/**
 * Dense Thin three-stage knitcode pipeline.
 *
 * 1.0 基础 — official 移针 / 翻针 / 平衡 / 整床横移 / 回座 between knits, with
 *     every 纱嘴 16 removed and feeder-split segments of the same 床图 row
 *     joined back into that one row. No merging across bed rows.
 * 2.0 合并 — shortest V-bed plan for each gap (6/7/8/9 and flip 20/30 only).
 *     No code 16. Loops are not stacked except when an official decrease
 *     lands on its own target needle, and none are dropped.
 * 3.0 纱嘴 — feeder rules applied to the merged plan. 16s are recomputed
 *     from those source needles. The row count that matters is the count
 *     after the feeder is applied, so a longer logical plan replaces 2.0
 *     when its expanded table is shorter. Recorded in the validation report.
 *
 * Legacy experiments/dense-thin-optimized (629 rows, #187) is left on disk
 * for comparison. It is not a stage of this pipeline.
 *
 *   node scripts/optimize-dense-thin.mjs
 *   node scripts/optimize-dense-thin.mjs --check
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { knitDatMatrix, parseKnitCode } from "../src/knit-code.js";
import { feederFunctionRails, paintFeederFrames, planTransfer, sourceBlocked } from "./build-knitcodes.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHEET_PATH = join(root, "experiments/official-dense-thin-readable-row-schedule/exp-readable-map.json");
const OFFICIAL_PATH = join(root, "experiments/official-dense-thin-readable-row-schedule/exp-knitcode.json");
const LEGACY_REPORT = join(root, "experiments/dense-thin-optimized/validation-report.json");

const STAGES = [
  {
    id: "v1",
    label: "1.0",
    dir: join(root, "experiments/dense-thin-v1"),
    dat: join(root, "public/knitcode-dat/dense-thin-v1.dat"),
  },
  {
    id: "v2",
    label: "2.0",
    dir: join(root, "experiments/dense-thin-v2"),
    dat: join(root, "public/knitcode-dat/dense-thin-v2.dat"),
  },
  {
    id: "v3",
    label: "3.0",
    dir: join(root, "experiments/dense-thin-v3"),
    dat: join(root, "public/knitcode-dat/dense-thin-v3.dat"),
  },
];

const RACK = {
  "F-1": { code: 6, name: "前床左移", role: "transfer-front" },
  F1: { code: 7, name: "前床右移", role: "transfer-front" },
  "B-1": { code: 8, name: "后床左移", role: "transfer-back" },
  B1: { code: 9, name: "后床右移", role: "transfer-back" },
};

const CODE_MOVE = {
  6: { bed: "F", delta: -1, name: "前床左移", role: "transfer-front" },
  7: { bed: "F", delta: 1, name: "前床右移", role: "transfer-front" },
  8: { bed: "B", delta: -1, name: "后床左移", role: "transfer-back" },
  9: { bed: "B", delta: 1, name: "后床右移", role: "transfer-back" },
};

const NODE_CAP = 250000;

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
        cur.end = new Map([...live].map(([id, value]) => [id, { bed: value.bed, phys: value.phys, hole: value.hole }]));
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
        start: new Map([...live].filter(([, value]) => !value.hole).map(([id, value]) => [id, { bed: value.bed, phys: value.phys }])),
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
        const state = live.get(cell.id);
        const dest = state.phys + delta;
        const occ = [...live].find(([id, value]) => id !== cell.id && value.bed === state.bed && value.phys === dest);
        if (cell.stacked) {
          if (!occ) throw new Error(`sheet ${row.index} stack ${cell.id} has no landing`);
          cur.merges.push([cell.id, occ[0]]);
          live.delete(cell.id);
          deleted.add(cell.id);
        } else {
          if (occ) throw new Error(`sheet ${row.index} ${state.bed}${state.phys} hits ${occ[0]}`);
          state.phys = dest;
        }
      }
    }
    for (const cell of flips) {
      const state = live.get(cell.id);
      const other = state.bed === "F" ? "B" : "F";
      const occ = [...live].find(([, value]) => value.bed === other && value.phys === state.phys);
      if (cell.stacked) {
        if (!occ) throw new Error(`sheet ${row.index} flip stack ${cell.id} has no landing`);
        cur.merges.push([cell.id, occ[0]]);
        live.delete(cell.id);
        deleted.add(cell.id);
      } else {
        if (occ) throw new Error(`sheet ${row.index} flip hits ${occ[0]}`);
        state.bed = other;
      }
    }
  }
  if (cur && cur.ops.length) {
    cur.end = new Map([...live].map(([id, value]) => [id, { bed: value.bed, phys: value.phys, hole: value.hole }]));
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
  const groups = new Map();
  const target = new Map();
  for (const [id, start] of gap.start) {
    const root = findRoot(owner, id);
    const end = gap.end.get(root);
    if (!end || end.hole) throw new Error(`course ${gap.opCourse} lost carrier ${root} of ${id}`);
    target.set(id, { bed: end.bed, phys: end.phys });
    const needle = `${end.bed}${end.phys}`;
    if (!groups.has(needle)) groups.set(needle, { bed: end.bed, phys: end.phys, ids: new Set() });
    groups.get(needle).ids.add(id);
    void start;
  }
  return { target, groups };
}

function pieceDist(piece) {
  return (piece.bed === piece.target.bed ? 0 : 1) + Math.abs(piece.phys - piece.target.phys);
}

function maxDist(pieces) {
  let dist = 0;
  for (const piece of pieces) dist = Math.max(dist, pieceDist(piece));
  return dist;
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
    bad.sort(
      (a, b) => Math.abs(a.target.phys - a.phys) - Math.abs(b.target.phys - b.phys) || a.phys - b.phys || a.minId - b.minId,
    );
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
    if (piece.minId < occ.minId) occ.minId = piece.minId;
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
    if (piece.minId < occ.minId) occ.minId = piece.minId;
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

function clonePieces(pieces) {
  return pieces.map((piece) => ({
    ids: new Set(piece.ids),
    bed: piece.bed,
    phys: piece.phys,
    target: piece.target,
    minId: piece.minId,
  }));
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

function stateKey(pieces) {
  return pieces
    .map((piece) => `${[...piece.ids].sort((a, b) => a - b).join("+")}@${piece.bed}${piece.phys}`)
    .sort()
    .join("|");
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

function signature(actions) {
  return actions
    .map((action) =>
      action.kind === "flip" ? `f${action.from}:${action.sources.join(",")}` : `r${action.bed}${action.delta > 0 ? "+" : ""}${action.delta}:${action.sources.join(",")}`,
    )
    .join(";");
}

function maximalActions(pieces) {
  const out = [];
  for (const fromBed of ["F", "B"]) {
    const group = [];
    for (const piece of pieces) {
      if (piece.bed !== fromBed || piece.bed === piece.target.bed) continue;
      const destBed = fromBed === "F" ? "B" : "F";
      const occ = pieceAt(pieces, destBed, piece.phys);
      if (!occ || canStack(piece, occ, destBed, piece.phys)) group.push(piece);
    }
    if (!group.length) continue;
    const sources = group.map((piece) => piece.phys).sort((a, b) => a - b);
    out.push({ kind: "flip", from: fromBed, sources });
  }
  for (const bed of ["F", "B"]) {
    for (const delta of [-1, 1]) {
      const cands = [];
      for (const piece of pieces) {
        if (piece.bed !== bed) continue;
        const need = piece.target.phys - piece.phys;
        if (!need || Math.sign(need) !== delta) continue;
        cands.push(piece);
      }
      if (!cands.length) continue;
      const selected = selectLegal(pieces, bed, delta, cands);
      if (!selected.length) continue;
      const sources = selected.map((piece) => piece.phys).sort((a, b) => a - b);
      out.push({ kind: "rack", bed, delta, sources });
    }
  }
  return out;
}

function applyAction(pieces, action) {
  const next = clonePieces(pieces);
  if (action.kind === "flip") {
    const selected = action.sources.map((phys) => {
      const piece = pieceAt(next, action.from, phys);
      if (!piece) throw new Error(`flip ${action.from}${phys} has no loop`);
      return piece;
    });
    applyFlip(next, action.from, selected);
  } else {
    const selected = action.sources.map((phys) => {
      const piece = pieceAt(next, action.bed, phys);
      if (!piece) throw new Error(`rack ${action.bed}${phys} has no loop`);
      return piece;
    });
    applyRack(next, action.bed, action.delta, selected);
  }
  return next;
}

function better(a, b) {
  if (a.f !== b.f) return a.f < b.f;
  if (a.tie !== b.tie) return a.tie < b.tie;
  return a.seq < b.seq;
}

function heapPush(heap, item) {
  heap.push(item);
  let index = heap.length - 1;
  while (index > 0) {
    const parent = (index - 1) >> 1;
    if (!better(heap[index], heap[parent])) break;
    [heap[index], heap[parent]] = [heap[parent], heap[index]];
    index = parent;
  }
}

function heapPop(heap) {
  const top = heap[0];
  const last = heap.pop();
  if (!heap.length) return top;
  heap[0] = last;
  let index = 0;
  for (;;) {
    let best = index;
    const left = index * 2 + 1;
    const right = left + 1;
    if (left < heap.length && better(heap[left], heap[best])) best = left;
    if (right < heap.length && better(heap[right], heap[best])) best = right;
    if (best === index) break;
    [heap[index], heap[best]] = [heap[best], heap[index]];
    index = best;
  }
  return top;
}

function planFrom(node) {
  const actions = [];
  let cursor = node;
  while (cursor && cursor.action) {
    actions.push(cursor.action);
    cursor = cursor.parent;
  }
  actions.reverse();
  return actions;
}

/**
 * A* over maximal legal waves.
 * `mode` "hops" minimizes logical rows, then feeder rows.
 * `mode` "cost" minimizes feeder rows, then logical rows.
 * The feeder cost of one wave is at least 1 and maxDist falls by at most 1,
 * so maxDist is a consistent heuristic for both.
 */
function searchPlans(startPieces, mode, costOf) {
  const heap = [];
  const seen = new Set();
  let seq = 0;
  let popped = 0;
  const root = {
    pieces: clonePieces(startPieces),
    hops: 0,
    cost: 0,
    action: null,
    parent: null,
  };
  const rootH = maxDist(root.pieces);
  heapPush(heap, {
    f: rootH,
    tie: 0,
    seq: seq++,
    node: root,
    key: stateKey(root.pieces),
  });
  let best = null;
  while (heap.length) {
    const item = heapPop(heap);
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    popped += 1;
    if (popped > NODE_CAP) {
      return { plan: best, popped, capped: true };
    }
    const node = item.node;
    const dist = maxDist(node.pieces);
    if (dist === 0) {
      const plan = { actions: planFrom(node), hops: node.hops, cost: node.cost, capped: false, popped };
      if (
        !best ||
        (mode === "hops"
          ? plan.hops < best.hops || (plan.hops === best.hops && plan.cost < best.cost)
          : plan.cost < best.cost || (plan.cost === best.cost && plan.hops < best.hops))
      ) {
        best = plan;
      }
      if (mode === "cost") return { plan: best, popped, capped: false };
      if (item.f > best.hops) break;
      continue;
    }
    if (best && mode === "hops" && item.f > best.hops) break;
    const pieces = node.pieces;
    node.pieces = null;
    for (const action of maximalActions(pieces)) {
      let actionCost = 1;
      if (costOf) {
        actionCost = costOf(action);
        if (!Number.isFinite(actionCost)) {
          if (mode === "cost") continue;
          actionCost = 1_000_000;
        }
      }
      const nextPieces = applyAction(pieces, action);
      const hops = node.hops + 1;
      const cost = node.cost + actionCost;
      const nextDist = maxDist(nextPieces);
      const child = { pieces: nextPieces, hops, cost, action, parent: node };
      heapPush(heap, {
        f: (mode === "hops" ? hops : cost) + nextDist,
        tie: mode === "hops" ? cost : hops,
        seq: seq++,
        node: child,
        key: stateKey(nextPieces),
      });
    }
  }
  return { plan: best, popped, capped: false };
}

function blankStats() {
  return {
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
}

/** Flips stay one row. Residual yarn does not split them (翻针格子不动). */
function expandFlip(row, feeder, course) {
  void feeder;
  return [{
    kind: "flip",
    from: row.from,
    sources: [...row.sources].sort((a, b) => a - b),
    course,
  }];
}

function expandRack(row, feeder, course) {
  const rack = RACK[`${row.bed}${row.delta}`];
  const item = {
    kind: "transfer",
    bedRow: course,
    course,
    dir: "X",
    word: row.word || "合并",
    shift: { bed: row.bed, delta: row.delta, code: rack.code, name: rack.name },
    sources: [...row.sources].sort((a, b) => a - b),
  };
  const expanded = planTransfer(item, feeder, blankStats());
  return expanded.map((part) => {
    if (part.kind === "feeder") {
      return {
        kind: "feeder",
        from: part.from,
        park: part.park,
        at: part.at,
        rest: part.rest,
        feederBed: part.feederBed,
        course,
      };
    }
    return {
      kind: "rack",
      bed: part.shift.bed,
      delta: part.shift.delta,
      code: part.shift.code,
      sources: [...part.sources].sort((a, b) => a - b),
      course,
      word: row.word || "",
    };
  });
}

function expandAction(row, feeder, course) {
  return row.kind === "flip" ? expandFlip(row, feeder, course) : expandRack(row, feeder, course);
}

function expandPlan(rows, feeder, course) {
  const parts = [];
  let pos = feeder.stop;
  for (const row of rows) {
    const expanded = expandAction(row, feeder, course);
    for (const part of expanded) {
      if (part.kind === "feeder") {
        if (part.from !== pos) throw new Error(`course ${course} feeder jumps ${pos}→${part.from}`);
        if (Math.abs(part.park - part.from) !== 1) throw new Error(`course ${course} feeder step is not one needle`);
        pos = part.park;
      } else if (row.kind !== "flip") {
        for (const source of part.sources) {
          if (source === pos) throw new Error(`course ${course} transfers ${row.bed}${source} under the feeder`);
          if (sourceBlocked(source, feeder) && pos === feeder.stop) {
            throw new Error(`course ${course} transfers blocked ${row.bed}${source} before the feeder moves`);
          }
        }
      }
      parts.push(part);
    }
    if (pos !== feeder.stop) throw new Error(`course ${course} leaves the feeder at ${pos}`);
  }
  return parts;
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

/** Official 1.0 order stacks a decrease before the carrier has finished moving. */
function applyRackLoose(pieces, bed, delta, selected) {
  const sel = new Set(selected);
  const ordered = [...selected].sort((a, b) => (delta > 0 ? b.phys - a.phys : a.phys - b.phys));
  for (const piece of ordered) {
    const dest = piece.phys + delta;
    const occ = pieceAt(pieces, bed, dest);
    if (occ && sel.has(occ)) throw new Error(`${bed}${piece.phys} lands on ${occ.minId}, which this row also moves`);
    if (occ) {
      for (const id of piece.ids) occ.ids.add(id);
      if (piece.minId < occ.minId) occ.minId = piece.minId;
      pieces.splice(pieces.indexOf(piece), 1);
    } else piece.phys = dest;
  }
}

function applyFlipLoose(pieces, fromBed, selected) {
  const destBed = fromBed === "F" ? "B" : "F";
  const sel = new Set(selected);
  for (const piece of selected) {
    const occ = pieceAt(pieces, destBed, piece.phys);
    if (occ && sel.has(occ)) throw new Error(`flip ${fromBed}${piece.phys} lands on a coil this row also flips`);
    if (occ) {
      for (const id of piece.ids) occ.ids.add(id);
      if (piece.minId < occ.minId) occ.minId = piece.minId;
      pieces.splice(pieces.indexOf(piece), 1);
    } else piece.bed = destBed;
  }
}

function looseReplay(rows, pieces) {
  // Whole-bed racks also mark empty window needles and hole yarns. Those
  // cells are in the official row, but they are not seated loops.
  const seated = (bed, sources) => sources.flatMap((phys) => {
    const piece = pieceAt(pieces, bed, phys);
    return piece ? [piece] : [];
  });
  for (const row of rows) {
    if (row.kind === "flip") {
      const selected = seated(row.from, row.sources);
      if (selected.length) applyFlipLoose(pieces, row.from, selected);
    } else {
      const selected = seated(row.bed, row.sources);
      if (selected.length) applyRackLoose(pieces, row.bed, row.delta, selected);
    }
  }
}

function spanText(bed, sources) {
  const sorted = [...sources].sort((a, b) => a - b);
  const runs = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const phys of sorted.slice(1)) {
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

function readMove(row, needle0) {
  const sources = [];
  let code = 0;
  row.forEach((cell, col) => {
    if (cell === 6 || cell === 7 || cell === 8 || cell === 9 || cell === 20 || cell === 30) {
      if (code && cell !== code) throw new Error(`mixed move codes ${code} and ${cell}`);
      code = cell;
      sources.push(col - needle0);
    } else if (cell) {
      throw new Error(`unexpected code ${cell} on a rejoined move`);
    }
  });
  sources.sort((a, b) => a - b);
  return { code, sources };
}

function logicalFromOfficial(official, indexes, needle0) {
  const groups = [];
  const byBed = new Map();
  for (const index of indexes) {
    const label = official.row_labels[index];
    const role = official.row_role[index];
    if (role === "feeder" || label.startsWith("纱嘴")) continue;
    const bedMatch = label.match(/床图 row (\d+)/);
    const courseMatch = label.match(/course (\d+) ([A-Z][A-Z+]*)/);
    if (!bedMatch || !courseMatch) throw new Error(`row ${index} has no 床图 row: ${label}`);
    const bedRow = Number(bedMatch[1]);
    const course = Number(courseMatch[1]);
    const dir = courseMatch[2];
    const word = label.includes("整床横移") ? "整床横移" : label.includes("回座") ? "回座" : label.includes("，平衡") ? "平衡" : "";
    const rotation = label.includes("转筒");
    const move = readMove(official.matrix[index], needle0);
    let group = byBed.get(bedRow);
    if (!group) {
      group = { bedRow, course, dir, word, rotation, code: move.code, sources: [] };
      byBed.set(bedRow, group);
      groups.push(group);
    } else if (group.code !== move.code || group.word !== word || group.rotation !== rotation) {
      throw new Error(`床图 row ${bedRow} joins different moves`);
    }
    group.sources.push(...move.sources);
  }
  return groups.map((group) => {
    const sources = [...new Set(group.sources)].sort((a, b) => a - b);
    if (group.code === 20 || group.code === 30) {
      const from = group.code === 20 ? "F" : "B";
      return { kind: "flip", from, sources, course: group.course, bedRow: group.bedRow, word: group.word, rotation: group.rotation, dir: group.dir };
    }
    const spec = CODE_MOVE[group.code];
    if (!spec) throw new Error(`bed row ${group.bedRow} code ${group.code} is not a rack or flip`);
    return {
      kind: "rack",
      bed: spec.bed,
      delta: spec.delta,
      code: group.code,
      sources,
      course: group.course,
      bedRow: group.bedRow,
      word: group.word,
      rotation: group.rotation,
      dir: group.dir,
      name: spec.name,
      role: spec.role,
    };
  });
}

function officialMoves(official, indexes, needle0) {
  const moves = [];
  for (const index of indexes) {
    const label = official.row_labels[index];
    const role = official.row_role[index];
    const row = official.matrix[index];
    if (role === "feeder" || label.startsWith("纱嘴")) {
      const at = [];
      row.forEach((code, col) => {
        if (code === 16) at.push(col - needle0);
      });
      if (at.length !== 1) throw new Error(`row ${index} has ${at.length} feeder cells`);
      moves.push({ kind: "feeder", at: at[0] });
      continue;
    }
    const move = readMove(row, needle0);
    if (move.code === 20 || move.code === 30) {
      moves.push({ kind: "flip", from: move.code === 20 ? "F" : "B", sources: move.sources });
    } else {
      moves.push({ kind: "rack", code: move.code, sources: move.sources });
    }
  }
  return moves;
}

function sameList(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function assertExpansionMatchesOfficial(expanded, officialMovesRows, course) {
  if (expanded.length !== officialMovesRows.length) {
    throw new Error(`course ${course} rejoined plan expands to ${expanded.length} rows, official has ${officialMovesRows.length}`);
  }
  for (let index = 0; index < expanded.length; index += 1) {
    const got = expanded[index];
    const want = officialMovesRows[index];
    if (got.kind !== want.kind) throw new Error(`course ${course} row ${index} is ${got.kind}, official is ${want.kind}`);
    if (want.kind === "feeder") {
      if (got.at !== want.at) throw new Error(`course ${course} feeder ${index} sits on ${got.at}, official is ${want.at}`);
    } else if (want.kind === "flip") {
      if (got.from !== want.from || !sameList(got.sources, want.sources)) {
        throw new Error(`course ${course} flip ${index} does not match official`);
      }
    } else if (got.code !== want.code || !sameList(got.sources, want.sources)) {
      throw new Error(`course ${course} rack ${index} does not match official`);
    }
  }
}

function labelFor(part, stage) {
  const course = part.course;
  const rotationMark = part.rotation ? "，转筒" : "";
  if (part.kind === "feeder") {
    const motion =
      part.park === part.rest
        ? `回到停针 ${part.feederBed}${part.rest}`
        : part.from === part.rest
          ? `停针 ${part.feederBed}${part.rest} 移到 ${part.feederBed}${part.park}`
          : `${part.feederBed}${part.from} 移到 ${part.feederBed}${part.park}`;
    return `纱嘴移动  16 · ${motion}（course ${course} 纱嘴${rotationMark}，操作行，无方向）`;
  }
  if (part.kind === "flip") {
    const to = part.from === "F" ? "B" : "F";
    const motion = part.sources.map((phys) => `${part.from}${phys}→${to}${phys}`).join("、");
    const name = part.from === "F" ? "前床翻后床" : "后床翻前床";
    const titled = part.rotation ? `转筒 ${name}` : name;
    if (stage === "v1") {
      return `翻针  ${titled} ${motion}（床图 row ${part.bedRow} / course ${course} Flip，基础，操作行，无方向）`;
    }
    const tag = stage === "v2" ? "合并" : "纱嘴";
    return `翻针  ${titled} ${motion}（course ${course} ${tag}，操作行，无方向）`;
  }
  const rack = RACK[`${part.bed}${part.delta}`];
  const span = spanText(part.bed, part.sources);
  if (stage === "v1") {
    const clause = part.word ? `，${part.word}` : "";
    return `移针  ${rack.name} ${rack.code} · ${span}（床图 row ${part.bedRow} / course ${course} ${part.dir}${clause}${rotationMark}，基础，操作行，无方向）`;
  }
  const tag = stage === "v2" ? "合并" : "纱嘴";
  return `移针  ${rack.name} ${rack.code} · ${span}（course ${course} ${tag}${rotationMark}，操作行，无方向）`;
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
  const code = part.code || RACK[`${part.bed}${part.delta}`].code;
  for (const phys of part.sources) place(phys, code);
  return line;
}

function roleFor(part) {
  if (part.kind === "feeder") return "feeder";
  if (part.kind === "flip") return "flip";
  return RACK[`${part.bed}${part.delta}`].role;
}

function stamp(actions, course) {
  return actions.map((action) => ({ ...action, sources: [...action.sources], course }));
}

function choosePlans(pieces, groups, feeder, course, baseRows) {
  const cache = new Map();
  const costOf = (action) => {
    const key = signature([action]);
    if (cache.has(key)) return cache.get(key);
    let cost;
    try {
      cost = expandAction(action, feeder, course).length;
    } catch {
      cost = Infinity;
    }
    cache.set(key, cost);
    return cost;
  };
  const baseCost = (() => {
    try {
      return expandPlan(baseRows, feeder, course).length;
    } catch (error) {
      throw new Error(`course ${course} 1.0 does not expand: ${error instanceof Error ? error.message : error}`);
    }
  })();
  const replayed = clonePieces(pieces);
  looseReplay(baseRows, replayed);
  const baseMismatch = groupsMatch(replayed, groups);
  if (baseMismatch) throw new Error(`course ${course} 1.0 ${baseMismatch}`);

  const hop = searchPlans(pieces, "hops", costOf);
  const cost = searchPlans(pieces, "cost", costOf);
  if (hop.plan ? !cost.plan : Boolean(cost.plan)) {
    if (!hop.plan) throw new Error(`course ${course} has no legal merge (${hop.popped} states)`);
    throw new Error(`course ${course} feeder search found nothing`);
  }
  const lower = maxDist(pieces);
  const candidates = [
    hop.plan ? { ...hop.plan, origin: "shortest" } : null,
    cost.plan ? { ...cost.plan, origin: "feeder" } : null,
    { actions: baseRows, hops: baseRows.length, cost: baseCost, origin: "base", popped: 0, capped: false },
  ].filter(Boolean);
  const shortest = candidates.reduce((best, plan) => {
    if (!best) return plan;
    if (plan.hops < best.hops) return plan;
    if (plan.hops === best.hops && plan.cost < best.cost) return plan;
    return best;
  }, null);
  const afterFeeder = candidates.reduce((best, plan) => {
    if (!Number.isFinite(plan.cost)) return best;
    if (!best) return plan;
    if (plan.cost < best.cost) return plan;
    if (plan.cost === best.cost && plan.hops < best.hops) return plan;
    return best;
  }, null);
  const check = (plan, title) => {
    const working = clonePieces(pieces);
    replay(plan.actions, working);
    const mismatch = groupsMatch(working, groups);
    if (mismatch) throw new Error(`course ${course} ${title} ${mismatch}`);
    const expanded = expandPlan(plan.actions, feeder, course);
    if (expanded.length !== plan.cost) {
      throw new Error(`course ${course} ${title} cost ${plan.cost} but expanded ${expanded.length}`);
    }
    const again = clonePieces(pieces);
    replay(expanded, again);
    const after = groupsMatch(again, groups);
    if (after) throw new Error(`course ${course} ${title} after feeder, ${after}`);
    return expanded;
  };
  shortest.actions = stamp(shortest.actions, course);
  afterFeeder.actions = stamp(afterFeeder.actions, course);
  check(shortest, "2.0");
  const expanded = check(afterFeeder, "3.0");
  let reason = "2.0 展开后已经是最短纱嘴表";
  if (afterFeeder.hops !== shortest.hops || signature(afterFeeder.actions) !== signature(shortest.actions)) {
    reason =
      `2.0 逻辑 ${shortest.hops} 行，加上纱嘴 ${shortest.cost} 行。` +
      `3.0 改用${afterFeeder.origin === "base" ? " 1.0 基础顺序" : "另一条合并顺序"}，逻辑 ${afterFeeder.hops} 行，纱嘴后 ${afterFeeder.cost} 行。` +
      "被挡住的源针更少，或纱嘴不会落在随后源针的跨度里。";
  }
  return {
    shortest,
    afterFeeder,
    expanded,
    lower,
    reason,
    hopNodes: hop.popped,
    costNodes: cost.popped,
    hopCapped: hop.capped,
    costCapped: cost.capped,
    baseHops: baseRows.length,
    baseCost,
  };
}

const STAGE_COPY = {
  v1: {
    model: "Dense Thin Cylinder 实验（1.0 基础）",
    method:
      "1.0 基础只去掉主体里、两次编织之间的纱嘴 16，并把同一床图行里被纱嘴拆开的移针、平衡、整床横移、回座拼回原来的一行。翻针保持原样。还不合并互相抵消的横移，也不把一行拆成逐针。开头、收尾和每一行编织（含吊目 11/12）格子与官方相同。",
    rule:
      "1.0 是纱嘴介入之前的官方移针计划。主体操作行没有 16。同一床图行的源针回到同一行 6/7/8/9 或 20/30。平衡、整床横移、回座仍用官方那一行的字样。",
  },
  v2: {
    model: "Dense Thin Cylinder 实验（2.0 合并）",
    method:
      "2.0 从 1.0 的每个编织空隙出发，把移针、翻针、平衡、整床横移和回座收成 V 床上最短的 6/7/8/9 与 20/30 序列。同一行只做同一床、同一方向的一针横移，或同一床的翻针。线圈只在官方减针的落点、而且承托线圈已经到达目标针时才叠在一起，不丢针。这一阶段不排纱嘴。",
    rule:
      "2.0 只有合并后的移针和翻针，主体里没有 16。每一课织行看到的线圈和针位与官方相同。",
  },
  v3: {
    model: "Dense Thin Cylinder 实验（3.0 纱嘴）",
    method:
      "3.0 把纱嘴规则重新算到合并计划的源针上，不抄官方表里的 16，也不沿用官方因纱嘴拆开的那些行。没有源针被挡住就不插 16、不拆行。比较的是加上纱嘴之后的行数：若一条稍长的逻辑计划在插入 16 之后更短，3.0 用那一条，并在 validation-report.json 写明原因。",
    rule:
      "3.0 的 16 只写在纱嘴当前这一针，左右能落在画布里的空格各写 13。右移功能行本体 6，左移 7，L13 指示恒为 81，L13 本体仍是 13。翻针不因残纱拆行，纱嘴停在同一针号上也不拆。",
  },
};

function buildDoc(official, stage, runs, gapPlans, meta = {}) {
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
  const pushPart = (part) => {
    matrix.push(paintPart(part, needle0, width));
    rowLabels.push(labelFor(part, stage));
    windings.push("none");
    binds.push(false);
    bedRows.push(Number.isInteger(part.bedRow) ? part.bedRow : null);
    rails.push(part.kind === "feeder" ? feederFunctionRails(part.park > part.from) : null);
    rowRoles.push(roleFor(part));
  };
  for (let index = 0; index < official.n_opening_rows; index += 1) pushOfficial(index);
  let gapCursor = 0;
  for (const run of runs) {
    if (run.knit) {
      for (const index of run.indexes) pushOfficial(index);
      continue;
    }
    const plan = gapPlans[gapCursor];
    gapCursor += 1;
    const parts = stage === "v1" ? plan.base : stage === "v2" ? plan.shortest.actions : plan.expanded;
    const rotation = plan.base.some((part) => part.rotation);
    for (const part of parts) pushPart(rotation ? { ...part, rotation: true } : part);
  }
  if (gapCursor !== gapPlans.length) throw new Error("gap cursor drifted");
  const bodyEnd = matrix.length;
  for (let index = official.n_rows - official.n_ending_rows; index < official.n_rows; index += 1) pushOfficial(index);
  const countRole = (role) => rowRoles.filter((item) => item === role).length;
  const nFlip = countRole("flip");
  const nTransfer = countRole("transfer-front") + countRole("transfer-back");
  const nFeeder = countRole("feeder");
  const copy = STAGE_COPY[stage];
  const doc = {
    model: meta.modelName ? `${meta.modelName} 实验（${copy.label}）` : copy.model,
    optimization: {
      stage,
      label: STAGES.find((item) => item.id === stage).label,
      baseline: meta.baseline || "experiments/official-dense-thin-readable-row-schedule/exp-knitcode.json",
      baseline_n_rows: official.n_rows,
      baseline_body_rows: official.n_body_rows,
      method: copy.method,
    },
    opening: official.opening,
    rules: { ...official.rules, stage_rows: copy.rule },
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
    throw new Error(`${stage} row equation does not add up`);
  }
  if (doc.n_knit_rows + nFlip + nTransfer + nFeeder !== doc.n_body_rows) {
    throw new Error(`${stage} body rows are not knit + flip + transfer + feeder`);
  }
  return doc;
}

function assertStage(doc, official, stage) {
  const bodyEnd = doc.n_rows - doc.n_ending_rows;
  const officialBodyEnd = official.n_rows - official.n_ending_rows;
  const sameRow = (left, right) => left.join(",") === right.join(",");
  for (let index = 0; index < official.n_opening_rows; index += 1) {
    if (!sameRow(doc.matrix[index], official.matrix[index])) throw new Error(`${stage} opening row ${index} changed`);
  }
  for (let index = 0; index < official.n_ending_rows; index += 1) {
    if (!sameRow(doc.matrix[bodyEnd + index], official.matrix[officialBodyEnd + index])) {
      throw new Error(`${stage} ending row ${index} changed`);
    }
  }
  const knitsOf = (table, from, to) => {
    const rows = [];
    for (let index = from; index < to; index += 1) if (isKnitMatrix(table.matrix[index])) rows.push(index);
    return rows;
  };
  const officialKnits = knitsOf(official, official.n_opening_rows, officialBodyEnd);
  const nextKnits = knitsOf(doc, doc.n_opening_rows, bodyEnd);
  if (officialKnits.length !== nextKnits.length || officialKnits.length !== official.n_knit_rows) {
    throw new Error(`${stage} knit count ${nextKnits.length} != ${officialKnits.length}`);
  }
  for (let index = 0; index < officialKnits.length; index += 1) {
    const left = officialKnits[index];
    const right = nextKnits[index];
    if (!sameRow(official.matrix[left], doc.matrix[right])) throw new Error(`${stage} knit cells ${left} != ${right}`);
    if (official.row_labels[left] !== doc.row_labels[right]) throw new Error(`${stage} knit label ${left} changed`);
    if (official.row_winding[left] !== doc.row_winding[right] || official.bed_row[left] !== doc.bed_row[right]) {
      throw new Error(`${stage} knit winding ${left} changed`);
    }
    if (official.matrix[left].some((code) => code === 11 || code === 12)) {
      /* 吊目 stays because the whole knit row was copied */
    }
  }
  for (let index = doc.n_opening_rows; index < bodyEnd; index += 1) {
    const row = doc.matrix[index];
    const sixteen = row.filter((code) => code === 16).length;
    if ((stage === "v1" || stage === "v2") && sixteen) throw new Error(`${stage} body row ${index} still has a 16`);
    if (doc.row_role[index] === "feeder") {
      if (sixteen !== 1) throw new Error(`${stage} feeder row ${index} has ${sixteen} cells of 16`);
      const at = row.indexOf(16);
      if (at > 0 && row[at - 1] !== 13) throw new Error(`${stage} feeder row ${index} misses the left 13`);
      if (at + 1 < row.length && row[at + 1] !== 13) throw new Error(`${stage} feeder row ${index} misses the right 13`);
      const rails = doc.function_rails[index];
      const toRight = rails?.L_body?.["1"] === 6;
      if (!rails || (rails.L_body["1"] !== 6 && rails.L_body["1"] !== 7) || rails.L_body["1"] !== rails.R_body["1"]) {
        throw new Error(`${stage} feeder row ${index} direction is not 6/7`);
      }
      if (rails.L_ind["13"] !== 81 || rails.L_body["13"] !== 13) throw new Error(`${stage} feeder row ${index} L13 is not 81/13`);
      if (JSON.stringify(rails) !== JSON.stringify(feederFunctionRails(toRight))) {
        throw new Error(`${stage} feeder row ${index} rails are not an ordinary knit row`);
      }
    }
  }
}

function legacyByCourse(path = LEGACY_REPORT) {
  if (!path || !existsSync(path)) return new Map();
  const legacy = JSON.parse(readFileSync(path, "utf8"));
  const map = new Map();
  for (const gap of [...(legacy.merged_gaps || []), ...(legacy.unchanged_gaps || [])]) {
    map.set(gap.opCourse, gap);
  }
  return map;
}

export function build(options = {}) {
  const sheet = JSON.parse(readFileSync(options.sheetPath || SHEET_PATH, "utf8")).sheet;
  const official = JSON.parse(readFileSync(options.officialPath || OFFICIAL_PATH, "utf8"));
  if (official.n_ending_rows == null) official.n_ending_rows = 0;
  const gaps = loadGaps(sheet);
  const runs = bodyRuns(official);
  const opRuns = runs.filter((run) => !run.knit);
  if (opRuns.length !== gaps.length) throw new Error(`official operation runs ${opRuns.length} != sheet gaps ${gaps.length}`);
  const needle0 = official.opening.needle0_column;
  const legacy = legacyByCourse("legacyReport" in options ? options.legacyReport : LEGACY_REPORT);
  const gapPlans = [];
  opRuns.forEach((run, index) => {
    const gap = gaps[index];
    const started = Date.now();
    const base = logicalFromOfficial(official, run.indexes, needle0);
    const officialExpanded = officialMoves(official, run.indexes, needle0);
    const feeder = feederFromKnitRow(official.matrix[run.indexes[0] - 1], official.row_winding[run.indexes[0] - 1], needle0);
    const expandedBase = expandPlan(base, feeder, gap.opCourse);
    assertExpansionMatchesOfficial(expandedBase, officialExpanded, gap.opCourse);
    const { target, groups } = targetsOf(gap);
    const pieces = piecesFrom(gap.start, target);
    const chosen = choosePlans(pieces, groups, feeder, gap.opCourse, base);
    const legacyGap = legacy.get(gap.opCourse);
    const record = {
      opCourse: gap.opCourse,
      knitCourse: gap.knitCourse,
      sheetRows: [gap.ops[0], gap.ops[gap.ops.length - 1]],
      officialIndex: [run.indexes[0], run.indexes[run.indexes.length - 1]],
      officialRows: run.indexes.length,
      v1Rows: base.length,
      v2Rows: chosen.shortest.hops,
      v3Rows: chosen.afterFeeder.cost,
      v2ExpandedRows: chosen.shortest.cost,
      v3LogicalRows: chosen.afterFeeder.hops,
      maxLoopDistance: chosen.lower,
      v3Origin: chosen.afterFeeder.origin,
      v3ReplacedShorterPlan: chosen.afterFeeder.hops !== chosen.shortest.hops,
      reason: chosen.reason,
      merges: gap.merges.length,
      hopNodes: chosen.hopNodes,
      costNodes: chosen.costNodes,
      searchCapped: chosen.hopCapped || chosen.costCapped,
      legacyOptimizedRows: legacyGap ? legacyGap.optimizedRows : null,
      legacyKeptOfficial: legacyGap ? legacyGap.merged === false : null,
      improvedVsLegacy: legacyGap ? chosen.afterFeeder.cost < legacyGap.optimizedRows : null,
    };
    gapPlans.push({
      ...chosen,
      base,
      record,
    });
    console.log(
      `course ${gap.opCourse}: official ${record.officialRows} → 1.0 ${record.v1Rows} → 2.0 ${record.v2Rows} (feeder ${record.v2ExpandedRows}) → 3.0 ${record.v3Rows}` +
        `${record.v3ReplacedShorterPlan ? " *" : ""}` +
        `${record.improvedVsLegacy ? " legacy↓" : ""} ${Date.now() - started}ms`,
    );
  });
  const docs = {
    v1: buildDoc(official, "v1", runs, gapPlans, options),
    v2: buildDoc(official, "v2", runs, gapPlans, options),
    v3: buildDoc(official, "v3", runs, gapPlans, options),
  };
  for (const stage of ["v1", "v2", "v3"]) assertStage(docs[stage], official, stage);
  const records = gapPlans.map((plan) => plan.record);
  const longer = records.filter((gap) => gap.v3ReplacedShorterPlan);
  const report = {
    official_n_rows: official.n_rows,
    v1_n_rows: docs.v1.n_rows,
    v2_n_rows: docs.v2.n_rows,
    v3_n_rows: docs.v3.n_rows,
    legacy_optimized_n_rows: 629,
    rows_removed_vs_official: {
      v1: official.n_rows - docs.v1.n_rows,
      v2: official.n_rows - docs.v2.n_rows,
      v3: official.n_rows - docs.v3.n_rows,
    },
    legacy_url:
      "旧链接 ?sheet=dense-thin-optimized 回到官方 Dense Thin（?sheet=dense-thin-cylinder），并直接显示 3.0。3.0 是加上纱嘴之后的完整优化表，对应以前那颗「优化编织码」要看的结果。默认不开表时仍是生长图；点「编织码」仍是官方 712 行。",
    feeder_rule:
      "纱嘴停在上一织行沿行进方向的下一针。只看正在移走的源针。离开残留纱先移没被挡住的源针，再 16，再移其余，再 16 回到停针。往残留纱不先拆成反向。后床右移若一步 16 落在源针上或源针跨度里，先 16 向左，移右侧，16 回到已清空的一侧，再移剩下的左侧；后床左移镜像。16 只写当前这一针。翻针不按残纱拆行。L13 指示恒为 81。",
    longer_logical_plan_won: longer.map((gap) => ({
      opCourse: gap.opCourse,
      v2Rows: gap.v2Rows,
      v2ExpandedRows: gap.v2ExpandedRows,
      v3LogicalRows: gap.v3LogicalRows,
      v3Rows: gap.v3Rows,
      origin: gap.v3Origin,
      reason: gap.reason,
    })),
    improved_vs_legacy_629: records
      .filter((gap) => gap.improvedVsLegacy)
      .map((gap) => ({
        opCourse: gap.opCourse,
        legacyRows: gap.legacyOptimizedRows,
        v3Rows: gap.v3Rows,
        legacyKeptOfficial: gap.legacyKeptOfficial,
      })),
    focus_courses: records.filter((gap) => gap.opCourse === 40 || gap.opCourse === 72 || gap.opCourse === 84),
    gaps: records,
  };
  return { docs, report, official };
}

function canonical(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

function writeDats(docs) {
  const jobs = STAGES.map((stage) => {
    const knit = parseKnitCode(docs[stage.id]);
    if (!knit) throw new Error(`${stage.label} table did not parse`);
    const matrix = knitDatMatrix(knit);
    if (matrix.length !== knit.rows.length) throw new Error(`${stage.label} dat row count drifted`);
    return { path: stage.dat, matrix };
  });
  const payload = join(tmpdir(), "dense-thin-dat-job.json");
  writeFileSync(payload, JSON.stringify(jobs));
  const result = spawnSync("python3", [join(root, "scripts/save_knitcode_dat.py"), payload], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PYTHONPATH: join(root, "scripts") },
  });
  if (result.status !== 0) throw new Error("DAT export failed");
}

function main() {
  const check = process.argv.includes("--check");
  const { docs, report } = build();
  const reportText = canonical(report);
  if (check) {
    for (const stage of STAGES) {
      const jsonPath = join(stage.dir, "exp-knitcode.json");
      const have = readFileSync(jsonPath, "utf8");
      if (have !== canonical(docs[stage.id])) throw new Error(`${jsonPath} is stale; rerun scripts/optimize-dense-thin.mjs`);
      const haveReport = readFileSync(join(stage.dir, "validation-report.json"), "utf8");
      if (haveReport !== reportText) throw new Error(`${stage.label} validation-report.json is stale`);
    }
    console.log(
      `dense thin stages ok: official ${report.official_n_rows}, 1.0 ${report.v1_n_rows}, 2.0 ${report.v2_n_rows}, 3.0 ${report.v3_n_rows}`,
    );
    return;
  }
  for (const stage of STAGES) {
    mkdirSync(stage.dir, { recursive: true });
    writeFileSync(join(stage.dir, "exp-knitcode.json"), canonical(docs[stage.id]));
    writeFileSync(join(stage.dir, "validation-report.json"), reportText);
  }
  writeDats(docs);
  const digest = createHash("sha256").update(canonical(docs.v3)).digest("hex");
  console.log(
    `wrote 1.0 ${report.v1_n_rows}, 2.0 ${report.v2_n_rows}, 3.0 ${report.v3_n_rows} (official ${report.official_n_rows}, legacy 629)`,
  );
  console.log(`3.0 sha ${digest}`);
  if (report.longer_logical_plan_won.length) {
    console.log(
      `longer logical plan won on courses ${report.longer_logical_plan_won.map((gap) => gap.opCourse).join(", ")}`,
    );
  }
}

const invokedDirectly = process.argv[1]?.endsWith("optimize-dense-thin.mjs");
if (invokedDirectly) main();
