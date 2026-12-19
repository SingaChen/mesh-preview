/**
 * step3 Excel readable_map (Singa iteration_0_cut_readable_map_step3_xfer.xls).
 * Grid axes, tokens, X/X+ transfer rows, and legend / XF fills — not Term.Type.
 */

import {
  BIFF8_DEFAULT_PALETTE,
  fillCssFromXf,
  findXlsSheet,
  parseXlsWorkbook,
  rgbForIcv,
} from "./xls.js";

export const EXCEL_LEGEND_FILLS = {
  wrap: "rgb(255,204,0)",
  increase: "rgb(204,255,204)",
  "wrap-inc": "rgb(153,204,0)",
  decrease: "rgb(255,153,204)",
  "wrap-dec": "rgb(255,102,0)",
  transfer: "rgb(204,204,255)",
  plain: "rgb(255,255,255)",
  empty: "rgb(192,192,192)",
};

export function isExcelReadableMapName(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  if (!/\.xlsx?$/i.test(base)) return false;
  if (/cols_resample|first_rows/i.test(base)) return false;
  return /readable_map|step3/i.test(base);
}

/** Thin Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isThinCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^thin_cylinder_bed\.xlsx?$/i.test(base);
}

/** Fat Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isFatCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^fat_cylinder_bed\.xlsx?$/i.test(base);
}

/** Increase Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isIncreaseCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^increase_cylinder_bed\.xlsx?$/i.test(base);
}

/** Decrease Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isDecreaseCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^decrease_cylinder_bed\.xlsx?$/i.test(base);
}

/** Standrad Cylinder plain-tube bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isStandradCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^standrad_cylinder_bed\.xlsx?$/i.test(base);
}

/** Dense Standrad Cylinder plain-tube bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isDenseStandradCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^dense_standrad_cylinder_bed\.xlsx?$/i.test(base);
}

/** Dense Increase Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isDenseIncreaseCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^dense_increase_cylinder_bed\.xlsx?$/i.test(base);
}

/** Dense Decrease Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isDenseDecreaseCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^dense_decrease_cylinder_bed\.xlsx?$/i.test(base);
}

/** Dense Thin Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isDenseThinCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^dense_thin_cylinder_bed\.xlsx?$/i.test(base);
}

/** Dense Fat Cylinder bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isDenseFatCylinderBedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^dense_fat_cylinder_bed\.xlsx?$/i.test(base);
}

/** Official-Bunny timing experiment. Explicit sheet only — folder discovery stays on step4-ring0. */
export function isBunnyExpReadableMap(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^exp-readable-map\.xlsx?$/i.test(base);
}

/** faces_ring ring-0 bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isFacesRing0BedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^faces_ring0_step4_bed\.xlsx?$/i.test(base);
}

/** faces_ring ring-1 bed chart. Explicit sample only — folder discovery stays on step4-ring0. */
export function isFacesRing1BedChart(name) {
  const base = String(name || "")
    .replaceAll("\\", "/")
    .split("/")
    .pop();
  return /^faces_ring1_step4_bed\.xlsx?$/i.test(base);
}

export function isKnitDir(dir) {
  return dir === "R" || dir === "L";
}

export function isTransferDir(dir) {
  return dir === "X" || dir === "X+";
}

export function isFlipDir(dir) {
  return dir === "Flip";
}

function tokenString(value) {
  if (value == null || value === "") return "";
  return String(value);
}

/** Strip a step4 F/B bed prefix so the glyph classifies like step3. */
export function excelGlyphToken(token) {
  return tokenString(token).replace(/^[FB](?=·|[.v^+\-←→↔])/, "");
}

