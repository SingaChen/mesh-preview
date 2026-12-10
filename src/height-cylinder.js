/**
 * Placement helpers for the precomputed height-cylinder preview.
 * The curves and meshes are already cut. These functions only pick where a
 * height label sits, and they do not change the level set.
 */

export const HEIGHT_CYLINDER_LABEL_FRACTIONS = [0.82, 0.74, 0.66, 0.78];
export const HEIGHT_CYLINDER_LABEL_LIFT = 10;

export function formatHeight(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error("高度不是数字");
  return n.toFixed(3);
}

export function bboxCenter(positionArrays) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let count = 0;
  for (const positions of positionArrays) {
    for (let i = 0; i + 2 < positions.length; i += 3) {
      count += 1;
      for (let k = 0; k < 3; k += 1) {
        const v = positions[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
  }
  if (!count) throw new Error("没有顶点");
  return min.map((v, i) => (v + max[i]) * 0.5);
}

export function firstPoint(positions) {
  if (!positions || positions.length < 3) throw new Error("切割曲线没有点");
  return [positions[0], positions[1], positions[2]];
}

export function meanPoint(points) {
  if (!points?.length) throw new Error("没有点");
  const sum = [0, 0, 0];
  for (const point of points) {
    sum[0] += point[0];
    sum[1] += point[1];
    sum[2] += point[2];
  }
  return sum.map((v) => v / points.length);
}

/** `positions` is segment pairs: ax,ay,az, bx,by,bz, ... */
export function pointAtArcFraction(positions, fraction) {
  if (!positions || positions.length < 6) throw new Error("切割曲线没有线段");
  const pts = [[positions[0], positions[1], positions[2]]];
  for (let i = 0; i + 5 < positions.length; i += 6) {
    pts.push([positions[i + 3], positions[i + 4], positions[i + 5]]);
  }
  const acc = [0];
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const total = acc[acc.length - 1];
  if (!(total > 0)) throw new Error("切割曲线长度是 0");
  const target = total * Math.min(1, Math.max(0, fraction));
  let i = 1;
  while (i < acc.length - 1 && acc[i] < target) i += 1;
  const span = acc[i] - acc[i - 1] || 1;
  const t = (target - acc[i - 1]) / span;
  const a = pts[i - 1];
  const b = pts[i];
  return a.map((v, k) => v + (b[k] - v) * t);
}

export function liftFromCenter(point, center, distance) {
  const out = [point[0] - center[0], point[1] - center[1], point[2] - center[2]];
  const n = Math.hypot(out[0], out[1], out[2]);
  if (!(n > 0)) return point.slice();
  const scale = distance / n;
  return [point[0] + out[0] * scale, point[1] + out[1] * scale, point[2] + out[2] * scale];
}

export function cutLabelPoint(positions, center, fraction, distance = HEIGHT_CYLINDER_LABEL_LIFT) {
  return liftFromCenter(pointAtArcFraction(positions, fraction), center, distance);
}
