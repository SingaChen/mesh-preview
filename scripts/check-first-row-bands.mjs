import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseColoredSegmentObj } from "../src/stripe-field.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
const GRAY = [0.55, 0.55, 0.55];
const COLOR_EPS = 1e-4;
const POINT_EPS = 1e-4;

function fail(message) {
  console.error(message);
  process.exit(1);
}

function near(a, b, eps = COLOR_EPS) {
  return Math.abs(a - b) <= eps;
}

function sameColor(a, b) {
  return near(a[0], b[0]) && near(a[1], b[1]) && near(a[2], b[2]);
}

function colorKey(rgb) {
  return rgb.map((v) => v.toFixed(4)).join(",");
}

function isGray(rgb) {
  return sameColor(rgb, GRAY);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => String(value).trim() !== ""));
}

function headerIndex(header, name) {
  const want = name.toLowerCase();
  return header.findIndex((cell) => String(cell).trim().toLowerCase() === want);
}

function smokeParser() {
  const parsed = parseColoredSegmentObj(
    "v 0 0 0 0.55 0.55 0.55\nv 1 0 0 0.55 0.55 0.55\nl 1 2\n",
  );
  if (parsed.segmentCount !== 1 || parsed.positions.length !== 6 || Math.abs(parsed.colors[0] - 0.55) > 1e-6) {
    fail("colored segment parser did not keep the edge and its vertex color");
  }
}

function loadColumns(pointsText) {
  const table = parseCsv(pointsText);
  const header = table[0].map((cell) => String(cell).trim());
  const colI = headerIndex(header, "col");
  const typeI = headerIndex(header, "type");
  const indexI = headerIndex(header, "point_index");
  const xI = headerIndex(header, "x");
  const yI = headerIndex(header, "y");
  const zI = headerIndex(header, "z");
  if ([colI, typeI, indexI, xI, yI, zI].some((index) => index < 0)) {
    fail(`points_detail headers are ${header.join(", ")}`);
  }
  const columns = new Map();
  for (const cells of table.slice(1)) {
    const col = Number(cells[colI]);
    const pointIndex = Number(cells[indexI]);
    const point = {
      col,
      type: String(cells[typeI] || "").trim(),
      pointIndex,
      x: Number(cells[xI]),
      y: Number(cells[yI]),
      z: Number(cells[zI]),
    };
    if (![col, pointIndex, point.x, point.y, point.z].every(Number.isFinite)) {
      fail(`points_detail row is not numeric: ${cells.join(",")}`);
    }
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col).push(point);
  }
  for (const points of columns.values()) {
    points.sort((a, b) => a.pointIndex - b.pointIndex);
    for (let i = 1; i < points.length; i += 1) {
      if (points[i].pointIndex === points[i - 1].pointIndex) {
        fail(`column ${points[i].col} repeats point_index ${points[i].pointIndex}`);
      }
    }
  }
  return columns;
}

function loadFirstRows(text, columns) {
  const table = parseCsv(text);
  const header = table[0].map((cell) => String(cell).trim().toLowerCase());
  const rowCols = [];
  for (let k = 0; k <= 24; k += 1) {
    const index = headerIndex(header, `row_${k}`);
    if (index < 0) fail(`first_rows is missing row_${k}`);
    rowCols.push(index);
  }
  const colI = header.findIndex((cell) => cell === "col" || cell === "col\\row" || cell === "col/row");
  const body = table.slice(1);
  if (body.length !== columns.size) {
    fail(`first_rows has ${body.length} columns and points_detail has ${columns.size}`);
  }
  const byCol = new Map();
  body.forEach((cells, order) => {
    const col = colI >= 0 ? Number(cells[colI]) : [...columns.keys()].sort((a, b) => a - b)[order];
    if (!columns.has(col)) fail(`first_rows column ${col} is not in points_detail`);
    const rows = rowCols.map((index) => Number(String(cells[index]).trim()));
    if (rows.some((value) => !Number.isInteger(value))) fail(`first_rows column ${col} has a non-integer cell`);
    let previous = -1;
    for (const value of rows) {
      if (value < 0) continue;
      if (value < previous) fail(`first_rows column ${col} goes backwards`);
      previous = value;
    }
    byCol.set(col, rows);
  });
  if (byCol.size !== columns.size) fail("first_rows repeats a column id");
  return byCol;
}

function classifyEdge(rows, lo, hi) {
  const hits = [];
  for (let k = 0; k < rows.length; k += 1) {
    if (rows[k] >= 0) hits.push({ k, idx: rows[k] });
  }
  if (!hits.length) return { kind: "gray" };
  const first = Math.min(...hits.map((hit) => hit.idx));
  if (hi <= first) return { kind: "gray" };
  const last = hits.reduce((best, hit) => (hit.idx > best.idx ? hit : best));
  if (lo >= last.idx) {
    return last.k <= 23 ? { kind: "band", band: last.k } : { kind: "orphan" };
  }
  let band = null;
  for (const hit of hits) {
    if (hit.k <= 23 && hit.idx <= lo) band = hit.k;
  }
  if (band == null) return { kind: "orphan" };
  return { kind: "band", band };
}