export function excelLegendKind(token, dir) {
  const raw = tokenString(token);
  if (isFlipDir(dir) || raw === "⬆" || raw === "⬇" || raw.includes("↔")) return "flip";
  if (isTransferDir(dir) || /^[←→][RL]?\d+$/.test(raw) || /^[FB][←→](?:[RL]\d+|\d+)?$/.test(raw)) {
    return "transfer";
  }
  const t = excelGlyphToken(raw);
  if (/^[v^][LR]-/.test(t)) return "wrap-dec";
  if (/^[v^][LR]$/.test(t)) return "wrap";
  if (/^\+[RL]/.test(t)) return "increase";
  if (/^-[RL]/.test(t)) return "decrease";
  if (t === "·" || t === ".") return "plain";
  if (!t) return "empty";
  return "plain";
}

export function contrastText(fill) {
  const m = String(fill || "").match(/rgb\((\d+),(\d+),(\d+)\)/i);
  if (!m) return "#111318";
  const r = Number(m[1]) / 255;
  const g = Number(m[2]) / 255;
  const b = Number(m[3]) / 255;
  const lum = r * 0.3 + g * 0.59 + b * 0.11;
  return lum > 0.55 ? "#111318" : "#f4f4f4";
}

export function excelInk(kind, fill) {
  const resolved = fill || EXCEL_LEGEND_FILLS[kind] || EXCEL_LEGEND_FILLS.plain;
  return { fill: resolved, text: contrastText(resolved) };
}

function headerNeedles(headerRow) {
  const cols = [];
  for (let c = 1; c < headerRow.length; c++) {
    const n = Number(headerRow[c]);
    if (!Number.isFinite(n)) continue;
    cols.push({ sheetCol: c, needle: n });
  }
  return cols;
}

function sheetXfFill(sheet, styles, r, c) {
  const xfIndex = sheet.xfRows?.[r]?.[c];
  if (xfIndex == null) return { xf: null, fill: null };
  const xf = styles?.xf?.[xfIndex] || null;
  return { xf: xfIndex, fill: fillCssFromXf(xf, styles?.palette) };
}

function parseCellMapSheet(sheet) {
  const bySheet = new Map();
  const byBind = new Map();
  const foldLink = new Map();
  for (let r = 1; r < (sheet?.rows?.length || 0); r++) {
    const row = sheet.rows[r] || [];
    const sheetRow = Number(row[0]);
    const sheetCol = Number(row[1]);
    const bindRow = Number(row[2]);
    const bindCol = Number(row[3]);
    if (![sheetRow, sheetCol, bindRow, bindCol].every(Number.isInteger)) continue;
    const rec = { sheetRow, sheetCol, bindRow, bindCol };
    bySheet.set(`${sheetRow},${sheetCol}`, rec);
    byBind.set(`${bindRow},${bindCol}`, rec);
    if (row[4] != null && row[4] !== "" && Number.isInteger(Number(row[4]))) {
      foldLink.set(`${sheetRow},${sheetCol}`, Number(row[4]));
    }
  }
  return { bySheet, byBind, foldLink };
}

function parsePhysSheet(sheet) {
  const byCell = new Map();
  for (let r = 1; r < (sheet?.rows?.length || 0); r++) {
    const row = sheet.rows[r] || [];
    const sheetRow = Number(row[0]);
    const sheetCol = Number(row[1]);
    const bed = tokenString(row[2]);
    const phys = Number(row[3]);
    if (!Number.isInteger(sheetRow) || !Number.isInteger(sheetCol)) continue;
    if ((bed !== "F" && bed !== "B") || !Number.isInteger(phys)) continue;
    const key = `${sheetRow},${sheetCol}`;
    if (!byCell.has(key)) byCell.set(key, { bed, phys });
  }
  return byCell;
}

