/**
 * Paged preview of the current bunny column pipeline.
 * Geometry is the accepted cut mesh, seams, cylinders, ordered columns,
 * resample, and the 3183-face stitch mesh. This module does not load them.
 */

import { parseReadableMap } from "./stitches.js";

export const BUNNY_STEP_PAGES_SHEET = "bunny-step-pages";

export const STEP_PAGES = [
  {
    id: 0,
    label: "0. 原始网格与母线",
    note: "未切开的 Single_Cylinder_Test.clean.obj。母线是 centerline.json 里从下缘到上缘的 25 个点。编织间距是 unitW = 2，unitH = 2。",
  },
  {
    id: 1,
    label: "1. 切开网格与左右缝",
    note: "这次沿母线切开的 cut_iteration_0.obj。左右缝顶点来自 cut_boundaries.json，在空间里重合，开关分开。这一页没有第 0 条柱。",
  },
  {
    id: 2,
    label: "2. 切开结果与各部分条纹与等值线以及整体最终焊接结果",
    note: "五块高度圆筒和每块的条纹等值线，加上整网的条纹等值线，以及排序后焊好的 118 条柱。第 0 条是左缝折线。左缝开关只藏红色切缝，不藏第 0 条。",
  },
  {
    id: 3,
    label: "3. 重采样结果与first_row行带显示",
    note: "band-smooth 的重采样柱，以及 curve-fit 之后的 first_row 行带。实线和短列虚线都是 3 像素。白点和序号跟着行带开关。unitH = 2。",
  },
  {
    id: 4,
    label: "4. 各圈 stitch 初步生成",
    note: "各圈 stitch 的初步生成：生成时做完右侧插入、右侧奇偶规则和最后一圈处理，还没做端点配对。文件是 run/stitchmesh_circles.json，坐标用同一目录的 points_final.json。不是配对后的网格。双滑块按圈选，默认第一圈到第二圈。边是 #8c8c8c、2 像素。",
  },
  {
    id: 5,
    label: "5. 端点配对、插入、减针与穿起来的 stitch path",
    note: "特殊短列端点配对，插入配上的端点，排减针顺序，串联 stitch path，并写入端点类型。文件是 run/KnittingStitches-paired.obj，路径是 run/path_rings_endpoint_adjusted.json。双滑块按穿起来之后的 path 顺序选半开区间，拖窄后可以逐针看。",
  },
  {
    id: 6,
    label: "6. readable map",
    note: "第 5 页 path rings 的 Type 和 remain，用 dense-thin 那套课级时序画的床图。颜色是 Excel 图例。环结束时终点若在前床，就按床平衡转到 B0 或 B1。15 环都在这一张表上。",
  },
  {
    id: 7,
    label: "7. 编织码",
    note: "同一张 Excel 床图做出的 dense-thin 3.0 编织码。1.0 去掉纱嘴 16，2.0 合并移针，3.0 按源针重算纱嘴。第 8 环和第 14 环的转筒在 course 157 和 course 299。开头 34 行，没有收尾。DAT 是这张 3.0 表。",
  },
];

const FRONT_BED = { r: 0.86, g: 0.42, b: 0.24 };
const BACK_BED = { r: 0.22, g: 0.45, b: 0.86 };

function bedColor(token) {
  const text = String(token ?? "");
  if (text.startsWith("F")) return FRONT_BED;
  if (text.startsWith("B")) return BACK_BED;
  return null;
}

