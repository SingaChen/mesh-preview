/**
 * Preview helpers for the precomputed cross-bucket column chains.
 * Pairing, smoothing, and the bucket split are already written. These
 * functions only read those polylines and decide how to draw them.
 *
 * Column index 0 is a column in its bucket, the same way as every other
 * index. The left seam is the first vertex of a cut's level-set polyline
 * (arc length does not wrap). This preview does not join the two.
 */

export const CROSS_BUCKET_SHEET = "bunny-cross-bucket-columns";
export const CROSS_BUCKET_COLUMN_LINE_PX = 3;
export const CROSS_BUCKET_UNPAIRED_COLOR = 0x1c2430;
export const CROSS_BUCKET_UNPAIRED_DASH = 0.55;
export const CROSS_BUCKET_UNPAIRED_GAP = 0.38;
/** Same sentence the connector writes on each cut. The seam is that point, not column 0. */
export const LEFT_SEAM_IS_CUT_ARC_ORIGIN =
  "first vertex of the level-set polyline (left seam); arc length does not wrap";

const STITCH_EDGE_GRAY = 0x8c8c8c;

export function columnRole(columnIndex) {
  const n = Number(columnIndex);
  if (!Number.isInteger(n) || n < 0) throw new Error("柱序号不是非负整数");
  return "column";
}

function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * Math.min(1, Math.max(0, color)));
  };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

/** One saturated color per linked chain. Neighboring ids land far apart on the wheel. */
export function linkedChainColor(chainId) {
  const id = Number(chainId);
  if (!Number.isInteger(id) || id < 0) throw new Error("链序号不是非负整数");
  for (let salt = 0; salt < 8; salt += 1) {
    const hue = (id * 137.50776405003785 + salt * 19) % 360;
    const hex = hslToHex(hue, 0.78, 0.56);
    if (hex !== CROSS_BUCKET_UNPAIRED_COLOR && hex !== STITCH_EDGE_GRAY && hex !== 0x000000) return hex;
  }
  throw new Error(`链 ${id} 没有可用的颜色`);
}

export function chainStroke(chain) {
  const span = Number(chain?.span);
  const links = chain?.links?.length || 0;
  if (!Number.isInteger(span) || span < 1) throw new Error("链的跨度不对");
  if ((span > 1) !== (links > 0)) throw new Error(`链 ${chain?.id} 的跨度和连接不一致`);
  const linked = span > 1;
  return {
    linked,
    color: linked ? linkedChainColor(chain.id) : CROSS_BUCKET_UNPAIRED_COLOR,
    dashed: !linked,
  };
}

function skipObjLine(raw) {
  return (
    !raw
    || raw.startsWith("#")
    || raw.startsWith("vn ")
    || raw.startsWith("vt ")
    || raw.startsWith("vp ")
    || raw.startsWith("o ")
    || raw.startsWith("g ")
    || raw.startsWith("usemtl")
    || raw.startsWith("s ")
    || raw.startsWith("mtllib")
  );
}

function chainPaths(n, edges) {
  if (!edges.length) return [];
  const adj = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    if (a === b || a < 0 || b < 0 || a >= n || b >= n) {
      throw new Error("柱的边越出了这一段顶点，或是一条环");
    }
    adj[a].push(b);
    adj[b].push(a);
  }
  for (const nbrs of adj) {
    if (new Set(nbrs).size !== nbrs.length || nbrs.length > 2) {
      throw new Error("柱的顶点段分叉，或有重复的边");
    }
  }
  const visited = new Set();
  const paths = [];
  const walk = (start) => {
    const path = [start];
    let prev = null;
    let cur = start;
    visited.add(start);
    while (true) {
      const nxts = adj[cur].filter((j) => j !== prev);
      if (nxts.length > 1) throw new Error("柱的顶点段分叉");
      if (!nxts.length) break;
      const nxt = nxts[0];
      if (visited.has(nxt)) break;
      path.push(nxt);
      visited.add(nxt);
      prev = cur;
      cur = nxt;
    }
    return path;
  };
  const starts = [];
  for (let i = 0; i < n; i += 1) if (adj[i].length === 1) starts.push(i);
  const seeds = starts.length ? starts : [];
  if (!seeds.length) {
    for (let i = 0; i < n; i += 1) if (adj[i].length) seeds.push(i);
  }
  for (const start of seeds) {
    if (!visited.has(start) && adj[start].length) {
      const path = walk(start);
      if (path.length >= 2) paths.push(path);
    }
  }
  return paths;
}

/**
 * One polyline per OBJ vertex run, then per path inside that run.
 * Matches the connector's reader, so column index i is polyline i.
 */