function parseFaceSheet(sheet) {
  const byCell = new Map();
  for (let r = 1; r < (sheet?.rows?.length || 0); r++) {
    const row = sheet.rows[r] || [];
    const sheetRow = Number(row[0]);
    const sheetCol = Number(row[1]);
    const face = Number(row[2]);
    if (!Number.isInteger(sheetRow) || !Number.isInteger(sheetCol) || !Number.isInteger(face) || face < 0) continue;
    const key = `${sheetRow},${sheetCol}`;
    const prev = byCell.get(key);
    if (prev == null) byCell.set(key, face);
    else if (Array.isArray(prev)) prev.push(face);
    else byCell.set(key, [prev, face]);
  }
  return byCell;
}

const NO_PHYSICAL_NEEDLE = { title: "无物理针", detail: "无物理针" };

/** Bed and physical needle already recorded on a cell. Column is not a needle. */
export function recordedPhysicalNeedle(cell) {
  const bed = cell?.bed;
  const phys = cell?.phys;
  if (bed !== "F" && bed !== "B") return null;
  if (!Number.isInteger(phys)) return null;
  return { bed, phys };
}

/** Cell text while the physical-needle toggle is on. F17 / B17, or — if the cell has a symbol but no recorded needle. */
export function physicalNeedleGlyph(cell) {
  const rec = recordedPhysicalNeedle(cell);
  if (rec) return `${rec.bed}${rec.phys}`;
  if (tokenString(cell?.token)) return "—";
  return "";
}

export function formatPhysicalNeedle(cell) {
  const rec = recordedPhysicalNeedle(cell);
  if (!rec) return { ...NO_PHYSICAL_NEEDLE };
  return {
    title: rec.bed === "F" ? "前床 F" : "后床 B",
    detail: `物理针 ${rec.phys}`,
  };
}

/**
 * 3D knit-bed display colors only. Front is amber and back is blue so the
 * two beds separate at a glance on the dark mesh. These are not the sheet fills.
 */
export const KNIT_BED_RGB = {
  F: [255 / 255, 176 / 255, 32 / 255],
  B: [56 / 255, 156 / 255, 255 / 255],
};

/**
 * Physical bed holding each stitch on the course where it is knitted.
 * Knit rows only (dir R or L). A face whose knit cells sit on both beds
 * is "FB" (a fold-crossing span). Transfer and flip rows are not that course.
 */
export function knitBedsByFace(map) {
  const counts = new Map();
  for (const cell of map?.cells || []) {
    if (!isKnitDir(cell.dir) || !tokenString(cell.token)) continue;
    if (!Number.isInteger(cell.faceIndex)) continue;
    if (cell.bed !== "F" && cell.bed !== "B") continue;
    let rec = counts.get(cell.faceIndex);
    if (!rec) {
      rec = { F: 0, B: 0 };
      counts.set(cell.faceIndex, rec);
    }
    rec[cell.bed] += 1;
  }
  const beds = new Map();
  for (const [face, rec] of counts) {
    beds.set(face, rec.F && rec.B ? "FB" : rec.B ? "B" : "F");
  }
  return beds;
}

export function formatPhysicalNeedles(records) {
  const known = [];
  for (const cell of records || []) {
    const rec = recordedPhysicalNeedle(cell);
    if (!rec) continue;
    known.push({ row: cell?.row, col: cell?.col, ...rec });
  }
  if (!known.length) return { ...NO_PHYSICAL_NEEDLE };
  const same = known.every((item) => item.bed === known[0].bed && item.phys === known[0].phys);
  if (same) return formatPhysicalNeedle(known[0]);
  return {
    title: "物理针",
    detail: known
      .map((item) => {
        const bed = item.bed === "F" ? "前床 F" : "后床 B";
        const where = Number.isInteger(item.row) && Number.isInteger(item.col) ? `行 ${item.row} 列 ${item.col} ` : "";
        return `${where}${bed} 物理针 ${item.phys}`;
      })
      .join(" · "),
  };
}

function parseLegendSheet(sheet) {
  const rows = [];
  for (const row of sheet?.rows || []) {
    const key = tokenString(row?.[0]);
    const note = tokenString(row?.[1]);
    if (!key && !note) continue;
    rows.push({ key, note });
  }
  return rows;
}

