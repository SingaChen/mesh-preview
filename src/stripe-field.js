/**
 * Four-boundary Knöppel stripe preview geometry.
 *
 * Each call parses one already-cut piece. Body and ears stay separate objects;
 * nothing here welds vertices or continues a stripe across a cut. These are
 * direction-field textures and zero isolines, not extractColumns output.
 */

function growFloat(arr, need) {
  let n = arr.length || 1024;
  while (n < need) n *= 2;
  const next = new Float32Array(n);
  next.set(arr);
  return next;
}

function growUint(arr, need) {
  let n = arr.length || 1024;
  while (n < need) n *= 2;
  const next = new Uint32Array(n);
  next.set(arr);
  return next;
}

function forEachLine(text, visit) {
  const src = String(text ?? "");
  let start = 0;
  for (let i = 0; i < src.length; i++) {
    if (src.charCodeAt(i) !== 10) continue;
    let end = i;
    if (end > start && src.charCodeAt(end - 1) === 13) end -= 1;
    visit(src.slice(start, end));
    start = i + 1;
  }
  if (start < src.length) {
    let end = src.length;
    if (end > start && src.charCodeAt(end - 1) === 13) end -= 1;
    visit(src.slice(start, end));
  }
}

function isRecord(line, code) {
  return line.charCodeAt(0) === code && (line.charCodeAt(1) === 32 || line.charCodeAt(1) === 9);
}

/** One piece's vertex-colored triangles. Colors stay in the file's 0–1 RGB. */
export function parseVertexColoredTriangles(text) {
  let pos = new Float32Array(256 * 3);
  let col = new Float32Array(256 * 3);
  let idx = new Uint32Array(256 * 3);
  let nv = 0;
  let nt = 0;
  let colored = true;
  forEachLine(text, (line) => {
    if (line.length < 3 || line.charCodeAt(0) === 35) return;
    if (isRecord(line, 118)) {
      const n = line.trim().split(/\s+/);
      if (n.length < 4) return;
      const need = (nv + 1) * 3;
      if (pos.length < need) {
        pos = growFloat(pos, need);
        col = growFloat(col, need);
      }
      const o = nv * 3;
      pos[o] = Number(n[1]);
      pos[o + 1] = Number(n[2]);
      pos[o + 2] = Number(n[3]);
      if (n.length >= 7 && n[4] !== "" && n[5] !== "" && n[6] !== "") {
        col[o] = Number(n[4]);
        col[o + 1] = Number(n[5]);
        col[o + 2] = Number(n[6]);
      } else {
        colored = false;
        col[o] = 0.72;
        col[o + 1] = 0.7;
        col[o + 2] = 0.66;
      }
      nv += 1;
      return;
    }
    if (!isRecord(line, 102)) return;
    const ids = [];
    for (const tok of line.trim().split(/\s+/).slice(1)) {
      const i = Number(tok.split("/")[0]);
      if (Number.isFinite(i) && i > 0) ids.push(i - 1);
    }
    for (let k = 1; k + 1 < ids.length; k++) {
      const a = ids[0];
      const b = ids[k];
      const c = ids[k + 1];
      if (a >= nv || b >= nv || c >= nv) continue;
      const need = (nt + 1) * 3;
      if (idx.length < need) idx = growUint(idx, need);
      const o = nt * 3;
      idx[o] = a;
      idx[o + 1] = b;
      idx[o + 2] = c;
      nt += 1;
    }
  });
  return {
    positions: pos.slice(0, nv * 3),
    colors: col.slice(0, nv * 3),
    indices: idx.slice(0, nt * 3),
    vertexCount: nv,
    triangleCount: nt,
    colored,
  };
}

/** One piece's zero-isoline segments. `l` records become independent segments. */
export function parseLineSegments(text) {
  let pos = new Float32Array(256 * 3);
  let seg = new Float32Array(256 * 6);
  let nv = 0;
  let ns = 0;
  forEachLine(text, (line) => {
    if (line.length < 3 || line.charCodeAt(0) === 35) return;
    if (isRecord(line, 118)) {
      const n = line.trim().split(/\s+/);
      if (n.length < 4) return;
      const need = (nv + 1) * 3;
      if (pos.length < need) pos = growFloat(pos, need);
      const o = nv * 3;
      pos[o] = Number(n[1]);
      pos[o + 1] = Number(n[2]);
      pos[o + 2] = Number(n[3]);
      nv += 1;
      return;
    }
    if (!isRecord(line, 108)) return;
    const ids = [];
    for (const tok of line.trim().split(/\s+/).slice(1)) {
      const i = Number(tok.split("/")[0]);
      if (Number.isFinite(i) && i > 0) ids.push(i - 1);
    }
    for (let k = 0; k + 1 < ids.length; k++) {
      const a = ids[k];
      const b = ids[k + 1];
      if (a >= nv || b >= nv) continue;
      const need = (ns + 1) * 6;
      if (seg.length < need) seg = growFloat(seg, need);
      const o = ns * 6;
      const ao = a * 3;
      const bo = b * 3;
      seg[o] = pos[ao];
      seg[o + 1] = pos[ao + 1];
      seg[o + 2] = pos[ao + 2];
      seg[o + 3] = pos[bo];
      seg[o + 4] = pos[bo + 1];
      seg[o + 5] = pos[bo + 2];
      ns += 1;
    }
  });
  return {
    positions: seg.slice(0, ns * 6),
    segmentCount: ns,
  };
}

/** File RGB is display sRGB. WebGL vertex colors are linear. */
export function srgbChannelToLinear(channel) {
  const c = Number(channel);
  if (!Number.isFinite(c)) return 0;
  const u = Math.min(1, Math.max(0, c));
  return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
}

export function linearizeSrgbColors(colors) {
  const out = new Float32Array(colors.length);
  for (let i = 0; i < colors.length; i++) out[i] = srgbChannelToLinear(colors[i]);
  return out;
}

/**
 * Parse each piece on its own. The returned list keeps body and ears apart
 * so a later mesh can draw them without joining stripes across the cut.
 */
export function separateStripePieces(parts) {
  return (parts || []).map((part) => ({
    name: part?.name || "piece",
    texture: parseVertexColoredTriangles(part?.textureText || ""),
    body: parseVertexColoredTriangles(part?.bodyText || ""),
    isolines: parseLineSegments(part?.isolineText || ""),
  }));
}
