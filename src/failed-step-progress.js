/**
 * Progress for a failed shared-step run.
 * Endpoint pairing is shown on page 5 as reconstructed partial progress.
 * The run may still list only pages 0–4 and may have no finished page 5 mesh.
 * Knit optimization stays on page 7. Neither view is a finished pairing or a
 * formal 3.0 knitting code. Formal 3.0 stays label "3.0" with partial unset.
 */

import { parseKnitCode } from "./knit-code.js";

export const PARTIAL_PAIR_LABEL = "部分配对 52/53（事后还原）";
export const PRELIM_MESH_LABEL = "初步针目";
export const SCHEDULE_TABLE_LABEL = "优化前计划表";
export const PREFIX_TABLE_LABEL = "3.0 部分前缀（非正式）";

const COMPLETED_COURSES = [1, 2, 3, 4, 5, 7, 8, 9, 10, 12, 14, 19, 20, 21, 24, 38, 41];
const KNIT_ERROR = "B38→B37 is blocked by 92";

function samePair(point, x, y) {
  return Array.isArray(point) && point.length >= 2 && point[0] === x && point[1] === y;
}

function pairText(point) {
  return `(${point[0]}, ${point[1]})`;
}

function roleLabel(role) {
  if (role === "end") return "末端";
  if (role === "start") return "起点";
  return String(role || "");
}

/** A knitting-code file is formal 3.0 only when that is its exact label. */
export function isFormalKnit30(data) {
  return data?.optimization?.label === "3.0"
    && data?.optimization?.partial !== true
    && data?.partial_prefix == null;
}

function assertMatrix(data, rows, cols, name) {
  if (data?.n_rows !== rows || data?.n_cols !== cols) throw new Error(`${name}尺寸不对`);
  if (!Array.isArray(data.matrix) || data.matrix.length !== rows) throw new Error(`${name}行数不对`);
  if (data.matrix.some((row) => !Array.isArray(row) || row.length !== cols)) throw new Error(`${name}列数不对`);
  const knit = parseKnitCode(data);
  if (!knit || knit.rows.length !== rows || knit.rows[0].cells.length !== cols) throw new Error(`${name}画不出来`);
  return knit;
}

/**
 * Endpoint-pairing progress, shown on page 5.
 * The partial mesh is reconstructed and is not a file the run wrote.
 * Equal face counts are expected: insertion does not split faces.
 */
export function isReconstructedPairingPage(page, bundle) {
  return page === 5 && (Boolean(bundle?.pairingProgress) || Boolean(bundle?.decreaseStopped)) && bundle?.hasFinal !== true;
}