export function parseExcelReadableMap(data, { workbook } = {}) {
  const book = workbook || parseXlsWorkbook(data);
  const step =
    findXlsSheet(book, "step4-ring0") ||
    findXlsSheet(book, "step3") ||
    findXlsSheet(book, (s) => /step\s*4\s*-\s*ring\s*0|step\s*3/i.test(s.name)) ||
    findXlsSheet(book, "ring0") ||
    findXlsSheet(book, "ring1") ||
    book.sheets.find((s) => tokenString(s.rows?.[0]?.[0]).includes("dir"));
  if (!step?.rows?.length) {
    throw new Error("xls: missing readable_map sheet");
  }
  const styles = book.styles || { xf: [], palette: BIFF8_DEFAULT_PALETTE };
  const headerRow = step.rows[0] || [];
  const headerLabel = tokenString(headerRow[0]) || "dir\\col";
  const needles = headerNeedles(headerRow);
  if (!needles.length) {
    throw new Error("xls: step3 header has no needle columns");
  }
  const colMin = Math.min(...needles.map((n) => n.needle));
  const colMax = Math.max(...needles.map((n) => n.needle));
  const bedsCol = headerRow.findIndex((cell, index) => {
    if (index === 0) return false;
    const label = tokenString(cell);
    return label === "分布" || label === "此刻活针";
  });
  const bedsHeader = bedsCol > 0 ? tokenString(headerRow[bedsCol]) : "";
  const legend = parseLegendSheet(findXlsSheet(book, "legend"));
  const cellMap = parseCellMapSheet(findXlsSheet(book, "cellmap"));
  const physByCell = parsePhysSheet(findXlsSheet(book, "phys"));
  const faceByCell = parseFaceSheet(findXlsSheet(book, "faces"));

  const rows = [];
  const cells = [];
  let knitRow = 0;
  // One sheet row → one display row. Consecutive R/L knit segments stay
  // separate (mid-row decrease: R … X … R). Intercalated X/X+ are not
  // folded into the knit on either side. Click bind uses these indices.
  for (let r = 1; r < step.rows.length; r++) {
    const raw = step.rows[r] || [];
    const xfRow = step.xfRows?.[r] || [];
    const dir = tokenString(raw[0]);
    if (!dir) continue;
    const knit = isKnitDir(dir) ? knitRow : null;
    if (isKnitDir(dir)) knitRow += 1;
    const rowCells = [];
    for (const { sheetCol, needle } of needles) {
      const token = tokenString(raw[sheetCol]);
      const { xf, fill } = sheetXfFill(step, styles, r, sheetCol);
      const kind = excelLegendKind(token, dir);
      const resolvedFill = fill || EXCEL_LEGEND_FILLS[kind] || null;
      const recorded = physByCell.get(`${rows.length},${needle}`);
      const faceValue = faceByCell.get(`${rows.length},${needle}`);
      const faceIndex = Number.isInteger(faceValue) ? faceValue : Array.isArray(faceValue) ? faceValue[0] : null;
      const cell = {
        row: rows.length,
        sheetRow: r,
        col: needle,
        token,
        dir,
        knitRow: knit,
        xf,
        fill: resolvedFill,
        kind,
        source: "excel",
        bed: recorded?.bed,
        phys: recorded?.phys,
        faceIndex,
      };
      rowCells.push(cell);
      if (token || xfRow[sheetCol] != null) cells.push(cell);
    }
    rows.push({
      row: rows.length,
      sheetRow: r,
      dir,
      knitRow: knit,
      cells: rowCells,
      beds: bedsCol > 0 ? tokenString(raw[bedsCol]) : "",
    });
  }

  return {
    source: "excel",
    theme: "excel",
    sheet: step.name,
    headerLabel,
    needleCols: needles.map((n) => n.needle),
    rows,
    cells,
    header: {
      rows: rows.length,
      cells: cells.filter((c) => c.token).length,
      sheet: step.name,
      colMin,
      colMax,
    },
    legend,
    cellMap: cellMap.bySheet,
    bindToSheet: cellMap.byBind,
    foldLink: cellMap.foldLink,
    physByCell,
    faceByCell,
    bedsHeader,
    styles,
    xfers: [],
    rowMin: 0,
    rowMax: Math.max(0, rows.length - 1),
    colMin,
    colMax,
    knitRows: knitRow,
  };
}

