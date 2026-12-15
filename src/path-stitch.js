import { normalizeHalfOpenSlider } from "./range.js";

/** Show a readout, a highlight, and per-stitch labels at this window size or below. */
export const PATH_STITCH_READOUT_MAX = 16;

/** #ffe14a, written into the face color buffer. Edges stay the gray stitch stroke. */
export const PATH_STITCH_HIGHLIGHT_RGB = [1, 0.8823529411764706, 0.2901960784313726];

/**
 * One path record per stitch. `faces[pathIndex]` is the 0-based OBJ face.
 * Within a circle the path is a permutation of that circle's faces.
 */
export function indexPathSequence(data, faceCount) {
  const stitches = data?.stitches;
  const n = Number(faceCount);
  if (!Number.isInteger(n) || n < 1 || !Array.isArray(stitches) || stitches.length !== n) {
    throw new Error("path 条数和针目面数不一致");
  }
  if (data.count != null && data.count !== n) throw new Error("path 条数和记录不一致");
  const faces = new Int32Array(n);
  const seen = new Uint8Array(n);
  for (let index = 0; index < n; index += 1) {
    const stitch = stitches[index];
    if (!stitch || typeof stitch !== "object") throw new Error("path 有一针是空的");
    const face = stitch.face;
    if (!Number.isInteger(face) || face < 0 || face >= n || seen[face]) {
      throw new Error("path 的面序号不完整");
    }
    if (!Number.isInteger(stitch.circle) || stitch.circle < 1) throw new Error("path 的圈号不对");
    if (!Number.isInteger(stitch.index_in_circle) || stitch.index_in_circle < 0) {
      throw new Error("path 的圈内序号不对");
    }
    if (!Number.isInteger(stitch.direction)) throw new Error("path 的方向不对");
    if (!Number.isInteger(stitch.Type)) throw new Error("path 的 Type 不对");
    if (!Number.isInteger(stitch.column) || stitch.column < 0) throw new Error("path 的柱序号不对");
    if (!Array.isArray(stitch.left) || !Array.isArray(stitch.right)) throw new Error("path 缺少左右采样点");
    seen[face] = 1;
    faces[index] = face;
  }
  return { stitches, faces };
}

/** Each circle is one contiguous path block and a permutation of that circle's OBJ faces. */
export function assertPathFollowsCircles(stitches, offsets) {
  if (!Array.isArray(stitches) || !stitches.length) throw new Error("path 是空的");
  if (!Array.isArray(offsets) || offsets.length < 2) throw new Error("针目圈偏移不完整");
  if (offsets[0] !== 0 || offsets[offsets.length - 1] !== stitches.length) {
    throw new Error("path 没有覆盖每一圈");
  }
  for (let circle = 0; circle < offsets.length - 1; circle += 1) {
    const start = offsets[circle];
    const end = offsets[circle + 1];
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) throw new Error("针目圈偏移不完整");
    const seen = new Set();
    for (let index = start; index < end; index += 1) {
      const stitch = stitches[index];
      if (stitch.circle !== circle + 1) throw new Error("path 的圈序和面偏移不一致");
      if (stitch.index_in_circle !== index - start) throw new Error("path 在圈内的序号不连续");
      const face = stitch.face;
      if (!Number.isInteger(face) || face < start || face >= end || seen.has(face)) {
        throw new Error("path 在圈内不是这一圈的面");
      }
      seen.add(face);
    }
  }
}

/**
 * Repack triangle and edge buffers so path index i is one contiguous draw span.
 * Circle offsets stay valid: circle k occupies the same [offset, next) path indices.
 */
