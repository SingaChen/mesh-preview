import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseStitchObj, stitchDrawSpan } from "../src/stripe-stitch.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const synthetic = parseStitchObj(`v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
v 2 0 0
f 1 2 3 4
f 1 2 5
f 1 2 3 4 5
`);
assert(synthetic.faceCount === 3, "synthetic face count");
assert([...synthetic.triOffsets].join(",") === "0,6,9,18", `tri offsets ${synthetic.triOffsets}`);
assert([...synthetic.edgeOffsets].join(",") === "0,4,7,12", `edge offsets ${synthetic.edgeOffsets}`);
assert(synthetic.positions.length === 18 * 3, "synthetic positions");
assert(synthetic.edges.length === 12 * 6, "synthetic edges");
const mid = stitchDrawSpan(synthetic.triOffsets, synthetic.edgeOffsets, 1, 3);
assert(mid.start === 1 && mid.end === 3, "half-open end");
assert(mid.vertexStart === 6 && mid.vertexCount === 12, "vertex span skips the first stitch");
assert(mid.segmentStart === 4 && mid.segmentCount === 8, "edge span skips the first stitch");
const one = stitchDrawSpan(synthetic.triOffsets, synthetic.edgeOffsets, 2, 2);
assert(one.start === 2 && one.end === 3, "empty span opens to one stitch");
const full = stitchDrawSpan(synthetic.triOffsets, synthetic.edgeOffsets, 0, 99);
assert(full.start === 0 && full.end === 3 && full.vertexCount === 18 && full.segmentCount === 12, "span clamps to every stitch");

const text = readFileSync(
  join(root, "experiments/bunny-exp-open-boundary-stripes/open_boundary_stripes_KnittingStitches.obj"),
  "utf8",
);
const parsed = parseStitchObj(text);
assert(parsed.faceCount === 6435, `face count ${parsed.faceCount}`);
assert(parsed.positions.length === parsed.triOffsets[parsed.faceCount] * 3, "positions match triangle offsets");
assert(parsed.colors.length === parsed.positions.length, "colors match positions");
assert(parsed.edges.length === parsed.edgeOffsets[parsed.faceCount] * 6, "edges match segment offsets");
for (let i = 0; i < parsed.faceCount; i += 1) {
  if (parsed.triOffsets[i + 1] < parsed.triOffsets[i] || parsed.edgeOffsets[i + 1] < parsed.edgeOffsets[i]) {
    throw new Error(`offsets go backwards at ${i}`);
  }
}

const faces = [];
for (const line of text.split("\n")) {
  if (line.startsWith("f ")) faces.push(line.trim().split(/\s+/).length - 1);
}
const [start, end] = [2200, 4200];
let verts = 0;
let segs = 0;
for (let i = start; i < end; i += 1) {
  verts += Math.max(0, faces[i] - 2) * 3;
  segs += faces[i];
}
const span = stitchDrawSpan(parsed.triOffsets, parsed.edgeOffsets, start, end);
assert(span.start === start && span.end === end, "bunny span keeps the requested half-open range");
assert(span.vertexCount === verts, `vertex count ${span.vertexCount} != ${verts}`);
assert(span.segmentCount === segs, `segment count ${span.segmentCount} != ${segs}`);
const edgeSlice = parsed.edges.subarray(span.segmentStart * 6, (span.segmentStart + span.segmentCount) * 6);
assert(edgeSlice.length === segs * 6, "edge slice byte length");
assert(edgeSlice[0] === parsed.edges[parsed.edgeOffsets[start] * 6], "edge slice starts at the first kept stitch");
assert(
  edgeSlice[edgeSlice.length - 1] === parsed.edges[parsed.edgeOffsets[end] * 6 - 1],
  "edge slice ends at the last kept stitch",
);
const outside = parsed.edges[parsed.edgeOffsets[end] * 6];
assert(outside !== undefined, "there is an edge after the span");

console.log(`stripe stitch checks ok (${parsed.faceCount} stitches)`);
