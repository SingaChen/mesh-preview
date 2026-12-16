/**
 * 2D grid from readable_map.txt or Singa step3 Excel.
 * Excel look wins for the xls view (legend / XF fills, not Term.Type).
 * Txt leftovers still use token ink; bound txt cells may use Type colors.
 */

import { excelInk, excelLegendKind, isFlipDir, isKnitDir, isTransferDir } from "./excel-map.js";
import { bindFaceForMapCell, mapCellsForStitch } from "./stitches.js";

export function tokenKind(token) {
  const t = String(token ?? "");
  if (t === "·" || t === ".") return "knit";
  if (t.startsWith("+")) return "increase";
  if (t.startsWith("-")) return "decrease";
  if (/R/.test(t) && !/L/.test(t)) return "turn-r";
  if (/L/.test(t)) return "turn-l";
  return "other";
}

/** Ink for leftover map cells that have no bound stitch Type. */
export function tokenInk(token) {
  switch (tokenKind(token)) {
    case "knit":
      return { fill: "#8c8c8c", text: "#111318" };
    case "increase":
      return { fill: "#2f8f4e", text: "#f4fff6" };
    case "decrease":
      return { fill: "#c43c3c", text: "#fff4f4" };
    case "turn-r":
      return { fill: "#e8e8e8", text: "#151515" };
    case "turn-l":
      return { fill: "#1a1a1a", text: "#f2f2f2" };
    default:
      return { fill: "#3a4554", text: "#eef2f7" };
  }
}

export function cellFill(cell) {
  if (cell?.source === "excel" || cell?.theme === "excel") {
    return excelInk(cell.kind || excelLegendKind(cell.token, cell.dir), cell.fill);
  }
  const c = cell?.termColor;
  if (c && Number.isFinite(c.r)) {
    const r = Math.round(c.r * 255);
    const g = Math.round(c.g * 255);
    const b = Math.round(c.b * 255);
    const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    return { fill: `rgb(${r},${g},${b})`, text: lum > 0.55 ? "#151515" : "#f4f4f4" };
  }
  return tokenInk(cell?.token);
}

function emptyExcelGrid(map) {
  return {
    grid: [],
    rowMin: 0,
    rowMax: 0,
    colMin: 0,
    colMax: 0,
    nRows: 0,
    nCols: 0,
    occupied: 0,
    xfers: [],
    header: map?.header || null,
    headerLabel: map?.headerLabel || "dir\\col",
    rows: [],
    source: "excel",
    theme: "excel",
    knitRows: 0,
  };
}

export function buildExcelReadableMapGrid(map) {
  if (!map?.rows?.length) return emptyExcelGrid(map);
  const rowMin = 0;
  const rowMax = map.rows.length - 1;
  const colMin = map.colMin;
  const colMax = map.colMax;
  const nRows = rowMax - rowMin + 1;
  const nCols = colMax - colMin + 1;
  const grid = Array.from({ length: nRows }, () => Array(nCols).fill(null));
  let occupied = 0;
  for (const row of map.rows) {
    for (const cell of row.cells || []) {
      const rr = cell.row - rowMin;
      const cc = cell.col - colMin;
      if (rr < 0 || rr >= nRows || cc < 0 || cc >= nCols) continue;
      if (!grid[rr][cc] && cell.token) occupied += 1;
      grid[rr][cc] = {
        row: cell.row,
        sheetRow: cell.sheetRow,
        col: cell.col,
        token: cell.token,
        dir: cell.dir,
        knitRow: cell.knitRow,
        isKnit: isKnitDir(cell.dir),
        isTransfer: isTransferDir(cell.dir),
        xf: cell.xf,
        fill: cell.fill,
        kind: cell.kind,
        bed: cell.bed,
        phys: cell.phys,
        source: "excel",
        stitchIndex: null,
        termType: null,
        termColor: null,
      };
    }
  }
  return {
    grid,
    rowMin,
    rowMax,
    colMin,
    colMax,
    nRows,
    nCols,
    occupied,
    xfers: [],
    header: map.header || null,
    headerLabel: map.headerLabel || "dir\\col",
    bedsHeader: map.bedsHeader || "",
    rows: map.rows,
    source: "excel",
    theme: "excel",
    knitRows: map.knitRows ?? map.rows.filter((r) => isKnitDir(r.dir)).length,
  };
}