export function reorderStitchMesh(stitch, faceOrder) {
  const n = stitch?.faceCount;
  const triOffsets = stitch?.triOffsets;
  const edgeOffsets = stitch?.edgeOffsets;
  if (!n || triOffsets?.length !== n + 1 || edgeOffsets?.length !== n + 1) {
    throw new Error("针目网格还不能按 path 重排");
  }
  if (!faceOrder || faceOrder.length !== n) throw new Error("path 和针目面数不一致");
  const seen = new Uint8Array(n);
  let triVerts = 0;
  let edgeSegs = 0;
  for (let index = 0; index < n; index += 1) {
    const face = faceOrder[index];
    if (!Number.isInteger(face) || face < 0 || face >= n || seen[face]) throw new Error("path 的面序号不完整");
    seen[face] = 1;
    triVerts += triOffsets[face + 1] - triOffsets[face];
    edgeSegs += edgeOffsets[face + 1] - edgeOffsets[face];
  }
  const positions = new Float32Array(triVerts * 3);
  const colors = new Float32Array(triVerts * 3);
  const edges = new Float32Array(edgeSegs * 6);
  const nextTri = new Int32Array(n + 1);
  const nextEdge = new Int32Array(n + 1);
  let positionCursor = 0;
  let edgeCursor = 0;
  for (let index = 0; index < n; index += 1) {
    const face = faceOrder[index];
    nextTri[index] = positionCursor / 3;
    nextEdge[index] = edgeCursor / 6;
    const vertexStart = triOffsets[face] * 3;
    const vertexEnd = triOffsets[face + 1] * 3;
    positions.set(stitch.positions.subarray(vertexStart, vertexEnd), positionCursor);
    colors.set(stitch.colors.subarray(vertexStart, vertexEnd), positionCursor);
    positionCursor += vertexEnd - vertexStart;
    const segmentStart = edgeOffsets[face] * 6;
    const segmentEnd = edgeOffsets[face + 1] * 6;
    edges.set(stitch.edges.subarray(segmentStart, segmentEnd), edgeCursor);
    edgeCursor += segmentEnd - segmentStart;
  }
  nextTri[n] = positionCursor / 3;
  nextEdge[n] = edgeCursor / 6;
  if (positionCursor !== positions.length || edgeCursor !== edges.length) {
    throw new Error("path 重排和缓冲长度不一致");
  }
  return {
    positions,
    colors,
    edges,
    faceCount: n,
    triOffsets: nextTri,
    edgeOffsets: nextEdge,
  };
}

/**
 * Full path keeps the circle slider in charge. A narrower path window is the
 * half-open path interval, and it is not clipped back to the circle window.
 */
export function pathVisibleSpan(pathStart, pathEnd, circleStart, circleEnd, count) {
  const n = Math.max(0, Number(count) || 0);
  const [pathLo, pathHi] = n ? normalizeHalfOpenSlider([pathStart, pathEnd], n) : [0, 0];
  const full = n > 0 && pathLo === 0 && pathHi === n;
  if (!full) return { start: pathLo, end: pathHi, source: "path", full: false };
  const [circleLo, circleHi] = n ? normalizeHalfOpenSlider([circleStart, circleEnd], n) : [0, 0];
  return { start: circleLo, end: circleHi, source: "circles", full: true };
}

/** Last path index in a small window, or the start index when that handle moved. */
export function currentPathIndex(start, end, active, limit = PATH_STITCH_READOUT_MAX) {
  const count = end - start;
  if (count <= 0 || count > limit) return null;
  if (count === 1 || active === "start") return start;
  return end - 1;
}

export function samplePairs(value) {
  if (!Array.isArray(value)) return [];
  const pairs = [];
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const column = pair[0];
    const sample = pair[1];
    if (!Number.isInteger(column) || !Number.isInteger(sample)) continue;
    pairs.push([column, sample]);
  }
  return pairs;
}

function formatPairs(value) {
  const pairs = samplePairs(value);
  if (!pairs.length) return "—";
  return pairs.map((pair) => `(${pair[0]},${pair[1]})`).join(" ");
}

export function formatPathStitch(stitch, pathIndex) {
  if (!stitch || !Number.isInteger(pathIndex)) return "";
  const parts = [
    `path ${pathIndex}`,
    `面 ${stitch.face}`,
    `圈 ${stitch.circle}`,
    `圈内 ${stitch.index_in_circle}`,
    `Type ${stitch.Type}`,
    `柱 ${stitch.column}`,
    `方向 ${stitch.direction}`,
    `左 ${formatPairs(stitch.left)}`,
    `右 ${formatPairs(stitch.right)}`,
  ];
  if (stitch.matched_by) parts.push(`matched_by ${stitch.matched_by}`);
  return parts.join(" · ");
}

export function stitchCentroid(positions, triOffsets, index) {
  if (!positions || !triOffsets || index < 0 || index + 1 >= triOffsets.length) return null;
  const start = triOffsets[index] * 3;
  const end = triOffsets[index + 1] * 3;
  if (!(end > start)) return null;
  let x = 0;
  let y = 0;
  let z = 0;
  let count = 0;
  for (let cursor = start; cursor < end; cursor += 3) {
    x += positions[cursor];
    y += positions[cursor + 1];
    z += positions[cursor + 2];
    count += 1;
  }
  if (!count) return null;
  return [x / count, y / count, z / count];
}