/** Closed mesh: weld vertices that share a position. The cut only duplicated the seam. */
export function weldCoincidentPositions(mesh, digits = 6) {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const map = new Map();
  const remap = new Uint32Array(mesh.vertexCount);
  const out = [];
  let count = 0;
  for (let i = 0; i < mesh.vertexCount; i += 1) {
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const key = `${x.toFixed(digits)} ${y.toFixed(digits)} ${z.toFixed(digits)}`;
    let id = map.get(key);
    if (id == null) {
      id = count;
      count += 1;
      map.set(key, id);
      out.push(x, y, z);
    }
    remap[i] = id;
  }
  const indices = new Uint32Array(idx.length);
  let collapsed = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = remap[idx[i]];
    const b = remap[idx[i + 1]];
    const c = remap[idx[i + 2]];
    if (a === b || b === c || a === c) collapsed += 1;
    indices[i] = a;
    indices[i + 1] = b;
    indices[i + 2] = c;
  }
  return {
    positions: Float32Array.from(out),
    indices,
    vertexCount: count,
    triangleCount: indices.length / 3,
    weldedPairs: mesh.vertexCount - count,
    collapsed,
  };
}

export function weldCutMeshText(text) {
  const positions = [];
  const indices = [];
  for (const line of String(text).split(/\n/)) {
    if (line.startsWith("v ")) {
      const p = line.trim().split(/\s+/);
      positions.push(Number(p[1]), Number(p[2]), Number(p[3]));
    } else if (line.startsWith("f ")) {
      const ids = line
        .trim()
        .split(/\s+/)
        .slice(1)
        .map((token) => Number(token.split("/")[0]) - 1);
      for (let k = 1; k + 1 < ids.length; k += 1) indices.push(ids[0], ids[k], ids[k + 1]);
    }
  }
  return weldCoincidentPositions({
    positions: Float32Array.from(positions),
    indices: Uint32Array.from(indices),
    vertexCount: positions.length / 3,
  });
}

export function polylinePositions(points) {
  const list = points || [];
  const positions = new Float32Array(Math.max(0, list.length - 1) * 6);
  let offset = 0;
  for (let index = 0; index + 1 < list.length; index += 1) {
    const a = list[index];
    const b = list[index + 1];
    positions[offset++] = a[0];
    positions[offset++] = a[1];
    positions[offset++] = a[2];
    positions[offset++] = b[0];
    positions[offset++] = b[1];
    positions[offset++] = b[2];
  }
  return positions;
}

/** Step dumps use the same row lines as readable_map.txt, plus F/B and flip lines. */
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

function buffersFromFaces(faces, faceColors) {
  let triVerts = 0;
  let edgeSegs = 0;
  const triOffsets = new Int32Array(faces.length + 1);
  const edgeOffsets = new Int32Array(faces.length + 1);
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex += 1) {
    const face = faces[faceIndex];
    triOffsets[faceIndex] = triVerts;
    edgeOffsets[faceIndex] = edgeSegs;
    triVerts += Math.max(0, face.length - 2) * 3;
    edgeSegs += face.length;
  }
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
      for (const id of [0, index, index + 1]) {
        const vert = face[id];
        positions[positionCursor++] = vert[0];
        positions[positionCursor++] = vert[1];
        positions[positionCursor++] = vert[2];
        colors[positionCursor - 3] = color[0];
        colors[positionCursor - 2] = color[1];
        colors[positionCursor - 1] = color[2];
      }
    }
    for (let index = 0; index < face.length; index += 1) {
      const a = face[index];
      const b = face[(index + 1) % face.length];
      edges[edgeCursor++] = a[0];
      edges[edgeCursor++] = a[1];
      edges[edgeCursor++] = a[2];
      edges[edgeCursor++] = b[0];
      edges[edgeCursor++] = b[1];
      edges[edgeCursor++] = b[2];
    }
  });
  return { positions, colors, edges, faceCount: faces.length, triOffsets, edgeOffsets };
}