function samePoint(a, b) {
  return near(a.x, b.x, POINT_EPS) && near(a.y, b.y, POINT_EPS) && near(a.z, b.z, POINT_EPS);
}

function pointKey(point) {
  return [point.x, point.y, point.z].map((value) => value.toFixed(4)).join(",");
}

function verify(objText, pointsText, firstRowsText) {
  const columns = loadColumns(pointsText);
  const firstRows = loadFirstRows(firstRowsText, columns);
  const verts = [];
  const edges = [];
  for (const raw of objText.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("v ")) {
      const n = line.split(/\s+/).slice(1).map(Number);
      verts.push({ x: n[0], y: n[1], z: n[2], r: n[3], g: n[4], b: n[5] });
    } else if (line.startsWith("l ")) {
      const idx = line.split(/\s+/).slice(1).map((tok) => Number(tok.split("/")[0]) - 1);
      for (let i = 0; i + 1 < idx.length; i += 1) edges.push([idx[i], idx[i + 1]]);
    }
  }
  if (verts.length !== edges.length * 2) {
    fail(`OBJ vertices ${verts.length} are not duplicated once per edge (${edges.length})`);
  }
  const parsed = parseColoredSegmentObj(objText);
  if (parsed.segmentCount !== edges.length) fail("parser segment count does not match OBJ lines");

  const buckets = new Map();
  for (const [col, points] of columns) {
    for (let i = 0; i + 1 < points.length; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const key = [pointKey(a), pointKey(b)].sort().join("|");
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ col, a, b });
    }
  }

  const used = new Set();
  const bandColors = Array.from({ length: 24 }, () => new Map());
  let grayCount = 0;
  for (const [ia, ib] of edges) {
    const a = verts[ia];
    const b = verts[ib];
    if (!a || !b) fail("OBJ line index is outside the vertex list");
    if (!sameColor([a.r, a.g, a.b], [b.r, b.g, b.b])) {
      fail(`edge ${ia + 1}-${ib + 1} has two colors`);
    }
    const key = [pointKey(a), pointKey(b)].sort().join("|");
    const hits = (buckets.get(key) || []).filter((pair) => (
      (samePoint(pair.a, a) && samePoint(pair.b, b)) || (samePoint(pair.a, b) && samePoint(pair.b, a))
    ));
    if (hits.length !== 1) fail(`OBJ edge ${key} matches ${hits.length} points_detail steps`);
    const hit = hits[0];
    const id = `${hit.col}:${hit.a.pointIndex}`;
    if (used.has(id)) fail(`column ${hit.col} step ${hit.a.pointIndex} is drawn twice`);
    used.add(id);
    const rgb = [a.r, a.g, a.b];
    const kind = classifyEdge(firstRows.get(hit.col), Math.min(hit.a.pointIndex, hit.b.pointIndex), Math.max(hit.a.pointIndex, hit.b.pointIndex));
    if (kind.kind === "gray") {
      if (!isGray(rgb)) fail(`column ${hit.col} before its first first_row is ${colorKey(rgb)}, not gray`);
      grayCount += 1;
    } else if (kind.kind === "band") {
      if (isGray(rgb)) fail(`column ${hit.col} band ${kind.band} is gray`);
      const keyColor = colorKey(rgb);
      bandColors[kind.band].set(keyColor, rgb);
    } else {
      fail(`column ${hit.col} step ${hit.a.pointIndex} is outside row_0..row_24`);
    }
  }

  let expected = 0;
  for (const points of columns.values()) expected += Math.max(0, points.length - 1);
  if (used.size !== expected || edges.length !== expected) {
    fail(`OBJ has ${edges.length} edges and points_detail has ${expected} steps; matched ${used.size}`);
  }

  const seen = new Map();
  for (let band = 0; band < 24; band += 1) {
    const colors = [...bandColors[band].keys()];
    if (colors.length !== 1) fail(`row ${band}->${band + 1} has ${colors.length} colors`);
    const key = colors[0];
    if (seen.has(key)) fail(`row ${band}->${band + 1} reuses the color of row ${seen.get(key)}->${seen.get(key) + 1}`);
    seen.set(key, band);
  }
  if (grayCount < 1) fail("no gray lead-in was drawn");
  return {
    columns: columns.size,
    edges: edges.length,
    grayEdges: grayCount,
    bands: 24,
  };
}

smokeParser();
const objPath = join(dir, "resample_cols_by_first_row.obj");
const pointsPath = join(dir, "points_detail.csv");
const rowsPath = join(dir, "first_rows.csv");
const objText = readFileSync(objPath, "utf8");
const summary = verify(objText, readFileSync(pointsPath, "utf8"), readFileSync(rowsPath, "utf8"));
const sha256 = createHash("sha256").update(readFileSync(objPath)).digest("hex");
const expected = "ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9";
if (sha256 !== expected) fail(`resample OBJ sha256 is ${sha256}`);
console.log(JSON.stringify({ ...summary, sha256, bytes: readFileSync(objPath).length }));