export function buildReadableMapGrid(map, stitches = []) {
  if (map?.source === "excel") return buildExcelReadableMapGrid(map);
  if (!map?.rows?.length) {
    return {
      grid: [],
      rowMin: 0,
      rowMax: 0,
      colMin: 0,
      colMax: 0,
      nRows: 0,
      nCols: 0,
      occupied: 0,
      xfers: [],
      header: map?.header || null,
      rows: [],
      source: "txt",
      theme: "txt",
    };
  }
  const rowMin = map.rowMin;
  const rowMax = map.rowMax;
  const colMin = map.colMin;
  const colMax = map.colMax;
  const nRows = rowMax - rowMin + 1;
  const nCols = colMax - colMin + 1;
  const grid = Array.from({ length: nRows }, () => Array(nCols).fill(null));
  let occupied = 0;
  (map.cells || []).forEach((cell, i) => {
    const rr = cell.row - rowMin;
    const cc = cell.col - colMin;
    if (rr < 0 || rr >= nRows || cc < 0 || cc >= nCols) return;
    const stitch = i < stitches.length ? stitches[i] : null;
    if (!grid[rr][cc]) occupied += 1;
    grid[rr][cc] = {
      row: cell.row,
      col: cell.col,
      token: cell.token,
      dir: cell.dir,
      stitchIndex: stitch?.index ?? i,
      termType: stitch?.termType ?? null,
      termColor: stitch?.termColor ?? cell.termColor ?? null,
      source: "txt",
    };
  });
  return {
    grid,
    rowMin,
    rowMax,
    colMin,
    colMax,
    nRows,
    nCols,
    occupied,
    xfers: map.xfers || [],
    header: map?.header || null,
    rows: map.rows,
    source: "txt",
    theme: "txt",
  };
}

export function cellKey(row, col) {
  return `${row},${col}`;
}

/**
 * The ring-0 sheet inserts one transfer row. Bind display_row stays the
 * step3 index. Returns that sheet index, or null when the map is 1:1 with
 * the bind (step3) or the dirs do not line up as a single insert.
 */
export function recenterInsertIndex(map, bind) {
  if (!map?.rows?.length || !bind?.display_rows?.length) return null;
  if (map.source && map.source !== "excel") return null;
  const sheet = map.rows.map((row) => row.dir);
  const bound = bind.display_rows.map((row) => row?.dir);
  if (sheet.length === bound.length) return null;
  if (sheet.length !== bound.length + 1) return null;
  const hits = [];
  for (let i = 0; i < sheet.length; i++) {
    if (!isTransferDir(sheet[i])) continue;
    let aligned = true;
    for (let k = 0; k < i; k++) {
      if (sheet[k] !== bound[k]) {
        aligned = false;
        break;
      }
    }
    if (!aligned) continue;
    for (let k = 0; k < bound.length - i; k++) {
      if (sheet[i + 1 + k] !== bound[i + k]) {
        aligned = false;
        break;
      }
    }
    if (aligned) hits.push(i);
  }
  return hits.length === 1 ? hits[0] : null;
}

export function sheetRowForBindRow(bindRow, insertAt) {
  if (insertAt == null || !Number.isInteger(bindRow)) return bindRow;
  return bindRow < insertAt ? bindRow : bindRow + 1;
}

export function bindRowForSheetRow(sheetRow, insertAt) {
  if (insertAt == null || !Number.isInteger(sheetRow)) return sheetRow;
  if (sheetRow === insertAt) return null;
  return sheetRow > insertAt ? sheetRow - 1 : sheetRow;
}

function bedPrefix(token) {
  const raw = String(token ?? "");
  if (raw.startsWith("F")) return "F";
  if (raw.startsWith("B")) return "B";
  return "";
}

function hasCellMap(map) {
  return map?.bindToSheet instanceof Map && map.bindToSheet.size > 0;
}

function addFoldLink(keys, map, sheetRow, sheetCol) {
  const link = map?.foldLink?.get?.(`${sheetRow},${sheetCol}`);
  if (link == null) return;
  keys.add(cellKey(sheetRow, link));
}