export function describeEndpointPairing(data) {
  if (!data || (data.model !== "bunny-no-densify" && data.model !== "bunny-no-densify-one-point")) throw new Error("端点配对进度不是这一份");
  if (data.failed_step !== "stage4-endpoint-pair") throw new Error("端点配对进度步骤不对");
  const nSpecials = Number(data.n_specials);
  const nResolved = Number(data.n_resolved);
  const nFailures = Number(data.n_failures);
  if (!Number.isInteger(nSpecials) || !Number.isInteger(nResolved) || nFailures !== 1 || nResolved + nFailures !== nSpecials) {
    throw new Error("端点配对进度的特殊端点、已配对和失败数对不上");
  }
  if (data.original_run_wrote_paired_mesh !== false) throw new Error("端点配对进度不该写成原运行已经写出配对");
  const failure = Array.isArray(data.failures) ? data.failures[0] : null;
  if (!failure || data.failures.length !== 1) throw new Error("端点配对失败记录不是 1 条");
  if (failure.circle !== 10 || failure.role !== "end" || failure.col !== 118) throw new Error("失败端点不是第 10 圈末端第 118 列");
  if (!samePair(failure.sample, 118, 20)) throw new Error("失败采样不是 (118, 20)");
  if (failure.n_matches !== 0 || failure.L !== 117 || failure.R !== 0) throw new Error("失败端点的 matches、左边界或右边界不对");
  if (!samePair(failure.A, 117, 20) || !samePair(failure.B, 0, 16)) throw new Error("失败端点的 A、B 不对");
  const rows = Array.isArray(data.by_circle) ? data.by_circle : [];
  const sum = (key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
  if (sum("specials") !== nSpecials || sum("resolved") !== nResolved || sum("failed") !== nFailures) throw new Error("按圈统计加总和进度总数对不上");
  const failedRow = rows.find((row) => row.circle === 10);
  if (!failedRow || failedRow.failed !== 1 || failedRow.resolved !== 4) throw new Error("第 10 圈不是 4 个已配对、1 个失败");
  const present = new Set(rows.map((row) => row.circle));
  const missing = [];
  for (let circle = 1; circle <= Number(data.last_circle); circle += 1) {
    if (!present.has(circle)) missing.push(circle);
  }
  if (missing.join(",") !== "4,15") throw new Error("没有特殊端点的圈不是第 4 和第 15 圈");
  const checks = data.partial_insertion?.checks;
  if (data.partial_insertion?.inserted !== nResolved || !Number.isInteger(checks?.face_count_input) || checks.face_count_partial !== checks.face_count_input) {
    throw new Error("部分配对插入数或面数不对");
  }
  if (checks.points_added_total !== nResolved || checks.vertex_count_partial !== checks.vertex_count_input + nResolved) {
    throw new Error("部分配对顶点数不对");
  }
  return {
    specials: nSpecials,
    resolved: nResolved,
    failures: nFailures,
    lastCircle: Number(data.last_circle),
    provenance: String(data.provenance || ""),
    partialProvenance: String(data.partial_insertion?.provenance || ""),
    rows: rows.map((row) => ({
      circle: row.circle,
      specials: row.specials,
      start: row.start,
      end: row.end,
      resolved: row.resolved,
      failed: row.failed,
    })),
    missing,
    failure: {
      circle: 10,
      roleLabel: roleLabel(failure.role),
      column: 118,
      sampleText: pairText(failure.sample),
      matches: 0,
      left: 117,
      right: 0,
      pointA: pairText(failure.A),
      pointB: pairText(failure.B),
      target: failure.target,
      row: failure.row,
      between: Array.isArray(failure.cols_between_L_R) ? failure.cols_between_L_R.join("、") : "",
    },
  };
}

export function partialPairLabel(progress) {
  if (!progress) return PARTIAL_PAIR_LABEL;
  return `部分配对 ${progress.resolved}/${progress.specials}（事后还原）`;
}

export function partialMeshNote(progress) {
  const resolved = progress?.resolved ?? 52;
  const specials = progress?.specials ?? 53;
  return `正在看事后还原的部分进度：部分配对 ${resolved}/${specials}。失败端点 (118, 20) 没有插入。不是原运行写出的文件，配对没有完成。这份针目没有减针顺序，也没有穿起来之后的 path。第 4 页仍是这次运行写出的初步针目。`;
}

export function page5ProgressNote() {
  return `这一页是事后还原的部分进度，配对没有完成。没有配完的第 5 页网格。第 4 页仍是「${PRELIM_MESH_LABEL}」，这次运行写出的那一份。`;
}

/** Pre-optimization schedule. It is the run's plan table, not 3.0 and not a DAT. */
export function describeScheduleTable(data) {
  if (isFormalKnit30(data)) throw new Error("优化前计划表不能标成正式 3.0");
  if (data?.optimization?.label) throw new Error("优化前计划表不该带编织码版本标签");
  const knit = assertMatrix(data, 1314, 54, "优化前计划表");
  const opening = knit.rows.filter((row) => String(row.label || "").startsWith("开头")).length;
  if (opening !== 34) throw new Error("优化前计划表开头行数不对");
  return {
    title: SCHEDULE_TABLE_LABEL,
    note: "1314 × 54。原运行在优化前写出的计划表。页面不把它当成正式 3.0，也不提供 DAT。",
    formal30: false,
    knit,
  };
}

/** Reconstructed prefix through course 41. The label stays the informal one. */
export function describePartialPrefix(data) {
  if (isFormalKnit30(data)) throw new Error("部分前缀不能标成正式 3.0");
  if (data?.optimization?.label !== PREFIX_TABLE_LABEL || data?.optimization?.partial !== true) {
    throw new Error("部分前缀标签不是「3.0 部分前缀（非正式）」");
  }
  const prefix = data.partial_prefix;
  if (prefix?.completed_segments !== 17 || prefix?.total_segments !== 87) throw new Error("部分前缀段数不对");
  if (prefix?.last_completed_course !== 41 || prefix?.failed_course !== 42) throw new Error("部分前缀停住的 course 不对");
  if (prefix?.failed_readable_row !== 115 || prefix?.error !== KNIT_ERROR) throw new Error("部分前缀的失败记录不对");
  const knit = assertMatrix(data, 212, 54, "部分前缀");
  const opening = knit.rows.filter((row) => String(row.label || "").startsWith("开头")).length;
  if (opening !== 34) throw new Error("部分前缀开头行数不对");
  return {
    title: PREFIX_TABLE_LABEL,
    note: "212 × 54，到 course 41。事后在优化器副本上重跑，并在 course 42 失败处截断。不是原运行写出的正式 3.0 表。",
    formal30: false,
    knit,
  };
}

export function describeOptimizerProgress(data) {
  if (!data || (data.model !== "bunny-home-failed" && data.model !== "bunny-page45-rerun") || data.failed_step !== "stage7-knitcode") {
    throw new Error("编织码进度不是这一份");
  }
  if (data.n_operation_segments !== 87 || data.n_completed_segments !== 17 || data.n_not_reached_segments !== 69) {
    throw new Error("编织码进度不是 17/87，或未做段数不是 69");
  }
  if (data.last_completed_course !== 41) throw new Error("最后完成的 course 不是 41");
  const courses = (data.completed_segments || []).map((segment) => segment.opCourse);
  if (courses.join(",") !== COMPLETED_COURSES.join(",")) throw new Error("已完成 course 列表不对");
  const failed = data.failed_segment;
  if (!failed || failed.segment !== 18 || failed.opCourse !== 42) throw new Error("失败段不是第 18 段 course 42");
  if (failed.readable_row_of_error !== 115 || failed.error !== KNIT_ERROR) throw new Error("失败行或错误原文不对");
  if (data.v3_written !== false || data.dat_written_by_run !== false) throw new Error("进度不该写成已经写出 3.0 或 DAT");
  if (data.schedule?.n_rows !== 1314 || data.schedule?.n_cols !== 54) throw new Error("进度里的计划表尺寸不对");
  return {
    segments: 87,
    completed: 17,
    notReached: 69,
    courses,
    lastCourse: 41,
    failedSegment: 18,
    failedCourse: 42,
    readableRow: 115,
    readableRows: Array.isArray(failed.readable_rows) ? failed.readable_rows : [115],
    error: KNIT_ERROR,
    note: String(failed.readable_row_115_note || ""),
    location: String(failed.error_location || ""),
    provenance: String(data.provenance || ""),
  };
}

export function page7ProgressNote() {
  return "这一页是编织码优化停住的地方。可以切换「优化前计划表」和「3.0 部分前缀（非正式）」。没有正式 3.0 表，也没有运行生成的 DAT。";
}

/** Attach a display label without marking the table as formal 3.0. */
export function decorateProgressKnit(spec) {
  spec.knit.displayTitle = spec.title;
  spec.knit.displayNote = spec.note;
  spec.knit.formal30 = false;
  return spec.knit;
}
