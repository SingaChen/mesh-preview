/**
 * Shared step pages. One sheet, pages 0–7, with the model chosen from
 * experiments/shared-step-pages/catalog.json. Page 0 marks the two boundary
 * loops and their endpoints and writes unitW / unitH. It does not draw the
 * generatrix. This module does not load the meshes.
 */

import { STEP_PAGES, polylinePositions } from "./bunny-step-pages.js";
import { DENSE_THIN_STEP_PAGES } from "./dense-thin-step-pages.js";

export const SHARED_STEP_PAGES_SHEET = "shared-step-pages";

const PAGE0 = {
  id: 0,
  label: "0. 原始网格与上下边缘",
  note: "只标上边缘、下边缘和两个端点，并用文字写出 unitW 和 unitH。不画母线折线。",
};

export function pagesForSharedModel(modelId) {
  const source = modelId === "dense-thin" ? DENSE_THIN_STEP_PAGES : STEP_PAGES;
  return source.map((page) => (page.id === 0 ? { ...PAGE0 } : page));
}

export function modelsFromCatalog(catalog) {
  return (Array.isArray(catalog?.models) ? catalog.models : []).filter(
    (model) => model && typeof model.id === "string" && model.id && typeof model.label === "string",
  );
}

export function modelFromCatalog(catalog, id) {
  const key = String(id || "").trim();
  return modelsFromCatalog(catalog).find((model) => model.id === key) || null;
}

export function defaultModelId(catalog) {
  return modelsFromCatalog(catalog)[0]?.id || "";
}

function xyz(point, label) {
  if (!Array.isArray(point) || point.length < 3 || point.slice(0, 3).some((value) => !Number.isFinite(Number(value)))) {
    throw new Error(`${label}不完整`);
  }
  return [Number(point[0]), Number(point[1]), Number(point[2])];
}

function edgePoints(points, label) {
  if (!Array.isArray(points) || points.length < 3) throw new Error(`${label}不完整`);
  return points.map((point, index) => xyz(point, `${label}第 ${index} 点`));
}

/** Closed loop. A ring that already repeats its first point is not doubled. */
export function closedPolylinePositions(points, label = "边缘") {
  const list = edgePoints(points, label);
  const first = list[0];
  const last = list[list.length - 1];
  const closed = first[0] === last[0] && first[1] === last[1] && first[2] === last[2];
  return polylinePositions(closed ? list : [...list, first]);
}

export function unitText(unitW, unitH) {
  return `unitW = ${unitW}, unitH = ${unitH}`;
}

/**
 * Marks for shared page 0. `draw_generatrix` must be false: the returned
 * lines are only the lower and upper edges.
 */
export function page0Marks(page0) {
  if (!page0 || page0.draw_generatrix !== false) throw new Error("第 0 页不画母线");
  const unitW = Number(page0.unitW);
  const unitH = Number(page0.unitH);
  if (!Number.isFinite(unitW) || !Number.isFinite(unitH)) throw new Error("unitW 或 unitH 不是数字");
  const lines = [
    {
      id: "lower",
      positions: closedPolylinePositions(page0.lower_edge_xyz, "下边缘"),
      color: 0x3dce7a,
      width: 3,
      order: 8,
    },
    {
      id: "upper",
      positions: closedPolylinePositions(page0.upper_edge_xyz, "上边缘"),
      color: 0x7eb6ff,
      width: 3,
      order: 9,
    },
  ];
  if (lines.some((line) => line.id === "generatrix" || !line.positions?.length)) throw new Error("第 0 页不画母线");
  const points = [
    { id: "lower-point", position: xyz(page0.lower_point_xyz, "下端点"), color: 0xff2d3a, size: 16, order: 21 },
    { id: "upper-point", position: xyz(page0.upper_point_xyz, "上端点"), color: 0xffe14a, size: 16, order: 22 },
  ];
  const units = unitText(unitW, unitH);
  const note = String(page0.note || PAGE0.note);
  return {
    lines,
    points,
    unitW,
    unitH,
    note: note.includes(String(unitW)) && note.includes(String(unitH)) ? note : `${note} ${units}。`,
    drawGeneratrix: false,
  };
}