/** Ring 0 rows after the inserted recenter draw both beds at chart+1. */
function rowShiftsColumns(map, sheetRow, insertAt) {
  if (insertAt == null || !Number.isInteger(sheetRow) || sheetRow <= insertAt) return false;
  const row = map?.rows?.[sheetRow];
  if (!row) return false;
  return (row.cells || []).some((cell) => bedPrefix(cell.token));
}

/** Bind chart column → sheet column. Null when that stitch is not on the sheet row. */
export function sheetColForBindCol(map, bindRow, bindCol, insertAt) {
  const sheetRow = sheetRowForBindRow(bindRow, insertAt);
  if (!rowShiftsColumns(map, sheetRow, insertAt)) return bindCol;
  for (const cell of map.rows[sheetRow].cells || []) {
    if (!cell?.token) continue;
    const bed = bedPrefix(cell.token);
    const chart = bed === "F" || bed === "B" ? cell.col - 1 : null;
    if (chart === bindCol) return cell.col;
  }
  return null;
}

/** Sheet column → bind chart column. Null on an empty shifted cell. */
export function bindColForSheetCol(map, sheetRow, sheetCol, insertAt) {
  if (!rowShiftsColumns(map, sheetRow, insertAt)) return sheetCol;
  const cell = (map.rows[sheetRow].cells || []).find((c) => c.col === sheetCol);
  if (!cell?.token) return null;
  const bed = bedPrefix(cell.token);
  if (bed === "F" || bed === "B") return sheetCol - 1;
  return sheetCol;
}

function isExcelView(map, grid) {
  return map?.source === "excel" || grid?.source === "excel" || grid?.theme === "excel";
}

function excelRowDir(grid, displayRow) {
  const meta = grid?.rows?.[displayRow] || grid?.rows?.find((row) => row.row === displayRow);
  return meta?.dir || null;
}

/**
 * Readable_map cells bound to one KnittingStitches face.
 * Excel: only desktop stitch_map_bind.json cells (display_row + needle).
 * Never highlight X / X+ transfer rows. No column-wide fallback.
 * Txt: existing generation-order pairing (cell i ↔ face i) plus row/col.
 */
function faceList(value) {
  if (Array.isArray(value)) return value.filter((face) => Number.isInteger(face));
  return Number.isInteger(value) ? [value] : [];
}

function keysForFace(map, face) {
  const keys = new Set();
  if (!map?.faceByCell || !Number.isInteger(face)) return keys;
  for (const [key, value] of map.faceByCell) {
    if (faceList(value).includes(face)) keys.add(key);
  }
  return keys;
}

export function highlightKeysForStitch(stitch, { map = null, grid = null, bind = null } = {}) {
  const keys = new Set();
  if (!stitch) return keys;
  if (map?.faceByCell?.size) return keysForFace(map, Number(stitch.index));
  if (isExcelView(map, grid)) {
    const cells = mapCellsForStitch(stitch, bind);
    if (hasCellMap(map)) {
      for (const cell of cells) {
        const rec = map.bindToSheet.get(`${cell.display_row},${cell.col}`);
        if (!rec) continue;
        const dir = map.rows?.[rec.sheetRow]?.dir;
        if (isTransferDir(dir) || isFlipDir(dir)) continue;
        keys.add(cellKey(rec.sheetRow, rec.sheetCol));
        addFoldLink(keys, map, rec.sheetRow, rec.sheetCol);
      }
      return keys;
    }
    const insertAt = recenterInsertIndex(map, bind);
    for (const cell of cells) {
      const row = sheetRowForBindRow(cell.display_row, insertAt);
      const col = sheetColForBindCol(map, cell.display_row, cell.col, insertAt);
      if (row == null || col == null) continue;
      const mapped = grid?.grid?.[row - (grid.rowMin || 0)]?.[col - grid.colMin];
      const dir = mapped?.dir || excelRowDir(grid, row);
      if (isTransferDir(dir) || isFlipDir(dir) || mapped?.isTransfer) continue;
      keys.add(cellKey(row, col));
    }
    return keys;
  }
  if (stitch.row != null && stitch.col != null) keys.add(cellKey(stitch.row, stitch.col));
  const index = Number(stitch.index);
  if (!Number.isFinite(index)) return keys;
  const cell = map?.cells?.[index];
  if (cell?.row != null && cell?.col != null) keys.add(cellKey(cell.row, cell.col));
  const rows = grid?.grid;
  if (!rows) return keys;
  for (const row of rows) {
    for (const mapped of row || []) {
      if (!mapped || mapped.stitchIndex !== index) continue;
      if (mapped.row == null || mapped.col == null) continue;
      keys.add(cellKey(mapped.row, mapped.col));
    }
  }
  return keys;
}

