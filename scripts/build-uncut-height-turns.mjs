/**
 * Rebuild turn markers for the unitW=2 sheet from the uncut-mesh height
 * samples. Isoline geometry and per-sample singularity flags stay the
 * original 110 chains. Height h and arc length s come from
 * isolines_uncut_height.json. The marker rule is markTurns().
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { markTurns, turnCounts, TURN_CREST_BAND, TURN_ENDPOINT_ARC, TURN_FLAT_ARC, TURN_FLAT_FRACTION, TURN_PROMINENCE } from "../src/stripe-turns.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm(a) {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
}
function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function loadMesh(text) {
  const verts = [];
  const faces = [];
  for (const raw of text.split("\n")) {
    if (raw.startsWith("v ")) {
      const p = raw.trim().split(/\s+/);
      verts.push([Number(p[1]), Number(p[2]), Number(p[3])]);
    } else if (raw.startsWith("f ")) {
      const ids = raw.trim().split(/\s+/).slice(1).map((tok) => Number(tok.split("/")[0]) - 1);
      for (let k = 1; k + 1 < ids.length; k += 1) faces.push([ids[0], ids[k], ids[k + 1]]);
    }
  }
  const tris = faces.map(([a, b, c]) => {
    const pa = verts[a];
    const pb = verts[b];
    const pc = verts[c];
    const raw = cross(sub(pb, pa), sub(pc, pa));
    return { pa, pb, pc, raw, n: norm(raw) };
  });
  return { tris };
}

function loadChains(text) {
  const verts = [];
  const chains = [];
  let cur = null;
  for (const raw of text.split("\n")) {
    if (raw.startsWith("v ")) {
      const p = raw.trim().split(/\s+/);
      verts.push([Number(p[1]), Number(p[2]), Number(p[3])]);
    } else if (raw.startsWith("l ")) {
      const ids = raw.trim().split(/\s+/).slice(1).map((tok) => Number(tok.split("/")[0]) - 1);
      if (!cur || cur[cur.length - 1] !== ids[0]) {
        if (cur) chains.push(cur);
        cur = ids.slice();
      } else {
        cur.push(...ids.slice(1));
      }
    }
  }
  if (cur) chains.push(cur);
  return { verts, chains };
}

function containingNormals(tris, p) {
  const eps = 1e-4;
  const found = [];
  for (const tri of tris) {
    const n = tri.n;
    if (Math.abs(dot(sub(p, tri.pa), n)) > eps) continue;
    const c1 = cross(sub(tri.pb, tri.pa), sub(p, tri.pa));
    const c2 = cross(sub(tri.pc, tri.pb), sub(p, tri.pb));
    const c3 = cross(sub(tri.pa, tri.pc), sub(p, tri.pc));
    if (dot(c1, tri.raw) >= -1e-5 && dot(c2, tri.raw) >= -1e-5 && dot(c3, tri.raw) >= -1e-5) found.push(n);
  }
  if (!found.length) return null;
  return norm(found.reduce(add, [0, 0, 0]));
}

const oldTurns = JSON.parse(readFileSync(join(dir, "cut_iteration_0_turns.json"), "utf8"));
const uncut = JSON.parse(readFileSync(join(dir, "isolines_uncut_height.json"), "utf8"));
const { verts, chains } = loadChains(readFileSync(join(dir, "cut_iteration_0_isolines.txt"), "utf8"));
const { tris } = loadMesh(readFileSync(join(dir, "cut_iteration_0_mesh.txt"), "utf8"));

if (uncut.lines.length !== 110 || oldTurns.lines.length !== 110 || chains.length !== 110) {
  throw new Error(`expected 110 isolines, got ${uncut.lines.length}/${oldTurns.lines.length}/${chains.length}`);
}

const lines = uncut.lines.map((line, i) => {
  const sing = oldTurns.lines[i].sing;
  if (line.h.length !== line.s.length || line.h.length !== sing.length || line.h.length !== chains[i].length) {
    throw new Error(`line ${i} sample counts differ`);
  }
  return { h: line.h, s: line.s, sing };
});

const marked = markTurns(lines);
const counts = { ...turnCounts(marked), isolines: lines.length };
const markers = marked.map((mark) => {
  const xyz = chains[mark.line][mark.index];
  const point = verts[xyz];
  if (!point) throw new Error(`missing isoline vertex for line ${mark.line} index ${mark.index}`);
  const n = containingNormals(tris, point);
  if (!n) throw new Error(`no mesh face contains the turn at line ${mark.line} index ${mark.index}`);
  return {
    index: mark.index,
    kind: mark.kind,
    prominence: mark.prominence,
    h: mark.h,
    endDist: mark.endDist,
    crest: mark.crest,
    class: mark.class,
    xyz: point,
    line: mark.line,
    n,
  };
});

const out = {
  piece: "cut_iteration_0",
  height: {
    piece: "cut_iteration_0",
    method: "mean-value harmonic on the welded (uncut) mesh, mapped back onto the 5228 cut-mesh vertices, then sampled along the original isolines",
    source: "height_field_uncut.txt",
    samples: "isolines_uncut_height.json",
    geometry: "cut_iteration_0_isolines.txt",
    singularity: "sing flags stay with the original isoline samples",
  },
  threshold: {
    prominence: TURN_PROMINENCE,
    endpointArc: TURN_ENDPOINT_ARC,
    flatCrestArc: TURN_FLAT_ARC,
    flatCrestFraction: TURN_FLAT_FRACTION,
    crestBand: TURN_CREST_BAND,
    rule: oldTurns.threshold.rule,
  },
  counts,
  lines,
  markers,
};

const dest = join(dir, "turns_uncut_height.json");
writeFileSync(dest, `${JSON.stringify(out)}\n`);
console.log(JSON.stringify(counts));
console.log(`wrote ${markers.length} markers to ${dest}`);
