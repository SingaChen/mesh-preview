/**
 * Preview helpers for the ordered columns after finish, smooth, scale, and
 * the bank filter. Column 0 is the left-seam polyline. The red seam overlay
 * is a different object and must not be able to hide column 0.
 */

import { parseObjPolylines, polylineToSegments } from "./cross-bucket-columns.js";

export const COLUMN_ORDER_SHEET = "bunny-column-finish-order";
export const COLUMN_ORDER_LINE_PX = 3;
export const LEFT_SEAM_COLOR = 0xff2d3a;
export const RIGHT_SEAM_COLOR = 0x3ec6ff;
export const TRIMMED_COLOR = 0xff4fd8;
export const TRIMMED_DASH = 0.55;
export const TRIMMED_GAP = 0.38;

export function orderRamp(index, count) {
  const t = count <= 1 ? 0 : index / (count - 1);
  const r = Math.round(0x24 + (0xff - 0x24) * t);
  const g = Math.round(0x5b + (0x9f - 0x5b) * t);
  const b = Math.round(0xff + (0x1c - 0xff) * t);
  return (r << 16) | (g << 8) | b;
}

export function orderColumnLayers(polylines, columns) {
  if (!Array.isArray(polylines) || polylines.length !== columns.length) {
    throw new Error("排序后的柱和记录对不上");
  }
  if (!columns.length || columns[0].indexColumn !== 0 || columns[0].type !== "LEFT") {
    throw new Error("第 0 条不是左缝");
  }
  return polylines.map((points, index) => {
    const column = columns[index];
    if (column.indexColumn !== index) throw new Error(`序号 ${column.indexColumn} 不在第 ${index} 条`);
    const color = orderRamp(index, polylines.length);
    if (index === 0 && color === LEFT_SEAM_COLOR) throw new Error("第 0 条不该用左缝的红色");
    return {
      index,
      type: column.type,
      role: "column",
      seamSide: null,
      color,
      positions: polylineToSegments(points),
    };
  });
}

export function trimmedLayers(polylines) {
  return (polylines || []).map((points, index) => ({
    index,
    role: "trimmed",
    seamSide: null,
    hidesColumn0: false,
    dashed: true,
    color: TRIMMED_COLOR,
    positions: polylineToSegments(points),
  }));
}

export function seamOverlay(points, side) {
  if (side !== "left" && side !== "right") throw new Error("切缝只能是左或右");
  return {
    role: "seam",
    seamSide: side,
    hidesColumn0: false,
    color: side === "left" ? LEFT_SEAM_COLOR : RIGHT_SEAM_COLOR,
    positions: polylineToSegments(points),
  };
}

export function samePointList(left, right, eps = 1e-4) {
  if (!left || !right || left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    for (let k = 0; k < 3; k += 1) {
      if (Math.abs(left[i][k] - right[i][k]) > eps) return false;
    }
  }
  return true;
}

/**
 * Column-index sprite anchor, in sprite-local units.
 * x = 0.5 keeps the number on the same column as the recorded point.
 * y near 0 lifts the glyph just above that point, so it stays on the row
 * band and the white dot remains visible.
 */
export const ROW_BAND_LABEL_ANCHOR = Object.freeze([0.5, 0.02]);

export function recordsByColumn(entries, count, label) {
  const map = new Map();
  for (const entry of entries || []) {
    const index = entry?.column;
    if (!Number.isInteger(index) || index < 0 || index >= count || map.has(index)) {
      throw new Error(`${label}的柱序号不对`);
    }
    map.set(index, entry);
  }
  if (map.size !== count) throw new Error(`${label}没有覆盖每一条柱`);
  return map;
}

/**
 * White dots and the column index for one ordered column.
 * `samples[row] === -1` means the column has not started on that row.
 * A later row that repeats a sample already recorded — a short column's
 * endpoint — is the same sample and is drawn once.
 * The label sits on the lowest row whose sample is not -1.
 */
export function rowBandMarks(samples, points) {
  if (!Array.isArray(samples) || !samples.length) throw new Error("first_row 没有记录");
  if (!Array.isArray(points) || points.length < 2) throw new Error("重采样点不完整");
  const seen = new Set();
  const dots = [];
  for (let row = 0; row < samples.length; row += 1) {
    const sample = samples[row];
    if (sample === -1) continue;
    if (!Number.isInteger(sample) || sample < 0 || sample >= points.length) {
      throw new Error("first_row 记录不是这一列的采样点");
    }
    if (seen.has(sample)) continue;
    seen.add(sample);
    const point = points[sample];
    if (!Array.isArray(point) || point.length !== 3 || !point.every((value) => Number.isFinite(value))) {
      throw new Error("重采样点不完整");
    }
    dots.push({ row, sample, point: [point[0], point[1], point[2]] });
  }
  if (!dots.length) throw new Error("这一列在 first_row 里没有点");
  return { dots, label: dots[0] };
}

export { parseObjPolylines };
