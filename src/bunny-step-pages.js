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
    note: "切开前的网格。把当前 bunny 切口上 48 对重合的左右缝顶点焊回去，面数仍是 10137。母线是这条切缝，画的是左岸折线。unitW = 2，unitH = 2，没有改间距。",
  },
  {
    id: 1,
    label: "1. 切开网格与左右缝",
    note: "沿母线切开之后的网格。左右缝在空间里重合，但是两条线，可以分别开关。这一页没有第 0 条柱，左缝开关不会藏柱。",
  },
  {
    id: 2,
    label: "2. 切开结果与各部分条纹与等值线以及整体最终焊接结果",
    note: "五块按高度切开的圆筒，每块重跑之后的条纹等值线，以及排序后的 118 条柱。第 0 条是左缝折线。左缝开关只藏红色切缝，不藏第 0 条。各块没有另存顶点色条纹纹理，等值线就是存下来的条纹结果。",
  },
  {
    id: 3,
    label: "3. 重采样结果与first_row行带显示",
    note: "重采样间距是现在的 unitH = 2。行带用当前认可的 first_row：实线是记到的采样，虚线是短列接到那一圈之前的一段，都是 3 像素。白点和序号跟着行带开关。",
  },
  {
    id: 4,
    label: "4. 各圈stitch初步生成结果",
    note: "右列奇偶和末圈规则之后的 15 圈针目，3183 个面。双滑块按圈选闭区间，默认第一圈到第二圈。边是 #8c8c8c、2 像素。这份网格的目标面上已经含有特殊端点的位置。",
  },
  {
    id: 5,
    label: "5. 完成特殊短列端点配对后的stitch生成结果，以及连续可滑动的stitch path",
    note: "当前这代针目。44 个特殊端点的位置已经在目标面上，没有再插第二遍顶点；旧的 3205 面端点网格不用。路径双滑块按 path 顺序选半开区间，拖窄后可以逐针看。圈滑块仍然在。",
  },
  {
    id: 6,
    label: "6. readable map",
    note: "端点类型和挂针修正之后的 Python step4 生长图。不是旧格式床图。可以改看 step1、step2、step3。",
  },
  {
    id: 7,
    label: "7. 编织码",
    note: "由这份 step4 生长图生成的编织码。991 行：开头 34 行，主体 957 行。DAT 收尾不在这里，开头移针也没有另写。显示的是已经生成的表。",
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
