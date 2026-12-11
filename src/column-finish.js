/**
 * Preview helpers for the column-finish stage.
 * Joins, retreat, and deletion are already written. These functions only
 * decide how to draw the kept polylines and the columns that were removed.
 */

import { linkedChainColor, parseObjPolylines, polylineToSegments } from "./cross-bucket-columns.js";

export const COLUMN_FINISH_SHEET = "bunny-column-finish";
export const COLUMN_FINISH_LINE_PX = 3;
export const COLUMN_FINISH_REMOVED_COLOR = 0xff5c8a;
export const COLUMN_FINISH_REMOVED_DASH = 0.55;
export const COLUMN_FINISH_REMOVED_GAP = 0.38;

export function finishKeptLayers(polylines, chains) {
  if (!Array.isArray(polylines) || polylines.length !== chains.length) {
    throw new Error("保留的柱和 summary 对不上");
  }
  return polylines.map((points, index) => {
    const chain = chains[index];
    if (!Number.isInteger(chain?.id) || chain.id < 0) throw new Error("柱序号不对");
    return {
      chainId: chain.id,
      color: linkedChainColor(chain.id),
      dashed: false,
      positions: polylineToSegments(points),
    };
  });
}

export function finishRemovedLayers(polylines) {
  return polylines.map((points, index) => ({
    chainId: index,
    color: COLUMN_FINISH_REMOVED_COLOR,
    dashed: true,
    positions: polylineToSegments(points),
  }));
}

export { parseObjPolylines };