export function highlightKeysFromStitches(stitches, { map = null, grid = null, bind = null } = {}) {
  if (isExcelView(map, grid)) {
    const keys = new Set();
    for (const s of stitches || []) {
      for (const key of highlightKeysForStitch(s, { map, grid, bind })) keys.add(key);
    }
    return keys;
  }
  const keys = new Set();
  for (const s of stitches || []) {
    if (s?.row == null || s?.col == null) continue;
    keys.add(cellKey(s.row, s.col));
  }
  return keys;
}

function findBoundStitch(rec, stitches) {
  if (!rec) return null;
  const list = stitches || [];
  return (
    list.find((s) => s.index === rec.face_index) ||
    list.find(
      (s) =>
        s.path_index != null &&
        s.term_index != null &&
        s.path_index === rec.path_index &&
        s.term_index === rec.term_index,
    ) ||
    null
  );
}

/**
 * Reverse bind: Excel display_row + needle → KnittingStitches face.
 * Any cell of a multi-cell increase span resolves to the same face.
 * Transfer / empty cells have no face.
 */
export function stitchForMapCell(row, col, bind, stitches = null, map = null) {
  if (map?.faceByCell?.size) {
    const faces = faceList(map.faceByCell.get(`${Number(row)},${Number(col)}`));
    if (!faces.length) return null;
    const face = faces[0];
    if (Array.isArray(stitches)) return stitches.find((s) => s.index === face) || null;
    return { index: face, face_index: face, path_index: 0, term_index: face };
  }
  let bindRow;
  let bindCol;
  if (hasCellMap(map)) {
    const hit = map.cellMap.get(`${Number(row)},${Number(col)}`);
    if (!hit) return null;
    bindRow = hit.bindRow;
    bindCol = hit.bindCol;
  } else {
    const insertAt = recenterInsertIndex(map, bind);
    bindRow = bindRowForSheetRow(Number(row), insertAt);
    if (bindRow == null) return null;
    bindCol = bindColForSheetCol(map, Number(row), Number(col), insertAt);
    if (bindCol == null) return null;
  }
  const rec = bindFaceForMapCell(bindRow, bindCol, bind);
  if (!rec) return null;
  if (Array.isArray(stitches)) return findBoundStitch(rec, stitches);
  return {
    index: rec.face_index,
    face_index: rec.face_index,
    path_index: rec.path_index,
    term_index: rec.term_index,
    mapCells: rec.cells,
  };
}

/** Same keys as clicking the bound stitch face (whole term span). */
export function highlightKeysForMapCell(row, col, { map = null, grid = null, bind = null } = {}) {
  if (map?.faceByCell?.size) {
    const faces = faceList(map.faceByCell.get(`${Number(row)},${Number(col)}`));
    if (!faces.length) return new Set();
    const keys = new Set();
    for (const face of faces) {
      for (const key of keysForFace(map, face)) keys.add(key);
    }
    return keys;
  }
  let bindRow;
  let bindCol;
  if (hasCellMap(map)) {
    const hit = map.cellMap.get(`${Number(row)},${Number(col)}`);
    if (!hit) return new Set();
    bindRow = hit.bindRow;
    bindCol = hit.bindCol;
  } else {
    const insertAt = recenterInsertIndex(map, bind);
    bindRow = bindRowForSheetRow(Number(row), insertAt);
    if (bindRow == null) return new Set();
    bindCol = bindColForSheetCol(map, Number(row), Number(col), insertAt);
    if (bindCol == null) return new Set();
  }
  const rec = bindFaceForMapCell(bindRow, bindCol, bind);
  if (!rec) return new Set();
  return highlightKeysForStitch(
    {
      index: rec.face_index,
      path_index: rec.path_index,
      term_index: rec.term_index,
      mapCells: rec.cells,
    },
    { map, grid, bind },
  );
}