function faceIndexFromJsonCell(cell) {
  if (Number.isInteger(cell?.tIdx)) return cell.tIdx;
  if (Array.isArray(cell?.extraIdx)) {
    for (const term of cell.extraIdx) if (Number.isInteger(term)) return term;
  }
  return null;
}

/**
 * Build the same readable-map structure parseExcelReadableMap produces, from
 * exp-readable-map.json, for shared step pages whose run no longer writes xls.
 * Same mapping as stage 7 parseJsonReadableMap: bed/phys from each sheet cell,
 * faceIndex is tIdx (then extraIdx), kind from token+dir as in the xls reader.
 * source stays "excel" so the chart is drawn with the Excel legend exactly as
 * the xls path draws it. Columns the json does not list are left out; the Excel
 * view paints those empty cells the same grey the xls gives them.
 */
export function parseJsonReadableMap(data) {
  const sheet = data?.sheet;
  if (!Array.isArray(sheet) || !sheet.length) {
    throw new Error("json: missing readable_map sheet");
  }
  const rows = [];
  const cells = [];
  const physByCell = new Map();
  const faceByCell = new Map();
  let knitRow = 0;
  let colMin = Infinity;
  let colMax = -Infinity;
  for (let index = 0; index < sheet.length; index += 1) {
    const raw = sheet[index] || {};
    const dir = tokenString(raw.dir);
    if (!dir) continue;
    const rowIndex = rows.length;
    if (Number.isInteger(raw.index) && raw.index !== rowIndex) {
      throw new Error("json: sheet index " + raw.index + " is not row " + rowIndex);
    }
    const knit = isKnitDir(dir) ? knitRow : null;
    if (isKnitDir(dir)) knitRow += 1;
    const rowCells = [];
    for (const cell of raw.cells || []) {
      const token = tokenString(cell?.token);
      const col = Number(cell?.col);
      if (!Number.isInteger(col)) continue;
      colMin = Math.min(colMin, col);
      colMax = Math.max(colMax, col);
      const kind = excelLegendKind(token, dir);
      const fill = cell?.fill || EXCEL_LEGEND_FILLS[kind] || null;
      const bed = cell?.bed === "F" || cell?.bed === "B" ? cell.bed : undefined;
      const phys = Number.isInteger(cell?.phys) ? cell.phys : undefined;
      const faceIndex = faceIndexFromJsonCell(cell);
      const mapped = {
        row: rowIndex,
        sheetRow: index + 1,
        col,
        token,
        dir,
        knitRow: knit,
        xf: null,
        fill,
        kind,
        source: "excel",
        bed,
        phys,
        faceIndex,
      };
      rowCells.push(mapped);
      if (token) cells.push(mapped);
      const key = rowIndex + "," + col;
      if ((bed === "F" || bed === "B") && Number.isInteger(phys)) {
        physByCell.set(key, { bed, phys });
      }
      const faces = [];
      if (Number.isInteger(cell?.tIdx)) faces.push(cell.tIdx);
      if (Array.isArray(cell?.extraIdx)) {
        for (const term of cell.extraIdx) if (Number.isInteger(term)) faces.push(term);
      }
      if (faces.length === 1) faceByCell.set(key, faces[0]);
      else if (faces.length > 1) faceByCell.set(key, faces);
    }
    rowCells.sort((a, b) => a.col - b.col);
    rows.push({
      row: rowIndex,
      sheetRow: index + 1,
      dir,
      knitRow: knit,
      cells: rowCells,
      beds: tokenString(raw.beds),
    });
  }
  if (!Number.isFinite(colMin)) {
    colMin = 0;
    colMax = 0;
  }
  const needleCols = [];
  for (let n = colMin; n <= colMax; n += 1) needleCols.push(n);
  return {
    source: "excel",
    theme: "excel",
    sheet: "json",
    headerLabel: "dir\\col",
    needleCols,
    rows,
    cells,
    header: {
      rows: rows.length,
      cells: cells.filter((c) => c.token).length,
      sheet: "json",
      colMin,
      colMax,
    },
    legend: [],
    cellMap: new Map(),
    bindToSheet: new Map(),
    foldLink: new Map(),
    physByCell,
    faceByCell,
    bedsHeader: "此刻活针",
    styles: null,
    xfers: [],
    rowMin: 0,
    rowMax: Math.max(0, rows.length - 1),
    colMin,
    colMax,
    knitRows: knitRow,
  };
}

