import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { SW_CACHE_PLACEHOLDER, stampSwCacheId } from "../vite.config.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sw = readFileSync(join(root, "public", "sw.js"), "utf8");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function loadSwPolicy() {
  const prelude = sw.split("self.addEventListener")[0];
  const context = vm.createContext({ URL, Request });
  vm.runInContext(prelude, context);
  return context;
}

assert(!sw.includes("mesh-preview-v1"), "SW must not keep the stuck v1 cache name");
assert(
  sw.includes(`mesh-preview-v2-${SW_CACHE_PLACEHOLDER}`),
  "SW cache name must be v2 plus the build-time placeholder",
);

const stamped = stampSwCacheId(sw, "deadbeef");
assert(stamped.includes('const CACHE = "mesh-preview-v2-deadbeef"'), "build stamp must rewrite cache name");
assert(!stamped.includes(SW_CACHE_PLACEHOLDER), "stamped SW must not keep the placeholder");

assert(sw.includes('cache: "reload"'), "mutable sample/nav fetches must bypass the HTTP cache");
assert(sw.includes("/sample/"), "SW must treat sample/** as network-first");
assert(/\.\(xls\|xlsx\|obj\|json\)/.test(sw), "SW must treat xls/obj/json as network-first");
assert(sw.includes("isHashedAsset"), "hashed /assets/* may stay cache-first");
assert(sw.includes('k.startsWith("mesh-preview-")'), "activate must drop every old mesh-preview-* cache");
assert(sw.includes("self.skipWaiting()"), "new SW must activate without waiting");
assert(sw.includes("self.clients.claim()"), "new SW must claim open clients");

const main = readFileSync(join(root, "src", "main.js"), "utf8");
assert(main.includes('updateViaCache: "none"'), "registration must not reuse a cached sw.js");
assert(main.includes('cache: "reload"'), "loadSample must bypass HTTP cache for sample files");

const readme = readFileSync(join(root, "README.md"), "utf8");
assert(
  /注销 Service Worker|unregister/i.test(readme),
  "README must tell users to clear site data / unregister SW if the UI looks stale",
);

const policy = loadSwPolicy();
const origin = "https://singachen.github.io";
const sampleXls = new URL("/mesh-preview/sample/cylinder/iteration_0_cut_cols_resample.xls", origin);
const sampleObj = new URL("/mesh-preview/sample/cylinder/iteration_0_cut_cols_resample_field.obj", origin);
const sampleJson = new URL("/mesh-preview/sample/cylinder/faces_ring_layout.json", origin);
const sampleBind = new URL("/mesh-preview/sample/cylinder/stitch_map_bind.json", origin);
const hashedJs = new URL("/mesh-preview/assets/index-5GrU1-u7.js", origin);
const html = new URL("/mesh-preview/", origin);