export function parseObjPolylines(text) {
  const lines = String(text).split(/\r?\n/);
  const polylines = [];
  let extraComponents = 0;
  let vertexBase = 0;
  let i = 0;
  while (i < lines.length) {
    const raw = lines[i].trim();
    if (skipObjLine(raw)) {
      i += 1;
      continue;
    }
    if (!raw.startsWith("v ")) throw new Error(`OBJ 里有不能当柱的行: ${raw.slice(0, 80)}`);
    const pts = [];
    const start = vertexBase;
    while (i < lines.length && lines[i].trim().startsWith("v ")) {
      const parts = lines[i].trim().split(/\s+/);
      if (parts.length < 4) throw new Error("顶点行缺少 xyz");
      const point = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
      if (point.some((v) => !Number.isFinite(v))) throw new Error("顶点坐标不是数字");
      pts.push(point);
      vertexBase += 1;
      i += 1;
    }
    const local = [];
    while (i < lines.length && lines[i].trim().startsWith("l ")) {
      const toks = lines[i].trim().split(/\s+/).slice(1);
      if (toks.length < 2) throw new Error("线段至少要两个顶点");
      const a = Number(toks[0].split("/")[0]);
      const b = Number(toks[1].split("/")[0]);
      if (!(start < a && a <= start + pts.length && start < b && b <= start + pts.length)) {
        throw new Error(`线段 ${a} ${b} 越出了这一段顶点`);
      }
      local.push([a - start - 1, b - start - 1]);
      i += 1;
    }
    const paths = chainPaths(pts.length, local);
    if (paths.length > 1) extraComponents += paths.length - 1;
    for (const path of paths) polylines.push(path.map((k) => pts[k]));
  }
  return { polylines, extraComponents };
}

/** `# column N reversed=` comments, in file order. Smoothed buckets label every column. */
export function columnHeaderOrder(text) {
  const ids = [];
  for (const line of String(text).split(/\r?\n/)) {
    const match = /^# column (\d+) reversed=(?:true|false)\s*$/.exec(line.trim());
    if (match) ids.push(Number(match[1]));
  }
  return ids;
}

export function polylineToSegments(points) {
  if (!points || points.length < 2) throw new Error("柱没有线段");
  const positions = new Float32Array((points.length - 1) * 6);
  let o = 0;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    positions[o++] = a[0];
    positions[o++] = a[1];
    positions[o++] = a[2];
    positions[o++] = b[0];
    positions[o++] = b[1];
    positions[o++] = b[2];
  }
  return positions;
}

function concatSegments(parts) {
  let n = 0;
  for (const part of parts) n += part.length;
  const out = new Float32Array(n);
  let o = 0;
  for (const part of parts) {
    out.set(part, o);
    o += part.length;
  }
  return out;
}

/**
 * One draw layer per chain. Linked chains keep a private color across every
 * bucket they enter. Single-bucket chains share the unpaired stroke.
 */
export function columnLayers(chains, polylinesByBucket) {
  if (columnRole(0) !== "column") throw new Error("第 0 列必须仍是柱，不能并进左缝");
  const linked = [];
  const single = [];
  const seen = new Set();
  for (const chain of chains || []) {
    const stroke = chainStroke(chain);
    const parts = [];
    for (const item of chain.columns || []) {
      if (columnRole(item.column) !== "column") throw new Error("柱被标成了左缝");
      const key = `${item.bucket}:${item.column}`;
      if (seen.has(key)) throw new Error(`柱 ${key} 出现在两条链里`);
      seen.add(key);
      const poly = polylinesByBucket?.[item.bucket]?.[item.column];
      if (!poly) throw new Error(`缺少 ${item.bucket} 的柱 ${item.column}`);
      parts.push(polylineToSegments(poly));
    }
    const layer = {
      chainId: chain.id,
      color: stroke.color,
      dashed: stroke.dashed,
      linked: stroke.linked,
      positions: concatSegments(parts),
    };
    (stroke.linked ? linked : single).push(layer);
  }
  return { linked, single, columns: seen.size };
}

export function pointDistance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function samePolyline(a, b, eps = 1e-4) {
  return polylineDeviation(a, b) <= eps;
}

export function polylineDeviation(a, b) {
  if (!a?.length || a.length !== b?.length) return Infinity;
  const score = (reverse) => {
    let max = 0;
    for (let i = 0; i < a.length; i += 1) {
      const p = a[i];
      const q = reverse ? b[b.length - 1 - i] : b[i];
      const d = pointDistance(p, q);
      if (d > max) max = d;
    }
    return max;
  };
  return Math.min(score(false), score(true));
}
