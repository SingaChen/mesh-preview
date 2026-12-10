import { normalizeHalfOpenSlider } from "./range.js";

/**
 * KnittingStitches.obj lists one polygon per stitch in generation order.
 * triOffsets[i] is the first non-indexed vertex of stitch i.
 * edgeOffsets[i] is the first line segment of stitch i.
 * Both arrays are length faceCount + 1, so [start, end) is a prefix difference.
 */
export function parseStitchObj(text) {
  const verts = [];
  const colors = [];
  const faces = [];
  for (const line of String(text ?? "").split("\n")) {
    if (line.startsWith("v ")) {
      const parts = line.trim().split(/\s+/);
      verts.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
      colors.push(parts.length >= 7 ? [Number(parts[4]), Number(parts[5]), Number(parts[6])] : [0.55, 0.55, 0.55]);
    } else if (line.startsWith("f ")) {
      faces.push(line.trim().split(/\s+/).slice(1).map((tok) => Number(tok.split("/")[0]) - 1));
    }
  }
  const triOffsets = new Int32Array(faces.length + 1);
  const edgeOffsets = new Int32Array(faces.length + 1);
  let triVerts = 0;
  let edgeSegs = 0;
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
  const colorAttr = new Float32Array(triVerts * 3);
  const edges = new Float32Array(edgeSegs * 6);
  let positionCursor = 0;
  let colorCursor = 0;
  let edgeCursor = 0;
  for (const face of faces) {
    for (let index = 1; index + 1 < face.length; index += 1) {
      for (const id of [face[0], face[index], face[index + 1]]) {
        const vert = verts[id];
        const color = colors[id];
        positions[positionCursor++] = vert[0];
        positions[positionCursor++] = vert[1];
        positions[positionCursor++] = vert[2];
        colorAttr[colorCursor++] = color[0];
        colorAttr[colorCursor++] = color[1];
        colorAttr[colorCursor++] = color[2];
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
  }
  if (positionCursor !== positions.length || colorCursor !== colorAttr.length || edgeCursor !== edges.length) {
    throw new Error("针目网格区间和缓冲长度不一致");
  }
  return { positions, colors: colorAttr, edges, faceCount: faces.length, triOffsets, edgeOffsets };
}

/** Half-open stitch span [start, end) in OBJ face order, as draw counts. */
export function stitchDrawSpan(triOffsets, edgeOffsets, start, end) {
  const n = Math.max(0, (triOffsets?.length || 1) - 1);
  const [s, e] = n ? normalizeHalfOpenSlider([start, end], n) : [0, 0];
  const vertexStart = triOffsets?.[s] ?? 0;
  const vertexEnd = triOffsets?.[e] ?? vertexStart;
  const segmentStart = edgeOffsets?.[s] ?? 0;
  const segmentEnd = edgeOffsets?.[e] ?? segmentStart;
  return {
    start: s,
    end: e,
    n,
    vertexStart,
    vertexCount: Math.max(0, vertexEnd - vertexStart),
    segmentStart,
    segmentCount: Math.max(0, segmentEnd - segmentStart),
  };
}