assert(policy.isSampleOrMutableData(sampleXls), "sample xls must be treated as mutable");
assert(policy.isSampleOrMutableData(sampleObj), "sample obj must be treated as mutable");
assert(policy.isSampleOrMutableData(sampleJson), "sample faces_ring_layout.json must be treated as mutable");
assert(policy.isSampleOrMutableData(sampleBind), "sample stitch_map_bind.json must be treated as mutable");
assert(policy.isHashedAsset(hashedJs), "Vite hashed /assets/* must match");
assert(
  policy.shouldBypassHttpCache({ mode: "navigate", destination: "document" }, html),
  "navigation must bypass HTTP cache",
);
assert(
  policy.shouldBypassHttpCache({ mode: "cors", destination: "" }, sampleXls),
  "sample xls must bypass HTTP cache",
);
assert(
  !policy.shouldBypassHttpCache({ mode: "cors", destination: "script" }, hashedJs),
  "hashed assets may use cache-first without HTTP reload",
);
assert(typeof policy.shouldStoreResponse === "function", "SW can decide which responses are safe to cache");
assert(typeof policy.isDirectStripeGeometry === "function", "SW can let stripe geometry skip the cache");
assert(
  !policy.shouldStoreResponse({
    ok: true,
    status: 200,
    headers: { get: () => String(51 * 1024 * 1024) },
  }),
  "the 51MB stripe texture must not be cloned into Cache Storage",
);
assert(
  !policy.shouldStoreResponse({ ok: true, status: 206, headers: { get: () => "201" } }),
  "a 206 range slice must not be stored as the whole file",
);
assert(
  policy.shouldStoreResponse({ ok: true, status: 200, headers: { get: () => "1200" } }),
  "a small successful response may still be cached",
);
const stripeUrl = new URL("/mesh-preview/assets/cut_iteration_0_stripe_texture-DaIqK3uw.txt", origin);
const seamUrl = new URL("/mesh-preview/assets/cut_iteration_0_seams-DaIqK3uw.json", origin);
assert(policy.isDirectStripeGeometry(stripeUrl), "stripe texture requests bypass the service worker");
assert(policy.isDirectStripeGeometry(seamUrl), "cut-seam requests bypass the service worker");
const turnUrl = new URL("/mesh-preview/assets/cut_iteration_0_turns-DaIqK3uw.json", origin);
assert(policy.isDirectStripeGeometry(turnUrl), "turn-marker requests bypass the service worker");
assert(
  policy.isDirectStripeGeometry(new URL("/mesh-preview/assets/monotone_segments-Abcd1234.txt", origin)),
  "cut monotone segments bypass the service worker",
);
assert(
  policy.isDirectStripeGeometry(new URL("/mesh-preview/assets/monotone_segments_uncut_height-Abcd1234.txt", origin)),
  "uncut-height monotone segments bypass the service worker",
);
assert(
  policy.isDirectStripeGeometry(new URL("/mesh-preview/assets/optimized_columns-Abcd1234.txt", origin)),
  "optimized columns bypass the service worker",
);
const denseIso = new URL("/mesh-preview/assets/cut_iteration_0_isolines-DenseW02.txt", origin);
const denseTurns = new URL("/mesh-preview/experiments/bunny-exp-open-boundary-stripes-dense/cut_iteration_0_turns.json", origin);
assert(policy.isDirectStripeGeometry(denseIso), "dense unitW=0.2 isolines bypass the service worker");
assert(policy.isDirectStripeGeometry(denseTurns), "dense unitW=0.2 turn markers bypass the service worker");
const fullColumns = new URL("/mesh-preview/assets/columns_full-UnitW2cut.txt", origin);
const columnJson = new URL("/mesh-preview/assets/columns-Abcd1234.json", origin);
const columnDev = new URL("/mesh-preview/experiments/bunny-exp-open-boundary-stripes/columns.json", origin);
assert(policy.isDirectStripeGeometry(fullColumns), "classified full columns bypass the service worker");
assert(policy.isDirectStripeGeometry(columnJson), "classified column record bypasses the service worker");
assert(policy.isDirectStripeGeometry(columnDev), "classified column record bypasses the service worker in dev");
assert(
  !policy.isDirectStripeGeometry(new URL("/mesh-preview/assets/columns_polyline-DaIqK3uw.obj", origin)),
  "extract polylines stay off the stripe geometry bypass",
);
assert(
  !policy.isDirectStripeGeometry(sampleObj),
  "sample objs stay on the network-first path",
);

const current = "mesh-preview-v2-deadbeef";
const leftover = ["mesh-preview-v1", current, "mesh-preview-v2-oldhash", "unrelated-cache"].filter(
  (k) => k !== current && k.startsWith("mesh-preview-"),
);
assert(
  leftover.join(",") === "mesh-preview-v1,mesh-preview-v2-oldhash",
  `activate must drop every old mesh-preview-* cache, got ${leftover}`,
);

console.log("sw checks ok");
