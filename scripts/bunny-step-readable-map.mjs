/**
 * Bunny step-page readable map.
 *
 * Rings come from the accepted page-5 path (Type and remain), in path order.
 * The sheet is buildExperiment from the dense-thin schedule, plus the two
 * opt-in seam rotations between rings. It does not write knitting code.
 *
 *   node scripts/bunny-step-readable-map.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderReport, workbookBytes } from "./build-step4-faces-ring0.mjs";
import { buildExperiment, rotateCylinderSeam, sheetJson } from "./exp-readable-row-schedule.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ringsPath = join(root, "experiments/bunny-step-pages/run/path_rings_endpoint_adjusted.json");
const outDir = join(root, "experiments/bunny-step-pages");

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function bedFrom(spec, cursorId) {
  const stitches = new Map();
  for (const [id, bed, phys] of spec) stitches.set(id, { id, bed, phys, wale: id });
  return { stitches, cursor: stitches.get(cursorId) };
}

function physOf(bed, name) {
  return [...bed.stitches.values()]
    .filter((st) => st.bed === name)
    .map((st) => st.phys)
    .sort((a, b) => a - b)
    .join(",");
}

function assertToyRotations() {
  const equalEnd = bedFrom(
    [
      [0, "F", 0],
      [1, "F", 1],
      [2, "F", 2],
      [3, "B", 0],
      [4, "B", 1],
      [5, "B", 2],
    ],
    0,
  );
  const equal = rotateCylinderSeam(equalEnd, 3, "toy equal F0");
  assert(equal.ok && equal.record.repetitions === 1 && equal.record.endAfter === "B0", `equal F0 ${JSON.stringify(equal.record || equal.error)}`);
  assert(equalEnd.cursor.id === 0 && equalEnd.cursor.bed === "B" && equalEnd.cursor.phys === 0, "equal cursor left stitch 0");
  assert(physOf(equalEnd, "F") === "0,1,2" && physOf(equalEnd, "B") === "0,1,2", `equal beds F ${physOf(equalEnd, "F")} B ${physOf(equalEnd, "B")}`);

  const further = bedFrom(
    [
      [0, "F", 0],
      [1, "F", 1],
      [2, "F", 2],
      [3, "B", 0],
      [4, "B", 1],
      [5, "B", 2],
    ],
    2,
  );
  const stepped = rotateCylinderSeam(further, 3, "toy equal F2");
  assert(stepped.ok && stepped.record.repetitions === 3 && stepped.record.endAfter === "B0", `equal F2 ${JSON.stringify(stepped.record || stepped.error)}`);
  assert(further.cursor.id === 2 && further.cursor.bed === "B" && further.cursor.phys === 0, "F2 cursor");
  assert(physOf(further, "F") === "0,1,2" && physOf(further, "B") === "0,1,2", "F2 beds");

  const already = bedFrom(
    [
      [0, "F", 0],
      [1, "F", 1],
      [2, "B", 0],
      [3, "B", 1],
    ],
    2,
  );
  const skipped = rotateCylinderSeam(already, 1, "toy already B0");
  assert(skipped.ok && skipped.record.repetitions === 0 && skipped.rows.length === 0, "already B0 rotated");

  const long = bedFrom(
    [
      [0, "F", 0],
      [1, "F", 1],
      [2, "F", 2],
      [3, "B", 1],
      [4, "B", 2],
    ],
    0,
  );
  const toB1 = rotateCylinderSeam(long, 4, "toy long F0");
  assert(toB1.ok && toB1.record.repetitions === 1 && toB1.record.endAfter === "B1", `long F0 ${JSON.stringify(toB1.record || toB1.error)}`);
  assert(long.cursor.id === 0 && long.cursor.bed === "B" && long.cursor.phys === 1, "long cursor");
  assert(physOf(long, "F") === "0,1,2" && physOf(long, "B") === "1,2", `long beds F ${physOf(long, "F")} B ${physOf(long, "B")}`);

  const longFurther = bedFrom(
    [
      [0, "F", 0],
      [1, "F", 1],
      [2, "F", 2],
      [3, "B", 1],
      [4, "B", 2],
    ],
    1,
  );
  const two = rotateCylinderSeam(longFurther, 4, "toy long F1");
  assert(two.ok && two.record.repetitions === 2 && two.record.endAfter === "B1" && longFurther.cursor.id === 1, `long F1 ${JSON.stringify(two.record || two.error)}`);
  assert(physOf(longFurther, "F") === "0,1,2" && physOf(longFurther, "B") === "1,2", "long F1 beds");

  const parked = bedFrom(
    [
      [0, "F", 0],
      [1, "F", 1],
      [2, "F", 2],
      [3, "B", 1],
      [4, "B", 2],
    ],
    3,
  );
  const none = rotateCylinderSeam(parked, 4, "toy already B1");
  assert(none.ok && none.record.repetitions === 0 && none.rows.length === 0, "already B1 rotated");
}

function layoutFromPathRings(rings) {
  const keys = Object.keys(rings).sort((a, b) => Number(a) - Number(b));
  const outRings = [];
  for (let i = 0; i < keys.length; i += 1) {
    const path = rings[keys[i]].path;
    if (!Array.isArray(path) || !path.length) throw new Error(`circle ${keys[i]} has no path`);
    const types = [];
    const hangs = [];
    for (const item of path) {
      if (!Number.isInteger(item.Type) || !Number.isInteger(item.remain)) {
        throw new Error(`circle ${keys[i]} term is missing Type or remain`);
      }
      types.push(item.Type);
      hangs.push(item.remain);
    }
    outRings.push({
      row: i,
      first_rows_index: i + 1,
      kind: "ok",
      n_terms: path.length,
      types,
      hangs,
    });
  }
  return {
    source: "bunny-step-pages page 5 path_rings_endpoint_adjusted.json. rings[].types is Term.Type. rings[].hangs is Term.remain. Path order inside each circle.",
    model: "bunny-step-pages",
    title: "Bunny step pages",
    unit_w: 2,
    unit_h: 2,
    n_faces_ring: outRings.length,
    term_counts: outRings.map((ring) => ring.n_terms),
    term_total: outRings.reduce((sum, ring) => sum + ring.n_terms, 0),
    rings: outRings,
  };
}

function main() {
  assertToyRotations();
  const rings = JSON.parse(readFileSync(ringsPath, "utf8"));
  const layout = layoutFromPathRings(rings);
  if (layout.n_faces_ring !== 15 || layout.term_total !== 3214) {
    throw new Error(`expected 15 circles and 3214 terms, got ${layout.n_faces_ring} and ${layout.term_total}`);
  }
  const layoutPath = join(outDir, "faces-ring-layout.json");
  writeFileSync(layoutPath, `${JSON.stringify(layout)}\n`);
  const { built, partialStop } = buildExperiment(layoutPath, {
    seamRotation: true,
    title: "Bunny 步骤分页床图：第一环用官方落座，之后按 2026-11-17 的课级时序，环与环之间按床平衡转筒",
    inputLine:
      "实验调度，只读 experiments/bunny-step-pages/run/path_rings_endpoint_adjusted.json 的 15 圈。types 是 Term.Type，hangs 是 Term.remain。环结束时如果终点在前床，而床平衡要求接缝针是 B0 或 B1，就按那一种转筒一次转一针，直到终点落在那枚接缝针上。游标跟着同一枚线圈。",
    courseInput: "experiments/bunny-step-pages/run/path_rings_endpoint_adjusted.json",
    scopeDone: "Bunny step pages. Fifteen rings on one sheet. Seam rotations run only between rings. Knitting code was not written.",
  });
  const rotations = built.seamRotations || [];
  const ring8 = rotations.find((item) => item.afterRing === 8) || null;
  const summary = {
    rings: layout.n_faces_ring,
    terms: built.types,
    termTotal: layout.term_total,
    courses: built.courses.length,
    sheetRows: built.sheet.length,
    partialStop: partialStop || null,
    rotations: rotations.map((item) => ({
      afterRing: item.afterRing,
      course: item.course,
      target: item.target,
      repetitions: item.repetitions,
      endId: item.endId,
      endBefore: item.endBefore,
      endAfter: item.endAfter,
      bedsBefore: item.bedsBefore,
      bedsAfter: item.bedsAfter,
      skipped: item.skipped,
    })),
    ring8,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (partialStop || built.types !== layout.term_total) {
    console.error(partialStop?.sentence || `drew ${built.types} of ${layout.term_total} terms`);
    process.exit(1);
  }
  const text = renderReport(built);
  const bytes = workbookBytes(built);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "exp-readable-map.txt"), text);
  writeFileSync(join(outDir, "exp-readable-map.xls"), bytes);
  writeFileSync(
    join(outDir, "exp-readable-map.json"),
    JSON.stringify({
      input: summary,
      partialStop: null,
      courses: built.courses,
      sheet: sheetJson(built.sheet),
    }),
  );
  writeFileSync(
    join(outDir, "exp-readable-map-meta.json"),
    `${JSON.stringify({ ...summary, partialStop: null, sheetRows: built.sheet.length }, null, 2)}\n`,
  );
  console.log(`wrote ${built.sheet.length} rows, ${built.courses.length} courses, ${bytes.length} xls bytes`);
}

main();
