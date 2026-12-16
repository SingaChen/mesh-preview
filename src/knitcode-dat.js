/**
 * Knitting-code DAT downloads. These are the on-screen tables written with
 * SingaLab DATFile, not the manufacturing beds in sheet-dat.js.
 * `source` is the knitting-code JSON this file was exported from.
 *
 * Official ids serve the new-schedule table under the stable official
 * filename. Experiment ids keep their reviewed DAT files, which are the same
 * bytes. Legacy ids serve the archived previous official bytes.
 */

import { OPTIMIZED_SCHEDULES, PROMOTED_SCHEDULES, scheduleBaseName } from "./row-schedule-catalog.js";

const FILES = [];

for (const spec of PROMOTED_SCHEDULES) {
  FILES.push({
    id: spec.officialId,
    aliases: spec.officialAliases,
    filename: spec.datFilename,
    source: spec.newKnitSource,
  });
}

for (const spec of PROMOTED_SCHEDULES) {
  FILES.push({
    id: spec.expSheetId,
    filename: spec.expDatFilename,
    source: spec.newKnitSource,
  });
}

for (const spec of PROMOTED_SCHEDULES) {
  FILES.push({
    id: spec.legacyId,
    filename: `legacy-${spec.datFilename}`,
    path: `${spec.archiveDir}/${spec.datFilename}`,
    source: `public/${spec.archiveDir}/${scheduleBaseName(spec.sampleKnitcode)}`,
  });
}

for (const spec of OPTIMIZED_SCHEDULES) {
  FILES.push({
    id: spec.sheetId,
    filename: spec.datFilename,
    source: spec.knitSource,
  });
}

const BY_SHEET = new Map();
for (const file of FILES) {
  const spec = {
    id: file.id,
    path: file.path || `knitcode-dat/${file.filename}`,
    filename: file.filename,
    source: file.source,
  };
  BY_SHEET.set(file.id, spec);
  for (const alias of file.aliases || []) BY_SHEET.set(alias, spec);
}

function sharedStepDat(model) {
  const id = String(model || "").trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return null;
  return {
    id: "shared-step-pages",
    path: `knitcode-dat/shared-step-pages-${id}.dat`,
    filename: `shared-step-pages-${id}.dat`,
    source: `experiments/shared-step-pages/${id}/stage7/exp-knitcode-v3.json`,
  };
}

/** @returns {object|null} Public DAT for the knitting code on this sheet. */
export function datForKnitSheet(sheet, model) {
  const key = String(sheet || "").trim().toLowerCase();
  if (key === "shared-step-pages") return sharedStepDat(model);
  if (key === "bunny-step-pages") {
    return {
      id: key,
      path: "knitcode-dat/bunny-step-pages.dat",
      filename: "bunny-step-pages.dat",
      source: "experiments/bunny-step-pages/exp-knitcode-v3.json",
    };
  }
  if (key === "dense-thin-step-pages") {
    return {
      id: key,
      path: "knitcode-dat/dense-thin-step-pages.dat",
      filename: "dense-thin-step-pages.dat",
      source: "experiments/dense-thin-step-pages/exp-knitcode-v3.json",
    };
  }
  return BY_SHEET.get(key) || null;
}

/**
 * DAT for the knitting code currently on screen.
 * `v1` / `v2` / `v3` select a Dense Thin variant only while that official
 * sheet is showing. `optimized` is the legacy name for 3.0. The official
 * sheet entry is never rewritten.
 */
const DENSE_THIN_VARIANT_SHEET = {
  v1: "dense-thin-v1",
  v2: "dense-thin-v2",
  v3: "dense-thin-v3",
  optimized: "dense-thin-v3",
};

export function datForKnitView(sheet, variant = "official", model) {
  const key = String(sheet || "").trim().toLowerCase();
  const variantSheet = DENSE_THIN_VARIANT_SHEET[variant];
  if (variantSheet && (key === "dense-thin-cylinder" || key === "dense-thin")) {
    return datForKnitSheet(variantSheet);
  }
  return datForKnitSheet(sheet, model);
}

/** One entry per file, in catalog order. Aliases are not repeated. */
export function knitDatCatalog() {
  return FILES.map((file) => BY_SHEET.get(file.id));
}
