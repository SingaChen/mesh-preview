/**
 * Bunny step-page knitting code 3.0.
 *
 * The schedule table is buildOperationTable, the same builder that writes
 * dense-thin's exp-knitcode.json from its readable map. 1.0, 2.0, and 3.0
 * then come from optimize-dense-thin.mjs. Dense Thin's own files are not
 * written.
 *
 *   node scripts/bunny-step-knitcode.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildOperationTable } from "./build-knitcodes.mjs";
import { build as optimizeSchedule } from "./optimize-dense-thin.mjs";
import { knitDatMatrix, parseKnitCode } from "../src/knit-code.js";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "experiments/bunny-step-pages");
const schedulePath = join(dir, "schedule-knitcode.json");
const outPath = join(dir, "exp-knitcode-v3.json");
const reportPath = join(dir, "exp-knitcode-v3-report.json");
const datPath = join(root, "public/knitcode-dat/bunny-step-pages.dat");

function main() {
  const standrad = JSON.parse(readFileSync(join(root, "public/sample/cylinder/standrad_cylinder_knitcode.json"), "utf8"));
  const built = buildOperationTable(standrad, {
    model: "Bunny 步骤分页",
    experiment: true,
    allowPartial: false,
    forbidStopped: true,
    sheetId: "bunny-step-pages",
    dirName: "bunny-step-pages",
    baseDir: root,
    bedRel: "experiments/bunny-step-pages/exp-readable-map.txt",
    xlsRel: "experiments/bunny-step-pages/exp-readable-map.xls",
    layoutRel: "experiments/bunny-step-pages/faces-ring-layout.json",
    sourceBed: "experiments/bunny-step-pages/exp-readable-map.txt",
  });
  const schedule = built.doc;
  schedule.n_ending_rows = 0;
  schedule.n_ending_part1 = 0;
  schedule.n_ending_part2 = 0;
  schedule.ending = null;
  if (schedule.rules?.flip_rows?.includes("没有收针结尾。") !== true) {
    throw new Error("the schedule table was given an ending");
  }
  const scheduleText = `${JSON.stringify(schedule, null, 2)}\n`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(schedulePath, scheduleText);
  const rotationSchedule = schedule.row_labels.filter((label) => label.includes("转筒"));
  console.log(
    `schedule ${schedule.n_rows} rows × ${schedule.n_cols} cols, knits ${schedule.n_knit_rows}, rotation labels ${rotationSchedule.length}`,
  );
  const { docs, report } = optimizeSchedule({
    sheetPath: join(dir, "exp-readable-map.json"),
    officialPath: schedulePath,
    legacyReport: null,
    modelName: "Bunny 步骤分页",
    baseline: "experiments/bunny-step-pages/schedule-knitcode.json",
  });
  const v3 = docs.v3;
  if (v3.n_knit_rows !== schedule.n_knit_rows) {
    throw new Error(`3.0 knit rows ${v3.n_knit_rows} != schedule ${schedule.n_knit_rows}`);
  }
  const rotationRows = v3.row_labels
    .map((label, index) => ({ index, label, role: v3.row_role[index], bedRow: v3.bed_row[index] }))
    .filter((row) => row.label.includes("转筒"));
  writeFileSync(outPath, `${JSON.stringify(v3, null, 2)}\n`);
  writeFileSync(
    reportPath,
    `${JSON.stringify(
      {
        schedule_n_rows: schedule.n_rows,
        schedule_n_cols: schedule.n_cols,
        v1_n_rows: report.v1_n_rows,
        v2_n_rows: report.v2_n_rows,
        v3_n_rows: report.v3_n_rows,
        v3_n_cols: v3.n_cols,
        n_opening_rows: v3.n_opening_rows,
        n_ending_rows: v3.n_ending_rows,
        n_knit_rows: v3.n_knit_rows,
        n_flip_rows: v3.n_flip_rows,
        n_transfer_segments: v3.n_transfer_segments,
        n_feeder_rows: v3.n_feeder_rows,
        rotation_rows: rotationRows,
        capped: report.gaps.filter((gap) => gap.searchCapped).map((gap) => gap.opCourse),
      },
      null,
      2,
    )}\n`,
  );
  const knit = parseKnitCode(v3);
  if (!knit) throw new Error("3.0 table did not parse");
  const matrix = knitDatMatrix(knit);
  const payload = join(tmpdir(), "bunny-step-dat-job.json");
  writeFileSync(payload, JSON.stringify([{ path: datPath, matrix }]));
  const result = spawnSync("python3", [join(root, "scripts/save_knitcode_dat.py"), payload], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PYTHONPATH: join(root, "scripts") },
  });
  if (result.status !== 0) throw new Error("DAT export failed");
  console.log(`3.0 ${v3.n_rows} rows × ${v3.n_cols} cols, rotation rows ${rotationRows.length}`);
  console.log(rotationRows.map((row) => `${row.index} ${row.role} bed ${row.bedRow} ${row.label}`).join("\n"));
}

main();
