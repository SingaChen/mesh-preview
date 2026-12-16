/**
 * Step pages for one dense_thin_cylinder run.
 * unitW and unitH are this model's 2.5, not the bunny pair.
 * Pages 0–4 are the stages that finished. Later pages stay on the stop.
 */

import { orderRamp } from "./column-order.js";
import { polylineToSegments } from "./cross-bucket-columns.js";

export const DENSE_THIN_STEP_PAGES_SHEET = "dense-thin-step-pages";

export const DENSE_THIN_STOP =
  "path_generate 在第 23 圈（131 针）写出之后停下：ERROR: No valid parity adjustment for left range。[extractRows] path_generate failed。RuntimeError: Row/path generation failed for iteration_0_cut。特殊短列端点配对、readable map、编织码 3.0 没有跑。";

export const DENSE_THIN_STEP_PAGES = [
  {
    id: 0,
    label: "0. 原始网格与母线",
    note: "Dense Thin Cylinder 的 mainBranch.obj。母线是角度 0 的直母线，从 (20, 0, 0) 到 (20, 80, 0)，65 个网格点。unitW = 2.5，unitH = 2.5，来自这份模型自己的 knittingCase，不是 bunny 的 2。",
  },
  {
    id: 1,
    label: "1. 切开网格与左右缝",
    note: "热切沿这条母线切开后的 cut。左右缝是切开后重合的两条岸，从下缘到上缘，各 65 个点。开关分开。",
  },
  {
    id: 2,
    label: "2. 切开结果与各部分条纹与等值线以及整体最终焊接结果",
    note: "这次没有按高度再切成多块。画面是这一张切开网格，加上条纹抽列后的 73 条重采样柱，序号 0 到 72。没有各块等值线文件。",
  },
  {
    id: 3,
    label: "3. 重采样结果与first_row行带显示",
    note: "重采样柱来自 cols_resample。行带只连接 first_rows.xls 里落在折线上的采样。有 13 格的序号超出折线长度，那些格没有画。",
  },
  {
    id: 4,
    label: "4. 各圈stitch初步生成结果",
    note: "path_generate 写下的前 23 圈，共 1153 面。双滑块按圈选。下一圈没有生成。",
  },
  {
    id: 5,
    label: "5. 完成特殊短列端点配对后的stitch生成结果，以及连续可滑动的stitchpath",
    note: DENSE_THIN_STOP,
  },
  {
    id: 6,
    label: "6. readable map",
    note: DENSE_THIN_STOP,
  },
  {
    id: 7,
    label: "7. 编织码",
    note: DENSE_THIN_STOP,
  },
];

export function denseColumnLayers(columns) {
  return columns.map((column, index) => ({
    index,
    type: "COLUMN",
    role: "column",
    seamSide: null,
    color: orderRamp(index, columns.length),
    positions: polylineToSegments(column.points),
  }));
}

function circleRgb(index) {
  const h = (index * 47) % 360;
  const s = 0.62;
  const l = 0.58;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
  };
  return [f(0), f(8), f(4)];
}

/** OBJ face order is the path_generate ring order. One color per completed ring. */
export function stitchMeshByRings(text, termCounts) {
  const verts = [];
  const faces = [];
  for (const line of String(text).split("\n")) {
    if (line.startsWith("v ")) {
      const parts = line.trim().split(/\s+/);
      verts.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
    } else if (line.startsWith("f ")) {
      faces.push(line.trim().split(/\s+/).slice(1).map((tok) => Number(tok.split("/")[0]) - 1));
    }
  }
  const expected = termCounts.reduce((sum, count) => sum + count, 0);
  if (faces.length !== expected) throw new Error(`针目面数 ${faces.length} 和 ${expected} 圈对不上`);
  const offsets = [0];
  let cursor = 0;
  const faceColors = [];
  const stitches = [];
  termCounts.forEach((count, circleIndex) => {
    const color = circleRgb(circleIndex);
    for (let index = 0; index < count; index += 1) {
      faceColors.push(color);
      stitches.push({
        face: cursor + index,
        circle: circleIndex + 1,
        index_in_circle: index,
        direction: 0,
        Type: 0,
      });
    }
    cursor += count;
    offsets.push(cursor);
  });
  let triVerts = 0;
  let edgeSegs = 0;
  const triOffsets = new Int32Array(faces.length + 1);
  const edgeOffsets = new Int32Array(faces.length + 1);
  faces.forEach((face, faceIndex) => {
    triOffsets[faceIndex] = triVerts;
    edgeOffsets[faceIndex] = edgeSegs;
    triVerts += Math.max(0, face.length - 2) * 3;
    edgeSegs += face.length;
  });
  triOffsets[faces.length] = triVerts;
  edgeOffsets[faces.length] = edgeSegs;
  const positions = new Float32Array(triVerts * 3);
  const colors = new Float32Array(triVerts * 3);
  const edges = new Float32Array(edgeSegs * 6);
  let positionCursor = 0;
  let edgeCursor = 0;
  faces.forEach((face, faceIndex) => {
    const color = faceColors[faceIndex];
    for (let index = 1; index + 1 < face.length; index += 1) {
      for (const id of [face[0], face[index], face[index + 1]]) {
        const vert = verts[id];
        positions[positionCursor++] = vert[0];
        positions[positionCursor++] = vert[1];
        positions[positionCursor++] = vert[2];
        colors[positionCursor - 3] = color[0];
        colors[positionCursor - 2] = color[1];
        colors[positionCursor - 1] = color[2];
      }
    }
    for (let index = 0; index < face.length; index += 1) {
      const a = verts[face[index]];
      const b = verts[face[(index + 1) % face.length]];
      edges[edgeCursor++] = a[0];
      edges[edgeCursor++] = a[1];
      edges[edgeCursor++] = a[2];
      edges[edgeCursor++] = b[0];
      edges[edgeCursor++] = b[1];
      edges[edgeCursor++] = b[2];
    }
  });
  return {
    mesh: { positions, colors, edges, faceCount: faces.length, triOffsets, edgeOffsets },
    offsets,
    stitches,
  };
}

/** first_rows cells that miss the polyline become -1 and are not drawn. */
export function firstRowSamples(records, pointCounts, rowCount) {
  return records.map((record) => {
    const samples = Array(rowCount).fill(-1);
    const count = pointCounts[record.column];
    for (const hit of record.hits || []) {
      if (hit.sample >= 0 && hit.sample < count) samples[hit.row] = hit.sample;
    }
    return { column: record.column, samples };
  });
}