/** Preliminary stitch faces, before special-endpoint pairing. Points are column samples. */
export function buildCircleStitchMesh(circles, pointColumns, circleCount = 15) {
  const count = Number(circleCount);
  if (!Number.isInteger(count) || count < 1) throw new Error("针目圈数不对");
  const byColumn = new Map((pointColumns || []).map((column) => [column.column, column.points]));
  const faces = [];
  const faceColors = [];
  const stitches = [];
  const offsets = [0];
  for (let circle = 1; circle <= count; circle += 1) {
    const records = circles?.[String(circle)]?.records;
    if (!Array.isArray(records)) {
      // A failed run can stop before later circles, while the last circle was already written.
      // Keep an empty span so circle offsets stay indexed by circle number.
      offsets.push(offsets[offsets.length - 1]);
      continue;
    }
    const color = circleRgb(circle - 1);
    const start = offsets[offsets.length - 1];
    for (const record of records) {
      for (const term of record.terms || []) {
        const xyz = (term.points || []).map(([column, sample]) => {
          const point = byColumn.get(column)?.[sample];
          if (!Array.isArray(point) || point.length < 3) throw new Error(`缺少采样 ${column},${sample}`);
          return point;
        });
        if (xyz.length < 3) throw new Error(`第 ${circle} 圈有一面不够三个点`);
        const face = faces.length;
        faces.push(xyz);
        faceColors.push(color);
        stitches.push({
          face,
          circle,
          index_in_circle: face - start,
          direction: 0,
          Type: Number(term.Type) || 0,
          column: record.column,
          left: term.left_edge || [],
          right: term.right_edge || [],
        });
      }
    }
    offsets.push(faces.length);
  }
  return {
    mesh: buffersFromFaces(faces, faceColors),
    offsets,
    path: { count: stitches.length, stitches },
  };
}

/** Path rings stored one circle at a time. `i` is the face inside that circle. */
export function pathSequenceFromRings(rings, offsets) {
  const stitches = [];
  for (let circle = 1; circle < offsets.length; circle += 1) {
    const path = rings?.[String(circle)]?.path;
    const start = offsets[circle - 1];
    if (!Array.isArray(path)) throw new Error(`第 ${circle} 圈没有 path`);
    path.forEach((item, index) => {
      stitches.push({
        face: start + item.i,
        circle,
        index_in_circle: index,
        direction: item.direction,
        Type: item.Type,
        column: item.column,
        left: item.left,
        right: item.right,
      });
    });
  }
  return { count: stitches.length, stitches };
}

export function circleOffsetsFromHeader(text) {
  const match = String(text).match(/circleFaceOffsets=([0-9,]+)/);
  if (!match) return null;
  return match[1].split(",").map((value) => Number(value));
}

export function polylineFromVertexIds(positions, ids) {
  const points = [];
  for (const id of ids || []) {
    const o = id * 3;
    points.push([positions[o], positions[o + 1], positions[o + 2]]);
  }
  return points;
}

export function loadStepReadableMap(text, step) {
  const map = parseReadableMap(text);
  const head = String(text).match(/readable_map_step(\d+):.*?(\d+)\s*rows,\s*(\d+)\s*cells/i);
  map.header = {
    rows: head ? Number(head[2]) : map.rows.length,
    cells: head ? Number(head[3]) : map.cells.length,
    circle: null,
    front: null,
    back: null,
  };
  map.step = step;
  map.stepLabel = `readable_map_step${step}`;
  map.source = "txt";
  for (const cell of map.cells) {
    const color = bedColor(cell.token);
    if (color) cell.termColor = color;
  }
  const flips = [];
  for (const line of String(text).split(/\n/)) {
    const match = line.match(/^\s*flip(\d+):\s*(.*)$/i);
    if (!match) continue;
    const moves = [];
    for (const token of match[2].trim().split(/\s+/).filter(Boolean)) {
      const move = token.match(/^([FB])?↔([FB])@(-?\d+)$/);
      if (!move) continue;
      moves.push({
        dir: 0,
        count: 0,
        col: Number(move[3]),
        raw: token,
        flip: true,
        from: move[1] || "",
        to: move[2] || "",
      });
    }
    if (moves.length) flips.push({ plus: false, row: Number(match[1]), index: flips.length, moves });
  }
  map.xfers = [...(map.xfers || []), ...flips];
  return map;
}
