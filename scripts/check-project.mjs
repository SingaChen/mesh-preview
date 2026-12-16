import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  indexFiles,
  isColumnFieldObjName,
  isColumnOrderName,
  isColumnPolylineName,
  isColumnTypeObjName,
  isManifestShape,
  isOverlayName,
  projectFromDiscovery,
  projectFromManifest,
  readableMapRank,
} from "../src/project.js";
import {
  activeRingIndex,
  applyDisplayModelsRange,
  facesRingSliderN,
  formatDisplayModelsLabel,
  formatHalfOpenRangeLabel,
  normalizeHalfOpenSlider,
  registerDisplayModel,
  sliceHalfOpen,
  stitchesVisibleForSliders,
} from "../src/range.js";
import {
  bindStitchesToMap,
  collectManifestRefs,
  colorForTermType,
  formatStitchPick,
  formatStitchPickParts,
  termTypeShortLabel,
  faceChunksFromFaces,
  facesRingChunksFromStitches,
  applyExtractColumnColors,
  extractTypeLegend,
  formatExtractRangeLabel,
  formatExtractStatus,
  parseColoredObj,
  parseColsResample,
  parseColsResampleField,
  parseExtractColumns,
  parseFacesRingLayout,
  parseFirstRows,
  parseReadableMap,
  parseReadableMapHeader,
  parseReadableMapXfers,
  parseStitchMapBind,
  applyStitchMapBind,
  bindFaceForMapCell,
  stitchesInRingRange,
  termCountsForRings,
  uniqueColIdsFromXls,
  xlsScaleMatrixRowCount,
} from "../src/stitches.js";
import {
  bindRowForSheetRow,
  buildReadableMapGrid,
  cellFill,
  highlightKeysForMapCell,
  highlightKeysForStitch,
  highlightKeysFromStitches,
  recenterInsertIndex,
  sheetRowForBindRow,
  stitchForMapCell,
  tokenKind,
} from "../src/readable-map.js";
import { STEP_PAGES, buildCircleStitchMesh, circleOffsetsFromHeader, loadStepReadableMap, pathSequenceFromRings, polylineFromVertexIds, weldCutMeshText } from "../src/bunny-step-pages.js";
import { DENSE_THIN_STEP_PAGES } from "../src/dense-thin-step-pages.js";
import { SHARED_STEP_PAGES_SHEET, defaultModelId, modelFromCatalog, page0Marks, pagesForSharedModel } from "../src/shared-step-pages.js";
import {
  PARTIAL_PAIR_LABEL,
  PREFIX_TABLE_LABEL,
  SCHEDULE_TABLE_LABEL,
  describeEndpointPairing,
  describeOptimizerProgress,
  describePartialPrefix,
  describeScheduleTable,
  isFormalKnit30,
  isReconstructedPairingPage,
  page5ProgressNote,
  page7ProgressNote,
  partialMeshNote,
} from "../src/failed-step-progress.js";
import {
  BUNNY_FLIP_NOTE,
  KNIT_CODE_CAPTION,
  KNIT_CODE_LEGEND,
  KNIT_OPENING_NOTE,
  KNIT_FUNCTION_COLORS,
  KNIT_FUNCTION_GAP,
  KNIT_FUNCTION_PAIRS,
  KNIT_FUNCTION_RAIL_NOTE,
  bindKnitCodeStitches,
  describeKnitCell,
  displayKnitModel,
  knitCellTravel,
  knitCodeBed,
  knitAlignedRowIndex,
  knitCodeCaption,
  knitCodeDisplayRows,
  knitRowCourse,
  knitRowKind,
  KNIT_ZOOM_MAX,
  KNIT_ZOOM_MIN,
  clampKnitZoom,
  knitCodeInitialScrollTop,
  knitCodeInk,
  knitZoomedScroll,
  knitZoomFactor,
  knitCodeLegend,
  knitFunctionTextColor,
  knitFunctionValue,
  knitRailCellText,
  knitRowBed,
  knitRowHasKnitting,
  knitRowTravelKind,
  knitRowWinding,
  knitDatMatrix,
  knitTableCells,
  knitTableColumns,
  parseKnitCode,
} from "../src/knit-code.js";
import { knitAnchoredScroll, knitDomFits, knitLayoutMetrics, knitPinnedScroll, knitViewportAnchor, knitWindowRange } from "../src/knit-live.js";
import { excelBedsWidth, hitTestContent, MAP_BEDS_W, MAP_CELL, MAP_CLICK_SLOP, MAP_HEAD_H, MAP_LABEL_W, panToKeepRectVisible, rowDirLabel, rowPurposeLabel, rowSideLabel } from "../src/map-view.js";
import { parseXlsWorkbook, rgbForIcv } from "../src/xls.js";
import {
  excelLegendKind,
  formatPhysicalNeedle,
  formatPhysicalNeedles,
  isDecreaseCylinderBedChart,
  isIncreaseCylinderBedChart,
  isStandradCylinderBedChart,
  isDenseStandradCylinderBedChart,
  isDenseIncreaseCylinderBedChart,
  isDenseDecreaseCylinderBedChart,
  isDenseThinCylinderBedChart,
  isDenseFatCylinderBedChart,
  isFatCylinderBedChart,
  knitBedsByFace,
  KNIT_BED_RGB,
  parseExcelReadableMap,
  physicalNeedleGlyph,
} from "../src/excel-map.js";
import { aspectFromSize, displayedSize, drawingMatchesDisplay, needsViewportSync } from "../src/viewport.js";
import { applyBaseChoice, defaultBaseLayers, hiddenBaseLayers, isBaseHidden, normalizeBaseLayers } from "../src/display.js";
import { NO_DAT_TITLE, datForSheet } from "../src/sheet-dat.js";
import { datForKnitSheet, datForKnitView, knitDatCatalog } from "../src/knitcode-dat.js";
import {
  PROMOTED_SCHEDULES,
  canonicalSheetId,
  scheduleBaseName,
} from "../src/row-schedule-catalog.js";
import {
  contentRangeTotal,
  forEachStripeTextChunk,
  linearizeSrgbColors,
  parseColoredSegmentObj,
  parseLineSegments,
  parseStripeResource,
  parseVertexColoredTriangles,
  seamHighlightPositions,
  separateStripePieces,
  srgbChannelToLinear,
  stripeStatusUsable,
} from "../src/stripe-field.js";
import {
  HEIGHT_CYLINDER_LABEL_FRACTIONS,
  bboxCenter,
  cutLabelPoint,
  formatHeight,
  liftFromCenter,
  pointAtArcFraction,
} from "../src/height-cylinder.js";
import {
  CROSS_BUCKET_COLUMN_LINE_PX,
  CROSS_BUCKET_SHEET,
  CROSS_BUCKET_UNPAIRED_COLOR,
  LEFT_SEAM_IS_CUT_ARC_ORIGIN,
  columnHeaderOrder,
  columnLayers,
  columnRole,
  linkedChainColor,
  parseObjPolylines,
  pointDistance,
  polylineDeviation,
  samePolyline,
} from "../src/cross-bucket-columns.js";
import { markLineTurns, markTurns, turnCounts } from "../src/stripe-turns.js";
import {
  COLUMN_FINISH_LINE_PX,
  COLUMN_FINISH_REMOVED_COLOR,
  COLUMN_FINISH_SHEET,
  finishKeptLayers,
  finishRemovedLayers,
} from "../src/column-finish.js";
import {
  COLUMN_ORDER_LINE_PX,
  COLUMN_ORDER_SHEET,
  LEFT_SEAM_COLOR,
  TRIMMED_COLOR,
  orderColumnLayers,
  orderRamp,
  recordsByColumn,
  rowBandMarks,
  samePointList,
  seamOverlay,
  trimmedLayers,
} from "../src/column-order.js";
import { parseStitchObj } from "../src/stripe-stitch.js";
import {
  PATH_STITCH_READOUT_MAX,
  assertPathFollowsCircles,
  currentPathIndex,
  formatPathStitch,
  indexPathSequence,
  pathVisibleSpan,
  reorderStitchMesh,
} from "../src/path-stitch.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sampleDir = join(root, "public", "sample");
const cylDir = join(sampleDir, "cylinder");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function knitMatrixSuffixHash(path) {
  const text = readFileSync(path, "utf8");
  const key = '\n  "matrix": ';
  const at = text.indexOf(key);
  if (at < 0) throw new Error(`knitting code is missing its matrix: ${path}`);
  return createHash("sha256").update(text.slice(at)).digest("hex");
}

/** Hash 14 body rows × 13 work columns in the same pretty suffix as the locked 13-wide table. */
function knitBodyWorkHash(matrix, start = 34, col0 = 3, col1 = 16) {
  const slice = matrix.slice(start, start + 14).map((row) => row.slice(col0, col1));
  const pretty = JSON.stringify(slice, null, 2);
  const wrapped =
    '\n  "matrix": ' +
    pretty
      .split("\n")
      .map((line, index) => (index === 0 ? line : `  ${line}`))
      .join("\n") +
    "\n}";
  return createHash("sha256").update(wrapped).digest("hex");
}

function liveKnitCount(knit) {
  return knit.rows.reduce(
    (sum, row) => sum + row.cells.filter((code) => code === 1 || code === 2 || code === 11 || code === 12).length,
    0,
  );
}

function needleSlice(knit, row) {
  return knit.columns.filter((col) => col.kind === "needle").map((col) => row.cells[col.needleIndex]);
}

/** Body rows only, garment-needle columns, so 11/12 are read on physical needles. */
function bodyNeedleTable(knit) {
  const cols = knit.columns.filter((col) => col.kind === "needle");
  return {
    ...knit,
    needles: cols.map((col) => col.needle),
    rows: knit.rows.filter((row) => row.bind !== false).map((row) => ({
      ...row,
      cells: cols.map((col) => row.cells[col.needleIndex]),
    })),
  };
}

/**
 * 11/12 mark only the first non-empty cell of the first knit-code row after a
 * short-row winding reversal (ccw ↔ cw). Front ↔ back with the same winding,
 * and a later row of that same winding, stay 1 or 2. Empty 0 is skipped.
 */
function assertShortRowTurnCodes(knit, label, { frame = false } = {}) {
  const allowed = frame ? [0, 1, 2, 11, 12, 13] : [0, 1, 2, 11, 12];
  let prev = null;
  for (const row of knit.rows) {
    const live = [];
    row.cells.forEach((code, index) => {
      assert(allowed.includes(code), `${label} row ${row.index} has code ${code}`);
      const bed = code === 1 || code === 11 ? "F" : code === 2 || code === 12 ? "B" : null;
      if (!bed) return;
      assert(row.winding === "ccw" || row.winding === "cw", `${label} row ${row.index} has a travel winding`);
      const toRight = row.winding === "ccw" ? bed === "F" : bed === "B";
      live.push({ index, code, bed, phys: knit.needles[index], toRight });
    });
    assert(live.length > 0, `${label} row ${row.index} has a stitch`);
    assert(live.every((cell) => cell.toRight === live[0].toRight), `${label} row ${row.index} travels one way`);
    const toRight = live[0].toRight;
    live.sort(
      (a, b) => (toRight ? a.phys - b.phys : b.phys - a.phys) || (toRight ? a.index - b.index : b.index - a.index),
    );
    const first = live[0];
    const turned = live.filter((cell) => cell.code === 11 || cell.code === 12);
    const reversed = (prev === "ccw" && row.winding === "cw") || (prev === "cw" && row.winding === "ccw");
    if (reversed) {
      assert(
        turned.length === 1 && turned[0].index === first.index && first.code === (first.bed === "F" ? 11 : 12),
        `${label} row ${row.index} marks only its first ${first.bed} stitch at needle ${first.phys} after ${prev}→${row.winding}`,
      );
    } else {
      assert(turned.length === 0, `${label} row ${row.index} is not a short-row turn`);
    }
    for (const cell of live) {
      if (reversed && cell.index === first.index) continue;
      assert(cell.code === (cell.bed === "F" ? 1 : 2), `${label} row ${row.index} keeps ordinary stitches`);
    }
    if (row.winding === "ccw" || row.winding === "cw") prev = row.winding;
  }
}

/**
 * Function rails wrap each table at that table's own width.
 * No shared 25-wide pattern, and no padding column drawn as knit-code 0.
 */
function assertFunctionRails(knit, width, label) {
  assert(KNIT_FUNCTION_PAIRS === 20 && KNIT_FUNCTION_GAP === 5, "function rails are 20 pairs and a 5-unit gap");
  assert(knitRailCellText() === "" && knitRailCellText({ role: "gap" }) === "", "a gap cell has no text");
  assert(
    knitRailCellText({ role: "function", slot: "mark", pair: 1 }) === "" &&
      knitRailCellText({ role: "function", slot: "number", pair: 1 }) === "1" &&
      knitRailCellText({ role: "function", slot: "number", pair: 20 }) === "20" &&
      knitRailCellText({ role: "function", side: "L", slot: "mark", pair: 7 }) === "12" &&
      knitRailCellText({ role: "function", side: "R", slot: "mark", pair: 3 }) === "" &&
      knitRailCellText({ role: "function", side: "R", slot: "mark", pair: 5 }) === "1",
    "a row with no direction leaves L1 at 1, and only named indicators have text",
  );
  const columns = knitTableColumns(knit);
  const patternAt = columns.findIndex((col) => col.role === "pattern");
  const lastPattern = columns.findLastIndex((col) => col.role === "pattern");
  const left = columns.filter((col) => col.role === "function" && col.side === "L");
  const right = columns.filter((col) => col.role === "function" && col.side === "R");
  assert(columns.length === 40 + 5 + width + 5 + 40, `${label} row is 40 + 5 + ${width} + 5 + 40`);
  assert(left.length === 40 && right.length === 40, `${label} has 20 pairs on each side`);
  assert(
    columns.slice(0, 40).every((col) => col.role === "function" && col.side === "L") &&
      columns.slice(40, 45).every((col) => col.role === "gap" && col.side === "left") &&
      columns.slice(45, 45 + width).every((col) => col.role === "pattern") &&
      columns.slice(45 + width, 50 + width).every((col) => col.role === "gap" && col.side === "right") &&
      columns.slice(50 + width).every((col) => col.role === "function" && col.side === "R"),
    `${label} lays out left rail, 5-gap, its own needles, 5-gap, right rail`,
  );
  assert(
    left[0].header === "?" &&
      left[0].slot === "mark" &&
      left[0].pair === 20 &&
      left[1].header === "L20" &&
      left[1].slot === "number" &&
      left[1].pair === 20 &&
      left[38].header === "?" &&
      left[38].slot === "mark" &&
      left[38].pair === 1 &&
      left[39].header === "L1" &&
      left[39].slot === "number" &&
      left[39].pair === 1 &&
      columns[patternAt - 7].header === "?" &&
      columns[patternAt - 7].pair === 1 &&
      columns[patternAt - 6].header === "L1" &&
      columns[patternAt - 6].slot === "number" &&
      columns.slice(patternAt - 5, patternAt).every((col) => col.role === "gap" && col.side === "left"),
    `${label} reads ? 20 … ? 1 then 5 empty units, with the L1 body against the gap`,
  );
  assert(
    columns.slice(lastPattern + 1, lastPattern + 6).every((col) => col.role === "gap" && col.side === "right") &&
      columns[lastPattern + 6].header === "R1" &&
      columns[lastPattern + 6].slot === "number" &&
      columns[lastPattern + 6].pair === 1 &&
      columns[lastPattern + 7].header === "?" &&
      columns[lastPattern + 7].pair === 1 &&
      columns.at(-2).header === "R20" &&
      columns.at(-2).slot === "number" &&
      columns.at(-1).header === "?" &&
      columns.at(-1).slot === "mark" &&
      columns.at(-1).pair === 20,
    `${label} reads 5 empty units then 1 ? … 20 ?, with the R1 body against the gap`,
  );
  assert(
    left.filter((col) => col.slot === "number").map((col) => col.pair).join(",") ===
      Array.from({ length: 20 }, (_, i) => 20 - i).join(",") &&
      right.filter((col) => col.slot === "number").map((col) => col.pair).join(",") ===
        Array.from({ length: 20 }, (_, i) => i + 1).join(",") &&
      left.every((col, index) => col.slot === (index % 2 === 0 ? "mark" : "number")) &&
      right.every((col, index) => col.slot === (index % 2 === 0 ? "number" : "mark")),
    `${label} mirrors ?n on the left and n? on the right`,
  );
  const pattern = columns.filter((col) => col.role === "pattern");
  const garment = pattern.filter((col) => Number.isInteger(col.needle));
  assert(
    pattern.length === width &&
      (garment.length === pattern.length
        ? pattern.map((col) => col.header).join(",") === knit.needles.join(",")
        : garment.map((col) => col.header).join(",") === knit.needles.join(",") &&
          pattern.every((col) => col.header === (Number.isInteger(col.needle) ? String(col.needle) : ""))) &&
      columns.every((col) => col.role === "function" || col.role === "gap" || col.role === "pattern"),
    `${label} does not pad past its last column, and pad/frame columns are not garment needles`,
  );
  const headerKey = columns.map((col) => `${col.role}:${col.side || ""}:${col.pair || ""}:${col.slot || ""}:${col.header}`).join("|");
  knit.rows.forEach((row, rowIndex) => {
    const drawn = knitTableCells(knit, rowIndex);
    const again = knitTableColumns(knit).map((col) => `${col.role}:${col.side || ""}:${col.pair || ""}:${col.slot || ""}:${col.header}`).join("|");
    assert(again === headerKey, `${label} rails stay aligned on every row`);
    const drawnPattern = drawn.filter((col) => col.role === "pattern");
    const rails = drawn.filter((col) => col.role !== "pattern");
    assert(
      drawnPattern.map((col) => col.code).join(",") === row.cells.join(",") &&
        drawnPattern.filter((col) => col.drawsEmptyNeedle).length === row.cells.filter((code) => code === 0).length,
      `${label} row ${rowIndex} draws the locked matrix and no extra knit-code 0`,
    );
    if (row.functionRails) {
      for (const col of drawn) {
        if (col.role === "gap") {
          assert(
            col.text === "" && col.fill == null && col.ink == null && col.code == null && col.drawsEmptyNeedle === false,
            `${label} row ${rowIndex} gap stays empty`,
          );
          continue;
        }
        if (col.role !== "function") continue;
        const bag = col.slot === "number" ? row.functionRails[`${col.side}_body`] : row.functionRails[`${col.side}_ind`];
        const key = String(col.pair);
        const has = bag && Object.prototype.hasOwnProperty.call(bag, key);
        const raw = has ? bag[key] : null;
        if (raw == null) {
          assert(
            col.text === "" && col.fill == null && col.ink == null && col.code == null && col.drawsEmptyNeedle === false,
            `${label} row ${rowIndex} ${col.side}${col.pair} ${col.slot} stays empty`,
          );
        } else {
          const fill = knit.colors?.[Number(raw)] || KNIT_FUNCTION_COLORS[Number(raw)];
          assert(
            col.text === String(raw) &&
              col.fill === fill &&
              col.ink === knitFunctionTextColor(fill) &&
              col.code == null &&
              col.drawsEmptyNeedle === false,
            `${label} row ${rowIndex} ${col.side}${col.pair} ${col.slot} copies ${raw} not a width-scaled rail`,
          );
        }
      }
      return;
    }
    const paint = (col, text, fill) =>
      col &&
      col.text === text &&
      col.fill === fill &&
      col.ink === knitFunctionTextColor(fill) &&
      col.code == null &&
      col.drawsEmptyNeedle === false;
    const at = (side, pair, slot) =>
      drawn.find((col) => col.role === "function" && col.side === side && col.pair === pair && col.slot === slot);
    const kind = knitRowTravelKind(row);
    const bed = knitRowBed(row);
    const knitting = knitRowHasKnitting(row);
    const body = kind === "right" ? ["6", "#00FFFF"] : kind === "left" ? ["7", "#FFFFFF"] : ["1", "#FF0000"];
    const l13 = at("L", 13, "mark");
    const r3 = at("R", 3, "mark");
    const r5 = at("R", 5, "mark");
    const indicatorsOk = row.role === "flip"
      ? l13.text === "0" && l13.fill === "#000000" && r3.text === "0" && r3.fill === "#000000" && paint(r5, "1", "#FF0000")
      : row.role === "transfer-front" || row.role === "transfer-back"
        ? paint(l13, row.role === "transfer-front" ? "81" : "82", row.role === "transfer-front" ? "#47869C" : "#6DA5B4") &&
          r3.text === "0" && r3.fill === "#000000" && paint(r5, "1", "#FF0000")
        : knitting
          ? (bed === "F"
              ? paint(l13, "81", "#47869C")
              : bed === "B"
                ? paint(l13, "82", "#6DA5B4")
                : l13.text === "" && l13.fill == null) &&
            paint(r3, "6", "#00FFFF") && r5.text === "" && r5.fill == null
          : l13.text === "" && l13.fill == null && r3.text === "" && r3.fill == null && paint(r5, "1", "#FF0000");
    const bodies = drawn.filter((col) => col.role === "function" && col.slot === "number" && col.pair !== 1);
    const namedMarks = new Set(["L7", "L10", "L11", "L13", "R3", "R5", "R6", "R11"]);
    const unnamed = drawn.filter((col) => col.slot === "mark" && !namedMarks.has(`${col.side}${col.pair}`));
    const gaps = drawn.filter((col) => col.role === "gap");
    assert(
      paint(at("L", 1, "number"), body[0], body[1]) &&
        paint(at("R", 1, "number"), body[0], body[1]) &&
        at("L", 1, "number").text === at("R", 1, "number").text &&
        bodies.length === 38 &&
        bodies.every((col) => paint(col, String(col.pair), KNIT_FUNCTION_COLORS[col.pair])) &&
        paint(at("L", 7, "mark"), "12", "#906CB4") &&
        paint(at("L", 10, "mark"), "4", "#0000FF") &&
        paint(at("L", 11, "mark"), "14", "#CF90C0") &&
        paint(at("R", 6, "mark"), "5", "#FF00FF") &&
        paint(at("R", 11, "mark"), "1", "#FF0000") &&
        indicatorsOk &&
        unnamed.every((col) => col.text === "" && col.fill == null && col.ink == null && col.code == null && col.drawsEmptyNeedle === false) &&
        gaps.every((col) => col.text === "" && col.fill == null && col.ink == null && col.code == null && col.drawsEmptyNeedle === false) &&
        drawn[patternAt - 6].slot === "number" &&
        drawn[patternAt - 6].pair === 1 &&
        drawn[patternAt - 7].text === "" &&
        drawn[patternAt - 7].slot === "mark" &&
        drawn[patternAt - 7].pair === 1 &&
        drawn[lastPattern + 6].slot === "number" &&
        drawn[lastPattern + 6].pair === 1 &&
        drawn[lastPattern + 7].text === "" &&
        drawn[lastPattern + 7].pair === 1 &&
        drawn[0].text === "" &&
        drawn[0].pair === 20 &&
        drawn[1].text === "20" &&
        drawn[1].fill === "#B276B2" &&
        drawn.at(-1).text === "" &&
        drawn.at(-1).pair === 20 &&
        drawn.at(-2).text === "20" &&
        drawn.at(-2).fill === "#B276B2" &&
        ((label !== "Standrad" && label !== "Dense Standrad") ||
          (rowIndex % 2 === 0 ? kind === "right" && bed === "F" && body[0] === "6" : kind === "left" && bed === "B" && body[0] === "7")),
      `${label} row ${rowIndex} fills L1/R1 from travel and only the named indicators`,
    );
  });
}

function railCell(knit, rowIndex, side, pair, slot) {
  return knitTableCells(knit, rowIndex).find(
    (col) => col.role === "function" && col.side === side && col.pair === pair && col.slot === slot,
  );
}

function assertStandradOpening(knit, raw) {
  const front = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  const back = [13, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2];
  const pattern = knitTableColumns(knit).filter((col) => col.role === "pattern");
  assert(
    raw.n_rows === 48 &&
      raw.n_cols === 23 &&
      raw.n_opening_rows === 34 &&
      raw.n_body_rows === 14 &&
      knit.rows.length === 48 &&
      knit.needles.length === 13 &&
      knit.needles.every((needle, index) => needle === index) &&
      pattern.length === 23 &&
      pattern[0].kind === "pad" &&
      pattern[0].header === "" &&
      pattern[2].kind === "frame" &&
      pattern[2].header === "" &&
      pattern[3].kind === "needle" &&
      pattern[3].needle === 0 &&
      pattern[3].header === "0" &&
      pattern[15].needle === 12 &&
      pattern[16].kind === "frame" &&
      pattern.slice(17).every((col) => col.kind === "pad" && col.header === ""),
    "Standrad opening canvas is 23 columns and needle 0 stays at column 3",
  );
  assert(
    knit.rows[0].cells.join(",") === "0,0,0,13,1,0,2,0,3,0,4,0,1,0,2,0,13,0,0,0,0,0,0" &&
      knit.rows[1].cells.join(",") === "0,0,0,13,1,0,2,0,1,0,2,0,1,0,2,0,13,0,0,0,0,0,0" &&
      knit.rows[0].winding === "ccw" &&
      knit.rows[1].winding === "cw",
    "opening rows 1–2 keep the 8-column cycle and the inset frame",
  );
  assert(
    knit.rows[12].cells[15] === 3 &&
      knit.rows[12].cells[14] === 51 &&
      knit.rows[13].cells[3] === 3 &&
      knit.rows[14].cells.join(",") === knit.rows[12].cells.join(",") &&
      knit.rows[15].cells.join(",") === knit.rows[13].cells.join(","),
    "opening rows 13–16 keep the edge 3 on 51 and 3/52",
  );
  assert(
    knit.rows.slice(0, 34).every((row) => row.bind === false && row.functionRails) &&
      knit.rows.slice(34).every((row, index) => {
        const slice = row.cells.slice(3, 16);
        const expect = index % 2 === 0 ? front : back;
        return (
          row.bind === true &&
          row.functionRails == null &&
          row.winding === "ccw" &&
          slice.join(",") === expect.join(",") &&
          row.cells.every((code, col) => {
            const backRow = index % 2 === 1;
            if (col === 16) return code === 13;
            if (col === 2) return code === (backRow ? 0 : 13);
            if (col >= 3 && col <= 15) return true;
            return code === 0;
          })
        );
      }) &&
      knit.rows[10].winding === "none" &&
      knit.rows[11].winding === "none" &&
      !knit.rows[10].cells.includes(13) &&
      !knit.rows[11].cells.includes(13) &&
      raw.row_winding.slice(34).every((winding) => winding === "ccw") &&
      raw.function_rails.slice(34).every((rails) => rails == null) &&
      raw.row_bind.slice(0, 34).every((flag) => flag === false) &&
      !raw.rules.row_turn.includes("每一行都算一次换行") &&
      raw.rules.row_turn.includes("没有短行折返") &&
      raw.rules.knit_frames.includes("紧贴该行实际编织格子") &&
      raw.rules.knit_frames.includes("翻针行和移针行不加 13"),
    "14 body rows keep the live work slice, with 13 tight against the knitted cells, ccw winding, and generator rails",
  );
  assert(
    railCell(knit, 4, "L", 12, "mark").text === "10" &&
      railCell(knit, 4, "L", 11, "mark").text === "13" &&
      railCell(knit, 4, "L", 10, "mark").text === "3" &&
      railCell(knit, 4, "R", 6, "mark").text === "22" &&
      railCell(knit, 4, "R", 19, "number").text === "120" &&
      railCell(knit, 4, "R", 19, "number").fill === "#90D8FC" &&
      railCell(knit, 4, "L", 1, "mark").text === "" &&
      railCell(knit, 4, "R", 20, "mark").text === "" &&
      railCell(knit, 3, "L", 12, "mark").text === "10",
    "an opening knit row copies the template rails, including L12 indicator 10",
  );
  assert(
    railCell(knit, 34, "L", 1, "number").text === "6" &&
      railCell(knit, 34, "L", 1, "number").fill === "#00FFFF" &&
      railCell(knit, 34, "R", 1, "number").text === "6" &&
      railCell(knit, 34, "L", 13, "mark").text === "81" &&
      railCell(knit, 34, "L", 11, "mark").text === "14" &&
      railCell(knit, 34, "L", 10, "mark").text === "4" &&
      railCell(knit, 34, "R", 6, "mark").text === "5" &&
      railCell(knit, 34, "L", 12, "mark").text === "" &&
      railCell(knit, 35, "L", 1, "number").text === "7" &&
      railCell(knit, 35, "L", 13, "mark").text === "82",
    "a body front ccw row keeps L1/R1 6, L13 81, L11 14, and R6 5",
  );
  const shown = knitCodeDisplayRows(knit);
  assert(
    shown.length === 48 &&
      shown[0].rowIndex === 47 &&
      shown[0].row.label === "第7环 后床  B12→B1（床图 row 6 / course 6 R，逆时针向左）" &&
      shown[47].rowIndex === 0 &&
      shown[47].row.label === "开头 1" &&
      knit.rows[34].label === "第1环 前床  F0→F12（床图 row 0 / course 0 R，逆时针向右）",
    "opening is drawn under the body, with the first knitted row at the bottom",
  );
  assert(
    knitCodeCaption(knit).startsWith(KNIT_CODE_CAPTION) &&
      knitCodeCaption(knit).includes("按幅宽适配的开头") &&
      knitCodeCaption(knit).includes("开头功能行抄自模板") &&
      knitCodeCaption(knit).includes("主体功能行不变") &&
      knitCodeLegend(knit)
        .map((item) => `${item.code}:${item.name}`)
        .join("|") === KNIT_CODE_LEGEND.map((item) => `${item.code}:${item.name}`).join("|"),
    "Standrad caption names the width-adapted opening and the legend still names 0–12",
  );
  assert(
    knit.colors[51] === "#FF9090" &&
      knit.colors[52] === "#C0FF90" &&
      knit.colors[116] === "#A9E5E7" &&
      knit.colors[117] === "#D8D8B4" &&
      knit.colors[13] === "#999999" &&
      knit.colors[16] === "#51FFDE" &&
      knit.colors[120] === "#90D8FC" &&
      knit.colors[99] === "#7F0000" &&
      knitCodeInk(51, knit.colors).text === "#111111" &&
      knitCodeInk(1, knit.colors).text === "#ffffff" &&
      knitCodeInk(4, knit.colors).text === "#ffffff" &&
      knitCodeInk(99, knit.colors).text === "#ffffff" &&
      knitCodeInk(6, knit.colors).text === "#111111" &&
      knitCodeInk(16, knit.colors).text === "#111111" &&
      knitCodeInk(116, knit.colors).text === "#111111" &&
      knitCodeInk(0, knit.colors).label === "",
    "opening DAT colors keep the Tiffany display palette and the contrast rule",
  );
  assert(
    knitCellTravel(knit.rows[34].winding, knit.rows[34].cells[3])?.text === "向右" &&
      knitCellTravel(knit.rows[35].winding, knit.rows[35].cells[15])?.text === "向左" &&
      knit.rows[35].cells[2] === 0 &&
      knit.rows[35].cells[3] === 13 &&
      knit.rows[35].cells[4] === 2 &&
      knitCellTravel(knit.rows[0].winding, 1)?.text === "向右" &&
      knitCellTravel(knit.rows[0].winding, 2)?.text === "向左" &&
      knitCellTravel(knit.rows[10].winding, 6)?.text === "操作行，无方向" &&
      knitCellTravel(knit.rows[0].winding, 0) == null &&
      describeKnitCell(knit, 34, 3) === "第1环 前床  F0→F12（床图 row 0 / course 0 R，逆时针向右） · 物理针 0 · 1 前床平针" &&
      describeKnitCell(knit, 35, 3) === "第1环 后床  B12→B1（床图 row 0 / course 0 R，逆时针向左） · 物理针 0 · 13" &&
      describeKnitCell(knit, 0, 0).includes("空位"),
    "body travel is unchanged, and opening non-zero cells can show that row's direction",
  );
  const bodyKnit = {
    ...knit,
    rows: knit.rows.filter((row) => row.bind !== false).map((row) => ({
      ...row,
      cells: pattern.filter((col) => col.kind === "needle").map((col) => row.cells[col.needleIndex]),
    })),
  };
  assertShortRowTurnCodes(bodyKnit, "Standrad body", { frame: true });
  assert(
    knit.rows.every((row) => !row.cells.includes(11) && !row.cells.includes(12)),
    "Standrad has no 11 or 12",
  );
  const standradObj = parseColoredObj(readFileSync(join(cylDir, "standrad_cylinder_KnittingStitches.obj"), "utf8"));
  const standradStitches = standradObj.faces.map((face, index) => ({ index, verts: face.verts }));
  const standradLayout = parseFacesRingLayout(readFileSync(join(cylDir, "standrad_cylinder_rings.json"), "utf8"));
  facesRingChunksFromStitches(standradStitches, {
    nRings: standradLayout.nFacesRing,
    termCounts: standradLayout.termCounts,
    ringTypes: standradLayout.ringTypes,
    colors: standradLayout.colors,
  });
  const standradBedMap = parseExcelReadableMap(readFileSync(join(cylDir, "standrad_cylinder_bed.xls")));
  const standradBind = bindKnitCodeStitches(knit, standradBedMap, standradStitches, null);
  const standradF0 = standradBind.byKey.get("34,3");
  assert(
    standradBind.bedTokens === 175 &&
      standradBind.knitCells === 175 &&
      standradBind.unmatched.length === 0 &&
      standradBind.byKey.size === 175 &&
      standradF0?.index === 0 &&
      standradF0.ring === 0 &&
      standradF0.termInRing === 0 &&
      !standradBind.byKey.has("35,3") &&
      !standradBind.byKey.has("0,4") &&
      !standradBind.byKey.has("34,2") &&
      !standradBind.byKey.has("34,16") &&
      !standradBind.byKey.has("35,2") &&
      !standradBind.byKey.has("35,16") &&
      [...standradBind.byKey.keys()].every((key) => Number(key.split(",")[0]) >= 34),
    "opening rows do not bind, frame 13s stay unbound, and body work cells still bind 175/175",
  );
}

{
  const railSpecs = [
    ["Standrad", "cylinder/standrad_cylinder_knitcode.json", 23, null],
    ["Dense Standrad", "dense-standrad/dense_standrad_cylinder_knitcode.json", 35, "98b00ea724e9a071aaab4f0bb8f2df4ab9f6f3409746787937677fb01d9e5bb4"],
    ["Decrease", "decrease/decrease_cylinder_knitcode.json", 22, "f0c5402bbd8796bccc8e1f0dc6eecdabc504a0945a21bba0e5fe967e95dc6b12"],
  ];
  const widths = [];
  for (const [label, rel, width, hash] of railSpecs) {
    const path = join(sampleDir, rel);
    const raw = JSON.parse(readFileSync(path, "utf8"));
    if (label === "Standrad") {
      assert(
        knitBodyWorkHash(raw.matrix) === "89099fb437ade1bec61ab04cd3ae12e0def7c1360faf966ae9a7846dfad4f867",
        "Standrad body work-slice sha256 keeps the back 13 against the 2s",
      );
    } else {
      assert(knitMatrixSuffixHash(path) === hash, `${label} matrix-suffix sha256 stays ${hash}`);
    }
    const knit = parseKnitCode(raw);
    assertFunctionRails(knit, width, label);
    widths.push(knitTableColumns(knit).filter((col) => col.role === "pattern").length);
    if (label === "Standrad") assertStandradOpening(knit, raw);
  }
  assert(
    widths.join(",") === "23,35,22" && new Set(widths).size === 3,
    "Standrad stays 23 columns, Dense Standrad is 35, and Decrease is 22",
  );
  assert(
    KNIT_FUNCTION_COLORS[1] === "#FF0000" &&
      KNIT_FUNCTION_COLORS[2] === "#00FF00" &&
      KNIT_FUNCTION_COLORS[3] === "#FFFF00" &&
      KNIT_FUNCTION_COLORS[4] === "#0000FF" &&
      KNIT_FUNCTION_COLORS[5] === "#FF00FF" &&
      KNIT_FUNCTION_COLORS[6] === "#00FFFF" &&
      KNIT_FUNCTION_COLORS[7] === "#FFFFFF" &&
      KNIT_FUNCTION_COLORS[8] === "#4A8999" &&
      KNIT_FUNCTION_COLORS[9] === "#6C2490" &&
      KNIT_FUNCTION_COLORS[10] === "#B4B4D8" &&
      KNIT_FUNCTION_COLORS[11] === "#FF67BD" &&
      KNIT_FUNCTION_COLORS[12] === "#906CB4" &&
      KNIT_FUNCTION_COLORS[13] === "#999999" &&
      KNIT_FUNCTION_COLORS[14] === "#CF90C0" &&
      KNIT_FUNCTION_COLORS[15] === "#8080FF" &&
      KNIT_FUNCTION_COLORS[16] === "#51FFDE" &&
      KNIT_FUNCTION_COLORS[17] === "#5291DB" &&
      KNIT_FUNCTION_COLORS[18] === "#007C91" &&
      KNIT_FUNCTION_COLORS[19] === "#EBEB24" &&
      KNIT_FUNCTION_COLORS[20] === "#B276B2" &&
      knitCodeInk(1).fill === KNIT_FUNCTION_COLORS[1] &&
      knitCodeInk(1).text === "#ffffff" &&
      knitCodeInk(2).fill === KNIT_FUNCTION_COLORS[2] &&
      knitCodeInk(2).text === "#111111" &&
      knitCodeInk(11).fill === KNIT_FUNCTION_COLORS[11] &&
      knitCodeInk(11).text === "#111111" &&
      knitCodeInk(12).fill === KNIT_FUNCTION_COLORS[12] &&
      knitCodeInk(12).text === "#111111" &&
      knitFunctionTextColor("#FF0000") === "#ffffff" &&
      knitFunctionTextColor("#FFFF00") === "#111111" &&
      knitFunctionTextColor("#00FFFF") === "#111111" &&
      knitFunctionTextColor("#FFFFFF") === "#111111" &&
      knitFunctionTextColor("#51FFDE") === "#111111" &&
      knitFunctionTextColor("#EBEB24") === "#111111" &&
      knitFunctionTextColor("#0000FF") === "#ffffff" &&
      knitFunctionTextColor("#6C2490") === "#ffffff" &&
      knitFunctionTextColor("#007C91") === "#ffffff" &&
      KNIT_FUNCTION_COLORS[81] === "#47869C" &&
      KNIT_FUNCTION_COLORS[82] === "#6DA5B4" &&
      knitFunctionTextColor("#47869C") === "#111111" &&
      knitFunctionTextColor("#6DA5B4") === "#111111",
    "function digits use the Tiffany display colors, and light grounds keep dark type",
  );
  const decrease = parseKnitCode(JSON.parse(readFileSync(join(sampleDir, "decrease/decrease_cylinder_knitcode.json"), "utf8")));
  const decreaseBody = (rowIndex) => {
    const drawn = knitTableCells(decrease, rowIndex);
    const body = drawn.find((col) => col.side === "L" && col.pair === 1 && col.slot === "number");
    const bedMark = drawn.find((col) => col.side === "L" && col.pair === 13 && col.slot === "mark");
    return { winding: decrease.rows[rowIndex].winding, body: body.text, fill: body.fill, bed: bedMark.text };
  };
  const cwFrontIndex = decrease.rows.find((row) => row.label.startsWith("第3环 前床  F3→F0")).index;
  const ccwFront = decreaseBody(34);
  const cwFront = decreaseBody(cwFrontIndex);
  const ccwBack = decreaseBody(35);
  const cwBack = decreaseBody(cwFrontIndex + 1);
  assert(
    ccwFront.winding === "ccw" &&
      ccwFront.body === "6" &&
      ccwFront.fill === "#00FFFF" &&
      ccwFront.bed === "81" &&
      cwFront.winding === "cw" &&
      cwFront.body === "7" &&
      cwFront.fill === "#FFFFFF" &&
      cwFront.bed === "81" &&
      ccwBack.winding === "ccw" &&
      ccwBack.body === "7" &&
      ccwBack.bed === "82" &&
      cwBack.winding === "cw" &&
      cwBack.body === "6" &&
      cwBack.fill === "#00FFFF" &&
      cwBack.bed === "82",
    "Decrease clockwise swaps L1/R1 against a counterclockwise row of the same bed",
  );
  const ops = parseKnitCode({
    needles: [0, 1],
    row_winding: ["none", "none", "none"],
    row_labels: ["operation front", "operation back", "operation empty"],
    matrix: [
      [1, 1],
      [2, 0],
      [0, 0],
    ],
  });
  const opCell = (rowIndex, side, pair, slot) =>
    knitTableCells(ops, rowIndex).find((col) => col.side === side && col.pair === pair && col.slot === slot);
  assert(
    knitRowTravelKind(ops.rows[0]) === "none" &&
      opCell(0, "L", 1, "number").text === "1" &&
      opCell(0, "L", 1, "number").fill === "#FF0000" &&
      opCell(0, "R", 1, "number").text === "1" &&
      opCell(0, "L", 13, "mark").text === "81" &&
      opCell(0, "R", 3, "mark").text === "6" &&
      opCell(0, "R", 5, "mark").text === "" &&
      opCell(1, "L", 13, "mark").text === "82" &&
      opCell(1, "L", 13, "mark").fill === "#6DA5B4" &&
      opCell(2, "L", 1, "number").text === "1" &&
      opCell(2, "L", 13, "mark").text === "" &&
      opCell(2, "R", 3, "mark").text === "" &&
      opCell(2, "R", 5, "mark").text === "1" &&
      opCell(2, "R", 5, "mark").fill === "#FF0000" &&
      opCell(2, "L", 7, "mark").text === "12" &&
      opCell(2, "L", 10, "mark").text === "4" &&
      opCell(2, "L", 11, "mark").text === "14" &&
      opCell(2, "R", 6, "mark").text === "5" &&
      opCell(2, "R", 11, "mark").text === "1" &&
      opCell(2, "L", 8, "mark").text === "" &&
      knitFunctionValue({ role: "function", side: "L", pair: 13, slot: "mark" }, ops.rows[2]).fill == null,
    "operation rows keep the constant indicators, and no-knit rows clear R3 and fill R5",
  );
}

const manifest = JSON.parse(readFileSync(join(sampleDir, "manifest.json"), "utf8"));
if (!isManifestShape(manifest)) throw new Error("sample manifest invalid");
if (manifest.name !== "Single_Cylinder_Test") throw new Error("default sample must be the cylinder");

const refs = collectManifestRefs(manifest);
for (const rel of refs) {
  readFileSync(join(sampleDir, rel));
}
assert(
  refs.some((r) => /cols_resample_field/.test(r)),
  "manifest must list cols_resample field obj",
);
assert(
  refs.some((r) => /cols_resample\.xls$/.test(r)),
  "manifest must list cols_resample xls",
);
assert(
  refs.some((r) => /first_rows\.xls$/.test(r)),
  "manifest must list first_rows xls",
);
assert(
  refs.some((r) => /faces_ring_layout\.json$/.test(r)),
  "manifest must list faces_ring_layout.json",
);
assert(
  refs.some((r) => /stitch_map_bind\.json$/.test(r)),
  "manifest must list desktop stitch_map_bind.json",
);
assert(
  refs.some((r) => /faces_ring0_step4_bed\.xls$/.test(r)),
  "manifest must list the faces-ring0 bed chart",
);
assert(
  !refs.some((r) => /iteration_0_cut_readable_map_step4_ring0\.xls$/.test(r) || /iteration_0_cut_readable_map\.txt$/.test(r)),
  "manifest must not list the removed 示例 bed",
);
assert(
  existsSync(join(cylDir, "iteration_0_cut_readable_map_step3_xfer.xls")),
  "step3 xls stays on disk as fallback",
);
assert(
  existsSync(join(cylDir, "iteration_0_cut_readable_map_step4_beds.xls")),
  "historical step4 beds xls stays on disk",
);
assert(!existsSync(join(root, "scripts", "build-step4-ring0.mjs")), "the older Step3 step4 generator is not in the repo");
assert(
  JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.test.includes("build-step4-faces-ring0.mjs --check") &&
    !JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts.test.includes("build-step4-ring0.mjs"),
  "npm test checks the faces-ring Step4 generator",
);
assert(
  refs.some((r) => /faces_ring0_step4_bed\.txt$/.test(r)),
  "manifest keeps the faces-ring0 txt companion",
);
assert(
  !refs.some((r) => /cols_resample_meta\.json$/.test(r)),
  "manifest must not list a cols_resample meta sidecar",
);

const entries = [
  { name: "manifest.json", path: "sample/manifest.json", text: JSON.stringify(manifest) },
  ...refs.map((rel) => {
    const full = join(sampleDir, rel);
    const name = rel.split("/").pop();
    if (/\.xlsx?$/i.test(rel)) {
      return { name, path: `sample/${rel}`, buffer: readFileSync(full) };
    }
    return { name, path: `sample/${rel}`, text: readFileSync(full, "utf8") };
  }),
];

const index = indexFiles(entries);
const fromManifest = projectFromManifest(manifest, index, "sample/manifest.json");
if (fromManifest.outputs.length !== 1) throw new Error("expected only the faces-ring0 sample output");
const facesOut = fromManifest.outputs[0];
if (!/faces_ring0_step4_bed\.xls$/i.test(facesOut.readableMapFile?.name || "")) {
  throw new Error("sample output must open faces_ring0_step4_bed.xls");
}
if (!/faces_ring0_step4_bed\.txt$/i.test(facesOut.readableMapTxtFile?.name || "")) {
  throw new Error("faces-ring0 output must keep its own txt");
}
if (!facesOut.stitchFile) throw new Error("expected stitch file");
if (!facesOut.readableMapFile) throw new Error("expected readable_map");
if (!facesOut.colsResampleFile) throw new Error("expected cols_resample field");
if (!facesOut.colsResampleXlsFile) throw new Error("expected cols_resample xls");
if (facesOut.colsResampleJsonFile) throw new Error("sample should not ship a cols_resample sidecar");
if (!facesOut.firstRowsFile) throw new Error("expected first_rows xls");
if (!facesOut.facesRingLayoutFile) throw new Error("expected faces_ring_layout.json");
if (!facesOut.stitchMapBindFile) throw new Error("expected stitch_map_bind.json");
{
  const zoomed = knitZoomedScroll(200, 40, 1, 2);
  const mainText = readFileSync(join(root, "src", "main.js"), "utf8");
  const cssText = readFileSync(join(root, "src", "style.css"), "utf8");
  assert(
    KNIT_ZOOM_MIN === 0.05 &&
      KNIT_ZOOM_MAX === 3 &&
      clampKnitZoom(0.01) === 0.05 &&
      clampKnitZoom(0.05) === 0.05 &&
      clampKnitZoom(0.1) === 0.1 &&
      clampKnitZoom(9) === 3 &&
      clampKnitZoom(1.25) === 1.25 &&
      clampKnitZoom("nope") === 1 &&
      knitZoomFactor(0) === 1 &&
      knitZoomFactor(100) < 1 &&
      knitZoomFactor(-100) > 1 &&
      Math.abs(zoomed - 440) < 1e-9 &&
      mainText.includes("onKnitWheel") &&
      mainText.includes('{ passive: false }') &&
      mainText.includes("zoomKnitToward") &&
      cssText.includes("--knit-scale") &&
      cssText.includes("--knit-fit: min(1, var(--knit-scale))") &&
      cssText.includes("--knit-line: calc(1px * var(--knit-fit))") &&
      cssText.includes("--knit-border:") &&
      cssText.includes("--knit-hair:") &&
      cssText.includes("--knit-idx: calc(40px * var(--knit-fit))") &&
      cssText.includes("font-size: calc(13px * var(--knit-fit))") &&
      cssText.includes("left: var(--knit-idx)") &&
      cssText.includes("@media (max-width: 719px)") &&
      cssText.includes("--knit-fit: var(--knit-scale)") &&
      cssText.includes("max-width: calc(100vw - var(--knit-idx) - 128px)") &&
      mainText.includes("onKnitTouchMove") &&
      mainText.includes("zoomKnitAroundCenter") &&
      mainText.includes("drawKnitLiveNow") &&
      mainText.includes("finishKnitLive") &&
      cssText.includes(".knit-live") &&
      cssText.includes("overflow-anchor: none"),
    "knitting-code wheel zoom stays between 0.05× and 3× and anchors on the cursor",
  );
  const wide = knitLayoutMetrics({ scale: 1, phone: false, guide: true, descText: 120, columns: 6 });
  const wideZoom = knitLayoutMetrics({ scale: 2, phone: false, guide: true, descText: 120, columns: 6 });
  const contentX = wide.gutter + 10;
  const contentY = wide.head + 6;
  const pinned = knitPinnedScroll({
    scrollLeft: 0,
    scrollTop: 0,
    viewX: contentX,
    viewY: contentY,
    edgeX: contentX,
    edgeY: contentY,
    oldLayout: wide,
    newLayout: wideZoom,
    rowCount: 8,
  });
  const col = wide.cols.findIndex((item) => contentX >= item.x && contentX < item.x + item.w);
  const box = wide.cols[col];
  const fx = (contentX - box.x) / box.w;
  const row = Math.floor((contentY - wide.head) / wide.row);
  const fy = (contentY - (wide.head + row * wide.row)) / wide.row;
  const next = wideZoom.cols[col];
  const expectLeft = next.x + fx * next.w - contentX;
  const expectTop = wideZoom.head + row * wideZoom.row + fy * wideZoom.row - contentY;
  const sticky = knitPinnedScroll({
    scrollLeft: 30,
    scrollTop: 40,
    viewX: 4,
    viewY: 4,
    edgeX: 16,
    edgeY: 4,
    oldLayout: wide,
    newLayout: wideZoom,
    rowCount: 8,
  });
  const phone = knitLayoutMetrics({ scale: 2, phone: true, guide: true, descText: 120, columns: 4, viewportWidth: 390 });
  const overview = knitLayoutMetrics({ scale: 0.05, phone: false, guide: true, descText: 120, columns: 124 });
  const windowed = knitWindowRange({
    scrollTop: overview.head + overview.row * 40,
    viewHeight: 800,
    padBottom: 12,
    head: overview.head,
    rowH: overview.row,
    rowCount: 712,
  });
  assert(
    wide.border === 1 &&
      wide.row === 33 &&
      wide.head === 34 &&
      wide.cols[2].w === 37 &&
      wideZoom.gutter === wide.gutter &&
      wideZoom.cols[2].w === 73 &&
      pinned.pinned === true &&
      Math.abs(pinned.scrollLeft - expectLeft) < 1e-6 &&
      Math.abs(pinned.scrollTop - expectTop) < 1e-6 &&
      sticky.pinned === false &&
      Math.abs(sticky.scrollLeft - knitZoomedScroll(30, 16, 1, 2)) < 1e-6 &&
      phone.fit === 2 &&
      phone.idxW === 80 &&
      overview.border === 0 &&
      overview.row === 1.6 &&
      !knitDomFits(overview, 800, 0, 12) &&
      knitDomFits(wide, 800, 0, 12) &&
      windowed.end - windowed.start <= 64 &&
      Math.abs(windowed.top + (windowed.end - windowed.start) * overview.row + windowed.bottom - 712 * overview.row) < 1e-6,
    "knitting-code gestures keep the cell under the cursor and cap the mounted rows",
  );
}
{
  const bedText = readFileSync(join(cylDir, "faces_ring0_step4_bed.txt"), "utf8");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(cylDir, name))).digest("hex");
  assert(
    shaFile("faces_ring0_step4_bed.txt") === "061985c9a5b659ff5b6064997741778a8b3249231c817231f4096f2b31034a6d" &&
      shaFile("faces_ring0_step4_bed.xls") === "170e217b55d30ad35011d2b45c82e25a2f3fe38d9b7f2662324f1a2d85537335" &&
      shaFile("faces_ring0_v2.dat") === "c8a902477e63db902931386067fda9355d293a17304fe046af695e1b180b90e4" &&
      shaFile("faces_ring0_v2.k") === "1458e5427ab4f4604080567c17920b38200e20d52a93ecac0ce784b229bd2850" &&
      shaFile("iteration_0_cut_cols_resample_field.obj") === "e02cb833c957f76454103d8c04f9ae623d7d1f3737069806e7bc1f09f3d80ca6" &&
      shaFile("iteration_0_cut_cols_resample_type.obj") === "3807252b4c17a350d9b2d370d826bc6ea9095e39aad9132142f5fc61d935c82b" &&
      shaFile("iteration_0_cut_cols_resample.xls") === "97cd70e63c7a060d636921f32dca785c90faa1b0d1c1b7c7759c4d11fa6180e8" &&
      !existsSync(join(cylDir, "faces_ring0_knitcode.dat")) &&
      !existsSync(join(cylDir, "faces_ring0_knitcode.k")),
    "official Bunny bed, dat, k, and columns stay put and no knitting-code .dat/.k is exported",
  );
  assert(
    facesOut.knitCodeFile?.name === "faces_ring0_knitcode.json",
    "faces-ring0 manifest hangs the Bunny knitting-code table",
  );
  const bunnyRaw = JSON.parse(readFileSync(join(cylDir, "faces_ring0_knitcode.json"), "utf8"));
  const bunny = parseKnitCode(bunnyRaw);
  const bunnyMap = parseExcelReadableMap(readFileSync(join(cylDir, "faces_ring0_step4_bed.xls")));
  const bunnyBind = bindKnitCodeStitches(bunny, bunnyMap, null, null);
  const sheetOps = [];
  for (const part of bedText.split(/\n(?=  row )/)) {
    const head = part.match(/^  row (\d+) (\S+)/);
    if (!head) continue;
    const token = part.match(/(⬆|⬇)@([FB])(\d+)/);
    const arrow = part.match(/course (\d+):[^\n]*([FB])(\d+)→([FB])(\d+)/);
    sheetOps.push({
      row: Number(head[1]),
      dir: head[2],
      glyph: token?.[1] || "",
      bed: token?.[2] || "",
      phys: token ? Number(token[3]) : null,
      course: arrow ? Number(arrow[1]) : null,
      from: arrow ? `${arrow[2]}${arrow[3]}` : "",
      to: arrow ? `${arrow[4]}${arrow[5]}` : "",
    });
  }
  const flips = sheetOps.filter((row) => row.dir === "Flip");
  const transfers = [];
  for (const part of bedText.split(/\n(?=  row )/)) {
    const head = part.match(/^  row (\d+) (\S+)/);
    if (!head || (head[2] !== "X" && head[2] !== "X+")) continue;
    const note = part.match(/course \d+:.*/)?.[0] || "";
    const tokens = [...part.matchAll(/([FB][←→])@[FB](-?\d+)/g)].map((match) => ({
      glyph: match[1],
      phys: Number(match[2]),
    }));
    const move = /移圈|套到/.test(note) || (head[2] === "X+" && /partial increase move|Transfer this increase/.test(note));
    const rack = /Rack|clear B\d+ with a|front seats toward|counts match and the beds are one needle apart/.test(note);
    transfers.push({ row: Number(head[1]), dir: head[2], note, tokens, kind: move ? "move" : rack ? "rack" : "other" });
  }
  const knits = sheetOps.filter((row) => row.dir === "R" || row.dir === "L");
  const drawnFlips = bunny.rows.filter((row) => row.role === "flip");
  const shiftOf = {
    "F←": { code: 21, companion: 30, delta: -1, role: "transfer-front" },
    "F→": { code: 24, companion: 30, delta: 1, role: "transfer-front" },
    "B←": { code: 31, companion: 20, delta: -1, role: "transfer-back" },
    "B→": { code: 34, companion: 20, delta: 1, role: "transfer-back" },
  };
  const codeAt = (row, phys) => {
    const needleIndex = bunny.columns.findIndex((col) => col.needle === phys);
    return { needleIndex, code: row.cells[needleIndex] };
  };
  const railAt = (rowIndex, side, pair, slot) =>
    knitTableCells(bunny, rowIndex).find(
      (col) => col.role === "function" && col.side === side && col.pair === pair && col.slot === slot,
    );
  const bedRows = new Set(bunny.rows.map((row) => row.bedRow).filter((row) => row != null));
  assert(
    bunny.model === "Bunny" &&
      flips.length === 16 &&
      drawnFlips.length === 16 &&
      bunnyRaw.n_flip_rows === 16 &&
      bunnyRaw.n_transfer_pairs === 68 &&
      bunnyRaw.n_loop_move_pairs === 33 &&
      bunnyRaw.n_balance_pairs === 35 &&
      bunnyRaw.n_transfer_rows_omitted === 0 &&
      bunnyRaw.n_rows === 291 &&
      bunnyRaw.n_cols === 29 &&
      bunnyRaw.n_knit_rows === 105 &&
      bunnyRaw.n_opening_rows === 34 &&
      transfers.length === 68 &&
      transfers.filter((row) => row.kind === "move").length === 33 &&
      transfers.filter((row) => row.kind === "rack").length === 35 &&
      transfers.every((row) => row.kind !== "other") &&
      knits.length > 0 &&
      knits.every((row) => bedRows.has(row.row)) &&
      transfers.every((row) => bunny.rows.filter((item) => item.bedRow === row.row).length === 2) &&
      flips.every((row) => bedRows.has(row.row)) &&
      bunny.rows.filter((row) => row.bedRow == null).length === 34 &&
      bunny.rows.at(-1).bedRow === Math.max(...sheetOps.map((row) => row.row)) &&
      bunny.needles[0] === -1 &&
      bunny.needles.at(-1) === 19 &&
      !bunny.rows.some((row) => row.label.includes("收针") || row.label.includes("结尾")),
    "Bunny draws every official flip and all 68 transfer rows, with no omitted rack",
  );
  for (const flip of flips) {
    const rows = bunny.rows.filter((row) => row.bedRow === flip.row);
    const forward = flip.glyph === "⬆" && flip.bed === "F" && flip.from === `F${flip.phys}` && flip.to === `B${flip.phys}`;
    const back = flip.glyph === "⬇" && flip.bed === "B" && flip.from === `B${flip.phys}` && flip.to === `F${flip.phys}`;
    const code = forward ? 20 : back ? 30 : 0;
    const placed = rows.length === 1 ? codeAt(rows[0], flip.phys) : { code: null };
    const live = rows.length === 1 ? rows[0].cells.filter((value) => value !== 0) : [];
    assert(
      rows.length === 1 &&
        code !== 0 &&
        placed.code === code &&
        live.length === 1 &&
        live[0] === code &&
        !rows[0].cells.includes(13) &&
        rows[0].winding === "none" &&
        rows[0].bind === false &&
        rows[0].functionRails == null &&
        rows[0].label.includes(code === 20 ? "前床翻后床" : "后床翻前床") &&
        rows[0].label.includes(`course ${flip.course}`) &&
        rows[0].label.includes("无方向") &&
        !rows[0].label.includes("向左") &&
        !rows[0].label.includes("向右"),
      `bed flip row ${flip.row} draws ${code} on needle ${flip.phys}`,
    );
    const l13 = railAt(rows[0].index, "L", 13, "mark");
    const l1 = railAt(rows[0].index, "L", 1, "number");
    const r1 = railAt(rows[0].index, "R", 1, "number");
    const r3 = railAt(rows[0].index, "R", 3, "mark");
    const r5 = railAt(rows[0].index, "R", 5, "mark");
    const unspecified = railAt(rows[0].index, "L", 8, "mark");
    const ink = knitCodeInk(code, bunny.colors);
    assert(
      l13.text === "0" &&
        l13.fill === "#000000" &&
        l13.ink === "#ffffff" &&
        l1.text === "1" &&
        l1.fill === "#FF0000" &&
        r1.text === "1" &&
        r3.text === "0" &&
        r3.fill === "#000000" &&
        r5.text === "1" &&
        r5.fill === "#FF0000" &&
        unspecified.text === "" &&
        unspecified.fill == null &&
        railAt(rows[0].index, "L", 7, "mark").text === "12" &&
        knitCellTravel(rows[0].winding, code)?.text === "操作行，无方向" &&
        !String(knitCellTravel(rows[0].winding, code)?.text || "").includes("向左") &&
        !String(knitCellTravel(rows[0].winding, code)?.text || "").includes("向右") &&
        describeKnitCell(bunny, rows[0].index, placed.needleIndex).includes(code === 20 ? "前床翻后床" : "后床翻前床") &&
        ink.label === String(code) &&
        (code === 20
          ? ink.fill === "#B276B2" && ink.text === "#111111"
          : ink.fill === "#7373B2" && ink.text === "#ffffff"),
      `flip row ${flip.row} uses the flip rails and shows ${code}`,
    );
  }
  const examples = [
    [6, 30, 18],
    [22, 20, 19],
    [36, 20, 18],
    [140, 30, 9],
    [165, 20, 7],
  ];
  for (const [bedRow, code, phys] of examples) {
    const row = bunny.rows.find((item) => item.bedRow === bedRow && item.role === "flip");
    assert(codeAt(row, phys).code === code, `map flip row ${bedRow} is ${code} on needle ${phys}`);
  }
  const codeCounts = { 21: 0, 24: 0, 31: 0, 34: 0 };
  for (const move of transfers.filter((row) => row.kind === "move")) {
    const pair = bunny.rows.filter((row) => row.bedRow === move.row);
    const spec = shiftOf[move.tokens[0]?.glyph];
    const sources = move.tokens.map((token) => token.phys);
    const same = move.tokens.every((token) => token.glyph === move.tokens[0].glyph);
    const shift = pair[0];
    const companion = pair[1];
    const placed = (row, phys) => (row ? codeAt(row, phys).code : null);
    const sourceOk = Boolean(spec) && sources.every((phys) => placed(shift, phys) === spec.code);
    const destOk = Boolean(spec) && sources.every((phys) => placed(companion, phys + spec.delta) === spec.companion);
    const elsewhere = (row, needles, code) =>
      bunny.needles.every((phys) => needles.includes(phys) || placed(row, phys) !== code);
    const l13s = pair.map((row) => railAt(row.index, "L", 13, "mark"));
    const wanted = spec?.role === "transfer-front" ? "81" : "82";
    if (spec) codeCounts[spec.code] += 1;
    assert(
      pair.length === 2 &&
        same &&
        spec &&
        shift.role === spec.role &&
        companion.role === spec.role &&
        shift.winding === "none" &&
        companion.winding === "none" &&
        shift.bind === false &&
        companion.bind === false &&
        shift.functionRails == null &&
        !shift.cells.includes(13) &&
        !companion.cells.includes(13) &&
        sourceOk &&
        destOk &&
        elsewhere(shift, sources, spec.code) &&
        Boolean(spec) &&
        elsewhere(companion, sources.map((phys) => phys + spec.delta), spec.companion) &&
        l13s.every((cell) => cell.text === wanted && (wanted === "81" ? cell.fill === "#47869C" : cell.fill === "#6DA5B4")) &&
        pair.every((row) => railAt(row.index, "L", 1, "number").text === "1") &&
        pair.every((row) => railAt(row.index, "R", 1, "number").text === "1") &&
        pair.every((row) => railAt(row.index, "R", 3, "mark").text === "0" && railAt(row.index, "R", 3, "mark").fill === "#000000") &&
        pair.every((row) => railAt(row.index, "R", 5, "mark").text === "1") &&
        pair.every((row) => railAt(row.index, "L", 8, "mark").text === "") &&
        shift.label.startsWith("移针  ") &&
        companion.label.startsWith("移针回翻") &&
        !shift.label.includes("向左") &&
        !shift.label.includes("向右") &&
        !companion.label.includes("向左") &&
        !companion.label.includes("向右") &&
        knitCellTravel(shift.winding, spec.code)?.text === "操作行，无方向" &&
        knitCellTravel(companion.winding, spec.companion)?.text === "操作行，无方向",
      `bed transfer row ${move.row} draws ${spec?.code || "?"} then ${spec?.companion || "?"} one needle along the arrow`,
    );
  }
  assert(
    codeCounts[21] === 5 && codeCounts[24] === 7 && codeCounts[31] === 5 && codeCounts[34] === 16,
    "loop moves are 5 front-left, 7 front-right, 5 back-left, and 16 back-right",
  );
  const row5 = transfers.find((row) => row.row === 5);
  const row28 = transfers.find((row) => row.row === 28);
  const row63 = bunny.rows.filter((row) => row.bedRow === 63);
  assert(
    row5.kind === "move" &&
      row5.tokens[0].glyph === "F←" &&
      row28.kind === "move" &&
      row28.tokens[0].glyph === "B→" &&
      codeAt(row63[1], -1).code === 30 &&
      codeAt(row63[0], 0).code === 21 &&
      bunny.rows.find((row) => row.bedRow === 5 && row.label.startsWith("移针  "))?.label ===
        "移针  前床左移 21 · F2…F18（床图 row 5 / course 3 X，操作行，无方向）" &&
      bunny.rows.find((row) => row.bedRow === 28 && row.label.startsWith("移针  "))?.label ===
        "移针  后床右移 34 · B0…B15（床图 row 28 / course 16 X，操作行，无方向）",
    "the earlier loop-move pairs keep their needle-index direction",
  );
  const heads = new Map();
  for (const part of bedText.split(/\n(?=  row )/)) {
    const head = part.match(/^  row (\d+) /);
    if (head) heads.set(Number(head[1]), part.split("\n")[0]);
  }
  const spanOf = (line, bed) => {
    const patterns = bed === "F"
      ? [/前\d+\[(-?\d+)…(-?\d+)\]/, /F\d+\[(-?\d+)…(-?\d+)\]/]
      : [/后\d+\[(-?\d+)…(-?\d+)\]/, /B\d+\[(-?\d+)…(-?\d+)\]/];
    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (match) return [Number(match[1]), Number(match[2])];
    }
    return null;
  };
  const balanceCounts = { 21: 0, 24: 0, 31: 0, 34: 0 };
  for (const rack of transfers.filter((row) => row.kind === "rack")) {
    const before = { F: spanOf(heads.get(rack.row), "F"), B: spanOf(heads.get(rack.row), "B") };
    const after = { F: spanOf(heads.get(rack.row + 1), "F"), B: spanOf(heads.get(rack.row + 1), "B") };
    const changed = ["F", "B"].filter((bed) => before[bed] && after[bed] && (before[bed][0] !== after[bed][0] || before[bed][1] !== after[bed][1]));
    const bed = changed[0];
    const delta = after[bed][0] - before[bed][0];
    const spec = bed === "F"
      ? delta < 0
        ? { code: 21, companion: 30, delta, role: "transfer-front" }
        : { code: 24, companion: 30, delta, role: "transfer-front" }
      : delta < 0
        ? { code: 31, companion: 20, delta, role: "transfer-back" }
        : { code: 34, companion: 20, delta, role: "transfer-back" };
    const pair = bunny.rows.filter((row) => row.bedRow === rack.row);
    const sources = [];
    for (let phys = before[bed][0]; phys <= before[bed][1]; phys += 1) sources.push(phys);
    const word = /front seats toward/.test(rack.note) ? "回座" : /Rack the back \+1|clear B\d+ with a/.test(rack.note) ? "整床横移" : "平衡";
    const placed = (row, phys) => codeAt(row, phys).code;
    balanceCounts[spec.code] += 1;
    assert(
      changed.length === 1 &&
        (delta === 1 || delta === -1) &&
        delta === after[bed][1] - before[bed][1] &&
        pair.length === 2 &&
        pair.every((row) => row.role === spec.role && row.winding === "none" && row.bind === false && !row.cells.includes(13)) &&
        sources.every((phys) => placed(pair[0], phys) === spec.code) &&
        sources.every((phys) => placed(pair[1], phys + delta) === spec.companion) &&
        pair[0].label.includes(word) &&
        pair[1].label.includes(word) &&
        !pair[0].label.includes("向左") &&
        !pair[0].label.includes("向右") &&
        railAt(pair[0].index, "L", 13, "mark").text === (spec.role === "transfer-front" ? "81" : "82") &&
        railAt(pair[1].index, "L", 13, "mark").text === (spec.role === "transfer-front" ? "81" : "82"),
      `balance bed row ${rack.row} follows the window by ${delta} on ${bed}`,
    );
  }
  const row65 = bunny.rows.filter((row) => row.bedRow === 65);
  assert(
    balanceCounts[21] === 4 &&
      balanceCounts[24] === 1 &&
      balanceCounts[31] === 23 &&
      balanceCounts[34] === 7 &&
      row65[0].label.includes("前床右移 24") &&
      row65[0].label.includes("F-1…F16") &&
      row65[0].label.includes("回座") &&
      row65[1].label.includes("落在 F0…F17") &&
      codeAt(row65[0], -1).code === 24 &&
      codeAt(row65[0], 16).code === 24 &&
      codeAt(row65[1], 0).code === 30 &&
      codeAt(row65[1], 17).code === 30 &&
      railAt(row65[0].index, "L", 13, "mark").text === "81" &&
      railAt(row65[1].index, "L", 13, "mark").text === "81" &&
      railAt(row65[0].index, "R", 3, "mark").text === "0" &&
      railAt(row65[0].index, "R", 5, "mark").text === "1",
    "bed row 65 reseats F-1…F16 one needle higher as 24, then 30 on F0…F17",
  );
  for (const row of bunny.rows) {
    if (row.bedRow == null || (row.winding !== "ccw" && row.winding !== "cw")) continue;
    const live = [];
    row.cells.forEach((code, index) => {
      if (code === 1 || code === 2 || code === 11 || code === 12) live.push(index);
    });
    const l13 = railAt(row.index, "L", 13, "mark");
    const l1 = railAt(row.index, "L", 1, "number");
    const r1 = railAt(row.index, "R", 1, "number");
    assert(
      live.length > 0 &&
        row.cells[live[0] - 1] === 13 &&
        row.cells[live[live.length - 1] + 1] === 13 &&
        !row.cells.includes(20) &&
        !row.cells.includes(30) &&
        !row.cells.includes(21) &&
        !row.cells.includes(24) &&
        !row.cells.includes(31) &&
        !row.cells.includes(34) &&
        row.functionRails == null &&
        (l13.text === "81" || l13.text === "82") &&
        (l1.text === "6" || l1.text === "7") &&
        l1.text === r1.text &&
        railAt(row.index, "R", 3, "mark").text === "6" &&
        railAt(row.index, "R", 5, "mark").text === "" &&
        (knitCellTravel(row.winding, row.cells[live[0]])?.text === "向左" ||
          knitCellTravel(row.winding, row.cells[live[0]])?.text === "向右"),
      `knit bed row ${row.bedRow} keeps its direction, 13s, and rails`,
    );
  }
  const columns = knitTableColumns(bunny);
  const decreaseKnit = parseKnitCode(
    JSON.parse(readFileSync(join(sampleDir, "decrease/decrease_cylinder_knitcode.json"), "utf8")),
  );
  assert(
    Object.keys(KNIT_FUNCTION_COLORS).length === 256 &&
      KNIT_FUNCTION_COLORS[20] === "#B276B2" &&
      KNIT_FUNCTION_COLORS[21] === "#FCB46C" &&
      KNIT_FUNCTION_COLORS[22] === "#FC9463" &&
      KNIT_FUNCTION_COLORS[24] === "#FCD8FC" &&
      KNIT_FUNCTION_COLORS[30] === "#7373B2" &&
      KNIT_FUNCTION_COLORS[31] === "#90D848" &&
      KNIT_FUNCTION_COLORS[34] === "#EBEBAC" &&
      knitCodeInk(20).fill === "#B276B2" &&
      knitCodeInk(20).label === "20" &&
      knitCodeInk(21).fill === "#FCB46C" &&
      knitCodeInk(24).fill === "#FCD8FC" &&
      knitCodeInk(30).label === "30" &&
      knitCodeInk(30).fill === "#7373B2" &&
      knitCodeInk(30).text === "#ffffff" &&
      knitCodeInk(31).fill === "#90D848" &&
      knitCodeInk(34).fill === "#EBEBAC" &&
      columns.filter((col) => col.role === "gap" && col.side === "left").length === KNIT_FUNCTION_GAP &&
      columns.filter((col) => col.role === "gap" && col.side === "right").length === KNIT_FUNCTION_GAP &&
      KNIT_FUNCTION_GAP === 5 &&
      columns.filter((col) => col.role === "function" && col.side === "L").length === KNIT_FUNCTION_PAIRS * 2 &&
      knitCodeCaption(bunny).includes("翻针已画：前床翻后床 20，后床翻前床 30") &&
      knitCodeCaption(bunny).includes("移针已画成两行") &&
      knitCodeCaption(bunny).includes("平衡、整床横移和回座用同样的两行") &&
      !knitCodeCaption(bunny).includes("移针未画") &&
      !knitCodeCaption(bunny).includes("平衡不画") &&
      !knitCodeCaption(bunny).includes("移针/翻针未画") &&
      knitCodeCaption(bunny).includes("开头功能行抄自模板") &&
      knitCodeCaption(decreaseKnit).includes("平衡、整床横移和回座用同样的两行") &&
      !knitCodeCaption(decreaseKnit).includes("移针/翻针未画") &&
      knitCodeLegend(bunny)
        .map((item) => item.code)
        .join(",") === "1,11,2,12,20,21,24,30,31,34,0" &&
      bunnyBind.unmatched.length === 0 &&
      bunnyBind.knitCells === bunnyBind.bedTokens &&
      bunnyBind.byKey.size === bunnyBind.knitCells &&
      bunny.rows
        .filter((row) => row.role === "flip" || row.role === "transfer-front" || row.role === "transfer-back")
        .every((row) => ![...bunnyBind.byKey.keys()].some((key) => key.startsWith(`${row.index},`))),
    "flip colours, rails, caption, and stitch binding stay inside the locked knit-code rules",
  );
  const diskEntries = readdirSync(cylDir)
    .map((name) => ({ name, path: `cylinder/${name}` }))
    .filter((entry) => /\.(xls|xlsx|obj|json|txt)$/i.test(entry.name));
  const discovered = projectFromDiscovery(indexFiles(diskEntries));
  assert(!discovered.outputs[0].knitCodeFile, "folder discovery does not attach Standrad knitting code to Bunny");
}

function assertOfficialStripeTables() {
  const bunnyPath = join(sampleDir, "cylinder/faces_ring0_knitcode.json");
  assert(
    createHash("sha256").update(readFileSync(bunnyPath)).digest("hex") ===
      "47b8cf229adfe257eecc169b50a9b757f4e3b590b0730717b7e127abb19d4603",
    "Official Bunny knitting code stays the audited table",
  );
  const standrad = JSON.parse(readFileSync(join(sampleDir, "cylinder/standrad_cylinder_knitcode.json"), "utf8"));
  const tables = [
    ["cylinder/standrad_cylinder_knitcode.json", 14, 0, 0, 0, 48, 0, 12, 0],
    ["increase/increase_cylinder_knitcode.json", 24, 1, 7, 5, 83, -2, 11, 0],
    ["decrease/decrease_cylinder_knitcode.json", 32, 5, 8, 10, 107, 0, 11, 0],
    ["thin/thin_cylinder_knitcode.json", 56, 8, 20, 18, 174, -2, 11, 2],
    ["fat/fat_cylinder_knitcode.json", 83, 7, 19, 17, 196, -4, 12, 0],
    ["dense-standrad/dense_standrad_cylinder_knitcode.json", 30, 0, 0, 0, 64, 0, 24, 0],
    ["dense-increase/dense_increase_cylinder_knitcode.json", 86, 3, 19, 12, 185, -2, 22, 0],
    ["dense-decrease/dense_decrease_cylinder_knitcode.json", 103, 12, 19, 17, 221, 0, 22, 1],
    ["dense-thin/dense_thin_cylinder_knitcode.json", 214, 22, 44, 40, 438, -4, 23, 2],
    ["dense-fat/dense_fat_cylinder_knitcode.json", 275, 15, 43, 40, 490, -5, 23, 0],
  ];
  for (const [rel, knits, flips, loops, balances, rows, lo, hi, closes] of tables) {
    const raw = JSON.parse(readFileSync(join(sampleDir, rel), "utf8"));
    const knit = parseKnitCode(raw);
    const mark = (row, side, pair) =>
      knitTableCells(knit, row.index).find((col) => col.role === "function" && col.side === side && col.pair === pair && col.slot === "mark");
    assert(
      raw.n_opening_rows === 34 &&
        raw.n_knit_rows === knits &&
        raw.n_flip_rows === flips &&
        raw.n_loop_move_pairs === loops &&
        raw.n_balance_pairs === balances &&
        raw.n_transfer_pairs === loops + balances &&
        raw.n_transfer_rows_omitted === 0 &&
        raw.n_rows === rows &&
        raw.n_rows === 34 + knits + flips + (loops + balances) * 2 &&
        knit.needles[0] === lo &&
        knit.needles.at(-1) === hi &&
        (raw.close_calls || []).length === closes &&
        JSON.stringify(raw.function_rails.slice(0, 34)) === JSON.stringify(standrad.function_rails.slice(0, 34)) &&
        JSON.stringify(raw.row_winding.slice(0, 34)) === JSON.stringify(standrad.row_winding.slice(0, 34)) &&
        !raw.row_labels.some((label) => label.includes("收针") || label.includes("结尾")) &&
        !raw.rules.operations_omitted.includes("整行省略") &&
        raw.rules.colors_tiffany_display["20"] === "#B276B2" &&
        raw.rules.colors_tiffany_display["30"] === "#7373B2" &&
        raw.rules.colors_tiffany_display["81"] === "#47869C" &&
        raw.rules.colors_tiffany_display["82"] === "#6DA5B4" &&
        Object.keys(raw.rules.colors_tiffany_display).length === 256,
      `${raw.model} keeps the locked official counts, opening, and palette`,
    );
    const byBed = new Map();
    for (const row of knit.rows) {
      if (row.bedRow == null) continue;
      const list = byBed.get(row.bedRow) || [];
      list.push(row);
      byBed.set(row.bedRow, list);
    }
    for (const row of knit.rows) {
      if (row.bedRow == null) continue;
      if (row.winding === "ccw" || row.winding === "cw") {
        const live = [];
        row.cells.forEach((code, index) => {
          if (code === 1 || code === 2 || code === 11 || code === 12) live.push(index);
        });
        const frames = [];
        row.cells.forEach((code, index) => {
          if (code === 13) frames.push(index);
        });
        assert(
          row.role == null && live.length > 0 && frames.length === 2 && frames[0] === live[0] - 1 && frames[1] === live.at(-1) + 1,
          `${raw.model} knit row ${row.index} keeps tight 13s`,
        );
        const front = row.cells.includes(1) || row.cells.includes(11);
        assert(mark(row, "L", 13).text === (front ? "81" : "82") && mark(row, "R", 5).text === "", `${raw.model} knit rails ${row.index}`);
      } else {
        assert(row.winding === "none" && row.bind === false && !row.cells.includes(13), `${raw.model} operation row ${row.index} has no direction and no 13`);
        const code = row.cells.find((value) => value !== 0);
        if (row.role === "flip") {
          assert((code === 20 || code === 30) && mark(row, "L", 13).text === "0" && mark(row, "R", 3).text === "0" && mark(row, "R", 5).text === "1", `${raw.model} flip rails ${row.bedRow}`);
        } else {
          const shift = byBed.get(row.bedRow).find((item) => item.label.startsWith("移针  "));
          const companion = byBed.get(row.bedRow).find((item) => item.label.startsWith("移针回翻"));
          const shiftCode = shift.cells.find((value) => value !== 0);
          const delta = shiftCode === 21 || shiftCode === 31 ? -1 : 1;
          const companionCode = shiftCode === 21 || shiftCode === 24 ? 30 : 20;
          const sources = knit.needles.filter((needle) => shift.cells[knit.columns.find((col) => col.needle === needle).needleIndex] === shiftCode);
          const landed = sources.every((needle) => companion.cells[knit.columns.find((col) => col.needle === needle + delta).needleIndex] === companionCode);
          const want = row.role === "transfer-front" ? "81" : "82";
          assert(
            byBed.get(row.bedRow).length === 2 &&
              landed &&
              companion.cells.filter((value) => value === companionCode).length === sources.length &&
              mark(row, "L", 13).text === want &&
              mark(row, "R", 3).text === "0" &&
              mark(row, "R", 5).text === "1" &&
              (code === shiftCode || code === companionCode),
            `${raw.model} transfer pair ${row.bedRow}`,
          );
        }
      }
    }
  }
  const stray = [];
  for (const entry of readdirSync(sampleDir, { recursive: true })) {
    if (/knitcode\.(dat|k)$/i.test(String(entry))) stray.push(entry);
  }
  assert(stray.length === 0, "no knitting-code .dat or .k was exported");
}

assertOfficialStripeTables();

function assertSideNeumannSwallow() {
  const dir = join(root, "experiments/bunny-exp-side-neumann-swallow");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  assert(
    shaFile("columns_polyline.obj") === "57b6f4f0be416ff300cb47c456cfb8f3f62216e3cf0ea9cf7b1cb9f0f6457bd6",
    "Side-Neumann polyline matches the SingaLab extract",
  );
  assert(
    shaFile("columns_type.obj") === "2245f77ad7075673654adc51ba18992588e19ef7538d0f85194c096570c5ccef",
    "Side-Neumann type matches the SingaLab extract",
  );
  assert(
    shaFile("columns_order.json") === "5727a48113410a38877277947bce71b4362305f4d74292d497a72ba2f1bdaaff",
    "Side-Neumann order matches the SingaLab extract",
  );
  assert(
    shaFile("summary.json") === "30c02bea541b48bad6df3904de20ea3e8a7f5bf10b59e5c167da190d6cbaed7c",
    "Side-Neumann summary matches the SingaLab extract",
  );
  const corridor = join(root, "experiments/bunny-corridor-field-swallow");
  const corridorSha = (name) => createHash("sha256").update(readFileSync(join(corridor, name))).digest("hex");
  assert(corridorSha("columns_polyline.obj") === "529046efbe2814c568da710f2df9e1eae3950d814777a82f7f0d0d5a27e0b5a0", "corridor polyline stays the previous extract");
  assert(
    createHash("sha256").update(readFileSync(join(sampleDir, "cylinder/faces_ring0_knitcode.json"))).digest("hex") ===
      "47b8cf229adfe257eecc169b50a9b757f4e3b590b0730717b7e127abb19d4603",
    "Official Bunny knitting code stays the audited table",
  );
  assert(!existsSync(join(dir, "official_bunny_cut.obj")) && !existsSync(join(dir, "official_bunny_cut_smoothed.obj")), "Side-Neumann sheet does not copy an official cut");
  assert(!existsSync(join(sampleDir, "bunny-exp-side-neumann-swallow")), "Side-Neumann assets stay out of public/sample");
  assert(datForSheet("bunny-exp-side-neumann-swallow") == null, "Side-Neumann sheet has no dat export");
  const summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  const order = JSON.parse(readFileSync(join(dir, "columns_order.json"), "utf8"));
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  assert(
    summary.n_columns === 118 &&
      summary.n_full === 9 &&
      summary.n_short === 109 &&
      summary.type_counts.FULL === 9 &&
      summary.type_counts.SHORT === 109 &&
      summary.column0_is_left_seam === true &&
      summary.last_is_right_seam === true &&
      summary.official_output_unchanged === true &&
      order.length === 118 &&
      order[0].index_column === 0 &&
      order[0].type === "FULL" &&
      order[0].bookend === "left_seam" &&
      order[117].index_column === 117 &&
      order[117].type === "FULL" &&
      order[117].bookend === "right_seam",
    "Side-Neumann summary labels 118 columns, 9 FULL, 109 short, with seam bookends",
  );
  const rels = collectManifestRefs(manifest);
  assert(
    manifest.name === "Exp: Side-Neumann swallow" &&
      manifest.outputs.length === 1 &&
      manifest.outputs[0].label === "Exp: Side-Neumann swallow" &&
      rels.join(",") === "columns_polyline.obj,columns_type.obj,columns_order.json",
    "Side-Neumann manifest lists only the three column files",
  );
  const entries = [
    { name: "manifest.json", path: "experiments/bunny-exp-side-neumann-swallow/manifest.json", text: JSON.stringify(manifest) },
    ...rels.map((rel) => ({
      name: rel,
      path: `experiments/bunny-exp-side-neumann-swallow/${rel}`,
      text: readFileSync(join(dir, rel), "utf8"),
    })),
  ];
  const proj = projectFromManifest(manifest, indexFiles(entries), entries[0].path);
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, `Side-Neumann sheet resolves: ${proj.warnings.join("; ")}`);
  const out = proj.outputs[0];
  assert(out.columnExtract === true && out.meshFile == null, "Side-Neumann sheet is columns without a mesh");
  assert(!out.readableMapFile && !out.knitCodeFile && !out.stitchFile && !out.colsResampleFile && !out.facesRingLayoutFile, "Side-Neumann sheet has no bed, knit code, or stitchmesh");
  const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry.text]));
  const extract = parseExtractColumns({
    polylineText: byName["columns_polyline.obj"],
    typeText: byName["columns_type.obj"],
    order,
  });
  assert(extract.problems.length === 0, `Side-Neumann columns disagree: ${extract.problems.join("; ")}`);
  assert(extract.columns.length === 118 && extract.colors.type && !extract.colors.field, "Side-Neumann preview has 118 type-colored columns and no field file");
  const counts = {};
  for (const col of extract.columns) counts[col.type] = (counts[col.type] || 0) + 1;
  assert(counts.FULL === 9 && counts.SHORT === 109 && Object.keys(counts).length === 2, `Side-Neumann types ${JSON.stringify(counts)}`);
  assert(extract.columns.every((col, i) => col.col === i), "Side-Neumann index_column is 0..117");
  applyExtractColumnColors(extract.columns, "type");
  assert(extract.columns[0].points[0].r === 1 && extract.columns[0].points[0].g === 0, "column 0 keeps the FULL type color");
  const short = extract.columns.find((col) => col.type === "SHORT");
  assert(short && short.points[0].r === 1 && short.points[0].g === 0.5, "a short column keeps its type color");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  assert(
    !page.includes('id="load-bunny-exp-side-neumann-swallow"') &&
      !page.includes('id="load-bunny-corridor-field-swallow"') &&
      /id="load-faces-ring0"[^>]*>Bunny<\/button>/.test(page) &&
      page.includes('id="load-dense-bunny-4split"') &&
      page.includes('id="load-dense-bunny-le"'),
    "Open menu keeps official Bunny and Dense Bunny; Side-Neumann and corridor swallow stay off the menu",
  );
  assert(
    app.includes('const BUNNY_SIDE_NEUMANN_SHEET = "bunny-exp-side-neumann-swallow"') &&
      app.includes("loadBunnySideNeumannSwallow") &&
      app.includes("isBunnySideNeumannSheet(sheetQuery())") &&
      app.includes('setSheetQuery("faces-ring0")') &&
      app.includes("column 0 left seam") &&
      app.includes("last column right seam") &&
      !app.includes("bunny-exp-side-neumann-swallow.dat"),
    "Side-Neumann loads from its own query and does not become the default sheet",
  );
}

assertSideNeumannSwallow();

function assertSideNeumannUniformSwallow() {
  const dir = join(root, "experiments/bunny-exp-side-neumann-uniform-swallow");
  const prior = join(root, "experiments/bunny-exp-side-neumann-swallow");
  const shaFile = (folder, name) => createHash("sha256").update(readFileSync(join(folder, name))).digest("hex");
  assert(
    shaFile(dir, "columns_polyline.obj") === "782d669e531855f2105a5744d3aa699892545eaae842a487ac58c9ca532d8c5c",
    "one-pass Side-Neumann polyline matches the SingaLab extract",
  );
  assert(
    shaFile(dir, "columns_type.obj") === "ed3ac4726d9561eaf85b15803d5b848f2b0a711fb62e8099ed00ff3ab4da5a9d",
    "one-pass Side-Neumann type matches the SingaLab extract",
  );
  assert(
    shaFile(dir, "columns_order.json") === "082bd42ba0fdf9693c9f35ac2783307ff665bbfe7ffc84d95f966d8f778f49a5",
    "one-pass Side-Neumann order matches the SingaLab extract",
  );
  assert(
    shaFile(dir, "summary.json") === "5b03b82adffe3131296a51779a75053489803e974fee222ea39dd6bbc9704a34",
    "one-pass Side-Neumann summary matches the SingaLab extract",
  );
  assert(
    shaFile(prior, "columns_polyline.obj") === "57b6f4f0be416ff300cb47c456cfb8f3f62216e3cf0ea9cf7b1cb9f0f6457bd6" &&
      shaFile(prior, "summary.json") === "30c02bea541b48bad6df3904de20ea3e8a7f5bf10b59e5c167da190d6cbaed7c",
    "the earlier Side-Neumann swallow extract stays byte-identical",
  );
  const corridor = join(root, "experiments/bunny-corridor-field-swallow");
  assert(
    shaFile(corridor, "columns_polyline.obj") === "529046efbe2814c568da710f2df9e1eae3950d814777a82f7f0d0d5a27e0b5a0",
    "corridor polyline stays the previous extract",
  );
  assert(!existsSync(join(dir, "official_bunny_cut.obj")) && !existsSync(join(dir, "REPORT.md")) && !existsSync(join(dir, "sha256.txt")), "one-pass sheet copies only the four extract files plus its manifest");
  assert(!existsSync(join(sampleDir, "bunny-exp-side-neumann-uniform-swallow")), "one-pass assets stay out of public/sample");
  assert(datForSheet("bunny-exp-side-neumann-uniform-swallow") == null, "one-pass sheet has no dat export");
  const summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  const order = JSON.parse(readFileSync(join(dir, "columns_order.json"), "utf8"));
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  assert(
    summary.n_columns === 89 &&
      summary.n_full_height === 13 &&
      summary.n_short === 76 &&
      summary.type_counts.FULL === 13 &&
      summary.type_counts.SHORT_BEGIN + summary.type_counts.SHORT_END + summary.type_counts.SHORT_INNER === 76 &&
      summary.column0_is_left_seam === true &&
      summary.last_is_right_seam === true &&
      summary.official_output_unchanged === true &&
      order.length === 89 &&
      order[0].index_column === 0 &&
      order[0].type === "FULL" &&
      order[0].bookend === "left_seam" &&
      order[88].index_column === 88 &&
      order[88].type === "FULL" &&
      order[88].bookend === "right_seam",
    "one-pass summary labels 89 columns, 13 full-height, 76 short, with seam bookends",
  );
  const rels = collectManifestRefs(manifest);
  assert(
    manifest.name === "Exp: Side-Neumann one-pass swallow" &&
      manifest.outputs.length === 1 &&
      manifest.outputs[0].label === "Exp: Side-Neumann one-pass swallow" &&
      rels.join(",") === "columns_polyline.obj,columns_type.obj,columns_order.json",
    "one-pass manifest lists only the three column files",
  );
  const entries = [
    { name: "manifest.json", path: "experiments/bunny-exp-side-neumann-uniform-swallow/manifest.json", text: JSON.stringify(manifest) },
    ...rels.map((rel) => ({
      name: rel,
      path: `experiments/bunny-exp-side-neumann-uniform-swallow/${rel}`,
      text: readFileSync(join(dir, rel), "utf8"),
    })),
  ];
  const proj = projectFromManifest(manifest, indexFiles(entries), entries[0].path);
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, `one-pass sheet resolves: ${proj.warnings.join("; ")}`);
  const out = proj.outputs[0];
  assert(out.columnExtract === true && out.meshFile == null, "one-pass sheet is columns without a mesh");
  assert(!out.readableMapFile && !out.knitCodeFile && !out.stitchFile && !out.colsResampleFile && !out.facesRingLayoutFile, "one-pass sheet has no bed, knit code, or stitchmesh");
  const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry.text]));
  const extract = parseExtractColumns({
    polylineText: byName["columns_polyline.obj"],
    typeText: byName["columns_type.obj"],
    order,
  });
  assert(extract.problems.length === 0, `one-pass columns disagree: ${extract.problems.join("; ")}`);
  assert(extract.columns.length === 89 && extract.colors.type && !extract.colors.field, "one-pass preview has 89 type-colored columns and no field file");
  const counts = {};
  for (const col of extract.columns) counts[col.type] = (counts[col.type] || 0) + 1;
  assert(
    counts.FULL === 13 &&
      counts.SHORT_BEGIN === 34 &&
      counts.SHORT_END === 3 &&
      counts.SHORT_INNER === 39 &&
      Object.keys(counts).length === 4,
    `one-pass types ${JSON.stringify(counts)}`,
  );
  assert(extract.columns.every((col, i) => col.col === i), "one-pass index_column is 0..88");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  assert(
    !page.includes('id="load-bunny-exp-side-neumann-uniform-swallow"') &&
      !page.includes('id="load-bunny-exp-side-neumann-swallow"') &&
      !page.includes('id="load-bunny-corridor-field-swallow"') &&
      /id="load-faces-ring0"[^>]*>Bunny<\/button>/.test(page),
    "Open menu keeps Bunny and leaves the one-pass swallow off the menu",
  );
  assert(
    app.includes('const BUNNY_SIDE_NEUMANN_UNIFORM_SHEET = "bunny-exp-side-neumann-uniform-swallow"') &&
      app.includes("loadBunnySideNeumannUniformSwallow") &&
      app.includes("isBunnySideNeumannUniformSheet(sheetQuery())") &&
      app.includes('if (!sheetQuery()) setSheetQuery("faces-ring0")') &&
      app.includes("full-height") &&
      app.includes("不是官方 Bunny") &&
      !app.includes("bunny-exp-side-neumann-uniform-swallow.dat"),
    "one-pass loads only from its query and leaves the empty query on faces-ring0",
  );
}

assertSideNeumannUniformSwallow();

function assertSideNeumannWeightedSwallow() {
  const dir = join(root, "experiments/bunny-exp-side-neumann-weighted-swallow");
  const uniform = join(root, "experiments/bunny-exp-side-neumann-uniform-swallow");
  const prior = join(root, "experiments/bunny-exp-side-neumann-swallow");
  const corridor = join(root, "experiments/bunny-corridor-field-swallow");
  const shaFile = (folder, name) => createHash("sha256").update(readFileSync(join(folder, name))).digest("hex");
  assert(
    shaFile(dir, "columns_polyline.obj") === "b4a7e3b2953571141f23600e80da1823f21289ad0cf4461b9a3e56b98007804c",
    "σ-weighted Side-Neumann polyline matches the SingaLab extract",
  );
  assert(
    shaFile(dir, "columns_type.obj") === "99b2abbaf961f06622b750f92071ba2133b28a3ecbb3de7661adfd7ec5e9d63f",
    "σ-weighted Side-Neumann type matches the SingaLab extract",
  );
  assert(
    shaFile(dir, "columns_order.json") === "3ae5dcaa2391db6fed07e06cd9081b7fcf6cbe5a99796c4f902f9a7195b1b3db",
    "σ-weighted Side-Neumann order matches the SingaLab extract",
  );
  assert(
    shaFile(dir, "summary.json") === "434a1236ffaf8f9ca8670b33d5e6be8ec56b877c43ad33840229c12a82c25fc4",
    "σ-weighted Side-Neumann summary matches the SingaLab extract",
  );
  assert(
    shaFile(uniform, "columns_polyline.obj") === "782d669e531855f2105a5744d3aa699892545eaae842a487ac58c9ca532d8c5c" &&
      shaFile(uniform, "summary.json") === "5b03b82adffe3131296a51779a75053489803e974fee222ea39dd6bbc9704a34",
    "the one-pass Side-Neumann extract stays byte-identical",
  );
  assert(
    shaFile(prior, "columns_polyline.obj") === "57b6f4f0be416ff300cb47c456cfb8f3f62216e3cf0ea9cf7b1cb9f0f6457bd6" &&
      shaFile(prior, "summary.json") === "30c02bea541b48bad6df3904de20ea3e8a7f5bf10b59e5c167da190d6cbaed7c",
    "the earlier Side-Neumann swallow extract stays byte-identical",
  );
  assert(
    shaFile(corridor, "columns_polyline.obj") === "529046efbe2814c568da710f2df9e1eae3950d814777a82f7f0d0d5a27e0b5a0",
    "corridor polyline stays the previous extract",
  );
  assert(!existsSync(join(dir, "sha256.txt")) && !existsSync(join(dir, "REPORT.md")), "σ-weighted sheet does not copy sha256.txt or a report");
  assert(!existsSync(join(sampleDir, "bunny-exp-side-neumann-weighted-swallow")), "σ-weighted assets stay out of public/sample");
  assert(datForSheet("bunny-exp-side-neumann-weighted-swallow") == null, "σ-weighted sheet has no dat export");
  const summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  const order = JSON.parse(readFileSync(join(dir, "columns_order.json"), "utf8"));
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  assert(
    summary.n_columns === 97 &&
      summary.n_full_height === 14 &&
      summary.n_short === 83 &&
      summary.n_full === undefined &&
      summary.type_counts.FULL === 14 &&
      summary.type_counts.SHORT_BEGIN + summary.type_counts.SHORT_END + summary.type_counts.SHORT_INNER === 83 &&
      String(summary.full_height_rule).includes("1·unitH") &&
      summary.column0_is_left_seam === true &&
      summary.last_is_right_seam === true &&
      summary.official_output_unchanged === true &&
      order.length === 97 &&
      order[0].index_column === 0 &&
      order[0].type === "FULL" &&
      order[0].bookend === "left_seam" &&
      order[96].index_column === 96 &&
      order[96].type === "FULL" &&
      order[96].bookend === "right_seam",
    "σ-weighted summary labels 97 columns, 14 geometric full-height, 83 short, with seam bookends",
  );
  const rels = collectManifestRefs(manifest);
  assert(
    manifest.name === "Exp: Side-Neumann σ-weighted swallow" &&
      manifest.outputs.length === 1 &&
      manifest.outputs[0].label === "Exp: Side-Neumann σ-weighted swallow" &&
      rels.join(",") === "columns_polyline.obj,columns_type.obj,columns_order.json",
    "σ-weighted manifest lists only the three column files",
  );
  const entries = [
    { name: "manifest.json", path: "experiments/bunny-exp-side-neumann-weighted-swallow/manifest.json", text: JSON.stringify(manifest) },
    ...rels.map((rel) => ({
      name: rel,
      path: `experiments/bunny-exp-side-neumann-weighted-swallow/${rel}`,
      text: readFileSync(join(dir, rel), "utf8"),
    })),
  ];
  const proj = projectFromManifest(manifest, indexFiles(entries), entries[0].path);
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, `σ-weighted sheet resolves: ${proj.warnings.join("; ")}`);
  const out = proj.outputs[0];
  assert(out.columnExtract === true && out.meshFile == null, "σ-weighted sheet is columns without a mesh");
  assert(!out.readableMapFile && !out.knitCodeFile && !out.stitchFile && !out.colsResampleFile && !out.facesRingLayoutFile, "σ-weighted sheet has no bed, knit code, or stitchmesh");
  const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry.text]));
  const extract = parseExtractColumns({
    polylineText: byName["columns_polyline.obj"],
    typeText: byName["columns_type.obj"],
    order,
  });
  assert(extract.problems.length === 0, `σ-weighted columns disagree: ${extract.problems.join("; ")}`);
  assert(extract.columns.length === 97 && extract.colors.type && !extract.colors.field, "σ-weighted preview has 97 type-colored columns and no field file");
  const counts = {};
  for (const col of extract.columns) counts[col.type] = (counts[col.type] || 0) + 1;
  assert(
    counts.FULL === 14 &&
      counts.SHORT_BEGIN === 34 &&
      counts.SHORT_END === 2 &&
      counts.SHORT_INNER === 47 &&
      Object.keys(counts).length === 4,
    `σ-weighted types ${JSON.stringify(counts)}`,
  );
  assert(extract.columns.every((col, i) => col.col === i), "σ-weighted index_column is 0..96");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  assert(
    !page.includes('id="load-bunny-exp-side-neumann-weighted-swallow"') &&
      !page.includes('id="load-bunny-exp-side-neumann-uniform-swallow"') &&
      !page.includes('id="load-bunny-exp-side-neumann-swallow"') &&
      !page.includes('id="load-bunny-corridor-field-swallow"') &&
      /id="load-faces-ring0"[^>]*>Bunny<\/button>/.test(page) &&
      page.includes('id="load-dense-bunny-4split"') &&
      page.includes('id="load-dense-bunny-le"'),
    "Open menu keeps Bunny and Dense Bunny and leaves every swallow sheet off the menu",
  );
  assert(
    app.includes('const BUNNY_SIDE_NEUMANN_WEIGHTED_SHEET = "bunny-exp-side-neumann-weighted-swallow"') &&
      app.includes("sideNeumannWeightedSummary.n_full_height") &&
      !/sideNeumannWeightedSummary\.n_full(?!_height)/.test(app) &&
      app.includes("loadBunnySideNeumannWeightedSwallow") &&
      app.includes("isBunnySideNeumannWeightedSheet(sheetQuery())") &&
      app.includes("loadBunnySideNeumannUniformSwallow") &&
      app.includes("loadBunnySideNeumannSwallow") &&
      app.includes("loadBunnyCorridorFieldSwallow") &&
      app.includes('if (!sheetQuery()) setSheetQuery("faces-ring0")') &&
      app.includes("不是官方 Bunny") &&
      !app.includes("bunny-exp-side-neumann-weighted-swallow.dat"),
    "σ-weighted loads only from its query and leaves the empty query on faces-ring0",
  );
}

assertSideNeumannWeightedSwallow();

async function assertOpenBoundaryStripes() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  assert(
    shaFile("cut_iteration_0_mesh.txt") === "4d8201641fbad9628f04f3eeeccc93d12abe4e92ddf01a622d35fedb7ea74880",
    "official-cut mesh text matches the hang archive",
  );
  assert(
    shaFile("cut_iteration_0_isolines.txt") === "806c181f1a4233131a3a1197992f7bce86e682c5975224820744dad96e425fd9",
    "official-cut isolines match the hang archive",
  );
  assert(
    shaFile("cut_iteration_0_stripe_texture.txt") === "67a2c2d2a8ca9216f896ae6a1b9c77cfd58815aa43dd216e3100193da88f7a8c",
    "official-cut stripe texture matches the hang archive",
  );
  assert(
    shaFile("cut_iteration_0_seams.json") === "c21b2612eac55b4b5007b514233bfafebd27226e8abc5026fad498a50058c398",
    "official-cut seams match the hang archive",
  );
  assert(
    shaFile("cut_iteration_0_turns.json") === "f1d813e098af94f3445cad4f9bd6bad383bc064b534647bda125130031966653",
    "official-cut turn markers match the hang archive",
  );
  assert(
    createHash("sha256").update(readFileSync(join(cylDir, "cut_iteration_0.obj"))).digest("hex") ===
      "57c203cd218bc90d29aec109f714e857081ec1153ed9e20458950a9839514114",
    "official sample cut_iteration_0.obj stays the Bunny mesh",
  );
  const sums = readFileSync(join(dir, "SHA256SUMS.txt"), "utf8");
  for (const line of sums.split(/\n/)) {
    const match = line.match(/^([0-9a-f]{64})  (\S+)$/);
    if (!match) continue;
    assert(shaFile(match[2]) === match[1], `${match[2]} stays the fetched four-boundary file`);
  }
  const stats = JSON.parse(readFileSync(join(dir, "stats.json"), "utf8"));
  assert(
    stats.piece === "cut_iteration_0" &&
      stats.vertices === 5228 &&
      stats.faces === 10137 &&
      stats.branch_nonzero === 7 &&
      stats.frame === "official native Y-up" &&
      stats.turns.clean === 22 &&
      stats.turns.unclear === 1 &&
      stats.turns.isolines === 110,
    "the preview sheet is the official Y-up cut, ears attached, 7 branch faces",
  );
  for (const name of [
    "cylinder_01_field.npz",
    "cylinder_01_mesh.obj",
    "cylinder_01_stripe_texture.obj",
    "cylinder_01_isolines.obj",
    "cylinder_03_field.npz",
    "cylinder_03_mesh.obj",
    "cylinder_03_stripe_texture.obj",
    "cylinder_03_isolines.obj",
    "render_ears_texture.png",
    "render_ears_isolines.png",
  ]) {
    assert(!existsSync(join(dir, name)), `ear asset stays out of the body-only sheet: ${name}`);
  }
  assert(datForSheet("bunny-exp-open-boundary-stripes") == null, "four-boundary stripe sheet has no dat export");
  assert(canonicalSheetId("bunny-exp-open-boundary-stripes") === "bunny-exp-open-boundary-stripes", "four-boundary sheet does not canonicalize onto official Bunny");
  assert(!existsSync(join(sampleDir, "bunny-exp-open-boundary-stripes")), "four-boundary assets stay out of public/sample");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  assert(
    page.includes('id="load-bunny-exp-open-boundary-stripes"') &&
      page.includes("Bunny 四边界条纹（实验）") &&
      /id="load-faces-ring0"[^>]*>Bunny<\/button>/.test(page) &&
      !page.includes('id="load-bunny-corridor-field-swallow"') &&
      !page.includes('id="load-bunny-exp-side-neumann-swallow"') &&
      !page.includes('id="load-bunny-exp-side-neumann-uniform-swallow"') &&
      !page.includes('id="load-bunny-exp-side-neumann-weighted-swallow"') &&
      page.indexOf('id="load-dense-bunny-4split"') > page.indexOf('id="load-faces-ring0"') &&
      page.includes('id="stripe-turns" type="button" hidden aria-pressed="true"') &&
      page.includes("掉头 <span class=\"en\">Turns</span>") &&
      page.indexOf('id="stripe-turns"') > page.indexOf('id="stripe-isolines"') &&
      page.indexOf('id="stripe-turns"') < page.indexOf('id="toggle-knit-bed"'),
    "Open menu adds the four-boundary stripe experiment and leaves swallow sheets off",
  );
  assert(
    app.includes('document.querySelector("#stripe-turns")') &&
      app.includes("viewer.hasTurnMarkers()") &&
      app.includes("viewer.setTurnMarkersVisible") &&
      app.includes("viewer.turnMarkersVisible()") &&
      readFileSync(join(root, "src", "viewer.js"), "utf8").includes("setTurnMarkersVisible(on)"),
    "turn markers have a show/hide toggle and stay on by default",
  );
  const start = app.indexOf("async function loadBunnyOpenBoundaryStripes");
  const end = app.indexOf("\nasync function loadSample", start);
  const fn = app.slice(start, end);
  assert(
    start > 0 &&
      end > start &&
      app.includes('const BUNNY_OPEN_BOUNDARY_STRIPE_SHEET = "bunny-exp-open-boundary-stripes"') &&
      app.includes("cut_iteration_0_stripe_texture.txt?url") &&
      app.includes("cut_iteration_0_isolines.txt?url") &&
      app.includes("cut_iteration_0_mesh.txt?url") &&
      app.includes("cut_iteration_0_seams.json?url") &&
      app.includes("bunny-exp-open-boundary-stripes/turns_uncut_height.json?url") &&
      !app.includes("bunny-exp-open-boundary-stripes/cut_iteration_0_turns.json?url") &&
      !app.includes("cylinder_00_") &&
      !app.includes("cylinder_01_") &&
      !app.includes("cylinder_03_") &&
      !app.includes("缺少四边界条纹") &&
      app.includes("isBunnyOpenBoundaryStripeSheet(sheetQuery())") &&
      app.includes('if (!sheetQuery()) setSheetQuery("faces-ring0")') &&
      fn.includes("parseStripeResource") &&
      fn.includes("setStripePieces") &&
      !fn.includes("parseExtractColumns") &&
      !fn.includes("columns_polyline") &&
      !fn.includes("extractColumns"),
    "four-boundary sheet loads its own pieces and does not extract columns",
  );
  const toy = separateStripePieces([
    {
      name: "cylinder_00",
      textureText: "v 0 0 0 0.1 0.09 0.14\nv 1 0 0 0.96 0.93 0.86\nv 0 1 0 0.1 0.09 0.14\nf 1 2 3\n",
      bodyText: "v 0 0 0\nv 2 0 0\nv 0 2 0\nf 1 2 3\n",
      isolineText: "v 0 0 0\nv 1 0 0\nl 1 2\n",
    },
    {
      name: "cylinder_01",
      textureText: "v 9 9 9 0.2 0.2 0.2\nv 10 9 9 0.8 0.8 0.8\nv 9 10 9 0.2 0.2 0.2\nf 1 2 3\n",
      bodyText: "v 9 9 9\nv 11 9 9\nv 9 11 9\nf 1 2 3\n",
      isolineText: "v 9 9 9\nv 10 9 9\nv 10 10 9\nl 1 2\nl 2 3\n",
    },
  ]);
  assert(toy.length === 2 && toy[0].name === "cylinder_00" && toy[1].name === "cylinder_01", "stripe pieces stay separate records");
  const near = (a, b) => Math.abs(a - b) < 1e-5;
  assert(toy[0].texture.vertexCount === 3 && toy[0].texture.triangleCount === 1 && toy[0].texture.colored, "body texture keeps its own triangle and colors");
  assert(near(toy[0].texture.colors[0], 0.1) && near(toy[0].texture.colors[3], 0.96) && toy[0].texture.positions[3] === 1, "texture colors stay the file RGB");
  assert(toy[1].texture.positions[0] === 9 && toy[0].texture.positions[0] === 0, "ear vertices are not copied onto the body");
  assert(toy[0].isolines.segmentCount === 1 && toy[1].isolines.segmentCount === 2, "isolines stay on the piece that owned the lines");
  assert(near(toy[0].body.colors[0], 0.72) && toy[0].body.colored === false, "an uncolored body mesh is not given stripe colors");
  const quad = parseVertexColoredTriangles("v 0 0 0 1 0 0\nv 1 0 0 0 1 0\nv 1 1 0 0 0 1\nv 0 1 0 1 1 0\nf 1 2 3 4\n");
  assert(quad.triangleCount === 2 && quad.indices[0] === 0 && quad.indices[5] === 3, "a quad face fans into two triangles inside one piece");
  const lines = parseLineSegments("# note\n\nv 0 0 0\nv 1 0 0\nv 1 1 0\nl 1 2 3\n");
  assert(
    lines.segmentCount === 2 && lines.positions[0] === 0 && lines.positions[6] === 1 && lines.positions[10] === 1,
    "a polyline becomes segments without dropping the comment",
  );
  assert(srgbChannelToLinear(0) === 0 && srgbChannelToLinear(1) === 1 && srgbChannelToLinear(0.1) < 0.1, "stripe RGB converts toward linear for WebGL");
  const linear = linearizeSrgbColors(toy[0].texture.colors);
  assert(linear[0] < toy[0].texture.colors[0] && linear.length === toy[0].texture.colors.length, "linear colors are a copy");
  assert(near(toy[0].texture.colors[0], 0.1), "linearizing does not rewrite the parsed piece");
  const payload = "v 0 0 0 0.1 0.09 0.14\nv 1 0 0 0.96 0.93 0.86\nv 0 1 0 0.1 0.09 0.14\nf 1 2 3\n";
  assert(stripeStatusUsable(200) && stripeStatusUsable(206) && !stripeStatusUsable(0) && !stripeStatusUsable(404), "a phone status 0 is not a usable stripe response");
  assert(contentRangeTotal("bytes 0-19/40") === 40, "content-range total is the whole file");
  const fetched = [];
  const ranged = await parseStripeResource("body.txt", "triangles", {
    chunkBytes: 20,
    fetchImpl: async (_url, init) => {
      const range = init?.headers?.Range || "";
      fetched.push(range || "FULL");
      if (!range) return { status: 404, ok: false, headers: { get: () => null }, text: async () => "" };
      const match = /bytes=(\d+)-(\d+)/.exec(range);
      const start = Number(match[1]);
      const end = Number(match[2]);
      const slice = payload.slice(start, Math.min(payload.length, end + 1));
      const last = start + slice.length - 1;
      return {
        status: 206,
        ok: true,
        headers: { get: (name) => (name === "content-range" ? `bytes ${start}-${last}/${payload.length}` : null) },
        text: async () => slice,
      };
    },
  });
  const whole = parseVertexColoredTriangles(payload);
  assert(!fetched.includes("FULL") && fetched.length > 1, "a failed full GET is not required when ranges work");
  assert(
    ranged.triangleCount === whole.triangleCount &&
      ranged.vertexCount === whole.vertexCount &&
      ranged.colors[0] === whole.colors[0] &&
      ranged.indices[2] === whole.indices[2],
    "ranged reads rebuild the same stripe triangles",
  );
  let joined = "";
  await forEachStripeTextChunk(
    "body.txt",
    (text) => {
      joined += text;
    },
    {
      chunkBytes: 20,
      fetchImpl: async () => ({
        status: 200,
        ok: true,
        headers: { get: () => null },
        text: async () => payload,
      }),
    },
  );
  assert(joined === payload, "a server that ignores Range is read once as the whole file");
  const seams = JSON.parse(readFileSync(join(dir, "cut_iteration_0_seams.json"), "utf8"));
  const nearSeam = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-5);
  assert(seams.piece === "cut_iteration_0" && seams.frame.startsWith("official native Y-up"), "seams are the official Y-up cut");
  assert(seams.left.length === 49 && seams.right.length === 51, "left and right are the coincident slit banks");
  assert(nearSeam(seams.left[0], [-16.249184, 0.352137, -13.085137]) && nearSeam(seams.right[0], [-16.249184, 0.352137, -13.085137]), "both slit banks start at the base corner");
  assert(nearSeam(seams.left.at(-1), [-20.370199, 53.339668, -10.191596]) && nearSeam(seams.right.at(-1), [-20.370199, 53.339668, -10.191596]), "both slit banks end at the ear-fork corner");
  const highlight = seamHighlightPositions(seams, 1);
  assert(highlight.length === ((seams.left.length - 1) + (seams.right.length - 1)) * 18, "the highlight draws both cut chains and does not add a bridge");
  const ignoredRim = seamHighlightPositions({ left: seams.left, upper: [[0, 0, 0], [9, 9, 9]], lower: [[1, 1, 1], [2, 2, 2]] }, 1);
  assert(ignoredRim.length === (seams.left.length - 1) * 18, "upper and lower rims are not highlighted");
  assert(markLineTurns({ h: [0, 0.2, 0.5, 0.8, 1], s: [0, 1, 2, 3, 4], sing: [0, 0, 0, 0, 0] }).length === 0, "a monotone isoline has no turn");
  const wiggle = markLineTurns({ h: [0, 0.2, 0.205, 0.2, 0.5, 0.8], s: [0, 1, 2, 3, 4, 5], sing: [0, 0, 0, 0, 0, 0] });
  assert(wiggle.length === 0, "a one-step height wiggle stays under the prominence threshold");
  const clean = markLineTurns({ h: [0, 0.2, 0.5, 0.2, 0], s: [0, 10, 20, 30, 40], sing: [0, 0, 0, 0, 0] });
  assert(clean.length === 1 && clean[0].class === "clean" && clean[0].kind === "max" && clean[0].index === 2, "one interior height reversal is a clean turn");
  const many = markLineTurns({ h: [0, 0.4, 0.1, 0.45, 0.05], s: [0, 20, 40, 60, 80], sing: [0, 0, 0, 0, 0] });
  assert(many.length === 3 && many.every((mark) => mark.class === "multiple"), "two peaks and the valley between them are marked multiple, not clean");
  const flat = markLineTurns({ h: [0, 0.3, 0.5, 0.5, 0.5, 0.3, 0], s: [0, 10, 20, 50, 80, 90, 100], sing: [0, 0, 0, 0, 0, 0, 0] });
  assert(flat.length === 1 && flat[0].class === "flat", "a long crest is not drawn as a clean turn");
  const messy = markLineTurns({ h: [0, 0.3, 0.05], s: [0, 5, 10], sing: [0, 0, 0] });
  assert(messy.length === 1 && messy[0].class === "unclear", "a reversal parked on an endpoint is unclear");
  const singular = markLineTurns({ h: [0, 0.4, 0], s: [0, 20, 40], sing: [0, 1, 0] });
  assert(singular.length === 1 && singular[0].class === "unclear", "a turn on a singular face is unclear");
  const turns = JSON.parse(readFileSync(join(dir, "cut_iteration_0_turns.json"), "utf8"));
  const recomputed = markTurns(turns.lines);
  assert(turns.threshold.prominence === 0.02, "the committed prominence threshold is 0.02");
  assert(turns.counts.isolines === 110 && turns.lines.length === 110, "all 110 official-cut isolines are in the turn file");
  assert(turns.counts.clean === 22 && turns.counts.unclear === 1 && turns.counts.multiple === 0 && turns.counts.flat === 0 && turns.counts.markers === 23, "official-cut turns are 22 clean and 1 unclear");
  assert(turns.height.branchFaces === 7 && turns.height.nLower === 176 && turns.height.nUpper === 45, "height field uses the official lower and upper rims and 7 branch faces");
  assert(turnCounts(recomputed).clean === 22 && recomputed.length === turns.markers.length, "markers are the extrema of the stored harmonic heights");
  assert(
    recomputed.every((mark, i) => {
      const saved = turns.markers[i];
      return mark.line === saved.line && mark.index === saved.index && mark.kind === saved.kind && mark.class === saved.class && Math.abs(mark.prominence - saved.prominence) < 1e-6;
    }),
    "each saved marker matches a recomputed height extremum",
  );
  assert(turns.markers.every((mark) => mark.xyz?.length === 3), "every turn marker has a position");
  assert(!app.includes("cylinder_01_") && !existsSync(join(dir, "cylinder_01_mesh.obj")) && !existsSync(join(dir, "cylinder_03_mesh.obj")) && !existsSync(join(dir, "cylinder_00_mesh.txt")), "ears and the old cylinder_00 sheet stay out of this preview");
}

async function assertDenseOpenBoundaryStripes() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes-dense");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  assert(shaFile("cut_iteration_0_mesh.txt") === "4d8201641fbad9628f04f3eeeccc93d12abe4e92ddf01a622d35fedb7ea74880", "dense sheet reuses the official-cut mesh text");
  assert(shaFile("cut_iteration_0_isolines.txt") === "ad06ea24b936d3e4684c0749ab5bced8a230731340875bc276e364255ed73d68", "dense isolines match the unitW=0.2 archive");
  assert(shaFile("cut_iteration_0_seams.json") === "c21b2612eac55b4b5007b514233bfafebd27226e8abc5026fad498a50058c398", "dense seams match the unitW=2 slit banks");
  assert(shaFile("cut_iteration_0_turns.json") === "51fc4a75760ce6019847fd3b59a3561e266a595df4abca6d8db49e408a4dc456", "dense turn markers match the unitW=0.2 archive");
  assert(shaFile("stats.json") === "c8d71f4c7767f43db5ee3de3c408ef4e0c12e391664ac90ae00112e60b2cd628", "dense stats match the unitW=0.2 archive");
  assert(!existsSync(join(dir, "cut_iteration_0_stripe_texture.txt")), "the dense sheet hangs no stripe texture");
  const sums = readFileSync(join(dir, "SHA256SUMS.txt"), "utf8");
  for (const line of sums.split(/\n/)) {
    const match = line.match(/^([0-9a-f]{64})  (\S+)$/);
    if (!match) continue;
    assert(shaFile(match[2]) === match[1], `${match[2]} stays the fetched dense-stripe file`);
  }
  const stats = JSON.parse(readFileSync(join(dir, "stats.json"), "utf8"));
  assert(
    stats.piece === "cut_iteration_0" &&
      stats.unitW === 0.2 &&
      stats.cycles_per_length === 5 &&
      stats.vertices === 5228 &&
      stats.faces === 10137 &&
      stats.branch_nonzero === 7 &&
      stats.stripe_nonzero === 1306 &&
      stats.polylines === 1240 &&
      stats.match_failures === 0 &&
      stats.connector_failures === 1 &&
      stats.iterations === 20 &&
      stats.frame === "official native Y-up" &&
      stats.texture.decision === "skipped" &&
      stats.turns.isolines === 1240 &&
      stats.turns.markers === 490 &&
      stats.turns.clean === 214 &&
      stats.turns.unclear === 227 &&
      stats.turns.multiple === 49 &&
      stats.turns.flat === 0 &&
      Math.abs(stats.field_energy - 0.026284241333865074) < 1e-18 &&
      Math.abs(stats.field_residual - 6.079403428578446e-14) < 1e-24 &&
      Math.abs(stats.height_residual - 2.1825141105438693e-13) < 1e-24 &&
      Math.abs(stats.eigenvalue - -0.020692853234561267) < 1e-18 &&
      Math.abs(stats.residual - 5.534118296155534e-05) < 1e-18,
    "dense sheet is unitW=0.2 on the official cut, isolines only",
  );
  const turns = JSON.parse(readFileSync(join(dir, "cut_iteration_0_turns.json"), "utf8"));
  assert(turns.lines.length === 1240 && turns.markers.length === 490, "dense turn file keeps every isoline and marker");
  assert(turns.counts.clean === 214 && turns.counts.unclear === 227 && turns.counts.multiple === 49 && turns.counts.flat === 0, "dense turns are 214 clean, 227 unclear, 49 multiple");
  const seams = JSON.parse(readFileSync(join(dir, "cut_iteration_0_seams.json"), "utf8"));
  assert(seams.piece === "cut_iteration_0" && seams.left.length === 49 && seams.right.length === 51, "dense seams are the same left and right slit banks");
  assert(datForSheet("bunny-exp-open-boundary-stripes-dense") == null, "dense stripe sheet has no dat export");
  assert(canonicalSheetId("bunny-exp-open-boundary-stripes-dense") === "bunny-exp-open-boundary-stripes-dense", "dense sheet does not canonicalize onto official Bunny");
  assert(!existsSync(join(sampleDir, "bunny-exp-open-boundary-stripes-dense")), "dense stripe assets stay out of public/sample");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const unit = page.indexOf('id="load-bunny-exp-open-boundary-stripes"');
  const dense = page.indexOf('id="load-bunny-exp-open-boundary-stripes-dense"');
  assert(
    unit > 0 &&
      dense > unit &&
      dense < page.indexOf('id="load-dense-bunny-4split"') &&
      page.includes("Bunny 四边界条纹 1/10 间距（实验）") &&
      page.includes("unitW=0.2"),
    "the dense sheet sits next to the unitW=2 experiment",
  );
  assert(
    app.includes('const BUNNY_DENSE_STRIPE_SHEET = "bunny-exp-open-boundary-stripes-dense"') &&
      app.includes("bunny-exp-open-boundary-stripes-dense/cut_iteration_0_mesh.txt?url") &&
      app.includes("bunny-exp-open-boundary-stripes-dense/cut_iteration_0_isolines.txt?url") &&
      app.includes("bunny-exp-open-boundary-stripes-dense/cut_iteration_0_seams.json?url") &&
      app.includes("bunny-exp-open-boundary-stripes-dense/cut_iteration_0_turns.json?url") &&
      !app.includes("bunny-exp-open-boundary-stripes-dense/cut_iteration_0_stripe_texture") &&
      app.includes("allowTexture: false") &&
      app.includes("isBunnyDenseStripeSheet(sheetQuery())") &&
      app.includes("experiments/bunny-exp-open-boundary-stripes/cut_iteration_0_stripe_texture.txt?url") &&
      !app.includes("缺少四边界条纹"),
    "dense sheet loads isolines without a texture and leaves the unitW=2 texture import in place",
  );
}

async function assertClassifiedStripeColumns() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  assert(shaFile("stats.json") === "72a48bacf9c78aa072040a7cafac009f6c9310cc913aca0ad9cdd13b5a0ae42a", "unitW=2 field stats.json stays the uncut preview record");
  assert(shaFile("columns_full.txt") === "953a80dcd5f4a466447353342f727335bfa169333b771ec6358ce72b2fc59e94", "full columns match the post-processed set");
  assert(shaFile("columns_short.txt") === "45e70ddbca8744a2bdcadbf0faee851ec395a483bf5620485754565aa074f02f", "short columns match the post-processed set");
  assert(shaFile("columns.json") === "ad54f9c07469c52da6c94693149c80782a20b8a48da595f6ef85b9fbc8d11846", "column record matches the post-processed set");
  assert(shaFile("columns_stats.json") === "2db5d47fed8b50514231470d1b876c00c07d3ed8e42e0b29b0fc58f406310162", "post-processed stats are stored beside the field stats");
  assert(!existsSync(join(dir, "columns_excluded.txt")), "the live sheet no longer hangs the three excluded lines");
  const prev = join(dir, "previous-cut-classify");
  const prevSha = (name) => createHash("sha256").update(readFileSync(join(prev, name))).digest("hex");
  assert(prevSha("columns_full.txt") === "9f6eb0109a2b1af131c8a83325311ee2b9b968b8ca15795b2b1f9d720baae551" && prevSha("columns_excluded.txt") === "b7571020a630ffd50c97a1d666d7f161bf8b6774ff0ddd10e6a186ce61ddcb43", "the previous 10/119/3 classify set stays archived");
  const stats = JSON.parse(readFileSync(join(dir, "columns_stats.json"), "utf8"));
  assert(stats.counts.full === 12 && stats.counts.short === 154 && stats.counts.excluded === 0 && stats.counts.leftover === 0 && stats.counts.nSegments === 166, "post-processed columns are 12 full and 154 short");
  const record = JSON.parse(readFileSync(join(dir, "columns.json"), "utf8"));
  const shorts = record.segments.filter((seg) => seg.class === "short");
  const full = record.segments.filter((seg) => seg.class === "full");
  assert(!record.segments.some((seg) => seg.class === "excluded") && full.length === 12 && shorts.length === 154, "the live record has no excluded segments");
  assert(full.some((seg) => seg.id === "L12_S0") && full.some((seg) => seg.id === "L25_S0"), "the two former singular grazes are full columns");
  assert(shorts.filter((seg) => seg.sourceLine === 46).map((seg) => seg.id).join(",") === "L46_S0,L46_S1", "isoline 46 is cut into two short columns");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  assert(
    page.includes('id="stripe-columns" type="button" hidden') &&
      page.includes("分列 <span class=\"en\">Columns</span>") &&
      page.includes('id="stripe-class-legend"') &&
      page.indexOf('id="stripe-columns"') > page.indexOf('id="stripe-texture"') &&
      page.indexOf('id="stripe-columns"') < page.indexOf('id="stripe-isolines"'),
    "classified columns sit with the unitW=2 stripe controls and start hidden",
  );
  assert(
    app.includes("bunny-exp-open-boundary-stripes/columns_full.txt?url") &&
      app.includes("bunny-exp-open-boundary-stripes/columns_short.txt?url") &&
      !app.includes("bunny-exp-open-boundary-stripes/columns_excluded.txt?url") &&
      app.includes("bunny-exp-open-boundary-stripes/columns_stats.json?url") &&
      app.includes('viewer.setStripeMode("columns")') &&
      app.includes("sheet === BUNNY_OPEN_BOUNDARY_STRIPE_SHEET") &&
      !app.includes("bunny-exp-open-boundary-stripes-dense/columns_"),
    "only the unitW=2 sheet loads the classified columns",
  );
}

await assertOpenBoundaryStripes();
await assertDenseOpenBoundaryStripes();
async function assertStripeColumnOrder() {
  const dir = join(root, "experiments/bunny-exp-stripe-column-order");
  const order = JSON.parse(readFileSync(join(dir, "columns_order.json"), "utf8"));
  const extract = parseExtractColumns({
    polylineText: readFileSync(join(dir, "columns_polyline.obj"), "utf8"),
    typeText: readFileSync(join(dir, "columns_type.obj"), "utf8"),
    fieldText: readFileSync(join(dir, "columns_field.obj"), "utf8"),
    order,
  });
  assert(extract.problems.length === 0, `ordered stripe columns parse cleanly: ${extract.problems.join("; ")}`);
  assert(extract.columns.length === 166 && extract.colors.type && extract.colors.field, "ordered pack has 166 columns with type and field colors");
  assert(order.used_extract_columns === false && order.n_full === 12 && order.n_short === 154, "the pack orders the existing 12 full and 154 short segments");
  assert(order.type_counts.FULL === 12 && order.type_counts.SHORT_BEGIN === 71 && order.type_counts.SHORT_END === 15 && order.type_counts.SHORT_INNER === 68, "endpoint labels stay FULL 12, SHORT_BEGIN 71, SHORT_END 15, SHORT_INNER 68");
  assert(order.columns[0].segment_id === "L84_S0" && order.columns[0].index_column === 0, "swallow starts at the left-bank segment");
  assert(order.columns[165].segment_id === "L4_S0" && order.columns[165].index_column === 165, "swallow ends at the right-bank segment");
  assert(order.columns.every((col, i) => col.index_column === i && col.h_start <= col.h_end + 1e-9 && col.n_points === extract.columns[i].points.length), "index, bottom-to-top height, and point counts line up");
  assert(order.phagocytosis.n_in_batch_merges === 0 && order.phagocytosis.n_slit_fallbacks === 1, "no segments were merged, and the opening was crossed once at the end");
  assert(!existsSync(join(dir, "faces_ring_layout.json")) && !existsSync(join(dir, "cols_resample.xls")), "the ordered pack does not invent faces_ring or cols_resample");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const stripe = page.indexOf('id="load-bunny-exp-open-boundary-stripes"');
  const orderBtn = page.indexOf('id="load-bunny-exp-stripe-column-order"');
  assert(orderBtn > stripe && orderBtn < page.indexOf('id="load-dense-bunny-4split"'), "the ordered sheet sits with the stripe experiments");
  assert(!page.includes('id="load-bunny-corridor-field-swallow"') && !page.includes('id="load-bunny-exp-side-neumann-swallow"'), "swallow sheets stay off the menu");
  const start = app.indexOf("async function loadBunnyOpenBoundaryStripes");
  const end = app.indexOf("\nasync function loadSample", start);
  assert(!app.slice(start, end).includes("columns_polyline"), "the unitW=2 stripe sheet does not load the ordered pack");
  assert(app.includes('const BUNNY_STRIPE_ORDER_SHEET = "bunny-exp-stripe-column-order"') && app.includes("isBunnyStripeOrderSheet(sheetQuery())"), "the ordered sheet has its own loader");
}

function assertIsolineKindPreview() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const kinds = JSON.parse(readFileSync(join(dir, "isoline_kinds.json"), "utf8"));
  const turns = JSON.parse(readFileSync(join(dir, "cut_iteration_0_turns.json"), "utf8"));
  assert(kinds.prominence === 0.02 && kinds.lines.length === 110 && turns.lines.length === 110, "kind file covers the 110 isolines at prominence 0.02");
  const counts = { monotone: 0, turn: 0, ring: 0, nearly: 0 };
  kinds.lines.forEach((line, i) => {
    const marks = markLineTurns({ h: turns.lines[i].h, s: turns.lines[i].s, sing: turns.lines[i].sing });
    assert(marks.length === line.nExtrema, `line ${i} extremum count matches the stored height`);
    const type = line.closed ? "ring" : line.nExtrema === 2 ? "nearly" : line.nExtrema >= 1 ? "turn" : "monotone";
    assert(line.type === type, `line ${i} is ${type}`);
    counts[line.type] += 1;
  });
  assert(counts.monotone === 87 && counts.turn === 23 && counts.ring === 0 && counts.nearly === 0, "isoline kinds are 87 monotone, 23 turns, 0 rings, 0 nearly-rings");
  assert(kinds.counts.monotone === 87 && kinds.counts.turn === 23 && kinds.counts.ring === 0 && kinds.counts.nearly === 0, "kind summary matches the lines");
  const height = readFileSync(join(dir, "height_field_uncut.txt"), "utf8").trim().split(/\s+/).map(Number);
  assert(height.length === 5228 && height.some((value) => value === 0) && height.some((value) => value === 1), "the uncut height field has one value per cut-mesh vertex");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const viewerSrc = readFileSync(join(root, "src", "viewer.js"), "utf8");
  assert(page.includes('id="stripe-height" type="button" hidden aria-pressed="false"') && page.includes('id="stripe-kind-legend"'), "height toggle starts off and the kind legend is present");
  assert(page.includes('id="stripe-base" type="button" hidden aria-pressed="true"'), "the stripe sheet base-mesh toggle starts on");
  assert(page.indexOf('id="stripe-base"') < page.indexOf('id="stripe-height"') && page.indexOf('id="stripe-height"') - page.indexOf('id="stripe-base"') < 400, "the base-mesh toggle sits beside the height toggle");
  assert(app.includes("setBaseMeshVisible") && app.includes("baseMeshVisible"), "the stripe sheet can hide the base mesh without touching the columns");
  assert(viewerSrc.includes("_circleSprite") && viewerSrc.includes("alphaMap: sprite"), "base-mesh points stay round sprites");
  assert(app.includes("height_field_uncut.txt?url") && app.includes("setHeightVisible") && app.includes("optimized_columns_uncut_height.txt?url") && !app.includes("bunny-exp-open-boundary-stripes/height_field.txt?url") && !app.includes("bunny-exp-open-boundary-stripes/optimized_columns.txt?url"), "the unitW=2 sheet loads the uncut height field and the uncut optimized columns");
}

function assertMonotoneSegments() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const cut = JSON.parse(readFileSync(join(dir, "monotone_segments.json"), "utf8"));
  assert(cut.before.lines === 110 && cut.before.monotone === 87 && cut.before.turn === 23 && cut.before.ring === 0 && cut.before.nearly === 0, "cut starts from 87 monotone and 23 turning isolines");
  assert(cut.cuts === 23 && cut.ringsOpened === 0 && cut.discarded === 0, "23 extrema were cut and no ring was opened");
  assert(cut.perType.turn.lines === 23 && cut.perType.turn.cuts === 23 && cut.perType.turn.pieces === 46, "each turn is cut once into two pieces");
  assert(cut.perType.nearly.lines === 0 && cut.perType.nearly.cuts === 0, "a nearly-ring would be cut at both extrema");
  assert(cut.perType.ring.lines === 0 && cut.perType.ring.opened === 0 && cut.perType.ring.cuts === 0, "a ring would be opened and then cut at every remaining extremum");
  assert(cut.unitH === 2 && cut.retract === 0.8, "cut tips retract by 0.4*unitH along arc length, not mesh Y");
  assert(cut.after.monotone === 133 && cut.after.unclassified === 0 && cut.segments.length === 133, "the cut yields 133 monotone segments and no unclassified");
  const reverses = [];
  for (const seg of cut.segments) {
    const h = seg.h;
    const s = h.map((_, index) => index);
    const marks = markLineTurns({ h, s, sing: h.map(() => 0) });
    if (marks.length || seg.type !== "monotone") reverses.push(seg.sourceLine);
    if (h[h.length - 1] + 1e-12 < h[0]) reverses.push(seg.sourceLine);
  }
  assert(reverses.length === 0, "monotone_set intersect has_reverse = empty");
  const synthetic = spawnSync("python3", ["scripts/build-monotone-segments.py", "--check"], { cwd: root, encoding: "utf8" });
  assert(synthetic.status === 0, `synthetic turn, nearly-ring, and ring cuts pass\n${synthetic.stderr || ""}`);
}

function monotoneChains(text) {
  let chains = 0;
  let prevEnd = null;
  let segments = 0;
  for (const raw of String(text).split(/\n/)) {
    if (!raw.startsWith("l ")) continue;
    const parts = raw.trim().split(/\s+/);
    const start = Number(parts[1]);
    const end = Number(parts[parts.length - 1]);
    segments += 1;
    if (prevEnd !== start) chains += 1;
    prevEnd = end;
  }
  return { chains, segments };
}

function assertMonotoneHeightCompare() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  const cutName = "monotone_segments.txt";
  const uncutName = "monotone_segments_uncut_height.txt";
  const cutHash = "c2938a8ab8eb971d3cdd685df75a0dd90f8298f02df57733858aed22535e0993";
  const uncutHash = "0830cacb3956524588220f7f6af71b6af33c3856079fe95c39c58307abac519f";
  assert(shaFile(cutName) === cutHash, "cut-mesh monotone pieces stay the previous file");
  assert(shaFile(uncutName) === uncutHash, "uncut-height monotone pieces stay the attached file");
  assert(shaFile("cut_iteration_0_isolines.txt") === "806c181f1a4233131a3a1197992f7bce86e682c5975224820744dad96e425fd9", "the isoline button still points at the uncut 110 chains");
  assert(shaFile("resample_cols_by_first_row.obj") === "ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9", "the first_row resample OBJ is not replaced");
  const cutText = readFileSync(join(dir, cutName), "utf8");
  const uncutText = readFileSync(join(dir, uncutName), "utf8");
  const cutChains = monotoneChains(cutText);
  const uncutChains = monotoneChains(uncutText);
  assert(cutChains.chains === 133 && uncutChains.chains === 133, "both monotone files are 133 polyline pieces");
  assert(cutChains.segments === 8559 && uncutChains.segments === 8556, "the two monotone files keep their own edge counts");
  const cutParsed = parseLineSegments(cutText);
  const uncutParsed = parseLineSegments(uncutText);
  assert(cutParsed.segmentCount === cutChains.segments && uncutParsed.segmentCount === uncutChains.segments, "the preview parser keeps every monotone edge");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const viewer = readFileSync(join(root, "src/viewer.js"), "utf8");
  assert(!page.includes('id="stripe-monotone-cut"') && !page.includes(">切开网格的高度单调段"), "the cut-mesh monotone toggle is gone");
  assert(page.includes('id="stripe-monotone-uncut" type="button" hidden aria-pressed="false"') && page.includes("未切开网格的高度单调段"), "the uncut-height monotone toggle starts off");
  assert(!viewer.includes("this._monotoneUncutOn = true"), "the uncut monotone layer stays hidden until its switch is turned on");
  assert(page.includes('id="stripe-isolines" type="button" hidden aria-pressed="false"'), "the existing isoline toggle still starts off");
  assert(page.indexOf('id="stripe-monotone-uncut"') > page.indexOf('id="stripe-isolines"'), "the uncut monotone toggle sits with the isoline control");
  const start = app.indexOf("async function loadBunnyOpenBoundaryStripes");
  const end = app.indexOf("\nasync function loadSample", start);
  const fn = app.slice(start, end);
  assert(fn.includes('const isolines = await parseStripeResource(isoUrl, "segments")'), "isolines are still loaded from the piece URL, not replaced by a monotone file");
  assert(!fn.includes("monotoneCut") && fn.includes("monotoneUncut = await parseStripeResource(monotoneUncutUrl, \"segments\")"), "this sheet loads only the uncut-height monotone layer");
  assert(!app.includes("bunny-exp-open-boundary-stripes/monotone_segments.txt?url") && app.includes("bunny-exp-open-boundary-stripes/monotone_segments_uncut_height.txt?url"), "the cut monotone file is no longer loaded");
  assert(!app.includes("setMonotoneCutVisible") && app.includes("setMonotoneUncutVisible") && viewer.includes("setMonotoneUncutVisible"), "only the uncut monotone layer keeps a switch");
  assert(viewer.includes("const MONOTONE_LINE_PX = 2.5") && viewer.includes("const MONOTONE_CUT_COLOR = 0xff2bd6") && viewer.includes("const MONOTONE_UNCUT_COLOR = 0x2ee6ff"), "the two monotone strokes are 2.5px and different colors");
  assert(viewer.includes("const STITCH_EDGE_GRAY = 0x8c8c8c") && viewer.includes("color: STITCH_EDGE_GRAY"), "stitch triangle edges stay gray");
  assert(viewer.includes('color: side === "left" ? 0xff2d3a : 0x3ec6ff') && viewer.includes("line.visible = showKinds && grown(index);") && !app.includes('seamSide: "left"'), "the left seam toggle still does not own column 0");
  const denseStart = app.indexOf("function loadBunnyDenseOpenBoundaryStripes");
  const denseEnd = app.indexOf("\nasync function loadSample", denseStart);
  assert(!app.slice(denseStart, denseEnd).includes("monotone_segments_uncut_height"), "the dense sheet does not load the uncut-height monotone file");
}

function segmentColorKeys(parsed) {
  const keys = new Set();
  for (let i = 0; i < parsed.segmentCount; i += 1) {
    keys.add([0, 1, 2].map((channel) => parsed.colors[i * 6 + channel].toFixed(4)).join(","));
  }
  return keys;
}

function assertFirstRowClosedHeight() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  const cutName = "resample_cols_by_first_row.obj";
  const closedName = "resample_cols_by_first_row_uncut_height.obj";
  assert(shaFile(cutName) === "ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9", "the cut-height first_row OBJ is not replaced");
  assert(shaFile(closedName) === "38860e74afb6d95627cae84b55cc86f66dad8b8b1df64de2ab64dd4546f1351a", "the closed-height first_row OBJ is the attached file");
  const cut = parseColoredSegmentObj(readFileSync(join(dir, cutName), "utf8"));
  const closed = parseColoredSegmentObj(readFileSync(join(dir, closedName), "utf8"));
  assert(cut.segmentCount === 5733 && closed.segmentCount === 5740, "each first_row OBJ keeps its own edge count");
  const cutColors = segmentColorKeys(cut);
  const closedColors = segmentColorKeys(closed);
  assert(cutColors.size === 25 && closedColors.size === 27, "the closed-height OBJ keeps two band colors outside the 24-color palette");
  for (const key of ["0.1425,0.7077,0.9500", "0.9500,0.5301,0.1425"]) {
    assert(closedColors.has(key) && !cutColors.has(key), `extra band color ${key} stays on the closed-height OBJ`);
  }
  const linear = linearizeSrgbColors(closed.colors);
  const linearKeys = new Set();
  for (let i = 0; i < closed.segmentCount; i += 1) {
    linearKeys.add([0, 1, 2].map((channel) => linear[i * 6 + channel].toFixed(6)).join(","));
  }
  assert(linearKeys.size === closedColors.size, "display linearization does not quantize the closed-height vertex colors");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const viewer = readFileSync(join(root, "src/viewer.js"), "utf8");
  assert(!page.includes('id="stripe-first-row"') && !page.includes("切开网格高度的 first_row"), "the cut-height first_row toggle is gone");
  assert(page.includes('id="stripe-first-row-closed" type="button" hidden aria-pressed="false"') && page.includes("封闭网格高度的 first_row"), "the closed-height first_row toggle starts off");
  assert(page.includes('id="stripe-first-row-col0" type="button" hidden aria-pressed="true"') && page.includes("第零列改用封闭高度的 first_row"), "the column-0 closed-scale first_row toggle starts on");
  assert(page.includes('class="fit mono-toggle" id="stripe-first-row-closed"') && page.includes('class="fit mono-toggle" id="stripe-first-row-col0"'), "the remaining first_row toggles use the same independent toggle style");
  assert(page.indexOf('id="stripe-first-row-col0"') > page.indexOf('id="stripe-first-row-closed"') && page.indexOf('id="stripe-first-row-closed"') > page.indexOf('id="stripe-monotone-uncut"'), "the first_row toggles sit with the other sheet toggles");
  assert(!page.includes("resample列·按first_row分段"), "the old first_row label is no longer the button text");
  const start = app.indexOf("async function loadBunnyOpenBoundaryStripes");
  const end = app.indexOf("\nasync function loadSample", start);
  const fn = app.slice(start, end);
  assert(!fn.includes("firstRowBands = parseColoredSegmentObj") && fn.includes("firstRowBandsClosed = parseColoredSegmentObj") && fn.includes("firstRowBandsCol0 = parseColoredSegmentObj") && fn.includes("firstRowBandsCol0Dash = parseColoredSegmentObj"), "this sheet parses the closed-height and column-0 first_row OBJs as stored vertex colors");
  assert(!app.includes("bunny-exp-open-boundary-stripes/resample_cols_by_first_row.obj?url") && app.includes("bunny-exp-open-boundary-stripes/resample_cols_by_first_row_uncut_height.obj?url") && app.includes("bunny-exp-open-boundary-stripes/resample_cols_by_first_row_col0_solid.obj?url") && app.includes("bunny-exp-open-boundary-stripes/resample_cols_by_first_row_col0_gray_dashed.obj?url") && !app.includes("resample_cols_by_first_row_col0_closed_scale.obj?url"), "the column-0 layer loads the solid OBJ and the dashed prefix OBJ, and the cut-height first_row OBJ is not loaded");
  assert(!app.includes("setFirstRowBandsVisible") && app.includes("setFirstRowBandsClosedVisible") && app.includes("setFirstRowBandsCol0Visible") && viewer.includes("setFirstRowBandsClosedVisible") && viewer.includes("setFirstRowBandsCol0Visible"), "the closed-height and column-0 first_row layers keep their own switches");
  assert(viewer.includes("if (this._firstRowCol0Lines.length) this._firstRowCol0On = true") && !viewer.includes("if (this._firstRowClosedLines.length) this._firstRowClosedOn = true") && !viewer.includes("if (this._firstRowLines.length) this._firstRowOn = true"), "only the column-0 closed-scale first_row layer defaults on");
  assert((viewer.split("linewidth: FIRST_ROW_LINE_PX").length - 1) === 1 && viewer.includes("const FIRST_ROW_LINE_PX = 3") && viewer.includes("polygonOffsetFactor: -4") && viewer.includes("polygonOffsetUnits: -4"), "both resample layers share the existing 3px stroke and depth offset");
  assert(viewer.includes("vertexColors: true") && viewer.includes("geom.setColors(colors)") && viewer.includes("linearizeSrgbColors(data.colors)") && !viewer.includes("FIRST_ROW_PALETTE") && !app.includes("FIRST_ROW_PALETTE"), "the preview draws OBJ vertex colors instead of a fixed 24-color palette");
  const denseStart = app.indexOf("function loadBunnyDenseOpenBoundaryStripes");
  const denseEnd = app.indexOf("\nasync function loadSample", denseStart);
  assert(!app.slice(denseStart, denseEnd).includes("resample_cols_by_first_row_uncut_height") && !app.slice(denseStart, denseEnd).includes("firstRowBandsClosed") && !app.slice(denseStart, denseEnd).includes("resample_cols_by_first_row_col0") && !app.slice(denseStart, denseEnd).includes("firstRowBandsCol0"), "the dense sheet does not load the closed-height or column-0 first_row layers");
  assert(viewer.includes("const STITCH_EDGE_GRAY = 0x8c8c8c") && viewer.includes("const STITCH_EDGE_LINE_PX = 2"), "stitch edges stay 2px gray");
  assert(viewer.includes('color: side === "left" ? 0xff2d3a : 0x3ec6ff') && viewer.includes("line.visible = showKinds && grown(index);"), "the left seam toggle still does not own column 0");
  assert(viewer.includes('addFirstRowBands(group, this._firstRowCol0Lines, piece, "firstRowBandsCol0", "first-row-bands-col0", 5.5)') && viewer.includes('addFirstRowBands(group, this._firstRowClosedLines, piece, "firstRowBandsClosed", "first-row-bands-closed", 5.5)'), "the column-0 layer uses the closed-height line width, depth offset, and render order");
}

function objEdgeRecords(text) {
  const verts = [];
  const lines = [];
  for (const raw of String(text).split("\n")) {
    if (raw.startsWith("v ")) verts.push(raw);
    else if (raw.startsWith("l ")) lines.push(raw);
  }
  return { verts, lines };
}

function assertFirstRowCol0ClosedScale() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  const closedName = "resample_cols_by_first_row_uncut_height.obj";
  const col0Name = "resample_cols_by_first_row_col0_closed_scale.obj";
  assert(shaFile("resample_cols_by_first_row.obj") === "ec1a7788a78d00cf402b3d93cedd95ac889915c8845710eaf2505c582a1be8a9", "the cut-height first_row OBJ is not replaced");
  assert(shaFile(closedName) === "38860e74afb6d95627cae84b55cc86f66dad8b8b1df64de2ab64dd4546f1351a", "the closed-height first_row OBJ is not replaced");
  assert(shaFile(col0Name) === "17ad1eebb16f4489c2af5be5051e1685be8c37c13ff409e9df5facb931399d59", "the column-0 OBJ is the attached file, byte for byte");
  const closed = objEdgeRecords(readFileSync(join(dir, closedName), "utf8"));
  const col0 = objEdgeRecords(readFileSync(join(dir, col0Name), "utf8"));
  assert(closed.lines.length === 5740 && col0.lines.length === 5740 && closed.lines.join("\n") === col0.lines.join("\n"), "column-0 OBJ keeps the closed-height line connectivity");
  assert(closed.verts.length === col0.verts.length && closed.verts.length === closed.lines.length * 2, "each edge still owns its own two vertices");
  const xyz = (line) => line.split(/\s+/).slice(1, 4).join(" ");
  const rgb = (line) => line.split(/\s+/).slice(4).join(" ");
  const changed = [];
  for (let edge = 0; edge < closed.lines.length; edge += 1) {
    const ia = edge * 2;
    const ib = ia + 1;
    assert(xyz(closed.verts[ia]) === xyz(col0.verts[ia]) && xyz(closed.verts[ib]) === xyz(col0.verts[ib]), `edge ${edge} geometry stays`);
    if (rgb(closed.verts[ia]) !== rgb(col0.verts[ia]) || rgb(closed.verts[ib]) !== rgb(col0.verts[ib])) changed.push(edge);
  }
  assert(changed.length > 0 && changed.every((edge) => edge < 56), "only column 0, the first 56 edges, changes color");
  const page = readFileSync(join(root, "index.html"), "utf8");
  assert(!page.includes('id="stripe-monotone-cut"') && page.includes('id="stripe-monotone-uncut" type="button" hidden aria-pressed="false"'), "only the uncut monotone toggle stays, and it starts off");
  assert(!page.includes('id="stripe-first-row"') && !page.includes("切开网格高度的 first_row"), "the cut-height first_row toggle stays off the page");
}

function isGrayFirstRowSample(colors, offset) {
  return Math.abs(colors[offset] - 0.55) < 1e-4
    && Math.abs(colors[offset + 1] - 0.55) < 1e-4
    && Math.abs(colors[offset + 2] - 0.55) < 1e-4;
}

function segmentPose(parsed, index) {
  return Array.from(parsed.positions.slice(index * 6, index * 6 + 6), (value) => value.toFixed(5)).join(",");
}

function assertFirstRowCol0DashedPrefixes() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  const solidName = "resample_cols_by_first_row_col0_solid.obj";
  const dashName = "resample_cols_by_first_row_col0_gray_dashed.obj";
  const metaName = "meta.json";
  const solidHash = "185c899baf6bb9da1f5bc84ce037f5372b440c738df7c6b1a7fec3910df76e17";
  const dashHash = "19dce8877f6e29b39f9e585879ac92df1c454dac0c9d4a5ba71f6a54a2a9c181";
  const metaHash = "98e48dd1cd51be8d625bf32f1d8a8f8001760077127dbf56e47dd32675addc9c";
  assert(shaFile(solidName) === solidHash, "the solid column-0 OBJ is the attached file");
  assert(shaFile(dashName) === dashHash, "the dashed prefix OBJ is the attached file");
  assert(shaFile(metaName) === metaHash, "the prefix meta file is the attached file");
  const sums = readFileSync(join(dir, "SHA256SUMS.txt"), "utf8");
  assert(sums.includes(`${solidHash}  ${solidName}`) && sums.includes(`${dashHash}  ${dashName}`) && sums.includes(`${metaHash}  ${metaName}`), "SHA256SUMS lists the solid, dashed, and meta files");
  const old = parseColoredSegmentObj(readFileSync(join(dir, "resample_cols_by_first_row_col0_closed_scale.obj"), "utf8"));
  const solid = parseColoredSegmentObj(readFileSync(join(dir, solidName), "utf8"));
  const dash = parseColoredSegmentObj(readFileSync(join(dir, dashName), "utf8"));
  const kept = [];
  let oldGray = 0;
  for (let i = 0; i < old.segmentCount; i += 1) {
    const grayEdge = isGrayFirstRowSample(old.colors, i * 6) || isGrayFirstRowSample(old.colors, i * 6 + 3);
    if (grayEdge) oldGray += 1;
    else kept.push(i);
  }
  assert(oldGray === 146 && kept.length === 5594 && solid.segmentCount === 5594 && dash.segmentCount === 149, "solid drops the 146 gray edges and the dashed file keeps the split prefixes");
  for (let i = 0; i < kept.length; i += 1) {
    assert(segmentPose(old, kept[i]) === segmentPose(solid, i), `solid edge ${i} keeps the non-gray geometry`);
    for (let channel = 0; channel < 6; channel += 1) {
      assert(Math.abs(old.colors[kept[i] * 6 + channel] - solid.colors[i * 6 + channel]) < 1e-6, `solid edge ${i} keeps its color`);
    }
    assert(!isGrayFirstRowSample(solid.colors, i * 6) && !isGrayFirstRowSample(solid.colors, i * 6 + 3), "the solid layer has no gray prefix");
  }
  const solidColors = segmentColorKeys(solid);
  for (let i = 0; i < dash.segmentCount; i += 1) {
    assert(!isGrayFirstRowSample(dash.colors, i * 6) && !isGrayFirstRowSample(dash.colors, i * 6 + 3), "dashed prefixes are not gray");
    const key = [0, 1, 2].map((channel) => dash.colors[i * 6 + channel].toFixed(4)).join(",");
    assert(solidColors.has(key), `dashed band color ${key} is one of the solid first_row colors`);
  }
  const meta = JSON.parse(readFileSync(join(dir, metaName), "utf8"));
  assert(meta.n_solid_edges === 5594 && meta.n_dash_edges === 149 && meta.n_gray_edges_split === 3 && meta.n_gray_columns === 40 && meta.thresholds.length === 27 && meta.prefix_bands.length === 40, "meta records the split prefixes");
  assert(meta.solid_sha256 === solidHash && meta.dash_sha256 === dashHash, "meta hashes match the attached OBJs");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const viewer = readFileSync(join(root, "src/viewer.js"), "utf8");
  const col0At = page.indexOf('id="stripe-first-row-col0"');
  const col0Btn = page.slice(col0At, page.indexOf("</button>", col0At));
  assert(page.includes('id="stripe-first-row-col0" type="button" hidden aria-pressed="true"') && col0Btn.includes("第零列改用封闭高度的 first_row"), "the column-0 toggle stays default on");
  assert(col0Btn.includes("原先灰色的前缀") && col0Btn.includes("虚线") && col0Btn.includes("色带"), "the column-0 tooltip says former gray prefixes are dashed band-colored segments");
  assert(!page.includes("灰色是该列第一次记到 first_row 之前的一段"), "the cut-height first_row description is no longer on the page");
  assert(app.includes("firstRowBandsCol0Dash,") && viewer.includes('addFirstRowBands(group, this._firstRowCol0Lines, piece, "firstRowBandsCol0Dash", "first-row-bands-col0-dash", 5.8, { dashed: true })'), "the same column-0 toggle draws the dashed prefixes above the solid lines");
  assert(viewer.includes("const FIRST_ROW_DASH_SIZE = 0.35") && viewer.includes("const FIRST_ROW_DASH_GAP = 0.25") && viewer.includes("material.dashSize = FIRST_ROW_DASH_SIZE") && viewer.includes("material.gapSize = FIRST_ROW_DASH_GAP") && viewer.includes("if (dashed) line.computeLineDistances();"), "dashed prefixes use world-space dash lengths");
  assert(viewer.includes("for (const line of this._firstRowCol0Lines || []) line.visible = col0") && viewer.includes("if (this._firstRowCol0Lines.length) this._firstRowCol0On = true"), "one switch shows both column-0 layers and starts on");
  assert(!viewer.includes("if (this._firstRowClosedLines.length) this._firstRowClosedOn = true") && !viewer.includes("if (this._firstRowLines.length) this._firstRowOn = true"), "cut-height and closed-height first_row layers stay off");
  assert(viewer.includes("const STITCH_EDGE_GRAY = 0x8c8c8c") && viewer.includes("const STITCH_EDGE_LINE_PX = 2"), "stitch edges stay 2px gray");
  assert(viewer.includes('color: side === "left" ? 0xff2d3a : 0x3ec6ff') && viewer.includes("line.visible = showKinds && grown(index);") && !app.includes('seamSide: "left"'), "the left seam toggle still does not own column 0");
}

function assertOptimizedColumns() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const opt = JSON.parse(readFileSync(join(dir, "optimized_columns.json"), "utf8"));
  assert(opt.unitH === 2 && opt.unitW === 2 && opt.joinTolerance === 1 && opt.clearance === 1, "joins and clearance stay at 0.5*unitH");
  assert(opt.edgeTolerance === 2 && opt.sideClearance === 1, "a rim snap uses 1*unitH and refuses a point within 0.5*unitW of a side slit");
  assert(opt.before.segments === 133 && opt.oriented === 0, "optimization starts from the 133 already low-to-high columns");
  assert(opt.joins === 1 && opt.joinPairs.length === 1, "one end-to-end concatenation");
  assert(opt.joinPairs[0].from[0] === 36 && opt.joinPairs[0].to[0] === 108 && opt.joinPairs[0].distance < 1 && opt.joinPairs[0].distance > 0.5, "lines 36 and 108 meet within 0.5*unitH");
  assert(opt.edgeExtends.lower === 3 && opt.edgeExtends.upper === 1, "three lower tips and one upper tip extend to their own rim");
  assert(opt.sideSkips.lower === 1 && opt.sideSkips.upper === 1, "one lower and one upper candidate sit too close to a side slit");
  assert(opt.clearanceMoves === 21 && opt.clearanceReached === 21 && opt.clearanceBlocked === 1 && opt.discarded === 0, "21 tips retract to 0.5*unitH");
  assert(opt.stuckDeleted === 1 && opt.deleted.length === 1 && opt.deleted[0].sources[0] === 84, "source line 84 is deleted because the whole column stays inside 0.5*unitH of a neighbor");
  assert(opt.smooth.iterations === 3 && opt.smooth.lambda === 0.35 && opt.smooth.lambdaNearSingularity === 0.85 && opt.smooth.maxMove < 1.2, "a pinned 3-point Laplacian smooths the kept columns");
  assert(opt.stickRule.threshold === 1 && opt.stickRule.unitH === 2 && opt.stickRule.angleTest === false, "a tip sticks at mesh geodesic distance 0.5*unitH and not by outward angle");
  assert(opt.knitCounts.FULL === 13 && opt.knitCounts.SHORT_BEGIN === 73 && opt.knitCounts.SHORT_END === 14 && opt.knitCounts.SHORT_INNER === 31, "columns are FULL 13, SHORT_BEGIN 73, SHORT_END 14, SHORT_INNER 31");
  assert(opt.colorHex.FULL === "#FFE14A" && opt.colorHex.SHORT_BEGIN === "#2BD47A" && opt.colorHex.SHORT_END === "#FF5C8A" && opt.colorHex.SHORT_INNER === "#6C8CFF", "the four column colors are the legend colors");
  assert(opt.after.monotone === 131 && opt.after.unclassified === 0 && opt.segments.filter((seg) => seg.type !== "LEFT").length === 131 && opt.segments[0].type === "LEFT", "optimization yields 131 monotone columns plus the stored left seam");
  const reverses = [];
  let verts = 0;
  const seen = { FULL: 0, SHORT_BEGIN: 0, SHORT_END: 0, SHORT_INNER: 0 };
  for (const seg of opt.segments) {
    verts += seg.nVerts;
    if (seg.type === "LEFT") continue;
    const h = seg.h;
    const marks = markLineTurns({ h, s: h.map((_, index) => index), sing: h.map(() => 0) });
    const low = seg.stick.lower <= 1;
    const high = seg.stick.upper <= 1;
    const expected = low && high ? "FULL" : low ? "SHORT_BEGIN" : high ? "SHORT_END" : "SHORT_INNER";
    if (marks.length || seg.type !== expected || h[h.length - 1] + 1e-12 < h[0]) reverses.push(seg.sources.join(","));
    seen[seg.type] += 1;
  }
  assert(seen.FULL === 13 && seen.SHORT_BEGIN === 73 && seen.SHORT_END === 14 && seen.SHORT_INNER === 31, "every column's stored geodesic distances match its type");
  assert(opt.order.method.includes("弧长") && opt.order.method.includes("一半") && opt.order.method.includes("左缝是序号 0") && opt.order.method.includes("T+0.8·unitW"), "seam drops stay arc-length based and batches use T+0.8*unitW");
  assert(opt.order.column0.indexColumn === 0 && opt.order.column0.type === "LEFT" && opt.order.column0.role === "left-seam", "column 0 is the left seam");
  assert(opt.order.unitW === 2 && opt.order.bandwidthScale === 0.8 && opt.order.seamProximity === 1 && opt.order.seamArcFraction === 0.5 && opt.order.before === 131 && opt.order.seamDropped === 2 && opt.order.ordered === 129 && opt.order.unassigned === 0 && opt.order.deletedLeft === 0, "bandwidth is 0.8*unitW and two arc-length seam columns are still dropped");
  const droppedSources = opt.order.seamDroppedColumns.map((col) => col.sources[0]).sort((a, b) => a - b);
  assert(droppedSources.join(",") === "4,109" && opt.order.seamDroppedColumns.every((col) => col.leftFrac >= 0.5 || col.rightFrac >= 0.5), "sources 4 and 109 are the arc-length seam drops");
  assert(opt.order.steps === 114 && opt.order.rounds.length === 114 && opt.order.rounds.reduce((sum, round) => sum + round.count, 0) === 129, "114 bandwidth rounds cover the 129 kept columns");
  assert(opt.order.rounds[0].count === 2 && opt.order.rounds[0].indexFrom === 1 && opt.order.rounds[0].T > 5 && opt.order.rounds.every((round) => round.count >= 1 && round.dInfMax <= round.T + opt.order.bandwidthScale * opt.order.unitW + 1e-4), "the first kept batch starts at index 1 and stays inside T+0.8*unitW");
  assert(opt.order.visibleCounts.FULL === 13 && opt.order.visibleCounts.SHORT_BEGIN === 72 && opt.order.visibleCounts.SHORT_END === 14 && opt.order.visibleCounts.SHORT_INNER === 30, "visible columns are FULL 13, SHORT_BEGIN 72, SHORT_END 14, SHORT_INNER 30");
  const leftSeg = opt.segments[0];
  assert(leftSeg.type === "LEFT" && leftSeg.indexColumn === 0 && leftSeg.seamDropped === false && leftSeg.sources.length === 0 && leftSeg.nVerts === 49 && leftSeg.h.length === 49 && leftSeg.h[0] === 0 && leftSeg.h[48] === 1, "segments begin with the left seam as column 0");
  const kept = opt.segments.filter((seg) => seg.type !== "LEFT" && !seg.seamDropped);
  const ids = kept.map((seg) => seg.indexColumn);
  assert(opt.segments.length === 132 && kept.length === 129 && new Set(ids).size === 129 && Math.min(...ids) === 1 && Math.max(...ids) === 129, "smoothed index_column still runs from 1 through 129");
  assert(opt.segments.every((seg) => seg.deletedLeft === false), "the old left-of-FULL deletion stays off");
  assert(kept.every((seg) => seg.leftFrac < 0.5 && seg.rightFrac < 0.5 && Number.isFinite(seg.dInf)), "kept columns keep less than half their arc length inside the seam band");
  assert(opt.segments.filter((seg) => seg.seamDropped).every((seg) => seg.indexColumn == null), "dropped columns have no index");
  const source6 = opt.segments.find((seg) => seg.sources[0] === 6);
  assert(source6 && source6.seamDropped === false && source6.type === "FULL" && source6.dLeft < 1 && source6.leftFrac < 0.5, "source 6 stays: its tip touches the left seam but most of the arc does not");
  assert(opt.segments.find((seg) => seg.indexColumn === 1).sources[0] === 29 && opt.segments.find((seg) => seg.indexColumn === 2).sources[0] === 6 && opt.segments.find((seg) => seg.indexColumn === 129).sources[0] === 37, "index 1 is source 29, index 2 is source 6, and the last kept column is source 37");
  const source25 = opt.segments.find((seg) => seg.sources[0] === 25);
  const source69 = opt.segments.find((seg) => seg.sources[0] === 69);
  const roundOf = (index) => opt.order.rounds.find((round) => index >= round.indexFrom && index <= round.indexTo);
  assert(source25.indexColumn === 26 && source25.type === "FULL" && source69.indexColumn === 29 && source69.type === "SHORT_INNER" && roundOf(26).step !== roundOf(29).step, "source 25 FULL and source 69 fall in different rounds, with the FULL first");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const css = readFileSync(join(root, "src/style.css"), "utf8");
  const viewer = readFileSync(join(root, "src/viewer.js"), "utf8");
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  assert(page.includes('id="stripe-order" type="button" hidden aria-pressed="false"'), "the order toggle starts off");
  assert(page.includes('id="stripe-order-range"') && page.includes("列顺序") && page.includes('id="stripe-order-prev"') && page.includes('id="stripe-order-next"'), "a wide slider with step buttons reveals columns in swallow order");
  assert(!css.includes(".stripe-order-slider input {\n  width: 128px;"), "the column-order track is not pinned to a short width");
  assert(page.includes('id="stripe-left" type="button" hidden aria-pressed="true"') && page.includes('id="stripe-right" type="button" hidden aria-pressed="true"'), "left and right seam toggles start on");
  assert(app.includes("setColumnOrderVisible") && app.includes("setColumnOrderLimit") && app.includes("setSeamSideVisible"), "the sheet can scrub column order and hide each seam");
  assert(app.includes("polylineSegments(seams.left)") && app.includes("顺序 0–129") && app.includes("!line.seamDropped") && app.includes("const hasColumnZero = orderedColumns?.some((col) => col.index === 0)") && !app.includes('seamSide: "left"'), "column 0 stays in the order set and is not bound to the left-seam toggle");
  assert(!viewer.includes("leftOrder") && viewer.includes('color: side === "left" ? 0xff2d3a : 0x3ec6ff') && viewer.includes("line.visible = showKinds && grown(index);"), "the seam overlay and column 0 are drawn and shown separately");
  const stitchObj = readFileSync(join(dir, "open_boundary_stripes_KnittingStitches.obj"));
  assert(createHash("sha256").update(stitchObj).digest("hex") === "fa0664b35761aab06a897b0bbff0876f9128fe203ae9a7f3edf65b07d2bc6768" && stitchObj.length === 1939855, "the open-boundary stitchmesh matches the company-PC OBJ");
  assert(stitchObj.toString("utf8").split("\n").filter((line) => line.startsWith("f ")).length === 6435, "the open-boundary stitchmesh has 6435 faces");
  assert(page.includes('id="stripe-stitch" type="button" hidden aria-pressed="false"') && app.includes("setStripeStitchVisible") && app.includes("open_boundary_stripes_KnittingStitches.obj") && viewer.includes("setStripeStitchVisible"), "the stitchmesh toggle starts off and only this sheet loads that OBJ");
  assert(!page.includes('id="stripe-first-row"') && !page.includes("切开网格高度的 first_row"), "the cut-height first_row toggle is not on this sheet");
  assert(!app.includes("setFirstRowBandsVisible") && !app.includes("bunny-exp-open-boundary-stripes/resample_cols_by_first_row.obj?url") && !app.includes("firstRowBands = parseColoredSegmentObj") && app.includes("firstRowBandsClosed = parseColoredSegmentObj") && viewer.includes("vertexColors: true"), "this sheet no longer draws the cut-height resample OBJ");
  assert(viewer.includes("new LineSegments2") && viewer.includes("linewidth: FIRST_ROW_LINE_PX") && viewer.includes("const FIRST_ROW_LINE_PX = 3") && !viewer.includes("coloredSegmentRibbon") && !viewer.includes("first-row-bands-ribbon"), "resample columns are line strokes a little thicker than isolines, not a flat ribbon");
  assert(viewer.includes("const STITCH_EDGE_GRAY = 0x8c8c8c") && viewer.includes("color: STITCH_EDGE_GRAY") && viewer.includes("const STITCH_EDGE_LINE_PX = 2") && viewer.includes("linewidth: STITCH_EDGE_LINE_PX") && viewer.includes("new LineSegments2(edgeGeom") && viewer.includes("worldUnits: false") && viewer.includes("const STITCH_EDGE_DEPTH_BIAS = 0.0012") && viewer.includes("gl_Position.z -=") && viewer.includes("depthTest: true") && viewer.includes("polygonOffsetFactor: 0") && viewer.includes("_syncStitchEdgeResolution") && viewer.includes("mesh.material.resolution.set(size.x, size.y)") && !viewer.includes("new THREE.LineSegments(edgeGeom") && !viewer.includes("data.edgeColors") && !app.includes("edgeColors"), "stitch triangle edges are 2px gray lines biased in front of the faces, not the face vertex color");
  assert(viewer.includes("line.visible = showKinds && grown(index);") && !app.includes('seamSide: "left"'), "column 0 still follows the order slider and the left seam does not own it");
  assert(page.includes('id="kind-FULL"') && page.includes('id="kind-SHORT_BEGIN"') && page.includes('id="kind-SHORT_END"') && page.includes('id="kind-SHORT_INNER"'), "the top bar lists the four column types");
  assert(css.includes(".full { background: #ffe14a; }") && css.includes(".short-begin { background: #2bd47a; }") && css.includes(".short-end { background: #ff5c8a; }") && css.includes(".short-inner { background: #6c8cff; }"), "legend swatches match the column colors");
  assert(viewer.includes("FULL: 0xffe14a") && viewer.includes("SHORT_BEGIN: 0x2bd47a") && viewer.includes("SHORT_END: 0xff5c8a") && viewer.includes("SHORT_INNER: 0x6c8cff"), "the viewer strokes use the legend colors");
  assert(viewer.includes("function seamLineGeometry") && viewer.includes('color: side === "left" ? 0xff2d3a : 0x3ec6ff') && !viewer.includes("1.85"), "left and right seams are thin polylines, left red and right blue");
  assert(reverses.length === 0, "optimized monotone_set intersect has_reverse = empty");
  const text = readFileSync(join(dir, "optimized_columns.txt"), "utf8");
  const fileVerts = text.split("\n").filter((line) => line.startsWith("v ")).length;
  assert(fileVerts === verts, "optimized column file has one vertex per stored sample");
  const synthetic = spawnSync("python3", ["scripts/build-optimized-columns.py", "--check"], { cwd: root, encoding: "utf8" });
  assert(synthetic.status === 0, `synthetic joins, rim snaps, and clearance retracts pass\n${synthetic.stderr || synthetic.stdout || ""}`);
  const labels = spawnSync("python3", ["scripts/classify-column-ends.py", "--check"], { cwd: root, encoding: "utf8" });
  assert(labels.status === 0, `synthetic FULL and SHORT labels pass\n${labels.stderr || labels.stdout || ""}`);
}

await assertClassifiedStripeColumns();
await assertStripeColumnOrder();
assertIsolineKindPreview();
assertMonotoneSegments();
assertMonotoneHeightCompare();
assertFirstRowClosedHeight();
assertFirstRowCol0ClosedScale();
assertFirstRowCol0DashedPrefixes();
assertOptimizedColumns();
assertUncutHeightStripeSheet();

function assertUncutHeightStripeSheet() {
  const dir = join(root, "experiments/bunny-exp-open-boundary-stripes");
  const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
  assert(shaFile("height_field_uncut.txt") === "6694e0d365a09a2fb771bb1f1a33573e5850c841a9c46ffc77e7c63e74d7d73b", "the height button uses the attached uncut field");
  assert(shaFile("optimized_columns_uncut_height.txt") === "6b3ca291da2e30ac9493ea11d97b8e9558cbf5433741fddba80331d1f7940a07", "isolines and order use the attached uncut columns");
  assert(shaFile("optimized_columns_uncut_height.json") === "55be5e85ef886f33d2fead907f2a3f17d666f0fcd30e4cd16ac0577847d74ada", "the uncut column record is the attached json");
  assert(shaFile("isolines_uncut_height.json") === "0a89754ed71df5f4c3491be5e10bd67c8636761807cfcd3c078641480a0595d2", "uncut isoline samples stay the attached file");
  assert(shaFile("turns_uncut_height.json") === "0d9b0a054a447a34ba28dd2dfb139bd859485d60d9006b7516ee7696a80d1f71", "turn markers are the uncut-height recomputation");
  assert(shaFile("open_boundary_stripes_KnittingStitches.obj") === "fa0664b35761aab06a897b0bbff0876f9128fe203ae9a7f3edf65b07d2bc6768", "the stitchmesh was not replaced");
  const sums = readFileSync(join(dir, "SHA256SUMS.txt"), "utf8");
  for (const name of ["height_field_uncut.txt", "optimized_columns_uncut_height.txt", "optimized_columns_uncut_height.json", "isolines_uncut_height.json", "turns_uncut_height.json"]) {
    assert(sums.includes(`${shaFile(name)}  ${name}`), `${name} is listed in SHA256SUMS`);
  }
  const opt = JSON.parse(readFileSync(join(dir, "optimized_columns_uncut_height.json"), "utf8"));
  const cutOpt = JSON.parse(readFileSync(join(dir, "optimized_columns.json"), "utf8"));
  assert(opt.segments.map((seg) => seg.indexColumn).join(",") === cutOpt.segments.map((seg) => seg.indexColumn).join(","), "indexColumn stays aligned with the cut-height columns");
  const differ = opt.segments.filter((seg, i) => seg.nVerts !== cutOpt.segments[i].nVerts).length;
  assert(opt.segments.length === 132 && differ === 24, "24 of 132 segments change vertex count");
  assert(opt.segments[0].type === "LEFT" && opt.segments[0].indexColumn === 0 && opt.segments[0].nVerts === 49 && opt.order.column0.role === "left-seam", "column 0 is still the stored left seam, separate from the seam overlay");
  assert(opt.order.visibleCounts.FULL === 13 && opt.order.visibleCounts.SHORT_BEGIN === 72 && opt.order.visibleCounts.SHORT_END === 14 && opt.order.visibleCounts.SHORT_INNER === 30, "visible uncut columns keep the four type counts");
  const height = readFileSync(join(dir, "height_field_uncut.txt"), "utf8").trim().split(/\s+/).map(Number);
  const cutHeight = readFileSync(join(dir, "height_field.txt"), "utf8").trim().split(/\s+/).map(Number);
  assert(height.length === 5228 && cutHeight.length === 5228 && height.some((value, i) => value !== cutHeight[i]), "the uncut field is one value per vertex and is not the cut field");
  const turns = JSON.parse(readFileSync(join(dir, "turns_uncut_height.json"), "utf8"));
  const isolines = JSON.parse(readFileSync(join(dir, "isolines_uncut_height.json"), "utf8"));
  const oldTurns = JSON.parse(readFileSync(join(dir, "cut_iteration_0_turns.json"), "utf8"));
  assert(turns.threshold.prominence === 0.02 && turns.lines.length === 110 && isolines.nLines === 110, "uncut turns cover the original 110 isolines at prominence 0.02");
  let changedHeight = 0;
  turns.lines.forEach((line, i) => {
    assert(line.h.length === isolines.lines[i].h.length && line.h.every((value, k) => value === isolines.lines[i].h[k]), `line ${i} keeps the uncut height samples`);
    assert(line.s.every((value, k) => value === isolines.lines[i].s[k]), `line ${i} keeps the uncut arc length`);
    assert(line.sing.every((value, k) => value === oldTurns.lines[i].sing[k]), `line ${i} keeps the original singularity flags`);
    if (line.h.some((value, k) => value !== oldTurns.lines[i].h[k])) changedHeight += 1;
  });
  assert(changedHeight === 110, "all 110 isolines use a different height sample than the cut-field turns");
  const recomputed = markTurns(turns.lines);
  assert(turns.counts.markers === 23 && turns.counts.clean === 22 && turns.counts.unclear === 1 && turns.counts.multiple === 0 && turns.counts.flat === 0 && recomputed.length === 23, "uncut turns are 22 clean and 1 unclear");
  assert(
    recomputed.every((mark, i) => {
      const saved = turns.markers[i];
      return mark.line === saved.line && mark.index === saved.index && mark.kind === saved.kind && mark.class === saved.class && Math.abs(mark.prominence - saved.prominence) < 1e-6 && saved.xyz.length === 3;
    }),
    "each saved uncut marker matches a recomputed extremum",
  );
  const oldByLine = new Map(oldTurns.markers.map((mark) => [mark.line, mark]));
  let moved = 0;
  for (const mark of turns.markers) {
    const prev = oldByLine.get(mark.line);
    assert(prev, `line ${mark.line} already had a cut-height turn`);
    if (prev.index !== mark.index) moved += 1;
  }
  assert(moved === 14 && turns.markers.length === oldTurns.markers.length, "14 markers move along the same isoline and none are added or dropped");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const viewer = readFileSync(join(root, "src/viewer.js"), "utf8");
  assert(page.includes("未切开网格高度场上，单调切开、优化、分类、左缝吞噬之后的列") && page.includes("未切开网格的 mean-value 调和高度") && page.includes("突出度 0.02"), "the isoline, height, and turn buttons name the uncut field");
  assert(viewer.includes("const FIRST_ROW_DASH_SIZE = 0.35") && viewer.includes("const FIRST_ROW_DASH_GAP = 0.25") && viewer.includes("if (this._firstRowCol0Lines.length) this._firstRowCol0On = true"), "the column-0 dashed prefixes stay on and keep their dash");
  const denseStart = app.indexOf("function loadBunnyDenseOpenBoundaryStripes");
  const denseEnd = app.indexOf("\nasync function loadSample", denseStart);
  const dense = app.slice(denseStart, denseEnd);
  assert(!dense.includes("height_field_uncut") && !dense.includes("optimized_columns_uncut") && !dense.includes("turns_uncut_height"), "the dense sheet does not load these uncut-height files");
}

function assertExperimentOperationTables() {
  const sheets = [
    ["official-bunny-readable-row-schedule", "bunny-exp-readable-row-schedule", "Bunny 实验（新时序）", true],
    ["official-standrad-readable-row-schedule", "standrad-exp-readable-row-schedule", "Standrad Cylinder 实验（新时序）", false],
    ["official-dense-standrad-readable-row-schedule", "dense-standrad-exp-readable-row-schedule", "Dense Standrad Cylinder 实验（新时序）", false],
    ["official-increase-readable-row-schedule", "increase-exp-readable-row-schedule", "Increase Cylinder 实验（新时序）", true],
    ["official-decrease-readable-row-schedule", "decrease-exp-readable-row-schedule", "Decrease Cylinder 实验（新时序）", true],
    ["official-thin-readable-row-schedule", "thin-exp-readable-row-schedule", "Thin Cylinder 实验（新时序）", true],
    ["official-fat-readable-row-schedule", "fat-exp-readable-row-schedule", "Fat Cylinder 实验（新时序）", true],
    ["official-dense-increase-readable-row-schedule", "dense-increase-exp-readable-row-schedule", "Dense Increase Cylinder 实验（新时序）", true],
    ["official-dense-decrease-readable-row-schedule", "dense-decrease-exp-readable-row-schedule", "Dense Decrease Cylinder 实验（新时序）", true],
    ["official-dense-thin-readable-row-schedule", "dense-thin-exp-readable-row-schedule", "Dense Thin Cylinder 实验（新时序）", true],
    ["official-dense-fat-readable-row-schedule", "dense-fat-exp-readable-row-schedule", "Dense Fat Cylinder 实验（新时序）", true],
  ];
  const feederRailBag = (direction) => {
    const body = {};
    const lInd = {};
    const rInd = {};
    for (let pair = 1; pair <= 20; pair += 1) {
      const key = String(pair);
      body[key] = pair === 1 ? direction : pair;
      lInd[key] = null;
      rInd[key] = null;
    }
    lInd["7"] = 12;
    lInd["10"] = 4;
    lInd["11"] = 14;
    lInd["13"] = 81;
    rInd["3"] = 6;
    rInd["6"] = 5;
    rInd["11"] = 1;
    return { L_body: body, L_ind: lInd, R_body: { ...body }, R_ind: rInd };
  };
  const assertFeederRails = (rails, toRight, message) => {
    assert(JSON.stringify(rails) === JSON.stringify(feederRailBag(toRight ? 6 : 7)), message);
  };
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const assets = readFileSync(join(root, "src/row-schedule-assets.js"), "utf8");
  assert(
    assets.includes('import expKnitUrl from "../experiments/official-bunny-readable-row-schedule/exp-knitcode.json?url"') &&
      app.includes('output.knitCode = "exp-knitcode.json"'),
    "official sheets load the reviewed new-schedule knitting code",
  );
  const mark = (side, pair, slot) => ({ role: "function", side, pair, slot });
  const sourceSpan = (label) => {
    const match = String(label).match(/· ([FB])(-?\d+)(?:…\1(-?\d+))?（/);
    if (!match) return null;
    const lo = Number(match[2]);
    const hi = match[3] == null ? lo : Number(match[3]);
    const needles = [];
    for (let n = Math.min(lo, hi); n <= Math.max(lo, hi); n += 1) needles.push(n);
    return needles;
  };
  for (const [dir, sheet, model, hasOps] of sheets) {
    const raw = JSON.parse(readFileSync(join(root, "experiments", dir, "exp-knitcode.json"), "utf8"));
    assert(raw.model === model, `${sheet} model`);
    assert(raw.n_opening_rows === 34 && raw.n_transfer_rows_omitted === 0, `${sheet} opening or omitted transfers`);
    const wholeBedLabels = new Set(
      raw.row_labels
        .filter(
          (label) =>
            String(label).startsWith("移针  ") &&
            (String(label).includes("，整床横移") || String(label).includes("，回座")),
        )
        .map((label) => String(label).match(/床图 row (\d+)/)?.[1] || label),
    ).size;
    const feederRows = raw.n_feeder_rows || 0;
    assert(
      raw.n_rows ===
        34 + raw.n_knit_rows + raw.n_flip_rows + raw.n_transfer_segments + feederRows + (raw.n_ending_rows || 0) &&
        raw.n_transfer_segments ===
          raw.n_transfer_pairs + raw.n_transfer_splits + (raw.n_transfer_walk_extra_segments || 0) &&
        feederRows === 2 * (raw.n_transfer_splits + raw.n_transfer_wrapped) + (raw.n_feeder_walk_rows || 0) &&
        raw.n_transfer_clear + raw.n_transfer_splits + raw.n_transfer_wrapped + (raw.n_transfer_walks || 0) ===
          raw.n_transfer_pairs &&
        raw.n_two_row_pairs === 0 &&
        !raw.row_labels.some((label) => String(label).startsWith("移针回翻")) &&
        raw.n_transfer_pairs === raw.n_loop_move_pairs + raw.n_balance_pairs + (raw.n_step_pairs || 0) &&
        wholeBedLabels <= raw.n_balance_pairs &&
        String(raw.rules.feeder_rows || "").includes("16") &&
        String(raw.rules.feeder_rows || "").includes("L_ind 的 7/10/11 仍是 12/4/14，13 恒为 81") &&
        String(raw.rules.feeder_rows || "").includes("按同一针号列算") &&
        !String(raw.rules.feeder_rows || "").includes("跨床不按这个规则拆") &&
        !String(raw.rules.feeder_rows || "").includes("function_rails 仍是空的") &&
        String(raw.rules.flip_rails || "").includes("L13 指示恒为 81") &&
        String(raw.rules.transfer_rows).includes("另一床的同一针号列") &&
        String(raw.rules.transfer_rows).includes("移针段本身不加 13"),
      `${sheet} row equation`,
    );
    assert(
      String(raw.rules.transfer_rows).includes("平衡、整床横移和回座用同样的一行") &&
        !String(raw.rules.transfer_rows).includes("仍是两行") &&
        !String(raw.rules.transfer_rows).includes("也保持这两行"),
      `${sheet} rules draw balance, whole-bed rack, and reseat as one row`,
    );
    assert(!raw.row_labels.some((label) => String(label).includes("花色")), `${sheet} invented an ending`);
    assert(
      String(raw.rules.operations_omitted).includes("全部画出") && !String(raw.rules.operations_omitted).includes("整行省略"),
      `${sheet} draws every transfer row`,
    );
    assert(raw.rules.colors_tiffany_display["30"] === "#7373B2", `${sheet} palette keeps 30`);
    const knit = parseKnitCode(raw);
    const caption = knitCodeCaption(knit);
    assert(
      caption.includes("翻针已画") &&
        caption.includes("平衡、整床横移和回座用同样的一行") &&
        !caption.includes("仍是两行") &&
        !caption.includes("用同样的两行") &&
        !caption.includes("移针/翻针未画") &&
        caption.includes("移针已画成一行") &&
        caption.includes("前床左移 6") &&
        !caption.includes("移针已画成两行"),
      `${sheet} caption`,
    );
    const dat = datForKnitSheet(sheet);
    assert(dat?.filename === `${sheet}.dat` && existsSync(join(root, "public", dat.path)), `${sheet} dat download`);
    if (hasOps) assert(raw.n_flip_rows + raw.n_transfer_pairs > 0, `${sheet} drew no bed operations`);
    else assert(raw.n_flip_rows === 0 && raw.n_transfer_pairs === 0, `${sheet} drew operations the bed does not have`);
    if (dir === "official-bunny-readable-row-schedule") {
      assert(
        raw.n_ending_rows === 213 &&
          raw.n_ending_part1 === 96 &&
          raw.n_ending_part2 === 117 &&
          raw.ending?.part2_cap_rows === 4 &&
          raw.row_labels.at(-1) === "收尾 part2 无轨 4/4" &&
          raw.row_winding.at(-1) === "none" &&
          raw.row_bind.at(-1) === false &&
          raw.function_rails.at(-1) != null &&
          raw.function_rails.at(-1).L_body["1"] == null &&
          raw.function_rails.at(-4) != null &&
          raw.function_rails.at(-4).L_ind["20"] == null &&
          raw.matrix.at(-1)[6] === 10 &&
          raw.matrix.at(-1)[10] === 10 &&
          raw.matrix.at(-2)[6] === 1 &&
          raw.matrix.at(-2)[7] === 1 &&
          raw.matrix.at(-3)[1] === 4 &&
          raw.matrix.at(-3)[23] === 4 &&
          raw.matrix.at(-4)[1] === 248 &&
          raw.matrix.at(-4)[3] === 214 &&
          raw.matrix.at(-4)[21] === 214 &&
          raw.matrix.at(-4)[23] === 248 &&
          raw.ending?.bottom_first === true &&
          raw.ending?.part1_loops === 9 &&
          raw.ending?.part2_loops === 8 &&
          raw.ending?.native_width === 12 &&
          raw.ending?.target_width === 19 &&
          raw.row_labels[raw.n_rows - raw.n_ending_rows - 1].includes("B3→B0") &&
          raw.row_winding[raw.n_rows - raw.n_ending_rows - 1] === "ccw" &&
          raw.row_labels[raw.n_rows - raw.n_ending_rows].startsWith("收尾 part1 引入") &&
          raw.row_winding[raw.n_rows - raw.n_ending_rows] === "ccw" &&
          raw.row_bind[raw.n_rows - raw.n_ending_rows] === false &&
          raw.function_rails[raw.n_rows - raw.n_ending_rows] != null &&
          raw.function_rails.slice(34, raw.n_rows - raw.n_ending_rows).every((rails, offset) => {
            const role = raw.row_role[34 + offset];
            return role === "feeder" ? rails != null : rails == null;
          }) &&
          raw.row_labels.filter((label) => String(label).startsWith("收尾 part2")).length === 117,
        "Bunny bind-off follows the back-bed-left finish and leaves non-feeder body rails alone",
      );
    } else if (dir === "official-decrease-readable-row-schedule") {
      const bunnyRaw = JSON.parse(
        readFileSync(join(root, "experiments/official-bunny-readable-row-schedule/exp-knitcode.json"), "utf8"),
      );
      const bodyEnd = raw.n_rows - raw.n_ending_rows;
      const bodyLock = JSON.stringify({
        matrix: raw.matrix.slice(34, bodyEnd),
        labels: raw.row_labels.slice(34, bodyEnd),
        winding: raw.row_winding.slice(34, bodyEnd),
        bind: raw.row_bind.slice(34, bodyEnd),
        role: raw.row_role.slice(34, bodyEnd),
        bed: raw.bed_row.slice(34, bodyEnd),
        rails: raw.function_rails.slice(34, bodyEnd),
      });
      const capRailsEmpty = raw.function_rails.slice(-4).every(
        (rails) =>
          rails != null &&
          Object.values(rails).every((bag) => Object.values(bag).every((value) => value == null)),
      );
      assert(
        raw.n_rows === 252 &&
          raw.n_body_rows === 65 &&
          bodyEnd === 99 &&
          raw.n_ending_rows === 153 &&
          raw.n_ending_part1 === 66 &&
          raw.n_ending_part2 === 87 &&
          raw.ending?.part1_loops === 6 &&
          raw.ending?.part2_loops === 5 &&
          raw.ending?.native_width === 12 &&
          raw.ending?.target_width === 12 &&
          raw.ending?.part2_cap_rows === 4 &&
          raw.ending?.bottom_first === true &&
          raw.opening.target_width === 12 &&
          raw.opening.needle0_column === 3 &&
          createHash("sha256").update(JSON.stringify(raw.matrix.slice(0, 34))).digest("hex") ===
            "14b8327cff31433d562700fccad60e9eb721f9bf697e0af81786154430d94b16" &&
          createHash("sha256").update(bodyLock).digest("hex") ===
            "fb716de3c391183aab178d1c01f9ad2fb6247f43499d7da5e26c45477d005601" &&
          JSON.stringify(raw.function_rails.slice(0, 34)) === JSON.stringify(bunnyRaw.function_rails.slice(0, 34)) &&
          raw.function_rails[0].L_ind["20"] === 6 &&
          raw.function_rails[1].L_ind["20"] === 6 &&
          raw.function_rails[16].L_ind["9"] == null &&
          raw.function_rails[17].L_ind["9"] === 1 &&
          raw.matrix[0][3] === 13 &&
          raw.matrix[0][15] === 13 &&
          raw.row_labels[98].includes("B1…B7") &&
          raw.row_labels[98].includes("平衡") &&
          raw.row_winding[98] === "none" &&
          raw.row_labels[99].startsWith("收尾 part1 引入") &&
          raw.row_winding[99] === "ccw" &&
          raw.row_bind[99] === false &&
          raw.function_rails[99] != null &&
          raw.matrix[99][2] === 13 &&
          raw.matrix[99][3] === 16 &&
          raw.matrix[99][14] === 16 &&
          raw.matrix[99][15] === 13 &&
          raw.row_labels.at(-1) === "收尾 part2 无轨 4/4" &&
          raw.row_winding.at(-1) === "none" &&
          raw.row_bind.at(-1) === false &&
          capRailsEmpty &&
          raw.matrix.at(-1)[6] === 10 &&
          raw.matrix.at(-1)[10] === 10 &&
          raw.matrix.at(-2)[6] === 1 &&
          raw.matrix.at(-2)[7] === 1 &&
          raw.matrix.at(-3)[1] === 4 &&
          raw.matrix.at(-3)[16] === 4 &&
          raw.matrix.at(-4)[1] === 248 &&
          raw.matrix.at(-4)[3] === 214 &&
          raw.matrix.at(-4)[14] === 214 &&
          raw.matrix.at(-4)[16] === 248 &&
          !raw.row_labels.some((label) => String(label).startsWith("收尾 part1 无轨")) &&
          raw.row_labels.filter((label) => String(label).startsWith("收尾 part2")).length === 87 &&
          raw.function_rails.slice(34, bodyEnd).every((rails, offset) => {
            const role = raw.row_role[34 + offset];
            return role === "feeder" ? rails != null : rails == null;
          }) &&
          bunnyRaw.n_ending_rows === 213 &&
          bunnyRaw.opening.target_width === 19,
        "Decrease keeps its mid-body, copies Kelvin's opening rails, and adds the width-12 bind-off",
      );
    } else if (dir === "official-dense-thin-readable-row-schedule") {
      const bunnyRaw = JSON.parse(
        readFileSync(join(root, "experiments/official-bunny-readable-row-schedule/exp-knitcode.json"), "utf8"),
      );
      const decreaseRaw = JSON.parse(
        readFileSync(join(root, "experiments/official-decrease-readable-row-schedule/exp-knitcode.json"), "utf8"),
      );
      const bodyEnd = raw.n_rows - raw.n_ending_rows;
      const bodyLock = JSON.stringify({
        matrix: raw.matrix.slice(34, bodyEnd),
        labels: raw.row_labels.slice(34, bodyEnd),
        winding: raw.row_winding.slice(34, bodyEnd),
        bind: raw.row_bind.slice(34, bodyEnd),
        role: raw.row_role.slice(34, bodyEnd),
        bed: raw.bed_row.slice(34, bodyEnd),
        rails: raw.function_rails.slice(34, bodyEnd),
      });
      const capRailsEmpty = raw.function_rails.slice(-4).every(
        (rails) =>
          rails != null &&
          Object.values(rails).every((bag) => Object.values(bag).every((value) => value == null)),
      );
      assert(
        raw.n_rows === 712 &&
          raw.n_body_rows === 405 &&
          bodyEnd === 439 &&
          raw.n_ending_rows === 273 &&
          raw.n_ending_part1 === 126 &&
          raw.n_ending_part2 === 147 &&
          raw.ending?.part1_loops === 12 &&
          raw.ending?.part2_loops === 11 &&
          raw.ending?.native_width === 12 &&
          raw.ending?.target_width === 24 &&
          raw.ending?.part2_cap_rows === 4 &&
          raw.ending?.bottom_first === true &&
          raw.opening.target_width === 24 &&
          raw.opening.needle0_column === 3 &&
          createHash("sha256").update(JSON.stringify(raw.matrix.slice(0, 34))).digest("hex") ===
            "d6866b309e5f0e0b5d4f696f6d9eeccc5244753976cae98f36192542fc936a65" &&
          createHash("sha256").update(bodyLock).digest("hex") ===
            "719d3ce6e8e9dae350cc6587abe93c76ba160a219da28f2d90b5a6ed7a7d5cb6" &&
          JSON.stringify(raw.function_rails.slice(0, 34)) === JSON.stringify(bunnyRaw.function_rails.slice(0, 34)) &&
          raw.function_rails[0].L_ind["20"] === 6 &&
          raw.function_rails[1].L_ind["20"] === 6 &&
          raw.function_rails[16].L_ind["9"] == null &&
          raw.function_rails[17].L_ind["9"] === 1 &&
          raw.row_labels[bodyEnd - 1] === "第24环 后床  B11→B1（床图 row 265 / course 147 R，逆时针向左）" &&
          raw.row_winding[bodyEnd - 1] === "ccw" &&
          raw.row_labels[bodyEnd].startsWith("收尾 part1 引入") &&
          raw.row_winding[bodyEnd] === "ccw" &&
          raw.row_bind[bodyEnd] === false &&
          raw.function_rails[bodyEnd] != null &&
          raw.matrix[bodyEnd][2] === 13 &&
          raw.matrix[bodyEnd][3] === 16 &&
          raw.matrix[bodyEnd][26] === 16 &&
          raw.matrix[bodyEnd][27] === 13 &&
          raw.row_labels.at(-1) === "收尾 part2 无轨 4/4" &&
          raw.row_winding.at(-1) === "none" &&
          raw.row_bind.at(-1) === false &&
          capRailsEmpty &&
          raw.matrix.at(-1)[6] === 10 &&
          raw.matrix.at(-1)[10] === 10 &&
          raw.matrix.at(-2)[6] === 1 &&
          raw.matrix.at(-2)[7] === 1 &&
          raw.matrix.at(-3)[1] === 4 &&
          raw.matrix.at(-3)[28] === 4 &&
          raw.matrix.at(-4)[1] === 248 &&
          raw.matrix.at(-4)[3] === 214 &&
          raw.matrix.at(-4)[26] === 214 &&
          raw.matrix.at(-4)[28] === 248 &&
          !raw.row_labels.some((label) => String(label).startsWith("收尾 part1 无轨")) &&
          raw.row_labels.filter((label) => String(label).startsWith("收尾 part2")).length === 147 &&
          raw.function_rails.slice(34, bodyEnd).every((rails, offset) => {
            const role = raw.row_role[34 + offset];
            return role === "feeder" ? rails != null : rails == null;
          }) &&
          bunnyRaw.n_ending_rows === 213 &&
          bunnyRaw.opening.target_width === 19 &&
          decreaseRaw.n_rows === 252 &&
          decreaseRaw.n_ending_rows === 153 &&
          decreaseRaw.opening.target_width === 12,
        "Dense Thin copies Kelvin's opening rails and keeps the width-24 bind-off after the body splits",
      );
      const thinCells = (row) => {
        const parts = [];
        row.forEach((code, col) => {
          if (code) parts.push(`${col}=${code}`);
        });
        return parts.join(",");
      };
      const thinAt = raw.row_labels.findIndex((label) =>
        label.startsWith("纱嘴移动  16 · 停针 F7 移到 F6（床图 row 47 /"),
      );
      assert(
        thinAt === 94 &&
          raw.row_labels[94] === "纱嘴移动  16 · 停针 F7 移到 F6（床图 row 47 / course 40 X，操作行，无方向）" &&
          thinCells(raw.matrix[94]) === "9=13,10=16,11=13" &&
          JSON.stringify(raw.function_rails[94]) === JSON.stringify(feederRailBag(7)) &&
          raw.row_labels[95] === "移针  后床右移 9 · B7…B21（床图 row 47 / course 40 X，整床横移，操作行，无方向）" &&
          thinCells(raw.matrix[95]) === "10=9,11=9,12=9,13=9,14=9,15=9,16=9,17=9,18=9,19=9,20=9,21=9,22=9,23=9,24=9" &&
          raw.row_role[95] === "transfer-back" &&
          raw.row_labels[96] === "纱嘴移动  16 · 回到停针 F7（床图 row 47 / course 40 X，操作行，无方向）" &&
          thinCells(raw.matrix[96]) === "8=13,9=16,10=13" &&
          JSON.stringify(raw.function_rails[96]) === JSON.stringify(feederRailBag(6)) &&
          raw.function_rails[94].L_ind["13"] === 81 &&
          raw.function_rails[96].L_body["13"] === 13 &&
          raw.row_labels[97] === "移针  后床右移 9 · B0…B6（床图 row 47 / course 40 X，整床横移，操作行，无方向）" &&
          thinCells(raw.matrix[97]) === "3=9,4=9,5=9,6=9,7=9,8=9,9=9" &&
          raw.row_labels.filter((label) => String(label).includes("床图 row 47 /")).length === 4 &&
          !raw.row_labels.some((label) => String(label).includes("B0…B21（床图 row 47 /")) &&
          raw.row_labels[89] === "移针  前床左移 6 · F3…F6（床图 row 45 / course 40 X，操作行，无方向）" &&
          raw.row_labels[90] === "纱嘴移动  16 · 停针 F7 移到 F6（床图 row 45 / course 40 X，操作行，无方向）" &&
          raw.row_labels[91] === "移针  前床左移 6 · F7…F22（床图 row 45 / course 40 X，操作行，无方向）" &&
          raw.row_labels[92] === "纱嘴移动  16 · 回到停针 F7（床图 row 45 / course 40 X，操作行，无方向）" &&
          raw.row_labels[113] === "纱嘴移动  16 · 停针 F10 移到 F9（床图 row 54 / course 42 X，操作行，无方向）" &&
          thinCells(raw.matrix[113]) === "12=13,13=16,14=13" &&
          raw.row_labels[114] === "移针  后床右移 9 · B10…B20（床图 row 54 / course 42 X，整床横移，操作行，无方向）" &&
          thinCells(raw.matrix[114]) === "13=9,14=9,15=9,16=9,17=9,18=9,19=9,20=9,21=9,22=9,23=9" &&
          raw.row_labels[115] === "纱嘴移动  16 · 回到停针 F10（床图 row 54 / course 42 X，操作行，无方向）" &&
          thinCells(raw.matrix[115]) === "11=13,12=16,13=13" &&
          raw.row_labels[116] === "移针  后床右移 9 · B0…B9（床图 row 54 / course 42 X，整床横移，操作行，无方向）" &&
          thinCells(raw.matrix[116]) === "3=9,4=9,5=9,6=9,7=9,8=9,9=9,10=9,11=9,12=9" &&
          raw.row_labels[304] === "纱嘴移动  16 · 停针 F9 移到 F8（床图 row 172 / course 71 X，操作行，无方向）" &&
          thinCells(raw.matrix[304]) === "11=13,12=16,13=13" &&
          raw.row_labels[305] === "移针  后床右移 9 · B9…B19（床图 row 172 / course 71 X，整床横移，操作行，无方向）" &&
          thinCells(raw.matrix[305]) === "12=9,13=9,14=9,15=9,16=9,17=9,18=9,19=9,20=9,21=9,22=9" &&
          raw.row_labels[306] === "纱嘴移动  16 · 回到停针 F9（床图 row 172 / course 71 X，操作行，无方向）" &&
          thinCells(raw.matrix[306]) === "10=13,11=16,12=13" &&
          raw.row_labels[307] === "移针  后床右移 9 · B0…B8（床图 row 172 / course 71 X，整床横移，操作行，无方向）" &&
          thinCells(raw.matrix[307]) === "3=9,4=9,5=9,6=9,7=9,8=9,9=9,10=9,11=9" &&
          raw.row_labels[328] === "纱嘴移动  16 · 停针 F9 移到 F10（床图 row 183 / course 74 X，操作行，无方向）" &&
          thinCells(raw.matrix[328]) === "11=13,12=16,13=13" &&
          JSON.stringify(raw.function_rails[328]) === JSON.stringify(feederRailBag(6)) &&
          raw.row_labels[329] === "移针  后床左移 8 · B1…B9（床图 row 183 / course 74 X，平衡，操作行，无方向）" &&
          thinCells(raw.matrix[329]) === "4=8,5=8,6=8,7=8,8=8,9=8,10=8,11=8,12=8" &&
          raw.row_labels[330] === "纱嘴移动  16 · 回到停针 F9（床图 row 183 / course 74 X，操作行，无方向）" &&
          thinCells(raw.matrix[330]) === "12=13,13=16,14=13" &&
          JSON.stringify(raw.function_rails[330]) === JSON.stringify(feederRailBag(7)) &&
          raw.row_labels[331] === "移针  后床左移 8 · B10…B22（床图 row 183 / course 74 X，平衡，操作行，无方向）" &&
          thinCells(raw.matrix[331]) === "13=8,14=8,15=8,16=8,17=8,18=8,19=8,20=8,21=8,22=8,23=8,24=8,25=8" &&
          raw.row_labels.filter((label) => String(label).includes("床图 row 70 /")).join("\n") ===
            [
              "移针  后床右移 9 · B18（床图 row 70 / course 48 X，整床横移，操作行，无方向）",
              "纱嘴移动  16 · 停针 B17 移到 B18（床图 row 70 / course 48 X，操作行，无方向）",
              "移针  后床右移 9 · B0…B17（床图 row 70 / course 48 X，整床横移，操作行，无方向）",
              "纱嘴移动  16 · 回到停针 B17（床图 row 70 / course 48 X，操作行，无方向）",
            ].join("\n") &&
          raw.row_labels.filter((label) => String(label).includes("床图 row 74 /")).join("\n") ===
            [
              "纱嘴移动  16 · 停针 B14 移到 B15（床图 row 74 / course 50 X，操作行，无方向）",
              "移针  后床左移 8 · B2…B14（床图 row 74 / course 50 X，整床横移，操作行，无方向）",
              "纱嘴移动  16 · 回到停针 B14（床图 row 74 / course 50 X，操作行，无方向）",
              "移针  后床左移 8 · B15…B19（床图 row 74 / course 50 X，整床横移，操作行，无方向）",
            ].join("\n") &&
          raw.row_labels.filter((label) => String(label).includes("床图 row 195 /")).join("\n") ===
            [
              "纱嘴移动  16 · 停针 B17 移到 B16（床图 row 195 / course 84 X，操作行，无方向）",
              "移针  后床右移 9 · B17…B21（床图 row 195 / course 84 X，整床横移，操作行，无方向）",
              "纱嘴移动  16 · 回到停针 B17（床图 row 195 / course 84 X，操作行，无方向）",
              "移针  后床右移 9 · B-1…B16（床图 row 195 / course 84 X，整床横移，操作行，无方向）",
            ].join("\n"),
        "Dense Thin bed row 47 splits 后床右移 around the feeder, and same-bed splits stay",
      );
    } else {
      assert(raw.n_ending_rows == null, `${sheet} does not grow a Bunny ending`);
    }
    const openingFramed = raw.matrix.slice(0, 34).some((row) => row.includes(13) && row.includes(16));
    assert(openingFramed, `${sheet} opening lost the 13-framed block16 rows`);
    let pendingFeeder = null;
    for (let index = 34; index < knit.rows.length; index += 1) {
      const row = knit.rows[index];
      const next = knit.rows[index + 1];
      if (row.role === "flip") {
        const live = row.cells.filter((code) => code !== 0);
        assert(
          row.winding === "none" && live.length === 1 && (live[0] === 20 || live[0] === 30) && !row.cells.includes(13),
          `${sheet} flip row ${row.bedRow}`,
        );
        assert(knitFunctionValue(mark("L", 13, "mark"), row).text === "0", `${sheet} flip L13`);
        assert(knitFunctionValue(mark("L", 1, "number"), row).text === "1", `${sheet} flip L1`);
        assert(knitFunctionValue(mark("R", 1, "number"), row).text === "1", `${sheet} flip R1`);
        assert(knitFunctionValue(mark("R", 3, "mark"), row).text === "0", `${sheet} flip R3`);
        assert(knitFunctionValue(mark("R", 5, "mark"), row).text === "1", `${sheet} flip R5`);
      } else if (row.role === "transfer-front" || row.role === "transfer-back") {
        const live = [...new Set(row.cells.filter((code) => code !== 0))];
        assert(live.length === 1 && !row.cells.includes(13) && row.winding === "none", `${sheet} transfer row ${row.bedRow}`);
        const code = live[0];
        const l13 = row.role === "transfer-front" ? "81" : "82";
        assert(knitFunctionValue(mark("L", 13, "mark"), row).text === l13, `${sheet} transfer L13`);
        assert(knitFunctionValue(mark("L", 1, "number"), row).text === "1", `${sheet} transfer L1`);
        assert(knitFunctionValue(mark("R", 1, "number"), row).text === "1", `${sheet} transfer R1`);
        assert(knitFunctionValue(mark("R", 3, "mark"), row).text === "0", `${sheet} transfer R3`);
        assert(knitFunctionValue(mark("R", 5, "mark"), row).text === "1", `${sheet} transfer R5`);
        if (code === 6 || code === 7 || code === 8 || code === 9) {
          const front = code === 6 || code === 7;
          const left = code === 6 || code === 8;
          assert(
            row.label.startsWith("移针  ") &&
              row.label.includes(left ? "左移" : "右移") &&
              (front ? row.role === "transfer-front" : row.role === "transfer-back") &&
              !(next && next.bedRow === row.bedRow && String(next.label).startsWith("移针回翻")),
            `${sheet} rack bed row ${row.bedRow} is one ${code} and keeps the shift-row rails`,
          );
        } else {
          assert(false, `${sheet} bed row ${row.bedRow} is still a two-row rack (${code})`);
        }
      } else if (row.role === "feeder") {
        const sixteens = [];
        row.cells.forEach((code, col) => {
          if (code === 16) sixteens.push(col);
        });
        const at = sixteens.length === 1 ? sixteens[0] : -1;
        const framesOk =
          at >= 0 &&
          row.cells.every((code, col) => {
            if (code === 0 || col === at) return code === 0 || code === 16;
            if (code === 13 && (col === at - 1 || col === at + 1)) return true;
            return code === 0;
          }) &&
          (at === 0 || row.cells[at - 1] === 13) &&
          (at === row.cells.length - 1 || row.cells[at + 1] === 13);
        const needle0 = raw.opening?.needle0_column;
        const marked = at >= 0 ? knit.columns[at] : null;
        const needle =
          at < 0
            ? null
            : Number.isInteger(marked?.needle)
              ? marked.needle
              : Number.isInteger(needle0)
                ? at - needle0
                : null;
        const label = String(row.label);
        const outbound = label.match(/停针 ([FB])(-?\d+) 移到 \1(-?\d+)/);
        const inbound = label.match(/回到停针 ([FB])(-?\d+)/);
        const hop = label.match(/纱嘴移动  16 · ([FB])(-?\d+) 移到 \1(-?\d+)/);
        assert(
          row.winding === "none" &&
            row.bind === false &&
            row.functionRails != null &&
            label.startsWith("纱嘴移动  16 · ") &&
            label.includes("操作行，无方向") &&
            framesOk &&
            row.cells[at] === 16 &&
            Number.isInteger(needle) &&
            (outbound || inbound || (hop && !label.includes("停针") && !label.includes("回到"))),
          `${sheet} feeder row ${row.index} is not a 16 with tight 13 frames`,
        );
        if (outbound) {
          const stop = Number(outbound[2]);
          const park = Number(outbound[3]);
          assert(
            pendingFeeder == null && Math.abs(park - stop) === 1 && needle === stop && !label.includes("回到"),
            `${sheet} feeder row ${row.index} outbound is not one step from the rest needle`,
          );
          assertFeederRails(row.functionRails, park > stop, `${sheet} feeder row ${row.index} left/right rails`);
          pendingFeeder = {
            bed: outbound[1],
            stop,
            pos: park,
            dir: Math.sign(park - stop),
            bedRow: row.bedRow,
            returning: false,
          };
        } else if (hop && !label.includes("停针") && !label.includes("回到")) {
          const from = Number(hop[2]);
          const to = Number(hop[3]);
          const moving = Math.sign(to - from);
          assert(
            pendingFeeder &&
              pendingFeeder.bed === hop[1] &&
              pendingFeeder.bedRow === row.bedRow &&
              from === pendingFeeder.pos &&
              Math.abs(to - from) === 1 &&
              needle === from &&
              moving === Math.sign(pendingFeeder.stop - from),
            `${sheet} feeder row ${row.index} steps further along remaining sources instead of back toward the rest`,
          );
          assertFeederRails(row.functionRails, to > from, `${sheet} feeder row ${row.index} left/right rails`);
          pendingFeeder.returning = true;
          pendingFeeder.pos = to;
        } else {
          const stop = Number(inbound[2]);
          assert(
            pendingFeeder &&
              pendingFeeder.bed === inbound[1] &&
              pendingFeeder.stop === stop &&
              pendingFeeder.bedRow === row.bedRow &&
              needle === pendingFeeder.pos &&
              Math.abs(pendingFeeder.pos - stop) === 1 &&
              !label.includes("移到"),
            `${sheet} feeder row ${row.index} return is not one step onto the rest needle`,
          );
          assertFeederRails(row.functionRails, stop > needle, `${sheet} feeder row ${row.index} left/right rails`);
          pendingFeeder = null;
        }
      } else if (row.role !== "ending" && (row.cells || []).includes(16)) {
        assert(false, `${sheet} row ${row.index} has code 16 without a feeder role`);
      }
    }
    assert(pendingFeeder == null, `${sheet} left a feeder step without its return`);
    assert(!(raw.feeder?.cross_bed || []).length, `${sheet} still leaves a cross-bed park unsplit`);
    for (let index = 0; index < raw.row_labels.length; index += 1) {
      const outbound = String(raw.row_labels[index]).match(/停针 ([FB])(-?\d+) 移到 \1(-?\d+)/);
      if (!outbound) continue;
      const stop = Number(outbound[2]);
      const park = Number(outbound[3]);
      const step = Math.sign(park - stop);
      let transfers = 0;
      let transfer = null;
      for (let cursor = index + 1; cursor < raw.row_labels.length; cursor += 1) {
        const label = String(raw.row_labels[cursor]);
        if (/停针 [FB]-?\d+ 移到/.test(label)) break;
        if (label.startsWith("移针  ")) {
          transfers += 1;
          transfer = label;
        }
        if (label.includes(`回到停针 ${outbound[1]}${stop}`) && label.includes("纱嘴移动")) break;
      }
      if (transfers !== 1 || !transfer) continue;
      const needles = sourceSpan(transfer);
      if (!needles) continue;
      const clearSide = needles.some((needle) => (step < 0 ? needle > park : needle < park));
      const aheadSide = needles.some((needle) => (step < 0 ? needle <= park : needle >= park));
      assert(
        !(clearSide && aheadSide),
        `${sheet} row ${index} still transfers both sides of ${outbound[1]}${park} in one row: ${transfer}`,
      );
    }
  }
  const decrease = JSON.parse(
    readFileSync(join(root, "experiments/official-decrease-readable-row-schedule/exp-knitcode.json"), "utf8"),
  );
  const decreaseAt = decrease.row_labels.findIndex((label) => label.startsWith("第3环 前床  F0→F4（床图 row 2 /"));
  const decreaseCells = (row) => {
    const parts = [];
    row.forEach((code, col) => {
      if (code) parts.push(`${col}=${code}`);
    });
    return parts.join(",");
  };
  const decreaseBack = decrease.row_labels.findIndex((label) => label.startsWith("第3环 后床  B10→B8（床图 row 13 /"));
  assert(
    decreaseAt === 38 &&
      decrease.row_labels[39] === "移针  前床左移 6 · F3…F4（床图 row 3 / course 2 X，操作行，无方向）" &&
      decrease.row_labels[40] === "纱嘴移动  16 · 停针 F5 移到 F4（床图 row 3 / course 2 X，操作行，无方向）" &&
      decrease.row_labels[41] === "移针  前床左移 6 · F5…F11（床图 row 3 / course 2 X，操作行，无方向）" &&
      decrease.row_labels[42] === "纱嘴移动  16 · 回到停针 F5（床图 row 3 / course 2 X，操作行，无方向）" &&
      decrease.row_labels[43] === "移针  后床左移 8 · B1…B4（床图 row 4 / course 2 X，平衡，操作行，无方向）" &&
      decrease.row_labels[44] === "纱嘴移动  16 · 停针 F5 移到 F4（床图 row 4 / course 2 X，操作行，无方向）" &&
      decrease.row_labels[45] === "移针  后床左移 8 · B5…B11（床图 row 4 / course 2 X，平衡，操作行，无方向）" &&
      decrease.row_labels[46] === "纱嘴移动  16 · 回到停针 F5（床图 row 4 / course 2 X，操作行，无方向）" &&
      decreaseCells(decrease.matrix[38]) === "2=13,3=1,4=1,5=1,6=1,7=1,8=13" &&
      decreaseCells(decrease.matrix[39]) === "6=6,7=6" &&
      decreaseCells(decrease.matrix[40]) === "7=13,8=16,9=13" &&
      decreaseCells(decrease.matrix[41]) === "8=6,9=6,10=6,11=6,12=6,13=6,14=6" &&
      decreaseCells(decrease.matrix[42]) === "6=13,7=16,8=13" &&
      decreaseCells(decrease.matrix[43]) === "4=8,5=8,6=8,7=8" &&
      decreaseCells(decrease.matrix[44]) === "7=13,8=16,9=13" &&
      decreaseCells(decrease.matrix[45]) === "8=8,9=8,10=8,11=8,12=8,13=8,14=8" &&
      decreaseCells(decrease.matrix[46]) === "6=13,7=16,8=13" &&
      decrease.opening.needle0_column === 3 &&
      decrease.rules.colors_tiffany_display["16"] === "#51FFDE" &&
      decrease.row_role[40] === "feeder" &&
      decrease.row_role[42] === "feeder" &&
      decrease.row_role[44] === "feeder" &&
      decrease.row_role[46] === "feeder" &&
      decrease.row_winding[40] === "none" &&
      decrease.function_rails[40] != null &&
      decrease.function_rails[42] != null &&
      decrease.function_rails[44] != null &&
      decrease.function_rails[46] != null &&
      decreaseBack === 63 &&
      decrease.row_labels[64] === "移针  前床左移 6 · F8…F10（床图 row 14 / course 8 X，操作行，无方向）" &&
      decrease.row_role[64] === "transfer-front" &&
      decreaseCells(decrease.matrix[63]) === "10=13,11=2,12=2,13=2,14=13" &&
      decreaseCells(decrease.matrix[64]) === "11=6,12=6,13=6" &&
      decrease.row_labels[65] === "纱嘴移动  16 · 停针 B7 移到 B8（床图 row 15 / course 8 X，操作行，无方向）" &&
      decreaseCells(decrease.matrix[65]) === "9=13,10=16,11=13" &&
      decrease.row_labels[66] === "移针  后床左移 8 · B1…B7（床图 row 15 / course 8 X，平衡，操作行，无方向）" &&
      decreaseCells(decrease.matrix[66]) === "4=8,5=8,6=8,7=8,8=8,9=8,10=8" &&
      decrease.row_labels[67] === "纱嘴移动  16 · 回到停针 B7（床图 row 15 / course 8 X，操作行，无方向）" &&
      decreaseCells(decrease.matrix[67]) === "10=13,11=16,12=13" &&
      decrease.row_labels[68] === "移针  后床左移 8 · B8…B10（床图 row 15 / course 8 X，平衡，操作行，无方向）" &&
      decreaseCells(decrease.matrix[68]) === "11=8,12=8,13=8" &&
      decrease.row_labels[69].startsWith("第3环 后床  B7→B8（床图 row 16 /") &&
      decrease.row_role[65] === "feeder" &&
      decrease.row_role[67] === "feeder" &&
      decrease.row_role[68] === "transfer-back" &&
      decrease.function_rails[65] != null &&
      decrease.function_rails[67] != null &&
      decrease.function_rails[68] == null &&
      decrease.feeder.axis_shift === 0 &&
      !decrease.row_labels.some((label) => String(label).startsWith("纱嘴") && String(label).includes("床图 row 14 /")) &&
      decrease.row_labels.filter((label) => String(label).includes("床图 row 15 /")).length === 4 &&
      !decrease.row_labels.some(
        (label) => String(label).includes("床图 row 15 /") && /B11|B9 移到|B10 移到/.test(String(label)),
      ),
    "Decrease course 2 writes one 16 at F5, and course 8 steps back to B7 before transferring B8…B10",
  );
  const decreaseRight = decrease.row_labels.findIndex((label) =>
    label.startsWith("纱嘴移动  16 · 停针 B7 移到 B6（床图 row 20 /"),
  );
  assert(
    decreaseRight === 76 &&
      decrease.row_labels[decreaseRight] === "纱嘴移动  16 · 停针 B7 移到 B6（床图 row 20 / course 11 X，操作行，无方向）" &&
      decreaseCells(decrease.matrix[decreaseRight]) === "9=13,10=16,11=13" &&
      decrease.row_labels[decreaseRight + 1] ===
        "移针  后床右移 9 · B7…B8（床图 row 20 / course 11 X，整床横移，操作行，无方向）" &&
      decreaseCells(decrease.matrix[decreaseRight + 1]) === "10=9,11=9" &&
      decrease.row_labels[decreaseRight + 2] === "纱嘴移动  16 · 回到停针 B7（床图 row 20 / course 11 X，操作行，无方向）" &&
      decreaseCells(decrease.matrix[decreaseRight + 2]) === "8=13,9=16,10=13" &&
      decrease.row_labels[decreaseRight + 3] ===
        "移针  后床右移 9 · B0…B6（床图 row 20 / course 11 X，整床横移，操作行，无方向）" &&
      decreaseCells(decrease.matrix[decreaseRight + 3]) === "3=9,4=9,5=9,6=9,7=9,8=9,9=9" &&
      decrease.row_labels[decreaseRight + 4].startsWith("第3环 后床  B6→B1（床图 row 21 /") &&
      decrease.row_labels.filter((label) => String(label).includes("床图 row 20 /")).length === 4 &&
      !decrease.row_labels.some((label) => String(label).includes("床图 row 20 /") && String(label).includes("B-1")),
    "Decrease bed row 20 steps back onto B7 before transferring B0…B6",
  );
  const decreaseKnitExp = parseKnitCode(decrease);
  const railText = (row, side, pair, slot) => knitFunctionValue({ role: "function", side, pair, slot }, row).text;
  const frontKnit = decreaseKnitExp.rows[38];
  const backKnit = decreaseKnitExp.rows[63];
  assert(
    frontKnit.functionRails == null &&
      railText(frontKnit, "L", 1, "number") === "6" &&
      railText(frontKnit, "R", 1, "number") === "6" &&
      railText(frontKnit, "L", 13, "number") === "13" &&
      railText(frontKnit, "L", 13, "mark") === "81" &&
      railText(frontKnit, "R", 3, "mark") === "6" &&
      railText(frontKnit, "R", 5, "mark") === "" &&
      backKnit.functionRails == null &&
      railText(backKnit, "L", 1, "number") === "7" &&
      railText(backKnit, "L", 13, "mark") === "82" &&
      JSON.stringify(decrease.function_rails[40]) === JSON.stringify(feederRailBag(7)) &&
      JSON.stringify(decrease.function_rails[42]) === JSON.stringify(feederRailBag(6)) &&
      JSON.stringify(decrease.function_rails[65]) === JSON.stringify(feederRailBag(6)) &&
      JSON.stringify(decrease.function_rails[67]) === JSON.stringify(feederRailBag(7)) &&
      JSON.stringify(decrease.function_rails[76]) === JSON.stringify(feederRailBag(7)) &&
      JSON.stringify(decrease.function_rails[78]) === JSON.stringify(feederRailBag(6)) &&
      decrease.function_rails[40].L_body["13"] === 13 &&
      decrease.function_rails[65].L_ind["13"] === 81 &&
      decrease.function_rails[67].L_body["1"] === 7 &&
      decrease.function_rails[67].R_body["1"] === 7 &&
      decrease.function_rails[67].L_ind["13"] === 81 &&
      !decrease.row_labels.some((label) => String(label).includes("B8 移到 B9") || String(label).includes("B9 移到 B10")),
    "feeder rails copy Decrease knit row 38, and idx 67 steps left from B8 back to B7",
  );
  const unlabeledBalance = [
    ["official-fat-readable-row-schedule", 19, 8, "后床左移", 11, 10],
    ["official-fat-readable-row-schedule", 26, 8, "后床左移", 12, 11],
    ["official-dense-increase-readable-row-schedule", 26, 8, "后床左移", 19, 18],
    ["official-dense-decrease-readable-row-schedule", 92, 6, "前床左移", 17, 16],
  ];
  for (const [dir, bedRow, code, name, from, to] of unlabeledBalance) {
    const raw = JSON.parse(readFileSync(join(root, "experiments", dir, "exp-knitcode.json"), "utf8"));
    const knit = parseKnitCode(raw);
    const rows = knit.rows.filter((row) => row.bedRow === bedRow);
    const row = rows[0];
    const at = (needle) => row.cells[knit.columns.find((col) => col.needle === needle).needleIndex];
    assert(
      rows.length === 1 &&
        row.label.startsWith(`移针  ${name} ${code}`) &&
        !row.label.includes("，平衡") &&
        !row.label.includes("，整床横移") &&
        !row.label.includes("，回座") &&
        at(from) === code &&
        at(to) === 0 &&
        row.role === (code === 6 ? "transfer-front" : "transfer-back"),
      `${dir} bed row ${bedRow} keeps the unlabeled balance step as one ${code}`,
    );
  }
  assert(
    createHash("sha256").update(readFileSync(join(cylDir, "faces_ring0_knitcode.json"))).digest("hex") ===
      "47b8cf229adfe257eecc169b50a9b757f4e3b590b0730717b7e127abb19d4603",
    "official Bunny knit code changed",
  );
  assert(
    datForKnitSheet("dense-bunny-4split") == null &&
      datForKnitSheet("dense-bunny-le") == null &&
      datForKnitSheet("bunny-corridor-field-swallow") == null &&
      datForKnitSheet("bunny-exp-side-neumann-swallow") == null,
    "sheets without beds stay without a knitting-code dat",
  );
}

assertExperimentOperationTables();

function assertDenseThinOptimized() {
  const check = spawnSync(process.execPath, ["scripts/optimize-dense-thin.mjs", "--check"], { cwd: root, encoding: "utf8" });
  assert(check.status === 0, check.stderr || check.stdout || "Dense Thin stage generator is stale");
  const official = JSON.parse(
    readFileSync(join(root, "experiments/official-dense-thin-readable-row-schedule/exp-knitcode.json"), "utf8"),
  );
  const legacy = JSON.parse(readFileSync(join(root, "experiments/dense-thin-optimized/exp-knitcode.json"), "utf8"));
  const stages = {
    v1: JSON.parse(readFileSync(join(root, "experiments/dense-thin-v1/exp-knitcode.json"), "utf8")),
    v2: JSON.parse(readFileSync(join(root, "experiments/dense-thin-v2/exp-knitcode.json"), "utf8")),
    v3: JSON.parse(readFileSync(join(root, "experiments/dense-thin-v3/exp-knitcode.json"), "utf8")),
  };
  const report = JSON.parse(readFileSync(join(root, "experiments/dense-thin-v3/validation-report.json"), "utf8"));
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  assert(official.n_rows === 712 && legacy.n_rows === 629, "official Dense Thin and the legacy 629-row table drifted");
  assert(stages.v1.n_rows === 617 && stages.v2.n_rows === 568 && stages.v3.n_rows === 618, "Dense Thin stage row counts drifted");
  assert(report.official_n_rows === 712 && report.v1_n_rows === 617 && report.v2_n_rows === 568 && report.v3_n_rows === 618, "stage report row counts drifted");
  assert(canonicalSheetId("dense-thin-cylinder") === "dense-thin-cylinder", "official Dense Thin stays the official sheet");
  assert(canonicalSheetId("dense-thin-optimized") === "dense-thin-optimized", "legacy optimized id is not promoted over the official sheet");
  assert(canonicalSheetId("dense-thin-v3") === "dense-thin-v3", "3.0 is not promoted over the official sheet");
  assert(!page.includes('id="load-dense-thin-optimized"'), "Open menu does not list a separate optimized sheet");
  assert(!page.includes('id="load-dense-thin-v1"') && !page.includes('id="load-dense-thin-v3"'), "Open menu does not list stage sheets");
  assert(!page.includes("优化编织码"), "the single optimized button is gone");
  assert(!app.includes("loadDenseThinOptimized"), "optimized knitcode is not a separate sheet loader");
  assert(
    app.includes('if (pendingKnitVariant) setSheetQuery("dense-thin-cylinder")') &&
      app.includes('if (key === LEGACY_DENSE_THIN_OPTIMIZED) return "v3"'),
    "legacy ?sheet=dense-thin-optimized opens the official sheet on 3.0",
  );
  const modeGroup = page.slice(page.indexOf('<div class="map-mode"'), page.indexOf("</div>", page.indexOf('<div class="map-mode"')));
  const knitAt = modeGroup.indexOf('id="map-mode-knit"');
  const v1At = modeGroup.indexOf('id="knit-variant-v1"');
  const v2At = modeGroup.indexOf('id="knit-variant-v2"');
  const v3At = modeGroup.indexOf('id="knit-variant-v3"');
  assert(knitAt >= 0 && v1At > knitAt && v2At > v1At && v3At > v2At, "1.0 2.0 3.0 sit after 编织码");
  assert(modeGroup.lastIndexOf("<button") < v3At && modeGroup.indexOf("<button", v3At) < 0, "3.0 is the last button in the mode group");
  assert(
    /id="knit-variant-v1"[^>]*\shidden\b/.test(modeGroup) &&
      /id="knit-variant-v2"[^>]*\shidden\b/.test(modeGroup) &&
      /id="knit-variant-v3"[^>]*\shidden\b/.test(modeGroup),
    "stage switches start hidden until official Dense Thin is open",
  );
  assert(modeGroup.includes(">1.0</button>") && modeGroup.includes(">2.0</button>") && modeGroup.includes(">3.0</button>"), "stage buttons are labelled 1.0 2.0 3.0");
  const showFn = app.slice(app.indexOf("async function showOutput"), app.indexOf("async function openEntries"));
  assert(showFn.includes('knitVariant = "official"') && showFn.includes('mapMode = "readable"'), "opening a sheet shows the growth chart, not a stage");
  const loadFn = app.slice(app.indexOf("async function loadDenseThinCylinder"), app.indexOf("async function loadDenseFatCylinder"));
  assert(
    loadFn.includes('manifest: "dense-thin-cylinder.json"') && !loadFn.includes("setSheetQuery"),
    "official Dense Thin still loads the official sheet",
  );
  const switchFn = app.slice(app.indexOf("async function setKnitVariant"), app.indexOf("function paintMapChrome"));
  assert(
    switchFn.includes('knitVariant = "official"') &&
      switchFn.includes("knitVariant = want") &&
      !switchFn.includes("setSheetQuery") &&
      !switchFn.includes("openEntries") &&
      !switchFn.includes("openPublishedSample") &&
      !switchFn.includes("scene.knitCode =") &&
      !switchFn.includes("readableMap ="),
    "switching knitcode stays on the official sheet and does not reload the bed",
  );
  assert(
    app.includes("datForKnitView(sheetQuery(), preparedKnitVariant())"),
    "the download follows the knitcode on screen",
  );
  const officialDat = datForKnitSheet("dense-thin-cylinder");
  const datV1 = datForKnitSheet("dense-thin-v1");
  const datV2 = datForKnitSheet("dense-thin-v2");
  const datV3 = datForKnitSheet("dense-thin-v3");
  assert(datForKnitSheet("dense-thin-optimized") == null, "the legacy 629-row file is not the download for a sheet");
  assert(existsSync(join(root, "public/knitcode-dat/dense-thin-optimized.dat")), "the legacy 629-row dat stays on disk");
  assert(
    datV1?.filename === "dense-thin-v1.dat" &&
      datV2?.filename === "dense-thin-v2.dat" &&
      datV3?.filename === "dense-thin-v3.dat" &&
      existsSync(join(root, "public", datV1.path)) &&
      existsSync(join(root, "public", datV2.path)) &&
      existsSync(join(root, "public", datV3.path)),
    "stage dats are downloadable",
  );
  assert(
    officialDat?.filename === "dense-thin-cylinder.dat" &&
      officialDat.source.endsWith("official-dense-thin-readable-row-schedule/exp-knitcode.json"),
    "official Dense Thin dat source stayed",
  );
  assert(datForKnitView("dense-thin-cylinder") === officialDat, "the default view downloads the official dat");
  assert(datForKnitView("dense-thin-cylinder", "official") === officialDat, "official view keeps the official dat");
  assert(datForKnitView("dense-thin", "official") === officialDat, "the dense-thin alias keeps the official dat");
  assert(datForKnitView("dense-thin-cylinder", "v1") === datV1, "1.0 downloads dense-thin-v1.dat");
  assert(datForKnitView("dense-thin-cylinder", "v2") === datV2, "2.0 downloads dense-thin-v2.dat");
  assert(
    datForKnitView("dense-thin-cylinder", "v3") === datV3 && datForKnitView("dense-thin", "optimized") === datV3,
    "3.0 and the legacy optimized name download dense-thin-v3.dat",
  );
  assert(datForKnitSheet("dense-thin-cylinder") === officialDat, "reading a stage does not retarget the official dat");
  assert(
    datForKnitView("faces-ring0", "v3") === datForKnitSheet("faces-ring0"),
    "a stage variant does not retarget any other sheet",
  );
  const sameRows = (left, right) => left.length === right.length && left.every((row, index) => row.join(",") === right[index].join(","));
  const knits = (doc, from, to) => {
    const rows = [];
    for (let index = from; index < to; index += 1) {
      if (doc.matrix[index].some((code) => code === 1 || code === 2 || code === 11 || code === 12)) rows.push(index);
    }
    return rows;
  };
  const officialEnd = official.n_rows - official.n_ending_rows;
  const officialKnits = knits(official, 34, officialEnd);
  for (const [name, doc] of Object.entries(stages)) {
    assert(sameRows(official.matrix.slice(0, 34), doc.matrix.slice(0, 34)), `${name} opening differs from official`);
    const end = doc.n_rows - doc.n_ending_rows;
    assert(
      official.n_ending_rows === doc.n_ending_rows &&
        sameRows(official.matrix.slice(officialEnd), doc.matrix.slice(end)) &&
        official.row_labels.slice(officialEnd).join("\n") === doc.row_labels.slice(end).join("\n"),
      `${name} bind-off differs from official`,
    );
    const stageKnits = knits(doc, 34, end);
    assert(stageKnits.length === officialKnits.length && officialKnits.length === official.n_knit_rows, `${name} knit row count changed`);
    for (let index = 0; index < officialKnits.length; index += 1) {
      const a = officialKnits[index];
      const b = stageKnits[index];
      assert(
        official.matrix[a].join(",") === doc.matrix[b].join(",") &&
          official.row_labels[a] === doc.row_labels[b] &&
          official.row_winding[a] === doc.row_winding[b] &&
          official.bed_row[a] === doc.bed_row[b],
        `${name} knit ${b} does not match official knit ${a}`,
      );
    }
    const bodyHas16 = doc.matrix.slice(doc.n_opening_rows, end).some((row) => row.some((code) => code === 16));
    if (name === "v1" || name === "v2") assert(!bodyHas16, `${name} body still has a yarn-feeder 16`);
  }
  const gap = (course) => report.gaps.find((item) => item.opCourse === course);
  assert(gap(57).v1Rows === 21 && gap(57).v2Rows === 8 && gap(57).v3Rows === 8, "course 57 did not shrink from 21 rows to 8");
  assert(gap(67).v3Rows === 2 && gap(68).v3Rows === 5 && gap(69).v3Rows === 5 && gap(74).v3Rows === 3, "long no-knit stretches were not shortened");
  assert(gap(40).v3Rows === 9 && gap(40).legacyKeptOfficial === true && gap(40).improvedVsLegacy === false, "course 40 stays 9 after the feeder is recomputed");
  assert(gap(72).v3Rows === 8 && gap(72).legacyKeptOfficial === true && gap(72).improvedVsLegacy === false, "course 72 stays 8 after the feeder is recomputed");
  assert(gap(84).v3Rows === 9 && gap(84).legacyOptimizedRows === 10 && gap(84).improvedVsLegacy === true, "course 84 is shorter than the legacy 10-row keep");
  assert(
    legacy.optimization.gaps.some((item) => item.opCourse === 40 && item.merged === false) &&
      legacy.optimization.gaps.some((item) => item.opCourse === 84 && item.merged === false),
    "the legacy 629-row table still records that 40 and 84 were left official",
  );
  const course57 = stages.v2.row_labels.filter((label) => label.includes("course 57 合并"));
  assert(
    course57.length === 8 && course57.every((label) => label.startsWith("移针") && !label.startsWith("纱嘴")),
    "course 57 2.0 is eight rack rows and has no feeder",
  );
  const course40 = stages.v3.row_labels.filter((label) => label.includes("course 40 纱嘴"));
  assert(
    course40.length === 9 &&
      course40[0].startsWith("移针  前床左移 6 · F3…F6") &&
      course40.some((label) => label.startsWith("翻针")) &&
      course40.filter((label) => label.startsWith("翻针")).length === 1,
    "course 40 3.0 recomputes the feeder around the merged racks and leaves the flip in one row",
  );
  const feederRails = stages.v3.function_rails.filter((rails, index) => stages.v3.row_role[index] === "feeder");
  assert(
    feederRails.length === stages.v3.n_feeder_rows &&
      feederRails.every(
        (rails) =>
          rails &&
            rails.L_ind["13"] === 81 &&
            rails.L_body["13"] === 13 &&
            (rails.L_body["1"] === 6 || rails.L_body["1"] === 7) &&
            rails.L_body["1"] === rails.R_body["1"],
      ),
    "3.0 feeder rows keep L13 81, body 13, and a 6/7 direction",
  );
  const bodyEnd = stages.v3.n_rows - stages.v3.n_ending_rows;
  for (let index = stages.v3.n_opening_rows; index < bodyEnd; index += 1) {
    if (stages.v3.row_role[index] !== "feeder") continue;
    const row = stages.v3.matrix[index];
    const at = row.indexOf(16);
    assert(row.filter((code) => code === 16).length === 1, `3.0 feeder row ${index} paints more than one 16`);
    if (at > 0) assert(row[at - 1] === 13, `3.0 feeder row ${index} misses the left 13`);
    if (at + 1 < row.length) assert(row[at + 1] === 13, `3.0 feeder row ${index} misses the right 13`);
  }
}

assertDenseThinOptimized();

function assertKnitSwitchKeepsPlace() {
  const official = parseKnitCode(
    JSON.parse(readFileSync(join(root, "experiments/official-dense-thin-readable-row-schedule/exp-knitcode.json"), "utf8")),
  );
  const stages = {
    v1: parseKnitCode(JSON.parse(readFileSync(join(root, "experiments/dense-thin-v1/exp-knitcode.json"), "utf8"))),
    v2: parseKnitCode(JSON.parse(readFileSync(join(root, "experiments/dense-thin-v2/exp-knitcode.json"), "utf8"))),
    v3: parseKnitCode(JSON.parse(readFileSync(join(root, "experiments/dense-thin-v3/exp-knitcode.json"), "utf8"))),
  };
  const knitAt = official.rows.findIndex((row) => row.label.includes("course 85"));
  for (const [name, knit] of Object.entries(stages)) {
    const at = knitAlignedRowIndex(official.rows, knitAt, knit.rows);
    assert(knit.rows[at].label === official.rows[knitAt].label, `${name} keeps the course 85 knit row`);
    const back = knitAlignedRowIndex(knit.rows, at, official.rows);
    assert(back === knitAt, `${name} course 85 knit round-trips`);
  }
  const flip = official.rows.findIndex((row) => row.bedRow === 46 && row.role === "flip");
  for (const [name, knit] of Object.entries(stages)) {
    const at = knitAlignedRowIndex(official.rows, flip, knit.rows);
    assert(
      knitRowCourse(knit.rows[at]) === 40 && knitRowKind(knit.rows[at]) === "flip",
      `${name} keeps the course 40 flip`,
    );
    assert(knitAlignedRowIndex(knit.rows, at, official.rows) === flip, `${name} course 40 flip round-trips`);
  }
  const course57 = official.rows
    .map((row, index) => ({ row, index }))
    .filter((item) => knitRowCourse(item.row) === 57);
  const late = course57[course57.length - 1];
  const v2Course = stages.v2.rows
    .map((row, index) => ({ row, index }))
    .filter((item) => knitRowCourse(item.row) === 57);
  const v2Transfers = v2Course.filter((item) => knitRowKind(item.row) === "transfer");
  const lateV2 = knitAlignedRowIndex(official.rows, late.index, stages.v2.rows);
  assert(
    lateV2 === v2Transfers[0].index && lateV2 < stages.v2.rows.length - 40,
    "a transfer past the short course pins the first transfer of that course, not the bottom",
  );
  const feeder = official.rows.findIndex((row) => knitRowCourse(row) === 40 && row.role === "feeder");
  const feederV2 = knitAlignedRowIndex(official.rows, feeder, stages.v2.rows);
  const v2Course40 = stages.v2.rows.findIndex((row) => knitRowCourse(row) === 40);
  assert(feederV2 === v2Course40, "a feeder with no 2.0 counterpart pins the start of that course");
  assert(
    knitAlignedRowIndex(official.rows, 10, stages.v2.rows) === 10 &&
      stages.v2.rows[10].label === official.rows[10].label,
    "opening rows stay on the same line",
  );
  const fromEnd = 5;
  const ending = official.rows.length - 1 - fromEnd;
  const endingAt = knitAlignedRowIndex(official.rows, ending, stages.v2.rows);
  assert(
    endingAt === stages.v2.rows.length - 1 - fromEnd && stages.v2.rows[endingAt].label === official.rows[ending].label,
    "ending rows stay the same distance from the end",
  );
  const layout = knitLayoutMetrics({ scale: 1.8, phone: false, guide: true, descText: 180, columns: 90 });
  const displayIndex = 280;
  const viewHeight = 640;
  const fy = 0.35;
  const viewY = viewHeight / 2;
  const scrollTop = layout.head + displayIndex * layout.row + fy * layout.row - viewY;
  const col = layout.cols.find((item) => item.dataIndex === 12);
  const scrollLeft = col.x + 0.4 * col.w - layout.gutter;
  const anchor = knitViewportAnchor({
    scrollTop,
    scrollLeft,
    viewHeight,
    padTop: 0,
    padBottom: 12,
    layout,
    rowCount: 712,
  });
  const placed = knitAnchoredScroll({ ...anchor, layout, rowCount: 712 });
  const wide = knitLayoutMetrics({ scale: 1.8, phone: false, guide: true, descText: 260, columns: 90 });
  const placedWide = knitAnchoredScroll({ ...anchor, layout: wide, rowCount: 712 });
  const wideCol = wide.cols.find((item) => item.dataIndex === anchor.dataIndex);
  const maxTop = layout.head + 712 * layout.row + 12 - viewHeight;
  assert(
    anchor.displayIndex === displayIndex &&
      Math.abs(anchor.fx - 0.4) < 1e-9 &&
      anchor.dataIndex === 12 &&
      Math.abs(placed.scrollTop - scrollTop) < 1e-6 &&
      Math.abs(placed.scrollLeft - scrollLeft) < 1e-6 &&
      placed.scrollTop < maxTop - layout.row * 40 &&
      Math.abs(placedWide.scrollLeft + wide.gutter - (wideCol.x + anchor.fx * wideCol.w)) < 1e-6,
    "a mid-table anchor keeps its row and needle and does not sit on the bottom",
  );
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const renderFn = app.slice(app.indexOf("function renderKnitCode"), app.indexOf("function scrollKnitCellIntoView"));
  const switchFn = app.slice(app.indexOf("async function setKnitVariant"), app.indexOf("function paintMapChrome"));
  assert(
    renderFn.includes("preserveView") &&
      renderFn.includes("restoreKnitView(anchor)") &&
      renderFn.includes("pinKnitCodeScroll()") &&
      renderFn.includes("knitScale = 1") &&
      !renderFn.includes("knitCodeInitialScrollTop"),
    "rebuilding the table keeps a held view and still pins the first open",
  );
  assert(
    switchFn.includes("knitHoldView") &&
      switchFn.includes("reveal: !holdView") &&
      app.includes("knitAlignedRowIndex") &&
      app.includes("lockKnitColumnWidths") &&
      app.includes("finishKnitLive") &&
      app.includes("pinToken !== knitPinGeneration"),
    "switching knitcode holds the view and the zoom release still writes the scroll back",
  );
}

assertKnitSwitchKeepsPlace();

const PREVIOUS_OFFICIAL_DAT_SHA256 = {
  "faces-ring0.dat": "8ff98877f4e4ea86c55e2a6eef083a71de0a7e9492fc7769064564dbe8da7da5",
  "standrad-cylinder.dat": "b465cae3c14fb3912d23b45685653d3a0d1f3602738b5c0efa0674348341c322",
  "dense-standrad-cylinder.dat": "bfb226df482c142386a642ec8d1d8a0e4c3230ece2decedb09fb7977bfd1f2fa",
  "increase-cylinder.dat": "917d4eb71c53600f87e2271f668cbd0d302f91d04d5b0de219ecba57c078595e",
  "decrease-cylinder.dat": "94b2324af1b8362573355f8feec53ea20f033de9b00a899b4e6657ecfbd6a381",
  "thin-cylinder.dat": "da8efc5cb66733ea240fea263ec3375324cfe7cb027a92fa161e026130f5347c",
  "fat-cylinder.dat": "60dc877337a4b908a43b85501cee79580cec94f5cf3fde10f06405e0f0c1adbe",
  "dense-increase-cylinder.dat": "4756d03aeacbb15c1732da6ac01d384c327f7bfa297d8855aa537a52850407ad",
  "dense-decrease-cylinder.dat": "21888b8d95f5b38d3d3c18374bf87363e3b8a35bfe7763006a82054a71470e50",
  "dense-thin-cylinder.dat": "ccfc1b1bcf50381ddbf53326f907e4363d8b863387abfedde5d0e59b03a90f35",
  "dense-fat-cylinder.dat": "2e57a1106c73294058a35efc007759f009481f61c0beda9fc1d9097269758148",
};

function assertPromotedRowSchedule() {
  const shaFile = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  assert(!page.includes("实验（新时序）"), "Open menu no longer lists a 新时序 experiment");
  assert(/id="load-faces-ring0"[^>]*>Bunny<\/button>/.test(page), "Bunny stays the official menu entry");
  assert(!page.includes('id="load-bunny-corridor-field-swallow"'), "corridor swallow stays off the menu");
  assert(!page.includes('id="load-bunny-exp-side-neumann-swallow"'), "Side-Neumann swallow stays off the menu");
  assert(!page.includes('id="load-bunny-exp-side-neumann-uniform-swallow"'), "one-pass swallow stays off the menu");
  assert(!page.includes('id="load-bunny-exp-side-neumann-weighted-swallow"'), "σ-weighted swallow stays off the menu");
  assert(page.includes('id="load-dense-bunny-4split"') && page.includes('id="load-dense-bunny-le"'), "Dense Bunny sheets stay in the menu");
  const swallowLog = readFileSync(join(root, "docs/dev-log.md"), "utf8");
  for (const id of [
    "bunny-corridor-field-swallow",
    "bunny-exp-side-neumann-swallow",
    "bunny-exp-side-neumann-uniform-swallow",
    "bunny-exp-side-neumann-weighted-swallow",
  ]) {
    assert(swallowLog.includes(`?sheet=${id}`), `${id} hidden query is documented`);
    assert(swallowLog.includes(`experiments/${id}/`), `${id} archive path is documented`);
  }
  assert(app.includes("canonicalSheetId") && app.includes("loadLegacySchedule") && app.includes("applyNewSchedule"), "official sheets promote the new schedule and keep a legacy loader");
  assert(app.includes('output.knitCode = "exp-knitcode.json"') && app.includes("exp-readable-map.xls"), "official preview points at the reviewed new-schedule tables");
  assert(!app.includes("不是官方床图"), "promoted sheets do not keep the experiment bed caption");
  assert(displayKnitModel("Bunny 实验（新时序）") === "Bunny" && displayKnitModel("Standrad Cylinder 实验（新时序）") === "Standrad Cylinder", "knitting-code titles drop the experiment suffix");
  assert(PROMOTED_SCHEDULES.length === 11, "eleven official models are promoted");
  for (const spec of PROMOTED_SCHEDULES) {
    assert(canonicalSheetId(spec.expSheetId) === spec.officialId, `${spec.expSheetId} opens ${spec.officialId}`);
    assert(canonicalSheetId(spec.officialId) === spec.officialId, `${spec.officialId} stays official`);
    assert(!page.includes(`id="load-${spec.expSheetId}"`) && !page.includes(`id="load-${spec.legacyId}"`), `${spec.officialName} experiment and legacy ids stay off the menu`);
    assert(page.includes(`id="load-${spec.officialId}"`), `${spec.officialName} keeps its official menu id`);
    const arch = join(root, "public", spec.archiveDir);
    for (const rel of [spec.sampleBedXls, spec.sampleBedTxt, spec.sampleKnitcode, spec.sampleReadableMapTxt].filter(Boolean)) {
      assert(
        shaFile(join(arch, scheduleBaseName(rel))) === shaFile(join(root, rel)),
        `${spec.officialName} archive ${scheduleBaseName(rel)} matches the previous official bytes`,
      );
    }
    const officialDat = shaFile(join(root, "public/knitcode-dat", spec.datFilename));
    const expDat = shaFile(join(root, "public/knitcode-dat", spec.expDatFilename));
    assert(officialDat === expDat, `${spec.officialId} dat is the new-schedule table`);
    const legacyDat = shaFile(join(arch, spec.datFilename));
    assert(legacyDat === PREVIOUS_OFFICIAL_DAT_SHA256[spec.datFilename], `${spec.officialId} legacy dat keeps the previous official bytes`);
    const legacy = datForKnitSheet(spec.legacyId);
    assert(
      legacy?.path === `${spec.archiveDir}/${spec.datFilename}` && legacy.filename === `legacy-${spec.datFilename}`,
      `${spec.legacyId} downloads the archived knitting-code dat`,
    );
    const official = datForKnitSheet(spec.officialId);
    assert(official?.filename === spec.datFilename && official.source === spec.newKnitSource, `${spec.officialId} downloads the new-schedule dat under the official name`);
    assert(datForKnitSheet(spec.expSheetId)?.source === spec.newKnitSource, `${spec.expSheetId} dat stays the same new-schedule table`);
    const made = datForSheet(spec.officialId);
    assert(datForSheet(spec.legacyId) === made, `${spec.legacyId} keeps the unchanged manufacturing export`);
    assert(datForSheet(spec.expSheetId) == null, `${spec.expSheetId} does not gain a manufacturing export`);
  }
}

assertPromotedRowSchedule();
{
  const facesMap = parseExcelReadableMap(readFileSync(join(cylDir, "faces_ring0_step4_bed.xls")));
  assert(facesMap.sheet === "ring0" && facesMap.rows.length > 0, "faces_ring0 bed chart opens as sheet ring0");
  assert(facesMap.rows.some((row) => row.cells.some((cell) => cell.token.startsWith("F"))), "faces-ring0 chart has front-bed tokens");
  assert(facesMap.bedsHeader === "此刻活针", "faces-ring0 last column is the live-stitch count");
  assert(facesMap.rows[0].beds.startsWith("0针"), "first row starts with no seated stitches");
  const front0 = facesMap.rows[0].cells.find((cell) => cell.col === 0 && cell.token);
  assert(physicalNeedleGlyph(front0) === "F0" && front0.faceIndex === 0, "first knit cell is physical F0 and stitch face 0");
  const faceIds = new Set();
  for (const value of facesMap.faceByCell.values()) {
    for (const face of Array.isArray(value) ? value : [value]) faceIds.add(face);
  }
  assert(faceIds.has(0) && faceIds.has(46) && faceIds.has(182) && faceIds.has(292) && faceIds.has(398) && faceIds.size === 475, "the one sheet maps ring 0 through ring 4 stitch faces");
  const knitBeds = knitBedsByFace(facesMap);
  let frontBeds = 0;
  let backBeds = 0;
  let bothBeds = 0;
  for (const bed of knitBeds.values()) {
    if (bed === "F") frontBeds += 1;
    else if (bed === "B") backBeds += 1;
    else if (bed === "FB") bothBeds += 1;
  }
  assert(knitBeds.size === 475 && knitBeds.get(0) === "F" && frontBeds === 254 && backBeds === 219 && bothBeds === 2, "each face takes the bed of its knit course");
  assert(knitBeds.get(385) === "FB" && knitBeds.get(465) === "FB", "fold-crossing knit spans stay on both beds");
  assert(
    KNIT_BED_RGB.F.map((c) => Math.round(c * 255)).join(",") === "255,176,32",
    "front bed draws amber rgb(255,176,32)",
  );
  assert(
    KNIT_BED_RGB.B.map((c) => Math.round(c * 255)).join(",") === "56,156,255",
    "back bed draws blue rgb(56,156,255)",
  );
  const bind = parseStitchMapBind(readFileSync(join(cylDir, "stitch_map_bind.json"), "utf8"));
  const face0 = stitchForMapCell(0, 0, bind, null, facesMap);
  assert(face0?.index === 0, "clicking the first cell selects stitch face 0, not a step3 column");
  const term21 = highlightKeysForStitch({ index: 21 }, { map: facesMap, bind });
  assert(term21.size === 2, "the hang-1 increase term lights both of its knit cells");
  const joined = facesMap.rows.filter((row) => row.dir === "R" || row.dir === "L");
  assert(joined.length === 89, "ring 4 adds thirteen courses on the same sheet, so the knit rows are 89");
  assert(joined[0].cells.some((cell) => cell.bed === "F" && cell.phys === 0), "the sheet still starts at F0");
  assert(joined[5].cells.some((cell) => cell.bed === "F" && cell.phys === 0), "ring 1 continues at F0 on the same sheet");
  const marked = (row) => (row?.cells || []).filter((cell) => cell.token);
  const frontDec = joined.find((row) => row.cells.some((cell) => cell.token === "F-R1"));
  const frontKnit = marked(frontDec);
  const frontDecAt = facesMap.rows.indexOf(frontDec);
  const frontDecCell = frontKnit.find((cell) => cell.token === "F-R1");
  const frontShift = marked(facesMap.rows[frontDecAt + 1]);
  const frontDot = frontKnit[frontKnit.indexOf(frontDecCell) + 1];
  assert(
    frontKnit.map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ") ===
      "F·@F0 F·@F1 F·@F2 F·@F3 F·@F4 F-R1@F5 F·@F6" &&
      frontDecCell?.fill === "rgb(255,153,204)" &&
      frontDot?.token === "F·" &&
      frontDot?.fill === "rgb(255,153,204)" &&
      !frontKnit.some((cell) => cell.bed === "B"),
    "row 7R knits F0…F4, then F-R1 at F5 and F· at F6, and stops on that last decrease cell",
  );
  assert(
    facesMap.rows[frontDecAt + 1]?.dir === "X" &&
      frontShift.map((cell) => `${cell.token}/${cell.phys}`).join(",") ===
        [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((phys) => `F←/${phys}`).join(","),
    "the transfer after row 7R starts at F6, the last decrease cell, not at F7 or the far-end pair",
  );
  const frontCont = marked(facesMap.rows[frontDecAt + 4]);
  assert(facesMap.rows[frontDecAt + 2]?.dir === "Flip" && marked(facesMap.rows[frontDecAt + 2]).map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ") === "⬇@B18", "balance flips B18→F18 immediately after the decrease transfer");
  assert(facesMap.rows[frontDecAt + 3]?.dir === "X", "the back rack follows that flip, before the remaining knit");
  assert(
    facesMap.rows[frontDecAt + 4]?.dir === "R" &&
      facesMap.rows[frontDecAt + 4].beds.includes("后18[1…18]") &&
      frontCont.map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ") ===
        "F·@F6 F·@F7 F·@F8 F·@F9 F·@F10 F·@F11 F·@F12 F·@F13 FvR@F14",
    "the remaining knit is the next course, on the post-balance window",
  );
  const frontNext = marked(joined[joined.indexOf(frontDec) + 2]);
  assert(
    frontNext.some((cell) => cell.token === "F^R" && cell.phys === 14) &&
      !frontNext.some((cell) => cell.bed === "B" && cell.phys === 0) &&
      joined[joined.indexOf(frontDec) + 2].beds.includes("后18[1…18]"),
    "the next course starts at F14 after balance leaves that end needle",
  );
  const backDec = joined.find((row) => row.cells.some((cell) => cell.token === "B-L1"));
  const backKnit = marked(backDec);
  const backDecCell = backKnit.find((cell) => cell.token === "B-L1");
  const backDot = backKnit[backKnit.indexOf(backDecCell) + 1];
  const backAt = facesMap.rows.indexOf(backDec);
  const backShift = marked(facesMap.rows[backAt + 1]);
  assert(
    backDecCell?.token === "B-L1" &&
      backDecCell?.phys === 17 &&
      backDecCell?.fill === "rgb(255,153,204)" &&
      backDot?.token === "B·" &&
      backDot?.phys === 16 &&
      backDot?.fill === "rgb(255,153,204)" &&
      backKnit.at(-1) === backDot &&
      !backKnit.some((cell) => cell.token === "BvR"),
    "the back decrease is L, knits through B-L1 at B17 and B· at B16, and stops on that last decrease cell",
  );
  assert(
    facesMap.rows[backAt + 1]?.dir === "X" &&
      backShift.every((cell) => cell.token === "B→") &&
      backShift.map((cell) => cell.phys).join(",") === [16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].join(","),
    "the back decrease transfers starting at B16, the last decrease cell, through B0",
  );
  const backCont = marked(facesMap.rows[backAt + 2]);
  assert(
    facesMap.rows[backAt + 2]?.dir === "R" &&
      backCont.map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ") === "BvR@B16",
    "the back continuation is the remaining BvR at B16 after the transfer",
  );
  const backNext = marked(joined[joined.indexOf(backDec) + 2]);
  assert(backNext.some((cell) => cell.token === "B^R" && cell.phys === 16), "the next fold-return starts on that end stitch at B16");
  const ring0Inc = facesMap.rows.find((row) => row.cells.some((cell) => cell.token === "B+R1"));
  const ring0IncAt = facesMap.rows.indexOf(ring0Inc);
  const ring0IncCells = marked(ring0Inc);
  assert(
    facesMap.rows[ring0IncAt - 1]?.dir === "X+" &&
      facesMap.rows[ring0IncAt + 1]?.dir === "X" &&
      ring0IncCells.some((cell) => cell.token === "B+R1" && cell.phys === 17) &&
      ring0IncCells.some((cell) => cell.token === "B^R" && cell.phys === 18) &&
      ring0IncCells.some((cell) => cell.token === "BvL" && cell.phys === 19),
    "row 2L reverses, so it is a fold-return and starts on the previous end needle B17",
  );
  const ring0Return = marked(facesMap.rows[ring0IncAt + 2]);
  assert(
    facesMap.rows[ring0IncAt + 2]?.dir === "R" && ring0Return[0]?.token === "B^L" && ring0Return[0]?.phys === 18,
    "the next row also reverses, so the fold-return after the ring-0 rack starts on the shifted end stitch at B18",
  );
  const ring1Inc = facesMap.rows.find((row) => row.cells.some((cell) => cell.token === "F+R1"));
  const ring1IncAt = facesMap.rows.indexOf(ring1Inc);
  assert(
    facesMap.rows[ring1IncAt + 1]?.dir === "Flip" &&
      marked(facesMap.rows[ring1IncAt + 1]).some((cell) => cell.token === "⬆" && cell.bed === "F" && cell.phys === 19) &&
      facesMap.rows[ring1IncAt + 2]?.dir === "X" &&
      marked(ring1Inc).some((cell) => cell.token === "B^L" && cell.phys === 4) &&
      marked(ring1Inc).some((cell) => cell.token === "F+R1"),
    "course 7 knits the increase from B4, then flips and racks",
  );
  const course7Cells = marked(ring1Inc);
  const course7F17 = course7Cells.find((cell) => cell.token === "F·" && cell.bed === "F" && cell.phys === 17);
  const course7F18 = course7Cells.find((cell) => cell.token === "F·" && cell.bed === "F" && cell.phys === 18);
  const course7Turn = course7Cells.find((cell) => cell.token === "FvR" && cell.bed === "F" && cell.phys === 19);
  assert(
    course7F17?.faceIndex != null &&
      course7F18?.faceIndex === course7F17.faceIndex + 1 &&
      course7Turn?.faceIndex === course7F18.faceIndex + 1 &&
      course7Turn.col === 19 &&
      course7Cells.filter((cell) => cell.bed === "F" && cell.phys === 19).length === 1 &&
      !course7Cells.some((cell) => cell.bed === "B" && cell.phys === 18),
    "course 7 draws the turn stitchmesh on F19 and does not draw B18",
  );
  const course8 = marked(facesMap.rows[ring1IncAt + 3]);
  assert(
    facesMap.rows[ring1IncAt + 3]?.dir === "L" &&
      course8.map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ") === "FvL@F16 F·@F17 F·@F18 B^R@B18" &&
      course8.some((cell) => cell.token === "B^R" && cell.phys === 18) &&
      !course8.some((cell) => cell.phys === 17 && cell.bed === "B"),
    "row 17L starts on the balanced end stitch B18",
  );
  const face51 = highlightKeysForStitch({ index: 51 }, { map: facesMap, bind });
  const face123 = highlightKeysForStitch({ index: 123 }, { map: facesMap, bind });
  assert(face51.size === 2 && face123.size === 2, "each hang-1 decrease lights both span cells");
  const ring2 = joined[24];
  const ring2Cells = marked(ring2);
  assert(
    ring2.dir === "R" &&
      ring2Cells[0]?.token === "F·" &&
      ring2Cells[0]?.phys === 0 &&
      ring2Cells[0]?.faceIndex === 182 &&
      joined[23].dir === "R",
    "ring 2 keeps the bed and starts one needle further, at F0, because the direction did not reverse",
  );
  const face253 = highlightKeysForStitch({ index: 253 }, { map: facesMap, bind });
  assert(face253.size === 2, "ring 2's hang-1 increase lights both of its knit cells");
  for (const face of [266, 279, 282, 284]) {
    const keys = highlightKeysForStitch({ index: face }, { map: facesMap, bind });
    assert(keys.size === 2, `ring 2 decrease face ${face} lights both span cells`);
  }
  const ring3 = joined[41];
  const ring3Cells = marked(ring3);
  assert(
    ring3.dir === "R" &&
      ring3Cells[0]?.token === "F·" &&
      ring3Cells[0]?.phys === 0 &&
      ring3Cells[0]?.faceIndex === 292 &&
      joined[40].dir === "R",
    "ring 3 keeps the bed and starts one needle further, at F0, because the direction did not reverse",
  );
  const face328 = highlightKeysForStitch({ index: 328 }, { map: facesMap, bind });
  assert(face328.size === 2, "ring 3's hang-1 turn decrease lights both of its knit cells");
  const face374 = highlightKeysForStitch({ index: 374 }, { map: facesMap, bind });
  assert(face374.size === 3, "ring 3's hang-2 increase lights all three of its knit cells");
  for (const face of [385, 386]) {
    const keys = highlightKeysForStitch({ index: face }, { map: facesMap, bind });
    assert(keys.size === 3, `ring 3 hang-2 decrease face ${face} lights all three span cells`);
  }
  const ring4 = joined[68];
  const ring4Cells = marked(ring4);
  assert(
    ring4.dir === "R" &&
      ring4Cells[0]?.token === "F·" &&
      ring4Cells[0]?.phys === 0 &&
      ring4Cells[0]?.faceIndex === 398 &&
      joined[67].dir === "R",
    "ring 4 keeps the bed and starts one needle further, at F0, because the direction did not reverse",
  );
  for (const face of [418, 456, 461, 473]) {
    const keys = highlightKeysForStitch({ index: face }, { map: facesMap, bind });
    assert(keys.size === 2, `ring 4 decrease face ${face} lights both span cells`);
  }
}

const fromDiscovery = projectFromDiscovery(index);
if (fromDiscovery.outputs.length !== 1) {
  throw new Error(`discovery should keep cut body only, got ${fromDiscovery.outputs.length}`);
}
if (!fromDiscovery.outputs[0].overlayFile) throw new Error("discovery should attach stitches");
if (!fromDiscovery.outputs[0].colsResampleFile) throw new Error("discovery should attach cols_resample field");
if (!fromDiscovery.outputs[0].colsResampleXlsFile) throw new Error("discovery should attach cols_resample xls");
if (fromDiscovery.outputs[0].colsResampleJsonFile) throw new Error("discovery should not require a cols_resample sidecar");
if (!fromDiscovery.outputs[0].firstRowsFile) throw new Error("discovery should attach first_rows xls");
if (!fromDiscovery.outputs[0].facesRingLayoutFile) throw new Error("discovery should attach faces_ring_layout.json");
if (!fromDiscovery.outputs[0].stitchMapBindFile) throw new Error("discovery should attach stitch_map_bind.json");
assert(
  !fromDiscovery.outputs[0].readableMapFile && !fromDiscovery.outputs[0].readableMapTxtFile,
  "sample manifest refs no longer carry the iter-0 readable_map",
);
assert(readableMapRank("iteration_0_cut_readable_map_step4_ring0.xls") > readableMapRank("iteration_0_cut_readable_map_step3_xfer.xls"), "ring0 outranks step3");
assert(readableMapRank("iteration_0_cut_readable_map_step3_xfer.xls") > readableMapRank("iteration_0_cut_readable_map_step4_beds.xls"), "step3 outranks the full step4 beds source");
{
  const diskEntries = readdirSync(cylDir)
    .map((name) => ({ name, path: `cylinder/${name}` }))
    .filter((e) => /\.(xls|xlsx|obj|json|txt)$/i.test(e.name));
  const onDisk = projectFromDiscovery(indexFiles(diskEntries));
  assert(onDisk.outputs.length === 1, "folder discovery still opens the cut body only");
  assert(
    /iteration_0_cut_KnittingStitches\.obj$/i.test(onDisk.outputs[0].stitchFile?.name || ""),
    "folder discovery keeps the iteration 0 stitchmesh",
  );
  assert(/step4_ring0\.xls$/i.test(onDisk.outputs[0].readableMapFile?.name || ""), "folder discovery prefers step4-ring0 when beds and step3 are also present");
  assert(!onDisk.outputs[0].knitCodeFile, "folder discovery does not attach Standrad knitting code to Bunny");
  assert(
    !/standrad_cylinder_readable_map\.txt$/i.test(onDisk.outputs[0].readableMapTxtFile?.name || ""),
    "folder discovery does not swap in the Standrad Cylinder readable_map",
  );
  assert(
    !/standrad_cylinder_bed/i.test(onDisk.outputs[0].readableMapFile?.name || ""),
    "folder discovery does not swap in the Standrad Cylinder bed chart",
  );
  assert(
    /iteration_0_cut_cols_resample_field\.obj$/i.test(onDisk.outputs[0].colsResampleFile?.name || "") &&
      /iteration_0_cut_cols_resample\.xls$/i.test(onDisk.outputs[0].colsResampleXlsFile?.name || ""),
    "folder discovery keeps the cylinder cols_resample field and xls",
  );
  const noRing0 = projectFromDiscovery(indexFiles(diskEntries.filter((e) => !/ring0/i.test(e.name))));
  assert(/step3_xfer\.xls$/i.test(noRing0.outputs[0].readableMapFile?.name || ""), "discovery falls back to step3 xls when ring0 is missing");
}
if (!isOverlayName("iteration_0_cut_KnittingStitches.obj")) {
  throw new Error("overlay heuristic failed for KnittingStitches");
}

const stitchText = readFileSync(join(cylDir, "iteration_0_cut_KnittingStitches.obj"), "utf8");
const mapText = readFileSync(join(cylDir, "iteration_0_cut_readable_map.txt"), "utf8");
const fieldText = readFileSync(join(cylDir, "iteration_0_cut_cols_resample_field.obj"), "utf8");
const xlsBuf = readFileSync(join(cylDir, "iteration_0_cut_cols_resample.xls"));
const parsed = parseColoredObj(stitchText);
if (parsed.faces.length !== 462) throw new Error(`expected 462 stitch faces, got ${parsed.faces.length}`);
if (parsed.verts.length !== 1760) throw new Error(`expected 1760 stitch verts, got ${parsed.verts.length}`);

const map = parseReadableMap(mapText);
if (map.rows.length !== 65) throw new Error(`expected 65 readable rows, got ${map.rows.length}`);
if (map.rowMax !== 64) throw new Error(`expected rowMax 64, got ${map.rowMax}`);
if (map.cells.length < 475) throw new Error(`expected at least 475 map cells, got ${map.cells.length}`);
if (map.rows[0].tokens.length !== 21) throw new Error("row000 should list 21 needle tokens");
const mapHeader = parseReadableMapHeader(mapText);
assert(mapHeader?.rows === 65 && mapHeader?.cells === 479, "header is 65 machine rows / 479 cells");
assert(mapHeader.circle === 21 && mapHeader.front === 11 && mapHeader.back === 10, "header keeps first_row circle split");
assert(map.header?.cells === 479 && map.header?.circle === 21, "parseReadableMap keeps the txt header");
assert(map.colMin === -4 && map.colMax === 36, "needle columns come from col[start..end], including negatives");
const xfers = parseReadableMapXfers(mapText);
assert(xfers.length > 0 && xfers[0].moves[0].raw.includes("@"), "xfer lines are parsed from the same txt, not invented");
assert(map.xfers.length === xfers.length, "parseReadableMap keeps xfer arrows");
const grid = buildReadableMapGrid(map);
assert(grid.nRows === 65 && grid.nCols === 41, "2D grid is 65 machine rows × needles -4..36");
assert(grid.grid[0][4].token === "·" && grid.grid[0][4].col === 0, "row000 col0 is a knit token from the txt");
assert(tokenKind("·") === "knit" && tokenKind("-R2") === "decrease" && tokenKind("+L2") === "increase", "token kinds follow the written glyphs");
assert(grid.nRows === map.rows.length, "do not invent extra map rows beyond rowNNN");
assert(rowDirLabel(map.rows[0].row, map.rows[0].dir) === "0 R", "txt map left label uses the same 0-based row + dir");

const bound = bindStitchesToMap(parsed.faces, map);
if (bound.stitches.length !== 462) throw new Error("bind should keep every face");
const row0 = bound.stitches.filter((s) => s.row === 0);
if (row0.length !== 21) throw new Error(`row000 should bind 21 faces, got ${row0.length}`);
if (row0.some((s) => s.col < 0 || s.col > 20)) throw new Error("row000 columns should be 0..20");
if (bound.rowMin !== 0) throw new Error("bound rowMin should be 0");
if (bound.rowMax !== 58) throw new Error(`462 faces on the frozen map stop at row 58, got ${bound.rowMax}`);
if (bound.columns.length < 20) throw new Error("expected dozens of needle columns");
if (bound.leftoverCells < 1) throw new Error("map has extra tail tokens with no faces");

const typedGrid = buildReadableMapGrid(map, bound.stitches);
const pickFace = bound.stitches[20];
assert(pickFace.row === 0 && pickFace.col === 20, "generation-order face 20 is row000 col 20");
const pickKeys = highlightKeysForStitch(pickFace, { map, grid: typedGrid });
assert(pickKeys.size === 1 && pickKeys.has("0,20"), "one stitch lights the bound row×needle cell");
assert(
  typedGrid.grid[0][20 - typedGrid.colMin].stitchIndex === 20,
  "grid stitchIndex stays generation-order face index",
);
assert(highlightKeysForStitch(null).size === 0, "empty pick has no map cells");
assert(
  highlightKeysForStitch({ index: 999 }, { map, grid: typedGrid }).size === 0,
  "unbound face index does not invent a cell",
);
{
  const multi = highlightKeysForStitch(
    { index: 7, row: 3, col: 4 },
    {
      grid: {
        grid: [
          [
            { row: 3, col: 4, stitchIndex: 7 },
            { row: 3, col: 5, stitchIndex: 7 },
          ],
        ],
      },
    },
  );
  assert(multi.has("3,4") && multi.has("3,5") && multi.size === 2, "one stitch can light every bound cell");
}
assert(
  highlightKeysFromStitches(bound.stitches.slice(0, 21)).size === 21,
  "slider highlight still uses the same row,col keys",
);
{
  const pan = panToKeepRectVisible({
    tx: 0,
    ty: 0,
    scale: 1,
    viewW: 200,
    viewH: 160,
    minX: 400,
    minY: 300,
    maxX: 422,
    maxY: 322,
    pad: 12,
  });
  assert(pan.tx < 0 && pan.ty < 0, "ensureVisible pans so an off-screen cell enters the view");
}

const excelBuf = readFileSync(join(cylDir, "iteration_0_cut_readable_map_step3_xfer.xls"));
const excelMap = parseExcelReadableMap(excelBuf);
assert(excelMap.source === "excel" && excelMap.sheet === "step3", "parse the step3 sheet, not txt");
assert(excelMap.rows.length === 121, `step3 has 121 data rows, got ${excelMap.rows.length}`);
assert(excelMap.needleCols.length === 42 && excelMap.colMin === -5 && excelMap.colMax === 36, "needles are −5…36 after live bed persists across rings");
assert(excelMap.headerLabel === "dir\\col", "corner header is dir\\col");
assert(excelMap.knitRows === 89, `mid-row decrease dump has 89 knit segments, got ${excelMap.knitRows}`);
{
  const knitOccupied = excelMap.cells.filter((c) => c.token && (c.dir === "R" || c.dir === "L")).length;
  assert(knitOccupied === 507, `decrease-span dump occupies 507 knit cells, got ${knitOccupied}`);
}
function knitOccupiedCols(row) {
  return (row?.cells || []).filter((c) => c.token || c.label).map((c) => c.col);
}
function knitStartCol(row) {
  const cols = knitOccupiedCols(row);
  if (!cols.length) return undefined;
  return row.dir === "L" ? Math.max(...cols) : Math.min(...cols);
}
function knitEndCol(row) {
  const cols = knitOccupiedCols(row);
  if (!cols.length) return undefined;
  return row.dir === "L" ? Math.min(...cols) : Math.max(...cols);
}
{
  const dirs = excelMap.rows.map((r) => r.dir);
  const hist = dirs.reduce((acc, d) => {
    acc[d] = (acc[d] || 0) + 1;
    return acc;
  }, {});
  assert(hist.R === 51 && hist.L === 38 && hist.X === 27 && hist["X+"] === 5, "row counts stay R/L plus mid-row xfer");
  assert(excelMap.rows[0].dir === "R" && excelMap.rows[1].dir === "X+" && excelMap.rows[2].dir === "L", "display starts R knit → X+ → L knit");
  assert(excelMap.rows[5].dir === "R" && excelMap.rows[6].dir === "R", "consecutive R knit segments are not merged");
  assert(excelMap.rows[5].row === 5 && excelMap.rows[6].row === 6, "each consecutive R keeps its own display_row");
  assert(excelMap.rows[5].knitRow === 4 && excelMap.rows[6].knitRow === 5, "knit identity increments per segment");
  assert(
    excelMap.rows[6].dir === "R" && excelMap.rows[7].dir === "X" && excelMap.rows[8].dir === "R",
    "decrease splits R around intercalated X",
  );
}
assert(excelMap.rows[0].cells.find((c) => c.col === 0)?.token === "·", "first R row writes · at needle 0");
assert(excelMap.rows[0].cells.find((c) => c.col === 20)?.token === "vR", "tokens stay as written, including vR");
assert(excelMap.rows[1].cells.find((c) => c.col === 0)?.token === "←1", "X+ after the opening R knit writes ←1");
assert(excelLegendKind("←1", "X+") === "transfer" && excelLegendKind("vL", "L") === "wrap", "legend kinds follow Singa tokens");
assert(excelLegendKind("F·", "R") === "plain" && excelLegendKind("B·", "R") === "plain", "F/B plain knits stay plain");
assert(excelLegendKind("⬇", "Flip") === "flip" && excelLegendKind("⬆", "Flip") === "flip", "bed flips use ⬇ and ⬆");
assert(excelLegendKind("BvR", "R") === "wrap" && excelLegendKind("B+R1", "L") === "increase", "F/B prefix still classifies wrap and increase");
assert(excelLegendKind("F←", "X+") === "transfer" && excelLegendKind("B→", "X") === "transfer" && excelLegendKind("F→2", "X") === "transfer", "1-stitch arrows and numbered multi-moves stay transfer");
{
  const wrap = excelMap.rows[0].cells.find((c) => c.col === 20);
  const plain = excelMap.rows[0].cells.find((c) => c.col === 0);
  const xfer = excelMap.rows[1].cells.find((c) => c.col === 0);
  const inc = excelMap.rows[2].cells.find((c) => c.col === 20);
  const dec = excelMap.rows.find((r) => r.cells.some((c) => c.token === "-R1"))
    .cells.find((c) => c.token === "-R1");
  const lime = excelMap.rows[2].cells.find((c) => c.col === 19);
  const empty = excelMap.rows[0].cells.find((c) => c.col === -5);
  assert(wrap.fill === "rgb(255,204,0)", `gold wrap from XF, got ${wrap.fill}`);
  assert(plain.fill === "rgb(255,255,255)", `plain · is white, got ${plain.fill}`);
  assert(xfer.fill === "rgb(204,204,255)", `ice_blue transfer from XF, got ${xfer.fill}`);
  assert(inc.fill === "rgb(204,255,204)", `green increase from XF, got ${inc.fill}`);
  assert(dec.fill === "rgb(255,153,204)", `rose decrease from XF, got ${dec.fill}`);
  assert(lime.token === "^R" && lime.fill === "rgb(153,204,0)", `lime wrap+inc from XF, got ${lime.fill}`);
  assert(empty.fill === "rgb(192,192,192)", `empty cells keep Excel grey_25, got ${empty.fill}`);
  assert(cellFill(wrap).fill === wrap.fill && cellFill(plain).fill === plain.fill, "Excel view uses XF/legend fills, not Term.Type");
  assert(rgbForIcv(51).join(",") === "255,204,0" && rgbForIcv(31).join(",") === "204,204,255", "default palette matches gold / ice_blue");
}
const excelGrid = buildReadableMapGrid(excelMap, bound.stitches);
assert(excelGrid.source === "excel" && excelGrid.nRows === 121 && excelGrid.nCols === 42, "2D Excel grid is 121×42");
assert(excelGrid.grid[0][20 - excelGrid.colMin].token === "vR", "row0 col20 is vR");
assert(excelGrid.grid[1][0 - excelGrid.colMin].token === "←1", "X+ row is a real grid row, not a drawn arrow");
assert(excelGrid.grid[0][20 - excelGrid.colMin].termColor == null, "Excel cells do not carry Term.Type colors");
assert(excelGrid.xfers.length === 0, "do not invent extra xfer arrow rows on top of X/X+");
assert(excelGrid.grid[1][0 - excelGrid.colMin].isTransfer, "X+ cells are marked transfer / not stitch");
assert(excelGrid.grid[6][4 - excelGrid.colMin].token === "·", "pre-X knit segment still ends …4,5,6");
assert(excelGrid.grid[6][5 - excelGrid.colMin].token === "-R1" && excelGrid.grid[6][5 - excelGrid.colMin].isKnit, "decrease span stays on the first R segment");
assert(excelGrid.grid[6][6 - excelGrid.colMin].token === "·", "decrease hang+1 cell stays at col 6");
assert(excelGrid.grid[7][6 - excelGrid.colMin].isTransfer, "intercalated X after the decrease span is transfer");
{
  const firstDecXCols = knitOccupiedCols(excelMap.rows[7]);
  assert(
    excelMap.rows[7].dir === "X" &&
      firstDecXCols.length === 31 &&
      Math.min(...firstDecXCols) === 6 &&
      Math.max(...firstDecXCols) === 36,
    "first mid-row decrease X moves all hanging live needles 6…36, not one cell",
  );
  const laterDecXCols = knitOccupiedCols(excelMap.rows[97]);
  assert(
    excelMap.rows[97].dir === "X" &&
      laterDecXCols.length === 17 &&
      Math.min(...laterDecXCols) === 9 &&
      Math.max(...laterDecXCols) === 25,
    "later-ring decrease X also moves prior-path live needles, not one cell",
  );
}
assert(
  excelGrid.grid[8][6 - excelGrid.colMin].token === "·" && excelGrid.grid[8][6 - excelGrid.colMin].isKnit,
  "post-X remaining knit starts at col 6 (hang=1 rightward ⇒ −1 from unshifted 7)",
);
assert(
  excelGrid.grid[8][7 - excelGrid.colMin].token === "·" && excelGrid.grid[8][8 - excelGrid.colMin].token === "·",
  "post-X remainder continues 7,8",
);
assert(knitEndCol(excelMap.rows[6]) === 6 && knitStartCol(excelMap.rows[8]) === 6, "after mid-row X, next knit starts at the hang-shifted end@6");
assert(knitEndCol(excelMap.rows[9]) === -4 && knitStartCol(excelMap.rows[11]) === -4, "same-ring later knit N+1 starts at the previous shifted end@-4");
assert(knitEndCol(excelMap.rows[96]) === 9 && knitStartCol(excelMap.rows[98]) === 9, "later ring decrease hang stays in-ring: end@9 then next start@9");

const stitchBind = parseStitchMapBind(readFileSync(join(cylDir, "stitch_map_bind.json"), "utf8"));
assert(stitchBind?.faces.length === 475, `bind lists 475 faces, got ${stitchBind?.faces.length}`);
assert(stitchBind.n_unbound_faces === 0, "desktop dump binds every face");
assert(stitchBind.n_knit_rows === 89 && stitchBind.n_xfer_rows === 32, "89 knit segments + 32 transfer display rows");
assert(stitchBind.n_display_rows === 121, "display rows match the step3 sheet");
assert(stitchBind.n_multi_cell_terms === 29, "increase + decrease terms span multiple knit cells");
{
  const ringOrigins = [
    [0, 0, 0],
    [46, 6, 0],
    [182, 28, 0],
    [292, 50, 0],
    [398, 92, 0],
  ];
  for (const [face, display_row, col] of ringOrigins) {
    const cell = stitchBind.byIndex.get(face)?.cells[0];
    assert(
      cell?.display_row === display_row && cell?.col === col,
      `faces_ring first knit face ${face} starts @ ${display_row},${col}`,
    );
  }
}
assert(stitchBind.display_rows[0].dir === "R" && stitchBind.display_rows[1].dir === "X+" && stitchBind.display_rows[2].dir === "L", "bind display_rows start R then X+ then L");
assert(
  excelMap.rows.length === stitchBind.display_rows.length &&
    excelMap.rows.every((row, i) => row.dir === stitchBind.display_rows[i].dir && stitchBind.display_rows[i].display_row === i),
  "Excel display_row indices match stitch_map_bind",
);
assert(stitchBind.byIndex.get(20)?.cells[0].display_row === 0 && stitchBind.byIndex.get(20)?.cells[0].col === 20, "face 20 is display 0 × col 20");
assert(stitchBind.byIndex.get(21)?.cells.length === 2, "face 21 is a 2-cell increase");
assert(stitchBind.byIndex.get(51)?.cells.length === 2, "face 51 is a 2-cell -R1 decrease");
applyStitchMapBind(bound.stitches, stitchBind);
assert(bound.stitches[20].path_index === 0 && bound.stitches[20].term_index === 20, "face 20 keeps desktop path/term");
assert(bound.stitches[21].mapCells.length === 2, "increase face keeps both span cells");
assert(bound.stitches[51].mapCells.length === 2, "decrease face keeps hang+1 span cells");
{
  const pickKeys = highlightKeysForStitch(bound.stitches[20], { map: excelMap, grid: excelGrid });
  assert(pickKeys.size === 1 && pickKeys.has("0,20"), "face 20 lights only its bind knit cell 0,20");
  assert(excelGrid.grid[0][20 - excelGrid.colMin].knitRow === 0, "first R row is knit identity 0");
  const xCell = excelMap.cells.find((c) => c.token === "←1");
  assert(xCell && xCell.dir === "X+" && xCell.row === 1, "←1 lives on the X+ row after the opening R knit");
  assert(!pickKeys.has(`${xCell.row},${xCell.col}`), "stitch click never lights X/X+");
  const incKeys = highlightKeysForStitch(bound.stitches[21], { map: excelMap, grid: excelGrid });
  assert(incKeys.has("2,20") && incKeys.has("2,19") && incKeys.size === 2, "increase term lights every span cell");
  const triple = highlightKeysForStitch(bound.stitches[374], { map: excelMap, grid: excelGrid });
  assert(triple.has("73,10") && triple.has("73,11") && triple.has("73,12") && triple.size === 3, "+R2 span lights 3 in-ring hang-shifted cells");
  const decKeys = highlightKeysForStitch(bound.stitches[51], { map: excelMap, grid: excelGrid });
  assert(decKeys.has("6,5") && decKeys.has("6,6") && decKeys.size === 2, "-R1 decrease span lights hang+1 cells");
  const face385 = { index: 385, mapCells: stitchBind.byIndex.get(385)?.cells || [] };
  const decTriple = highlightKeysForStitch(face385, { map: excelMap, grid: excelGrid });
  assert(
    decTriple.has("75,17") && decTriple.has("75,18") && decTriple.has("75,19") && decTriple.size === 3,
    "-R2 decrease span lights three in-ring hang-shifted knit cells",
  );
  const xferDirs = new Set(
    [...pickKeys, ...incKeys, ...triple, ...decKeys, ...decTriple].map((key) => {
      const [rs, cs] = key.split(",");
      return excelGrid.grid[Number(rs)][Number(cs) - excelGrid.colMin]?.dir;
    }),
  );
  assert([...xferDirs].every((d) => d === "R" || d === "L"), "bind highlights stay on R/L knit rows");
  assert(
    highlightKeysForStitch({ index: 20, row: 0, col: 20 }, { map: excelMap, grid: excelGrid }).size === 0,
    "Excel highlight without stitch_map_bind cells is empty",
  );
  const onlyCol = highlightKeysForStitch({ index: 999, col: 20 }, { map: excelMap, grid: excelGrid });
  assert(onlyCol.size === 0, "do not fall back to every token in a needle column");
  assert(
    highlightKeysFromStitches(bound.stitches.slice(0, 21), { map: excelMap, grid: excelGrid }).has("0,20"),
    "slider highlight uses bind cells on the Excel grid",
  );
  const sliderKeys = highlightKeysFromStitches(bound.stitches.slice(0, 22), { map: excelMap, grid: excelGrid });
  assert(sliderKeys.has("2,20") && sliderKeys.has("2,19"), "slider still lights the L knit increase on display 2");
  assert(![...sliderKeys].some((k) => k.startsWith("1,")), "slider highlight skips the intercalated X+ row");
}

{
  assert(stitchBind.byCell instanceof Map && stitchBind.byCell.get("0,20")?.face_index === 20, "bind builds reverse cell→face index on load");
  assert(bindFaceForMapCell(0, 20, stitchBind)?.face_index === 20, "bindFaceForMapCell uses display_row,col");
  const face20 = stitchForMapCell(0, 20, stitchBind, bound.stitches);
  assert(face20 === bound.stitches[20] && face20.index === 20, "knit cell 0,20 reverse-selects face 20");
  assert(stitchForMapCell(0, 20, stitchBind)?.index === 20, "bind-only reverse lookup still returns face_index");
  for (const col of [10, 11, 12]) {
    const hit = stitchForMapCell(73, col, stitchBind, bound.stitches);
    assert(hit === bound.stitches[374] && hit.index === 374, `+R2 span cell 73,${col} reverse-selects face 374`);
    const keys = highlightKeysForMapCell(73, col, { map: excelMap, grid: excelGrid, bind: stitchBind });
    assert(
      keys.has("73,10") && keys.has("73,11") && keys.has("73,12") && keys.size === 3,
      `clicking 73,${col} highlights the whole +R2 term`,
    );
  }
  for (const col of [5, 6]) {
    const hit = stitchForMapCell(6, col, stitchBind, bound.stitches);
    assert(hit === bound.stitches[51] && hit.index === 51, `-R1 span cell 6,${col} reverse-selects face 51`);
    const keys = highlightKeysForMapCell(6, col, { map: excelMap, grid: excelGrid, bind: stitchBind });
    assert(keys.has("6,5") && keys.has("6,6") && keys.size === 2, `clicking 6,${col} highlights the whole -R1 term`);
  }
  assert(stitchForMapCell(8, 6, stitchBind, bound.stitches)?.index === 52, "hang-shifted remainder starts at 8,6 (was unshifted 8,7)");
  assert(stitchForMapCell(8, 7, stitchBind, bound.stitches)?.index === 53, "next remainder cell is 8,7 (was unshifted 8,8)");
  assert(stitchForMapCell(8, 8, stitchBind, bound.stitches)?.index === 54, "post-X remainder continues 6,7,8");
  assert(knitEndCol(stitchBind.display_rows[6]) === 6 && knitStartCol(stitchBind.display_rows[8]) === 6, "bind knit chain: end@6 then after X start@6");
  assert(knitEndCol(stitchBind.display_rows[9]) === -4 && knitStartCol(stitchBind.display_rows[11]) === -4, "bind same-ring later-row chain: end@-4 then next start@-4");
  assert(stitchForMapCell(9, -4, stitchBind, bound.stitches)?.index === 79, "same-ring L knit ends on shifted col -4 (face 79)");
  assert(stitchForMapCell(11, -4, stitchBind, bound.stitches)?.index === 80, "same-ring next R knit after X+ starts on shifted col -4 (face 80)");
  assert(stitchForMapCell(96, 8, stitchBind)?.index === 418, "later-ring decrease span starts at 96,8");
  assert(stitchForMapCell(96, 9, stitchBind)?.index === 418, "later-ring decrease hang+1 lands on 96,9");
  assert(stitchForMapCell(98, 9, stitchBind)?.index === 419, "later-ring row after that X starts at 98,9");
  assert(stitchForMapCell(1, 0, stitchBind, bound.stitches) == null, "X+ transfer cell has no stitch");
  assert(stitchForMapCell(7, 6, stitchBind, bound.stitches) == null, "mid-row X transfer cell has no stitch");
  assert(stitchForMapCell(7, 36, stitchBind, bound.stitches) == null, "wide decrease X far cell still has no stitch");
  assert(stitchForMapCell(0, -4, stitchBind, bound.stitches) == null, "empty gray cell has no stitch");
  assert(stitchForMapCell(0, -5, stitchBind, bound.stitches) == null, "new leftmost empty gray cell has no stitch");
  assert(highlightKeysForMapCell(1, 0, { map: excelMap, grid: excelGrid, bind: stitchBind }).size === 0, "transfer reverse highlight is empty");
  const contentHit = hitTestContent(
    excelGrid,
    MAP_LABEL_W + (20 - excelGrid.colMin) * MAP_CELL + 2,
    MAP_HEAD_H + 2,
  );
  assert(contentHit?.row === 0 && contentHit?.col === 20, "hitTestContent maps Excel content coords to 0,20");
  assert(hitTestContent(excelGrid, 10, 10) == null, "header / dir label is not a map cell");
  assert(MAP_CLICK_SLOP === 8, "map click slop matches the 3D canvas");
  assert(MAP_LABEL_W >= 96, "label column fits 3-digit row, Flip, and a two-character purpose");
  assert(rowDirLabel(0, "R") === "0 R", "Excel first column uses 0-based display_row + dir");
  assert(rowDirLabel(7, "X") === "7 X" && rowDirLabel(8, "R") === "8 R", "mid-row X stays on its own display_row");
  assert(rowDirLabel(12, "X+") === "12 X+" && rowDirLabel(120, "X+") === "120 X+", "3-digit row + X+ still has a space");
  assert(
    rowDirLabel(excelMap.rows[0].row, excelMap.rows[0].dir) === "0 R" &&
      rowDirLabel(excelMap.rows[7].row, excelMap.rows[7].dir) === "7 X" &&
      rowDirLabel(excelMap.rows[8].row, excelMap.rows[8].dir) === "8 R",
    "sample first-column labels match bind display_row",
  );
}

const chunks = faceChunksFromFaces(parsed.faces);
assert(chunks.length === 462, `faces_ring terms should be 462 faces, got ${chunks.length}`);
assert(chunks[0].index === 0 && chunks[461].index === 461, "terms stay in generation order");

const firstRowsBuf = readFileSync(join(cylDir, "iteration_0_cut_first_rows.xls"));
const firstRows = parseFirstRows({ xls: firstRowsBuf });
assert(firstRows.nSeed === 7, `first_rows seed columns are row_0..row_6, got ${firstRows.nSeed}`);
assert(firstRows.nRings === 6, `path_generate skips seed 0 so N_rings is 6, got ${firstRows.nRings}`);
assert(firstRows.columns.length === 45, `first_rows has one sheet row per resampled col, got ${firstRows.columns.length}`);
assert(firstRows.nRings !== map.rows.length, "do not use readable_map 65 rowNNN ids as slider N");
assert(firstRows.nRings !== firstRows.nSeed, "do not use N_seed=7 as slider N; skip the seed column");

const sidecar = parseFacesRingLayout({
  term_counts: [10, 20, 30, 40, 375],
  n_faces_ring: 5,
});
assert(sidecar.nFacesRing === 5 && sidecar.termCounts[0] === 10, "sidecar term_counts slice generation order");
const sidecarFaces = Array.from({ length: 475 }, (_, index) => ({ index }));
const fromSidecar = facesRingChunksFromStitches(sidecarFaces, {
  nRings: sidecar.nFacesRing,
  termCounts: sidecar.termCounts,
});
assert(fromSidecar.map((c) => c.faces.length).join(",") === "10,20,30,40,375", "sidecar slices faces sequentially");
assert(fromSidecar[0].faces[0].index === 0 && fromSidecar[1].faces[0].index === 10, "rings stay in OBJ face order");

const evenChunks = facesRingChunksFromStitches(bound.stitches, { nRings: firstRows.nRings });
assert(evenChunks.length === 6, `row slider N is first_row rings, got ${evenChunks.length}`);
assert(evenChunks.length !== 65, "slider is not readable_map machine rows");
assert(evenChunks.length !== chunks.length, "slider is not per-term faces_ring");
assert(
  evenChunks.reduce((n, c) => n + c.faces.length, 0) === 462,
  "every stitch face belongs to exactly one first_row ring without sidecar",
);
assert(
  evenChunks.map((c) => c.faces.length).join(",") === "77,77,77,77,77,77",
  "without sidecar, 462 faces split as floor(462/6) across the six rings",
);

const windowed = sliceHalfOpen(evenChunks, 0, 1);
assert(windowed.length === 1 && windowed[0].faces.length === 77, "half-open [0,1) keeps one even-split ring");
const twoRows = sliceHalfOpen(evenChunks, 2, 4);
assert(twoRows.length === 2 && twoRows[0].ring === 2 && twoRows[1].ring === 3, "adjacent handles show two rings");
const ringFaces = stitchesInRingRange(bound.stitches, 0, 1);
assert(ringFaces.length === 77 && ringFaces.every((s) => s.ring === 0), "[0,1) shows only ring 0 terms");
assert(stitchesInRingRange(bound.stitches, 0, 6).length === 462, "even-split [0,N) keeps every face");
assert(facesRingSliderN({ rowChunks: evenChunks, faceChunks: chunks }) === 6, "bound slider N prefers first_row rings");

const layoutText = readFileSync(join(cylDir, "faces_ring_layout.json"), "utf8");
const layout = parseFacesRingLayout(layoutText);
assert(layout.nFacesRing === 6, `sidecar n_faces_ring is 6, got ${layout.nFacesRing}`);
assert(layout.termCounts.join(",") === "42,93,99,126,62,40", `sidecar n_terms, got ${layout.termCounts}`);
assert(layout.termTotal === 462, `term_total is 462, got ${layout.termTotal}`);
assert(layout.edgeColor.r === 0.15 && layout.edgeColor.g === 0.15 && layout.edgeColor.b === 0.15, "edge_color is 0.15 gray");
assert(layout.ringTypes?.length === 6 && layout.ringTypes[0].length === 42, "each ring carries Term.Type[]");
assert(layout.ringTypes[5].length === 40, "last ring types cover all 40 faces");
assert(
  termCountsForRings(462, 6, layout.termCounts).join(",") === "42,93,99,126,62,40",
  "prefix counts already sum to 462",
);

const rowChunks = facesRingChunksFromStitches(bound.stitches, {
  nRings: layout.nFacesRing,
  termCounts: layout.termCounts,
  ringTypes: layout.ringTypes,
  colors: layout.colors,
});
assert(rowChunks.length === 6, `real layout still has 6 rings, got ${rowChunks.length}`);
assert(rowChunks.map((c) => c.faces.length).join(",") === "42,93,99,126,62,40", "rings are 42+93+99+126+62+40");
assert(
  rowChunks.reduce((n, c) => n + c.faces.length, 0) === 462,
  "every KnittingStitches face belongs to a ring",
);
assert(
  rowChunks.map((c) => c.faces.length).join(",") !== "77,77,77,77,77,77",
  "real layout must not even-split 462/6",
);
assert(rowChunks[0].faces[0].index === 0, "ring 0 starts at OBJ face 0");
assert(rowChunks[1].faces[0].index === 42, "ring 1 starts after 42 terms");
assert(rowChunks[5].faces[0].index === 42 + 93 + 99 + 126 + 62, "ring 5 starts at face 422");
assert(rowChunks[5].faces.length === 40 && rowChunks[5].faces[39].index === 461, "last ring width is 40");
assert(
  rowChunks.every((c) => c.faces.every((s, i) => s.termType === layout.ringTypes[c.ring][i])),
  "every face Type is exactly rings[].types, no inference",
);

const typeHist = {};
for (const s of bound.stitches) {
  if (s.termType == null) throw new Error(`missing Term.Type on face ${s.index}`);
  typeHist[s.termType] = (typeHist[s.termType] || 0) + 1;
}
assert(bound.stitches.length === 462, "462 faces");
assert(Object.values(typeHist).reduce((a, b) => a + b, 0) === 462, "sum of types is 462");
assert(typeHist[0] === 313, `Type0=313, got ${typeHist[0]}`);
assert(typeHist[1] === 62, `Type1=62, got ${typeHist[1]}`);
assert(typeHist[2] === 55 && typeHist[3] === 22 && typeHist[4] === 3 && typeHist[5] === 6 && typeHist[6] === 1, "remaining hist matches dump");
assert(bound.stitches.filter((s) => s.termType === 0).every((s) => s.termColor.r === 0.55), "Type 0 is gray only");
assert(bound.stitches.filter((s) => s.termType === 1).every((s) => s.termColor.r === 1 && s.termColor.g === 1), "Type 1 is white only");
assert(
  bound.stitches.every((s) => !(s.termColor.r === 1 && s.termColor.g === 1 && s.termColor.b === 1) || s.termType === 1),
  "white faces are Type 1 only",
);
assert(bound.stitches.every((s) => s.ring != null), "no face is left outside a ring");

let missingFailed = false;
try {
  facesRingChunksFromStitches(bound.stitches.slice(0, 10), {
    nRings: 1,
    termCounts: [10],
    ringTypes: [[]],
    colors: layout.colors,
  });
} catch (err) {
  missingFailed = /missing Term.Type/.test(err.message);
}
assert(missingFailed, "incomplete types[] must fail, never invent a color");

const gray = colorForTermType(0, layout.colors);
const white = colorForTermType(1, layout.colors);
const black = colorForTermType(2, layout.colors);
const red = colorForTermType(3, layout.colors);
const green = colorForTermType(4, layout.colors);
const yellow = colorForTermType(5, layout.colors);
const blue = colorForTermType(6, layout.colors);
const pink = colorForTermType(7, layout.colors);
assert(gray.r === 0.55 && gray.g === 0.55 && gray.b === 0.55, "type 0 PLAIN gray");
assert(white.r === 1 && white.g === 1 && white.b === 1, "type 1 LEFT_APEX white");
assert(black.r === 0 && black.g === 0 && black.b === 0, "type 2 RIGHT_APEX black");
assert(red.r === 1 && red.g === 0 && red.b === 0, "type 3 DOWN_APEX red");
assert(green.r === 0 && green.g === 1 && green.b === 0, "type 4 UP_APEX green");
assert(yellow.r === 1 && yellow.g === 1 && yellow.b === 0, "type 5 RIGHT_DOWN yellow");
assert(blue.r === 0 && blue.g === 0 && blue.b === 1, "type 6 RIGHT_UP blue");
assert(pink.r === 1 && pink.g === 0.35 && pink.b === 0.8, "type 7 LEFT_DOWN pink");
assert(colorForTermType(8).g === 0.35 && colorForTermType(9).g === 0.35, "types 8/9 pink");
assert(colorForTermType(null) == null && colorForTermType(99) == null, "missing/unknown Type is not invented");

assert(rowChunks[0].faces[22].termType === 2 && rowChunks[0].faces[22].termColor.r === 0, "ring0 term 22 is black apex");
assert(rowChunks[2].faces[9].termType === 6 && rowChunks[2].faces[9].termColor.b === 1, "ring2 term 9 is blue");
assert(rowChunks[0].faces[25].termType === 1 && rowChunks[0].faces[25].termColor.r === 1, "ring0 term 25 is white apex");
assert(
  rowChunks.every((c) => c.faces.every((s) => s.termColor && Number.isFinite(s.termColor.r))),
  "every typed term has a Term.Type color",
);

assert(activeRingIndex(0, 5) === 4, "full [0,5) active ring is the last / max ring");
assert(activeRingIndex(1, 5) === 4, "second slider 1-5 active ring is 4");
assert(activeRingIndex(0, 1) === 0, "single first ring is active");
assert(activeRingIndex(2, 2) == null, "empty range disables the term slider");

const fullTyped = stitchesVisibleForSliders(bound.stitches, 0, 6, 0, 40);
assert(fullTyped.length === 462, `full rings + full last-ring terms show 462, got ${fullTyped.length}`);
assert(fullTyped.filter((s) => s.ring === 5).length === 40, "default last ring shows all 40 terms");
assert(
  fullTyped.filter((s) => s.ring === 5 && s.index >= 458).every((s) => s.termType === layout.ringTypes[5][s.termInRing]),
  "last-ring tail Types come from sidecar types[], not verts",
);

const lastOne = stitchesVisibleForSliders(bound.stitches, 0, 6, 0, 1);
assert(lastOne.length === 42 + 93 + 99 + 126 + 62 + 1, "earlier rings stay full; only max ring is term-filtered");
assert(lastOne.filter((s) => s.ring === 5).length === 1, "third slider [0,1) keeps one term in the max ring");
assert(lastOne.filter((s) => s.ring < 5).every((s) => s.termInRing != null), "rings [0,5) keep every term");

const clipped = stitchesVisibleForSliders(bound.stitches, 1, 6, 10, 20);
assert(clipped.filter((s) => s.ring === 0).length === 0, "rings < r0 are hidden");
assert(clipped.filter((s) => s.ring === 1).length === 93, "ring 1 in [r0, r1-1) is fully visible");
assert(clipped.filter((s) => s.ring === 2).length === 99, "ring 2 fully visible");
assert(clipped.filter((s) => s.ring === 3).length === 126, "ring 3 fully visible");
assert(clipped.filter((s) => s.ring === 4).length === 62, "ring 4 fully visible");
assert(clipped.filter((s) => s.ring === 5).length === 10, "active ring 5 uses term [10,20)");
assert(clipped.every((s) => s.ring < 6), "rings >= r1 stay hidden");

assert(stitchesVisibleForSliders(bound.stitches, 0, 1, 5, 8).length === 3, "single-ring term window");
assert(stitchesVisibleForSliders(bound.stitches, 2, 2, 0, 10).length === 0, "empty second range hides everything");
assert(stitchesInRingRange(bound.stitches, 0, 6).length === 462, "ring range helper covers every face");

assert(termTypeShortLabel(0) === "平针 PLAIN", "Type 0 is the documented PLAIN / 平针 name");
assert(termTypeShortLabel(1) === "白" && termTypeShortLabel(6) === "蓝", "other Types use palette colour names only");
assert(termTypeShortLabel(null) === "" && termTypeShortLabel(99) === "", "unknown Type is not invented");
assert(!termTypeShortLabel(0).includes("左向"), "do not invent undocumented Type names");

const pick0 = bound.stitches.find((s) => s.termType === 0 && s.col != null);
const pick6 = bound.stitches.find((s) => s.termType === 6);
assert(pick0 && pick6, "sample has a gray PLAIN face and a blue Type 6 face");
assert(formatStitchPick(null) === "", "empty pick is an empty readout");
assert(formatStitchPick(pick0).includes(`列 col ${pick0.col}`), "readout keeps the map needle column");
assert(formatStitchPick(pick0).includes(`ring ${pick0.ring}`), "readout keeps face-ring index");
assert(formatStitchPick(pick0).includes(`term ${pick0.termInRing}`), "readout keeps termInRing");
assert(formatStitchPick(pick0).includes(`face ${pick0.index}`), "readout keeps global face index");
assert(formatStitchPick(pick0).includes("Type 0") && formatStitchPick(pick0).includes("平针"), "Type 0 readout says 平针");
assert(formatStitchPick(pick6).includes("Type 6") && formatStitchPick(pick6).includes("蓝"), "Type 6 readout uses 蓝");
{
  const parts = formatStitchPickParts(pick0);
  const expected = {
    title: `列 col ${pick0.col}`,
    detail: `ring ${pick0.ring} · term ${pick0.termInRing} · face ${pick0.index} · Type 0 平针 PLAIN`,
  };
  if (JSON.stringify(parts) !== JSON.stringify(expected)) {
    throw new Error(`chip splits column vs ring/term/type: ${JSON.stringify(parts)}`);
  }
}

const workbook = parseXlsWorkbook(xlsBuf);
const xlsColIds = uniqueColIdsFromXls(workbook);
const xlsRows = xlsScaleMatrixRowCount(workbook);
assert(xlsRows === 45, `scale_matrix should have 45 column rows, got ${xlsRows}`);
assert(xlsColIds.length === 45, `points_detail col ids should be 0..44, got ${xlsColIds.length}`);
assert(xlsColIds[0] === 0 && xlsColIds[44] === 44, "col ids stay contiguous 0..44");

const fieldCols = parseColsResampleField(fieldText);
assert(fieldCols.length === 45, `field.obj sequential chains should be 45, got ${fieldCols.length}`);

const columns = parseColsResample({ xls: xlsBuf, fieldText });
assert(columns.length === 45, `cylinder cols_resample should be 45, got ${columns.length}`);
assert(columns[0].col === 0 && columns[0].type === "FULL", "idx 0 is the first xls column");
assert(columns[44].col === 44, "idx 44 is the last xls column");
assert(columns[0].points.length === 11, "col 0 keeps its 11 export samples");
assert(
  columns.every((c, i) => c.points.length === fieldCols[i].points.length),
  "xls point counts must match field.obj chains 1:1",
);
assert(
  columns.reduce((n, c) => n + c.points.length, 0) === 445,
  "points_detail + field.obj both hold 445 samples",
);
const visCols = sliceHalfOpen(columns, 0, 1);
assert(visCols.length === 1 && visCols[0].col === 0, "cols_resample [0,1) keeps one column");
assert(sliceHalfOpen(columns, 0, 45).length === 45, "default [0,N) keeps every export column");

const fromFieldOnly = parseColsResample({ fieldText });
assert(fromFieldOnly.length === 45, `field-only sequential parse should be 45, got ${fromFieldOnly.length}`);

const fromSheet0 = parseColsResample({
  workbook: { sheets: workbook.sheets.filter((s) => s.name !== "points_detail") },
  fieldText,
});
assert(fromSheet0.length === 45, `scale_matrix fallback should be 45, got ${fromSheet0.length}`);
assert(fromSheet0[0].type === "FULL" && fromSheet0[0].points.length === 11, "scale_matrix keeps FULL col 0");

const toyField = [
  "v 0 0 0 1 0 0",
  "v 1 0 0 1 0 0",
  "l 1 2",
  "v 2 0 0 0 1 0",
  "v 3 0 0 0 0 1",
  "v 4 0 0 0 0 1",
  "l 4 5",
].join("\n");
const toyCols = parseColsResampleField(toyField);
assert(toyCols.length === 3, `single-vert columns stay their own chain, got ${toyCols.length}`);
assert(
  toyCols.map((c) => c.points.length).join(",") === "2,1,2",
  "desktop sequential chains do not invent merges",
);

assert.deepEqual = (a, b, msg) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg || `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
};

assert.deepEqual(normalizeHalfOpenSlider([0, 42], 42), [0, 42], "full cols range");
assert.deepEqual(normalizeHalfOpenSlider([5, 5], 42), [5, 6], "end >= start+1");
assert.deepEqual(normalizeHalfOpenSlider([8, 3], 42), [3, 8], "swap if reversed");
assert.deepEqual(normalizeHalfOpenSlider([42, 42], 42), [41, 42], "clamp last element");
assert.deepEqual(normalizeHalfOpenSlider([-2, 99], 42), [0, 42], "clamp to 0..N");

assert(
  formatHalfOpenRangeLabel("cols_resample", 0, 42, 42) === "cols_resample: idx 0-41 / 42",
  "full-range label uses last inclusive index",
);
assert(
  formatHalfOpenRangeLabel("row", 2, 3, 5) === "row: idx 2 / 5",
  "single-ring label",
);
assert(formatHalfOpenRangeLabel("row", 0, 0, 5) === "row: - / 5", "empty ring label");
assert(
  formatHalfOpenRangeLabel("row", 0, 5, 5) === "row: idx 0-4 / 5",
  "full first_row ring range uses last inclusive index",
);
assert(
  formatHalfOpenRangeLabel("term", 0, 46, 46) === "term: idx 0-45 / 46",
  "first-ring term label",
);
assert(
  formatHalfOpenRangeLabel("term", 0, 77, 77) === "term: idx 0-76 / 77",
  "last-ring full term label after folding remainder",
);
assert(formatHalfOpenRangeLabel("term", 0, 0, 77) === "term: - / 77", "empty term label");

const models = [];
registerDisplayModel(models, { kind: "mesh", name: "cut_iteration_0", item: "cut" });
registerDisplayModel(models, { kind: "cols_resample", name: "cols_resample", item: "cols" });
registerDisplayModel(models, {
  kind: "faces_ring",
  name: "KnittingStitches",
  item: "stitches",
  faceChunks: chunks,
  rowChunks,
});
assert(
  models.map((m) => m.name).join(",") === "cols_resample,cut_iteration_0,KnittingStitches",
  `desktop order is cols_resample then cut then Sequence, got ${models.map((m) => m.name)}`,
);

const all = applyDisplayModelsRange(models, 0, 3, null);
assert(all.visibility.every(Boolean), "default [0,3) shows every model");
assert(all.bind?.name === "KnittingStitches", "rightmost faces_ring binds the row slider");
assert(all.resetRange === true, "first bind resets row range");
assert(facesRingSliderN(all.bind) === 6, "right-end binding exposes 6 first_row rings");
assert(
  formatDisplayModelsLabel(0, 3, models) ===
    "display_models: idx 0-2 / 3 | right=KnittingStitches",
  "display_models label includes right=",
);

const mid = applyDisplayModelsRange(models, 0, 2, all.bind.item);
assert(mid.visibility[2] === false, "end=2 hides KnittingStitches");
assert(mid.clear === true, "rightmost cut body clears faces_ring binding");
assert(
  formatDisplayModelsLabel(0, 2, models) === "display_models: idx 0-1 / 3 | right=cut_iteration_0",
  "right=cut when stitches hidden",
);

const onlyStitch = applyDisplayModelsRange(models, 2, 3, null);
assert(onlyStitch.visibility[0] === false && onlyStitch.visibility[1] === false, "solo last model");
assert(onlyStitch.bind?.name === "KnittingStitches", "solo stitches still binds the row slider");

const keep = applyDisplayModelsRange(models, 1, 3, "stitches");
assert(keep.bind?.name === "KnittingStitches" && keep.resetRange === false, "dragging left handle does not rebind");

const html = readFileSync(join(root, "index.html"), "utf8");
assert(html.includes('id="stitch-pick"') && html.includes('id="stitch-pick-title"') && html.includes('id="stitch-pick-text"'), "HUD has a stitch-pick chip");
assert(html.includes('id="base-menu-btn"') && html.includes('id="base-menu-list"'), "Base is a same-size menu button, not a native select");
assert(!html.includes("<select") && !html.includes("base-mode"), "exclusive Base <select> is gone");
assert(html.includes('id="base-off"') && html.includes('id="base-wire"') && html.includes('id="base-faces"') && html.includes('id="base-points"'), "Base has Off / Wire / Faces / Points checkboxes");
assert(html.includes("base-menu-sep") && html.includes("隐藏") && html.includes("Off"), "Off stays in the Base menu, separated from draw layers");
assert(/id="base-off"[^>]*checked/.test(html), "Base defaults to Off checked");
assert(!/id="base-faces"[^>]*checked/.test(html) && !/id="base-wire"[^>]*checked/.test(html) && !/id="base-points"[^>]*checked/.test(html), "Wire / Faces / Points start unchecked");
assert(/id="base-menu-btn"[^>]*aria-pressed="false"/.test(html), "Base button starts unpressed when Off");
assert(html.includes("底模") && html.includes("Base"), "Base control is labelled 底模 / Base");
assert(!html.includes('id="base-cut-heat"') && !html.includes("base-cut-heat-row") && !html.includes("切开热力场"), "Base menu has no cut heat row");
assert(html.includes('id="toggle-warp"') && html.includes("列") && html.includes("Warp"), "Warp toggle shows cols_resample");
assert(/id="toggle-warp"[^>]*aria-pressed="true"/.test(html), "Warp defaults on");
assert(html.includes('id="toggle-overlay"') && html.includes("针迹") && html.includes("Stitch"), "Stitch toggle stays");
assert(!html.includes("toggle-wire") && !html.includes("toggle-body"), "standalone Wire / Base toggles are gone");
assert(!html.includes("toggle-shade") && !html.includes("平面"), "Flat toggle is gone");
const mainSrc = readFileSync(join(root, "src", "main.js"), "utf8");
assert(mainSrc.includes("paintStitchPick") && mainSrc.includes("formatStitchPickParts") && mainSrc.includes("setSelectedStitch"), "click paints a stitch readout instead of isolating");
assert(mainSrc.includes("viewer.pickStitch"), "click still raycasts stitch faces");
assert(!/facesRange\.configure\(\s*nRings\s*,\s*\[\s*ring/.test(mainSrc), "click does not collapse faces_ring to the hit ring");
assert(!/termsRange\.configure\(\s*nTerms\s*,\s*\[\s*term/.test(mainSrc), "click does not collapse term to the hit face");
assert(mainSrc.includes("setBaseLayers") && mainSrc.includes("applyBaseChoice"), "main wires Base multi-select");
assert(!mainSrc.includes("loadCutHeatMesh") && !mainSrc.includes("setShowCutHeat") && !mainSrc.includes("cut-heat.js"), "main does not load a cut heat overlay");
assert(mainSrc.includes("setShowWarp") && mainSrc.includes("#toggle-warp"), "main wires the Warp toggle");
assert(!mainSrc.includes("setWireframe") && !mainSrc.includes("toggle-wire"), "main no longer has a standalone Wire toggle");
assert(!mainSrc.includes("setFlat") && !mainSrc.includes("toggle-shade"), "main no longer wires Flat");
const viewerSrc = readFileSync(join(root, "src", "viewer.js"), "utf8");
assert(viewerSrc.includes("setBaseLayers") && viewerSrc.includes("setShowWarp"), "viewer has Base layers and Warp visibility");
assert(!viewerSrc.includes("setCutHeat") && !viewerSrc.includes("showCutHeat") && !viewerSrc.includes("_cutHeatMaterial"), "viewer does not swap in a heat-colored cut");
assert(viewerSrc.includes("defaultBaseLayers"), "cut body starts from default Base layers");
assert(viewerSrc.includes("opacity: 0.42"), "Faces mode stays the semi-transparent underlay");
assert(viewerSrc.includes("_wireMaterial") && viewerSrc.includes("_pointsMaterial"), "Wire and Points are composable overlays");
assert(/size:\s*2\.8/.test(viewerSrc) && viewerSrc.includes("_pointsMaterial"), "Base points are substantially larger than the old 0.12/0.55 cloud");
assert(viewerSrc.includes("CanvasTexture") && viewerSrc.includes("alphaMap") && viewerSrc.includes("arc("), "Base points use a circular sprite, not square GL_POINTS");
assert(viewerSrc.includes("setSelectedStitch") && viewerSrc.includes("_rebuildSelectedOverlay"), "viewer can outline a picked face without rebuilding visibility");
assert(!viewerSrc.includes("setWireframe"), "wireframe is only a Base layer");
assert(!viewerSrc.includes("setFlat") && !viewerSrc.includes("flatShading"), "viewer dropped unused flat shading");
assert.deepEqual(defaultBaseLayers(), hiddenBaseLayers(), "default is Off / hidden");
assert(isBaseHidden(defaultBaseLayers()) && isBaseHidden(hiddenBaseLayers()), "Off hides the cut body");
assert.deepEqual(applyBaseChoice(defaultBaseLayers(), "off", true), hiddenBaseLayers(), "Off stays exclusive");
assert.deepEqual(applyBaseChoice(hiddenBaseLayers(), "off", false), { off: false, wire: false, faces: true, points: false }, "unchecking Off restores Faces");
assert.deepEqual(applyBaseChoice(hiddenBaseLayers(), "points", true), { off: false, wire: false, faces: false, points: true }, "checking a layer clears Off");
assert.deepEqual(
  applyBaseChoice({ off: false, wire: false, faces: true, points: false }, "wire", true),
  { off: false, wire: true, faces: true, points: false },
  "Wire and Faces can be on together",
);
assert.deepEqual(applyBaseChoice({ off: false, wire: false, faces: true, points: false }, "faces", false), hiddenBaseLayers(), "unchecking the last layer becomes Off");
assert.deepEqual(normalizeBaseLayers({ wire: true, faces: true, points: true }), { off: false, wire: true, faces: true, points: true }, "all three draw layers compose");
assert(viewerSrc.includes("ResizeObserver"), "viewer observes stage/canvas layout, not only window.resize");
assert(viewerSrc.includes("displayedSize") && viewerSrc.includes("visualViewport"), "aspect tracks the CSS canvas box");
assert(!/scale\.set\((?!Scalar)/.test(viewerSrc), "mesh scale stays uniform");
assert(mainSrc.includes("setChromeCollapsed") && mainSrc.includes("hide-chrome"), "main can stow the control chrome");
assert(mainSrc.includes("syncViewportAfterLayout"), "layout changes resync camera.aspect");

assert(html.includes('id="hide-chrome"') && html.includes("收起"), "dock has a Hide / 收起 control");
assert(html.includes('id="show-chrome"') && html.includes("控件"), "collapsed chrome has a UI chip to restore");
assert(html.includes('id="base-menu-btn"') && html.includes('id="toggle-warp"') && html.includes('id="toggle-overlay"'), "bottom chrome is Base / Warp / Stitch");
assert(/grid-template-columns:\s*1fr 1fr 1fr/.test(readFileSync(join(root, "src", "style.css"), "utf8")), "Base button shares the same 3-column size as Warp and Stitch");
assert(html.includes('id="open-menu"') && html.includes('id="open-menu-btn"'), "top bar uses one Open menu");
assert(
  html.includes('id="load-faces-ring0"') && html.includes('id="open-folder"') && html.includes('id="open-files"') && !html.includes('id="load-sample"') && !html.includes("示例"),
  "Bunny / Folder / Files stay as menu items and 示例 is gone",
);
assert(
  /id="load-faces-ring0"[^>]*>Bunny<\/button>/.test(html) &&
    !html.includes("前两环") &&
    !mainSrc.includes("前两环") &&
    mainSrc.includes("加载 Bunny / Loading Bunny…") &&
    mainSrc.includes("Bunny · faces_ring 接在一张床图上") &&
    mainSrc.includes('map.sheet === "ring0" ? "Bunny"'),
  "faces-ring0 is labeled Bunny in the Open menu, status, and sheet header",
);
assert(manifest.outputs[0].label === "Bunny", "faces-ring0 output label is Bunny");
assert(
  !html.includes("实验（新时序）") &&
    !html.includes('id="load-bunny-exp-readable-row-schedule"') &&
    mainSrc.includes("canonicalSheetId") &&
    mainSrc.includes('output.knitCode = "exp-knitcode.json"') &&
    mainSrc.includes("exp-readable-map.xls") &&
    !existsSync(join(cylDir, "exp-readable-map.xls")) &&
    !existsSync(join(cylDir, "exp-readable-map.txt")) &&
    existsSync(join(root, "experiments/official-bunny-readable-row-schedule/exp-readable-map.xls")) &&
    !existsSync(join(root, "experiments/official-bunny-readable-row-schedule/exp-readable-map.dat")) &&
    existsSync(join(root, "experiments/official-bunny-readable-row-schedule/exp-knitcode.json")) &&
    existsSync(join(root, "public/knitcode-dat/bunny-exp-readable-row-schedule.dat")) &&
    existsSync(join(root, "public/archive/legacy-official-schedule/bunny/faces_ring0_step4_bed.xls")) &&
    readFileSync(join(root, "src/row-schedule-assets.js"), "utf8").includes("official-bunny-readable-row-schedule/exp-knitcode.json") &&
    !existsSync(join(root, "experiments/bunny-corridor-field-swallow/exp-knitcode.json")),
  "Bunny's official sheet shows the new schedule and the previous bed stays archived",
);
const cylinderExpSheets = [
  ["standrad", "Standrad", "load-standrad-cylinder"],
  ["dense-standrad", "Dense Standrad", "load-dense-standrad-cylinder"],
  ["decrease", "Decrease", "load-decrease-cylinder"],
  ["dense-decrease", "Dense Decrease", "load-dense-decrease-cylinder"],
  ["increase", "Increase", "load-increase-cylinder"],
  ["dense-increase", "Dense Increase", "load-dense-increase-cylinder"],
  ["thin", "Thin", "load-thin-cylinder"],
  ["dense-thin", "Dense Thin", "load-dense-thin-cylinder"],
  ["fat", "Fat", "load-fat-cylinder"],
  ["dense-fat", "Dense Fat", "load-dense-fat-cylinder"],
];
for (const [key, label, officialId] of cylinderExpSheets) {
  const sheetId = `${key}-exp-readable-row-schedule`;
  const dir = join(root, "experiments", `official-${key}-readable-row-schedule`);
  assert(
    !html.includes(`id="load-${sheetId}"`) &&
      !html.includes(`${label} 实验（新时序）`) &&
      html.includes(`id="${officialId}"`) &&
      mainSrc.includes("applyNewSchedule") &&
      mainSrc.includes('output.knitCode = "exp-knitcode.json"') &&
      existsSync(join(dir, "exp-readable-map.xls")) &&
      existsSync(join(dir, "exp-readable-map.txt")) &&
      existsSync(join(dir, "exp-knitcode.json")) &&
      existsSync(join(dir, "validation-report.json")) &&
      !existsSync(join(dir, "exp-readable-map.dat")) &&
      !existsSync(join(dir, "exp-readable-map.k")) &&
      !existsSync(join(dir, "exp-knitcode.dat")),
    `${label} new schedule is the official sheet, not a second menu entry`,
  );
  const report = JSON.parse(readFileSync(join(dir, "validation-report.json"), "utf8"));
  assert(report.sheetId === sheetId && report.baseline?.unchanged === true, `${label} report keeps the official bed hash`);
  assert(report.firstRing?.identical === true, `${label} first ring matches the official seating`);
}
assert(html.includes('id="load-faces-ring0"') && !html.includes('id="load-faces-ring1"') && mainSrc.includes("faces-ring0") && mainSrc.includes("isFacesRing0BedChart"), "Open menu loads the joined faces-ring bed chart");
assert(!mainSrc.includes("#load-sample") && !mainSrc.includes("load-sample"), "main no longer wires 示例");
assert(
  mainSrc.includes('setSheetQuery("faces-ring0")') && mainSrc.includes('loadSample(sheetQuery() || "faces-ring0")'),
  "default sample load is the faces-ring0 sheet",
);
assert(
  html.includes('id="load-standrad-cylinder"') &&
    html.includes("Standrad Cylinder") &&
    mainSrc.includes("standrad-cylinder.json") &&
    mainSrc.includes("loadStandradCylinder"),
  "Open menu loads Standrad Cylinder in the existing chooser",
);
{
  const data = JSON.parse(readFileSync(join(sampleDir, "standrad-cylinder.json"), "utf8"));
  assert(data.name === "Standrad Cylinder" && data.outputs?.length === 1, "Standrad Cylinder manifest is one sample");
  assert(data.outputs[0].label === "Standrad Cylinder", "chooser label stays Standrad Cylinder");
  const rels = collectManifestRefs(data);
  assert(
    rels.includes("cylinder/standrad_cylinder_KnittingStitches.obj") &&
      rels.includes("cylinder/standrad_cylinder_rings.json") &&
      rels.includes("cylinder/standrad_cylinder_readable_map.txt") &&
      rels.includes("cylinder/standrad_cylinder_bed.xls") &&
      rels.includes("cylinder/standrad_cylinder_cols_resample_field.obj") &&
      rels.includes("cylinder/standrad_cylinder_cols_resample.xls") &&
      rels.includes("cylinder/standrad_cylinder_knitcode.json") &&
      !rels.some((rel) => /step4|knitout|\.dat$|faces_ring0_step4_bed/i.test(rel)),
    "Standrad Cylinder does not reference the faces-ring sheet or knitout",
  );
  const entries = [
    { name: "manifest.json", path: "sample/manifest.json", text: JSON.stringify(data) },
    ...rels.map((rel) => ({
      name: rel.split("/").pop(),
      path: `sample/${rel}`,
      text: readFileSync(join(sampleDir, rel), "utf8"),
    })),
  ];
  const proj = projectFromManifest(data, indexFiles(entries), "sample/manifest.json");
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, "Standrad Cylinder resolves without borrowing other samples");
  const out = proj.outputs[0];
  assert(out.label === "Standrad Cylinder", "output label is Standrad Cylinder");
  assert(
    isStandradCylinderBedChart(out.readableMapFile?.name || "") &&
      /standrad_cylinder_readable_map\.txt$/i.test(out.readableMapTxtFile?.name || "") &&
      /standrad_cylinder_cols_resample_field\.obj$/i.test(out.colsResampleFile?.name || "") &&
      /standrad_cylinder_cols_resample\.xls$/i.test(out.colsResampleXlsFile?.name || "") &&
      /standrad_cylinder_knitcode\.json$/i.test(out.knitCodeFile?.name || "") &&
      !out.firstRowsFile &&
      !out.stitchMapBindFile,
    "Standrad Cylinder uses its own bed chart, cols_resample, and knitting code, not the cylinder sheets",
  );
  const standradKnitPath = join(cylDir, "standrad_cylinder_knitcode.json");
  const standradRaw = JSON.parse(readFileSync(standradKnitPath, "utf8"));
  assert(
    knitBodyWorkHash(standradRaw.matrix) ===
      "89099fb437ade1bec61ab04cd3ae12e0def7c1360faf966ae9a7846dfad4f867",
    "Standrad body work-slice sha256 keeps the back 13 against the 2s",
  );
  const knit = parseKnitCode(standradRaw);
  assert(knit?.model === "Standrad Cylinder", "Standrad knitting code keeps its model name");
  assertStandradOpening(knit, standradRaw);
  assert(
    knitCellTravel("ccw", 11)?.text === "向右" &&
      knitCellTravel("cw", 11)?.text === "向左" &&
      knitCellTravel("ccw", 12)?.text === "向左" &&
      knitCellTravel("cw", 12)?.text === "向右" &&
      knitCellTravel("none", 11)?.text === "操作行，无方向" &&
      knitCellTravel("none", 12)?.kind === "none" &&
      knitCellTravel(knit.rows[34].winding, 1)?.arrow === "→" &&
      knit.rows[35].cells[15] === 2 &&
      knitCellTravel(knit.rows[35].winding, 2)?.arrow === "←",
    "Standrad front goes right, back goes left, and 11/12 still follow the bed",
  );
  assert(
    knitCodeInk(1, knit.colors).label === "1" &&
      knitCodeInk(1, knit.colors).fill === "#FF0000" &&
      knitCodeInk(1, knit.colors).text === "#ffffff" &&
      knitCodeInk(2, knit.colors).label === "2" &&
      knitCodeInk(2, knit.colors).fill === "#00FF00" &&
      knitCodeInk(2, knit.colors).text === "#111111" &&
      knitCodeInk(11, knit.colors).label === "11" &&
      knitCodeInk(11, knit.colors).fill === "#FF67BD" &&
      knitCodeInk(11, knit.colors).text === "#111111" &&
      knitCodeInk(12, knit.colors).label === "12" &&
      knitCodeInk(12, knit.colors).fill === "#906CB4" &&
      knitCodeInk(12, knit.colors).text === "#111111" &&
      knitCodeInk(11).fill === "#FF67BD" &&
      knitCodeInk(12).fill === "#906CB4" &&
      knitCodeInk(0, knit.colors).label === "" &&
      knitCodeInk(0, knit.colors).fill === "#000000",
    "knitting-code cells use the Tiffany DAT colors, and empty 0 stays blank",
  );
  assert(
    describeKnitCell(knit, 34, 3) === "第1环 前床  F0→F12（床图 row 0 / course 0 R，逆时针向右） · 物理针 0 · 1 前床平针" &&
      describeKnitCell(knit, 36, 3) === "第2环 前床  F0→F12（床图 row 1 / course 1 R，逆时针向右） · 物理针 0 · 1 前床平针" &&
      describeKnitCell(knit, 35, 3) === "第1环 后床  B12→B1（床图 row 0 / course 0 R，逆时针向左） · 物理针 0 · 13" &&
      describeKnitCell(knit, 35, 15) === "第1环 后床  B12→B1（床图 row 0 / course 0 R，逆时针向左） · 物理针 12 · 2 后床平针",
    "a knitting-code cell names its pass, physical needle, and code",
  );
  assert(
    parseKnitCode({ matrix: [] }) == null &&
      parseKnitCode({ matrix: [[-1]] }) == null &&
      parseKnitCode({ matrix: [[1.5]] }) == null &&
      parseKnitCode({ matrix: [["x"]] }) == null &&
      parseKnitCode({ matrix: [[3]] })?.rows[0].cells[0] === 3 &&
      parseKnitCode({ matrix: [[11, 12, 0, 1, 2]] })?.rows[0].cells.join(",") === "11,12,0,1,2",
    "a knitting-code file rejects non-integers and keeps integer DAT codes",
  );
  assert(KNIT_CODE_CAPTION.includes("空位为 0") && KNIT_CODE_CAPTION.includes("0–12"), "knitting-code caption matches the accepted table");
  const standradShown = knitCodeDisplayRows(knit);
  assert(
    knit.rows[34].label === "第1环 前床  F0→F12（床图 row 0 / course 0 R，逆时针向右）" &&
      standradShown.length === 48 &&
      standradShown[0].rowIndex === 47 &&
      standradShown[0].row.label === "第7环 后床  B12→B1（床图 row 6 / course 6 R，逆时针向左）" &&
      standradShown[0].row.winding === knit.rows[47].winding &&
      standradShown[47].row === knit.rows[0] &&
      standradShown[47].rowIndex === 0 &&
      standradShown[47].row.label === "开头 1" &&
      knit.rows.every(
        (row, index) => standradShown[47 - index].row === row && standradShown[47 - index].row.winding === row.winding,
      ),
    "Standrad knitting code stays chronological in data and is drawn with the first knitted row at the bottom",
  );
  assert(
    knitCodeInitialScrollTop(400, 400) === 0 &&
      knitCodeInitialScrollTop(900, 400) === 500 &&
      knitCodeInitialScrollTop(100, 0) === 100,
    "a tall knitting-code table opens scrolled to the first rings at the bottom",
  );
  const mixed = parseKnitCode({
    row_labels: ["前", "后", "操作", "空"],
    row_winding: ["ccw", "cw", "none", "ccw"],
    matrix: [
      [1, 1],
      [2, 2],
      [1, 2],
      [0, 1],
    ],
  });
  const mixedShown = knitCodeDisplayRows(mixed);
  const right = knitCellTravel("ccw", 1);
  const back = knitCellTravel("ccw", 2);
  const cwFront = knitCellTravel("cw", 1);
  const cwBack = knitCellTravel("cw", 2);
  const operation = knitCellTravel("none", 1);
  const operationBack = knitCellTravel("none", 2);
  assert(
    mixed.rows.map((row) => row.winding).join(",") === "ccw,cw,none,ccw" &&
      mixedShown.map((item) => item.row.winding).join(",") === "ccw,none,cw,ccw" &&
      mixedShown[0].row === mixed.rows[3] &&
      mixedShown[3].row === mixed.rows[0] &&
      right?.text === "向右" &&
      right.arrow === "→" &&
      right.kind === "right" &&
      back?.text === "向左" &&
      back.arrow === "←" &&
      cwFront?.text === "向左" &&
      cwFront.kind === "left" &&
      cwBack?.text === "向右" &&
      cwBack.kind === "right" &&
      operation?.text === "操作行，无方向" &&
      operation.kind === "none" &&
      operation.arrow == null &&
      operationBack?.text === "操作行，无方向" &&
      operationBack.arrow == null &&
      knitCellTravel("ccw", 11)?.text === right.text &&
      knitCellTravel("ccw", 12)?.text === back.text &&
      knitCellTravel("cw", 11)?.text === cwFront.text &&
      knitCellTravel("cw", 12)?.text === cwBack.text,
    "cw and operation rows keep their winding through the bottom-up reverse",
  );
  const unguessed = parseKnitCode({
    matrix: [
      [1, 1, 1],
      [2, 2, 2],
    ],
    row_winding: ["cw"],
  });
  assert(
    knitCellTravel("ccw", 0) == null &&
      knitCellTravel("cw", 0) == null &&
      knitCellTravel("none", 0) == null &&
      knitCellTravel(null, 1) == null &&
      knitCellTravel(undefined, 2) == null &&
      knitCellTravel("CCW", 1) == null &&
      knitRowWinding("ccw") === "ccw" &&
      knitRowWinding("none") === "none" &&
      knitRowWinding("clockwise") == null &&
      unguessed.rows[0].winding === "cw" &&
      unguessed.rows[1].winding == null &&
      knitCellTravel(unguessed.rows[0].winding, 1)?.text === "向左" &&
      knitCellTravel(unguessed.rows[1].winding, 2) == null,
    "empty cells and missing windings have no direction and are not called operation rows",
  );
  assertMarkerTravelFollowsRow();
  assert(
    fromManifest.outputs[0].knitCodeFile?.name === "faces_ring0_knitcode.json",
    "Bunny publishes faces_ring0_knitcode.json",
  );
  for (const name of readdirSync(sampleDir).filter(
    (item) =>
      item.endsWith(".json") &&
      item !== "manifest.json" &&
      item !== "standrad-cylinder.json" &&
      item !== "dense-standrad-cylinder.json" &&
      item !== "decrease-cylinder.json" &&
      item !== "increase-cylinder.json" &&
      item !== "thin-cylinder.json" &&
      item !== "fat-cylinder.json" &&
      item !== "dense-increase-cylinder.json" &&
      item !== "dense-thin-cylinder.json" &&
      item !== "dense-fat-cylinder.json" &&
      item !== "dense-decrease-cylinder.json",
  )) {
    const sheet = JSON.parse(readFileSync(join(sampleDir, name), "utf8"));
    if (!sheet?.outputs) continue;
    assert(
      !collectManifestRefs(sheet).some((rel) => /knitcode|knit_code|knitting_code|knittingcode/i.test(rel)),
      `${name} does not publish a knitting-code table`,
    );
  }
  const bed = parseReadableMap(readFileSync(join(cylDir, "standrad_cylinder_readable_map.txt"), "utf8"));
  assert(
    bed.header?.rows === 7 &&
      bed.header?.cells === 175 &&
      bed.header?.circle === 25 &&
      bed.header?.front === 13 &&
      bed.header?.back === 12 &&
      bed.rows.length === 7 &&
      bed.cells.length === 175 &&
      bed.colMin === 0 &&
      bed.colMax === 24,
    "Standrad Cylinder readable_map is 7 rows and columns 0-24",
  );
  assert(
    bed.rows.every((row) => row.dir === "R" && row.colStart === 0 && row.colEnd === 24 && row.tokens.length === 25) &&
      bed.cells.every((cell) => cell.token === "·" && cell.dir === "R"),
    "every Standrad Cylinder bed cell is plain knit on an R row",
  );
  const parsed = parseColoredObj(readFileSync(join(cylDir, "standrad_cylinder_KnittingStitches.obj"), "utf8"));
  assert(parsed.verts.length === 700 && parsed.faces.length === 175, "Standrad Cylinder is 700 vertices and 175 faces");
  assert(parsed.faces.every((face) => face.indices.length === 4), "Standrad Cylinder faces are quads");
  assert(
    parsed.verts.every((v) => v.r === 0.55 && v.g === 0.55 && v.b === 0.55),
    "Standrad Cylinder vertex colors are plain-knit gray",
  );
  const ySpan = parsed.verts.reduce(
    (acc, vert) => ({ min: Math.min(acc.min, vert.y), max: Math.max(acc.max, vert.y) }),
    { min: Infinity, max: -Infinity },
  );
  assert(ySpan.min > -1e-6 && ySpan.max > 39.9 && ySpan.max < 40.1, "Standrad Cylinder stands with its height along Y");
  const boundBed = bindStitchesToMap(parsed.faces, bed);
  assert(boundBed.unboundFaces === 0 && boundBed.leftoverCells === 0, "each stitch face binds one bed cell");
  assert(boundBed.stitches[0].row === 0 && boundBed.stitches[0].col === 0, "first stitch is column 0");
  assert(boundBed.stitches[12].row === 0 && boundBed.stitches[12].col === 12, "front bed ends at column 12");
  assert(boundBed.stitches[13].row === 0 && boundBed.stitches[13].col === 13, "back bed starts at column 13");
  assert(boundBed.stitches[24].row === 0 && boundBed.stitches[24].col === 24, "row 0 ends at column 24");
  assert(boundBed.stitches[174].row === 6 && boundBed.stitches[174].col === 24, "last stitch is row 6 column 24");
  const bedGrid = buildReadableMapGrid(bed, boundBed.stitches);
  assert(
    bedGrid.source === "txt" && bedGrid.nRows === 7 && bedGrid.nCols === 25 && bedGrid.occupied === 175,
    "the source readable_map is still the 7 by 25 plain tube",
  );
  const excel = parseExcelReadableMap(readFileSync(join(cylDir, "standrad_cylinder_bed.xls")));
  assert(
    excel.source === "excel" && excel.sheet === "bed" && excel.bedsHeader === "此刻活针",
    "Standrad Cylinder right-hand map is the excel bed chart with 此刻活针",
  );
  assert(
    excel.rows.length === 7 &&
      excel.needleCols.length === 25 &&
      excel.colMin === 0 &&
      excel.colMax === 24 &&
      excel.rows[0].dir === "R" &&
      excel.rows[0].beds === "0针 · 前空 · 后空" &&
      excel.rows.slice(1).every((row) => row.dir === "R" && row.beds === "25针 · 前13[0…12] · 后12[1…12]"),
    "Standrad Cylinder bed chart width is the widest course (25 columns)",
  );
  const knitOf = (row) => row.cells.filter((cell) => cell.token);
  assert(
    excel.rows.every((row) => {
      const knit = knitOf(row);
      if (knit.length !== 25) return false;
      return knit.every((cell, i) => {
        const onFront = i < 13;
        const phys = onFront ? i : 12 - (i - 13);
        return (
          cell.kind === "plain" &&
          cell.token === (onFront ? "F·" : "B·") &&
          cell.bed === (onFront ? "F" : "B") &&
          cell.phys === phys &&
          cell.col === (onFront ? phys : 25 - phys) &&
          cell.faceIndex === cell.row * 25 + i &&
          cell.fill === (onFront ? "rgb(255,255,255)" : "rgb(204,255,255)")
        );
      });
    }),
    "each course is F0–F12 then B12–B1, plain knit, starting at F0",
  );
  const faceBeds = knitBedsByFace(excel);
  assert(
    faceBeds.get(0) === "F" &&
      faceBeds.get(12) === "F" &&
      faceBeds.get(13) === "B" &&
      faceBeds.get(24) === "B" &&
      faceBeds.get(25) === "F" &&
      faceBeds.get(174) === "B" &&
      faceBeds.size === 175,
    "each stitch face keeps its front or back bed",
  );
  const excelGrid = buildReadableMapGrid(excel);
  assert(
    excelGrid.source === "excel" &&
      excelGrid.theme === "excel" &&
      excelGrid.nRows === 7 &&
      excelGrid.nCols === 25 &&
      excelGrid.occupied === 175 &&
      excelGrid.bedsHeader === "此刻活针" &&
      excelBedsWidth(excelGrid) === MAP_BEDS_W,
    "the right-hand panel uses the excel renderer and the front/back column",
  );
  assert(
    highlightKeysForStitch({ index: 13 }, { map: excel }).has("0,13") &&
      highlightKeysForStitch({ index: 0 }, { map: excel }).has("0,0") &&
      highlightKeysForStitch({ index: 24 }, { map: excel }).has("0,24"),
    "faces sheet binds a stitch to its front or back cell",
  );
  const standradCols = parseColsResample({
    fieldText: readFileSync(join(cylDir, "standrad_cylinder_cols_resample_field.obj"), "utf8"),
    xls: readFileSync(join(cylDir, "standrad_cylinder_cols_resample.xls")),
  });
  assert(
    standradCols.length === 25 &&
      standradCols.every((col, i) => col.col === i && col.points.length === 8 && col.points.every((p, k) => k === 0 || p.y > col.points[k - 1].y)),
    "cols_resample is 25 side-edge polylines climbing the tube",
  );
  const nearestVert = (point) => {
    let best = Infinity;
    for (const vert of parsed.verts) {
      const d = Math.hypot(point.x - vert.x, point.y - vert.y, point.z - vert.z);
      if (d < best) best = d;
    }
    return best;
  };
  assert(
    standradCols.every((col) => col.points.every((point) => nearestVert(point) < 1e-6)),
    "cols_resample points sit on stitchmesh vertices",
  );
  const faceEdges = (face) => {
    const hit = new Set();
    for (const vert of face.verts) {
      standradCols.forEach((col, index) => {
        if (col.points.some((point) => Math.hypot(point.x - vert.x, point.y - vert.y, point.z - vert.z) < 1e-6)) hit.add(index);
      });
    }
    return hit;
  };
  assert(
    parsed.faces.every((face) => faceEdges(face).size === 2),
    "each stitch column lies between two cols_resample side edges",
  );
  const standradFn = mainSrc.slice(mainSrc.indexOf("async function loadStandradCylinder"), mainSrc.indexOf("async function loadDecreaseCylinder"));
  assert(standradFn.includes("openPublishedSample") && mainSrc.includes("sampleEntry") && mainSrc.includes("arrayBuffer"), "Standrad Cylinder loads sample binaries and the new-schedule bed");
  assert(mainSrc.includes("isStandradCylinderBedChart"), "the excel map loader recognizes the Standrad Cylinder bed chart");
  const layout = parseFacesRingLayout(readFileSync(join(cylDir, "standrad_cylinder_rings.json"), "utf8"));
  const stitches = parsed.faces.map((face, index) => ({ index, verts: face.verts }));
  const chunks = facesRingChunksFromStitches(stitches, {
    nRings: layout.nFacesRing,
    termCounts: layout.termCounts,
    ringTypes: layout.ringTypes,
    colors: layout.colors,
  });
  assert(chunks.length === 7 && chunks.every((chunk) => chunk.faces.length === 25), "Standrad Cylinder is 7 rows by 25 columns");
  assert(
    chunks.every((chunk) => chunk.faces.every((stitch) => stitch.termType === 0 && stitch.termColor.r === 0.55)),
    "Standrad Cylinder is all plain knit",
  );
  const seam = parsed.verts[0];
  const twin = parsed.verts[99];
  assert(
    Math.hypot(seam.x - twin.x, seam.y - twin.y, seam.z - twin.z) < 1e-6,
    "Standrad Cylinder seam vertices coincide",
  );
}
{
  assert(
    html.includes('id="load-decrease-cylinder"') &&
      html.includes("Decrease Cylinder") &&
      mainSrc.includes("decrease-cylinder.json") &&
      mainSrc.includes("loadDecreaseCylinder"),
    "Open menu loads Decrease Cylinder in the existing chooser",
  );
  const data = JSON.parse(readFileSync(join(sampleDir, "decrease-cylinder.json"), "utf8"));
  assert(data.name === "Decrease Cylinder" && data.outputs?.length === 1, "Decrease Cylinder manifest is one sample");
  assert(data.outputs[0].label === "Decrease Cylinder", "chooser label stays Decrease Cylinder");
  const rels = collectManifestRefs(data).join("\n");
  assert(
    rels.includes("decrease/decrease_cylinder_KnittingStitches.obj") &&
      rels.includes("decrease/decrease_cylinder_cols_resample_field.obj") &&
      rels.includes("decrease/decrease_cylinder_cols_resample.xls") &&
      rels.includes("decrease/decrease_cylinder_faces_ring_layout.json") &&
      rels.includes("decrease/decrease_cylinder_bed.xls") &&
      rels.includes("decrease/decrease_cylinder_knitcode.json") &&
      !/knitout|faces_ring0|standrad_cylinder|readable_map/i.test(rels),
    "Decrease Cylinder binds its own stitchmesh, cols_resample, faces ring, bed chart, and knitting code",
  );
  const decDir = join(sampleDir, "decrease");
  const entries = [
    { name: "manifest.json", path: "sample/manifest.json", text: JSON.stringify(data) },
    ...collectManifestRefs(data).map((rel) => {
      const abs = join(sampleDir, rel);
      const name = rel.split("/").pop();
      if (/\.xlsx?$/i.test(rel)) return { name, path: `sample/${rel}`, buffer: readFileSync(abs) };
      return { name, path: `sample/${rel}`, text: readFileSync(abs, "utf8") };
    }),
  ];
  const proj = projectFromManifest(data, indexFiles(entries), "sample/manifest.json");
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, "Decrease Cylinder resolves without borrowing other samples");
  const out = proj.outputs[0];
  assert(out.label === "Decrease Cylinder", "output label is Decrease Cylinder");
  assert(
    isDecreaseCylinderBedChart(out.readableMapFile?.name || "") && !out.readableMapTxtFile,
    "Decrease Cylinder right-hand map is its own bed chart",
  );
  assert(
    /decrease_cylinder_cols_resample_field\.obj$/i.test(out.colsResampleFile?.name || "") &&
      /decrease_cylinder_cols_resample\.xls$/i.test(out.colsResampleXlsFile?.name || "") &&
      /decrease_cylinder_faces_ring_layout\.json$/i.test(out.facesRingLayoutFile?.name || "") &&
      /decrease_cylinder_knitcode\.json$/i.test(out.knitCodeFile?.name || ""),
    "Decrease Cylinder uses its own cols_resample field, xls, faces ring, and knitting code",
  );
  const decreaseKnitPath = join(decDir, "decrease_cylinder_knitcode.json");
  assert(
    knitMatrixSuffixHash(decreaseKnitPath) ===
      "f0c5402bbd8796bccc8e1f0dc6eecdabc504a0945a21bba0e5fe967e95dc6b12",
    "Decrease knitting-code matrix bytes stay the opened short-row table",
  );
  const decreaseRaw = JSON.parse(readFileSync(decreaseKnitPath, "utf8"));
  const decreaseKnit = parseKnitCode(decreaseRaw);
  const decreaseShown = knitCodeDisplayRows(decreaseKnit);
  const bodyRows = decreaseKnit.rows.filter((row) => row.bind !== false);
  const frontCells = bodyRows.reduce((sum, row) => sum + row.cells.filter((code) => code === 1 || code === 11).length, 0);
  const backCells = bodyRows.reduce((sum, row) => sum + row.cells.filter((code) => code === 2 || code === 12).length, 0);
  const turnFront = bodyRows.reduce((sum, row) => sum + row.cells.filter((code) => code === 11).length, 0);
  const turnBack = bodyRows.reduce((sum, row) => sum + row.cells.filter((code) => code === 12).length, 0);
  const bodyWind = decreaseRaw.row_winding.slice(34);
  const needleCol = (phys) => decreaseKnit.columns.find((col) => col.needle === phys).needleIndex;
  const needlesOf = (row) => decreaseKnit.needles.map((phys) => row.cells[needleCol(phys)]).join(",");
  const cwFront = decreaseKnit.rows.find((row) => row.label.startsWith("第3环 前床  F3→F0"));
  const cwBack = decreaseKnit.rows.find((row) => row.label.startsWith("第3环 后床  B9→B10"));
  const skipFront = decreaseKnit.rows.find((row) => row.label.startsWith("第3环 前床  F4→F10"));
  assert(
    decreaseKnit?.model === "Decrease Cylinder" &&
      decreaseRaw.n_rows === 107 &&
      decreaseRaw.n_opening_rows === 34 &&
      decreaseRaw.n_knit_rows === 32 &&
      decreaseRaw.n_body_rows === 73 &&
      decreaseRaw.n_flip_rows === 5 &&
      decreaseRaw.n_transfer_pairs === 18 &&
      decreaseRaw.n_loop_move_pairs === 8 &&
      decreaseRaw.n_balance_pairs === 10 &&
      decreaseRaw.n_transfer_rows_omitted === 0 &&
      decreaseRaw.n_cols === 22 &&
      decreaseRaw.n_rings === 5 &&
      decreaseKnit.rows.length === 107 &&
      decreaseKnit.needles.length === 12 &&
      decreaseKnit.needles.every((n, i) => n === i) &&
      needleCol(0) === 3 &&
      decreaseKnit.colors[11] === "#FF67BD" &&
      decreaseKnit.colors[12] === "#906CB4" &&
      decreaseRaw.row_winding.length === 107 &&
      bodyWind.filter((winding) => winding === "ccw").length === 23 &&
      bodyWind.filter((winding) => winding === "cw").length === 9 &&
      decreaseKnit.rows.every((row, index) => row.winding === decreaseRaw.row_winding[index]) &&
      decreaseKnit.rows.slice(0, 34).every((row) => row.bind === false && row.functionRails) &&
      bodyRows.every((row) => row.bind === true && row.functionRails == null) &&
      decreaseKnit.rows[34].winding === "ccw" &&
      decreaseKnit.rows.at(-1).winding === "ccw" &&
      needlesOf(decreaseKnit.rows[34]) === "1,1,1,1,1,1,1,1,1,1,1,1" &&
      decreaseKnit.rows[34].cells[2] === 13 &&
      decreaseKnit.rows[34].cells[15] === 13 &&
      decreaseKnit.rows[35].cells[2] === 0 &&
      needlesOf(decreaseKnit.rows[35]) === "13,2,2,2,2,2,2,2,2,2,2,2" &&
      cwFront.winding === "cw" &&
      cwFront.cells[needleCol(3)] === 11 &&
      decreaseKnit.rows[cwFront.index + 1].winding === "cw" &&
      decreaseKnit.rows[cwFront.index + 1].cells[needleCol(0)] === 2 &&
      decreaseKnit.rows[cwFront.index + 2].winding === "ccw" &&
      decreaseKnit.rows[cwFront.index + 2].cells[needleCol(0)] === 12 &&
      bodyRows.slice(0, 4).every((row) => row.cells.every((code) => code === 0 || code === 1 || code === 2 || code === 13)) &&
      bodyRows.slice(24).every((row) => !row.cells.includes(11) && !row.cells.includes(12)) &&
      needlesOf(cwFront) === "1,1,1,11,13,0,0,0,0,0,0,0" &&
      needlesOf(cwBack) === "0,0,0,0,0,0,0,0,13,12,2,13" &&
      needlesOf(skipFront) === "0,0,0,13,11,1,1,1,1,1,1,13" &&
      frontCells === 78 &&
      backCells === 70 &&
      turnFront === 4 &&
      turnBack === 6 &&
      decreaseKnit.rows.every((row) => row.cells.some((code) => code !== 0)) &&
      decreaseRaw.rules.status === "由当前床图按编织顺序画出，未生成 .dat / .k" &&
      decreaseRaw.rules.short_row_turns.includes("11") &&
      decreaseRaw.rules.short_row_turns.includes("仍是普通平针 1 或 2") &&
      decreaseRaw.rules.short_row_turns.includes("ccw") &&
      decreaseRaw.rules.row_turn.includes("不是折返") &&
      !decreaseRaw.rules.short_row_turns.includes("暂按所在床的普通平针") &&
      !decreaseRaw.rules.row_turn.includes("每一行都算一次换行") &&
      !decreaseRaw.rules.decreases.includes("若它是该行沿行进方向的第一个非空格"),
    "Decrease knitting code keeps the 32 body rows and adds the width-12 opening",
  );
  assertShortRowTurnCodes(bodyNeedleTable(decreaseKnit), "Decrease", { frame: true });
  assert(
    knitCodeCaption(decreaseKnit) ===
      `前床 1（红）一行，换后床新开一行 2（绿）；空位为 0。列是物理针 0–11。${BUNNY_FLIP_NOTE}${KNIT_OPENING_NOTE}` &&
      !knitCodeCaption(decreaseKnit).includes("无B0") &&
      !knitCodeCaption(decreaseKnit).includes("0–12") &&
      !knitCodeCaption(decreaseKnit).includes("暂按普通平针") &&
      !knitCodeCaption(decreaseKnit).includes("矫正稿") &&
      !knitCodeCaption(decreaseKnit).includes("移针/翻针未画") &&
      knitCodeLegend(decreaseKnit).map((item) => `${item.code}:${item.name}`).join("|") ===
        "1:1 前床平针|11:11 前床短行折返首针|2:2 后床平针|12:12 后床短行折返首针|20:20 前床翻后床|21:21 前床左移|30:30 后床翻前床|31:31 后床左移|34:34 后床右移|0:0 空针",
    "Decrease caption names needles 0–11, the drawn transfers, and empty cells 0 空针",
  );
  const otherEmpty = parseKnitCode({
    model: "Other",
    needles: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    matrix: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [0, 2, 0, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    ],
  });
  assert(
    knitCodeCaption(otherEmpty) ===
      "前床 1（红）一行，换后床新开一行 2（绿）；空位为 0。列是物理针 0–11。" &&
      !knitCodeCaption(otherEmpty).includes("矫正稿"),
    "a model outside the official tables does not get the draft note",
  );
  {
    const decreaseObj = parseColoredObj(readFileSync(join(decDir, "decrease_cylinder_KnittingStitches.obj"), "utf8"));
    const decreaseStitches = decreaseObj.faces.map((face, index) => ({ index, verts: face.verts }));
    const decreaseLayout = parseFacesRingLayout(readFileSync(join(decDir, "decrease_cylinder_faces_ring_layout.json"), "utf8"));
    facesRingChunksFromStitches(decreaseStitches, {
      nRings: decreaseLayout.nFacesRing,
      termCounts: decreaseLayout.termCounts,
      ringTypes: decreaseLayout.ringTypes,
      colors: decreaseLayout.colors,
    });
    const decreaseBedMap = parseExcelReadableMap(readFileSync(join(decDir, "decrease_cylinder_bed.xls")));
    const decreaseBind = bindKnitCodeStitches(decreaseKnit, decreaseBedMap, decreaseStitches, null);
    const plainF3 = decreaseKnit.rows.find((row) => row.label.startsWith("第3环 前床  F0→F3"));
    const turnF3 = decreaseKnit.rows.find((row) => row.label.startsWith("第3环 前床  F3（"));
    const spanA = decreaseBind.byKey.get(`${plainF3.index},${needleCol(2)}`);
    const spanB = decreaseBind.byKey.get(`${plainF3.index},${needleCol(3)}`);
    const splitA = decreaseBind.byKey.get(`${plainF3.index},${needleCol(3)}`);
    const splitB = decreaseBind.byKey.get(`${turnF3.index},${needleCol(3)}`);
    const shared = new Map();
    for (const stitch of decreaseBind.byKey.values()) shared.set(stitch.index, (shared.get(stitch.index) || 0) + 1);
    assert(
      decreaseBind.bedTokens === 148 &&
        decreaseBind.knitCells === 148 &&
        decreaseBind.unmatched.length === 0 &&
        decreaseBind.byKey.size === 148 &&
        spanA &&
        spanB &&
        spanA.index === spanB.index &&
        plainF3.cells[needleCol(0)] === 1 &&
        plainF3.cells[needleCol(3)] === 1 &&
        turnF3.cells[needleCol(3)] === 1 &&
        turnF3.cells.filter((code) => code === 1 || code === 11).length === 1 &&
        splitA &&
        splitB &&
        splitA.index !== splitB.index &&
        [...shared.values()].some((count) => count > 1),
      `Decrease knitting code binds the 148 knit cells: ${JSON.stringify(decreaseBind.unmatched)}`,
    );
  }
  assert(
    decreaseShown.length === 107 &&
      decreaseShown[106].row === decreaseKnit.rows[0] &&
      decreaseShown[106].rowIndex === 0 &&
      decreaseShown[106].row.label === "开头 1" &&
      decreaseShown[72].row === decreaseKnit.rows[34] &&
      decreaseShown[72].rowIndex === 34 &&
      decreaseShown[72].row.winding === "ccw" &&
      needlesOf(decreaseShown[72].row) === "1,1,1,1,1,1,1,1,1,1,1,1" &&
      decreaseShown[71].row === decreaseKnit.rows[35] &&
      decreaseShown[71].row.cells[needleCol(0)] === 13 &&
      decreaseShown[71].row.cells[2] === 0 &&
      decreaseShown[0].row === decreaseKnit.rows[106] &&
      decreaseShown[0].row.winding === "ccw" &&
      cwFront?.winding === "cw" &&
      cwFront.cells[needleCol(3)] === 11 &&
      knitCellTravel(decreaseKnit.rows[34].winding, 1)?.text === "向右" &&
      knitCellTravel(decreaseKnit.rows[34].winding, 1)?.arrow === "→" &&
      knitCellTravel(decreaseKnit.rows[35].winding, 2)?.text === "向左" &&
      knitCellTravel(decreaseKnit.rows[35].winding, 12)?.text === "向左" &&
      knitCellTravel(decreaseKnit.rows[35].winding, 2)?.arrow === "←" &&
      knitCellTravel(decreaseKnit.rows[35].winding, decreaseKnit.rows[35].cells[2]) == null &&
      knitCellTravel(cwFront.winding, cwFront.cells[needleCol(3)])?.text === "向左" &&
      knitCellTravel(cwFront.winding, 1)?.text === "向左" &&
      knitCellTravel(cwFront.winding, 1)?.arrow === "←" &&
      knitCellTravel(cwBack.winding, cwBack.cells[needleCol(9)])?.text === "向右" &&
      skipFront.cells[needleCol(4)] === 11 &&
      knitCellTravel(skipFront.winding, skipFront.cells[needleCol(4)])?.text === "向右",
    "Decrease knitting code draws the opening under the body, and cw front goes left",
  );
  const parsed = parseColoredObj(readFileSync(join(decDir, "decrease_cylinder_KnittingStitches.obj"), "utf8"));
  assert(parsed.verts.length === 545 && parsed.faces.length === 139, "Decrease Cylinder is the SingaLab stitchmesh");
  const ySpan = parsed.verts.reduce(
    (acc, vert) => ({ min: Math.min(acc.min, vert.y), max: Math.max(acc.max, vert.y) }),
    { min: Infinity, max: -Infinity },
  );
  assert(ySpan.min > -0.1 && ySpan.max > 39.9 && ySpan.max < 40.1, "Decrease Cylinder stands with its height along Y");
  const layout = parseFacesRingLayout(readFileSync(join(decDir, "decrease_cylinder_faces_ring_layout.json"), "utf8"));
  const stitches = parsed.faces.map((face, index) => ({ index, verts: face.verts }));
  const chunks = facesRingChunksFromStitches(stitches, {
    nRings: layout.nFacesRing,
    termCounts: layout.termCounts,
    ringTypes: layout.ringTypes,
    colors: layout.colors,
  });
  assert(
    chunks.length === 5 && chunks.map((chunk) => chunk.faces.length).join(",") === "23,23,61,18,14",
    "Decrease Cylinder faces ring is the exported 5 rings",
  );
  const decreaseCols = parseColsResample({
    fieldText: readFileSync(join(decDir, "decrease_cylinder_cols_resample_field.obj"), "utf8"),
    xls: readFileSync(join(decDir, "decrease_cylinder_cols_resample.xls")),
  });
  assert(
    decreaseCols.length === 23 &&
      decreaseCols.every((col, i) => col.col === i) &&
      decreaseCols.filter((col) => col.type === "SHORT_BEGIN").length === 9 &&
      decreaseCols.filter((col) => col.type === "FULL").length === 14 &&
      decreaseCols.every((col) => col.points.length >= 2 && col.points.every((p, k) => k === 0 || p.y > col.points[k - 1].y)),
    "cols_resample is 23 side edges; 9 SHORT_BEGIN and 14 FULL climb",
  );
  const nearestVert = (point) => {
    let best = Infinity;
    for (const vert of parsed.verts) {
      const d = Math.hypot(point.x - vert.x, point.y - vert.y, point.z - vert.z);
      if (d < best) best = d;
    }
    return best;
  };
  assert(
    decreaseCols.every((col) => col.points.every((point) => nearestVert(point) < 1e-6)),
    "Decrease Cylinder cols_resample points sit on stitchmesh vertices",
  );
  const faceEdges = (face) => {
    const hit = new Set();
    for (const vert of face.verts) {
      decreaseCols.forEach((col, index) => {
        if (col.points.some((point) => Math.hypot(point.x - vert.x, point.y - vert.y, point.z - vert.z) < 1e-6)) hit.add(index);
      });
    }
    return hit;
  };
  assert(
    parsed.faces.every((face) => faceEdges(face).size >= 2),
    "each Decrease Cylinder stitch meets cols_resample side edges",
  );
  const decreaseBed = parseExcelReadableMap(readFileSync(join(decDir, "decrease_cylinder_bed.xls")));
  assert(
    decreaseBed.source === "excel" && decreaseBed.sheet === "bed" && decreaseBed.bedsHeader === "此刻活针",
    "Decrease Cylinder right-hand map is the excel bed chart",
  );
  assert(
    decreaseBed.needleCols.length === 24 && decreaseBed.colMin === 0 && decreaseBed.colMax === 23,
    "Decrease Cylinder bed chart width is the widest course (24 columns)",
  );
  const decreaseTxt = readFileSync(join(decDir, "decrease_cylinder_bed.txt"), "utf8");
  assert(
    decreaseTxt.includes("course 0 R  start F0  end B1  （23 针）") &&
      decreaseTxt.includes("course 1 R  start F0  end B1  （23 针）") &&
      decreaseTxt.includes("course 2 R  start F0  end F3  （5 针）") &&
      decreaseTxt.includes("course 3 L  start F3  end B0  （5 针）") &&
      decreaseTxt.includes("course 6 R  start F4  end B9  （9 针）") &&
      decreaseTxt.includes("表宽 24") &&
      decreaseTxt.includes("第一环落座之后 N=23，窗 F12[0…11] / B11[1…11]。") &&
      decreaseTxt.includes("第五环结束 N=14，窗 F7[0…6] / B7[0…6]。") &&
      decreaseTxt.includes("5 环都在这一张表上。"),
    "Decrease Cylinder courses are the generator report",
  );
  const ring0 = decreaseBed.rows[0];
  const ring0Knit = ring0.cells.filter((cell) => cell.token);
  const ring0Seq = ring0Knit.map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ");
  assert(
    ring0.dir === "R" &&
      ring0.beds === "0针 · 前空 · 后空" &&
      ring0Seq ===
        "F·@F0 F·@F1 F·@F2 F·@F3 F·@F4 F·@F5 F·@F6 F·@F7 F·@F8 F·@F9 F·@F10 F·@F11 B·@B11 B·@B10 B·@B9 B·@B8 B·@B7 B·@B6 B·@B5 B·@B4 B·@B3 B·@B2 B·@B1" &&
      ring0Knit.every((cell) => cell.col === (cell.bed === "F" ? cell.phys : 23 - cell.phys)),
    "ring 0 knits F0–F11 then B11–B1 on an empty bed",
  );
  const decreaseFn = mainSrc.slice(mainSrc.indexOf("async function loadDecreaseCylinder"), mainSrc.indexOf("async function loadIncreaseCylinder"));
  assert(decreaseFn.includes("openPublishedSample") && mainSrc.includes("sampleEntry"), "Decrease Cylinder loads the cols xls as bytes");
  assert(decreaseFn.includes("前床 F0–F11") && decreaseFn.includes("后床 B11–B1"), "Decrease Cylinder status quotes the seated bed");
  assert(mainSrc.includes("isDecreaseCylinderBedChart"), "the excel map loader recognizes the Decrease Cylinder bed chart");
  assert(!/root\.rotation|camera\.up/.test(decreaseFn), "Decrease Cylinder does not rotate the viewer");
}
{
  assert(
    html.includes('id="load-increase-cylinder"') &&
      html.includes("Increase Cylinder") &&
      mainSrc.includes("increase-cylinder.json") &&
      mainSrc.includes("loadIncreaseCylinder"),
    "Open menu loads Increase Cylinder in the existing chooser",
  );
  const data = JSON.parse(readFileSync(join(sampleDir, "increase-cylinder.json"), "utf8"));
  assert(data.name === "Increase Cylinder" && data.outputs?.length === 1, "Increase Cylinder manifest is one sample");
  assert(data.outputs[0].label === "Increase Cylinder", "chooser label stays Increase Cylinder");
  const rels = collectManifestRefs(data).join("\n");
  assert(
    rels.includes("increase/increase_cylinder_KnittingStitches.obj") &&
      rels.includes("increase/increase_cylinder_cols_resample_field.obj") &&
      rels.includes("increase/increase_cylinder_cols_resample.xls") &&
      rels.includes("increase/increase_cylinder_faces_ring_layout.json") &&
      rels.includes("increase/increase_cylinder_bed.xls") &&
      rels.includes("increase/increase_cylinder_knitcode.json") &&
      !/knitout|faces_ring0|standrad_cylinder|decrease_cylinder|readable_map/i.test(rels),
    "Increase Cylinder binds its own stitchmesh, cols_resample, faces ring, bed chart, and knitting code",
  );
  const incDir = join(sampleDir, "increase");
  const entries = [
    { name: "manifest.json", path: "sample/manifest.json", text: JSON.stringify(data) },
    ...collectManifestRefs(data).map((rel) => {
      const abs = join(sampleDir, rel);
      const name = rel.split("/").pop();
      if (/\.xlsx?$/i.test(rel)) return { name, path: `sample/${rel}`, buffer: readFileSync(abs) };
      return { name, path: `sample/${rel}`, text: readFileSync(abs, "utf8") };
    }),
  ];
  const proj = projectFromManifest(data, indexFiles(entries), "sample/manifest.json");
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, "Increase Cylinder resolves without borrowing other samples");
  const out = proj.outputs[0];
  assert(out.label === "Increase Cylinder", "output label is Increase Cylinder");
  assert(
    isIncreaseCylinderBedChart(out.readableMapFile?.name || "") && !out.readableMapTxtFile,
    "Increase Cylinder right-hand map is its own bed chart",
  );
  assert(
    /increase_cylinder_cols_resample_field\.obj$/i.test(out.colsResampleFile?.name || "") &&
      /increase_cylinder_cols_resample\.xls$/i.test(out.colsResampleXlsFile?.name || "") &&
      /increase_cylinder_faces_ring_layout\.json$/i.test(out.facesRingLayoutFile?.name || ""),
    "Increase Cylinder uses its own cols_resample field, xls, and faces ring",
  );
  const parsed = parseColoredObj(readFileSync(join(incDir, "increase_cylinder_KnittingStitches.obj"), "utf8"));
  assert(parsed.verts.length === 516 && parsed.faces.length === 133, "Increase Cylinder is the SingaLab stitchmesh");
  const ySpan = parsed.verts.reduce(
    (acc, vert) => ({ min: Math.min(acc.min, vert.y), max: Math.max(acc.max, vert.y) }),
    { min: Infinity, max: -Infinity },
  );
  assert(ySpan.min > -0.1 && ySpan.max > 39.9 && ySpan.max < 40.1, "Increase Cylinder stands with its height along Y");
  const layout = parseFacesRingLayout(readFileSync(join(incDir, "increase_cylinder_faces_ring_layout.json"), "utf8"));
  const stitches = parsed.faces.map((face, index) => ({ index, verts: face.verts }));
  const chunks = facesRingChunksFromStitches(stitches, {
    nRings: layout.nFacesRing,
    termCounts: layout.termCounts,
    ringTypes: layout.ringTypes,
    colors: layout.colors,
  });
  assert(
    chunks.length === 5 && chunks.map((chunk) => chunk.faces.length).join(",") === "14,14,18,65,22",
    "Increase Cylinder faces ring is the exported 5 rings",
  );
  const increaseCols = parseColsResample({
    fieldText: readFileSync(join(incDir, "increase_cylinder_cols_resample_field.obj"), "utf8"),
    xls: readFileSync(join(incDir, "increase_cylinder_cols_resample.xls")),
  });
  assert(
    increaseCols.length === 22 &&
      increaseCols[0].type === "FULL" &&
      increaseCols.every((col, i) => col.col === i && col.points.length >= 2 && col.points.every((p, k) => k === 0 || p.y > col.points[k - 1].y)),
    "cols_resample is 22 side-edge polylines climbing the cone",
  );
  const nearestVert = (point) => {
    let best = Infinity;
    for (const vert of parsed.verts) {
      const d = Math.hypot(point.x - vert.x, point.y - vert.y, point.z - vert.z);
      if (d < best) best = d;
    }
    return best;
  };
  assert(
    increaseCols.every((col) => col.points.every((point) => nearestVert(point) < 1e-6)),
    "Increase Cylinder cols_resample points sit on stitchmesh vertices",
  );
  const faceEdges = (face) => {
    const hit = new Set();
    for (const vert of face.verts) {
      increaseCols.forEach((col, index) => {
        if (col.points.some((point) => Math.hypot(point.x - vert.x, point.y - vert.y, point.z - vert.z) < 1e-6)) hit.add(index);
      });
    }
    return hit;
  };
  assert(
    parsed.faces.every((face) => faceEdges(face).size >= 2),
    "each Increase Cylinder stitch meets cols_resample side edges",
  );
  const increaseBed = parseExcelReadableMap(readFileSync(join(incDir, "increase_cylinder_bed.xls")));
  assert(
    increaseBed.source === "excel" && increaseBed.sheet === "bed" && increaseBed.bedsHeader === "此刻活针",
    "Increase Cylinder right-hand map is the excel bed chart",
  );
  assert(
    increaseBed.needleCols.length === 24 && increaseBed.colMin === 0 && increaseBed.colMax === 23,
    "Increase Cylinder bed chart width is the widest course (24 columns)",
  );
  const increaseTxt = readFileSync(join(incDir, "increase_cylinder_bed.txt"), "utf8");
  assert(
    increaseTxt.includes("course 0 R  start F0  end B0  （14 针）") &&
      increaseTxt.includes("course 2 R  start F0  end B-1  （21 针）") &&
      increaseTxt.includes("第一环落座之后 N=14，窗 F7[0…6] / B7[0…6]。") &&
      increaseTxt.includes("第二环结束 N=18，窗 F9[0…8] / B9[0…8]。") &&
      increaseTxt.includes("第五环结束 N=22，窗 F11[0…10] / B11[0…10]。") &&
      increaseTxt.includes("表宽 24") &&
      increaseTxt.includes("每一环的第一针都在 F0。后一环不重新落座，第一针是前一环结束之后沿本行方向的下一针。加减针数是该项的 n_extra。") &&
      increaseTxt.includes("5 环都在这一张表上。"),
    "Increase Cylinder courses are the generator report",
  );
  const ring0 = increaseBed.rows[0];
  const ring0Knit = ring0.cells.filter((cell) => cell.token);
  const ring0Seq = ring0Knit.map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ");
  assert(
    ring0.dir === "R" &&
      ring0.beds === "0针 · 前空 · 后空" &&
      ring0Seq === "F·@F0 F·@F1 F·@F2 F·@F3 F·@F4 F·@F5 F·@F6 B·@B6 B·@B5 B·@B4 B·@B3 B·@B2 B·@B1 B·@B0" &&
      ring0Knit.every((cell) => cell.col === (cell.bed === "F" ? cell.phys : 21 - cell.phys)),
    "ring 0 knits F0–F6 then B6–B0 on an empty bed",
  );
  const increaseFn = mainSrc.slice(mainSrc.indexOf("async function loadIncreaseCylinder"), mainSrc.indexOf("async function loadSample"));
  assert(increaseFn.includes("openPublishedSample") && mainSrc.includes("arrayBuffer"), "Increase Cylinder loads the cols xls as bytes");
  assert(
    increaseFn.includes("前床 F0–F6") && increaseFn.includes("后床 B6–B0") && increaseFn.includes("表宽 24"),
    "Increase Cylinder status quotes the seated bed",
  );
  assert(mainSrc.includes("isIncreaseCylinderBedChart"), "the excel map loader recognizes the Increase Cylinder bed chart");
  assert(!/root\.rotation|camera\.up/.test(increaseFn), "Increase Cylinder does not rotate the viewer");
}
assert(!html.includes('class="actions"'), "Folder / Files / Sample are not a row of top-bar buttons");
assert(mainSrc.includes("setOpenMenu") && mainSrc.includes("open-menu-list"), "main wires the Open dropdown");
assert(html.includes('id="map-pane"') && html.includes('id="map-canvas"'), "right pane is the readable_map canvas");
{
  const stageHtml = html.slice(html.indexOf('id="stage-3d"'), html.indexOf('id="map-pane"'));
  const dockHtml = html.slice(html.indexOf('class="display-bar"'), html.indexOf('id="status"'));
  assert(stageHtml.includes('id="toggle-knit-bed"') && stageHtml.includes("床位") && stageHtml.includes("Bed"), "knit-bed switch sits on the 3D stitchmesh view");
  assert(/id="toggle-knit-bed"[^>]*aria-pressed="false"/.test(stageHtml), "knit-bed switch defaults off");
  assert(!dockHtml.includes("toggle-knit-bed"), "knit-bed switch does not join the Base / Warp / Stitch dock");
}
assert(mainSrc.includes("setShowKnitBed") && mainSrc.includes("knitBedsByFace") && mainSrc.includes("#toggle-knit-bed"), "main wires the knit-bed switch from the loaded sheet");
assert(viewerSrc.includes("showKnitBed = false") && viewerSrc.includes("KNIT_BED_RGB") && viewerSrc.includes('bed === "FB"'), "viewer recolors stitches by knit bed only while the switch is on");
assert(html.includes('id="map-mode-readable"') && html.includes('id="map-mode-knit"') && html.includes("生长图") && html.includes("编织码"), "map panel toggles between the readable map and knitting code");
assert(/id="map-mode-readable"[^>]*aria-pressed="true"/.test(html), "readable map is the default panel mode");
assert(/id="map-mode-knit"[^>]*disabled/.test(html), "knitting code starts unavailable");
assert(mainSrc.includes('mapMode = "readable"') && mainSrc.includes("此 sheet 暂无编织码") && mainSrc.includes("parseKnitCode"), "opening a sheet stays on the readable map and disables knitting code when the sheet has none");
assert(
  mainSrc.includes("knitCodeDisplayRows") &&
    mainSrc.includes("knitCodeInitialScrollTop") &&
    mainSrc.includes("knitCodeCaption") &&
    mainSrc.includes("knitCodeLegend") &&
    mainSrc.includes("pinKnitCodeScroll") &&
    mainSrc.includes("knitCellTravel(row.winding, code, row)") &&
    mainSrc.includes("knitCellTravel(row ? row.winding : button.dataset.winding, Number(button.dataset.code), row)") &&
    mainSrc.includes("knitCellTravel(row ? row.winding : item.winding, cell.code, row)") &&
    mainSrc.includes("bindKnitCodeStitches") &&
    mainSrc.includes("highlightKnitCodeForPick") &&
    mainSrc.includes('knitDir.id = "knit-dir"') &&
    !mainSrc.includes("向右") &&
    !mainSrc.includes("向左"),
  "every knitting-code table is drawn bottom-up and opens on the first rings",
);
assert(
  mainSrc.includes("knitTableColumns") &&
    mainSrc.includes("knitTableCells") &&
    mainSrc.includes("spacer.textContent = cell.text") &&
    mainSrc.includes("cell.fill") &&
    mainSrc.includes("KNIT_FUNCTION_RAIL_NOTE") &&
    mainSrc.includes('td.className = cell.role === "gap" ? "gap" : "fn"') &&
    mainSrc.includes('className = "rail-cell"') &&
    html.includes(KNIT_FUNCTION_RAIL_NOTE) &&
    html.includes('id="knit-rail-note"'),
  "the knitting-code renderer paints DAT-colored function numbers around the matrix",
);
assert(html.includes('id="map-phys"') && html.includes("物理针"), "map toolbar has a physical-needle toggle");
assert(/id="map-phys"[^>]*aria-pressed="false"/.test(html), "physical-needle toggle starts off");
assert(html.includes('id="pane-switch"') && html.includes('id="pane-map"'), "narrow screens can tab between 3D and Map");
assert(mainSrc.includes("ReadableMapView") && mainSrc.includes("buildReadableMapGrid"), "main mounts the 2D map");
assert(mainSrc.includes("parseExcelReadableMap") && mainSrc.includes("step4-ring0"), "main labels the ring0 sheet in the map header");
assert(mainSrc.includes("parseStitchMapBind") && mainSrc.includes("applyStitchMapBind"), "main loads desktop stitch_map_bind.json");
assert(mainSrc.includes("highlightKeysForStitch") && mainSrc.includes("setPickHighlight") && mainSrc.includes("ensureVisible"), "click lights bound map cells and pans them into view");
assert(mainSrc.includes("onCellPick") && mainSrc.includes("onMapCellPick") && mainSrc.includes("stitchForMapCell"), "map click reverse-selects the bound stitch");
assert(
  mainSrc.includes("stitchForMapCell(hit.row, hit.col, stitchMapBind(), stitches, scene?.readableMap)"),
  "map click passes the sheet so an inserted recenter row is not a bind row",
);
assert(mainSrc.includes("paintStitchPick(stitch)") && mainSrc.includes("isTransferDir") && mainSrc.includes("isFlipDir"), "map knit pick reuses paintStitchPick; X/X+ and Flip do not");
assert(
  mainSrc.includes("showPhysNeedle") && mainSrc.includes("formatPhysicalNeedle") && mainSrc.includes("formatPhysicalNeedles") && mainSrc.includes("#map-phys"),
  "the physical-needle toggle reads recorded bed and phys",
);
assert(!mainSrc.includes("excelMapAsBindMap"), "do not pair Excel cells in generation order");
assert(mainSrc.includes("dataset.mapCells"), "chip records the bound map cell keys for the pick");
assert(mainSrc.includes("paintStitchPick") && mainSrc.includes("pickedStitch"), "map pick highlight follows the stitch chip");
assert(mainSrc.includes("narrow-split") && mainSrc.includes("max-width: 719px"), "wide layout splits; phone uses a pane toggle");
const mapViewSrc = readFileSync(join(root, "src", "map-view.js"), "utf8");
assert(mapViewSrc.includes("pickHighlight") && mapViewSrc.includes("ensureVisible") && mapViewSrc.includes("panToKeepRectVisible"), "map view can outline a pick and ensureVisible");
assert(mapViewSrc.includes("hitTest") && mapViewSrc.includes("onCellPick") && mapViewSrc.includes("MAP_CLICK_SLOP"), "map view hit-tests cells and ignores pan/pinch");
assert(mapViewSrc.includes("isTransferDir"), "Excel view marks X/X+ rows as transfer / not stitch");
assert(mapViewSrc.includes("setShowPhysicalNeedles") && mapViewSrc.includes("physicalNeedleGlyph"), "physical mode replaces the cell symbol");
assert(mainSrc.includes("setShowPhysicalNeedles(showPhysNeedle)"), "the toolbar toggle redraws cells as bed plus physical needle");
const readableSrc = readFileSync(join(root, "src", "readable-map.js"), "utf8");
assert(readableSrc.includes("mapCellsForStitch"), "Excel pick uses stitch_map_bind cells");
assert(readableSrc.includes("stitchForMapCell") && readableSrc.includes("highlightKeysForMapCell"), "reverse lookup expands multi-cell terms");
assert(!readableSrc.includes("every occupied cell in that needle column"), "column-wide Excel fallback is gone");

const css = readFileSync(join(root, "src", "style.css"), "utf8");
assert(/\.dock\s*\{[^}]*overflow:\s*visible/.test(css), "dock does not clip the upward Base menu");
assert(/\.dyn-controls\s*\{[^}]*overflow-y:\s*auto/.test(css), "slider stack still scrolls inside the dock");
assert(/--touch:\s*44px/.test(css), "toggle / menu hit targets stay at least 44px");
assert(/--dual-h:\s*36px/.test(css) && /--track-h:\s*4px/.test(css), "mobile dual sliders are skinny");
assert(/--thumb:\s*28px/.test(css), "slider handles stay large enough to grab");
assert(css.includes(".open-menu") && css.includes(".open-menu-list"), "Open control is a dropdown, not a 3-column grid");
assert(!/\.actions\s*\{/.test(css), "old .actions button row is gone");
assert(
  css.includes("chrome-collapsed") && /body\.chrome-collapsed \.dock\s*\{[^}]*display:\s*none/.test(css),
  "collapsed chrome hides the dock",
);
assert(
  /body\.chrome-collapsed \.topbar \.brand/.test(css) && css.includes(".sheet-actions"),
  "collapsed chrome keeps Open and Export together and hides the title",
);
assert(css.includes(".stage canvas") && css.includes("width: 100%") && css.includes("height: 100%"), "canvas CSS fills the stage");
assert(css.includes(".split") && css.includes(".map-pane") && css.includes("narrow-split"), "layout is a left-right split with a narrow fallback");
assert(
  html.includes('id="pane-splitter"') &&
    html.includes('role="separator"') &&
    html.includes('aria-orientation="vertical"'),
  "side-by-side panes have a vertical splitter",
);
{
  const stageAt = html.indexOf('id="stage-3d"');
  const gripAt = html.indexOf('id="pane-splitter"');
  const mapAt = html.indexOf('id="map-pane"');
  assert(stageAt > 0 && gripAt > stageAt && mapAt > gripAt, "the splitter is the divider between the 3D stage and the map pane");
}
assert(/id="pane-splitter"[^>]*\shidden\b/.test(html), "the splitter stays hidden until both panes are side by side");
assert(
  mainSrc.includes("#pane-splitter") &&
    mainSrc.includes("mesh-preview.pane-split") &&
    mainSrc.includes("is-side-by-side") &&
    mainSrc.includes("const PANE_SPLIT_MIN_PX = 260") &&
    mainSrc.includes("const PANE_SPLIT_DEFAULT = 0.5") &&
    mainSrc.includes("localStorage.getItem") &&
    mainSrc.includes("localStorage.setItem") &&
    mainSrc.includes("paneSplitter.hidden = !sideBySide"),
  "dragging the divider resizes the side-by-side panes and remembers the ratio",
);
assert(
  css.includes(".pane-splitter") &&
    css.includes("cursor: col-resize") &&
    css.includes("touch-action: none") &&
    css.includes("--pane-min: 260px") &&
    css.includes("--split-left: 50%") &&
    css.includes("flex: 0 0 var(--split-left)") &&
    /body\.narrow-split \.pane-splitter\s*\{[^}]*display:\s*none/.test(css),
  "the divider is grabbable on the even official split, and the phone layout hides it",
);
assert(css.includes(".stitch-pick") && css.includes(".hud-chips"), "stitch readout is a HUD chip under the mesh label");
assert(
  css.includes(".knit-dir") && /\.knit-dir\.is-none \.knit-dir-arrow\s*\{[^}]*display:\s*none/.test(css),
  "operation rows hide the travel arrow",
);
assert(
  css.includes('.knit-grid td.fn[data-slot="mark"]') &&
    css.includes("background: #3a3428") &&
    css.includes("background: #5c6d84") &&
    !css.includes("background: #243044") &&
    !/\.knit-grid td\.fn\[[^\]]+\]\s*\{[^}]*#000000/.test(css) &&
    !/\.knit-grid td\.gap\s*\{[^}]*#000000/.test(css),
  "gaps stay gray and function number colors are not a fixed knit-code 0 fill",
);
assert(css.includes("#map-phys") && css.includes('.map-zoom .fit[aria-pressed="true"]'), "physical-needle toggle has a pressed state");
assert(
  html.includes('id="knit-guide"') &&
    html.includes("说明") &&
    /id="knit-guide"[^>]*hidden/.test(html) &&
    /id="knit-guide"[^>]*aria-pressed="true"/.test(html) &&
    mainSrc.includes("setKnitGuideVisible") &&
    mainSrc.includes("knitGuideVisible = true") &&
    mainSrc.includes("guide-hidden") &&
    css.includes(".knit-code.guide-hidden .knit-head") &&
    css.includes(".knit-code.guide-hidden #knit-legend") &&
    css.includes(".knit-code.guide-hidden .knit-grid .idx") &&
    css.includes(".knit-code.guide-hidden .knit-grid .desc") &&
    css.includes("--knit-fit: min(1, var(--knit-scale))") &&
    css.includes("--knit-fit: var(--knit-scale)"),
  "knitting code can hide the left gutter and the function notes together, and the phone zoom scale stays",
);

assert(aspectFromSize(800, 400) === 2, "wide stage is aspect 2, not the constructor default 1");
assert(aspectFromSize(390, 844) === 390 / 844, "phone portrait uses true canvas aspect");
assert(displayedSize({ clientWidth: 800, clientHeight: 400 }).width === 800, "displayedSize reads the CSS box");
assert(displayedSize({ getBoundingClientRect: () => ({ width: 390.4, height: 511.6 }) }).height === 512, "displayedSize rounds the painted box");
assert(
  !drawingMatchesDisplay(800, 800, 800, 400, 1),
  "tall drawing buffer in a short CSS box is the squash bug",
);
assert(drawingMatchesDisplay(800, 400, 800, 400, 1), "matched buffer and CSS box is not stretched");
assert(
  needsViewportSync({ cssWidth: 800, cssHeight: 400, aspect: 1, bufferWidth: 800, bufferHeight: 800, pixelRatio: 1 }),
  "stale aspect=1 or mismatched buffer must resync",
);
assert(
  !needsViewportSync({ cssWidth: 800, cssHeight: 400, aspect: 2, bufferWidth: 800, bufferHeight: 400, pixelRatio: 1 }),
  "matching aspect and buffer is clean",
);

{
  const ring0Path = join(cylDir, "iteration_0_cut_readable_map_step4_ring0.xls");
  const ring0Bytes = readFileSync(ring0Path);
  const ring0Hash = createHash("sha256").update(ring0Bytes).digest("hex");
  assert(
    ring0Hash === "13dbf950637420a31f626be8b4d6550328b95403bfc4d6dcc9fd96c03cf2b2d8",
    "frozen iteration_0 step4-ring0 xls bytes stay",
  );
  const ring0 = parseExcelReadableMap(ring0Bytes);
  assert(ring0.sheet === "step4-ring0" && ring0.rows.length === 160, `step4 sheet is 160 rows, got ${ring0.sheet} ${ring0.rows.length}`);
}

{
  assert(
    html.includes('id="load-dense-standrad-cylinder"') &&
      html.includes("Dense Standrad Cylinder") &&
      mainSrc.includes("dense-standrad-cylinder.json") &&
      mainSrc.includes("loadDenseStandradCylinder") &&
      mainSrc.includes('setSheetQuery("dense-standrad-cylinder")'),
    "Open menu loads Dense Standrad Cylinder in the existing chooser",
  );
  const data = JSON.parse(readFileSync(join(sampleDir, "dense-standrad-cylinder.json"), "utf8"));
  assert(data.name === "Dense Standrad Cylinder" && data.outputs?.length === 1, "Dense Standrad Cylinder manifest is one sample");
  assert(data.outputs[0].label === "Dense Standrad Cylinder", "chooser label stays Dense Standrad Cylinder");
  const rels = collectManifestRefs(data).join("\n");
  assert(
    rels.includes("dense-standrad/dense_standrad_cylinder_KnittingStitches.obj") &&
      rels.includes("dense-standrad/dense_standrad_cylinder_cols_resample_field.obj") &&
      rels.includes("dense-standrad/dense_standrad_cylinder_cols_resample.xls") &&
      rels.includes("dense-standrad/dense_standrad_cylinder_faces_ring_layout.json") &&
      rels.includes("dense-standrad/dense_standrad_cylinder_bed.xls") &&
      rels.includes("dense-standrad/dense_standrad_cylinder_knitcode.json") &&
      !/knitout|faces_ring0|\/standrad_cylinder|increase_cylinder|decrease_cylinder|thin_cylinder|fat_cylinder|readable_map/i.test(rels),
    "Dense Standrad Cylinder binds its own stitchmesh, cols_resample, faces ring, bed chart, and knitting code",
  );
  const denseDir = join(sampleDir, "dense-standrad");
  const entries = [
    { name: "manifest.json", path: "sample/manifest.json", text: JSON.stringify(data) },
    ...collectManifestRefs(data).map((rel) => {
      const abs = join(sampleDir, rel);
      const name = rel.split("/").pop();
      if (/\.xlsx?$/i.test(rel)) return { name, path: `sample/${rel}`, buffer: readFileSync(abs) };
      return { name, path: `sample/${rel}`, text: readFileSync(abs, "utf8") };
    }),
  ];
  const proj = projectFromManifest(data, indexFiles(entries), "sample/manifest.json");
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, "Dense Standrad Cylinder resolves without borrowing other samples");
  const out = proj.outputs[0];
  assert(out.label === "Dense Standrad Cylinder", "output label is Dense Standrad Cylinder");
  assert(
    isDenseStandradCylinderBedChart(out.readableMapFile?.name || "") && !out.readableMapTxtFile,
    "Dense Standrad Cylinder right-hand map is its own bed chart",
  );
  assert(
    /dense_standrad_cylinder_cols_resample_field\.obj$/i.test(out.colsResampleFile?.name || "") &&
      /dense_standrad_cylinder_cols_resample\.xls$/i.test(out.colsResampleXlsFile?.name || "") &&
      /dense_standrad_cylinder_faces_ring_layout\.json$/i.test(out.facesRingLayoutFile?.name || "") &&
      /dense_standrad_cylinder_knitcode\.json$/i.test(out.knitCodeFile?.name || ""),
    "Dense Standrad Cylinder uses its own cols_resample field, xls, faces ring, and knitting code",
  );
  const denseKnitPath = join(denseDir, "dense_standrad_cylinder_knitcode.json");
  const denseText = readFileSync(denseKnitPath, "utf8");
  assert(
    knitMatrixSuffixHash(denseKnitPath) === "98b00ea724e9a071aaab4f0bb8f2df4ab9f6f3409746787937677fb01d9e5bb4",
    "Dense Standrad knitting-code matrix bytes stay the opened plain-tube table",
  );
  const denseRaw = JSON.parse(denseText);
  const denseKnit = parseKnitCode(denseRaw);
  const denseShown = knitCodeDisplayRows(denseKnit);
  assert(
    denseKnit?.model === "Dense Standrad Cylinder" &&
      denseRaw.n_rows === 64 &&
      denseRaw.n_opening_rows === 34 &&
      denseRaw.n_body_rows === 30 &&
      denseRaw.n_cols === 35 &&
      denseKnit.rows.length === 64 &&
      denseKnit.needles.length === 25 &&
      denseKnit.needles.every((n, i) => n === i) &&
      denseKnit.columns.find((col) => col.needle === 0).needleIndex === 3 &&
      denseKnit.colors[0] === "#000000" &&
      denseKnit.colors[1] === "#FF0000" &&
      denseKnit.colors[2] === "#00FF00" &&
      denseKnit.colors[11] === "#FF67BD" &&
      denseKnit.colors[12] === "#906CB4" &&
      denseKnit.rows[34].label.startsWith("第1环 前床  F0→F24") &&
      denseKnit.rows[35].label.startsWith("第1环 后床  B24→B0") &&
      denseKnit.rows[63].label.startsWith("第15环 后床  B24→B0") &&
      denseKnit.rows.slice(0, 34).every((row) => row.bind === false && row.functionRails) &&
      denseKnit.rows.slice(34).every((row, index) => {
        const needles = needleSlice(denseKnit, row);
        return (
          row.bind === true &&
          row.functionRails == null &&
          row.cells.length === 35 &&
          needles.every((code) => code === (index % 2 === 0 ? 1 : 2)) &&
          row.cells[2] === 13 &&
          row.cells[28] === 13
        );
      }) &&
      !denseKnit.rows.slice(34).some((row) => needleSlice(denseKnit, row).includes(0)) &&
      denseKnit.rows.reduce((sum, row) => sum + row.cells.filter((code) => code === 11).length, 0) === 0 &&
      denseKnit.rows.reduce((sum, row) => sum + row.cells.filter((code) => code === 12).length, 0) === 0 &&
      !denseRaw.rules.row_turn.includes("每一行都算一次换行") &&
      denseRaw.rules.row_turn.includes("没有短行折返"),
    "Dense Standrad knitting code keeps the 30×25 plain tube and adds the width-25 opening",
  );
  assertShortRowTurnCodes(bodyNeedleTable(denseKnit), "Dense Standrad", { frame: true });
  assert(
    denseShown.length === 64 &&
      denseShown[0].row === denseKnit.rows[63] &&
      denseShown[0].rowIndex === 63 &&
      denseShown[63].row === denseKnit.rows[0] &&
      denseShown[63].rowIndex === 0 &&
      denseShown[63].row.label === "开头 1" &&
      denseShown[29].row === denseKnit.rows[34] &&
      denseShown[29].row.winding === "ccw" &&
      needleSlice(denseKnit, denseShown[29].row).every((code) => code === 1) &&
      denseRaw.row_winding.length === 64 &&
      denseRaw.row_winding.slice(34).every((winding) => winding === "ccw") &&
      denseKnit.rows.every((row, index) => row.winding === denseRaw.row_winding[index]) &&
      knitCellTravel(denseKnit.rows[34].winding, 1)?.text === "向右" &&
      knitCellTravel(denseKnit.rows[35].winding, 12)?.text === "向左" &&
      denseKnit.rows[35].cells[27] === 2 &&
      knitCellTravel(denseKnit.rows[35].winding, denseKnit.rows[35].cells[27])?.text === "向左" &&
      denseKnit.rows[36].cells[3] === 1 &&
      knitCellTravel(denseKnit.rows[36].winding, 11)?.text === "向右",
    "Dense Standrad knitting code draws the opening under the body",
  );
  assert(
    knitCodeCaption(denseKnit) ===
      `前床 1（红）一行，换后床新开一行 2（绿）；空位为 0。列是物理针 0–24。${BUNNY_FLIP_NOTE}${KNIT_OPENING_NOTE}` &&
      !knitCodeCaption(denseKnit).includes("无B0") &&
      !knitCodeCaption(denseKnit).includes("0–12") &&
      !knitCodeCaption(denseKnit).includes("每次换行") &&
      knitCodeLegend(denseKnit).map((item) => `${item.code}:${item.name}`).join("|") ===
        "1:1 前床平针|2:2 后床平针|0:0 空针",
    "Dense Standrad caption names needles 0–24 and does not claim an empty B0",
  );
  {
    const denseObj = parseColoredObj(readFileSync(join(denseDir, "dense_standrad_cylinder_KnittingStitches.obj"), "utf8"));
    const denseStitches = denseObj.faces.map((face, index) => ({ index, verts: face.verts }));
    const denseLayout = parseFacesRingLayout(readFileSync(join(denseDir, "dense_standrad_cylinder_faces_ring_layout.json"), "utf8"));
    facesRingChunksFromStitches(denseStitches, {
      nRings: denseLayout.nFacesRing,
      termCounts: denseLayout.termCounts,
      ringTypes: denseLayout.ringTypes,
      colors: denseLayout.colors,
    });
    const denseBedMap = parseExcelReadableMap(readFileSync(join(denseDir, "dense_standrad_cylinder_bed.xls")));
    const denseBind = bindKnitCodeStitches(denseKnit, denseBedMap, denseStitches, null);
    const denseF0 = denseBind.byKey.get("34,3");
    const denseBack = denseBind.byKey.get("35,27");
    const denseLive = liveKnitCount({ rows: denseKnit.rows.filter((row) => row.bind !== false) });
    assert(
      denseBind.bedTokens === denseLive &&
        denseBind.knitCells === denseLive &&
        denseBind.unmatched.length === 0 &&
        denseBind.byKey.size === denseLive &&
        denseLive === 750 &&
        denseF0?.index === 0 &&
        denseF0.ring === 0 &&
        denseF0.termInRing === 0 &&
        denseBack?.index === 25 &&
        denseBack.ring === 0 &&
        denseBack.termInRing === 25 &&
        denseBack.index !== denseF0.index,
      "Dense Standrad knitting code binds every knit cell, including the first back-bed stitch",
    );
  }
  assert(
    describeKnitCell(denseKnit, 34, 3) === "第1环 前床  F0→F24（床图 row 0 / course 0 R，逆时针向右） · 物理针 0 · 1 前床平针" &&
      describeKnitCell(denseKnit, 36, 3) === "第2环 前床  F0→F24（床图 row 1 / course 1 R，逆时针向右） · 物理针 0 · 1 前床平针" &&
      describeKnitCell(denseKnit, 35, 3) === "第1环 后床  B24→B0（床图 row 0 / course 0 R，逆时针向左） · 物理针 0 · 2 后床平针" &&
      describeKnitCell(denseKnit, 35, 27) === "第1环 后床  B24→B0（床图 row 0 / course 0 R，逆时针向左） · 物理针 24 · 2 后床平针",
    "a Dense knitting-code cell names its pass, physical needle, and code",
  );
  const parsed = parseColoredObj(readFileSync(join(denseDir, "dense_standrad_cylinder_KnittingStitches.obj"), "utf8"));
  assert(parsed.verts.length === 3000 && parsed.faces.length === 750, "Dense Standrad Cylinder is 3000 vertices and 750 faces");
  assert(parsed.faces.every((face) => face.indices.length === 4), "Dense Standrad Cylinder faces are quads");
  assert(
    parsed.verts.every((v) => v.r === 0.55 && v.g === 0.55 && v.b === 0.55),
    "Dense Standrad Cylinder vertex colors are plain-knit gray",
  );
  const ySpan = parsed.verts.reduce(
    (acc, vert) => ({ min: Math.min(acc.min, vert.y), max: Math.max(acc.max, vert.y) }),
    { min: Infinity, max: -Infinity },
  );
  assert(ySpan.min > -1e-6 && ySpan.max > 39.9 && ySpan.max < 40.1, "Dense Standrad Cylinder stands with its height along Y");
  const layout = parseFacesRingLayout(readFileSync(join(denseDir, "dense_standrad_cylinder_faces_ring_layout.json"), "utf8"));
  const stitches = parsed.faces.map((face, index) => ({ index, verts: face.verts }));
  const chunks = facesRingChunksFromStitches(stitches, {
    nRings: layout.nFacesRing,
    termCounts: layout.termCounts,
    ringTypes: layout.ringTypes,
    colors: layout.colors,
  });
  assert(
    chunks.length === 15 && chunks.every((chunk) => chunk.faces.length === 50),
    "Dense Standrad Cylinder is 15 rings of 50 terms",
  );
  assert(
    chunks.every((chunk) => chunk.faces.every((stitch) => stitch.termType === 0)),
    "Dense Standrad Cylinder is all plain knit",
  );
  const denseCols = parseColsResample({
    fieldText: readFileSync(join(denseDir, "dense_standrad_cylinder_cols_resample_field.obj"), "utf8"),
    xls: readFileSync(join(denseDir, "dense_standrad_cylinder_cols_resample.xls")),
  });
  assert(
    denseCols.length === 50 &&
      denseCols.every((col, i) => col.col === i && col.points.length === 16 && col.points.every((p, k) => k === 0 || p.y > col.points[k - 1].y)),
    "Dense Standrad Cylinder cols_resample is 50 side edges climbing the tube",
  );
  const excel = parseExcelReadableMap(readFileSync(join(denseDir, "dense_standrad_cylinder_bed.xls")));
  assert(
    excel.source === "excel" && excel.sheet === "bed" && excel.bedsHeader === "此刻活针",
    "Dense Standrad Cylinder right-hand map is the excel bed chart",
  );
  assert(
    excel.rows.length === 15 &&
      excel.needleCols.length === 50 &&
      excel.colMin === 0 &&
      excel.colMax === 49 &&
      excel.rows[0].dir === "R" &&
      excel.rows[0].beds === "0针 · 前空 · 后空" &&
      excel.rows.slice(1).every((row) => row.dir === "R" && row.beds === "50针 · 前25[0…24] · 后25[0…24]"),
    "Dense Standrad Cylinder bed chart width is the widest course (50 columns)",
  );
  const knitOf = (row) => row.cells.filter((cell) => cell.token);
  const ring0Seq = knitOf(excel.rows[0]).map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ");
  const expectRing0 = [
    ...Array.from({ length: 25 }, (_, i) => `F·@F${i}`),
    ...Array.from({ length: 25 }, (_, i) => `B·@B${24 - i}`),
  ].join(" ");
  assert(ring0Seq === expectRing0, "course 0 knits F0–F24 then B24–B0 on an empty bed");
  assert(
    excel.rows.every((row) => knitOf(row).length === 50 && knitOf(row).every((cell) => cell.kind === "plain")),
    "every Dense Standrad Cylinder course is 50 plain knits",
  );
  const denseTxt = readFileSync(join(denseDir, "dense_standrad_cylinder_bed.txt"), "utf8");
  assert(
    denseTxt.includes("course 0 R  start F0  end B0  （50 针）") &&
      denseTxt.includes("course 14 R  start F0  end B0  （50 针）") &&
      denseTxt.includes("第一环落座之后 N=50，窗 F25[0…24] / B25[0…24]。") &&
      denseTxt.includes("第15环结束 N=50，窗 F25[0…24] / B25[0…24]。") &&
      denseTxt.includes("表宽 50") &&
      denseTxt.includes("15 环都在这一张表上。"),
    "Dense Standrad Cylinder courses are the generator report",
  );
  const denseFn = mainSrc.slice(mainSrc.indexOf("async function loadDenseStandradCylinder"), mainSrc.indexOf("async function loadDecreaseCylinder"));
  assert(denseFn.includes("openPublishedSample") && mainSrc.includes("sampleEntry"), "Dense Standrad Cylinder loads the bed xls as bytes");
  assert(
    denseFn.includes("前床 F0–F24") && denseFn.includes("后床 B24–B0") && denseFn.includes("表宽 50") && denseFn.includes("15 环落座 50"),
    "Dense Standrad Cylinder status quotes the seated bed",
  );
  assert(mainSrc.includes("isDenseStandradCylinderBedChart"), "the excel map loader recognizes the Dense Standrad Cylinder bed chart");
  assert(!/root\.rotation|camera\.up/.test(denseFn), "Dense Standrad Cylinder does not rotate the viewer");
}

function walkKnitCodeFiles(dir, acc = []) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return acc;
  }
  for (const name of names) {
    const path = join(dir, name);
    if (name.endsWith("knitcode.json")) acc.push(path);
    else if (!name.includes(".")) walkKnitCodeFiles(path, acc);
  }
  return acc;
}

/** Why a cell's hover disagrees with the row, or "" when it matches. */
function markerTravelMismatch(knit) {
  for (const row of knit?.rows || []) {
    const kind = knitRowTravelKind(row);
    const expect = kind === "left" ? "向左" : kind === "right" ? "向右" : null;
    const wind = knitRowWinding(row.winding);
    for (const code of row.cells || []) {
      const travel = knitCellTravel(row.winding, code, row);
      if (code === 0) {
        if (travel != null) return `empty cell on ${row.label || row.index} shows ${travel.text}`;
        continue;
      }
      if (!wind) {
        if (travel != null) return `row ${row.label || row.index} has no winding but code ${code} shows ${travel.text}`;
        continue;
      }
      if (wind === "none") {
        if (travel?.text !== "操作行，无方向" || travel.kind !== "none" || travel.arrow != null) {
          return `operation code ${code} on ${row.label || row.index} shows ${travel?.text}`;
        }
        continue;
      }
      if (!expect) continue;
      if (knitCodeBed(code)) {
        const own = knitCellTravel(row.winding, code);
        if (travel?.text !== own?.text || travel?.arrow !== own?.arrow) {
          return `stitch ${code} on ${row.label || row.index} changed from ${own?.text} to ${travel?.text}`;
        }
        continue;
      }
      const arrow = expect === "向左" ? "←" : "→";
      if (travel?.text !== expect || travel.arrow !== arrow || travel.kind !== kind) {
        return `marker ${code} on ${row.label || row.index} shows ${travel?.text}, live stitches are ${expect}`;
      }
    }
  }
  return "";
}

function assertMarkerTravelFollowsRow() {
  const back = { winding: "ccw", cells: [0, 13, 2, 12, 116] };
  const backCw = { winding: "cw", cells: [13, 12, 116] };
  const front = { winding: "ccw", cells: [13, 1, 11, 117] };
  const frontCw = { winding: "cw", cells: [13, 1] };
  const mixed = { winding: "ccw", cells: [1, 2, 13] };
  const op = { winding: "none", cells: [13, 16, 20, 6] };
  assert(
    knitRowTravelKind(back) === "left" &&
      knitRowTravelKind(backCw) === "right" &&
      knitCellTravel("ccw", 13, back)?.text === "向左" &&
      knitCellTravel("ccw", 13, back)?.arrow === "←" &&
      knitCellTravel("ccw", 116, back)?.text === "向左" &&
      knitCellTravel("ccw", 2, back)?.text === "向左" &&
      knitCellTravel("ccw", 12, back)?.text === "向左" &&
      knitCellTravel("ccw", 1, back)?.text === "向右" &&
      knitCellTravel("ccw", 11, back)?.text === "向右" &&
      knitCellTravel("cw", 13, backCw)?.text === "向右" &&
      knitCellTravel("cw", 13, backCw)?.arrow === "→" &&
      knitCellTravel("cw", 116, backCw)?.text === "向右" &&
      knitCellTravel("cw", 1, backCw)?.text === "向左" &&
      knitCellTravel("ccw", 13, front)?.text === "向右" &&
      knitCellTravel("cw", 13, frontCw)?.text === "向左" &&
      knitCellTravel("ccw", 117, front)?.text === "向右" &&
      knitCellTravel("ccw", 13, mixed)?.text === "向右" &&
      knitCellTravel("cw", 13)?.text === "向左" &&
      knitCellTravel("ccw", 13)?.text === "向右" &&
      knitCellTravel("none", 13, op)?.text === "操作行，无方向" &&
      knitCellTravel("none", 16, op)?.text === "操作行，无方向" &&
      knitCellTravel("none", 2, op)?.text === "操作行，无方向" &&
      knitCellTravel("none", 13, op)?.arrow == null &&
      knitCellTravel("ccw", 0, back) == null,
    "a no-bed marker on a knit row follows that row's live stitches",
  );
  const files = walkKnitCodeFiles(sampleDir);
  assert(files.some((path) => path.endsWith("dense-thin/dense_thin_cylinder_knitcode.json")), "official knitcode tables include Dense Thin");
  for (const path of files) {
    const knit = parseKnitCode(JSON.parse(readFileSync(path, "utf8")));
    const mismatch = markerTravelMismatch(knit);
    assert(!mismatch, `${path.slice(sampleDir.length)} ${mismatch}`);
  }
  const dense = parseKnitCode(JSON.parse(readFileSync(join(sampleDir, "dense-thin/dense_thin_cylinder_knitcode.json"), "utf8")));
  const backRow = dense.rows.find((row) => row.bind !== false && knitRowBed(row) === "B" && row.cells.includes(13) && row.cells.includes(2));
  const frontRow = dense.rows.find((row) => row.bind !== false && knitRowBed(row) === "F" && row.cells.includes(13) && row.cells.includes(1));
  const liveBack = backRow.cells.find((code) => code === 2 || code === 12);
  const liveFront = frontRow.cells.find((code) => code === 1 || code === 11);
  assert(
    knitCellTravel(backRow.winding, 13, backRow)?.text === knitCellTravel(backRow.winding, liveBack, backRow)?.text &&
      knitCellTravel(frontRow.winding, 13, frontRow)?.text === knitCellTravel(frontRow.winding, liveFront, frontRow)?.text &&
      knitCellTravel(backRow.winding, 13)?.text !== knitCellTravel(backRow.winding, liveBack)?.text,
    "Dense Thin code 13 matches the neighboring live stitch only when the row is passed",
  );
}

function assertTightBodyFrames(knit, label) {
  const body = knit.rows.filter((row) => row.bind !== false);
  assert(body.length > 0, `${label} has body rows`);
  for (const row of body) {
    const live = [];
    row.cells.forEach((code, index) => {
      if (code === 1 || code === 2 || code === 11 || code === 12) live.push(index);
    });
    const frames = [];
    row.cells.forEach((code, index) => {
      if (code === 13) frames.push(index);
    });
    assert(
      live.length > 0 && frames.length === 2 && frames[0] === live[0] - 1 && frames[1] === live[live.length - 1] + 1,
      `${label} row ${row.index} keeps both 13s tight on the knitted span`,
    );
  }
}

function assertAdaptedKnitCodes() {
  const standrad = JSON.parse(readFileSync(join(sampleDir, "cylinder/standrad_cylinder_knitcode.json"), "utf8"));
  const specs = [
    ["increase-cylinder", "Increase Cylinder", "increase/increase_cylinder_knitcode.json", "increase/increase_cylinder_KnittingStitches.obj", "increase/increase_cylinder_bed.xls", "f7bc32f6030572db9aede0d6413f26b5448495413789e7c2cb3996fc529fb0ab", 7, -2, 11, 17, 0, 24, 141, 66, "0,13,1,1,1,1,1,1,11,13,0,0,0,0", 42, "0,13,1,1,1,1,1,1,1,1,1,13,0,0"],
    ["thin-cylinder", "Thin Cylinder", "thin/thin_cylinder_knitcode.json", "thin/thin_cylinder_KnittingStitches.obj", "thin/thin_cylinder_bed.xls", "a57c842a63afb1d8cdfebbf1ff26a5330ae7a1e365cf6bf2e1b803fdeea465f7", 12, -2, 11, 22, 0, 56, 310, 39, "0,13,1,1,11,13,0,0,0,0,0,0,0,0", 141, "2,2,2,2,2,2,2,2,2,13,0,0,0,0"],
    ["fat-cylinder", "Fat Cylinder", "fat/fat_cylinder_knitcode.json", "fat/fat_cylinder_KnittingStitches.obj", "fat/fat_cylinder_bed.xls", "ebda55d016a0d30e2b3dc5805fdfd7a507163f3dfbbf3cc5e2d65e86afd803be", 7, -4, 12, 19, 2, 83, 355, 74, "0,0,0,13,1,1,11,13,0,0,0,0,0,0,0,0,0", 56, "0,0,0,13,1,1,1,1,1,1,1,1,1,1,1,1,1"],
    ["dense-increase-cylinder", "Dense Increase Cylinder", "dense-increase/dense_increase_cylinder_knitcode.json", "dense-increase/dense_increase_cylinder_KnittingStitches.obj", "dense-increase/dense_increase_cylinder_bed.xls", "7cb2709a1b59c80705f933ac3172e6258e3e30b3a9b91f5382e562f071f726c2", 14, -2, 22, 27, 0, 86, 654, 100, "0,13,1,1,1,1,1,1,1,1,11,13,0,0,0,0,0,0,0,0,0,0,0,0,0", 42, "0,13,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,13,0,0,0,0,0,0,0"],
    ["dense-thin-cylinder", "Dense Thin Cylinder", "dense-thin/dense_thin_cylinder_knitcode.json", "dense-thin/dense_thin_cylinder_KnittingStitches.obj", "dense-thin/dense_thin_cylinder_bed.xls", "efbfb8ee87ec25404bc2d752035d6aeca44997ba35fc6f2fdf7c42319ae74e95", 24, -4, 23, 36, 2, 214, 1315, 45, "0,0,0,13,1,1,11,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0", 259, "0,0,13,2,2,2,2,2,2,2,2,2,2,2,2,2,2,13,0,0,0,0,0,0,0,0,0,0"],
    ["dense-fat-cylinder", "Dense Fat Cylinder", "dense-fat/dense_fat_cylinder_knitcode.json", "dense-fat/dense_fat_cylinder_KnittingStitches.obj", "dense-fat/dense_fat_cylinder_bed.xls", "3875eb748d13af537f37c4fe84eda4534fb09da04748caa13daa216ab8af923b", 13, -5, 23, 31, 3, 275, 1431, 87, "0,0,0,0,0,0,0,0,0,0,0,0,13,1,1,11,13,0,0,0,0,0,0,0,0,0,0,0,0", 38, "0,0,0,0,13,1,1,1,1,1,1,1,1,1,1,1,1,1,1,13,0,0,0,0,0,0,0,0,0"],
    ["dense-decrease-cylinder", "Dense Decrease Cylinder", "dense-decrease/dense_decrease_cylinder_knitcode.json", "dense-decrease/dense_decrease_cylinder_KnittingStitches.obj", "dense-decrease/dense_decrease_cylinder_bed.xls", "4d5dc3ebf061abb380b0e08e8844b6f85a2ea44d10a153a2636e2a7339e9ab47", 23, 0, 22, 33, 0, 103, 667, 43, "1,1,1,1,11,13,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0", null, null],
  ];
  for (const [sheet, title, rel, objRel, bedRel, hash, W, minNeedle, maxNeedle, canvas, origin, bodyRows, bindCount, shortIndex, shortNeedles, wideIndex, wideNeedles] of specs) {
    const sheetDoc = JSON.parse(readFileSync(join(sampleDir, `${sheet}.json`), "utf8"));
    assert(sheetDoc.outputs[0].knitCode === rel, `${title} sheet catalog points at its knitting code`);
    const path = join(sampleDir, rel);
    assert(knitMatrixSuffixHash(path) === hash, `${title} matrix-suffix sha256 stays ${hash}`);
    const raw = JSON.parse(readFileSync(path, "utf8"));
    const knit = parseKnitCode(raw);
    const body = knit.rows.filter((row) => row.bind !== false);
    const needle0 = knit.columns.find((col) => col.needle === 0);
    const openingWidth = W + 10;
    assert(
      raw.model === title &&
        raw.n_opening_rows === 34 &&
        raw.n_knit_rows === bodyRows &&
        raw.n_body_rows === raw.n_rows - 34 &&
        raw.n_rows === 34 + raw.n_knit_rows + raw.n_flip_rows + raw.n_transfer_pairs * 2 &&
        raw.n_transfer_rows_omitted === 0 &&
        raw.n_cols === canvas &&
        raw.opening.target_width === W &&
        raw.opening.opening_canvas === openingWidth &&
        raw.opening.placed_at_column === origin &&
        raw.opening.needle0_column === needle0.needleIndex &&
        knit.needles[0] === minNeedle &&
        knit.needles.at(-1) === maxNeedle &&
        needle0.needleIndex === origin + 3 &&
        knit.rows.slice(0, 34).every((row) => row.bind === false && row.functionRails) &&
        body.length === bodyRows &&
        body.every((row) => row.bind === true && row.functionRails == null) &&
        JSON.stringify(raw.function_rails.slice(0, 34)) === JSON.stringify(standrad.function_rails.slice(0, 34)) &&
        JSON.stringify(raw.row_winding.slice(0, 34)) === JSON.stringify(standrad.row_winding.slice(0, 34)) &&
        knit.rows.slice(0, 34).every((row) =>
          row.cells.every((code, col) => (col < origin || col >= origin + openingWidth ? code === 0 : true)),
        ) &&
        knit.rows[0].cells[origin + 3] === 13 &&
        knit.rows[0].cells[origin + 3 + W] === 13 &&
        needleSlice(knit, body[0]).slice(0 - minNeedle, W - minNeedle).every((code) => code === 1),
      `${title} opening is the W=${W} template, left-aligned at needle 0`,
    );
    assertTightBodyFrames(knit, title);
    assert(
      needleSlice(knit, knit.rows[shortIndex]).join(",") === shortNeedles,
      `${title} short-row sample keeps the turn mark and a tight 13`,
    );
    if (wideIndex != null) {
      assert(
        needleSlice(knit, knit.rows[wideIndex]).join(",") === wideNeedles,
        `${title} inset or widened row keeps the locked needle slice`,
      );
    }
    const liveNeedles = (row) =>
      knit.columns
        .filter((col) => col.kind === "needle" && [1, 2, 11, 12].includes(row.cells[col.needleIndex]))
        .map((col) => col.needle);
    const wider = body.some((row) => Math.max(...liveNeedles(row)) > W - 1);
    const negative = body.some((row) => Math.min(...liveNeedles(row)) < 0);
    assert(wider === maxNeedle > W - 1 && negative === minNeedle < 0, `${title} only widens or uses a negative needle when the bed does`);
    if (title === "Dense Fat Cylinder") {
      const block = knit.rows.slice(0, 34).map((row) => row.cells.slice(origin, origin + openingWidth));
      assert(
        JSON.stringify(block) === JSON.stringify(standrad.matrix.slice(0, 34)),
        "Dense Fat reuses the Standrad W=13 opening without stretching it",
      );
    }
    assertFunctionRails(knit, canvas, title);
    assertShortRowTurnCodes(bodyNeedleTable(knit), title, { frame: true });
    const obj = parseColoredObj(readFileSync(join(sampleDir, objRel), "utf8"));
    const stitches = obj.faces.map((face, index) => ({ index, verts: face.verts }));
    const map = parseExcelReadableMap(readFileSync(join(sampleDir, bedRel)));
    const bound = bindKnitCodeStitches(knit, map, stitches, null);
    const boundRows = [...bound.byKey.keys()].map((key) => Number(key.split(",")[0]));
    assert(
      bound.knitCells === bindCount &&
        bound.byKey.size === bindCount &&
        bound.unmatched.length === 0 &&
        bound.bedTokens === bindCount &&
        boundRows.every((row) => row >= 34) &&
        [...bound.byKey.keys()].every((key) => {
          const [row, col] = key.split(",").map(Number);
          const code = knit.rows[row].cells[col];
          return code === 1 || code === 2 || code === 11 || code === 12;
        }),
      `${title} binds ${bindCount} knit cells and leaves 13s and the opening unbound`,
    );
  }
}

assertAdaptedKnitCodes();

function plainRightCourse(frontHi, backHi, backLo) {
  return [
    ...Array.from({ length: frontHi + 1 }, (_, i) => `F·@F${i}`),
    ...Array.from({ length: backHi - backLo + 1 }, (_, i) => `B·@B${backHi - i}`),
  ].join(" ");
}

function assertDenseCylinderSample(spec) {
  assert(
    html.includes(`id="load-${spec.sheet}"`) &&
      html.includes(spec.title) &&
      mainSrc.includes(`${spec.sheet}.json`) &&
      mainSrc.includes(spec.loader) &&
      mainSrc.includes(`setSheetQuery("${spec.sheet}")`),
    `Open menu loads ${spec.title} in the existing chooser`,
  );
  const data = JSON.parse(readFileSync(join(sampleDir, `${spec.sheet}.json`), "utf8"));
  assert(data.name === spec.title && data.outputs?.length === 1, `${spec.title} manifest is one sample`);
  assert(data.outputs[0].label === spec.title, `chooser label stays ${spec.title}`);
  const rels = collectManifestRefs(data);
  for (const rel of spec.rels) assert(rels.includes(rel), `${spec.title} binds ${rel}`);
  assert(!rels.some((rel) => /knitout|faces_ring0|readable_map|\/cylinder\/|\/increase\/|\/decrease\/|\/thin\/|\/fat\/|\/dense-standrad\//.test(rel) && !rel.startsWith(`${spec.dir}/`)), `${spec.title} does not borrow another sample`);
  const dir = join(sampleDir, spec.dir);
  const entries = [
    { name: "manifest.json", path: "sample/manifest.json", text: JSON.stringify(data) },
    ...rels.map((rel) => {
      const abs = join(sampleDir, rel);
      const name = rel.split("/").pop();
      if (/\.xlsx?$/i.test(rel)) return { name, path: `sample/${rel}`, buffer: readFileSync(abs) };
      return { name, path: `sample/${rel}`, text: readFileSync(abs, "utf8") };
    }),
  ];
  const proj = projectFromManifest(data, indexFiles(entries), "sample/manifest.json");
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, `${spec.title} resolves without borrowing other samples`);
  const out = proj.outputs[0];
  assert(spec.bedChart(out.readableMapFile?.name || "") && !out.readableMapTxtFile, `${spec.title} right-hand map is its own bed chart`);
  const parsed = parseColoredObj(readFileSync(join(dir, `${spec.prefix}_KnittingStitches.obj`), "utf8"));
  assert(parsed.verts.length === spec.verts && parsed.faces.length === spec.faces, `${spec.title} stitchmesh is ${spec.verts} vertices and ${spec.faces} faces`);
  assert(parsed.faces.every((face) => face.indices.length >= 3), `${spec.title} faces have at least three vertices`);
  const ySpan = parsed.verts.reduce(
    (acc, vert) => ({ min: Math.min(acc.min, vert.y), max: Math.max(acc.max, vert.y) }),
    { min: Infinity, max: -Infinity },
  );
  assert(ySpan.max > spec.yMaxLo && ySpan.max < spec.yMaxHi && ySpan.min > -1, `${spec.title} stands with its height along Y`);
  const layout = parseFacesRingLayout(readFileSync(join(dir, `${spec.prefix}_faces_ring_layout.json`), "utf8"));
  assert(
    layout.termCounts.join(",") === spec.terms.join(","),
    `${spec.title} n_terms are ${spec.terms.join(",")}`,
  );
  const stitches = parsed.faces.map((face, index) => ({ index, verts: face.verts }));
  const chunks = facesRingChunksFromStitches(stitches, {
    nRings: layout.nFacesRing,
    termCounts: layout.termCounts,
    ringTypes: layout.ringTypes,
    colors: layout.colors,
  });
  assert(
    chunks.length === spec.terms.length && chunks.every((chunk, i) => chunk.faces.length === spec.terms[i]),
    `${spec.title} rings follow n_terms`,
  );
  const cols = parseColsResample({
    fieldText: readFileSync(join(dir, `${spec.prefix}_cols_resample_field.obj`), "utf8"),
    xls: readFileSync(join(dir, `${spec.prefix}_cols_resample.xls`)),
  });
  assert(
    cols.length === spec.cols && cols.every((col, i) => col.col === i && col.points.every((p, k) => k === 0 || p.y > col.points[k - 1].y)),
    `${spec.title} cols_resample is ${spec.cols} climbing side edges`,
  );
  const excel = parseExcelReadableMap(readFileSync(join(dir, `${spec.prefix}_bed.xls`)));
  assert(excel.source === "excel" && excel.sheet === "bed" && excel.bedsHeader === "此刻活针", `${spec.title} right-hand map is the excel bed chart`);
  assert(
    excel.needleCols.length === spec.width && excel.colMin === spec.colMin && excel.colMax === spec.colMax,
    `${spec.title} bed chart width is ${spec.width}`,
  );
  const knitOf = (row) => row.cells.filter((cell) => cell.token);
  const first = excel.rows.find((row) => row.dir === "R" || row.dir === "L");
  assert(
    knitOf(first).map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ") === spec.firstCourse,
    `${spec.title} first course is the generator's empty-bed knit`,
  );
  const txt = readFileSync(join(dir, `${spec.prefix}_bed.txt`), "utf8");
  for (const phrase of spec.txt) assert(txt.includes(phrase), `${spec.title} report includes ${phrase}`);
  const fn = mainSrc.slice(mainSrc.indexOf(`async function ${spec.loader}`), mainSrc.indexOf(`async function ${spec.loader}`) + 900);
  for (const phrase of spec.status) assert(fn.includes(phrase), `${spec.title} status quotes ${phrase}`);
  assert(mainSrc.includes(spec.recognizer), `the excel map loader recognizes the ${spec.title} bed chart`);
  assert(!/root\.rotation|camera\.up/.test(fn), `${spec.title} does not rotate the viewer`);
}

assertDenseCylinderSample({
  sheet: "dense-decrease-cylinder",
  title: "Dense Decrease Cylinder",
  loader: "loadDenseDecreaseCylinder",
  dir: "dense-decrease",
  prefix: "dense_decrease_cylinder",
  recognizer: "isDenseDecreaseCylinderBedChart",
  bedChart: isDenseDecreaseCylinderBedChart,
  rels: [
    "dense-decrease/dense_decrease_cylinder_KnittingStitches.obj",
    "dense-decrease/dense_decrease_cylinder_cols_resample_field.obj",
    "dense-decrease/dense_decrease_cylinder_cols_resample.xls",
    "dense-decrease/dense_decrease_cylinder_faces_ring_layout.json",
    "dense-decrease/dense_decrease_cylinder_bed.xls",
  ],
  verts: 2503,
  faces: 648,
  yMaxLo: 39.9,
  yMaxHi: 40.1,
  terms: [46, 46, 46, 46, 130, 98, 40, 87, 28, 27, 27, 27],
  cols: 46,
  width: 46,
  colMin: 0,
  colMax: 45,
  firstCourse: plainRightCourse(22, 22, 0),
  txt: [
    "course 0 R  start F0  end B0  （46 针）",
    "第一环落座之后 N=46，窗 F23[0…22] / B23[0…22]。",
    "第三环结束 N=46，窗 F23[0…22] / B23[0…22]。",
    "第12环结束 N=27，窗 F14[0…13] / B13[1…13]。",
    "表宽 46",
    "12 环都在这一张表上。",
  ],
  status: ["前床 F0–F22", "后床 B22–B0", "表宽 46", "12 环落座 46、46、46、46、46、44、40、29、28、27、27、27"],
});

assertDenseCylinderSample({
  sheet: "dense-increase-cylinder",
  title: "Dense Increase Cylinder",
  loader: "loadDenseIncreaseCylinder",
  dir: "dense-increase",
  prefix: "dense_increase_cylinder",
  recognizer: "isDenseIncreaseCylinderBedChart",
  bedChart: isDenseIncreaseCylinderBedChart,
  rels: [
    "dense-increase/dense_increase_cylinder_KnittingStitches.obj",
    "dense-increase/dense_increase_cylinder_cols_resample_field.obj",
    "dense-increase/dense_increase_cylinder_cols_resample.xls",
    "dense-increase/dense_increase_cylinder_faces_ring_layout.json",
    "dense-increase/dense_increase_cylinder_bed.xls",
  ],
  verts: 2451,
  faces: 635,
  yMaxLo: 39.9,
  yMaxHi: 40.2,
  terms: [27, 27, 27, 29, 29, 33, 127, 66, 138, 132],
  cols: 46,
  width: 48,
  colMin: 0,
  colMax: 47,
  firstCourse: plainRightCourse(13, 13, 1),
  txt: [
    "course 0 R  start F0  end B1  （27 针）",
    "第一环落座之后 N=27，窗 F14[0…13] / B13[1…13]。",
    "第四环结束 N=29，窗 F15[0…14] / B14[1…14]。",
    "第10环结束 N=46，窗 F23[0…22] / B23[0…22]。",
    "表宽 48",
    "10 环都在这一张表上。",
  ],
  status: ["前床 F0–F13", "后床 B13–B1", "表宽 48", "10 环落座 27、27、29、29、33、41、46、46、46、46"],
});

assertDenseCylinderSample({
  sheet: "dense-thin-cylinder",
  title: "Dense Thin Cylinder",
  loader: "loadDenseThinCylinder",
  dir: "dense-thin",
  prefix: "dense_thin_cylinder",
  recognizer: "isDenseThinCylinderBedChart",
  bedChart: isDenseThinCylinderBedChart,
  rels: [
    "dense-thin/dense_thin_cylinder_KnittingStitches.obj",
    "dense-thin/dense_thin_cylinder_cols_resample_field.obj",
    "dense-thin/dense_thin_cylinder_cols_resample.xls",
    "dense-thin/dense_thin_cylinder_faces_ring_layout.json",
    "dense-thin/dense_thin_cylinder_bed.xls",
  ],
  verts: 4880,
  faces: 1271,
  yMaxLo: 79.9,
  yMaxHi: 80.1,
  terms: [47, 47, 47, 47, 47, 130, 74, 28, 27, 26, 26, 25, 25, 25, 25, 25, 26, 26, 28, 34, 127, 85, 133, 141],
  cols: 69,
  width: 53,
  colMin: -1,
  colMax: 51,
  firstCourse: plainRightCourse(23, 23, 1),
  txt: [
    "course 0 R  start F0  end B1  （47 针）",
    "第一环落座之后 N=47，窗 F24[0…23] / B23[1…23]。",
    "第19环结束 N=34，窗 F17[0…16] / B17[0…16]。",
    "第20环结束 N=38，窗 F19[0…18] / B19[0…18]。",
    "第24环结束 N=47，窗 F24[0…23] / B23[1…23]。",
    "course 69: rack B +1 so the right fold can flip one stitch (F17[0…16] / B21[-4…16] → F17[0…16] / B21[-3…17]).",
    "course 69: right-fold flip B17→F17 (same index).",
    "course 69: rack B +1 so the right fold can flip one stitch (F18[0…17] / B20[-2…17] → F18[0…17] / B20[-1…18]).",
    "course 69: right-fold flip B18→F18 (same index).",
    "course 69: counts match and the beds are one needle apart. Rack B +1 (F19[0…18] / B19[-1…17] → F19[0…18] / B19[0…18]).",
    "表宽 53",
    "24 环都在这一张表上。",
  ],
  status: ["前床 F0–F23", "后床 B23–B1", "表宽 53", "24 环落座 47、47、47、47、47、46、36、28、27、26、26、25、25、25、25、26、26、28、34、38、46、47、47、47"],
});

{
  const denseThinTxt = readFileSync(join(sampleDir, "dense-thin/dense_thin_cylinder_bed.txt"), "utf8");
  assert(denseThinTxt.includes("24 环都在这一张表上。"), "Dense Thin Cylinder bed covers all 24 faces_ring rings");
  assert(!denseThinTxt.includes("未完成") && !denseThinTxt.includes("generation stopped"), "Dense Thin Cylinder bed is the finished 24-ring sheet");
}

{
  const thinTxt = readFileSync(join(sampleDir, "thin/thin_cylinder_bed.txt"), "utf8");
  assert(thinTxt.includes("13 环都在这一张表上。"), "Thin Cylinder bed covers all 13 faces_ring rings");
  assert(thinTxt.includes("course 0 R  start F0  end B1  （23 针）"), "Thin Cylinder first course is 23 stitches");
  assert(thinTxt.includes("第13环结束 N=23，窗 F12[0…11] / B11[1…11]。"), "Thin Cylinder last ring seat");
  assert(!thinTxt.includes("未完成") && !thinTxt.includes("10 环都在这一张表上"), "Thin Cylinder bed is the finished 13-ring sheet");
  const thinBed = parseExcelReadableMap(readFileSync(join(sampleDir, "thin/thin_cylinder_bed.xls")));
  const thinKnit = thinBed.rows.find((row) => row.dir === "R" || row.dir === "L").cells.filter((cell) => cell.token);
  assert(
    thinBed.needleCols.length === 26 && thinBed.colMin === 0 && thinBed.colMax === 25 &&
      thinKnit.map((cell) => `${cell.token}@${cell.bed}${cell.phys}`).join(" ") === plainRightCourse(11, 11, 1),
    "Thin Cylinder bed chart is 26 columns and starts F0–F11 then B11–B1",
  );
  const thinFn = mainSrc.slice(mainSrc.indexOf("async function loadThinCylinder"), mainSrc.indexOf("async function loadThinCylinder") + 900);
  assert(
    thinFn.includes("表宽 26") && thinFn.includes("前床 F0–F11") && thinFn.includes("后床 B11–B1") &&
      thinFn.includes("13 环落座 23、23、23、20、13、13、13、13、20、23、24、24、23"),
    "Thin Cylinder status quotes the 13-ring bed",
  );
}

assertDenseCylinderSample({
  sheet: "dense-fat-cylinder",
  title: "Dense Fat Cylinder",
  loader: "loadDenseFatCylinder",
  dir: "dense-fat",
  prefix: "dense_fat_cylinder",
  recognizer: "isDenseFatCylinderBedChart",
  bedChart: isDenseFatCylinderBedChart,
  rels: [
    "dense-fat/dense_fat_cylinder_KnittingStitches.obj",
    "dense-fat/dense_fat_cylinder_cols_resample_field.obj",
    "dense-fat/dense_fat_cylinder_cols_resample.xls",
    "dense-fat/dense_fat_cylinder_faces_ring_layout.json",
    "dense-fat/dense_fat_cylinder_bed.xls",
  ],
  verts: 5204,
  faces: 1387,
  yMaxLo: 79.93,
  yMaxHi: 80.0,
  terms: [25, 25, 26, 26, 28, 41, 133, 135, 63, 115, 137, 137, 85, 85, 135, 37, 78, 26, 25, 25],
  cols: 47,
  width: 54,
  colMin: -1,
  colMax: 52,
  firstCourse: plainRightCourse(12, 12, 1),
  txt: [
    "第一环落座之后 N=25，窗 F13[0…12] / B12[1…12]。",
    "第五环结束 N=36，窗 F18[0…17] / B18[0…17]。",
    "第20环结束 N=25，窗 F13[0…12] / B12[1…12]。",
    "表宽 54",
    "20 环都在这一张表上。",
  ],
  status: ["前床 F0–F12", "后床 B12–B1", "表宽 54", "20 环落座 25、26、26、28、36、43、47、47、47、47、47、47、47、47、46、29、26、26、25、25"],
});

assertDenseCylinderSample({
  sheet: "fat-cylinder",
  title: "Fat Cylinder",
  loader: "loadFatCylinder",
  dir: "fat",
  prefix: "fat_cylinder",
  recognizer: "isFatCylinderBedChart",
  bedChart: isFatCylinderBedChart,
  rels: [
    "fat/fat_cylinder_KnittingStitches.obj",
    "fat/fat_cylinder_cols_resample_field.obj",
    "fat/fat_cylinder_cols_resample.xls",
    "fat/fat_cylinder_faces_ring_layout.json",
    "fat/fat_cylinder_bed.xls",
  ],
  verts: 1270,
  faces: 333,
  yMaxLo: 79.93,
  yMaxHi: 80.0,
  terms: [13, 13, 14, 24, 70, 46, 70, 31, 39, 13],
  cols: 24,
  width: 28,
  colMin: 0,
  colMax: 27,
  firstCourse: plainRightCourse(6, 6, 1),
  txt: [
    "course 0 R  start F0  end B1  （13 针）",
    "course 50 R  start F6  end B1  （22 针）",
    "第一环落座之后 N=13，窗 F7[0…6] / B6[1…6]。",
    "第8环结束 N=23，窗 F12[0…11] / B11[1…11]。",
    "第9环结束 N=13，窗 F7[0…6] / B6[1…6]。",
    "第10环结束 N=13，窗 F7[0…6] / B6[1…6]。",
    "F^L@F6 B·@B6 B·@B5 B·@B4 B·@B3 B·@B2 B·@B1 B·@B0 F·@F0 F·@F1 F·@F2 F·@F3 F·@F4",
    "F-R1@F5 F·@F6",
    "F·@F6 B·@B6 B·@B5 B·@B4 B·@B3 B·@B2 B·@B1",
    "表宽 28",
    "10 环都在这一张表上。",
  ],
  status: ["前床 F0–F6", "后床 B6–B1", "表宽 28", "10 环落座 13、14、24、24、24、24、24、23、13、13"],
});

{
  const fatTxt = readFileSync(join(sampleDir, "fat/fat_cylinder_bed.txt"), "utf8");
  assert(fatTxt.includes("10 环都在这一张表上。"), "Fat Cylinder bed covers all 10 faces_ring rings");
  assert(!fatTxt.includes("未完成") && !fatTxt.includes("generation stopped"), "Fat Cylinder bed is the finished 10-ring sheet");
}

{
  const exportAt = html.indexOf('id="export-dat"');
  const openAt = html.indexOf('id="open-menu-btn"');
  const headerEnd = html.indexOf("</header>");
  assert(exportAt > 0 && openAt > exportAt && headerEnd > openAt, "Export sits in the top bar beside Open");
  assert(html.includes(NO_DAT_TITLE) && /id="export-dat"[^>]*disabled/.test(html), "Export starts disabled with the no-dat tooltip");
  assert(!/id="export-dat"[^>]*\shidden\b/.test(html), "Export stays in the layout when a sheet has no dat");
  assert(mainSrc.includes("syncExportButton") && mainSrc.includes("downloadSheetDat") && mainSrc.includes("datForSheet"), "main downloads the dat for the current sheet");
  assert(/\.btn:disabled\s*\{[^}]*opacity:\s*0\.45/.test(css), "a sheet without a dat greys the Export button");
  const faces = datForSheet("faces-ring0");
  const dense = datForSheet("dense-standrad-cylinder");
  assert(faces?.filename === "faces_ring0_v2.dat" && faces.path === "sample/cylinder/faces_ring0_v2.dat", "Bunny sheet still exports the committed v2 dat");
  assert(
    dense?.filename === "dense_standrad_cylinder.dat" && dense.path === "sample/dense-standrad/dense_standrad_cylinder.dat",
    "Dense Standrad Cylinder exports dense_standrad_cylinder.dat",
  );
  assert(datForSheet("faces_ring0") === faces && datForSheet("faces-ring1") === faces && datForSheet("dense-standrad") === dense, "sheet aliases share the same dat");
  const standrad = datForSheet("standrad-cylinder");
  const decrease = datForSheet("decrease-cylinder");
  const increase = datForSheet("increase-cylinder");
  const thin = datForSheet("thin-cylinder");
  const fat = datForSheet("fat-cylinder");
  assert(standrad?.filename === "standrad_cylinder.dat" && standrad.path === "sample/cylinder/standrad_cylinder.dat", "Standrad Cylinder exports standrad_cylinder.dat");
  assert(decrease?.filename === "decrease_cylinder.dat" && decrease.path === "sample/decrease/decrease_cylinder.dat", "Decrease Cylinder exports decrease_cylinder.dat");
  assert(increase?.filename === "increase_cylinder.dat" && increase.path === "sample/increase/increase_cylinder.dat", "Increase Cylinder exports increase_cylinder.dat");
  assert(thin?.filename === "thin_cylinder.dat" && thin.path === "sample/thin/thin_cylinder.dat", "Thin Cylinder exports thin_cylinder.dat");
  assert(fat?.filename === "fat_cylinder.dat" && fat.path === "sample/fat/fat_cylinder.dat", "Fat Cylinder exports fat_cylinder.dat");
  assert(
    datForSheet("standrad") === standrad &&
      datForSheet("decrease") === decrease &&
      datForSheet("increase") === increase &&
      datForSheet("thin") === thin &&
      datForSheet("fat") === fat,
    "complete cylinder aliases share the same dat",
  );
  for (const sheet of ["", "dense-decrease-cylinder", "dense-increase-cylinder", "dense-thin-cylinder", "dense-fat-cylinder", "dense-bunny-4split", "dense-bunny-le", "bunny-corridor-field-swallow", "bunny-exp-side-neumann-swallow", "bunny-exp-side-neumann-uniform-swallow", "bunny-exp-side-neumann-weighted-swallow", "bunny-exp-readable-row-schedule", "standrad-exp-readable-row-schedule", "dense-standrad-exp-readable-row-schedule", "increase-exp-readable-row-schedule", "decrease-exp-readable-row-schedule", "thin-exp-readable-row-schedule", "fat-exp-readable-row-schedule", "dense-increase-exp-readable-row-schedule", "dense-decrease-exp-readable-row-schedule", "dense-thin-exp-readable-row-schedule", "dense-fat-exp-readable-row-schedule"]) {
    assert(datForSheet(sheet) == null, `${sheet || "sample"} has no dat export`);
  }
  {
    const knitAt = html.indexOf('id="knit-dat"');
    assert(knitAt > html.indexOf('id="knit-title"') && knitAt < html.indexOf('id="knit-note"'), "DAT download sits in the knitting-code title row");
    assert(/id="knit-dat"[^>]*\shidden\b/.test(html), "knitting-code DAT download starts hidden");
    assert(mainSrc.includes("syncKnitDatButton") && mainSrc.includes("downloadKnitDat") && mainSrc.includes("datForKnitView"), "main downloads the dat for the knitting code on screen");
    assert(/\.knit-dat\[hidden\]\s*\{[^}]*display:\s*none/.test(css), "a knitting code without a dat hides the download");
    const paletteHash = "bcd2ff0bd9d1f52f1c0d6e95bcaf169671b0f7a5bed23d780c07aaa4f5dacf74";
    const displayedDatColor = (palette, code) => {
      const channel = (plane) => palette[plane + (code % 2 === 0 ? code + 1 : code - 1)];
      const hex = (n) => n.toString(16).padStart(2, "0").toUpperCase();
      return `#${hex(channel(0))}${hex(channel(0x100))}${hex(channel(0x200))}`;
    };
    const decodeDat = (buf) => {
      const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      const minX = view.getUint16(0, true);
      const minY = view.getUint16(2, true);
      const maxX = view.getUint16(4, true);
      const maxY = view.getUint16(6, true);
      const magic1 = view.getUint16(8, true);
      const z1 = view.getUint16(10, true);
      const z2 = view.getUint16(12, true);
      const z3 = view.getUint16(14, true);
      const magic2 = view.getUint16(16, true);
      const width = maxX - minX + 1;
      const height = maxY - minY + 1;
      const data = new Uint8Array(width * height);
      let ptr = 0;
      let i = 0x600;
      for (; i + 1 < buf.length && ptr < data.length; i += 2) {
        const idx = buf[i];
        const length = buf[i + 1];
        for (let c = 0; c < length; c += 1) data[ptr++] = idx;
      }
      return { minX, minY, maxX, maxY, magic1, z1, z2, z3, magic2, width, height, data, ptr, end: i };
    };
    const seen = new Set();
    for (const item of knitDatCatalog()) {
      assert(!seen.has(item.path), `duplicate knitting-code dat ${item.path}`);
      seen.add(item.path);
      assert(datForKnitSheet(item.id) === item, `${item.id} resolves to its dat`);
      const file = readFileSync(join(root, "public", item.path));
      const knit = parseKnitCode(JSON.parse(readFileSync(join(root, item.source), "utf8")));
      const matrix = knitDatMatrix(knit);
      const decoded = decodeDat(file);
      assert(
        decoded.minX === 0 &&
          decoded.minY === 0 &&
          decoded.magic1 === 1000 &&
          decoded.magic2 === 1000 &&
          decoded.z1 === 0 &&
          decoded.z2 === 0 &&
          decoded.z3 === 0 &&
          decoded.ptr === decoded.width * decoded.height &&
          decoded.end === file.length,
        `${item.filename} is a DATFile image`,
      );
      const palette = file.subarray(0x200, 0x500);
      assert(
        createHash("sha256").update(palette).digest("hex") === paletteHash,
        `${item.filename} uses DATFile.getDefaultPalette`,
      );
      for (const code of [1, 2, 11, 12, 20, 21, 24, 30, 31, 34, 81, 82]) {
        assert(
          displayedDatColor(palette, code) === KNIT_FUNCTION_COLORS[code],
          `${item.filename} code ${code} matches the knitting-code color`,
        );
      }
      assert(
        decoded.height === matrix.length &&
          decoded.width === matrix[0].length &&
          decoded.height === knit.rows.length,
        `${item.filename} matches the current table and does not add rows`,
      );
      for (let y = 0; y < decoded.height; y += 1) {
        const row = decoded.data.subarray(y * decoded.width, (y + 1) * decoded.width);
        const want = matrix[decoded.height - 1 - y];
        for (let x = 0; x < decoded.width; x += 1) {
          if (row[x] !== want[x]) {
            assert(false, `${item.filename} pixel ${x},${y} is ${row[x]}, table wants ${want[x]}`);
          }
        }
      }
      const patternAt = KNIT_FUNCTION_PAIRS * 2 + KNIT_FUNCTION_GAP;
      const patternW = knit.rows[0].cells.length;
      const first = decoded.data.subarray(patternAt, patternAt + patternW);
      assert(
        first.every((code, index) => code === knit.rows[0].cells[index]),
        `${item.filename} keeps the first course, including its current ending, at the bottom`,
      );
    }
    assert(datForKnitSheet("faces-ring0") === datForKnitSheet("faces_ring0") && datForKnitSheet("faces-ring1") === datForKnitSheet("faces-ring0"), "Bunny aliases share the knitting-code dat");
    assert(datForKnitSheet("standrad")?.filename === "standrad-cylinder.dat" && datForKnitSheet("decrease")?.filename === "decrease-cylinder.dat", "cylinder aliases share the knitting-code dat");
    const bunnyDat = decodeDat(readFileSync(join(root, "public/knitcode-dat/faces-ring0.dat")));
    const bunnyCodes = new Set(bunnyDat.data);
    for (const code of [11, 12, 20, 21, 24, 30, 31, 34]) {
      assert(bunnyCodes.has(code), `Bunny knitting-code dat keeps code ${code}`);
    }
    for (const sheet of ["", "dense-bunny-4split", "dense-bunny-le", "bunny-corridor-field-swallow", "bunny-exp-side-neumann-swallow", "bunny-exp-side-neumann-uniform-swallow", "bunny-exp-side-neumann-weighted-swallow"]) {
      assert(datForKnitSheet(sheet) == null, `${sheet || "empty"} knitting code has no dat`);
    }
  }
  {
    const dir = join(root, "experiments/bunny-corridor-field-swallow");
    const shaFile = (name) => createHash("sha256").update(readFileSync(join(dir, name))).digest("hex");
    assert(shaFile("columns_polyline.obj") === "529046efbe2814c568da710f2df9e1eae3950d814777a82f7f0d0d5a27e0b5a0", "corridor polyline matches the unsmoothed no-postprocess columns");
    assert(shaFile("columns_type.obj") === "6044697ecf6a80429d53cb582328e62c591703bbd06e341acb95afe415c1ef68", "corridor type matches the unsmoothed no-postprocess columns");
    assert(shaFile("columns_order.json") === "44849615fd2fd8967262418d1b763fd2ebba7917c4cff09da0a4e15b5db784b1", "corridor order matches the unsmoothed no-postprocess columns");
    assert(shaFile("official_bunny_cut_smoothed.obj") === "1d4f7163dfcd51de8d44982483797ff5a238d23e7f4d60703ab89172f6f49e23", "corridor smoothed cut stays the f776726 mesh");
    assert(!existsSync(join(dir, "official_bunny_cut.obj")), "the unsmoothed cut is not copied");
    const names = readdirSync(dir);
    assert(
      names.slice().sort().join("\n") ===
        ["columns_order.json", "columns_polyline.obj", "columns_type.obj", "manifest.json", "official_bunny_cut_smoothed.obj"].join("\n"),
      "corridor sheet keeps the cut mesh and the three column files",
    );
    assert(!names.some((name) => /\.(dat|k|xls|txt)$/i.test(name)), "corridor preview does not add a bed, dat, or knitting code");
    assert(!existsSync(join(sampleDir, "bunny-corridor-field-swallow")), "corridor assets stay out of public/sample");
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    assert(manifest.name.includes("实验") && manifest.outputs.length === 1, "corridor manifest is one experiment output");
    const rels = collectManifestRefs(manifest);
    assert(
      rels.includes("official_bunny_cut_smoothed.obj") &&
        rels.includes("columns_polyline.obj") &&
        rels.includes("columns_type.obj") &&
        rels.includes("columns_order.json") &&
        rels.length === 4,
      "corridor manifest lists the smoothed cut and the three column files",
    );
    assert(!rels.some((rel) => /cols_resample|readable_map|faces_ring|KnittingStitches|\.xls|\.dat$|\.k$/i.test(rel)), "corridor manifest does not invent a bed");
    const entries = [
      { name: "manifest.json", path: "experiments/bunny-corridor-field-swallow/manifest.json", text: JSON.stringify(manifest) },
      ...rels.map((rel) => ({
        name: rel,
        path: `experiments/bunny-corridor-field-swallow/${rel}`,
        text: readFileSync(join(dir, rel), "utf8"),
      })),
    ];
    const proj = projectFromManifest(manifest, indexFiles(entries), "experiments/bunny-corridor-field-swallow/manifest.json");
    assert(proj.warnings.length === 0 && proj.outputs.length === 1, `corridor sheet resolves: ${proj.warnings.join("; ")}`);
    const out = proj.outputs[0];
    assert(out.columnExtract === true && /official_bunny_cut_smoothed\.obj$/i.test(out.meshFile?.name || ""), "corridor sheet draws the smoothed cut with the columns");
    assert(!out.readableMapFile && !out.readableMapTxtFile && !out.knitCodeFile && !out.stitchFile && !out.colsResampleFile && !out.colsResampleXlsFile, "corridor sheet has no bed or knitting code");
    const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry.text]));
    const extract = parseExtractColumns({
      polylineText: byName["columns_polyline.obj"],
      typeText: byName["columns_type.obj"],
      order: JSON.parse(byName["columns_order.json"]),
    });
    assert(extract.problems.length === 0, `corridor columns disagree: ${extract.problems.join("; ")}`);
    assert(extract.columns.length === 120 && extract.colors.type && !extract.colors.field, "corridor preview has 120 type-colored columns and no field file");
    const counts = {};
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const col of extract.columns) {
      counts[col.type] = (counts[col.type] || 0) + 1;
      for (const point of col.points) {
        y0 = Math.min(y0, point.y);
        y1 = Math.max(y1, point.y);
      }
    }
    assert(counts.FULL === 9 && counts.SHORT === 111 && Object.keys(counts).length === 2, `corridor types ${JSON.stringify(counts)}`);
    assert(extract.columns.every((col, i) => col.col === i), "corridor index_column is 0..119");
    const order = JSON.parse(byName["columns_order.json"]);
    const shortRuns = [];
    let shortRun = 0;
    for (const rec of order) {
      if (rec.type === "FULL") {
        if (shortRun) shortRuns.push(shortRun);
        shortRun = 0;
      } else {
        shortRun += 1;
      }
    }
    if (shortRun) shortRuns.push(shortRun);
    assert(shortRuns.join(",") === "4,10,15,3,14,10,5,14,36", `corridor shorts per gap ${shortRuns.join(",")}`);
    const vertexBlocks = (text) => {
      const blocks = [];
      let cur = null;
      for (const line of text.split("\n")) {
        if (line.startsWith("# index=")) {
          if (cur) blocks.push(cur);
          cur = [];
        } else if (line.startsWith("v ") && cur) cur.push(line);
      }
      if (cur) blocks.push(cur);
      return blocks;
    };
    const polyBlocks = vertexBlocks(byName["columns_polyline.obj"]);
    const typeBlocks = vertexBlocks(byName["columns_type.obj"]);
    const fullRidges = [
      [0, "3bea6133d1b5b07c614da0d82481df64b3274426bc44ab665c6a0a76d1f4ea8a", "504d7e62590a7fcee333c423578c032e5344efd6873738c86fa046068ecc8b99"],
      [5, "315194e7cafabbbf0cbada72b40c5641b024bb4af1c511e552a95a2b043b3b88", "527a6123588446a52db5d46c591b6ad0c32e603366804024f83197aefe777acd"],
      [16, "a6bb4b91ade47d3ab5e6fbdbdf34ec7a2d674b6f4319f8e50e42585cddafa0c6", "e2073c576309213e681fb5bd8b749e4816959849e738b451c0414abe1223908e"],
      [32, "714e638305d409b9eaaf751b41263ea0c770ced62002eda6a3105dd99fa0caf8", "8ab6819762634963e2666cffa20ccc2670900a4dd94e0c12581b9f0535c598b9"],
      [36, "8402db3de4b7f86e5785f8146f7875245b46e5d245947c8dcc92e920f9931dd8", "d39fae72f4f5912f9ff2a343fa019cc81982f01d4c07da65661680add7e134df"],
      [51, "5105761e89455e87e4a23017b053fcce3e588663ed243a889effcd748a8d9d9d", "2749b012abfda77ada54e4124a140ae084b728ef0f180073a45bd49c449d7131"],
      [62, "6fb8f936a90c682f55a80ea7427602b8b826e15be3a72fe1ab7ec144f4cdb040", "1ea36940d32d819cbbf90735e6e21abb37152f7e4663323aaee0aafc341454b1"],
      [68, "c631b983605ebe995ab61a0001c0e49e081dab5800090a0b60762d16c662540e", "3e9efc0278a9cf6231e173f2e6b9daec2bddd17776ccd986b1d43ad2f584dff1"],
      [83, "3f3b45ce1984c5e5dcbec0852bc2458170dab15fb58778098dc3151647f71223", "450b9b6eb61480189a5a887c09caf5c9b8d40ff5255cd067f261d4a1198a3d16"],
    ];
    for (const [index, polyHash, typeHash] of fullRidges) {
      const ph = createHash("sha256").update(`${polyBlocks[index].join("\n")}\n`).digest("hex");
      const th = createHash("sha256").update(`${typeBlocks[index].join("\n")}\n`).digest("hex");
      assert(order[index]?.type === "FULL" && ph === polyHash && th === typeHash, `FULL ridge at index ${index} stays the unsmoothed no-postprocess geometry`);
    }
    const full = extract.columns.find((col) => col.type === "FULL");
    assert(full.points.at(-1).y > full.points[0].y, "corridor height stays on Y");
    let meshY0 = Infinity;
    let meshY1 = -Infinity;
    for (const line of byName["official_bunny_cut_smoothed.obj"].split(/\n/)) {
      if (!line.startsWith("v ")) continue;
      const y = Number(line.split(/\s+/)[2]);
      meshY0 = Math.min(meshY0, y);
      meshY1 = Math.max(meshY1, y);
    }
    assert(y0 >= meshY0 - 1e-3 && y1 <= meshY1 + 1e-3, "corridor columns sit on the smoothed cut");
    assert(
      !html.includes('id="load-bunny-corridor-field-swallow"') &&
        !html.includes("Bunny 走廊抽列（实验）") &&
        /id="load-faces-ring0"[^>]*>Bunny<\/button>/.test(html) &&
        html.includes('id="load-dense-bunny-4split"') &&
        html.includes('id="load-dense-bunny-le"'),
      "Open menu keeps official Bunny and Dense Bunny and leaves the corridor experiment off the menu",
    );
    assert(
      mainSrc.includes('const BUNNY_CORRIDOR_SHEET = "bunny-corridor-field-swallow"') &&
        mainSrc.includes("loadBunnyCorridorFieldSwallow") &&
        mainSrc.includes("facesBaseLayers") &&
        mainSrc.includes("9 FULL · 111 短柱 · 120 列") &&
        mainSrc.includes("没有针床"),
      "the corridor sheet loads from its own id and shows the cut",
    );
  }
  const sha256 = (rel) => createHash("sha256").update(readFileSync(join(sampleDir, rel))).digest("hex");
  assert(
    sha256("cylinder/faces_ring0_v2.dat") === "c8a902477e63db902931386067fda9355d293a17304fe046af695e1b180b90e4",
    "faces_ring0_v2.dat bytes stay",
  );
  assert(
    sha256("cylinder/iteration_0_cut_cols_resample_field.obj") === "07a83f8672d57c43c56f7d63f62a2b7a0e34a91b02bd6645d12213f0c902e6a5",
    "Bunny cols_resample field is the SingaLab same-height warp",
  );
  assert(
    sha256("cylinder/iteration_0_cut_cols_resample_type.obj") === "eb9765be134e08009353350a953e04b76c7d6d0b46a3ccba1d68b39b12677132",
    "Bunny cols_resample type matches that warp",
  );
  assert(
    sha256("cylinder/iteration_0_cut_cols_resample.xls") === "a9153334ad27e51e4b47de67f358bf1e8bf621fb215daa80fc37793b2f3a1a8f",
    "Bunny cols_resample xls matches that warp",
  );
  assert(
    sha256("cylinder/iteration_0_cut_KnittingStitches.obj") === "d2ba976386cd6caec0bab4a614e2eee68439c6ae545f40b6985b71e93b418908",
    "Bunny KnittingStitches matches that warp run",
  );
  assert(
    sha256("cylinder/faces_ring_layout.json") === "e55c6eccbfc6d051b8d02013095825ca9a4bab986f9f8a2d30382e088bc42d23",
    "Bunny faces_ring matches that warp run",
  );
  assert(
    sha256("cylinder/iteration_0_cut_first_rows.xls") === "a357679e27e53510b23f6dafac321c04d3c72a951816b77ed7ea7690649e6593",
    "Bunny first_rows matches that warp run",
  );
  assert(
    sha256("cylinder/cut_iteration_0.obj") === "57c203cd218bc90d29aec109f714e857081ec1153ed9e20458950a9839514114",
    "Bunny cut mesh bytes stay",
  );
  assert(
    sha256("cylinder/faces_ring0_step4_bed.xls") === "b26e069c09f27b74cd6883b61802ba587963ea76454986642dcc220343f82afd",
    "Bunny step4 bed xls stays",
  );
  assert(
    sha256("cylinder/faces_ring0_step4_bed.txt") === "61a4c1537f5254196356b96209bb1cf29bd8737794f6376eaa6f88a36cf3d828",
    "Bunny step4 bed txt stays",
  );
  assert(
    sha256("cylinder/stitch_map_bind.json") === "b6203ac1af58cabf218dbd59981049ff980dacb735592332558349f5c14744e6",
    "Bunny stitch_map_bind bytes stay",
  );
  assert(
    sha256("dense-standrad/dense_standrad_cylinder.dat") === "53b5b4d804454bc2864f156999c95cca3c13958b0001e45d708c36f6e554278d",
    "dense_standrad_cylinder.dat bytes stay",
  );
  assert(
    sha256("dense-standrad/dense_standrad_cylinder.k") === "21fac25da6fa79ce0ae21e20c8c04303e25fc1d0d3fd4df445b8af7dd8a575d6",
    "dense_standrad_cylinder.k bytes stay",
  );
  assert(sha256("cylinder/standrad_cylinder.dat") === "f6c5914f87ba264d7214c9c3c3988280d42498eae4bda46068f9e90c1f02f35c", "standrad_cylinder.dat bytes stay");
  assert(sha256("cylinder/standrad_cylinder.k") === "b371531d17e884b4cd2e0576242b4055a9163e82a2d58d4af7ac45739498c489", "standrad_cylinder.k bytes stay");
  assert(sha256("decrease/decrease_cylinder.dat") === "3e166201139705137ac6d72acb7c5ba34769ebf520eea53902b347178b2325b2", "decrease_cylinder.dat bytes stay");
  assert(sha256("decrease/decrease_cylinder.k") === "54ee98c44c49bb560d3c6711244a1df1d4869a52bc3fffedd7c464efbcafac71", "decrease_cylinder.k bytes stay");
  assert(sha256("increase/increase_cylinder.dat") === "2f9361b3f6636ca634ffdc14d42734854004ee4127d03d5c5021efb310923723", "increase_cylinder.dat bytes stay");
  assert(sha256("increase/increase_cylinder.k") === "ebd9121d42514719dba4d66899873941fa70ebd2a38668da6fd9f5541cb2ede9", "increase_cylinder.k bytes stay");
  assert(sha256("thin/thin_cylinder.dat") === "06dfb76b5fe20786cda385084fa90a42563114f578d8e81787695ac3522ce5a0", "thin_cylinder.dat bytes stay");
  assert(sha256("thin/thin_cylinder.k") === "9b88134acd72871563b3809bbed8535a7afb1199bf9fd1f34cb0a43e920b03f0", "thin_cylinder.k bytes stay");
  assert(sha256("fat/fat_cylinder.dat") === "2a36f8cdd7b61f8c7fbf2deedda75b8c97415bd1ba9873a56d6aaf36cd5e9d83", "fat_cylinder.dat bytes stay");
  assert(sha256("fat/fat_cylinder.k") === "590263f4f65e24aab3911b3339eb16862090052a27f17a981535b3e0902c118b", "fat_cylinder.k bytes stay");
  assert(readFileSync(join(sampleDir, "increase/increase_cylinder.k"), "utf8").includes("\nsplit "), "increase knitout uses split");
  assert(!readFileSync(join(sampleDir, "cylinder/standrad_cylinder.k"), "utf8").includes("\nsplit "), "standrad has no increase split");
}

assert(!fromManifest.outputs[0].columnExtract && fromManifest.outputs[0].meshFile, "Bunny stays a cut-mesh sample");
assert(fromManifest.warnings.length === 0, `cylinder sample resolves without warnings: ${fromManifest.warnings.join("; ")}`);
assert(
  fromManifest.outputs.every((out) => /cut_iteration_0\.obj$/i.test(out.meshFile?.path || "")),
  "cylinder outputs still use the cut body mesh",
);
assert(!existsSync(join(cylDir, "cut_heat")), "cut heat sample folder is gone");
assert(!refs.some((rel) => /cutHeat|cut_heat/i.test(rel)), "manifest does not reference a cut heat overlay");
assert(!css.includes(".base-check:has(input:disabled)"), "the greyed cut heat row style is gone");

assert(isColumnPolylineName("columns_polyline.obj") && !isColumnPolylineName("iteration_0_cut_cols_resample_field.obj"), "column polyline name stays specific");
assert(isColumnTypeObjName("columns_type.obj") && !isColumnTypeObjName("iteration_0_cut_cols_resample_type.obj"), "column type name does not swallow cols_resample type");
assert(isColumnFieldObjName("columns_field.obj") && !isColumnFieldObjName("iteration_0_cut_cols_resample_field.obj"), "column field name does not swallow cols_resample field");
assert(isColumnOrderName("columns_order.json") && !isColumnOrderName("faces_ring_layout.json"), "column order name stays specific");
assert(
  html.includes('id="load-dense-bunny-4split"') &&
    html.includes("Dense Bunny 4split") &&
    html.includes('id="load-dense-bunny-le"') &&
    html.includes("Dense Bunny LE") &&
    html.indexOf('id="load-dense-bunny-4split"') > html.indexOf('id="load-faces-ring0"') &&
    html.indexOf('id="load-dense-bunny-le"') > html.indexOf('id="load-dense-bunny-4split"'),
  "Open menu lists the two Dense Bunny column extracts after Bunny",
);
assert(html.includes('id="col-color-type"') && html.includes('id="col-color-field"') && html.includes('id="col-legend"') && html.includes('id="cols-sub"'), "column extracts can switch type and field colors");
assert(/id="col-color"[^>]*hidden/.test(html) && /id="cols-sub"[^>]*hidden/.test(html), "type/field switch stays hidden until a column extract is open");
assert(mainSrc.includes("parseExtractColumns") && mainSrc.includes("dense-bunny-4split.json") && mainSrc.includes("dense-bunny-le.json"), "main loads the two column extracts");
assert(mainSrc.includes('setSheetQuery("dense-bunny-4split")') && mainSrc.includes('setSheetQuery("dense-bunny-le")'), "column extracts have their own sheet ids");
assert(!mainSrc.includes("loadCutHeatMesh") && !html.includes("切开热力场"), "column extracts do not restore the cut heat row");

{
  const toyPoly = "v 0 0 0\nv 1 0 0\nv 2 0 0\nv 2 1 0\nl 1 2\nl 3 4\n";
  const toyType = "v 0 0 0 1 0 0\nv 1 0 0 1 0 0\nv 2 0 0 0 0 1\nv 2 1 0 0 0 1\nl 1 2\nl 3 4\n";
  const toyField = "v 0 0 0 0.2 0.15 0.8\nv 1 0 0 0.9 0.15 0.1\nv 2 0 0 0.4 0.15 0.6\nv 2 1 0 0.4 0.15 0.6\nl 1 2\nl 3 4\n";
  const toyOrder = {
    n_exported: 2,
    n_full: 1,
    n_short: 1,
    type_counts: { FULL: 1, SHORT_BEGIN: 1 },
    point_source: "smooth_points",
    field_source: "scale_values_smooth",
    scale_ran: false,
    phagocytosis: { n: 2, n_raw: 3, n_in_batch_merges: 1 },
    columns: [
      { index_column: 0, type: "FULL", n_points: 2 },
      { index_column: 1, type: "SHORT_BEGIN", n_points: 2 },
    ],
  };
  const toy = parseExtractColumns({ polylineText: toyPoly, typeText: toyType, fieldText: toyField, order: toyOrder });
  assert(toy.problems.length === 0 && toy.columns.length === 2 && toy.colors.type && toy.colors.field, "toy extract keeps both color files when positions match");
  assert(toy.columns[0].type === "FULL" && toy.columns[1].type === "SHORT_BEGIN" && toy.columns[0].col === 0, "toy order attaches index_column and type");
  assert(toy.columns[0].points[0].x === 0 && toy.columns[0].points[0].y === 0 && toy.columns[0].points[0].z === 0, "toy geometry stays on the polyline");
  applyExtractColumnColors(toy.columns, "type");
  assert(toy.columns[0].points[0].r === 1 && toy.columns[0].points[0].g === 0 && toy.columns[1].points[0].b === 1, "type colors come from columns_type");
  assert(toy.columns[0].points[0].x === 0, "type coloring does not move the polyline");
  applyExtractColumnColors(toy.columns, "field");
  assert(toy.columns[0].points[0].r === 0.2 && toy.columns[0].points[1].r === 0.9 && toy.columns[0].points[0].g === 0.15, "field colors come from columns_field");
  assert(formatExtractRangeLabel(toy.columns, 0, 1) === "index_column: idx 0 / 2 · FULL", "a single column shows its type");
  assert(formatExtractRangeLabel(toy.columns, 0, 2) === "index_column: idx 0-1 / 2", "a column range stays index_column, not cols_resample");
  const bareOrder = parseExtractColumns({ polylineText: toyPoly, typeText: toyType, order: toyOrder.columns });
  assert(
    bareOrder.problems.length === 0 && bareOrder.columns[0].type === "FULL" && bareOrder.columns[1].type === "SHORT_BEGIN" && bareOrder.colors.type,
    "a columns_order array still attaches type",
  );
  const legend = extractTypeLegend(toy.columns);
  assert(legend.map((row) => `${row.type}:${row.n}`).join(",") === "FULL:1,SHORT_BEGIN:1" && legend[0].color.r === 1, "legend counts types already on the columns");
  assert(formatExtractStatus("Toy", toy).includes("scale_ran=false") && formatExtractStatus("Toy", toy).includes("merges=1"), "status reports the order file's scale and phagocytosis");
  const shifted = parseExtractColumns({
    polylineText: toyPoly,
    typeText: "v 5 0 0 0 1 0\nv 6 0 0 0 1 0\nv 2 0 0 0 0 1\nv 2 1 0 0 0 1\nl 1 2\nl 3 4\n",
    order: toyOrder,
  });
  assert(!shifted.colors.type && shifted.problems.some((p) => p.includes("columns_type")) && shifted.columns[0].type === "FULL", "a moved type obj is not used as color and does not invent a new polyline");
  const badOrder = parseExtractColumns({
    polylineText: toyPoly,
    order: { ...toyOrder, columns: [{ index_column: 0, type: "FULL", n_points: 9 }, toyOrder.columns[1]] },
  });
  assert(badOrder.columns.every((col) => col.type == null) && badOrder.problems.some((p) => p.includes("columns_order")), "mismatched n_points does not borrow a type");
}

function assertDenseBunnyColumns(spec) {
  const data = JSON.parse(readFileSync(join(sampleDir, spec.manifest), "utf8"));
  assert(data.name === spec.title && data.outputs?.length === 1 && data.outputs[0].label === spec.title, `${spec.title} manifest is one labeled extract`);
  const rels = collectManifestRefs(data);
  assert(
    rels.includes(`${spec.dir}/columns_polyline.obj`) &&
      rels.includes(`${spec.dir}/columns_type.obj`) &&
      rels.includes(`${spec.dir}/columns_field.obj`) &&
      rels.includes(`${spec.dir}/columns_order.json`) &&
      rels.length === 4,
    `${spec.title} manifest lists only the four column files`,
  );
  assert(
    !rels.some((rel) => /cols_resample|faces_ring|KnittingStitches|readable_map|stitch_map|\.xls|\.dat$|\.k$|cut_iteration/i.test(rel)),
    `${spec.title} does not reference a mesh, bed, stitchmesh, or cols_resample`,
  );
  const sha256 = (rel) => createHash("sha256").update(readFileSync(join(sampleDir, rel))).digest("hex");
  assert(sha256(`${spec.dir}/columns_polyline.obj`) === spec.sha.polyline, `${spec.title} polyline bytes stay`);
  assert(sha256(`${spec.dir}/columns_type.obj`) === spec.sha.type, `${spec.title} type bytes stay`);
  assert(sha256(`${spec.dir}/columns_field.obj`) === spec.sha.field, `${spec.title} field bytes stay`);
  assert(sha256(`${spec.dir}/columns_order.json`) === spec.sha.order, `${spec.title} order bytes stay`);
  const entries = [
    { name: "manifest.json", path: "sample/manifest.json", text: JSON.stringify(data) },
    ...rels.map((rel) => ({
      name: rel.split("/").pop(),
      path: `sample/${rel}`,
      text: readFileSync(join(sampleDir, rel), "utf8"),
    })),
  ];
  const proj = projectFromManifest(data, indexFiles(entries), "sample/manifest.json");
  assert(proj.warnings.length === 0 && proj.outputs.length === 1, `${spec.title} resolves without warnings`);
  const out = proj.outputs[0];
  assert(out.columnExtract === true && out.meshFile == null && out.overlayFile == null, `${spec.title} has no mesh`);
  assert(!out.stitchFile && !out.colsResampleFile && !out.colsResampleXlsFile && !out.facesRingLayoutFile && !out.readableMapFile && !out.readableMapTxtFile && !out.firstRowsFile && !out.stitchMapBindFile, `${spec.title} does not attach knitting files`);
  const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry.text]));
  const extract = parseExtractColumns({
    polylineText: byName["columns_polyline.obj"],
    typeText: byName["columns_type.obj"],
    fieldText: byName["columns_field.obj"],
    order: JSON.parse(byName["columns_order.json"]),
  });
  assert(extract.problems.length === 0, `${spec.title} files disagree: ${extract.problems.join("; ")}`);
  assert(extract.columns.length === spec.n && extract.colors.type && extract.colors.field, `${spec.title} has ${spec.n} colored columns`);
  assert(extract.columns[0].col === 0 && extract.columns[spec.n - 1].col === spec.n - 1, `${spec.title} index_column is 0..${spec.n - 1}`);
  assert(extract.columns.every((col, i) => col.col === i), `${spec.title} column order matches index_column`);
  const counts = {};
  for (const col of extract.columns) counts[col.type] = (counts[col.type] || 0) + 1;
  for (const [key, value] of Object.entries(spec.types)) {
    assert(counts[key] === value, `${spec.title} type ${key} is ${counts[key]}, expected ${value}`);
  }
  assert(Object.keys(counts).length === Object.keys(spec.types).length, `${spec.title} type counts match the order file`);
  assert(extract.order.scale_ran === spec.scaleRan && extract.order.point_source === "smooth_points", `${spec.title} keeps the file's scale and point source`);
  assert(extract.order.phagocytosis.n === spec.n && extract.order.phagocytosis.n_raw === spec.raw && extract.order.phagocytosis.n_in_batch_merges === spec.merges, `${spec.title} phagocytosis counts stay on the order file`);
  const typeChains = parseColsResampleField(byName["columns_type.obj"]);
  const fieldChains = parseColsResampleField(byName["columns_field.obj"]);
  applyExtractColumnColors(extract.columns, "type");
  assert(
    extract.columns[0].points[0].r === typeChains[0].points[0].r &&
      extract.columns[0].points[0].g === typeChains[0].points[0].g &&
      extract.columns[0].points[0].b === typeChains[0].points[0].b &&
      extract.columns[0].points[0].x === typeChains[0].points[0].x,
    `${spec.title} type view uses columns_type colors on the polyline`,
  );
  applyExtractColumnColors(extract.columns, "field");
  const head = extract.columns[0].points[0];
  const tail = extract.columns[0].points[extract.columns[0].points.length - 1];
  assert(head.r === fieldChains[0].points[0].r && head.g === fieldChains[0].points[0].g && head.b === fieldChains[0].points[0].b, `${spec.title} field view uses columns_field colors`);
  assert(head.x === fieldChains[0].points[0].x && head.y === fieldChains[0].points[0].y && head.z === fieldChains[0].points[0].z, `${spec.title} field coloring does not replace the polyline`);
  if (spec.fieldChanges) assert(head.r !== tail.r || head.b !== tail.b, `${spec.title} field color varies along the column`);
  const status = formatExtractStatus(spec.title, extract);
  for (const bit of spec.status) assert(status.includes(bit), `${spec.title} status missing ${bit}`);
  assert(!status.includes("cols_resample") && !status.includes("faces_ring"), `${spec.title} status does not invent cols_resample or faces_ring`);
  const discovered = projectFromDiscovery(indexFiles(entries.filter((entry) => entry.name !== "manifest.json")));
  assert(discovered.outputs.length === 1 && discovered.outputs[0].columnExtract && discovered.outputs[0].meshFile == null, `${spec.title} folder opens as columns only`);
}

assertDenseBunnyColumns({
  manifest: "dense-bunny-4split.json",
  title: "Dense Bunny 4split",
  dir: "dense-bunny-4split",
  n: 126,
  raw: 126,
  merges: 0,
  scaleRan: true,
  fieldChanges: true,
  types: { SHORT_END: 13, FULL: 11, SHORT_BEGIN: 65, SHORT_INNER: 37 },
  sha: {
    polyline: "c6aae4e5f6f3d9b111be99fb400e7702c09f870be49cd4f34786089eaee9f021",
    type: "4821815f3ce65fcb49cc25a7a5e49d11bec39b73ad59320de20efc8c93f90b31",
    field: "33c05a71d1607e0743027595ba45e4595db10efd11a5a008749b2260ce4c0479",
    order: "45b4c06e1b24cf777811e28ca333ff235828e11de5001e2d0e76480c4f9da85a",
  },
  status: ["126 columns", "index 0–125", "FULL=11", "SHORT_BEGIN=65", "SHORT_INNER=37", "SHORT_END=13", "smooth_points", "scale_values_smooth", "scale_ran=true", "merges=0"],
});
assertDenseBunnyColumns({
  manifest: "dense-bunny-le.json",
  title: "Dense Bunny LE",
  dir: "dense-bunny-le",
  n: 985,
  raw: 1434,
  merges: 449,
  scaleRan: false,
  fieldChanges: true,
  types: { SHORT_INNER: 877, SHORT_BEGIN: 78, SHORT_END: 25, FULL: 5 },
  sha: {
    polyline: "e35ee9329140fe19ca225a8a585534cba2e88daa7fbe029e2167a6e35e5360ab",
    type: "be6f2212226db1067e18f56024c1980e5b2346bf99bfe14e1a05249c9b32a442",
    field: "d227a431a86b5774d31862445b49c04968460f7ebc4fb056d2d9942b5098d330",
    order: "4cb6ed2d3b05cef8e857dc45152d1a980303ab821bf1ed54b9851a998684814e",
  },
  status: ["985 columns", "index 0–984", "FULL=5", "SHORT_INNER=877", "SHORT_BEGIN=78", "SHORT_END=25", "smooth_points", "scale_ran=false", "merges=449"],
});

function purposeFromSheetKind(row) {
  const tokens = (row?.cells || []).map((cell) => cell?.token).filter(Boolean);
  if (!tokens.length) return "";
  if (row.kind === "knit") return "织针";
  if (row.kind === "increase" || row.kind === "decrease") return "移针";
  if (row.kind === "balance") return "平衡";
  if (row.kind === "flip") return /right-fold flip/i.test(row.note || "") ? "平衡" : "移针";
  return "";
}

{
  const thinExp = parseExcelReadableMap(
    readFileSync(join(root, "experiments/official-thin-readable-row-schedule/exp-readable-map.xls")),
  );
  const thinExpect = {
    22: "移针",
    23: "平衡",
    42: "移针",
    69: "织针",
    70: "移针",
    71: "平衡",
    72: "平衡",
  };
  for (const [index, purpose] of Object.entries(thinExpect)) {
    const row = thinExp.rows[index];
    assert(rowPurposeLabel(row) === purpose, `Thin experiment row ${index} purpose is ${rowPurposeLabel(row)}, expected ${purpose}`);
    assert(
      rowSideLabel(Number(index), row) === `${index} ${row.dir} ${purpose}`,
      `Thin experiment row ${index} reads ${rowSideLabel(Number(index), row)}`,
    );
  }
  assert(rowSideLabel(70, thinExp.rows[70]) === "70 X+ 移针", "Thin experiment row 70 keeps X+ and adds 移针");
  assert(rowSideLabel(71, thinExp.rows[71]) === "71 X 平衡", "Thin experiment row 71 is a balance rack, not a transfer");
  assert(rowSideLabel(72, thinExp.rows[72]) === "72 Flip 平衡", "Thin experiment row 72 flip restores the bed");
  assert(thinExp.rows[42].dir === "Flip" && rowPurposeLabel(thinExp.rows[42]) === "移针", "a decrease Flip is 移针");
  assert(thinExp.rows[22].dir === "X" && thinExp.rows[23].dir === "X", "rows 22 and 23 are both X");
  assert(rowPurposeLabel(thinExp.rows[22]) === "移针" && rowPurposeLabel(thinExp.rows[23]) === "平衡", "X alone does not choose 移针 or 平衡");
}

{
  const officialThin = parseExcelReadableMap(readFileSync(join(sampleDir, "thin/thin_cylinder_bed.xls")));
  const officialExpect = { 21: "织针", 22: "移针", 23: "平衡", 26: "平衡", 29: "移针", 62: "移针", 70: "平衡", 75: "移针" };
  for (const [index, purpose] of Object.entries(officialExpect)) {
    assert(
      rowPurposeLabel(officialThin.rows[index]) === purpose && rowSideLabel(Number(index), officialThin.rows[index]).endsWith(purpose),
      `official Thin row ${index} ${officialThin.rows[index].dir} is ${rowPurposeLabel(officialThin.rows[index])}, expected ${purpose}`,
    );
  }
}

assert(rowPurposeLabel({ dir: "R", cells: [] }) === "", "a row with no operation has no purpose");
assert(rowPurposeLabel({ dir: "X", cells: [{ token: "" }] }) === "", "an empty transfer cell is not labeled");
assert(
  rowPurposeLabel({ dir: "X", kind: "balance", beds: "20针 · 前10[0…9] · 后10[0…9]", cells: [{ token: "B→" }] }) === "平衡",
  "row kind balance wins over a live-window beds string",
);
assert(
  rowPurposeLabel({ dir: "X", kind: "decrease", beds: "F10[0…9] / B10[0…9]", cells: [{ token: "F←" }] }) === "移针",
  "row kind decrease wins over a balance-shaped window",
);
assert(
  rowPurposeLabel({
    dir: "Flip",
    kind: "flip",
    note: "course 27: right-fold flip B10→F10 (same index).",
    beds: "16针 · 前8[0…7] · 后8[0…7]",
    cells: [{ token: "⬇" }],
  }) === "平衡",
  "a right-fold flip note is 平衡",
);
assert(
  rowPurposeLabel({
    dir: "Flip",
    note: "course 22: 第 1 次移圈前，折点 B8 翻到 F8。",
    beds: "16针 · 前8[0…7] · 后8[0…7]",
    cells: [{ token: "⬇" }],
  }) === "移针",
  "a decrease flip note is 移针",
);
assert(
  rowPurposeLabel({ dir: "X", beds: "", cells: [{ token: "←1" }] }) === "",
  "an X row with no window, kind, or note is not labeled from the letter",
);
assert(
  rowPurposeLabel({ dir: "X+", beds: "", cells: [{ token: "←1" }] }) === "移针",
  "an X+ opening without a bed window is still the shaping transfer",
);

{
  const expDirs = readdirSync(join(root, "experiments")).filter((name) =>
    existsSync(join(root, "experiments", name, "exp-readable-map.json")),
  );
  assert(expDirs.length >= 11, `expected the cylinder and bunny experiment sheets, got ${expDirs.length}`);
  for (const name of expDirs) {
    const sheet = JSON.parse(readFileSync(join(root, "experiments", name, "exp-readable-map.json"), "utf8")).sheet;
    const map = parseExcelReadableMap(readFileSync(join(root, "experiments", name, "exp-readable-map.xls")));
    assert(map.rows.length === sheet.length, `${name} xls rows ${map.rows.length} != json ${sheet.length}`);
    for (let i = 0; i < sheet.length; i++) {
      const got = rowPurposeLabel(map.rows[i]);
      const expected = purposeFromSheetKind(sheet[i]);
      assert(got === expected, `${name} row ${i} ${map.rows[i].dir} purpose ${got} != sheet kind ${sheet[i].kind} (${expected})`);
    }
  }
}

function bedTxtRows(text) {
  const lines = String(text).split("\n");
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].match(/^  row (\d+) (\S+)  /);
    if (!header) continue;
    const notes = [];
    let cells = "";
    let j = i + 1;
    while (j < lines.length && lines[j].startsWith("    ")) {
      const textLine = lines[j].trim();
      if (/^(?:[FB]|[⬆⬇←→])/.test(textLine)) cells = textLine;
      else notes.push(textLine);
      j++;
    }
    rows.push({ index: Number(header[1]), dir: header[2], cells, note: notes.join(" ") });
  }
  return rows;
}

function purposeFromBedNote(row) {
  if (!row.cells) return "";
  if (row.dir === "R" || row.dir === "L") return "织针";
  const note = row.note || "";
  if (/right-fold flip|\bRack\b|\brack\b|fold gap|counts match|seats toward|steps to|same-index flip|one needle apart|left junction/i.test(note)) {
    return "平衡";
  }
  if (/移圈|套到|开口|翻到|increase/i.test(note)) return "移针";
  return "UNPARSED";
}

{
  const beds = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (!existsSync(path)) continue;
      if (name.endsWith("_bed.txt") || name.endsWith("step4_bed.txt")) beds.push(path);
      else if (name !== "node_modules" && !name.includes(".")) {
        try {
          if (readdirSync(path).length) walk(path);
        } catch {
          /* file */
        }
      }
    }
  };
  walk(sampleDir);
  assert(beds.length >= 10, `official bed texts found: ${beds.length}`);
  for (const txtPath of beds) {
    const rows = bedTxtRows(readFileSync(txtPath, "utf8"));
    const map = parseExcelReadableMap(readFileSync(txtPath.replace(/\.txt$/, ".xls")));
    assert(rows.length === map.rows.length, `${txtPath} txt rows ${rows.length} != xls ${map.rows.length}`);
    for (let i = 0; i < rows.length; i++) {
      const expected = purposeFromBedNote(rows[i]);
      assert(expected !== "UNPARSED", `${txtPath} row ${i} note was not classified: ${rows[i].note}`);
      assert(
        rowPurposeLabel(map.rows[i]) === expected,
        `${txtPath} row ${i} ${rows[i].dir} purpose ${rowPurposeLabel(map.rows[i])} != note ${expected}`,
      );
    }
  }
}

{
  const firstRowCheck = spawnSync(process.execPath, ["scripts/check-first-row-bands.mjs"], { cwd: root, encoding: "utf8" });
  assert(firstRowCheck.status === 0, `resample columns match first_rows and points_detail\n${firstRowCheck.stdout || ""}${firstRowCheck.stderr || ""}`);
}

function assertHeightCylinderSplit() {
  const dir = join(root, "experiments/bunny-height-cylinder-split");
  const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
  assert(index.n_rounds === 4 && index.n_final_pieces === 5 && index.all_monotone === true, "height cylinders stop at 4 cuts and 5 monotone pieces");
  assert(index.cut_heights.length === 4, "four cut heights");
  const shownHeights = index.cut_heights.map(formatHeight);
  assert(
    shownHeights.join(",") === "0.256,0.296,0.359,0.639",
    `cut labels are the three-decimal heights, got ${shownHeights.join(",")}`,
  );
  const pieceExpect = [
    ["C0", 2826, 5210, 109, 0, "0.000", "0.256"],
    ["C1", 800, 1124, 86, 0, "0.256", "0.296"],
    ["C2", 846, 1244, 79, 0, "0.296", "0.359"],
    ["C3", 1430, 2484, 77, 0, "0.359", "0.639"],
    ["C4", 944, 1685, 50, 0, "0.639", "1.000"],
  ];
  const meshes = [];
  for (const [id, v, f, isolines, markers, lo, hi] of pieceExpect) {
    const stats = JSON.parse(readFileSync(join(dir, id, "stats.json"), "utf8"));
    const turns = JSON.parse(readFileSync(join(dir, id, "turns.json"), "utf8"));
    assert(stats.V === v && stats.F === f, `${id} keeps the precomputed mesh size`);
    assert(stats.polylines === isolines && stats.markers === markers, `${id} isolines and turns stay at the precomputed counts`);
    assert(turns.counts.isolines === isolines && turns.counts.markers === markers, `${id} turns.json matches stats`);
    assert(formatHeight(stats.h_lo) === lo && formatHeight(stats.h_hi) === hi, `${id} height range displays ${lo} to ${hi}`);
    const mesh = parseVertexColoredTriangles(readFileSync(join(dir, id, "mesh.obj"), "utf8"));
    const lines = parseLineSegments(readFileSync(join(dir, id, "isolines.obj"), "utf8"));
    assert(mesh.vertexCount === v && mesh.triangleCount === f, `${id} obj faces match stats`);
    assert(lines.segmentCount > 0, `${id} isolines are line segments`);
    meshes.push(mesh.positions);
  }
  const rounds = [
    ["round_00_h0.256165", 239, "clean"],
    ["round_01_h0.295924", 227, "unclear"],
    ["round_02_h0.358598", 206, "unclear"],
    ["round_03_h0.638963", 133, "unclear"],
  ];
  const curves = [];
  rounds.forEach(([name, segments, klass], i) => {
    const turn = JSON.parse(readFileSync(join(dir, "cuts", name, "turn.json"), "utf8"));
    const level = parseLineSegments(readFileSync(join(dir, "cuts", name, "level_set.obj"), "utf8"));
    assert(turn.branches === 1 && turn.turn.class === klass, `${name} stays one ${klass} branch`);
    assert(level.segmentCount === segments, `${name} keeps ${segments} level-set segments`);
    assert(formatHeight(turn.c) === shownHeights[i], `${name} displays the same height as the index`);
    curves.push(level.positions);
  });
  const fourth = JSON.parse(readFileSync(join(dir, "cuts", "round_03_h0.638963", "turn.json"), "utf8")).turn;
  assert(fourth.class === "unclear" && Number(fourth.prominence).toFixed(2) === "0.28", "the fourth cut stays unclear with prominence 0.28");
  const center = bboxCenter(meshes);
  const labels = curves.map((positions, i) => cutLabelPoint(positions, center, HEIGHT_CYLINDER_LABEL_FRACTIONS[i]));
  for (let i = 0; i < labels.length; i += 1) {
    for (let j = i + 1; j < labels.length; j += 1) {
      const d = Math.hypot(labels[i][0] - labels[j][0], labels[i][1] - labels[j][1], labels[i][2] - labels[j][2]);
      assert(d > 12, `cut labels ${i} and ${j} overlap (${d})`);
    }
  }
  const straight = pointAtArcFraction(new Float32Array([0, 0, 0, 10, 0, 0]), 0.5);
  assert(Math.abs(straight[0] - 5) < 1e-9 && straight[1] === 0, "arc fraction walks the segment");
  const lifted = liftFromCenter([10, 0, 0], [0, 0, 0], 5);
  assert(Math.abs(lifted[0] - 15) < 1e-9, "label lift moves away from the body center");
  const vertexLines = (path) => readFileSync(path, "utf8").split("\n").filter((line) => line.startsWith("v "));
  assert(
    vertexLines(join(dir, "root_mesh.obj")).join("\n") ===
      vertexLines(join(root, "experiments/bunny-exp-open-boundary-stripes/cut_iteration_0_mesh.txt")).join("\n"),
    "height-cylinder root mesh is the unrotated four-boundary cut_iteration_0",
  );
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const viewer = readFileSync(join(root, "src", "viewer.js"), "utf8");
  assert(page.includes('id="load-bunny-height-cylinder-split"'), "open menu lists the height-cylinder sheet");
  assert(page.includes('id="height-cylinder-summary">4 刀 · 5 块 · 每块掉头 0'), "legend states 4 cuts, 5 pieces, 0 turns");
  for (const id of ["c0", "c1", "c2", "c3", "c4"]) {
    assert(page.includes(`id="hc-piece-${id}"`), `piece toggle ${id} is on the sheet`);
  }
  assert(page.includes('id="hc-cuts"') && page.includes('id="hc-isolines"'), "cut curves and isolines each have a toggle");
  assert(page.includes('id="load-bunny-exp-open-boundary-stripes"') && page.includes("Bunny 四边界条纹（实验）"), "the existing four-boundary menu item stays");
  assert(
    page.includes('id="stripe-texture"') &&
      page.includes('id="stripe-monotone-uncut"') &&
      page.includes('id="stripe-first-row-col0"') &&
      !page.includes('id="stripe-monotone-cut"') &&
      !page.includes('id="stripe-first-row"'),
    "the existing four-boundary toggles stay as they are",
  );
  const stripeStart = app.indexOf("async function loadBunnyOpenBoundaryStripes");
  const stripeEnd = app.indexOf("\nasync function loadSample", stripeStart);
  const stripeFn = app.slice(stripeStart, stripeEnd);
  assert(stripeStart > 0 && stripeEnd > stripeStart && !stripeFn.includes("bunny-height-cylinder-split"), "the four-boundary loader does not take the height-cylinder files");
  assert(app.includes('const BUNNY_HEIGHT_CYLINDER_SHEET = "bunny-height-cylinder-split"'), "height-cylinder sheet id is the query name");
  assert(app.includes("isBunnyHeightCylinderSheet(sheetQuery())") && app.includes("loadBunnyHeightCylinderSplit"), "the query opens the height-cylinder loader");
  assert(app.includes("setHeightCylinders") && app.includes("frameHeightCylinders"), "the preview draws and frames the precomputed cylinders");
  assert(datForSheet("bunny-height-cylinder-split") == null, "height-cylinder sheet has no dat export");
  assert(canonicalSheetId("bunny-height-cylinder-split") === "bunny-height-cylinder-split", "height-cylinder sheet does not canonicalize onto official Bunny");
  const drawStart = viewer.indexOf("setHeightCylinders");
  const drawEnd = viewer.indexOf("frameHeightCylinders", drawStart);
  const draw = viewer.slice(drawStart, drawEnd);
  assert(draw.includes("new THREE.LineSegments(segmentGeometry(piece.isolines), isolineMat)"), "regenerated isolines are line segments");
  assert(draw.includes("new LineSegments2") && draw.includes("HEIGHT_CUT_CORE_PX"), "cut curves are screen-space strokes");
  assert(!draw.includes("TubeGeometry") && !draw.includes("new THREE.LineSegments2(segmentGeometry(piece.isolines)"), "isolines are not drawn as tubes");
  assert(draw.includes("group.rotation.set(0, 0, 0)"), "the height-cylinder group is not rotated");
}

assertHeightCylinderSplit();

function assertCrossBucketColumns() {
  const dir = join(root, "experiments/bunny-height-cylinder-split/cross-bucket-columns");
  const summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  const chains = JSON.parse(readFileSync(join(dir, "chains.json"), "utf8")).chains;
  assert(summary.chains.count === 125 && chains.length === 125, "125 chains");
  assert(summary.chains.singleton === 31 && summary.chains.linked === 94 && summary.chains.fullSpan === 36, "31 single, 94 linked, 36 full span");
  assert(summary.verification.inputsRewritten === false, "the connector did not rewrite its inputs");
  assert(summary.verification.oneToOne === true && summary.verification.crossingFree === true, "pairing stays one-to-one and crossing-free");
  assert(columnRole(0) === "column", "column 0 stays a column");
  assert(CROSS_BUCKET_SHEET === "bunny-cross-bucket-columns", "sheet id is the query name");
  assert(CROSS_BUCKET_COLUMN_LINE_PX === 3, "column strokes are 3px");
  assert(CROSS_BUCKET_UNPAIRED_COLOR !== 0x8c8c8c, "unpaired columns are not the stitch-edge gray");
  const tiny = parseObjPolylines("v 0 0 0\nv 1 0 0\nv 1 1 0\nl 1 2\nl 2 3\nv 0 0 1\nv 0 1 1\nl 4 5\n");
  assert(tiny.polylines.length === 2 && tiny.extraComponents === 0, "vertex runs stay separate polylines");
  assert(tiny.polylines[0].length === 3 && tiny.polylines[0][0][0] === 0 && tiny.polylines[0][2][1] === 1, "a run walks from its first endpoint");
  let branched = false;
  try {
    parseObjPolylines("v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nl 1 2\nl 1 3\nl 1 4\n");
  } catch (err) {
    branched = /分叉|重复/.test(err.message);
  }
  assert(branched, "a branched vertex run is refused");
  const expectColumns = { C0: 109, C1: 86, C2: 79, C3: 77, C4: 50 };
  const smoothed = {};
  const original = {};
  const splitDir = join(root, "experiments/bunny-height-cylinder-split");
  for (const [bucket, count] of Object.entries(expectColumns)) {
    const source = summary.sources.find((item) => item.bucket === bucket);
    assert(source && source.kind === "isolines" && source.columns === count, `${bucket} still uses ${count} isolines`);
    assert(source.extraComponentsInAVertexRun === 0, `${bucket} has one path per vertex run`);
    const smoothText = readFileSync(join(dir, "smoothed", `${bucket}.obj`), "utf8");
    const headers = columnHeaderOrder(smoothText);
    assert(headers.length === count && headers.every((id, index) => id === index), `${bucket} columns are numbered from 0`);
    const smoothParsed = parseObjPolylines(smoothText);
    const isoParsed = parseObjPolylines(readFileSync(join(splitDir, bucket, "isolines.obj"), "utf8"));
    assert(smoothParsed.polylines.length === count && isoParsed.polylines.length === count, `${bucket} polyline count matches`);
    assert(smoothParsed.extraComponents === 0 && isoParsed.extraComponents === 0, `${bucket} parser finds no extra component`);
    smoothed[bucket] = smoothParsed.polylines;
    original[bucket] = isoParsed.polylines;
  }
  const cuts = summary.cuts;
  assert(cuts.length === 4, "four recorded cuts");
  const cutExpect = [
    [0, "C0", "C1", 82, 6, 2],
    [1, "C1", "C2", 77, 7, 2],
    [2, "C2", "C3", 70, 6, 2],
    [3, "C3", "C4", 47, 4, 2],
  ];
  const levelNames = ["round_00_h0.256165", "round_01_h0.295924", "round_02_h0.358598", "round_03_h0.638963"];
  cuts.forEach((cut, i) => {
    const [index, lower, upper, connected, unpairedLower, unpairedUpper] = cutExpect[i];
    assert(cut.index === index && cut.lowerBucket === lower && cut.upperBucket === upper, `cut ${i} buckets stay ${lower}-${upper}`);
    assert(cut.connected === connected && cut.unpaired.lower === unpairedLower && cut.unpaired.upper === unpairedUpper, `cut ${i} keeps its pair counts`);
    assert(cut.discardedByThreshold === 0 && cut.removedForCrossing === 0, `cut ${i} dropped nothing`);
    const detail = JSON.parse(readFileSync(join(dir, "cuts", `cut_0${i}.json`), "utf8"));
    assert(detail.arcOrigin === LEFT_SEAM_IS_CUT_ARC_ORIGIN, `cut ${i} left seam is still the level-set start`);
    assert(detail.pairs.length === connected, `cut ${i} pair list matches the count`);
    const level = parseObjPolylines(readFileSync(join(splitDir, "cuts", levelNames[i], "level_set.obj"), "utf8"));
    assert(level.polylines.length === 1, `cut ${i} level set is one open curve`);
    for (const bucket of [lower, upper]) {
      assert(!samePolyline(original[bucket][0], level.polylines[0], 1e-3), `${bucket} column 0 is not the cut curve`);
      assert(!samePolyline(smoothed[bucket][0], level.polylines[0], 1e-3), `${bucket} smoothed column 0 is not the cut curve`);
    }
  });
  let maxSingleton = 0;
  let linkedMoved = 0;
  let jointGap = 0;
  for (const chain of chains) {
    assert(columnRole(chain.columns[0].column) === "column", "every chain member is a column");
    if (chain.span === 1) {
      assert(chain.links.length === 0 && chain.columns.length === 1, `singleton ${chain.id} has one column`);
      const item = chain.columns[0];
      maxSingleton = Math.max(maxSingleton, polylineDeviation(original[item.bucket][item.column], smoothed[item.bucket][item.column]));
    } else {
      assert(chain.links.length === chain.columns.length - 1, `chain ${chain.id} links its columns`);
      for (const item of chain.columns) {
        const gap = polylineDeviation(original[item.bucket][item.column], smoothed[item.bucket][item.column]);
        if (gap > 0.01) linkedMoved += 1;
      }
      for (const link of chain.links) {
        const lower = smoothed[link.fromBucket][link.fromColumn];
        const upper = smoothed[link.toBucket][link.toColumn];
        jointGap = Math.max(jointGap, pointDistance(lower[lower.length - 1], upper[0]));
      }
    }
  }
  assert(maxSingleton < 1e-3, `unpaired columns stay on the original geometry (${maxSingleton})`);
  assert(linkedMoved > 0, "smoothing actually moves a connected column");
  assert(jointGap < 1e-4, `smoothed joints meet on the cut (${jointGap})`);
  const layers = columnLayers(chains, smoothed);
  assert(layers.linked.length === 94 && layers.single.length === 31 && layers.columns === 109 + 86 + 79 + 77 + 50, "each column is drawn once");
  const colors = new Set(layers.linked.map((layer) => layer.color));
  assert(colors.size === 94, "linked chains do not share a color");
  assert(layers.single.every((layer) => layer.color === CROSS_BUCKET_UNPAIRED_COLOR && layer.dashed), "single-bucket columns share the dashed stroke");
  assert(layers.linked.every((layer) => !layer.dashed && layer.color !== CROSS_BUCKET_UNPAIRED_COLOR), "linked chains are solid and not the unpaired color");
  const chain0 = chains.find((chain) => chain.columns.some((item) => item.bucket === "C0" && item.column === 0));
  assert(chain0 && chain0.span > 1 && linkedChainColor(chain0.id) !== CROSS_BUCKET_UNPAIRED_COLOR, "C0 column 0 is a linked column, not the left seam");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const viewer = readFileSync(join(root, "src", "viewer.js"), "utf8");
  assert(page.includes('id="load-bunny-cross-bucket-columns"'), "open menu lists the cross-bucket sheet");
  assert(page.includes('id="cross-bucket-summary">125 条链 · 跨桶 94 · 单桶 31 · 贯通五桶 36'), "legend states the chain counts");
  assert(page.includes('id="cb-smoothed"') && page.includes('id="cb-original"'), "smoothed and original geometry each have a button");
  assert(page.includes('id="cb-linked"') && page.includes('id="cb-single"') && page.includes('id="cb-cuts"'), "chains, unpaired columns, and cuts each have a toggle");
  assert(page.includes('id="load-bunny-height-cylinder-split"'), "the height-cylinder menu item stays");
  assert(app.includes('const BUNNY_CROSS_BUCKET_SHEET = "bunny-cross-bucket-columns"'), "cross-bucket sheet id is the query name");
  assert(app.includes("isBunnyCrossBucketSheet(sheetQuery())") && app.includes("loadBunnyCrossBucketColumns"), "the query opens the cross-bucket loader");
  assert(app.includes("setCrossBucketColumns") && app.includes("frameCrossBucketColumns"), "the preview draws and frames the chains");
  const hcStart = app.indexOf("async function loadBunnyHeightCylinderSplit");
  const hcEnd = app.indexOf("async function loadBunnyCrossBucketColumns", hcStart);
  const hcFn = app.slice(hcStart, hcEnd);
  assert(hcStart > 0 && hcEnd > hcStart && !hcFn.includes("cross-bucket-columns") && !hcFn.includes("bunny-cross-bucket"), "the height-cylinder loader does not take the chain files");
  const stripeStart = app.indexOf("async function loadBunnyOpenBoundaryStripes");
  const stripeEnd = app.indexOf("\nasync function loadSample", stripeStart);
  const stripeFn = app.slice(stripeStart, stripeEnd);
  assert(!stripeFn.includes("bunny-cross-bucket-columns"), "the four-boundary loader does not take the chain files");
  assert(datForSheet("bunny-cross-bucket-columns") == null, "cross-bucket sheet has no dat export");
  assert(canonicalSheetId("bunny-cross-bucket-columns") === "bunny-cross-bucket-columns", "cross-bucket sheet does not canonicalize onto official Bunny");
  const drawStart = viewer.indexOf("setCrossBucketColumns");
  const drawEnd = viewer.indexOf("frameCrossBucketColumns", drawStart);
  const draw = viewer.slice(drawStart, drawEnd);
  const columnMat = viewer.slice(viewer.indexOf("function crossBucketColumnMaterial"), viewer.indexOf("function crossBucketCutMaterial"));
  assert(columnMat.includes("linewidth: CROSS_BUCKET_COLUMN_LINE_PX"), "column strokes use the 3px width");
  assert(draw.includes("new LineSegments2") && draw.includes("HEIGHT_CUT_CORE_PX"), "cut curves stay screen-space strokes");
  assert(draw.includes("group.rotation.set(0, 0, 0)"), "the cross-bucket group is not rotated");
  assert(!draw.includes("TubeGeometry"), "chains are not drawn as tubes");
  assert(!draw.includes("column === 0") && !draw.includes("column == 0"), "column 0 is not redirected to the left seam");
  const stitchDraw = viewer.slice(viewer.indexOf("function stitchEdgeMaterial"), viewer.indexOf("function addStripeStitch"));
  assert(stitchDraw.includes("STITCH_EDGE_GRAY") && stitchDraw.includes("STITCH_EDGE_LINE_PX"), "stitch edges stay gray 2px where that sheet draws them");
}

assertCrossBucketColumns();

function assertColumnFinish() {
  const dir = join(root, "experiments/bunny-height-cylinder-split/column-finish");
  const summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  const chains = JSON.parse(readFileSync(join(dir, "chains.json"), "utf8")).chains;
  assert(summary.inputsRewritten === false, "column finish did not rewrite its inputs");
  assert(summary.before === 125 && summary.after === chains.length, "finish counts match the chain list");
  assert(summary.parameters.joinTolerance === 3 && summary.parameters.joinFactor === 1.5, "join limit is 1.5*unitH");
  assert(summary.joins === 4 && summary.joinsRefused === 0, "four finishing joins, none refused");
  assert(summary.endpointsRetreated === 15, "fifteen endpoints retreated");
  assert(summary.deletedRetreat === 0 && summary.deletedClose === 0, "retreat and closeness delete nothing");
  assert(summary.afterJoins === 121 && summary.after === 121, "four joins and no deletion");
  const tips = Object.fromEntries((summary.seamTipDistances || []).map((row) => [`${row.from[0]}->${row.to[0]}`, row]));
  assert(tips["90->112"].fromFace === 6689 && tips["90->112"].distance > 100 && tips["90->112"].withinJoin === false, "source 90 stays on face 6689 and is not joined to 112");
  assert(tips["96->53"].toFace === 10090 && tips["96->53"].distance > 100 && tips["96->53"].withinJoin === false, "source 53 stays on face 10090 and is not joined to 96");
  assert(tips["108->96"].toFace === 9413 && tips["108->96"].distance > 100 && tips["108->96"].withinJoin === false, "source 96 low tip stays on its own bank and is not joined to 108");
  assert(tips["102->103"].withinJoin === true && tips["105->64"].withinJoin === true, "same-bank and off-seam pairs still join");
  assert(COLUMN_FINISH_SHEET === "bunny-column-finish", "finish sheet id is the query name");
  assert(COLUMN_FINISH_LINE_PX === 3, "finished columns are 3px");
  assert(COLUMN_FINISH_REMOVED_COLOR !== 0x8c8c8c, "removed columns are not the stitch-edge gray");
  const kept = parseObjPolylines(readFileSync(join(dir, "chains.obj"), "utf8"));
  const removed = parseObjPolylines(readFileSync(join(dir, "removed.obj"), "utf8"));
  assert(kept.polylines.length === summary.after && kept.extraComponents === 0, "one polyline per kept column");
  assert(removed.polylines.length === summary.deletedRetreat + summary.deletedClose, "removed polylines match the deletions");
  const layers = finishKeptLayers(kept.polylines, chains);
  const ghosts = finishRemovedLayers(removed.polylines);
  assert(layers.length === summary.after && new Set(layers.map((layer) => layer.color)).size === layers.length, "kept columns do not share a color");
  assert(ghosts.every((layer) => layer.dashed && layer.color === COLUMN_FINISH_REMOVED_COLOR), "removed columns share the dashed stroke");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const viewer = readFileSync(join(root, "src", "viewer.js"), "utf8");
  const summaryText = `${summary.after} 条柱 · 接上 ${summary.joins} · 退让 ${summary.endpointsRetreated} · 退让删 ${summary.deletedRetreat} · 贴近删 ${summary.deletedClose}`;
  assert(page.includes('id="load-bunny-column-finish"'), "open menu lists the column-finish sheet");
  assert(page.includes(`id="column-finish-summary">${summaryText}`), "legend states the finish counts");
  assert(page.includes('id="cf-kept"') && page.includes('id="cf-removed"') && page.includes('id="cf-cuts"'), "kept, removed, and cuts each have a toggle");
  assert(app.includes('const BUNNY_COLUMN_FINISH_SHEET = "bunny-column-finish"'), "column-finish sheet id is the query name");
  assert(app.includes("isBunnyColumnFinishSheet(sheetQuery())") && app.includes("loadBunnyColumnFinish"), "the query opens the column-finish loader");
  assert(app.includes("setColumnFinish") && app.includes("frameColumnFinish"), "the preview draws and frames the finished columns");
  assert(datForSheet("bunny-column-finish") == null, "column-finish sheet has no dat export");
  assert(canonicalSheetId("bunny-column-finish") === "bunny-column-finish", "column-finish sheet does not canonicalize onto official Bunny");
  const drawStart = viewer.indexOf("setColumnFinish");
  const drawEnd = viewer.indexOf("frameColumnFinish", drawStart);
  const draw = viewer.slice(drawStart, drawEnd);
  assert(draw.includes("linewidth: COLUMN_FINISH_LINE_PX"), "finished columns use the 3px width");
  assert(draw.includes("group.rotation.set(0, 0, 0)"), "the column-finish group is not rotated");
  assert(!draw.includes("TubeGeometry"), "finished columns are not drawn as tubes");
  const crossDrawEnd = viewer.indexOf("frameCrossBucketColumns", viewer.indexOf("setCrossBucketColumns"));
  const crossDraw = viewer.slice(viewer.indexOf("setCrossBucketColumns"), crossDrawEnd);
  assert(!crossDraw.includes("column-finish"), "the cross-bucket draw path does not load the finish sheet");
}

assertColumnFinish();

function assertFinishedColumnOrder() {
  const dir = join(root, "experiments/bunny-height-cylinder-split/column-order");
  const summary = JSON.parse(readFileSync(join(dir, "summary.json"), "utf8"));
  const preview = JSON.parse(readFileSync(join(dir, "preview.json"), "utf8"));
  const side = JSON.parse(readFileSync(join(root, "experiments/bunny-height-cylinder-split/column-side-drop/summary.json"), "utf8"));
  const scale = JSON.parse(readFileSync(join(root, "experiments/bunny-height-cylinder-split/column-scale/summary.json"), "utf8"));
  const smooth = JSON.parse(readFileSync(join(root, "experiments/bunny-height-cylinder-split/column-smooth/summary.json"), "utf8"));
  assert(summary.inputsRewritten === false && side.inputsRewritten === false, "later stages did not rewrite inputs");
  assert(smooth.inputsRewritten === false && scale.inputsRewritten === false, "smooth and scale did not rewrite inputs");
  assert(summary.sheet === "bunny-column-finish-order" && preview.sheet === summary.sheet, "order sheet id is the query name");
  assert(summary.after === preview.count && preview.columns.length === preview.count, "ordered columns match the preview list");
  assert(preview.columns[0].type === "LEFT" && preview.columns[0].indexColumn === 0, "column 0 is the left seam");
  assert(summary.column0.scaleKind === "height-field-uncut", "column 0 scale is the closed-mesh height");
  assert(scale.heightField.endsWith("height_field_uncut.txt"), "scale uses the closed-mesh height field");
  assert(scale.notMonotone === 0 && smooth.monotoneAfter === smooth.after, "smoothing left the height field monotone");
  assert(side.untouched + side.trimmed + side.consumed === side.before, "every column is untouched, trimmed, or consumed");
  assert(side.limit === 1.6 && side.trimFactor === 0.8, "bank trim is 0.8*unitW");
  const rejoin = summary.stages.rejoin;
  const rejoinFile = JSON.parse(readFileSync(join(root, "experiments/bunny-height-cylinder-split/column-rejoin/summary.json"), "utf8"));
  assert(rejoinFile.inputsRewritten === false, "the second join did not rewrite its inputs");
  assert(rejoinFile.joinTolerance === 4 && rejoinFile.joinFactor === 2, "the second join limit is 2*unitH");
  assert(rejoinFile.before === side.after && rejoinFile.untouchedUnchanged === true, "untouched columns stay unchanged");
  assert(rejoinFile.after + rejoinFile.joins === rejoinFile.before, "each second-pass join reduces the piece count by one");
  assert(rejoinFile.fragmentPairs.every((pair) => pair.joined), "every adjacent fragment pair of a trimmed column was joined");
  assert(rejoinFile.joinRows.every((row) => row.sameColumn && row.adjacentFragments && row.passesWithinTrim), "second-pass joins are adjacent fragments and the bridge enters the trimmed band");
  assert(rejoin.before === rejoinFile.before && rejoin.joins === rejoinFile.joins && rejoin.untouchedUnchanged === true, "order records the second join");
  assert(summary.after === rejoin.after + 1, "ordering adds the left seam to the rejoined columns");
  const parsed = parseObjPolylines(readFileSync(join(dir, "columns.obj"), "utf8"));
  const seams = JSON.parse(readFileSync(join(root, "experiments/bunny-exp-open-boundary-stripes/cut_iteration_0_seams.json"), "utf8"));
  assert(parsed.polylines.length === preview.count && parsed.extraComponents === 0, "one polyline per ordered column");
  assert(samePointList(parsed.polylines[0], seams.left), "column 0 coincides with the left seam");
  const layers = orderColumnLayers(parsed.polylines, preview.columns);
  assert(layers[0].role === "column" && layers[0].seamSide == null && layers[0].index === 0, "column 0 is not the seam toggle");
  assert(layers[0].color === orderRamp(0, layers.length) && layers[0].color !== LEFT_SEAM_COLOR, "column 0 is not drawn in the seam red");
  const seam = seamOverlay(seams.left, "left");
  assert(seam.role === "seam" && seam.hidesColumn0 === false && seam.color === LEFT_SEAM_COLOR, "the left seam overlay does not hide column 0");
  assert(COLUMN_ORDER_SHEET === "bunny-column-finish-order", "order sheet id is the query name");
  assert(COLUMN_ORDER_LINE_PX === 3, "ordered columns are 3px");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const app = readFileSync(join(root, "src", "main.js"), "utf8");
  const viewer = readFileSync(join(root, "src", "viewer.js"), "utf8");
  const summaryText = `${summary.after} 条柱 · 第 0 条是左缝 · 再接 ${summary.stages.rejoin.joins} · 剪光 ${summary.stages.side.consumed}`;
  assert(page.includes('id="load-bunny-column-order"'), "open menu lists the ordered-column sheet");
  assert(page.includes(`id="column-order-summary">${summaryText}`), "legend states the order counts");
  assert(page.includes('id="fo-left"') && page.includes('id="fo-mesh"') && page.includes('id="fo-trimmed"') && page.includes('id="fo-stitch"'), "seam, mesh, trimmed parts, and stitches each have a toggle");
  const stitchSummary = JSON.parse(readFileSync(join(dir, "stitch-summary.json"), "utf8"));
  assert(stitchSummary.unitH === 2 && stitchSummary.unitW === 2, "stitch resampling uses unitH 2 and unitW 2");
  assert(stitchSummary.columns === 118 && stitchSummary.rows === 16, "first_rows has 16 rows for these 118 columns");
  const firstRowRecords = JSON.parse(readFileSync(join(dir, "first-rows.json"), "utf8"));
  const resampledPoints = JSON.parse(readFileSync(join(dir, "resampled-points.json"), "utf8"));
  assert(firstRowRecords.columns.length === 118 && firstRowRecords.rowCount === 16, "first_row records cover every ordered column");
  assert(resampledPoints.columns.length === 118 && resampledPoints.columns.every((column) => column.points.length >= 2), "every column has resampled sample points");
  assert(firstRowRecords.rowCount === 16 && stitchSummary.rows === 16, "neighbor-rule first_rows has 16 rows");
  assert(["all-circles", "circles-until-stuck"].includes(stitchSummary.pathGenerate), "path_generate wrote stitch circles");
  assert(stitchSummary.stitch && stitchSummary.stitch.faces > 0, "stitch mesh was written");
  assert(Array.isArray(stitchSummary.circleFaceOffsets) && stitchSummary.circleFaceOffsets.length === stitchSummary.circleFaceCounts.length + 1, "circle face offsets cover every circle");
  assert(
    stitchSummary.stitch.circles === 15 &&
      stitchSummary.stitch.faces === 3183 &&
      stitchSummary.stitch.vertices === 12268 &&
      stitchSummary.pathGenerateCircles === 15 &&
      JSON.stringify(stitchSummary.circleFaceOffsets) === JSON.stringify([0, 84, 260, 511, 821, 1184, 1536, 1810, 2043, 2215, 2376, 2523, 2656, 2832, 3004, 3183]) &&
      JSON.stringify(stitchSummary.circleFaceCounts) === JSON.stringify([84, 176, 251, 310, 363, 352, 274, 233, 172, 161, 147, 133, 176, 172, 179]) &&
      JSON.stringify(stitchSummary.stitch.circleFaceOffsets) === JSON.stringify(stitchSummary.circleFaceOffsets) &&
      JSON.stringify(stitchSummary.stitch.circleFaceCounts) === JSON.stringify(stitchSummary.circleFaceCounts),
    "published stitch mesh is fifteen circles: 84, 176, 251, 310, 363, 352, 274, 233, 172, 161, 147, 133, 176, 172, and 179 faces",
  );
  const stitchMesh = readFileSync(join(dir, "KnittingStitches.obj"));
  const stitchLines = stitchMesh.toString("utf8").split("\n");
  assert(
    stitchLines.filter((line) => line.startsWith("v ")).length === 12268 &&
      stitchLines.filter((line) => line.startsWith("f ")).length === 3183,
    "stitch OBJ has 12268 vertices and 3183 faces",
  );
  assert(
    createHash("sha256").update(stitchMesh).digest("hex") ===
      "739d95d7bbfd630319ada50f695173b07e8ccb3cef23f17bcf4115a16d21e25a",
    "order sheet stitch OBJ is the right-parity fifteen-circle mesh",
  );
  assert(stitchLines[0].includes("right-parity"), "order sheet stitch OBJ is the right-column parity mesh");
  const pathData = JSON.parse(readFileSync(join(dir, "path-sequence.json"), "utf8"));
  const pathIndex = indexPathSequence(pathData, 3183);
  assertPathFollowsCircles(pathIndex.stitches, stitchSummary.circleFaceOffsets);
  assert(pathIndex.faces[89] === 91, "path order inside a circle is not OBJ face order");
  assert(pathIndex.stitches.filter((stitch) => stitch.matched_by).length === 18, "eighteen path stitches record an inserted-vertex match");
  const parsedStitch = parseStitchObj(stitchMesh.toString("utf8"));
  const orderedStitch = reorderStitchMesh(parsedStitch, pathIndex.faces);
  const objVertex = parsedStitch.triOffsets[91] * 3;
  const pathVertex = orderedStitch.triOffsets[89] * 3;
  assert(orderedStitch.positions[pathVertex] === parsedStitch.positions[objVertex], "reordered triangles follow the path face");
  assert(orderedStitch.faceCount === 3183 && orderedStitch.triOffsets[3183] === parsedStitch.triOffsets[3183], "reordering keeps every triangle");
  const toyPositions = new Float32Array(12 * 3);
  for (let i = 0; i < 12; i += 1) toyPositions[i * 3] = i;
  const toyEdges = new Float32Array(10 * 6);
  for (let i = 0; i < 10; i += 1) toyEdges[i * 6] = i;
  const toyOrdered = reorderStitchMesh({
    faceCount: 3,
    triOffsets: Int32Array.from([0, 3, 6, 12]),
    edgeOffsets: Int32Array.from([0, 3, 6, 10]),
    positions: toyPositions,
    colors: toyPositions.slice(),
    edges: toyEdges,
  }, [2, 0, 1]);
  assert(toyOrdered.positions[0] === 6 && toyOrdered.triOffsets[1] === 6 && toyOrdered.edges[0] === 6, "path index 0 draws the requested OBJ face");
  const fullWindow = pathVisibleSpan(0, 3183, 0, 260, 3183);
  assert(fullWindow.source === "circles" && fullWindow.start === 0 && fullWindow.end === 260, "the full path leaves the circle window in charge");
  const oneWindow = pathVisibleSpan(100, 101, 0, 260, 3183);
  assert(oneWindow.source === "path" && oneWindow.start === 100 && oneWindow.end === 101, "a narrow path window is not clipped to the circle slider");
  assert(currentPathIndex(100, 101, "end") === 100, "a single stitch window selects that path index");
  assert(currentPathIndex(100, 110, "start") === 100 && currentPathIndex(100, 110, "end") === 109, "the active handle picks the current stitch");
  assert(currentPathIndex(0, PATH_STITCH_READOUT_MAX + 1, "end") == null && PATH_STITCH_READOUT_MAX === 16, "readout stays on a small path window");
  const readout = formatPathStitch(pathIndex.stitches[0], 0);
  assert(
    readout.includes("path 0") &&
      readout.includes("圈 1") &&
      readout.includes("圈内 0") &&
      readout.includes("Type 0") &&
      readout.includes("柱 5") &&
      readout.includes("方向 0") &&
      readout.includes("左 (0,0) (0,1)") &&
      readout.includes("右 (5,0) (5,1)"),
    "the current stitch readout lists path, circle, type, column, direction, and sample points",
  );
  assert(stitchSummary.solidEdges > 0 && stitchSummary.dashEdges > 0, "first_row bands have solid and dashed edges");
  const solidEdges = readFileSync(join(dir, "first_row_solid.obj"), "utf8").split("\n").filter((line) => line.startsWith("l ")).length;
  const dashEdges = readFileSync(join(dir, "first_row_dash.obj"), "utf8").split("\n").filter((line) => line.startsWith("l ")).length;
  assert(solidEdges === stitchSummary.solidEdges && dashEdges === stitchSummary.dashEdges, "first_row OBJ edge counts match the summary");
  assert(
    stitchSummary.rowScales[0] === 0 && stitchSummary.rowScales[1] === 0.037903,
    "band 0 still ends at 0.037903",
  );
  assert(
    stitchSummary.band0Upper.column === 20 &&
      stitchSummary.band0Upper.type === "SHORT_BEGIN" &&
      stitchSummary.band0Upper.fromSample === 0 &&
      stitchSummary.band0Upper.sample === 1 &&
      stitchSummary.band0Upper.columns === 84 &&
      Math.abs(stitchSummary.band0Upper.scale - 0.03790315335008975) < 1e-15,
    "band 0 ends at column 20 sample 1, the highest upper end of the 84 solid columns",
  );
  const column0Sample1 = firstRowRecords.columns[0].scales[1];
  assert(
    Math.abs(column0Sample1 - 0.027992616787107058) < 1e-15 && Number(column0Sample1.toFixed(6)) === 0.027993,
    "column 0 sample 1 stays 0.027993 and is not the band boundary",
  );
  assert(stitchSummary.redDashEdges === 0, "connection-colored dashed prefixes are not band 0 red");
  assert(stitchSummary.solidEdges === 2854 && stitchSummary.dashEdges === 52, "published row bands stay at 2854 solid edges and 52 dashed edges");
  const prefixByColumn = new Map(stitchSummary.dashPrefixes.map((row) => [row.column, row]));
  const prefixBands = (index) => (prefixByColumn.get(index)?.segments || []).map((segment) => segment.band);
  const circle1Samples = firstRowRecords.columns.map((column) => column.samples[1]);
  assert(circle1Samples[62] === 0 && circle1Samples[75] === 0, "circle 1 records columns 62 and 75 at sample 0");
  assert([58, 84, 96].every((index) => circle1Samples[index] < 0), "columns 58, 84, 96 stay out of circle 1");
  assert(!prefixByColumn.has(62) && !prefixByColumn.has(75), "columns 62 and 75 have no dashed prefix because they join at sample 0");
  assert(prefixBands(58).every((band) => band === 1) && prefixByColumn.get(58).firstRow === 2, "column 58 connects on stitch circle 2 so its prefix is blue band 1");
  assert(prefixBands(84).every((band) => band === 1) && prefixByColumn.get(84).firstRow === 2, "column 84 connects on stitch circle 2 so its prefix is blue band 1");
  assert(prefixBands(96).every((band) => band === 1) && prefixByColumn.get(96).firstRow === 2, "column 96 connects on stitch circle 2 so its prefix is blue band 1");
  const column72 = prefixByColumn.get(72);
  assert(
    column72.type === "SHORT_END" &&
      column72.firstRow === 2 &&
      column72.segments.every((segment) => segment.band === 1 && segment.red === false),
    "column 72 connects on stitch circle 2 so its prefix is blue band 1",
  );
  assert(page.includes('id="finished-order-stitch-range"'), "the order sheet has a stitch-circle dual slider");
  assert(app.includes("setFinishedOrderStitchCircleRange") && app.includes("finishedOrderStitchRange"), "the order sheet wires the stitch-circle dual slider");
  assert(page.includes('id="finished-order-path-range"') && page.includes("stitchmesh path"), "the order sheet has a path stitchmesh dual slider");
  assert(
    app.includes("setFinishedOrderStitchPathRange") &&
      app.includes("finishedOrderPathRange") &&
      app.includes("reorderStitchMesh") &&
      app.includes("column-order/path-sequence.json"),
    "the order sheet indexes the stitchmesh slider by the path sequence",
  );
  assert(viewer.includes("pathVisibleSpan") && viewer.includes('visible.source === "path"'), "a narrow path window draws path order, not OBJ order");
  assert(app.includes("拖窄后显示这些 path 下标对应的 OBJ 面") && page.includes("拖窄后显示这些 path 下标对应的 OBJ 面"), "the order note describes the path slider");
  assert(!app.includes("针目只画第一圈"), "the order sheet note no longer says stitches are only the first circle");
  assert(app.includes("finishedOrderFirstRowUrl") && app.includes("column-order/first_row_solid.obj"), "the order sheet loads the first_row bands");
  assert(app.includes("finishedOrderSamples") && app.includes("column-order/resampled-points.json"), "the order sheet loads the resampled sample points");
  assert(app.includes("finishedOrderFirstRows") && app.includes("column-order/first-rows.json"), "the order sheet loads the first_row sample records");
  assert(viewer.includes('userData.role = "resampled-sample"') && viewer.includes("resampledDotTexture"), "the order sheet draws the resampled samples as dots");
  const pointsByColumn = new Map(resampledPoints.columns.map((column) => [column.column, column.points]));
  const repeated = rowBandMarks([-1, -1, 1, 3, 3, 3], [[0, 0, 0], [1, 2, 3], [9, 9, 9], [4, 5, 6]]);
  assert(repeated.dots.length === 2 && repeated.dots[0].row === 2 && repeated.dots[0].sample === 1, "absent rows and a repeated endpoint are not extra dots");
  assert(repeated.dots[1].row === 3 && repeated.dots[1].sample === 3, "a later distinct sample is drawn once");
  assert(repeated.label.row === 2 && repeated.label.sample === 1 && repeated.label.point[1] === 2, "the first recorded sample is kept with the dots");
  let rejected = false;
  try {
    rowBandMarks([-2, 0], [[0, 0, 0], [1, 1, 1]]);
  } catch {
    rejected = true;
  }
  assert(rejected, "only -1 means a row has no point");
  let drawn = 0;
  let resampledTotal = 0;
  for (const column of firstRowRecords.columns) {
    const points = pointsByColumn.get(column.column);
    const marks = rowBandMarks(column.samples, points);
    drawn += marks.dots.length;
    resampledTotal += points.length;
    const lowest = column.samples.findIndex((value) => value !== -1);
    assert(marks.label.row === lowest && marks.label.sample === column.samples[lowest], `column ${column.column} dropped its first recorded sample`);
    assert(
      marks.label.point.every((value, axis) => value === points[marks.label.sample][axis]),
      `column ${column.column} first recorded sample moved`,
    );
    const seen = new Set(column.samples.filter((sample) => sample !== -1));
    assert(marks.dots.length === seen.size, `column ${column.column} does not draw each distinct recorded sample once`);
    assert(new Set(marks.dots.map((dot) => dot.sample)).size === marks.dots.length, `column ${column.column} draws a sample twice`);
    for (const dot of marks.dots) {
      assert(dot.point.every((value, axis) => value === points[dot.sample][axis]), `column ${column.column} dot ${dot.sample} moved`);
    }
  }
  assert(drawn === 1172 && resampledTotal === 3024 && drawn < resampledTotal, "dots are the distinct first_row samples, not every resampled point");
  assert(recordsByColumn(firstRowRecords.columns, 118, "first_row").size === 118, "first_row records keep their column ids");
  assert(!viewer.includes("ROW_BAND_LABEL_ANCHOR"), "column index labels are not shifted onto a row band");
  assert(page.includes('id="fo-rows"'), "the order sheet has a first_row toggle");
  assert(viewer.includes('line.userData.role = "first-row"'), "first_row lines are not the seam toggle");
  const trimmed = trimmedLayers(parseObjPolylines(readFileSync(join(root, "experiments/bunny-height-cylinder-split/column-side-drop/trimmed.obj"), "utf8")).polylines);
  assert(trimmed.length > 0 && trimmed.every((layer) => layer.role === "trimmed" && layer.hidesColumn0 === false && layer.color === TRIMMED_COLOR), "trimmed parts are a separate dashed layer");
  assert(app.includes('const BUNNY_COLUMN_ORDER_SHEET = "bunny-column-finish-order"'), "order sheet id is the query name");
  assert(app.includes("isBunnyFinishedOrderSheet(sheetQuery())") && app.includes("loadBunnyFinishedColumnOrder"), "the query opens the order loader");
  assert(app.includes("samePointList(parsed.polylines[0], seams.left)"), "the loader checks that column 0 coincides with the seam");
  assert(datForSheet("bunny-column-finish-order") == null, "order sheet has no dat export");
  assert(canonicalSheetId("bunny-column-finish-order") === "bunny-column-finish-order", "order sheet does not canonicalize onto official Bunny");
  const drawStart = viewer.indexOf("setFinishedColumnOrder");
  const drawEnd = viewer.indexOf("frameFinishedColumnOrder", drawStart);
  const draw = viewer.slice(drawStart, drawEnd);
  assert(draw.includes("linewidth: COLUMN_ORDER_LINE_PX"), "ordered columns use the 3px width");
  assert(draw.includes("group.rotation.set(0, 0, 0)"), "the order group is not rotated");
  assert(draw.includes('line.userData.role === "column"') && draw.includes('line.userData.role === "seam"') && draw.includes('line.userData.role === "trimmed"'), "seam visibility is separate from column 0 and from the trimmed parts");
  assert(draw.includes("addStripeStitch"), "the order sheet can draw the stitch mesh");
  assert(!draw.includes("TubeGeometry"), "ordered columns are not drawn as tubes");
  assert(draw.includes("rowBandMarks") && draw.includes("recordsByColumn"), "white dots are the recorded first_row samples");
  assert(draw.includes("Math.floor((segments - 1) / 2)"), "column index labels sit on the column midpoint");
  assert(draw.includes("const labelsOn = this._foLabelsOn !== false && rowsOn"), "序号 follows the row-band toggle, not the column toggle");
  assert(draw.includes("dots.visible = rowsOn && grown(dots.userData.index)"), "sample dots follow the row-band toggle");
  assert(!draw.includes("this._foLabelsOn !== false && columnsOn"), "turning 柱 off does not hide 序号");
  assert(!draw.includes("dots.visible = columnsOn"), "turning 柱 off does not hide the sample dots");
  assert(draw.includes('line.visible = columnsOn && grown(line.userData.index)'), "column lines still follow the 柱 toggle");
  assert(draw.includes('sprite.visible = labelsOn && grown(sprite.userData.index)'), "the 序号 toggle can still hide the labels");
  assert(page.includes('id="fo-labels"') && app.includes("setFinishedOrderLabelsVisible"), "the 序号 button still toggles labels");
  assert(app.includes("白色小圆点是 first_row 记在行带上的采样点") && page.includes("白色小圆点是 first_row 记在行带上的采样点"), "the order note describes row-band dots");
  assert(app.includes("序号在柱线中点") && page.includes("序号在柱线中点"), "the order note puts 序号 back on the column midpoint");
  assert(app.includes("关掉柱不会把它们藏起来") && page.includes("关掉柱不会把它们藏起来"), "the order note says 柱 does not hide dots or 序号");
  const finishDrawEnd = viewer.indexOf("frameColumnFinish", viewer.indexOf("setColumnFinish"));
  const finishDraw = viewer.slice(viewer.indexOf("setColumnFinish"), finishDrawEnd);
  assert(!finishDraw.includes("finished-column-order"), "the finish draw path does not load the order sheet");
}

assertFinishedColumnOrder();

function assertBunnyStepPages() {
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const page = readFileSync(join(root, "index.html"), "utf8");
  assert(app.includes('BUNNY_STEP_PAGES_SHEET'), "step pages have a sheet id");
  assert(app.includes("loadBunnyStepPages"), "the query opens the step-page loader");
  assert(app.includes('const BUNNY_COLUMN_ORDER_SHEET = "bunny-column-finish-order"'), "the order sheet id is unchanged");
  assert(page.includes('id="load-bunny-step-pages"'), "the step sheet is a separate menu item");
  assert(page.includes('id="load-bunny-column-order"'), "the order sheet stays on the menu");
  const welded = weldCutMeshText(readFileSync(join(root, "experiments/bunny-height-cylinder-split/root_mesh.obj"), "utf8"));
  assert(welded.weldedPairs === 48 && welded.vertexCount === 5180 && welded.triangleCount === 10137 && welded.collapsed === 0, "the old cut still welds 48 coincident seam vertices");
  const cutSha = createHash("sha256").update(readFileSync(join(root, "experiments/bunny-step-pages/run/cut.obj"))).digest("hex");
  assert(cutSha === "1a00127aee3d7bb19a04ef6bba3d1ea872592379bf66b5cef38e3cc44a7db683", "step page 1 uses this run's cut mesh");
  const circles = JSON.parse(readFileSync(join(root, "experiments/bunny-step-pages/run/stitchmesh_circles.json"), "utf8"));
  const points = JSON.parse(readFileSync(join(root, "experiments/bunny-step-pages/run/points_final.json"), "utf8"));
  const preliminary = buildCircleStitchMesh(circles, points.columns);
  const pairedText = readFileSync(join(root, "experiments/bunny-step-pages/run/KnittingStitches-paired.obj"), "utf8");
  const pairedFaces = pairedText.split("\n").filter((line) => line.startsWith("f ")).length;
  assert(preliminary.mesh.faceCount !== pairedFaces && pairedFaces === 3214, "page 4 is the pre-pairing stitch mesh, not the paired 3214-face mesh");
  const rings = JSON.parse(readFileSync(join(root, "experiments/bunny-step-pages/run/path_rings_endpoint_adjusted.json"), "utf8"));
  const offsets = pairedText.match(/circleFaceOffsets=([0-9,]+)/)[1].split(",").map(Number);
  const sequenced = pathSequenceFromRings(rings, offsets);
  assert(sequenced.count === pairedFaces, "the endpoint-adjusted path covers the paired stitch mesh");
  const step4 = loadStepReadableMap(readFileSync(join(root, "experiments/bunny-step-pages/readable-map-step4.txt"), "utf8"), 4);
  assert(step4.rows.length === 313 && step4.cells.length === 3365, "step4 readable map is 313 rows");
  assert(step4.cells.some((cell) => String(cell.token).startsWith("F")), "step4 keeps front-bed tokens");
  assert(step4.xfers.some((row) => row.moves.some((move) => move.flip)), "step4 flip lines stay on the map");
  assert(existsSync(join(root, "experiments/bunny-step-pages/readable-map-step4.xls")), "step4 xls is kept with the txt");
  const stepMeta = JSON.parse(readFileSync(join(root, "experiments/bunny-step-pages/exp-readable-map-meta.json"), "utf8"));
  const stepExcel = parseExcelReadableMap(readFileSync(join(root, "experiments/bunny-step-pages/exp-readable-map.xls")));
  assert(stepMeta.partialStop == null && stepMeta.rings === 15 && stepMeta.terms === 3214, "the step readable map drew all 15 rings");
  assert(stepExcel.source === "excel" && stepExcel.rows.length === stepMeta.sheetRows && stepExcel.rows.length === 643, "page 6 is the Excel bed chart");
  assert(!stepExcel.cells.some((cell) => cell.termColor), "page 6 does not recolor F and B tokens");
  assert(
    stepExcel.cells.some((cell) => cell.fill === "rgb(204,204,255)") && stepExcel.cells.some((cell) => cell.fill === "rgb(255,204,0)"),
    "page 6 uses the Excel transfer and wrap fills",
  );
  const ring8 = (stepMeta.rotations || []).find((item) => item.afterRing === 8);
  assert(ring8 && ring8.repetitions === 1 && ring8.endBefore === "F0" && ring8.endAfter === "B0", "ring 8 rotates its end stitch from F0 to B0");
  assert(app.includes("stepReadableXlsUrl") && app.includes("bundle.excelMap") && app.includes("page === 6 ? bundle.excelMap"), "page 6 shows the Excel schedule map");
  assert(existsSync(join(root, "experiments/bunny-step-pages/knitcode.json")), "the earlier step4 knitting table stays on disk");
  const knit = parseKnitCode(JSON.parse(readFileSync(join(root, "experiments/bunny-step-pages/exp-knitcode-v3.json"), "utf8")));
  const opening = knit.rows.filter((row) => String(row.label || "").startsWith("开头")).length;
  assert(knit.rows.length === 902 && knit.rows[0].cells.length === 54 && opening === 34, "page 7 is the 3.0 table, 34 opening rows and 54 columns");
  assert(
    knit.rows.some((row) => row.label.includes("转筒") && row.label.includes("course 157")) &&
      knit.rows.some((row) => row.label.includes("转筒") && row.label.includes("course 299")),
    "3.0 keeps the rotations after rings 8 and 14",
  );
  assert(existsSync(join(root, "public/knitcode-dat/bunny-step-pages.dat")), "the step sheet dat is published with the table");
  assert(
    readFileSync(join(root, "src/knitcode-dat.js"), "utf8").includes("experiments/bunny-step-pages/exp-knitcode-v3.json"),
    "the step sheet dat is the 3.0 table",
  );
  const sharedFaces = readFileSync(join(root, "experiments/bunny-height-cylinder-split/column-order/KnittingStitches.obj"), "utf8").split("\n").filter((line) => line.startsWith("f ")).length;
  assert(sharedFaces === 3183, "the order sheet stitch mesh stays 3183 faces");
}

assertBunnyStepPages();

function assertDenseThinStepPages() {
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const dir = join(root, "experiments/dense-thin-step-pages");
  const bunnyStart = app.indexOf("async function buildBunnyStepBundle");
  const denseStart = app.indexOf("async function buildDenseThinStepBundle");
  const denseEnd = app.indexOf("function applyBunnyStepPage", denseStart);
  const bunnyBody = app.slice(bunnyStart, denseStart);
  const denseBody = app.slice(denseStart, denseEnd);
  assert(app.includes('DENSE_THIN_STEP_PAGES_SHEET') && app.includes("loadDenseThinStepPages"), "dense thin step pages have a loader");
  assert(page.includes('id="load-dense-thin-step-pages"'), "dense thin step pages are a separate menu item");
  assert(page.includes('id="load-bunny-step-pages"') && page.includes('id="load-dense-thin-cylinder"'), "bunny step pages and official dense thin stay on the menu");
  assert(bunnyBody.includes("uncut.vertexCount !== 2090"), "bunny step pages still require 2090 uncut vertices");
  assert(bunnyBody.includes('columns.length !== 118') || bunnyBody.includes("stepColumnLayers(weldedText, stepWeldedPreview)"), "bunny columns stay on the 118-column call");
  assert(bunnyBody.includes("course 157") && bunnyBody.includes("course 299"), "bunny 3.0 still checks its own rotation courses");
  assert(!denseBody.includes("2090"), "dense thin step pages do not require 2090 vertices");
  assert(!denseBody.includes("!== 118"), "dense thin step pages do not require 118 columns");
  assert(!denseBody.includes("!== 25"), "dense thin step pages do not require a 25-point generatrix");
  assert(!denseBody.includes("3214"), "dense thin step pages do not require 3214 terms");
  assert(!denseBody.includes("!== 15") && !denseBody.includes("!== 313") && !denseBody.includes("!== 902"), "dense thin step pages do not reuse bunny ring, row, or knit sizes");
  assert(!denseBody.includes("course 157") && !denseBody.includes("course 299"), "dense thin step pages do not require bunny rotation labels");
  assert(!denseBody.includes("readable-map-step1") && !denseBody.includes("readable-map-step2") && !denseBody.includes("readable-map-step3"), "dense thin step pages do not read the missing readable-map steps");
  assert(denseBody.includes("4160") || denseBody.includes("DENSE_THIN_STEP_UNCUT_VERTICES"), "dense thin uncut mesh is 4160 vertices");
  assert(denseBody.includes("DENSE_THIN_STEP_CIRCLES"), "dense thin stitch circles come from this run");
  assert(denseBody.includes("pieceCount: pieces.length"), "dense thin step pages pass one height piece");
  assert(
    readFileSync(join(root, "src/viewer.js"), "utf8").includes('expectedPieces === 5 ? "排序预览应该是 5 块"'),
    "the order sheet still requires 5 pieces when no count is passed",
  );
  assert(app.includes("page === 6 ? bundle.excelMap"), "page 6 still shows the Excel bed chart");
  for (const name of ["readable-map-step1.txt", "readable-map-step2.txt", "readable-map-step3.txt", "readable-map-step1.xls", "readable-map-step2.xls", "readable-map-step3.xls"]) {
    assert(!existsSync(join(dir, name)), `${name} is not invented for this run`);
  }
  assert(existsSync(join(dir, "exp-readable-map.xls")) && existsSync(join(dir, "exp-readable-map-meta.json")), "page 6 is the excel readable map and its meta");
  assert(existsSync(join(dir, "exp-knitcode-v3.json")), "page 7 is exp-knitcode-v3.json");
  assert(!existsSync(join(dir, "run/pieces/C1")), "this run has one height piece, C0");
  const uncut = parseVertexColoredTriangles(readFileSync(join(dir, "run/uncut.obj"), "utf8"));
  assert(uncut.vertexCount === 4160, "uncut mesh has 4160 vertices");
  const center = JSON.parse(readFileSync(join(dir, "run/centerline.json"), "utf8"));
  assert(center.points_xyz.length === 65 && center.unit_w === 2.5 && center.unit_h === 2.5, "generatrix is 65 points at unitW = unitH = 2.5");
  const cut = parseVertexColoredTriangles(readFileSync(join(dir, "run/cut.obj"), "utf8"));
  const boundaries = JSON.parse(readFileSync(join(dir, "run/cut_boundaries.json"), "utf8"));
  const left = polylineFromVertexIds(cut.positions, boundaries.left);
  const weldedParsed = parseObjPolylines(readFileSync(join(dir, "run/welded-columns.obj"), "utf8"));
  const weldedPreview = JSON.parse(readFileSync(join(dir, "run/welded-preview.json"), "utf8"));
  assert(!weldedParsed.extraComponents && weldedPreview.columns.length === 72, "welded columns are 72 polylines");
  const welded = orderColumnLayers(weldedParsed.polylines, weldedPreview.columns);
  assert(welded.length === 72 && welded[0].role === "column" && !welded[0].seamSide, "column 0 stays a column, separate from the seam toggle");
  assert(samePointList(weldedParsed.polylines[0], left), "column 0 coincides with the left seam");
  const stats = JSON.parse(readFileSync(join(dir, "run/pieces/C0/stats.json"), "utf8"));
  const piece = parseVertexColoredTriangles(readFileSync(join(dir, "run/pieces/C0/mesh.obj"), "utf8"));
  assert(piece.vertexCount === stats.V && piece.triangleCount === stats.F, "C0 mesh matches its stats");
  const circles = JSON.parse(readFileSync(join(dir, "run/stitchmesh_circles.json"), "utf8"));
  const points = JSON.parse(readFileSync(join(dir, "run/points_final.json"), "utf8"));
  const preliminary = buildCircleStitchMesh(circles, points.columns, 30);
  assert(preliminary.offsets.length === 31 && preliminary.mesh.faceCount === 1216, "page 4 is 30 preliminary stitch circles");
  const pairedText = readFileSync(join(dir, "run/KnittingStitches-paired.obj"), "utf8");
  const paired = parseStitchObj(pairedText);
  const offsets = circleOffsetsFromHeader(pairedText);
  const rings = JSON.parse(readFileSync(join(dir, "run/path_rings_endpoint_adjusted.json"), "utf8"));
  const sequenced = pathSequenceFromRings(rings, offsets);
  assert(paired.faceCount === 1217 && sequenced.count === paired.faceCount && offsets.length === 31, "page 5 path covers the paired 30-circle mesh");
  assert(preliminary.mesh.faceCount !== paired.faceCount, "page 4 is not the paired mesh");
  const meta = JSON.parse(readFileSync(join(dir, "exp-readable-map-meta.json"), "utf8"));
  const excel = parseExcelReadableMap(readFileSync(join(dir, "exp-readable-map.xls")));
  assert(meta.partialStop == null && meta.rings === 30 && meta.terms === 1217 && excel.rows.length === meta.sheetRows, "page 6 draws all 30 rings from the excel map");
  assert(!excel.cells.some((cell) => cell.termColor), "page 6 does not recolor F and B tokens");
  assert(
    excel.cells.some((cell) => cell.fill === "rgb(204,204,255)") && excel.cells.some((cell) => cell.fill === "rgb(255,204,0)"),
    "page 6 uses the Excel transfer and wrap fills",
  );
  const knitRaw = JSON.parse(readFileSync(join(dir, "exp-knitcode-v3.json"), "utf8"));
  const knit = parseKnitCode(knitRaw);
  const opening = knit.rows.filter((row) => String(row.label || "").startsWith("开头")).length;
  assert(knitRaw.optimization.label === "3.0" && knit.rows.length === 154 && knit.rows[0].cells.length === 35 && opening === 34, "page 7 is this run's 3.0 table");
  assert(existsSync(join(root, "public/knitcode-dat/dense-thin-step-pages.dat")), "the dense thin step dat is published with the table");
  const dat = datForKnitSheet("dense-thin-step-pages");
  assert(dat?.source === "experiments/dense-thin-step-pages/exp-knitcode-v3.json" && dat.filename === "dense-thin-step-pages.dat", "the step dat is this run's 3.0 table");
  assert(
    datForKnitSheet("dense-thin-cylinder")?.source.includes("official-dense-thin-readable-row-schedule"),
    "official dense thin dat is unchanged",
  );
  assert(
    datForKnitSheet("bunny-step-pages")?.source === "experiments/bunny-step-pages/exp-knitcode-v3.json",
    "bunny step dat is unchanged",
  );
}

assertDenseThinStepPages();

function assertSharedStepPages() {
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const page = readFileSync(join(root, "index.html"), "utf8");
  const catalog = JSON.parse(readFileSync(join(root, "experiments/shared-step-pages/catalog.json"), "utf8"));
  assert(SHARED_STEP_PAGES_SHEET === "shared-step-pages" && catalog.sheet === SHARED_STEP_PAGES_SHEET, "shared sheet id is the query name");
  assert(defaultModelId(catalog) === "bunny" && modelFromCatalog(catalog, "dense-thin")?.label === "Dense Thin", "catalog lists bunny and dense-thin");
  assert(pagesForSharedModel("bunny").length === 8 && pagesForSharedModel("dense-thin").length === 8, "shared sheet reuses pages 0 through 7");
  assert(pagesForSharedModel("bunny")[0].label.includes("上下边缘"), "shared page 0 is the boundary page");
  assert(page.includes('id="load-shared-step-pages"') && page.includes('id="step-model-select"'), "shared sheet has a menu entry and a model dropdown");
  assert(page.includes('id="load-bunny-step-pages"') && page.includes('id="load-dense-thin-step-pages"'), "existing step-page menus stay");
  assert(app.includes("loadSharedStepPages") && app.includes('"?sheet=shared-step-pages"') === false, "the query opens the shared loader");
  assert(app.includes("loadBunnyStepPages") && app.includes("loadDenseThinStepPages"), "existing step-page loaders stay");
  const sharedStart = app.indexOf("async function buildSharedStepBundle");
  const sharedEnd = app.indexOf("function sharedModelInQuery", sharedStart);
  const sharedBody = app.slice(sharedStart, sharedEnd);
  assert(sharedStart > app.indexOf("function applyBunnyStepPage"), "shared loader stays outside the dense-thin builder slice");
  assert(sharedBody.includes("page0Marks") && sharedBody.includes('throw new Error("第 0 页不画母线")'), "shared page 0 refuses a generatrix");
  assert(!sharedBody.includes('id: "generatrix"') && !sharedBody.includes("polylinePositions(bundle.generatrix)"), "shared bundle does not build a generatrix line");
  assert(sharedBody.includes("pieceCount: pieces.length") && sharedBody.includes('seamOverlay(left, "left")') && sharedBody.includes("hidesColumn0"), "shared columns keep column 0 separate from the seam");
  assert(app.includes('lines.some((line) => line.id === "generatrix")'), "shared page 0 does not send a generatrix to the viewer");
  assert(app.includes('add("generatrix", "母线"'), "bunny and dense-thin page 0 still have the generatrix toggle");
  for (const id of ["bunny", "dense-thin"]) {
    const dir = join(root, "experiments/shared-step-pages", id);
    const page0 = JSON.parse(readFileSync(join(dir, "page0.json"), "utf8"));
    const marks = page0Marks(page0);
    assert(page0.draw_generatrix === false && marks.drawGeneratrix === false, `${id} page 0 does not draw the generatrix`);
    assert(marks.lines.map((line) => line.id).join(",") === "lower,upper", `${id} page 0 marks only the two edges`);
    assert(marks.points.map((point) => point.id).join(",") === "lower-point,upper-point", `${id} page 0 marks the two endpoints`);
    assert(marks.note.includes("unitW") && marks.note.includes("unitH") && marks.note.includes(String(page0.unitW)) && marks.note.includes(String(page0.unitH)), `${id} page 0 writes unitW and unitH`);
    assert(marks.lines[0].positions.length === page0.lower_edge_xyz.length * 6, `${id} lower edge is a closed loop`);
    const dat = datForKnitSheet("shared-step-pages", id);
    const file = join(root, "public/knitcode-dat", dat.filename);
    assert(dat?.path === `knitcode-dat/shared-step-pages-${id}.dat` && existsSync(file), `${id} dat is the selected model's file`);
    assert(dat.source === `experiments/shared-step-pages/${id}/stage7/exp-knitcode-v3.json`, `${id} dat points at that model's 3.0 table`);
    const existing = id === "bunny" ? "bunny-step-pages" : "dense-thin-step-pages";
    const existingCut = createHash("sha256").update(readFileSync(join(root, "experiments", existing, "run/cut.obj"))).digest("hex");
    const sharedCut = createHash("sha256").update(readFileSync(join(dir, "run/cut.obj"))).digest("hex");
    assert(existingCut === sharedCut, `${id} shared run matches the existing step run`);
    assert(existsSync(join(dir, "run/pieces")), `${id} page 2 cylinders are in the shared model directory`);
  }
  assert(datForKnitSheet("shared-step-pages") == null, "shared dat needs the selected model");
  assert(datForKnitSheet("bunny-step-pages")?.filename === "bunny-step-pages.dat", "bunny step dat is unchanged");
  assert(datForKnitSheet("dense-thin-step-pages")?.filename === "dense-thin-step-pages.dat", "dense thin step dat is unchanged");
  let threw = false;
  try {
    page0Marks({ ...JSON.parse(readFileSync(join(root, "experiments/shared-step-pages/bunny/page0.json"), "utf8")), draw_generatrix: true });
  } catch {
    threw = true;
  }
  assert(threw, "draw_generatrix true is refused");
}

assertSharedStepPages();

function assertFailedStepProgress() {
  const app = readFileSync(join(root, "src/main.js"), "utf8");
  const page = readFileSync(join(root, "index.html"), "utf8");
  assert(page.includes('id="step-progress"'), "failed-step progress has a panel");
  assert(app.includes('else if (page === 4) sceneKey = "prelim"'), "page 4 is only the preliminary stitch");
  assert(app.includes('sceneKey = bundle.scenes.partialPair ? "partialPair" : "prelim"'), "reconstructed pairing stays off the finished page 5 mesh");
  assert(app.includes("stitch: preliminary.mesh"), "page 4 still draws the preliminary stitchmesh");
  assert(!app.includes("初步针目不该和第 5 页是同一份面数"), "equal preliminary and page 5 face counts still load");
  assert(app.includes('page === 4 ? "stitch" : "path"'), "page 5 stays on path order after threading");
  const pathSlider = app.slice(app.indexOf("function stepPageShowsPath"), app.indexOf("function finishedOrderSummaryText"));
  assert(pathSlider.includes("bunnyStepPage === 5") && !pathSlider.includes("bunnyStepPage === 4"), "the path slider stays on page 5");
  assert(app.includes("isReconstructedPairingPage"), "page 5 stays reachable when available pages stop at page 4");
  assert(app.includes("bunnyStepPage === 7") && app.includes("page7ProgressNote"), "page 7 optimization progress stays");
  assert(app.includes('throw new Error("编织码不是 3.0")') && app.includes("isFormalKnit30"), "formal knit code still has to be 3.0");
  assert(app.includes("formal30 === false") && app.includes("model?.dat == null"), "partial tables do not offer a DAT");
  const progressSrc = readFileSync(join(root, "src/failed-step-progress.js"), "utf8");
  assert(progressSrc.includes(SCHEDULE_TABLE_LABEL) && progressSrc.includes(PREFIX_TABLE_LABEL) && progressSrc.includes(PARTIAL_PAIR_LABEL), "the two failed steps use their own labels");
  assert(app.includes("SCHEDULE_TABLE_LABEL") && app.includes("PREFIX_TABLE_LABEL") && app.includes("PARTIAL_PAIR_LABEL"), "page 5 and page 7 show those labels");
  assert(isReconstructedPairingPage(5, { pairingProgress: { failures: 1 }, hasFinal: false }), "reconstructed pairing progress is shown on page 5");
  assert(!isReconstructedPairingPage(4, { pairingProgress: { failures: 1 }, hasFinal: false }), "page 4 does not take the pairing progress");
  assert(!isReconstructedPairingPage(5, { pairingProgress: { failures: 1 }, hasFinal: true }), "a finished page 5 is not replaced by reconstructed progress");
  assert(!isReconstructedPairingPage(5, { hasFinal: false }), "page 5 without pairing progress stays closed");
  for (const pages of [STEP_PAGES, DENSE_THIN_STEP_PAGES]) {
    const page4 = pages.find((item) => item.id === 4);
    const page5 = pages.find((item) => item.id === 5);
    assert(page4.note.includes("右侧插入") && page4.note.includes("右侧奇偶") && page4.note.includes("最后一圈"), "page 4 is preliminary generation, including right insert, parity, and the last circle");
    assert(page4.note.includes("stitchmesh_circles.json") && page4.note.includes("points_final.json") && page4.note.includes("按圈"), "page 4 keeps its files and the circle slider");
    assert(page4.note.includes("#8c8c8c"), "page 4 keeps the gray stitch edges");
    assert(page5.note.includes("端点配对") && page5.note.includes("减针顺序") && page5.note.includes("端点类型"), "page 5 is pairing, decrease order, and endpoint types");
    assert(page5.note.includes("穿起来之后的 path 顺序") && page5.note.includes("KnittingStitches-paired.obj") && page5.note.includes("path_rings_endpoint_adjusted.json"), "page 5 keeps the threaded path slider and its files");
    assert(!page5.note.includes("右列奇偶") && !page5.note.includes("右侧奇偶") && !page5.note.includes("按圈"), "page 5 does not also do right-column parity or circle index");
  }
  assert(DENSE_THIN_STEP_PAGES.find((item) => item.id === 4).note.includes("30 圈"), "dense thin page 4 still names its 30 circles");
  assert(page5ProgressNote().includes("事后还原") && page5ProgressNote().includes("配对没有完成") && page5ProgressNote().includes("初步针目"), "page 5 progress says the pairing was reconstructed and did not finish");
  assert(!app.includes("对比图"), "this change does not add a comparison image");
  const bunnyKnit = JSON.parse(readFileSync(join(root, "experiments/shared-step-pages/bunny/stage7/exp-knitcode-v3.json"), "utf8"));
  assert(isFormalKnit30(bunnyKnit) && bunnyKnit.optimization.label === "3.0", "accepted bunny 3.0 stays formal 3.0");
  const noDensify = join(root, "experiments/shared-step-pages/bunny-no-densify");
  assert(!existsSync(join(noDensify, "run/KnittingStitches-paired.obj")), "the failed pairing run did not write a paired mesh");
  assert(!existsSync(join(root, "public/knitcode-dat/shared-step-pages-bunny-no-densify.dat")), "bunny-no-densify has no DAT");
  const pairing = describeEndpointPairing(JSON.parse(readFileSync(join(noDensify, "progress/endpoint-pairing-progress.json"), "utf8")));
  assert(pairing.specials === 53 && pairing.resolved === 52 && pairing.failures === 1, "pairing progress is 53, 52, 1");
  assert(
    pairing.failure.circle === 10 && pairing.failure.column === 118 && pairing.failure.sampleText === "(118, 20)" && pairing.failure.matches === 0 && pairing.failure.left === 117 && pairing.failure.right === 0 && pairing.failure.pointA === "(117, 20)" && pairing.failure.pointB === "(0, 16)",
    "the failed endpoint is circle 10 end, column 118, sample (118, 20)",
  );
  assert(pairing.rows.length === 13 && pairing.missing.join(",") === "4,15", "the per-circle table skips circles 4 and 15");
  assert(pairing.rows.find((row) => row.circle === 10).failed === 1, "circle 10 is the failed row");
  const partialText = readFileSync(join(noDensify, "progress/KnittingStitches-partial-paired-52of53.obj"), "utf8");
  assert(partialText.startsWith("# PARTIAL endpoint pairing") && partialText.includes("52 of 53"), "the partial OBJ says it is reconstructed");
  const circles = JSON.parse(readFileSync(join(noDensify, "progress/stitchmesh_circles_partial-paired-52of53.json"), "utf8"));
  const prelim = JSON.parse(readFileSync(join(noDensify, "run/stitchmesh_circles.json"), "utf8"));
  const points = JSON.parse(readFileSync(join(noDensify, "run/points_final.json"), "utf8"));
  const partialMesh = buildCircleStitchMesh(circles, points.columns, 15);
  const prelimMesh = buildCircleStitchMesh(prelim, points.columns, 15);
  assert(partialMesh.mesh.faceCount === 3144 && prelimMesh.mesh.faceCount === 3144 && partialMesh.offsets.join(",") === prelimMesh.offsets.join(","), "partial pairing keeps 3144 faces because insertion does not split faces");
  assert(partialMeshNote().includes("52/53") && partialMeshNote().includes("(118, 20)") && partialMeshNote().includes("不是原运行写出的文件"), "the partial mesh note says it was reconstructed");
  const home = join(root, "experiments/shared-step-pages/bunny-home-failed");
  assert(!existsSync(join(root, "public/knitcode-dat/shared-step-pages-bunny-home-failed.dat")), "bunny-home-failed has no DAT");
  assert(!existsSync(join(home, "stage7/exp-knitcode-v3.json")), "the failed knit run did not write a 3.0 table");
  const scheduleRaw = JSON.parse(readFileSync(join(home, "stage7/schedule-knitcode.json"), "utf8"));
  const schedule = describeScheduleTable(scheduleRaw);
  assert(!isFormalKnit30(scheduleRaw) && schedule.title === SCHEDULE_TABLE_LABEL && schedule.formal30 === false && schedule.knit.rows.length === 1314 && schedule.knit.rows[0].cells.length === 54, "the schedule is the 1314×54 pre-optimization table");
  const prefixRaw = JSON.parse(readFileSync(join(home, "progress/prefix-optimized-through-course41.partial.json"), "utf8"));
  const prefix = describePartialPrefix(prefixRaw);
  assert(!isFormalKnit30(prefixRaw) && prefix.title === PREFIX_TABLE_LABEL && prefix.formal30 === false && prefix.knit.rows.length === 212 && prefix.knit.rows[0].cells.length === 54, "the prefix is the informal 212×54 table");
  const optimizer = describeOptimizerProgress(JSON.parse(readFileSync(join(home, "progress/optimizer-progress.json"), "utf8")));
  assert(optimizer.completed === 17 && optimizer.segments === 87 && optimizer.lastCourse === 41 && optimizer.failedCourse === 42 && optimizer.readableRow === 115 && optimizer.error === "B38→B37 is blocked by 92" && optimizer.notReached === 69, "optimizer progress stops at course 42, readable row 115");
  assert(page7ProgressNote().includes(SCHEDULE_TABLE_LABEL) && page7ProgressNote().includes(PREFIX_TABLE_LABEL) && page7ProgressNote().includes("没有正式 3.0"), "page 7 names both tables and does not call them formal 3.0");
  const bunnyCircles = createHash("sha256").update(readFileSync(join(root, "experiments/shared-step-pages/bunny/run/stitchmesh_circles.json"))).digest("hex");
  const denseCircles = createHash("sha256").update(readFileSync(join(root, "experiments/shared-step-pages/dense-thin/run/stitchmesh_circles.json"))).digest("hex");
  assert(bunnyCircles.length === 64 && denseCircles.length === 64 && bunnyCircles !== denseCircles, "successful models keep their own page-4 stitch files");
}

assertFailedStepProgress();

console.log("project checks ok");