/**
 * Generation-order knit-cell list. Do not use this to highlight Excel
 * cells — stitch_map_bind.json is the desktop pairing. Kept for callers
 * that only need a knit-token walk.
 */
/**
 * Knit-row tokens in carriage order. R walks columns upward, L walks them
 * downward. Transfer (X / X+) and flip rows are not knit passes.
 * The cell objects keep the sheet's bed, physical needle, and face.
 */
export function bedKnitTokens(map) {
  const tokens = [];
  for (const row of map?.rows || []) {
    if (!isKnitDir(row.dir)) continue;
    const occupied = (row.cells || []).filter((cell) => tokenString(cell.token));
    const ordered =
      row.dir === "L"
        ? [...occupied].sort((a, b) => b.col - a.col)
        : [...occupied].sort((a, b) => a.col - b.col);
    for (const cell of ordered) tokens.push(cell);
  }
  return tokens;
}

export function excelMapAsBindMap(map) {
  const cells = [];
  const knitRows = [];
  for (const row of map?.rows || []) {
    if (!isKnitDir(row.dir)) continue;
    const occupied = row.cells.filter((c) => c.token);
    const ordered =
      row.dir === "L"
        ? [...occupied].sort((a, b) => b.col - a.col)
        : [...occupied].sort((a, b) => a.col - b.col);
    const tokens = [];
    for (const c of ordered) {
      tokens.push(c.token);
      cells.push({
        row: row.knitRow,
        col: c.col,
        token: c.token,
        dir: row.dir,
      });
    }
    knitRows.push({
      row: row.knitRow,
      dir: row.dir === "L" ? "L" : "R",
      colStart: occupied.length ? Math.min(...occupied.map((c) => c.col)) : 0,
      colEnd: occupied.length ? Math.max(...occupied.map((c) => c.col)) : 0,
      tokens,
    });
  }
  const cols = cells.map((c) => c.col);
  return {
    source: "excel-bind",
    rows: knitRows,
    cells,
    header: map?.header || null,
    xfers: [],
    rowMin: knitRows.length ? 0 : 0,
    rowMax: knitRows.length ? knitRows.length - 1 : 0,
    colMin: cols.length ? Math.min(...cols) : map?.colMin || 0,
    colMax: cols.length ? Math.max(...cols) : map?.colMax || 0,
  };
}

export function namedExcelColorRgb(name) {
  switch (String(name || "").toLowerCase()) {
    case "gold":
      return rgbForIcv(51);
    case "green":
    case "light_green":
      return rgbForIcv(42);
    case "lime":
      return rgbForIcv(50);
    case "rose":
      return rgbForIcv(45);
    case "orange":
      return rgbForIcv(53);
    case "ice_blue":
    case "iceblue":
      return rgbForIcv(31);
    default:
      return null;
  }
}
