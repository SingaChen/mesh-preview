/**
 * Turn marks on stripe isolines.
 *
 * Height is the lower-to-upper harmonic field (0 on the lower rim, 1 on the
 * upper rim). A turn is an interior local extremum of that height along an
 * isoline. Endpoints are not turns. Tiny reversals below the prominence
 * threshold are mesh jitter and are dropped.
 */

export const TURN_PROMINENCE = 0.02;
export const TURN_ENDPOINT_ARC = 12;
export const TURN_FLAT_ARC = 40;
export const TURN_FLAT_FRACTION = 0.35;
export const TURN_CREST_BAND = 0.02;

function prominence(h, index, kind) {
  const peak = h[index];
  const higher = (value) => (kind === "max" ? value > peak : value < peak);
  const worse = (value, base) => (kind === "max" ? Math.min(value, base) : Math.max(value, base));
  let left = index;
  while (left > 0 && !higher(h[left - 1])) left -= 1;
  let leftBase = peak;
  const leftStart = left > 0 && higher(h[left - 1]) ? left : 0;
  for (let k = leftStart; k <= index; k++) leftBase = worse(h[k], leftBase);
  let right = index;
  while (right + 1 < h.length && !higher(h[right + 1])) right += 1;
  let rightBase = peak;
  const rightEnd = right + 1 < h.length && higher(h[right + 1]) ? right : h.length - 1;
  for (let k = index; k <= rightEnd; k++) rightBase = worse(h[k], rightBase);
  const base = kind === "max" ? Math.max(leftBase, rightBase) : Math.min(leftBase, rightBase);
  return kind === "max" ? peak - base : base - peak;
}

function interiorExtrema(h) {
  const out = [];
  const n = h.length;
  let i = 1;
  while (i < n - 1) {
    let j = i;
    while (j + 1 < n - 1 && h[j + 1] === h[i]) j += 1;
    const right = j + 1;
    if (right >= n) break;
    const value = h[i];
    const mid = i + Math.floor((j - i) / 2);
    if (value > h[i - 1] && value > h[right]) out.push({ index: mid, kind: "max" });
    else if (value < h[i - 1] && value < h[right]) out.push({ index: mid, kind: "min" });
    i = j + 1;
  }
  return out;
}

function crestArc(h, s, index) {
  const peak = h[index];
  let left = index;
  while (left > 0 && Math.abs(h[left - 1] - peak) <= TURN_CREST_BAND) left -= 1;
  let right = index;
  while (right + 1 < h.length && Math.abs(h[right + 1] - peak) <= TURN_CREST_BAND) right += 1;
  return s[right] - s[left];
}

/**
 * @param {{h:number[], s:number[], sing?:number[]}} line
 * @param {{prominence?:number, endpointArc?:number, flatArc?:number, flatFraction?:number}} [options]
 */
export function markLineTurns(line, options = {}) {
  const h = line?.h || [];
  const s = line?.s || [];
  const sing = line?.sing || [];
  const prominenceCut = options.prominence ?? TURN_PROMINENCE;
  const endpointArc = options.endpointArc ?? TURN_ENDPOINT_ARC;
  const flatArc = options.flatArc ?? TURN_FLAT_ARC;
  const flatFraction = options.flatFraction ?? TURN_FLAT_FRACTION;
  const total = s.length ? s[s.length - 1] - s[0] : 0;
  const kept = [];
  for (const ext of interiorExtrema(h)) {
    const score = prominence(h, ext.index, ext.kind);
    if (!(score >= prominenceCut)) continue;
    const endDist = Math.min(s[ext.index] - s[0], s[s.length - 1] - s[ext.index]);
    const crest = crestArc(h, s, ext.index);
    let klass = "clean";
    if (sing[ext.index] || endDist < endpointArc) klass = "unclear";
    else if (crest >= flatArc || (total > 0 && crest >= flatFraction * total)) klass = "flat";
    kept.push({
      index: ext.index,
      kind: ext.kind,
      prominence: score,
      h: h[ext.index],
      endDist,
      crest,
      class: klass,
    });
  }
  const shared = kept.filter((mark) => mark.class !== "unclear" && mark.class !== "flat").length >= 2;
  if (shared) {
    for (const mark of kept) {
      if (mark.class === "clean") mark.class = "multiple";
    }
  }
  return kept;
}

export function markTurns(lines, options) {
  const markers = [];
  (lines || []).forEach((line, lineIndex) => {
    for (const mark of markLineTurns(line, options)) {
      markers.push({ line: lineIndex, ...mark });
    }
  });
  return markers;
}

export function turnCounts(markers) {
  const counts = { markers: markers.length, clean: 0, multiple: 0, flat: 0, unclear: 0 };
  const lines = new Set();
  for (const mark of markers) {
    counts[mark.class] = (counts[mark.class] || 0) + 1;
    lines.add(mark.line);
  }
  counts.linesWithMarkers = lines.size;
  return counts;
}
