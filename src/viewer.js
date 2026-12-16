import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { columnHue, triangulate } from "./stitches.js";
import { normalizeHalfOpenSlider, stitchesVisibleForSliders } from "./range.js";
import {
  PATH_STITCH_HIGHLIGHT_RGB,
  currentPathIndex,
  formatPathStitch,
  pathVisibleSpan,
  samplePairs,
  stitchCentroid,
} from "./path-stitch.js";
import { aspectFromSize, displayedSize, needsViewportSync } from "./viewport.js";
import { defaultBaseLayers, isBaseHidden, normalizeBaseLayers } from "./display.js";
import { KNIT_BED_RGB } from "./excel-map.js";
import { linearizeSrgbColors } from "./stripe-field.js";
import { stitchDrawSpan } from "./stripe-stitch.js";
import {
  CROSS_BUCKET_COLUMN_LINE_PX,
  CROSS_BUCKET_UNPAIRED_DASH,
  CROSS_BUCKET_UNPAIRED_GAP,
} from "./cross-bucket-columns.js";
import {
  COLUMN_FINISH_LINE_PX,
  COLUMN_FINISH_REMOVED_DASH,
  COLUMN_FINISH_REMOVED_GAP,
} from "./column-finish.js";
import {
  COLUMN_ORDER_LINE_PX,
  TRIMMED_DASH,
  TRIMMED_GAP,
  recordsByColumn,
  rowBandMarks,
} from "./column-order.js";

const YARN = 0xe8d5c4;
const OVERLAY = 0x5eead4;
// Isolines are WebGL's 1px strokes. This layer stays a line, a little thicker.
const FIRST_ROW_LINE_PX = 3;
const RESAMPLED_DOT_PX = 7;

function resampledDotTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 64, 64);
  ctx.beginPath();
  ctx.arc(32, 32, 22, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#161616";
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}
// Former gray prefixes. computeLineDistances() is world-space arc length.
// These edges are about 1 unit, so the dash is a fraction of an edge.
const FIRST_ROW_DASH_SIZE = 0.35;
const FIRST_ROW_DASH_GAP = 0.25;
// Two comparison strokes on the unitW=2 sheet. Same screen-space width, so where
// the polylines coincide the later color covers the earlier one, and a moved
// break shows as the other color. About 2–3px, readable, not a ribbon.
const MONOTONE_LINE_PX = 2.5;
const MONOTONE_CUT_COLOR = 0xff2bd6;
const MONOTONE_UNCUT_COLOR = 0x2ee6ff;
// One gray for every stitch triangle edge. A 1px WebGL stroke reads as a dark crease,
// so the edges are screen-space lines of this width. The fill still uses the OBJ vertex colors.
const STITCH_EDGE_GRAY = 0x8c8c8c;
const STITCH_EDGE_LINE_PX = 2;
// NDC z bias. The stitch faces used to pull forward with polygonOffsetFactor -1, which
// scales with the depth slope, so a Line2 quad's own polygon offset still lost on the
// curved shell and the gray stroke never cleared the face. This bias is a fixed clip-space
// nudge: big enough to win that fight, small enough that the far side of the shell stays hidden.
const STITCH_EDGE_DEPTH_BIAS = 0.0012;
// Height-cylinder cuts are screen-space strokes, wider than the 1px isolines
// so the four level sets stay readable on the colored pieces. Not tubes.
const HEIGHT_CUT_HALO_PX = 7;
const HEIGHT_CUT_CORE_PX = 3.5;
// Enough to clear the bucket shell, small enough that the far side stays hidden.
const CROSS_BUCKET_DEPTH_BIAS = 0.0009;

export class MeshViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.loader = new OBJLoader();
    this.baseLayers = defaultBaseLayers();
    this.showOverlay = true;
    this.showKnitBed = false;
    this._knitBeds = null;
    this.showWarp = true;
    this.showBody = true;
    this.bodyGeom = null;
    this.bodyName = "cut_iteration_0";

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x12161d, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 400);
    this.camera.position.set(2.4, 1.4, 3.2);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.7;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.6;
    this.controls.touches.ONE = THREE.TOUCH.ROTATE;
    this.controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    this.controls.minDistance = 0.15;
    this.controls.maxDistance = 400;

    this.scene.add(new THREE.HemisphereLight(0xf4efe8, 0x2a3340, 1.05));
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(3.2, 4.5, 2.4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xb8d4ff, 0.35);
    fill.position.set(-3, 0.6, -2);
    this.scene.add(fill);

    const ground = new THREE.GridHelper(8, 16, 0x2c3542, 0x1d242e);
    ground.position.y = -1.3;
    this.scene.add(ground);
    this.ground = ground;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.mesh = null;
    this.overlay = null;
    this.stitchMesh = null;
    this.stitchEdges = null;
    this.selectedOverlay = null;
    this.trailLines = null;
    this.colsGroup = null;
    this.stripeGroup = null;
    this._stripeMode = "texture";
    this._stripeTextureMeshes = [];
    this._stripeBodyMeshes = [];
    this._stripeLines = [];
    this._kindLines = [];
    this._heightMeshes = [];
    this._heightOn = false;
    this._baseMeshOn = true;
    this._orderOn = false;
    this._orderLimit = null;
    this._seamSide = { left: true, right: true };
    this._orderLines = [];
    this._orderSprites = [];
    this._columnLines = [];
    this._seamMeshes = [];
    this._turnMeshes = [];
    this._turnMarkersVisible = true;
    this._stripeStitchMeshes = [];
    this._stripeStitchOn = false;
    this._stripeStitchCount = 0;
    this._firstRowLines = [];
    this._firstRowOn = false;
    this._firstRowClosedLines = [];
    this._firstRowClosedOn = false;
    this._firstRowCol0Lines = [];
    this._firstRowCol0On = false;
    this._monotoneCutLines = [];
    this._monotoneUncutLines = [];
    this._monotoneCutOn = false;
    this._monotoneUncutOn = false;
    this.heightCylinderGroup = null;
    this._hcPieces = [];
    this._hcCuts = [];
    this._hcLineMaterials = [];
    this._hcIsolinesOn = true;
    this._hcCutsOn = true;
    this._hcSeamCenter = null;
    this.crossBucketGroup = null;
    this._cbPieces = [];
    this._cbCuts = [];
    this._cbLines = [];
    this._cbLineMaterials = [];
    this._cbSeamCenter = null;
    this._cbMode = "smoothed";
    this._cbLinkedOn = true;
    this._cbSingleOn = true;
    this._cbCutsOn = true;
    this._cbMeshOn = true;
    this._stitchState = null;
    this._selectedStitch = null;
    this._colsState = null;
    this._modelVisibility = new Map();
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._raf = 0;
    this._cssW = 0;
    this._cssH = 0;
    this._bufSize = new THREE.Vector2();
    this._lineResolution = new THREE.Vector2();
    this._onResize = () => this.resize();
    window.addEventListener("resize", this._onResize);
    window.visualViewport?.addEventListener("resize", this._onResize);
    this._resizeObserver = typeof ResizeObserver === "function"
      ? new ResizeObserver(() => this.resize())
      : null;
    const stage = this.canvas.parentElement || this.canvas;
    this._resizeObserver?.observe(this.canvas);
    if (stage !== this.canvas) this._resizeObserver?.observe(stage);
    this.resize();
    this.loop();
  }

  resize() {
    const { width, height } = displayedSize(this.canvas);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const buffer = this.renderer.getDrawingBufferSize(this._bufSize);
    const dirty =
      this.renderer.getPixelRatio() !== dpr ||
      needsViewportSync({
        cssWidth: width,
        cssHeight: height,
        aspect: this.camera.aspect,
        bufferWidth: buffer.x,
        bufferHeight: buffer.y,
        pixelRatio: dpr,
      });
    if (!dirty) {
      this._cssW = width;
      this._cssH = height;
      this._syncStitchEdgeResolution();
      return;
    }
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = aspectFromSize(width, height);
    this.camera.updateProjectionMatrix();
    this._cssW = width;
    this._cssH = height;
    this._syncStitchEdgeResolution();
  }

  // LineMaterial linewidth is in pixels of this canvas size. LineSegments2 also
  // refreshes it from the viewport before each draw; this keeps it current on resize.
  _syncStitchEdgeResolution() {
    const size = this.renderer.getSize(this._lineResolution);
    if (!(size.x > 0) || !(size.y > 0)) return;
    for (const mesh of this._stripeStitchMeshes || []) {
      if (!mesh.material?.isLineMaterial) continue;
      mesh.material.resolution.set(size.x, size.y);
    }
    for (const material of this._hcLineMaterials || []) {
      if (material?.resolution) material.resolution.set(size.x, size.y);
    }
    for (const material of this._cbLineMaterials || []) {
      if (material?.resolution) material.resolution.set(size.x, size.y);
    }
    for (const material of this._cfLineMaterials || []) {
      if (material?.resolution) material.resolution.set(size.x, size.y);
    }
    for (const material of this._foLineMaterials || []) {
      if (material?.resolution) material.resolution.set(size.x, size.y);
    }
    for (const material of this._stepLineMaterials || []) {
      if (material?.resolution) material.resolution.set(size.x, size.y);
    }
  }

  /** Skip the WebGL frame while the knitting-code gesture is painting. */
  holdFrame(hold) {
    this._holdFrame = Boolean(hold);
  }

  loop = () => {
    this._raf = requestAnimationFrame(this.loop);
    if (this.canvas.clientWidth !== this._cssW || this.canvas.clientHeight !== this._cssH) {
      this.resize();
    }
    if (this._holdFrame) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  parseObj(text, name = "mesh") {
    const obj = this.loader.parse(textForBodyFaces(text));
    const geom = mergeObjectGeometry(obj);
    if (!geom) {
      throw new Error(`OBJ 无可用面 / ${name} has no faces`);
    }
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    return geom;
  }

  setGeometries(meshGeom, overlayGeom = null) {
    this.clearMeshes();
    this._stitchState = null;
    this.bodyGeom = meshGeom;
    this.bodyName = "cut_iteration_0";
    this._rebuildBase();
    if (overlayGeom) {
      this.overlay = new THREE.Mesh(overlayGeom, this._overlayMaterial());
      this.overlay.visible = this.showOverlay;
      this.root.add(this.overlay);
    }
  }

  setKnitView({ bodyGeom, bound, maxRow, highlightCol, colsColumns = null }) {
    this.clearMeshes();
    this._stitchState = {
      bound,
      maxRow,
      highlightCol,
      rowStart: 0,
      rowEnd: ringSliderN(bound),
      termStart: 0,
      termEnd: Infinity,
    };
    this._colsState = colsColumns?.length ? { columns: colsColumns, start: 0, end: colsColumns.length } : null;
    this.bodyGeom = bodyGeom || null;
    this.bodyName = "cut_iteration_0";
    this._rebuildBase();
    this._rebuildCols();
    this._rebuildStitches();
  }

  setDisplayScene({ bodyGeom, bodyName = "cut_iteration_0", colsColumns = null, bound = null }) {
    this.clearMeshes();
    this._stitchState = bound
      ? {
          bound,
          maxRow: Infinity,
          highlightCol: null,
          rowStart: 0,
          rowEnd: ringSliderN(bound),
          termStart: 0,
          termEnd: Infinity,
        }
      : null;
    this._colsState = colsColumns?.length
      ? { columns: colsColumns, start: 0, end: colsColumns.length }
      : null;
    this.bodyGeom = bodyGeom || null;
    this.bodyName = bodyName;
    this._rebuildBase();
    this._rebuildCols();
    this._rebuildStitches();
  }

  setModelVisible(name, visible) {
    this._modelVisibility.set(name, visible);
    if (this.mesh && this.mesh.userData.modelName === name) this._applyBodyVisibility();
    if (name === "cols_resample") this._applyWarpVisibility();
    if (name === "KnittingStitches") {
      const on = visible && this.showOverlay;
      if (this.stitchMesh) this.stitchMesh.visible = on;
      if (this.stitchEdges) this.stitchEdges.visible = on;
      if (this.selectedOverlay) this.selectedOverlay.visible = on;
      if (this.trailLines) this.trailLines.visible = on;
    }
  }

  setColsResampleRange(start, end) {
    if (!this._colsState) return;
    this._colsState.start = start;
    this._colsState.end = end;
    this._rebuildCols();
    this._applyWarpVisibility();
  }

  setFacesRingRange(start, end) {
    this.setKnitRange(start, end, this._stitchState?.termStart ?? 0, this._stitchState?.termEnd ?? Infinity);
  }

  setKnitRange(ringStart, ringEnd, termStart, termEnd) {
    if (!this._stitchState) return;
    this._stitchState.rowStart = ringStart;
    this._stitchState.rowEnd = ringEnd;
    this._stitchState.termStart = termStart;
    this._stitchState.termEnd = termEnd;
    this._rebuildStitches();
    const vis = this._modelVisibility.get("KnittingStitches");
    if (vis === false) {
      if (this.stitchMesh) this.stitchMesh.visible = false;
      if (this.stitchEdges) this.stitchEdges.visible = false;
      if (this.selectedOverlay) this.selectedOverlay.visible = false;
      if (this.trailLines) this.trailLines.visible = false;
    }
  }

  setGrowth(maxRow) {
    if (!this._stitchState) return;
    this._stitchState.maxRow = maxRow;
    this._rebuildStitches();
  }

  setHighlightCol(col) {
    if (!this._stitchState) return;
    this._stitchState.highlightCol = col;
    this._rebuildStitches();
  }

  setKnitBeds(beds) {
    this._knitBeds = beds instanceof Map ? beds : null;
    if (this.showKnitBed && this._stitchState) this._rebuildStitches();
  }

  setShowKnitBed(on) {
    this.showKnitBed = Boolean(on);
    if (this._stitchState) this._rebuildStitches();
  }

  pickStitch(clientX, clientY) {
    if (!this.stitchMesh) return null;
    const rect = this.canvas.getBoundingClientRect();
    this._pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, this.camera);
    const hits = this._raycaster.intersectObject(this.stitchMesh, false);
    if (!hits.length) return null;
    const idx = hits[0].face?.a;
    const attr = this.stitchMesh.geometry.getAttribute("stitchIndex");
    if (!attr || idx == null) return null;
    const stitchIndex = attr.getX(idx);
    return this._stitchState?.bound.stitches[stitchIndex] || null;
  }

  pickStitchCol(clientX, clientY) {
    return this.pickStitch(clientX, clientY)?.col ?? null;
  }

  setSelectedStitch(stitch) {
    this._selectedStitch = stitch || null;
    this._rebuildSelectedOverlay();
  }

  _rebuildStitches() {
    if (this.stitchMesh) {
      this.root.remove(this.stitchMesh);
      this.stitchMesh.geometry.dispose();
      this.stitchMesh.material.dispose();
      this.stitchMesh = null;
    }
    if (this.stitchEdges) {
      this.root.remove(this.stitchEdges);
      this.stitchEdges.geometry.dispose();
      this.stitchEdges.material.dispose();
      this.stitchEdges = null;
    }
    if (this.trailLines) {
      this.root.remove(this.trailLines);
      this.trailLines.geometry.dispose();
      this.trailLines.material.dispose();
      this.trailLines = null;
    }
    this._clearSelectedOverlay();

    const state = this._stitchState;
    if (!state) return;
    const { bound, maxRow, highlightCol, rowStart, rowEnd, termStart, termEnd } = state;
    const columns = bound.columns;
    const lo = rowStart ?? 0;
    const hi = rowEnd ?? ringSliderN(bound);
    const t0 = termStart ?? 0;
    const t1 = termEnd ?? Infinity;
    const visible = stitchesVisibleForSliders(bound.stitches, lo, hi, t0, t1).filter((s) => {
      if (Number.isFinite(maxRow) && s.row != null && s.row > maxRow) return false;
      return true;
    });
    const solo = highlightCol != null;
    const stitchOn = this._stitchesShown();

    const positions = [];
    const colors = [];
    const stitchIndex = [];
    const edgePos = [];
    const color = new THREE.Color();

    for (const s of visible) {
      const dim = solo && s.col !== highlightCol;
      const bed = this.showKnitBed ? this._knitBeds?.get(s.index) : null;
      const split = bed === "FB" ? knitBedSplit(s.verts) : null;
      const tris = triangulate(s.verts);
      for (let i = 0; i < tris.length; i += 3) {
        const which = split ? knitBedHalf(tris[i], tris[i + 1], tris[i + 2], split) : bed;
        paintStitchColor(color, which, s, dim, columns, highlightCol);
        for (let k = 0; k < 3; k++) {
          const v = tris[i + k];
          positions.push(v.x, v.y, v.z);
          colors.push(color.r, color.g, color.b);
          stitchIndex.push(s.index);
        }
      }
      const vs = s.verts || [];
      for (let i = 0; i < vs.length; i++) {
        const a = vs[i];
        const b = vs[(i + 1) % vs.length];
        edgePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }

    if (positions.length) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geom.setAttribute("stitchIndex", new THREE.Float32BufferAttribute(stitchIndex, 1));
      geom.computeVertexNormals();
      this.stitchMesh = new THREE.Mesh(
        geom,
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: stitchOn ? 0.96 : 0,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }),
      );
      this.stitchMesh.userData.modelName = "KnittingStitches";
      this.stitchMesh.visible = stitchOn;
      this.root.add(this.stitchMesh);
    }

    if (edgePos.length) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3));
      const ec = bound.edgeColor || { r: 0, g: 0, b: 0 };
      this.stitchEdges = new THREE.LineSegments(
        geom,
        new THREE.LineBasicMaterial({
          color: new THREE.Color(ec.r, ec.g, ec.b),
          transparent: true,
          opacity: stitchOn ? 1 : 0,
        }),
      );
      this.stitchEdges.userData.modelName = "KnittingStitches";
      this.stitchEdges.visible = stitchOn;
      this.stitchEdges.renderOrder = 1;
      this.root.add(this.stitchEdges);
    }
    this._rebuildSelectedOverlay();
  }

  _clearSelectedOverlay() {
    if (!this.selectedOverlay) return;
    this.root.remove(this.selectedOverlay);
    this.selectedOverlay.traverse((child) => {
      child.geometry?.dispose();
      child.material?.dispose();
    });
    this.selectedOverlay = null;
  }

  _rebuildSelectedOverlay() {
    this._clearSelectedOverlay();
    const s = this._selectedStitch;
    if (!s?.verts?.length) return;
    const stitchOn = this._stitchesShown();
    const group = new THREE.Group();
    group.userData.modelName = "KnittingStitchesPick";
    group.visible = stitchOn;

    const vs = s.verts;
    const edgePos = [];
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i];
      const b = vs[(i + 1) % vs.length];
      edgePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const edgeGeom = new THREE.BufferGeometry();
    edgeGeom.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3));
    const outline = new THREE.LineSegments(
      edgeGeom,
      new THREE.LineBasicMaterial({
        color: OVERLAY,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      }),
    );
    outline.renderOrder = 3;
    group.add(outline);

    const positions = [];
    for (const v of triangulate(vs)) {
      positions.push(v.x, v.y, v.z);
    }
    if (positions.length) {
      const fillGeom = new THREE.BufferGeometry();
      fillGeom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      fillGeom.computeVertexNormals();
      const fill = new THREE.Mesh(
        fillGeom,
        new THREE.MeshBasicMaterial({
          color: OVERLAY,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      fill.renderOrder = 2;
      group.add(fill);
    }

    this.selectedOverlay = group;
    this.root.add(group);
  }

  _rebuildCols() {
    if (this.colsGroup) {
      this.root.remove(this.colsGroup);
      this.colsGroup.traverse((child) => {
        child.geometry?.dispose();
        child.material?.dispose();
      });
      this.colsGroup = null;
    }
    const state = this._colsState;
    if (!state) return;
    const { columns, start, end } = state;
    const positions = [];
    const colors = [];
    const pointPos = [];
    const pointCol = [];
    for (let i = start; i < end; i++) {
      const col = columns[i];
      if (!col?.points?.length) continue;
      for (const p of col.points) {
        pointPos.push(p.x, p.y, p.z);
        pointCol.push(p.r ?? 0.2, p.g ?? 0.7, p.b ?? 1);
      }
      for (let k = 0; k + 1 < col.points.length; k++) {
        const a = col.points[k];
        const b = col.points[k + 1];
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        colors.push(a.r ?? 0.2, a.g ?? 0.7, a.b ?? 1, b.r ?? 0.2, b.g ?? 0.7, b.b ?? 1);
      }
    }

    this.colsGroup = new THREE.Group();
    this.colsGroup.userData.modelName = "cols_resample";
    this._applyWarpVisibility();

    if (positions.length) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      this.colsGroup.add(
        new THREE.LineSegments(
          geom,
          new THREE.LineBasicMaterial({ vertexColors: true, linewidth: 2 }),
        ),
      );
    }
    if (pointPos.length) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(pointPos, 3));
      geom.setAttribute("color", new THREE.Float32BufferAttribute(pointCol, 3));
      this.colsGroup.add(
        new THREE.Points(
          geom,
          new THREE.PointsMaterial({ vertexColors: true, size: 0.35, sizeAttenuation: true }),
        ),
      );
    }
    this.root.add(this.colsGroup);
  }

  setBaseLayers(layers) {
    this.baseLayers = normalizeBaseLayers(layers);
    this.showBody = !isBaseHidden(this.baseLayers);
    this._rebuildBase();
  }

  setShowWarp(on) {
    this.showWarp = Boolean(on);
    this._applyWarpVisibility();
  }

  _applyWarpVisibility() {
    if (!this.colsGroup) return;
    const modelOn = this._modelVisibility.get("cols_resample");
    this.colsGroup.visible = this.showWarp && modelOn !== false;
  }

  _disposeBaseObject() {
    if (!this.mesh) return;
    this.root.remove(this.mesh);
    this.mesh.traverse((child) => {
      if (child.material && child.geometry !== this.bodyGeom) {
        child.geometry?.dispose();
      }
      const mat = child.material;
      if (!mat) return;
      if (mat.map === this._pointSprite) {
        mat.map = null;
        mat.alphaMap = null;
      }
      mat.dispose();
    });
    this.mesh = null;
  }

  _stitchesShown() {
    return this.showOverlay && this._modelVisibility.get("KnittingStitches") !== false;
  }

  _rebuildBase() {
    this._disposeBaseObject();
    const geom = this.bodyGeom;
    const layers = this.baseLayers;
    if (!geom || isBaseHidden(layers)) return;
    const group = new THREE.Group();
    if (layers.faces) group.add(new THREE.Mesh(geom, this._bodyMaterial()));
    if (layers.wire) group.add(new THREE.Mesh(geom, this._wireMaterial()));
    if (layers.points) group.add(new THREE.Points(geom, this._pointsMaterial()));
    group.userData.modelName = this.bodyName;
    this.mesh = group;
    this.root.add(group);
    this._applyBodyVisibility();
  }

  _applyBodyVisibility() {
    if (!this.mesh) return;
    const name = this.mesh.userData.modelName;
    const modelOn = name ? this._modelVisibility.get(name) : undefined;
    this.mesh.visible = !isBaseHidden(this.baseLayers) && modelOn !== false;
  }

  setShowOverlay(on) {
    this.showOverlay = on;
    const stitchOn = this._stitchesShown();
    if (this.overlay) this.overlay.visible = Boolean(on);
    if (this.stitchMesh) {
      this.stitchMesh.visible = stitchOn;
      this.stitchMesh.material.opacity = stitchOn ? 0.96 : 0;
    }
    if (this.stitchEdges) {
      this.stitchEdges.visible = stitchOn;
      this.stitchEdges.material.opacity = stitchOn ? 1 : 0;
    }
    if (this.trailLines) {
      this.trailLines.visible = stitchOn;
      this.trailLines.material.opacity = stitchOn ? 0.95 : 0;
    }
    if (this.selectedOverlay) this.selectedOverlay.visible = stitchOn;
  }

  fitToView() {
    const box = new THREE.Box3();
    if (this.mesh && this.mesh.visible) box.expandByObject(this.mesh);
    if (this.overlay && this.overlay.visible) box.expandByObject(this.overlay);
    if (this.stitchMesh && this.stitchMesh.visible) box.expandByObject(this.stitchMesh);
    if (this.colsGroup && this.colsGroup.visible) box.expandByObject(this.colsGroup);
    if (this.stripeGroup) box.expandByObject(this.stripeGroup);
    if (this.heightCylinderGroup) box.expandByObject(this.heightCylinderGroup);
    if (this.crossBucketGroup) box.expandByObject(this.crossBucketGroup);
    if (box.isEmpty()) return;

    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const target = sphere.center.clone();
    const dist = Math.max(sphere.radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov) / 2), 0.4);
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, 0.5, 1);
    dir.normalize();
    this.controls.target.copy(target);
    this.camera.position.copy(target).add(dir.multiplyScalar(dist * 1.15));
    this.camera.near = Math.max(dist / 200, 0.01);
    this.camera.far = dist * 40;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.ground.position.y = box.min.y - 0.02;
    const size = box.getSize(new THREE.Vector3()).length();
    this.ground.scale.setScalar(Math.max(1, size / 8));
  }

  _circleSprite() {
    if (this._pointSprite) return this._pointSprite;
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const r = size / 2;
    const glow = ctx.createRadialGradient(r, r, 0, r, r, r);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.42, "rgba(255,255,255,0.95)");
    glow.addColorStop(0.72, "rgba(255,255,255,0.28)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(r, r, r, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    this._pointSprite = tex;
    return tex;
  }

  _pointsMaterial() {
    const sprite = this._circleSprite();
    return new THREE.PointsMaterial({
      color: YARN,
      size: 2.8,
      sizeAttenuation: true,
      map: sprite,
      alphaMap: sprite,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.08,
    });
  }

  _wireMaterial() {
    return new THREE.MeshBasicMaterial({
      color: YARN,
      wireframe: true,
      side: THREE.DoubleSide,
    });
  }

  _bodyMaterial() {
    return new THREE.MeshStandardMaterial({
      color: YARN,
      roughness: 0.68,
      metalness: 0.03,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
    });
  }

  _bodyUnderStitchMaterial() {
    return this._bodyMaterial();
  }

  _overlayMaterial() {
    return new THREE.MeshBasicMaterial({
      color: OVERLAY,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  }

  stripeMode() {
    return this.stripeGroup ? this._stripeMode : "texture";
  }

  hasClassifiedColumns() {
    return this._columnLines.length > 0;
  }

  hasKindLines() {
    return this._kindLines.length > 0;
  }

  hasHeightField() {
    return this._heightMeshes.length > 0;
  }

  heightVisible() {
    return this._heightOn === true;
  }

  setHeightVisible(on) {
    this._heightOn = Boolean(on) && this._heightMeshes.length > 0;
    this._applyStripeMode();
  }

  baseMeshVisible() {
    return this._baseMeshOn !== false;
  }

  setBaseMeshVisible(on) {
    this._baseMeshOn = Boolean(on);
    this._applyStripeMode();
  }

  columnOrderVisible() {
    return this._orderOn === true;
  }

  setColumnOrderVisible(on) {
    this._orderOn = Boolean(on);
    this._applyStripeMode();
  }

  columnOrderMax() {
    let max = -1;
    for (const line of this._orderLines || []) {
      if (Number.isInteger(line.userData.index)) max = Math.max(max, line.userData.index);
    }
    return max;
  }

  setColumnOrderLimit(limit) {
    this._orderLimit = Number.isInteger(limit) ? limit : null;
    this._applyStripeMode();
  }

  seamSideVisible(side) {
    return this._seamSide?.[side] !== false;
  }

  setSeamSideVisible(side, on) {
    if (side !== "left" && side !== "right") return;
    this._seamSide[side] = Boolean(on);
    this._applyStripeMode();
    this._applySeamVisibility();
  }

  _applySeamVisibility() {
    for (const mesh of this._seamMeshes || []) {
      if (Number.isInteger(mesh.userData.index)) continue;
      const side = mesh.userData.seamSide;
      if (side === "left" || side === "right") mesh.visible = this._seamSide[side] !== false;
    }
  }

  hasTurnMarkers() {
    return this._turnMeshes.length > 0;
  }

  turnMarkersVisible() {
    return this._turnMarkersVisible !== false;
  }

  setTurnMarkersVisible(on) {
    this._turnMarkersVisible = Boolean(on);
    for (const mesh of this._turnMeshes) mesh.visible = this._turnMarkersVisible;
  }

  /**
   * Draw each supplied piece on its own mesh. This preview passes only the body.
   */
  setStripePieces(pieces) {
    this.clearMeshes();
    const textureMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xc9c0b4,
      roughness: 0.78,
      metalness: 0,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x161616,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const group = new THREE.Group();
    group.name = "open-boundary-stripes";
    this.stripeGroup = group;
    this._stripeTextureMeshes = [];
    this._stripeBodyMeshes = [];
    this._stripeLines = [];
    this._kindLines = [];
    this._heightMeshes = [];
    this._heightOn = false;
    this._baseMeshOn = true;
    this._orderOn = false;
    this._orderLimit = null;
    this._seamSide = { left: true, right: true };
    this._orderLines = [];
    this._orderSprites = [];
    this._columnLines = [];
    this._seamMeshes = [];
    this._turnMeshes = [];
    this._turnMarkersVisible = true;
    this._stripeStitchMeshes = [];
    this._stripeStitchOn = false;
    this._stripeStitchCount = 0;
    this._firstRowLines = [];
    this._firstRowOn = false;
    this._firstRowClosedLines = [];
    this._firstRowClosedOn = false;
    this._firstRowCol0Lines = [];
    this._firstRowCol0On = false;
    this._monotoneCutLines = [];
    this._monotoneUncutLines = [];
    this._monotoneCutOn = false;
    this._monotoneUncutOn = false;
    this.root.add(group);
    try {
      for (const piece of pieces || []) {
        if (!piece?.texture?.triangleCount || !piece?.body?.triangleCount) {
          throw new Error(`条纹网格不完整 / Incomplete stripe piece ${piece?.name || ""}`);
        }
        const tex = new THREE.Mesh(coloredMeshGeometry(piece.texture), textureMat);
        tex.name = `${piece.name}-texture`;
        this._stripeTextureMeshes.push(tex);
        group.add(tex);
        const body = new THREE.Mesh(plainMeshGeometry(piece.body), bodyMat);
        body.name = `${piece.name}-body`;
        this._stripeBodyMeshes.push(body);
        group.add(body);
        const lines = new THREE.LineSegments(segmentGeometry(piece.isolines), lineMat);
        lines.name = `${piece.name}-isolines`;
        this._stripeLines.push(lines);
        group.add(lines);
        addKindLines(group, this._kindLines, piece);
        addOrderColumns(group, this._orderLines, this._orderSprites, piece);
        addHeightMesh(group, this._heightMeshes, piece);
        addClassifiedColumns(group, this._columnLines, piece);
        const stitchCount = addStripeStitch(group, this._stripeStitchMeshes, piece);
        if (stitchCount > this._stripeStitchCount) this._stripeStitchCount = stitchCount;
        addFirstRowBands(group, this._firstRowLines, piece);
        addFirstRowBands(group, this._firstRowClosedLines, piece, "firstRowBandsClosed", "first-row-bands-closed", 5.5);
        addFirstRowBands(group, this._firstRowCol0Lines, piece, "firstRowBandsCol0", "first-row-bands-col0", 5.5);
        addFirstRowBands(group, this._firstRowCol0Lines, piece, "firstRowBandsCol0Dash", "first-row-bands-col0-dash", 5.8, { dashed: true });
        addMonotoneLayer(group, this._monotoneCutLines, piece, "monotoneCut", MONOTONE_CUT_COLOR, 5);
        addMonotoneLayer(group, this._monotoneUncutLines, piece, "monotoneUncut", MONOTONE_UNCUT_COLOR, 5.5);
        for (const side of ["left", "right"]) {
          const geom = seamLineGeometry(piece.seams?.[side]);
          if (!geom) continue;
          const line = new THREE.LineSegments(geom, new THREE.LineBasicMaterial({
            color: side === "left" ? 0xff2d3a : 0x3ec6ff,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
          }));
          line.name = `${piece.name}-${side}-seam`;
          line.userData.seamSide = side;
          line.renderOrder = 4;
          this._seamMeshes.push(line);
          group.add(line);
        }
        this._applySeamVisibility();
        const bodyCenter = geometryBox(tex).getCenter(new THREE.Vector3());
        for (const marker of piece.turns?.markers || []) {
          const pos = marker.xyz;
          if (!pos || pos.length < 3) continue;
          const at = new THREE.Vector3(pos[0], pos[1], pos[2]);
          if (marker.n?.length === 3) {
            at.add(new THREE.Vector3(marker.n[0], marker.n[1], marker.n[2]).multiplyScalar(2.8));
          } else {
            const outward = at.clone().sub(bodyCenter);
            if (outward.lengthSq() > 1e-8) at.add(outward.normalize().multiplyScalar(2.8));
          }
          const geom = turnGeometry(marker.class);
          const outline = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color: 0x14080c, depthTest: false }));
          outline.scale.setScalar(1.22);
          outline.position.copy(at);
          outline.renderOrder = 6;
          outline.name = `${piece.name}-turn-outline`;
          const dot = new THREE.Mesh(geom, turnMaterial(marker.class));
          dot.position.copy(at);
          dot.renderOrder = 7;
          dot.name = `${piece.name}-turn-${marker.class}`;
          this._turnMeshes.push(outline, dot);
          group.add(outline, dot);
        }
      }
      if (!this._stripeTextureMeshes.length) {
        throw new Error("没有四边界条纹 / No four-boundary stripe pieces");
      }
      if (this._firstRowCol0Lines.length) this._firstRowCol0On = true;
      this._stripeMode = "texture";
      this._applyStripeMode();
      this._syncStitchEdgeResolution();
    } catch (err) {
      this._disposeStripeGroup();
      throw err;
    }
  }

  /**
   * Five precomputed cylinders in one unrotated group. Isolines are WebGL
   * line segments. Cut curves are wider screen-space strokes with height labels.
   */
  setHeightCylinders({ pieces, cuts, seamCenter }) {
    this.clearMeshes();
    const group = new THREE.Group();
    group.name = "height-cylinders";
    group.rotation.set(0, 0, 0);
    group.position.set(0, 0, 0);
    group.scale.set(1, 1, 1);
    this.heightCylinderGroup = group;
    this._hcPieces = [];
    this._hcCuts = [];
    this._hcLineMaterials = [];
    this._hcIsolinesOn = true;
    this._hcCutsOn = true;
    this._hcSeamCenter = seamCenter || null;
    this.root.add(group);
    const isolineMat = new THREE.LineBasicMaterial({
      color: 0x141414,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    try {
      for (const piece of pieces || []) {
        if (!piece?.mesh?.triangleCount) throw new Error(`圆筒网格不完整 / Incomplete cylinder ${piece?.id || ""}`);
        if (!piece?.isolines?.segmentCount) throw new Error(`圆筒等值线不完整 / Incomplete isolines ${piece?.id || ""}`);
        const color = new THREE.Color(piece.color);
        const mesh = new THREE.Mesh(plainMeshGeometry(piece.mesh), new THREE.MeshStandardMaterial({
          color,
          emissive: color.clone().multiplyScalar(0.16),
          roughness: 0.62,
          metalness: 0,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }));
        mesh.name = piece.id;
        mesh.renderOrder = 1;
        const lines = new THREE.LineSegments(segmentGeometry(piece.isolines), isolineMat);
        lines.name = `${piece.id}-isolines`;
        lines.renderOrder = 3;
        group.add(mesh, lines);
        this._hcPieces.push({ id: piece.id, mesh, lines, on: true });
      }
      if (this._hcPieces.length !== 5) throw new Error("高度圆筒应该是 5 块");
      for (const cut of cuts || []) {
        const positions = cut?.segments?.positions;
        if (!positions?.length) throw new Error(`切割曲线不完整 / Incomplete cut ${cut?.label || ""}`);
        const haloGeom = new LineSegmentsGeometry();
        haloGeom.setPositions(positions);
        const coreGeom = new LineSegmentsGeometry();
        coreGeom.setPositions(positions);
        const haloMat = heightCutMaterial(0x14080c, HEIGHT_CUT_HALO_PX);
        const coreMat = heightCutMaterial(cut.color, HEIGHT_CUT_CORE_PX);
        this._hcLineMaterials.push(haloMat, coreMat);
        const halo = new LineSegments2(haloGeom, haloMat);
        halo.name = `${cut.label}-halo`;
        halo.renderOrder = 5;
        const core = new LineSegments2(coreGeom, coreMat);
        core.name = `${cut.label}-core`;
        core.renderOrder = 6;
        const sprite = heightLabelSprite(cut.label, cut.color);
        const at = cut.labelAt;
        if (!at || at.length < 3) throw new Error(`切割曲线没有高度标 / Missing label ${cut?.label || ""}`);
        sprite.position.set(at[0], at[1], at[2]);
        sprite.name = `${cut.label}-label`;
        group.add(halo, core, sprite);
        this._hcCuts.push({ halo, core, sprite });
      }
      if (this._hcCuts.length !== 4) throw new Error("高度切割曲线应该是 4 条");
      this._syncStitchEdgeResolution();
      this._applyHeightCylinders();
    } catch (err) {
      this._disposeHeightCylinders();
      throw err;
    }
  }

  hasHeightCylinders() {
    return (this._hcPieces || []).length > 0;
  }

  heightCylinderPieceVisible(id) {
    const piece = (this._hcPieces || []).find((item) => item.id === id);
    return piece ? piece.on !== false : false;
  }

  setHeightCylinderPieceVisible(id, on) {
    const piece = (this._hcPieces || []).find((item) => item.id === id);
    if (!piece) return;
    piece.on = Boolean(on);
    this._applyHeightCylinders();
  }

  heightCylinderCutsVisible() {
    return this._hcCutsOn !== false && (this._hcCuts || []).length > 0;
  }

  setHeightCylinderCutsVisible(on) {
    if (!(this._hcCuts || []).length) return;
    this._hcCutsOn = Boolean(on);
    this._applyHeightCylinders();
  }

  heightCylinderIsolinesVisible() {
    return this._hcIsolinesOn !== false && (this._hcPieces || []).length > 0;
  }

  setHeightCylinderIsolinesVisible(on) {
    if (!(this._hcPieces || []).length) return;
    this._hcIsolinesOn = Boolean(on);
    this._applyHeightCylinders();
  }

  _applyHeightCylinders() {
    const linesOn = this._hcIsolinesOn !== false;
    for (const piece of this._hcPieces || []) {
      const on = piece.on !== false;
      piece.mesh.visible = on;
      piece.lines.visible = on && linesOn;
    }
    const cutsOn = this._hcCutsOn !== false;
    for (const cut of this._hcCuts || []) {
      cut.halo.visible = cutsOn;
      cut.core.visible = cutsOn;
      cut.sprite.visible = cutsOn;
    }
  }

  /**
   * Same Y-up slit view as the four-boundary stripe sheet. The group itself
   * is not rotated; only the camera moves.
   */
  frameHeightCylinders() {
    const meshes = [];
    for (const piece of this._hcPieces || []) {
      if (piece.mesh) meshes.push(piece.mesh);
    }
    this._frameOpenSeam(meshes, this._hcSeamCenter);
  }

  /**
   * Y-up view from the open seam. The group itself is not rotated; only the
   * camera moves. `seamCenter` is the mean of the level-set start points.
   */
  _frameOpenSeam(meshes, seamCenter) {
    const bodyBox = new THREE.Box3();
    for (const mesh of meshes) {
      if (mesh) bodyBox.expandByObject(mesh);
    }
    if (bodyBox.isEmpty()) {
      this.fitToView();
      return;
    }
    const bodyCenter = bodyBox.getCenter(new THREE.Vector3());
    const seam = Array.isArray(seamCenter)
      ? new THREE.Vector3(seamCenter[0], seamCenter[1], seamCenter[2])
      : bodyCenter.clone();
    const outward = seam.sub(bodyCenter);
    const horizontal = Math.hypot(outward.x, outward.z);
    const officialLift = 1.4 / Math.hypot(2.4, 3.2);
    if (horizontal < 1e-4) outward.set(-1, officialLift, -0.55);
    else {
      outward.x /= horizontal;
      outward.z /= horizontal;
      outward.y = officialLift;
    }
    outward.normalize();
    const sphere = bodyBox.getBoundingSphere(new THREE.Sphere());
    const dist = Math.max(sphere.radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov) / 2), 0.4);
    this.controls.target.copy(sphere.center);
    this.camera.position.copy(sphere.center).add(outward.multiplyScalar(dist * 1.2));
    this.camera.near = Math.max(dist / 200, 0.01);
    this.camera.far = dist * 40;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.ground.position.y = bodyBox.min.y - 0.02;
    const size = bodyBox.getSize(new THREE.Vector3()).length();
    this.ground.scale.setScalar(Math.max(1, size / 8));
  }

  _disposeHeightCylinders() {
    const group = this.heightCylinderGroup;
    this.heightCylinderGroup = null;
    this._hcPieces = [];
    this._hcCuts = [];
    this._hcLineMaterials = [];
    this._hcIsolinesOn = true;
    this._hcCutsOn = true;
    this._hcSeamCenter = null;
    if (!group) return;
    this.root.remove(group);
    const materials = new Set();
    group.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) materials.add(child.material);
    });
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  }

  /**
   * Five bucket meshes, the chains that cross their cuts, and the four cut
   * curves. Column index 0 is drawn as a column. The left seam stays the
   * first vertex of each level set, which is only the cut stroke.
   */
  setCrossBucketColumns({ pieces, cuts, seamCenter, smoothed, original }) {
    this.clearMeshes();
    const group = new THREE.Group();
    group.name = "cross-bucket-columns";
    group.rotation.set(0, 0, 0);
    group.position.set(0, 0, 0);
    group.scale.set(1, 1, 1);
    this.crossBucketGroup = group;
    this._cbPieces = [];
    this._cbCuts = [];
    this._cbLines = [];
    this._cbLineMaterials = [];
    this._cbSeamCenter = seamCenter || null;
    this._cbMode = "smoothed";
    this._cbLinkedOn = true;
    this._cbSingleOn = true;
    this._cbCutsOn = true;
    this._cbMeshOn = true;
    this.root.add(group);
    try {
      for (const piece of pieces || []) {
        if (!piece?.mesh?.triangleCount) throw new Error(`圆筒网格不完整 / Incomplete cylinder ${piece?.id || ""}`);
        const color = new THREE.Color(piece.color);
        const mesh = new THREE.Mesh(plainMeshGeometry(piece.mesh), new THREE.MeshStandardMaterial({
          color,
          emissive: color.clone().multiplyScalar(0.16),
          roughness: 0.62,
          metalness: 0,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }));
        mesh.name = piece.id;
        mesh.renderOrder = 1;
        group.add(mesh);
        this._cbPieces.push({ id: piece.id, mesh });
      }
      if (this._cbPieces.length !== 5) throw new Error("跨桶预览应该是 5 块");
      const addPack = (pack, mode) => {
        for (const layer of pack?.linked || []) {
          this._cbLines.push(addCrossBucketLine(group, this._cbLineMaterials, layer, mode, true));
        }
        for (const layer of pack?.single || []) {
          this._cbLines.push(addCrossBucketLine(group, this._cbLineMaterials, layer, mode, false));
        }
      };
      addPack(smoothed, "smoothed");
      addPack(original, "original");
      if (!this._cbLines.some((line) => line.userData.linked) || !this._cbLines.some((line) => !line.userData.linked)) {
        throw new Error("跨桶链和未配对单桶柱都要画出来");
      }
      for (const cut of cuts || []) {
        const positions = cut?.segments?.positions;
        if (!positions?.length) throw new Error(`切割曲线不完整 / Incomplete cut ${cut?.label || ""}`);
        const haloGeom = new LineSegmentsGeometry();
        haloGeom.setPositions(positions);
        const coreGeom = new LineSegmentsGeometry();
        coreGeom.setPositions(positions);
        const haloMat = crossBucketCutMaterial(0x14080c, HEIGHT_CUT_HALO_PX);
        const coreMat = crossBucketCutMaterial(cut.color, HEIGHT_CUT_CORE_PX);
        this._cbLineMaterials.push(haloMat, coreMat);
        const halo = new LineSegments2(haloGeom, haloMat);
        halo.name = `${cut.label}-halo`;
        halo.renderOrder = 6;
        const core = new LineSegments2(coreGeom, coreMat);
        core.name = `${cut.label}-core`;
        core.renderOrder = 7;
        const sprite = heightLabelSprite(cut.label, cut.color);
        const at = cut.labelAt;
        if (!at || at.length < 3) throw new Error(`切割曲线没有高度标 / Missing label ${cut?.label || ""}`);
        sprite.position.set(at[0], at[1], at[2]);
        sprite.name = `${cut.label}-label`;
        group.add(halo, core, sprite);
        this._cbCuts.push({ halo, core, sprite });
      }
      if (this._cbCuts.length !== 4) throw new Error("切割曲线应该是 4 条");
      this._syncStitchEdgeResolution();
      this._applyCrossBucket();
    } catch (err) {
      this._disposeCrossBucketColumns();
      throw err;
    }
  }

  hasCrossBucketColumns() {
    return (this._cbPieces || []).length > 0;
  }

  crossBucketMode() {
    return this._cbMode === "original" ? "original" : "smoothed";
  }

  setCrossBucketMode(mode) {
    if (mode !== "smoothed" && mode !== "original") return;
    if (!this.hasCrossBucketColumns()) return;
    this._cbMode = mode;
    this._applyCrossBucket();
  }

  crossBucketLinkedVisible() {
    return this._cbLinkedOn !== false && this.hasCrossBucketColumns();
  }

  setCrossBucketLinkedVisible(on) {
    if (!this.hasCrossBucketColumns()) return;
    this._cbLinkedOn = Boolean(on);
    this._applyCrossBucket();
  }

  crossBucketSingleVisible() {
    return this._cbSingleOn !== false && this.hasCrossBucketColumns();
  }

  setCrossBucketSingleVisible(on) {
    if (!this.hasCrossBucketColumns()) return;
    this._cbSingleOn = Boolean(on);
    this._applyCrossBucket();
  }

  crossBucketCutsVisible() {
    return this._cbCutsOn !== false && (this._cbCuts || []).length > 0;
  }

  setCrossBucketCutsVisible(on) {
    if (!(this._cbCuts || []).length) return;
    this._cbCutsOn = Boolean(on);
    this._applyCrossBucket();
  }

  crossBucketMeshVisible() {
    return this._cbMeshOn !== false && this.hasCrossBucketColumns();
  }

  setCrossBucketMeshVisible(on) {
    if (!this.hasCrossBucketColumns()) return;
    this._cbMeshOn = Boolean(on);
    this._applyCrossBucket();
  }

  _applyCrossBucket() {
    const meshOn = this._cbMeshOn !== false;
    for (const piece of this._cbPieces || []) piece.mesh.visible = meshOn;
    const mode = this.crossBucketMode();
    const linkedOn = this._cbLinkedOn !== false;
    const singleOn = this._cbSingleOn !== false;
    for (const line of this._cbLines || []) {
      const kindOn = line.userData.linked ? linkedOn : singleOn;
      line.visible = line.userData.mode === mode && kindOn;
    }
    const cutsOn = this._cbCutsOn !== false;
    for (const cut of this._cbCuts || []) {
      cut.halo.visible = cutsOn;
      cut.core.visible = cutsOn;
      cut.sprite.visible = cutsOn;
    }
  }

  frameCrossBucketColumns() {
    const meshes = [];
    for (const piece of this._cbPieces || []) {
      if (piece.mesh) meshes.push(piece.mesh);
    }
    this._frameOpenSeam(meshes, this._cbSeamCenter);
  }

  _disposeCrossBucketColumns() {
    const group = this.crossBucketGroup;
    this.crossBucketGroup = null;
    this._cbPieces = [];
    this._cbCuts = [];
    this._cbLines = [];
    this._cbLineMaterials = [];
    this._cbSeamCenter = null;
    this._cbMode = "smoothed";
    this._cbLinkedOn = true;
    this._cbSingleOn = true;
    this._cbCutsOn = true;
    this._cbMeshOn = true;
    if (!group) return;
    this.root.remove(group);
    const materials = new Set();
    group.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) materials.add(child.material);
    });
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  }

  /**
   * Kept columns after finishing joins, endpoint retreat, and the closeness
   * check, drawn on the same five bucket meshes. Removed columns are dashed.
   */
  setColumnFinish({ pieces, cuts, seamCenter, kept, removed }) {
    this.clearMeshes();
    const group = new THREE.Group();
    group.name = "column-finish";
    group.rotation.set(0, 0, 0);
    group.position.set(0, 0, 0);
    group.scale.set(1, 1, 1);
    this.columnFinishGroup = group;
    this._cfPieces = [];
    this._cfCuts = [];
    this._cfLines = [];
    this._cfLineMaterials = [];
    this._cfSeamCenter = seamCenter || null;
    this._cfKeptOn = true;
    this._cfRemovedOn = true;
    this._cfCutsOn = true;
    this._cfMeshOn = true;
    this.root.add(group);
    try {
      for (const piece of pieces || []) {
        if (!piece?.mesh?.triangleCount) throw new Error(`圆筒网格不完整 / Incomplete cylinder ${piece?.id || ""}`);
        const color = new THREE.Color(piece.color);
        const mesh = new THREE.Mesh(plainMeshGeometry(piece.mesh), new THREE.MeshStandardMaterial({
          color,
          emissive: color.clone().multiplyScalar(0.16),
          roughness: 0.62,
          metalness: 0,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }));
        mesh.name = piece.id;
        mesh.renderOrder = 1;
        group.add(mesh);
        this._cfPieces.push({ id: piece.id, mesh });
      }
      if (this._cfPieces.length !== 5) throw new Error("收尾预览应该是 5 块");
      const addLayers = (layers, removedLayer) => {
        for (const layer of layers || []) {
          const positions = layer?.positions;
          if (!positions?.length) throw new Error(`柱没有线段 / Empty finished column ${layer?.chainId}`);
          const geom = new LineSegmentsGeometry();
          geom.setPositions(positions);
          const material = new LineMaterial({
            color: layer.color,
            linewidth: COLUMN_FINISH_LINE_PX,
            worldUnits: false,
            toneMapped: false,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4,
            polygonOffsetUnits: -4,
            dashed: Boolean(layer.dashed),
            dashSize: COLUMN_FINISH_REMOVED_DASH,
            gapSize: COLUMN_FINISH_REMOVED_GAP,
          });
          this._cfLineMaterials.push(clipBiasLineMaterial(material, CROSS_BUCKET_DEPTH_BIAS));
          const line = new LineSegments2(geom, material);
          if (layer.dashed) line.computeLineDistances();
          line.name = `${removedLayer ? "removed" : "kept"}-${layer.chainId}`;
          line.renderOrder = removedLayer ? 5 : 4;
          line.userData.removed = removedLayer;
          group.add(line);
          this._cfLines.push(line);
        }
      };
      addLayers(kept, false);
      addLayers(removed, true);
      if (!this._cfLines.some((line) => !line.userData.removed)) throw new Error("收尾预览没有保留的柱");
      for (const cut of cuts || []) {
        const positions = cut?.segments?.positions;
        if (!positions?.length) throw new Error(`切割曲线不完整 / Incomplete cut ${cut?.label || ""}`);
        const haloGeom = new LineSegmentsGeometry();
        haloGeom.setPositions(positions);
        const coreGeom = new LineSegmentsGeometry();
        coreGeom.setPositions(positions);
        const haloMat = crossBucketCutMaterial(0x14080c, HEIGHT_CUT_HALO_PX);
        const coreMat = crossBucketCutMaterial(cut.color, HEIGHT_CUT_CORE_PX);
        this._cfLineMaterials.push(haloMat, coreMat);
        const halo = new LineSegments2(haloGeom, haloMat);
        halo.name = `${cut.label}-halo`;
        halo.renderOrder = 6;
        const core = new LineSegments2(coreGeom, coreMat);
        core.name = `${cut.label}-core`;
        core.renderOrder = 7;
        const sprite = heightLabelSprite(cut.label, cut.color);
        const at = cut.labelAt;
        if (!at || at.length < 3) throw new Error(`切割曲线没有高度标 / Missing label ${cut?.label || ""}`);
        sprite.position.set(at[0], at[1], at[2]);
        sprite.name = `${cut.label}-label`;
        group.add(halo, core, sprite);
        this._cfCuts.push({ halo, core, sprite });
      }
      if (this._cfCuts.length !== 4) throw new Error("切割曲线应该是 4 条");
      this._syncStitchEdgeResolution();
      this._applyColumnFinish();
    } catch (err) {
      this._disposeColumnFinish();
      throw err;
    }
  }

  hasColumnFinish() {
    return (this._cfPieces || []).length > 0;
  }

  columnFinishKeptVisible() {
    return this._cfKeptOn !== false && this.hasColumnFinish();
  }

  setColumnFinishKeptVisible(on) {
    if (!this.hasColumnFinish()) return;
    this._cfKeptOn = Boolean(on);
    this._applyColumnFinish();
  }

  columnFinishRemovedVisible() {
    return this._cfRemovedOn !== false && this.hasColumnFinish();
  }

  setColumnFinishRemovedVisible(on) {
    if (!this.hasColumnFinish()) return;
    this._cfRemovedOn = Boolean(on);
    this._applyColumnFinish();
  }

  columnFinishCutsVisible() {
    return this._cfCutsOn !== false && (this._cfCuts || []).length > 0;
  }

  setColumnFinishCutsVisible(on) {
    if (!(this._cfCuts || []).length) return;
    this._cfCutsOn = Boolean(on);
    this._applyColumnFinish();
  }

  columnFinishMeshVisible() {
    return this._cfMeshOn !== false && this.hasColumnFinish();
  }

  setColumnFinishMeshVisible(on) {
    if (!this.hasColumnFinish()) return;
    this._cfMeshOn = Boolean(on);
    this._applyColumnFinish();
  }

  _applyColumnFinish() {
    const meshOn = this._cfMeshOn !== false;
    for (const piece of this._cfPieces || []) piece.mesh.visible = meshOn;
    const keptOn = this._cfKeptOn !== false;
    const removedOn = this._cfRemovedOn !== false;
    for (const line of this._cfLines || []) {
      line.visible = line.userData.removed ? removedOn : keptOn;
    }
    const cutsOn = this._cfCutsOn !== false;
    for (const cut of this._cfCuts || []) {
      cut.halo.visible = cutsOn;
      cut.core.visible = cutsOn;
      cut.sprite.visible = cutsOn;
    }
  }

  frameColumnFinish() {
    const meshes = [];
    for (const piece of this._cfPieces || []) {
      if (piece.mesh) meshes.push(piece.mesh);
    }
    this._frameOpenSeam(meshes, this._cfSeamCenter);
  }

  _disposeColumnFinish() {
    const group = this.columnFinishGroup;
    this.columnFinishGroup = null;
    this._cfPieces = [];
    this._cfCuts = [];
    this._cfLines = [];
    this._cfLineMaterials = [];
    this._cfSeamCenter = null;
    this._cfKeptOn = true;
    this._cfRemovedOn = true;
    this._cfCutsOn = true;
    this._cfMeshOn = true;
    if (!group) return;
    this.root.remove(group);
    const materials = new Set();
    group.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) materials.add(child.material);
    });
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  }

  frameCutSeams() {
    const seams = (this._seamMeshes || []).filter((mesh) => !mesh.name?.includes("halo"));
    const focusList = seams.length ? seams : this._seamMeshes || [];
    const focus = focusList[0];
    const body = this._stripeTextureMeshes?.[0] || this._stripeBodyMeshes?.[0];
    if (!focus || !body) {
      this.fitToView();
      return;
    }
    const bodyBox = new THREE.Box3().setFromObject(body);
    const seamBox = new THREE.Box3();
    for (const mesh of focusList) seamBox.expandByObject(mesh);
    if (bodyBox.isEmpty() || seamBox.isEmpty()) {
      this.fitToView();
      return;
    }
    const bodyCenter = bodyBox.getCenter(new THREE.Vector3());
    const seamCenter = seamBox.getCenter(new THREE.Vector3());
    const outward = seamCenter.clone().sub(bodyCenter);
    // Official Bunny stays Y-up (camera.up is +Y, no mesh rotation). Face the
    // slit from the side. Turn markers sit on the crown, so using them as the
    // look target would put the camera overhead.
    const horizontal = Math.hypot(outward.x, outward.z);
    const officialLift = 1.4 / Math.hypot(2.4, 3.2);
    if (horizontal < 1e-4) outward.set(-1, officialLift, -0.55);
    else {
      outward.x /= horizontal;
      outward.z /= horizontal;
      outward.y = officialLift;
    }
    outward.normalize();
    const sphere = bodyBox.getBoundingSphere(new THREE.Sphere());
    const dist = Math.max(sphere.radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov) / 2), 0.4);
    this.controls.target.copy(sphere.center);
    this.camera.position.copy(sphere.center).add(outward.multiplyScalar(dist * 1.2));
    this.camera.near = Math.max(dist / 200, 0.01);
    this.camera.far = dist * 40;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.ground.position.y = bodyBox.min.y - 0.02;
    const size = bodyBox.getSize(new THREE.Vector3()).length();
    this.ground.scale.setScalar(Math.max(1, size / 8));
  }

  setStripeMode(mode) {
    if (!this.stripeGroup) return;
    if (mode === "columns" && this._columnLines.length) this._stripeMode = "columns";
    else if (mode === "isolines") this._stripeMode = "isolines";
    else this._stripeMode = "texture";
    this._applyStripeMode();
  }

  _applyStripeMode() {
    const height = this._heightOn && this._heightMeshes.length > 0;
    const base = this._baseMeshOn !== false;
    const hasKinds = this._kindLines.length > 0;
    const columns = this._stripeMode === "columns" && !height;
    const texture = this._stripeMode === "texture" && !height;
    const showKinds = hasKinds && (this._stripeMode === "isolines" || height);
    const perColumn = this._orderLines.length > 0;
    const grown = (index) => this._orderLimit == null || (Number.isInteger(index) && index <= this._orderLimit);
    for (const mesh of this._stripeTextureMeshes) mesh.visible = texture && base;
    for (const mesh of this._stripeBodyMeshes) mesh.visible = base && !texture && !height;
    for (const mesh of this._heightMeshes) mesh.visible = height;
    for (const line of this._stripeLines) line.visible = this._stripeMode === "isolines" && !showKinds;
    for (const line of this._kindLines) line.visible = showKinds && !perColumn;
    for (const line of this._orderLines) {
      const index = line.userData.index;
      line.material.color.setHex(this._orderOn ? line.userData.orderColor : line.userData.typeColor);
      line.visible = showKinds && grown(index);
    }
    for (const sprite of this._orderSprites) {
      sprite.visible = showKinds && this._orderOn === true && grown(sprite.userData.index);
    }
    for (const line of this._columnLines) line.visible = columns;
    this._applyStripeStitch();
    this._applyFirstRowBands();
    this._applyMonotoneLayers();
  }

  hasStripeStitch() {
    return (this._stripeStitchMeshes || []).length > 0;
  }

  stripeStitchVisible() {
    return this._stripeStitchOn === true;
  }

  setStripeStitchVisible(on) {
    this._stripeStitchOn = Boolean(on);
    this._applyStripeStitch();
  }

  stripeStitchCount() {
    return this._stripeStitchCount || 0;
  }

  /**
   * Show stitches [start, end) in KnittingStitches generation order.
   * Faces use a vertex draw range. LineSegments2 always draws instances from 0,
   * so the same span's segments are copied to the front of the edge buffer.
   * The gray #8c8c8c 2px material is left alone.
   */
  setStripeStitchRange(start, end) {
    for (const mesh of this._stripeStitchMeshes || []) {
      const triOffsets = mesh.userData.triOffsets;
      const edgeOffsets = mesh.userData.edgeOffsets;
      if (!triOffsets || !edgeOffsets) continue;
      const span = stitchDrawSpan(triOffsets, edgeOffsets, start, end);
      if (mesh.userData.stripeStitch === "faces") {
        mesh.geometry.setDrawRange(span.vertexStart, span.vertexCount);
      } else if (mesh.userData.stripeStitch === "edges") {
        applyStitchEdgeSpan(mesh, span);
      }
    }
  }

  _applyStripeStitch() {
    const on = this._stripeStitchOn === true;
    for (const mesh of this._stripeStitchMeshes || []) mesh.visible = on;
  }

  hasFirstRowBands() {
    return (this._firstRowLines || []).length > 0;
  }

  firstRowBandsVisible() {
    return this._firstRowOn === true;
  }

  setFirstRowBandsVisible(on) {
    this._firstRowOn = Boolean(on);
    this._applyFirstRowBands();
  }

  _applyFirstRowBands() {
    const on = this._firstRowOn === true;
    for (const line of this._firstRowLines || []) line.visible = on;
    const closed = this._firstRowClosedOn === true;
    for (const line of this._firstRowClosedLines || []) line.visible = closed;
    const col0 = this._firstRowCol0On === true;
    for (const line of this._firstRowCol0Lines || []) line.visible = col0;
  }

  hasFirstRowBandsClosed() {
    return (this._firstRowClosedLines || []).length > 0;
  }

  firstRowBandsClosedVisible() {
    return this._firstRowClosedOn === true;
  }

  setFirstRowBandsClosedVisible(on) {
    this._firstRowClosedOn = Boolean(on);
    this._applyFirstRowBands();
  }

  hasFirstRowBandsCol0() {
    return (this._firstRowCol0Lines || []).length > 0;
  }

  firstRowBandsCol0Visible() {
    return this._firstRowCol0On === true;
  }

  setFirstRowBandsCol0Visible(on) {
    this._firstRowCol0On = Boolean(on);
    this._applyFirstRowBands();
  }

  hasMonotoneCut() {
    return (this._monotoneCutLines || []).length > 0;
  }

  monotoneCutVisible() {
    return this._monotoneCutOn === true;
  }

  setMonotoneCutVisible(on) {
    this._monotoneCutOn = Boolean(on);
    this._applyMonotoneLayers();
  }

  hasMonotoneUncut() {
    return (this._monotoneUncutLines || []).length > 0;
  }

  monotoneUncutVisible() {
    return this._monotoneUncutOn === true;
  }

  setMonotoneUncutVisible(on) {
    this._monotoneUncutOn = Boolean(on);
    this._applyMonotoneLayers();
  }

  _applyMonotoneLayers() {
    const cut = this._monotoneCutOn === true;
    const uncut = this._monotoneUncutOn === true;
    for (const line of this._monotoneCutLines || []) line.visible = cut;
    for (const line of this._monotoneUncutLines || []) line.visible = uncut;
  }

  _disposeStripeGroup() {
    const group = this.stripeGroup;
    if (!group) return;
    this.root.remove(group);
    const materials = new Set();
    group.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) materials.add(child.material);
    });
    for (const material of materials) material.dispose();
    this.stripeGroup = null;
    this._stripeMode = "texture";
    this._stripeTextureMeshes = [];
    this._stripeBodyMeshes = [];
    this._stripeLines = [];
    this._kindLines = [];
    this._heightMeshes = [];
    this._heightOn = false;
    this._baseMeshOn = true;
    this._orderOn = false;
    this._orderLimit = null;
    this._seamSide = { left: true, right: true };
    this._orderLines = [];
    this._orderSprites = [];
    this._columnLines = [];
    this._seamMeshes = [];
    this._turnMeshes = [];
    this._turnMarkersVisible = true;
    this._stripeStitchMeshes = [];
    this._stripeStitchOn = false;
    this._stripeStitchCount = 0;
    this._firstRowLines = [];
    this._firstRowOn = false;
    this._firstRowClosedLines = [];
    this._firstRowClosedOn = false;
    this._firstRowCol0Lines = [];
    this._firstRowCol0On = false;
    this._monotoneCutLines = [];
    this._monotoneUncutLines = [];
    this._monotoneCutOn = false;
    this._monotoneUncutOn = false;
  }

  /**
   * Ordered columns after the finish pipeline. Column 0 is the left seam
   * polyline and is a column, role "column". The red seam is role "seam".
   * Hiding the seam does not hide column 0.
   */
  setFinishedColumnOrder({ pieces, pieceCount, seamCenter, columns, seams, trimmed, stitch, firstRows, firstRowDash, samples, firstRowRecords, circleOffsets, pathStitches, extraIsolines, turns, allowMissingColumns }) {
    this.clearMeshes();
    const group = new THREE.Group();
    group.name = "finished-column-order";
    group.rotation.set(0, 0, 0);
    group.position.set(0, 0, 0);
    group.scale.set(1, 1, 1);
    this.finishedOrderGroup = group;
    this._foPieces = [];
    this._foLines = [];
    this._foSprites = [];
    this._foLineMaterials = [];
    this._foStitchMeshes = [];
    this._foCircleOffsets = Array.isArray(circleOffsets) && circleOffsets.length >= 2
      ? circleOffsets.map((value) => Number(value) || 0)
      : null;
    this._foCircleRange = null;
    this._foPathStitches = Array.isArray(pathStitches) ? pathStitches : null;
    this._foPathRange = null;
    this._foPathHandle = "end";
    this._foPathCurrent = null;
    this._foPathCueKey = "";
    this._foPathSprites = [];
    this._foPathLeftDots = null;
    this._foPathRightDots = null;
    this._foTintBackup = null;
    this._foSampleByColumn = null;
    this._foRowLines = [];
    this._foSampleDots = [];
    this._foRowsOn = true;
    this._foIsolines = [];
    this._foIsolinesOn = false;
    this._foIsolineMaterial = null;
    this._foTurns = null;
    this._foSeamCenter = seamCenter || null;
    this._foMeshOn = true;
    this._foColumnsOn = true;
    this._foLabelsOn = true;
    this._foLeftOn = true;
    this._foRightOn = true;
    this._foTrimOn = true;
    this._foStitchOn = false;
    this._foLimit = null;
    this.root.add(group);
    try {
      for (const piece of pieces || []) {
        if (!piece?.mesh?.triangleCount) throw new Error(`圆筒网格不完整 / Incomplete cylinder ${piece?.id || ""}`);
        const color = new THREE.Color(piece.color);
        const mesh = new THREE.Mesh(plainMeshGeometry(piece.mesh), new THREE.MeshStandardMaterial({
          color,
          emissive: color.clone().multiplyScalar(0.16),
          roughness: 0.62,
          metalness: 0,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        }));
        mesh.name = piece.id;
        mesh.renderOrder = 1;
        group.add(mesh);
        this._foPieces.push({ id: piece.id, mesh });
        if (piece.isolines?.positions?.length) {
          if (!this._foIsolineMaterial) {
            this._foIsolineMaterial = new THREE.LineBasicMaterial({
              color: 0x141414,
              polygonOffset: true,
              polygonOffsetFactor: -3,
              polygonOffsetUnits: -3,
            });
          }
          const iso = new THREE.LineSegments(segmentGeometry(piece.isolines), this._foIsolineMaterial);
          iso.name = `${piece.id}-isolines`;
          iso.userData.role = "isoline";
          iso.renderOrder = 10;
          iso.visible = false;
          group.add(iso);
          this._foIsolines.push(iso);
        }
      }
      if (extraIsolines?.positions?.length) {
        if (!this._foIsolineMaterial) {
          this._foIsolineMaterial = new THREE.LineBasicMaterial({
            color: 0x141414,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
          });
        }
        const iso = new THREE.LineSegments(segmentGeometry(extraIsolines), this._foIsolineMaterial);
        iso.name = "stripe-isolines";
        iso.userData.role = "isoline";
        iso.renderOrder = 10;
        iso.visible = false;
        group.add(iso);
        this._foIsolines.push(iso);
      }
      if (Array.isArray(turns) && turns.length) {
        const coords = [];
        for (const marker of turns) {
          const point = marker?.xyz;
          if (!Array.isArray(point) || point.length < 3) continue;
          coords.push(point[0], point[1], point[2]);
        }
        if (coords.length) {
          const geom = new THREE.BufferGeometry();
          geom.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
          const dots = new THREE.Points(geom, new THREE.PointsMaterial({
            color: 0xffe14a,
            size: 9,
            sizeAttenuation: false,
            depthTest: false,
            depthWrite: false,
          }));
          dots.name = "stripe-turns";
          dots.userData.role = "turn";
          dots.renderOrder = 15;
          dots.visible = false;
          group.add(dots);
          this._foTurns = dots;
        }
      }
      const expectedPieces = Number.isInteger(pieceCount) ? pieceCount : 5;
      if (this._foPieces.length !== expectedPieces) {
        throw new Error(expectedPieces === 5 ? "排序预览应该是 5 块" : `排序预览应该是 ${expectedPieces} 块`);
      }
      const addStroke = (layer) => {
        const positions = layer?.positions;
        if (!positions?.length) throw new Error("排序预览有一条空线");
        const geom = new LineSegmentsGeometry();
        geom.setPositions(positions);
        const trimmed = layer.role === "trimmed";
        const material = new LineMaterial({
          color: layer.color,
          linewidth: COLUMN_ORDER_LINE_PX,
          worldUnits: false,
          toneMapped: false,
          depthTest: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
          dashed: trimmed,
          dashSize: TRIMMED_DASH,
          gapSize: TRIMMED_GAP,
        });
        // The seam lies on column 0. A larger clip bias keeps the red seam in
        // front of that column without moving either polyline.
        const bias = layer.role === "seam" ? 0.0018 : CROSS_BUCKET_DEPTH_BIAS;
        this._foLineMaterials.push(clipBiasLineMaterial(material, bias));
        const line = new LineSegments2(geom, material);
        if (trimmed) line.computeLineDistances();
        line.name = layer.role === "seam" ? `seam-${layer.seamSide}` : layer.role === "trimmed" ? `trimmed-${layer.index}` : `column-${layer.index}`;
        // Left and right seams coincide. Draw the left seam last so its red
        // stroke is the one in front; the right seam stays its own toggle.
        const seamOrder = layer.seamSide === "left" ? 9 : 8;
        line.renderOrder = layer.role === "seam" ? seamOrder : trimmed ? 5 : 4;
        line.userData.role = layer.role;
        if (layer.role === "column") {
          line.userData.index = layer.index;
          if (layer.seamSide) throw new Error("柱线不能带切缝开关");
        } else if (layer.role === "seam") {
          line.userData.seamSide = layer.seamSide;
        } else if (layer.role !== "trimmed") {
          throw new Error("柱排序里有不认识的线");
        }
        group.add(line);
        this._foLines.push(line);
        return line;
      };
      let columnCount = 0;
      for (const layer of columns || []) {
        if (layer.role !== "column") throw new Error("排序柱的角色不对");
        addStroke(layer);
        columnCount += 1;
        const positions = layer.positions;
        const segments = positions.length / 6;
        const mid = Math.floor((segments - 1) / 2) * 6;
        const sprite = indexSprite(layer.index);
        sprite.userData.index = layer.index;
        sprite.userData.role = "column";
        sprite.renderOrder = 12;
        sprite.position.set(positions[mid], positions[mid + 1], positions[mid + 2]);
        sprite.name = `index-${layer.index}`;
        group.add(sprite);
        this._foSprites.push(sprite);
      }
      if (!allowMissingColumns && (!columnCount || this._foLines[0]?.userData.index !== 0)) throw new Error("排序预览没有第 0 条");
      for (const layer of seams || []) {
        if (layer.role !== "seam" || layer.hidesColumn0) throw new Error("切缝叠线不能藏第 0 条");
        addStroke(layer);
      }
      if (!this._foLines.some((line) => line.userData.role === "seam" && line.userData.seamSide === "left")) {
        throw new Error("排序预览没有单独的左缝");
      }
      for (const layer of trimmed || []) {
        if (layer.role !== "trimmed" || layer.hidesColumn0) throw new Error("剪掉的部分不能藏第 0 条");
        addStroke(layer);
      }
      if (stitch?.positions?.length) {
        if (!Array.isArray(pathStitches) || pathStitches.length !== stitch.faceCount) {
          throw new Error("path 和针目面数不一致");
        }
        const faces = addStripeStitch(group, this._foStitchMeshes, { name: "finished-order", stitch });
        if (!faces) throw new Error("排序预览没有针目面");
        for (const mesh of this._foStitchMeshes) {
          if (mesh.material?.isLineMaterial) this._foLineMaterials.push(mesh.material);
        }
        const offsets = this._foCircleOffsets;
        if (offsets && offsets.length >= 2) {
          const circles = offsets.length - 1;
          const end = Math.min(2, circles);
          this.setFinishedOrderStitchCircleRange(0, Math.max(1, end));
        }
      }
      if (firstRows?.positions?.length) {
        addFirstRowBands(group, this._foRowLines, { name: "finished-order", firstRowBands: firstRows });
      }
      if (firstRowDash?.positions?.length) {
        addFirstRowBands(group, this._foRowLines, { name: "finished-order", firstRowBands: firstRowDash }, "firstRowBands", "first-row-bands-dash", 6, { dashed: true });
      }
      if (!this._foRowLines.length && !allowMissingColumns) throw new Error("排序预览没有行带");
      for (const line of this._foRowLines) {
        line.userData.role = "first-row";
        if (line.material?.isLineMaterial) this._foLineMaterials.push(line.material);
      }
      if (allowMissingColumns && !columnCount) {
        this._syncStitchEdgeResolution();
        this._applyFinishedColumnOrder();
        return;
      }
      const sampleColumns = recordsByColumn(samples, columnCount, "重采样点");
      this._foSampleByColumn = sampleColumns;
      const rowRecords = recordsByColumn(firstRowRecords, columnCount, "first_row");
      const dotMaterial = new THREE.PointsMaterial({
        map: resampledDotTexture(),
        color: 0xffffff,
        size: RESAMPLED_DOT_PX,
        sizeAttenuation: false,
        transparent: true,
        alphaTest: 0.45,
        depthTest: false,
        depthWrite: false,
      });
      for (let index = 0; index < columnCount; index += 1) {
        const marks = rowBandMarks(rowRecords.get(index).samples, sampleColumns.get(index).points);
        const coords = [];
        for (const dot of marks.dots) coords.push(dot.point[0], dot.point[1], dot.point[2]);
        if (coords.length < 3) throw new Error("重采样点不完整");
        const geom = new THREE.BufferGeometry();
        geom.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
        const dots = new THREE.Points(geom, dotMaterial);
        dots.userData.role = "resampled-sample";
        dots.userData.index = index;
        dots.renderOrder = 16;
        dots.name = `samples-${index}`;
        group.add(dots);
        this._foSampleDots.push(dots);
      }
      this._syncStitchEdgeResolution();
      this._applyFinishedColumnOrder();
    } catch (err) {
      this._disposeFinishedColumnOrder();
      throw err;
    }
  }

  hasFinishedColumnOrder() {
    return (this._foPieces || []).length > 0;
  }

  finishedOrderColumnCount() {
    return (this._foSprites || []).length;
  }

  setFinishedColumnOrderLimit(limit) {
    this._foLimit = Number.isInteger(limit) ? limit : null;
    this._applyFinishedColumnOrder();
  }

  finishedOrderMeshVisible() {
    return this._foMeshOn !== false && this.hasFinishedColumnOrder();
  }

  setFinishedOrderMeshVisible(on) {
    if (!this.hasFinishedColumnOrder()) return;
    this._foMeshOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  finishedOrderColumnsVisible() {
    return this._foColumnsOn !== false && this.hasFinishedColumnOrder();
  }

  setFinishedOrderColumnsVisible(on) {
    if (!this.hasFinishedColumnOrder()) return;
    this._foColumnsOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  finishedOrderLabelsVisible() {
    return this._foLabelsOn !== false && this.hasFinishedColumnOrder();
  }

  setFinishedOrderLabelsVisible(on) {
    if (!this.hasFinishedColumnOrder()) return;
    this._foLabelsOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  finishedOrderSeamVisible(side) {
    if (side === "right") return this._foRightOn !== false && this.hasFinishedColumnOrder();
    return this._foLeftOn !== false && this.hasFinishedColumnOrder();
  }

  finishedOrderTrimVisible() {
    return this._foTrimOn !== false && this.hasFinishedColumnOrder();
  }

  setFinishedOrderTrimVisible(on) {
    if (!this.hasFinishedColumnOrder()) return;
    this._foTrimOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  frameWorldPoint(point, distance = 18) {
    const target = new THREE.Vector3(point[0], point[1], point[2]);
    const outward = target.clone();
    if (outward.lengthSq() < 1e-6) outward.set(-1, 0.2, -1);
    outward.y *= 0.15;
    outward.normalize();
    this.controls.target.copy(target);
    this.camera.position.copy(target).add(outward.multiplyScalar(distance));
    this.camera.near = Math.max(distance / 200, 0.02);
    this.camera.far = distance * 40;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  setFinishedOrderSeamVisible(side, on) {
    if (!this.hasFinishedColumnOrder()) return;
    if (side === "left") this._foLeftOn = Boolean(on);
    else if (side === "right") this._foRightOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  finishedOrderRowsVisible() {
    return this._foRowsOn !== false && (this._foRowLines || []).length > 0;
  }

  setFinishedOrderRowsVisible(on) {
    if (!(this._foRowLines || []).length) return;
    this._foRowsOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  finishedOrderStitchCircleCount() {
    const offsets = this._foCircleOffsets;
    return offsets && offsets.length >= 2 ? offsets.length - 1 : 0;
  }

  finishedOrderStitchCircleRange() {
    const n = this.finishedOrderStitchCircleCount();
    if (!n) return [0, 0];
    if (Array.isArray(this._foCircleRange) && this._foCircleRange.length === 2) {
      return [this._foCircleRange[0], this._foCircleRange[1]];
    }
    return [0, Math.min(2, n)];
  }

  setFinishedOrderStitchCircleRange(start, end) {
    const offsets = this._foCircleOffsets;
    if (!offsets || offsets.length < 2) return;
    const n = offsets.length - 1;
    const s = Math.max(0, Math.min(n, Number(start) || 0));
    let e = Math.max(0, Math.min(n, Number(end) || 0));
    if (e < s) e = s;
    if (e === s && s < n) e = s + 1;
    this._foCircleRange = [s, e];
    this._applyFinishedOrderStitchSpan();
  }

  finishedOrderStitchPathCount() {
    return this._finishedOrderStitchCount();
  }

  /**
   * Half-open path indices. The full interval leaves the circle slider in
   * charge. Any narrower interval draws those path stitches' OBJ faces.
   */
  setFinishedOrderStitchPathRange(start, end, handle) {
    const n = this._finishedOrderStitchCount();
    if (!n) return;
    const [s, e] = normalizeHalfOpenSlider([start, end], n);
    this._foPathRange = [s, e];
    if (handle === "start" || handle === "end") this._foPathHandle = handle;
    this._applyFinishedOrderStitchSpan();
  }

  finishedOrderPathStitchText() {
    const index = this._foPathCurrent;
    if (index == null) return "";
    return formatPathStitch(this._foPathStitches?.[index], index);
  }

  _finishedOrderStitchCount() {
    const offsets = this._pathFaceMesh()?.userData.triOffsets;
    return offsets ? Math.max(0, offsets.length - 1) : 0;
  }

  _pathFaceMesh() {
    return (this._foStitchMeshes || []).find((mesh) => mesh.userData.stripeStitch === "faces") || null;
  }

  _applyFinishedOrderStitchSpan() {
    const n = this._finishedOrderStitchCount();
    const mesh = this._pathFaceMesh();
    const triOffsets = mesh?.userData.triOffsets;
    const edgeOffsets = mesh?.userData.edgeOffsets;
    if (!n || !triOffsets || !edgeOffsets) return;
    const circles = this.finishedOrderStitchCircleRange();
    const offsets = this._foCircleOffsets || [];
    const circleStart = offsets[circles[0]] || 0;
    const circleEnd = offsets[circles[1]] ?? circleStart;
    const path = this._foPathRange || [0, n];
    const visible = pathVisibleSpan(path[0], path[1], circleStart, circleEnd, n);
    const span = stitchDrawSpan(triOffsets, edgeOffsets, visible.start, visible.end);
    for (const item of this._foStitchMeshes || []) {
      if (item.userData.stripeStitch === "faces") {
        item.geometry.setDrawRange(span.vertexStart, span.vertexCount);
      } else if (item.userData.stripeStitch === "edges") {
        applyStitchEdgeSpan(item, span);
      }
    }
    this._applyPathStitchCue(visible);
  }

  _applyPathStitchCue(visible) {
    const current = visible.source === "path" ? currentPathIndex(visible.start, visible.end, this._foPathHandle) : null;
    this._foPathCurrent = current;
    if (current == null) {
      this._restorePathTint();
      this._clearPathSprites();
      this._setPathSampleDots(null);
      this._foPathCueKey = "";
      this._applyPathCueVisibility();
      return;
    }
    const key = `${visible.start}:${visible.end}:${current}`;
    if (this._foPathCueKey !== key) {
      this._foPathCueKey = key;
      this._tintPathStitch(current);
      this._rebuildPathSprites(visible.start, visible.end, current);
      this._setPathSampleDots(this._foPathStitches?.[current] || null);
    }
    this._applyPathCueVisibility();
  }

  _restorePathTint() {
    const backup = this._foTintBackup;
    this._foTintBackup = null;
    const color = this._pathFaceMesh()?.geometry.getAttribute("color");
    if (!backup || !color) return;
    color.array.set(backup.colors, backup.start);
    color.needsUpdate = true;
  }

  _tintPathStitch(index) {
    if (this._foTintBackup?.index === index) return;
    this._restorePathTint();
    const mesh = this._pathFaceMesh();
    const triOffsets = mesh?.userData.triOffsets;
    const color = mesh?.geometry.getAttribute("color");
    if (!triOffsets || !color || index == null) return;
    const start = triOffsets[index] * 3;
    const end = triOffsets[index + 1] * 3;
    this._foTintBackup = { index, start, colors: color.array.slice(start, end) };
    const [r, g, b] = PATH_STITCH_HIGHLIGHT_RGB;
    for (let cursor = start; cursor < end; cursor += 3) {
      color.array[cursor] = r;
      color.array[cursor + 1] = g;
      color.array[cursor + 2] = b;
    }
    color.needsUpdate = true;
  }

  _clearPathSprites() {
    for (const sprite of this._foPathSprites || []) {
      this.finishedOrderGroup?.remove(sprite);
      sprite.material.map?.dispose();
      sprite.material.dispose();
    }
    this._foPathSprites = [];
  }

  _rebuildPathSprites(start, end, current) {
    this._clearPathSprites();
    const group = this.finishedOrderGroup;
    const mesh = this._pathFaceMesh();
    const positions = mesh?.geometry.getAttribute("position")?.array;
    const triOffsets = mesh?.userData.triOffsets;
    if (!group || !positions || !triOffsets) return;
    for (let index = start; index < end; index += 1) {
      const center = stitchCentroid(positions, triOffsets, index);
      if (!center) continue;
      const sprite = pathIndexSprite(index, index === current);
      sprite.position.set(center[0], center[1], center[2]);
      sprite.userData.role = "path-stitch";
      sprite.userData.index = index;
      sprite.name = `path-${index}`;
      group.add(sprite);
      this._foPathSprites.push(sprite);
    }
  }

  _ensurePathSampleDots() {
    if (this._foPathLeftDots || !this.finishedOrderGroup) return;
    const make = (name, color) => {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
      const dots = new THREE.Points(geom, new THREE.PointsMaterial({
        map: resampledDotTexture(),
        color,
        size: 12,
        sizeAttenuation: false,
        transparent: true,
        alphaTest: 0.45,
        depthTest: false,
        depthWrite: false,
      }));
      dots.name = name;
      dots.renderOrder = 18;
      dots.visible = false;
      dots.userData.role = "path-sample";
      dots.userData.count = 0;
      this.finishedOrderGroup.add(dots);
      return dots;
    };
    this._foPathLeftDots = make("path-left", 0xffb020);
    this._foPathRightDots = make("path-right", 0x5eead4);
  }

  _samplePoint(column, sample) {
    const point = this._foSampleByColumn?.get(column)?.points?.[sample];
    if (!Array.isArray(point) || point.length < 3 || !point.every((value) => Number.isFinite(value))) return null;
    return point;
  }

  _fillPathSampleDots(dots, pairs) {
    if (!dots) return;
    const coords = [];
    for (const pair of samplePairs(pairs)) {
      const point = this._samplePoint(pair[0], pair[1]);
      if (!point) continue;
      coords.push(point[0], point[1], point[2]);
    }
    const geom = dots.geometry;
    if (!coords.length) {
      geom.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
      dots.userData.count = 0;
      return;
    }
    geom.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
    geom.computeBoundingSphere();
    dots.userData.count = coords.length / 3;
  }

  _setPathSampleDots(stitch) {
    if (!stitch) {
      if (this._foPathLeftDots) this._foPathLeftDots.userData.count = 0;
      if (this._foPathRightDots) this._foPathRightDots.userData.count = 0;
      return;
    }
    this._ensurePathSampleDots();
    this._fillPathSampleDots(this._foPathLeftDots, stitch.left);
    this._fillPathSampleDots(this._foPathRightDots, stitch.right);
  }

  _applyPathCueVisibility() {
    const on = this._foStitchOn === true && this._foPathCurrent != null;
    for (const sprite of this._foPathSprites || []) sprite.visible = on;
    if (this._foPathLeftDots) this._foPathLeftDots.visible = on && this._foPathLeftDots.userData.count > 0;
    if (this._foPathRightDots) this._foPathRightDots.visible = on && this._foPathRightDots.userData.count > 0;
  }

  finishedOrderStitchVisible() {
    return this._foStitchOn === true && (this._foStitchMeshes || []).length > 0;
  }

  setFinishedOrderStitchVisible(on) {
    if (!(this._foStitchMeshes || []).length) return;
    this._foStitchOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  _applyFinishedColumnOrder() {
    const meshOn = this._foMeshOn !== false;
    for (const piece of this._foPieces || []) piece.mesh.visible = meshOn;
    const columnsOn = this._foColumnsOn !== false;
    const rowsOn = this._foRowsOn !== false;
    const labelsOn = this._foLabelsOn !== false && rowsOn;
    const grown = (index) => this._foLimit == null || (Number.isInteger(index) && index <= this._foLimit);
    for (const line of this._foLines || []) {
      if (line.userData.role === "column") {
        line.visible = columnsOn && grown(line.userData.index);
      } else if (line.userData.role === "seam") {
        const side = line.userData.seamSide;
        line.visible = side === "left" ? this._foLeftOn !== false : this._foRightOn !== false;
      } else if (line.userData.role === "trimmed") {
        line.visible = this._foTrimOn !== false;
      }
    }
    for (const sprite of this._foSprites || []) {
      sprite.visible = labelsOn && grown(sprite.userData.index);
    }
    for (const dots of this._foSampleDots || []) {
      dots.visible = rowsOn && grown(dots.userData.index);
    }
    const stitchOn = this._foStitchOn === true;
    for (const mesh of this._foStitchMeshes || []) mesh.visible = stitchOn;
    for (const line of this._foRowLines || []) line.visible = rowsOn;
    const isolinesOn = this._foIsolinesOn === true;
    for (const line of this._foIsolines || []) line.visible = isolinesOn;
    if (this._foTurns) this._foTurns.visible = isolinesOn;
    this._applyPathCueVisibility();
  }

  finishedOrderIsolinesVisible() {
    return this._foIsolinesOn === true && (this._foIsolines || []).length > 0;
  }

  setFinishedOrderIsolinesVisible(on) {
    if (!(this._foIsolines || []).length) return;
    this._foIsolinesOn = Boolean(on);
    this._applyFinishedColumnOrder();
  }

  /**
   * Visibility for the step-page sheet. The order sheet does not call this.
   * stitch resets the path to the full interval so the circle slider decides.
   * path leaves the current path interval alone.
   */
  setFinishedOrderStepMode(mode) {
    if (!this.hasFinishedColumnOrder()) return;
    const showMesh = true;
    this._foMeshOn = showMesh;
    this._foTrimOn = false;
    this._foLimit = null;
    if (mode === "welded") {
      this._foColumnsOn = true;
      this._foLabelsOn = true;
      this._foLeftOn = true;
      this._foRightOn = true;
      this._foRowsOn = false;
      this._foStitchOn = false;
      this._foIsolinesOn = true;
    } else if (mode === "resample") {
      this._foColumnsOn = false;
      this._foLeftOn = false;
      this._foRightOn = false;
      this._foRowsOn = true;
      this._foStitchOn = false;
      this._foIsolinesOn = false;
    } else if (mode === "stitch" || mode === "path") {
      this._foColumnsOn = false;
      this._foLeftOn = false;
      this._foRightOn = false;
      this._foRowsOn = false;
      this._foStitchOn = true;
      this._foIsolinesOn = false;
      if (mode === "stitch") {
        const count = this._finishedOrderStitchCount();
        if (count) this.setFinishedOrderStitchPathRange(0, count, "end");
      }
    }
    this._applyFinishedColumnOrder();
  }

  frameFinishedColumnOrder() {
    const meshes = [];
    for (const piece of this._foPieces || []) {
      if (piece.mesh) meshes.push(piece.mesh);
    }
    this._frameOpenSeam(meshes, this._foSeamCenter);
  }

  _disposeFinishedColumnOrder() {
    this._clearPathSprites();
    const group = this.finishedOrderGroup;
    this.finishedOrderGroup = null;
    this._foPathStitches = null;
    this._foPathRange = null;
    this._foPathCurrent = null;
    this._foPathCueKey = "";
    this._foPathLeftDots = null;
    this._foPathRightDots = null;
    this._foTintBackup = null;
    this._foSampleByColumn = null;
    this._foPieces = [];
    this._foLines = [];
    this._foSprites = [];
    this._foLineMaterials = [];
    this._foStitchMeshes = [];
    this._foRowLines = [];
    this._foSampleDots = [];
    this._foIsolines = [];
    this._foIsolinesOn = false;
    this._foIsolineMaterial = null;
    this._foTurns = null;
    this._foRowsOn = true;
    this._foSeamCenter = null;
    this._foMeshOn = true;
    this._foColumnsOn = true;
    this._foLabelsOn = true;
    this._foLeftOn = true;
    this._foRightOn = true;
    this._foTrimOn = true;
    this._foStitchOn = false;
    this._foLimit = null;
    if (!group) return;
    this.root.remove(group);
    const materials = new Set();
    group.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) materials.add(child.material);
    });
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  }

  /**
   * One unrotated mesh plus named screen-space polylines.
   * Bunny and dense-thin page 0 draw the mesh and the generatrix.
   * The shared sheet's page 0 draws the mesh, the two boundary loops, and
   * the two endpoints. It does not draw the generatrix.
   * Page 1 draws the cut mesh and the two seam banks. Neither page has column 0.
   */
  setStepSurface({ mesh, lines, points, seamCenter }) {
    this.clearMeshes();
    const group = new THREE.Group();
    group.name = "bunny-step-surface";
    group.rotation.set(0, 0, 0);
    this.stepSurfaceGroup = group;
    this._stepMesh = null;
    this._stepLines = [];
    this._stepPoints = [];
    this._stepLineMaterials = [];
    this._stepSeamCenter = seamCenter || null;
    this.root.add(group);
    try {
      if (!mesh?.triangleCount) throw new Error("步骤网格不完整");
      const color = new THREE.Color(0xc9c0b4);
      const body = new THREE.Mesh(plainMeshGeometry(mesh), new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.08),
        roughness: 0.78,
        metalness: 0,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }));
      body.name = "step-mesh";
      body.renderOrder = 1;
      group.add(body);
      this._stepMesh = body;
      for (const line of lines || []) {
        const positions = line?.positions;
        if (!positions?.length) throw new Error("步骤折线是空的");
        const geom = new LineSegmentsGeometry();
        geom.setPositions(positions);
        const material = new LineMaterial({
          color: line.color,
          linewidth: line.width || COLUMN_ORDER_LINE_PX,
          worldUnits: false,
          toneMapped: false,
          depthTest: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
        this._stepLineMaterials.push(clipBiasLineMaterial(material, line.bias || 0.0012));
        const stroke = new LineSegments2(geom, material);
        stroke.name = `step-${line.id}`;
        stroke.userData.id = line.id;
        stroke.renderOrder = line.order || 6;
        stroke.visible = line.visible !== false;
        group.add(stroke);
        this._stepLines.push(stroke);
      }
      for (const point of points || []) {
        if (!Array.isArray(point?.position) || point.position.length < 3) throw new Error("步骤端点不完整");
        const geom = new THREE.BufferGeometry();
        geom.setAttribute("position", new THREE.Float32BufferAttribute(point.position.slice(0, 3), 3));
        const dots = new THREE.Points(geom, new THREE.PointsMaterial({
          color: point.color ?? 0xffffff,
          size: point.size || 14,
          sizeAttenuation: false,
          depthTest: false,
          depthWrite: false,
        }));
        dots.name = `step-point-${point.id}`;
        dots.userData.id = point.id;
        dots.userData.role = "point";
        dots.renderOrder = point.order || 20;
        dots.visible = point.visible !== false;
        group.add(dots);
        this._stepPoints.push(dots);
      }
      this._syncStitchEdgeResolution();
    } catch (err) {
      this._disposeStepSurface();
      throw err;
    }
  }

  hasStepSurface() {
    return Boolean(this._stepMesh);
  }

  setStepMeshVisible(on) {
    if (!this._stepMesh) return;
    this._stepMesh.visible = Boolean(on);
  }

  stepMeshVisible() {
    return this._stepMesh?.visible !== false;
  }

  setStepLineVisible(id, on) {
    const line = (this._stepLines || []).find((item) => item.userData.id === id);
    if (!line) return;
    line.visible = Boolean(on);
  }

  stepLineVisible(id) {
    const line = (this._stepLines || []).find((item) => item.userData.id === id);
    return line ? line.visible !== false : false;
  }

  setStepPointsVisible(on) {
    const visible = Boolean(on);
    for (const dots of this._stepPoints || []) dots.visible = visible;
  }

  stepPointsVisible() {
    const marks = this._stepPoints || [];
    return marks.length > 0 && marks.every((dots) => dots.visible !== false);
  }

  frameStepSurface() {
    if (!this._stepMesh) return;
    this._frameOpenSeam([this._stepMesh], this._stepSeamCenter);
  }

  _disposeStepSurface() {
    const group = this.stepSurfaceGroup;
    this.stepSurfaceGroup = null;
    this._stepMesh = null;
    this._stepLines = [];
    this._stepPoints = [];
    this._stepLineMaterials = [];
    this._stepSeamCenter = null;
    if (!group) return;
    this.root.remove(group);
    const materials = new Set();
    group.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) materials.add(child.material);
    });
    for (const material of materials) material.dispose();
  }

  clearMeshes() {
    this._disposeStepSurface();
    this._disposeFinishedColumnOrder();
    this._disposeColumnFinish();
    this._disposeCrossBucketColumns();
    this._disposeHeightCylinders();
    this._disposeStripeGroup();
    this._clearSelectedOverlay();
    this._selectedStitch = null;
    for (const child of [...this.root.children]) {
      this.root.remove(child);
      if (child.geometry && child.geometry !== this.bodyGeom) {
        child.geometry.dispose();
      }
      child.material?.dispose();
    }
    this.bodyGeom = null;
    this.mesh = null;
    this.overlay = null;
    this.stitchMesh = null;
    this.stitchEdges = null;
    this.selectedOverlay = null;
    this.trailLines = null;
    this.colsGroup = null;
    this._stitchState = null;
    this._selectedStitch = null;
    this._colsState = null;
    this._modelVisibility = new Map();
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener("resize", this._onResize);
    window.visualViewport?.removeEventListener("resize", this._onResize);
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this.clearMeshes();
    this.controls.dispose();
    this.renderer.dispose();
  }
}

function coloredMeshGeometry(parsed) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(parsed.positions, 3));
  geom.setAttribute("color", new THREE.BufferAttribute(linearizeSrgbColors(parsed.colors), 3));
  geom.setIndex(new THREE.BufferAttribute(parsed.indices, 1));
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  return geom;
}

function plainMeshGeometry(parsed) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(parsed.positions, 3));
  geom.setIndex(new THREE.BufferAttribute(parsed.indices, 1));
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  return geom;
}

const KIND_COLOR = {
  monotone: 0x9aa6b2,
  turn: 0xff9f1c,
  ring: 0x3d7dff,
  nearly: 0xe040fb,
  unclassified: 0xff2d3a,
  FULL: 0xffe14a,
  SHORT_BEGIN: 0x2bd47a,
  SHORT_END: 0xff5c8a,
  SHORT_INNER: 0x6c8cff,
  LEFT: 0xff2d3a,
};

function orderColor(index, count) {
  const t = count <= 1 ? 0 : index / (count - 1);
  const r = Math.round(0x24 + (0xff - 0x24) * t);
  const g = Math.round(0x5b + (0x9f - 0x5b) * t);
  const b = Math.round(0xff + (0x1c - 0xff) * t);
  return (r << 16) | (g << 8) | b;
}

function clipBiasLineMaterial(material, bias) {
  const marker = "gl_Position = clip;";
  if (!material.vertexShader.includes(marker)) {
    throw new Error("线条无法前移：LineMaterial 没有 clip 位置");
  }
  material.vertexShader = material.vertexShader.replace(
    marker,
    `gl_Position = clip;\n\t\t\tgl_Position.z -= ${bias} * gl_Position.w;`,
  );
  return material;
}

function crossBucketColumnMaterial(color, dashed) {
  const material = new LineMaterial({
    color,
    linewidth: CROSS_BUCKET_COLUMN_LINE_PX,
    worldUnits: false,
    toneMapped: false,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    dashed: Boolean(dashed),
    dashSize: CROSS_BUCKET_UNPAIRED_DASH,
    gapSize: CROSS_BUCKET_UNPAIRED_GAP,
  });
  return clipBiasLineMaterial(material, CROSS_BUCKET_DEPTH_BIAS);
}

function crossBucketCutMaterial(color, linewidth) {
  const material = new LineMaterial({
    color,
    linewidth,
    worldUnits: false,
    toneMapped: false,
    depthWrite: false,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });
  return clipBiasLineMaterial(material, CROSS_BUCKET_DEPTH_BIAS);
}

function addCrossBucketLine(group, materials, layer, mode, linked) {
  const positions = layer?.positions;
  if (!positions?.length) throw new Error(`柱没有线段 / Empty column chain ${layer?.chainId}`);
  const geom = new LineSegmentsGeometry();
  geom.setPositions(positions);
  const material = crossBucketColumnMaterial(layer.color, linked ? false : layer.dashed);
  materials.push(material);
  const line = new LineSegments2(geom, material);
  if (!linked && layer.dashed) line.computeLineDistances();
  line.name = `${linked ? "chain" : "single"}-${layer.chainId}-${mode}`;
  line.renderOrder = linked ? 4 : 5;
  line.userData.mode = mode;
  line.userData.linked = linked;
  group.add(line);
  return line;
}

function heightCutMaterial(color, linewidth) {
  return new LineMaterial({
    color,
    linewidth,
    worldUnits: false,
    toneMapped: false,
    depthWrite: false,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });
}

function heightLabelSprite(label, colorHex) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(8, 12, 18, 0.9)";
  ctx.fillRect(0, 8, 256, 80);
  ctx.fillStyle = `#${Number(colorHex).toString(16).padStart(6, "0")}`;
  ctx.fillRect(10, 20, 16, 56);
  ctx.fillStyle = "#f4f7fb";
  ctx.font = "bold 52px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(label), 148, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(9.5, 3.56, 1);
  sprite.renderOrder = 12;
  return sprite;
}

function indexSprite(label) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(8, 12, 18, 0.78)";
  ctx.fillRect(4, 10, 120, 44);
  ctx.fillStyle = "#f4f7fb";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(label), 64, 34);
  const tex = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(3.4, 1.7, 1);
  sprite.renderOrder = 8;
  return sprite;
}

function pathIndexSprite(label, current) {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = current ? "rgba(255, 225, 74, 0.96)" : "rgba(8, 12, 18, 0.84)";
  ctx.fillRect(4, 8, 184, 56);
  ctx.fillStyle = current ? "#1a1400" : "#f4f7fb";
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(label), 96, 38);
  const tex = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(current ? 5.2 : 4.2, current ? 1.95 : 1.58, 1);
  sprite.renderOrder = current ? 20 : 19;
  return sprite;
}

function addMonotoneLayer(group, bucket, piece, key, color, renderOrder) {
  const parsed = piece?.[key];
  if (!parsed?.positions?.length || !parsed.segmentCount) return;
  const geom = new LineSegmentsGeometry();
  geom.setPositions(parsed.positions);
  const line = new LineSegments2(geom, new LineMaterial({
    color,
    linewidth: MONOTONE_LINE_PX,
    worldUnits: false,
    toneMapped: false,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  }));
  line.visible = false;
  line.name = `${piece.name}-${key}`;
  line.renderOrder = renderOrder;
  bucket.push(line);
  group.add(line);
}

function addFirstRowBands(group, bucket, piece, key = "firstRowBands", nameSuffix = "first-row-bands", renderOrder = 5, options = {}) {
  const data = piece?.[key];
  if (!data?.positions?.length || !data?.colors?.length) return;
  // OBJ rgb stays as stored. Linearization is the sRGB display decode, not a 24-color remap.
  const colors = linearizeSrgbColors(data.colors);
  const geom = new LineSegmentsGeometry();
  geom.setPositions(data.positions);
  geom.setColors(colors);
  const dashed = options.dashed === true;
  const material = {
    vertexColors: true,
    linewidth: FIRST_ROW_LINE_PX,
    worldUnits: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  };
  if (dashed) {
    material.dashed = true;
    material.dashSize = FIRST_ROW_DASH_SIZE;
    material.gapSize = FIRST_ROW_DASH_GAP;
  }
  const line = new LineSegments2(geom, new LineMaterial(material));
  if (dashed) line.computeLineDistances();
  line.visible = false;
  line.name = `${piece.name}-${nameSuffix}`;
  line.renderOrder = renderOrder;
  bucket.push(line);
  group.add(line);
}

function stitchEdgeMaterial() {
  const material = new LineMaterial({
    color: STITCH_EDGE_GRAY,
    linewidth: STITCH_EDGE_LINE_PX,
    worldUnits: false,
    toneMapped: false,
    depthTest: true,
    depthWrite: false,
  });
  const marker = "gl_Position = clip;";
  if (!material.vertexShader.includes(marker)) {
    throw new Error("针目边无法前移：LineMaterial 没有 clip 位置");
  }
  material.vertexShader = material.vertexShader.replace(
    marker,
    `gl_Position = clip;\n\t\t\tgl_Position.z -= ${STITCH_EDGE_DEPTH_BIAS} * gl_Position.w;`,
  );
  return material;
}

function addStripeStitch(group, bucket, piece) {
  const data = piece?.stitch;
  if (!data?.positions?.length) return 0;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(data.positions, 3));
  geom.setAttribute("color", new THREE.Float32BufferAttribute(data.colors, 3));
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    // Units only. A negative factor scales with slope and pulls steep faces through the edges.
    polygonOffset: true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -1,
  }));
  mesh.visible = false;
  mesh.name = `${piece.name}-stitch`;
  mesh.userData.stripeStitch = "faces";
  mesh.userData.triOffsets = data.triOffsets;
  mesh.userData.edgeOffsets = data.edgeOffsets;
  mesh.renderOrder = 2;
  bucket.push(mesh);
  group.add(mesh);
  if (!data.edges?.length) return data.faceCount || 0;
  const edgeGeom = new LineSegmentsGeometry();
  // Own the GPU copy. The source array stays the full generation-order span.
  edgeGeom.setPositions(data.edges.slice());
  edgeGeom.getAttribute("instanceStart").data.setUsage(THREE.DynamicDrawUsage);
  const edges = new LineSegments2(edgeGeom, stitchEdgeMaterial());
  edges.visible = false;
  edges.name = `${piece.name}-stitch-edges`;
  edges.userData.stripeStitch = "edges";
  edges.userData.triOffsets = data.triOffsets;
  edges.userData.edgeOffsets = data.edgeOffsets;
  edges.userData.edgeSource = data.edges;
  edges.renderOrder = 3;
  bucket.push(edges);
  group.add(edges);
  return data.faceCount || 0;
}

function applyStitchEdgeSpan(line, span) {
  const source = line.userData.edgeSource;
  if (!source) return;
  const segmentStart = span.segmentStart;
  const segmentCount = span.segmentCount;
  line.geometry.instanceCount = segmentCount;
  const prev = line.userData.edgeSpan;
  if (prev && prev[0] === segmentStart && prev[1] === segmentCount) return;
  const buffer = line.geometry.getAttribute("instanceStart").data;
  const gpu = buffer.array;
  const floatStart = segmentStart * 6;
  const floatCount = segmentCount * 6;
  const coversAll = segmentStart === 0 && floatCount === source.length;
  if (!coversAll) {
    gpu.set(source.subarray(floatStart, floatStart + floatCount));
    buffer.addUpdateRange(0, floatCount);
    buffer.needsUpdate = true;
  } else if (prev) {
    gpu.set(source);
    buffer.addUpdateRange(0, source.length);
    buffer.needsUpdate = true;
  }
  line.userData.edgeSpan = [segmentStart, segmentCount];
}

function addOrderColumns(group, lines, sprites, piece) {
  const entries = piece?.orderedColumns || [];
  const numbered = entries.filter((entry) => Number.isInteger(entry.index));
  for (const entry of entries) {
    const typeColor = KIND_COLOR[entry.type] ?? 0x9aa6b2;
    const ramp = Number.isInteger(entry.index) ? orderColor(entry.index, numbered.length) : 0x8b939c;
    const line = new THREE.LineSegments(segmentGeometry(entry), new THREE.LineBasicMaterial({
      color: typeColor,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }));
    line.userData.index = Number.isInteger(entry.index) ? entry.index : null;
    line.userData.typeColor = typeColor;
    line.userData.orderColor = ramp;
    if (entry.seamSide) line.userData.seamSide = entry.seamSide;
    line.visible = false;
    line.name = `${piece.name}-order-${entry.index ?? "x"}`;
    lines.push(line);
    group.add(line);
    if (!Number.isInteger(entry.index) || entry.positions.length < 6) continue;
    const mid = Math.floor(entry.positions.length / 6) * 3;
    const sprite = indexSprite(entry.index);
    sprite.userData.index = entry.index;
    if (entry.seamSide) sprite.userData.seamSide = entry.seamSide;
    sprite.position.set(entry.positions[mid], entry.positions[mid + 1], entry.positions[mid + 2]);
    sprite.visible = false;
    sprite.name = `${piece.name}-index-${entry.index}`;
    sprites.push(sprite);
    group.add(sprite);
  }
}

function addKindLines(group, bucket, piece) {
  const kinds = piece?.kindLines;
  if (!kinds) return;
  for (const key of ["monotone", "turn", "ring", "nearly", "unclassified", "FULL", "SHORT_BEGIN", "SHORT_END", "SHORT_INNER"]) {
    const parsed = kinds[key];
    if (!parsed?.segmentCount) continue;
    const line = new THREE.LineSegments(segmentGeometry(parsed), new THREE.LineBasicMaterial({
      color: KIND_COLOR[key],
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }));
    line.name = `${piece.name}-kind-${key}`;
    line.renderOrder = 3;
    bucket.push(line);
    group.add(line);
  }
}

function heightRamp(t) {
  const x = Math.min(1, Math.max(0, t));
  const stops = [
    [0, 0.08, 0.28, 0.72],
    [0.35, 0.12, 0.72, 0.78],
    [0.68, 0.95, 0.82, 0.22],
    [1, 0.86, 0.16, 0.14],
  ];
  let i = 0;
  while (i + 1 < stops.length && x > stops[i + 1][0]) i += 1;
  const a = stops[i];
  const b = stops[Math.min(i + 1, stops.length - 1)];
  const span = b[0] - a[0] || 1;
  const u = (x - a[0]) / span;
  return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u];
}

function addHeightMesh(group, bucket, piece) {
  const height = piece?.height;
  if (!height || !piece?.body?.positions) return;
  const geom = plainMeshGeometry(piece.body);
  const colors = new Float32Array(piece.body.positions.length);
  const n = piece.body.positions.length / 3;
  for (let i = 0; i < n; i++) {
    const rgb = heightRamp(i < height.length ? height[i] : 0);
    colors[i * 3] = rgb[0];
    colors[i * 3 + 1] = rgb[1];
    colors[i * 3 + 2] = rgb[2];
  }
  geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  }));
  mesh.name = `${piece.name}-height`;
  mesh.visible = false;
  bucket.push(mesh);
  group.add(mesh);
}

function addClassifiedColumns(group, bucket, piece) {
  const columns = piece?.columns;
  if (!columns) return;
  const addLines = (parsed, color, name, order) => {
    if (!parsed?.segmentCount) return;
    const line = new THREE.LineSegments(segmentGeometry(parsed), new THREE.LineBasicMaterial({
      color,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }));
    line.name = `${piece.name}-${name}`;
    line.renderOrder = order;
    bucket.push(line);
    group.add(line);
  };
  const ribbon = segmentRibbonGeometry(columns.full, 0.72);
  if (ribbon) {
    const mesh = new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({
      color: 0xf4fffe,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }));
    mesh.name = `${piece.name}-columns-full`;
    mesh.renderOrder = 3;
    bucket.push(mesh);
    group.add(mesh);
  }
  addLines(columns.full, 0xf4fffe, "columns-full-core", 3);
  addLines(columns.short, 0x8e97a4, "columns-short", 2);
  addLines(columns.excluded, 0xd946ef, "columns-excluded", 3);
}

function segmentRibbonGeometry(parsed, radius) {
  const src = parsed?.positions;
  if (!src || src.length < 6) return null;
  const positions = [];
  const up = new THREE.Vector3(0, 1, 0);
  const alt = new THREE.Vector3(1, 0, 0);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let i = 0; i + 5 < src.length; i += 6) {
    a.set(src[i], src[i + 1], src[i + 2]);
    b.set(src[i + 3], src[i + 4], src[i + 5]);
    dir.subVectors(b, a);
    if (dir.lengthSq() < 1e-10) continue;
    dir.normalize();
    side.crossVectors(dir, up);
    if (side.lengthSq() < 1e-8) side.crossVectors(dir, alt);
    side.normalize().multiplyScalar(radius);
    const ax = a.x + side.x;
    const ay = a.y + side.y;
    const az = a.z + side.z;
    const bx = a.x - side.x;
    const by = a.y - side.y;
    const bz = a.z - side.z;
    const cx = b.x + side.x;
    const cy = b.y + side.y;
    const cz = b.z + side.z;
    const dx = b.x - side.x;
    const dy = b.y - side.y;
    const dz = b.z - side.z;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, bx, by, bz, dx, dy, dz, cx, cy, cz);
  }
  if (!positions.length) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geom;
}

function segmentGeometry(parsed) {
  const geom = new THREE.BufferGeometry();
  const positions = parsed?.positions || new Float32Array();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return geom;
}

function seamLineGeometry(polyline) {
  const points = polyline || [];
  if (points.length < 2) return null;
  const positions = new Float32Array((points.length - 1) * 6);
  let offset = 0;
  for (let index = 0; index + 1 < points.length; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    positions[offset++] = a[0];
    positions[offset++] = a[1];
    positions[offset++] = a[2];
    positions[offset++] = b[0];
    positions[offset++] = b[1];
    positions[offset++] = b[2];
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return geom;
}

function geometryBox(mesh) {
  if (!mesh?.geometry) return new THREE.Box3();
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox.clone();
}

function turnGeometry(klass) {
  if (klass === "multiple") return new THREE.OctahedronGeometry(2.6);
  if (klass === "flat") return new THREE.TorusGeometry(2.2, 0.55, 8, 18);
  if (klass === "unclear") return new THREE.TetrahedronGeometry(2.7);
  return new THREE.SphereGeometry(2.35, 16, 12);
}

function turnMaterial(klass) {
  const color = klass === "multiple" ? 0xff8a00 : klass === "flat" ? 0x3ec6ff : klass === "unclear" ? 0xd946ef : 0xffd000;
  return new THREE.MeshBasicMaterial({ color, depthTest: false });
}

function paintStitchColor(color, bed, stitch, dim, columns, highlightCol) {
  if (bed === "F" || bed === "B") {
    const [r, g, b] = KNIT_BED_RGB[bed];
    color.setRGB(r, g, b);
    if (dim) color.multiplyScalar(0.35);
    return;
  }
  if (stitch.termColor) {
    color.setRGB(stitch.termColor.r, stitch.termColor.g, stitch.termColor.b);
    if (dim) color.multiplyScalar(0.35);
    return;
  }
  const hue = columnHue(stitch.col ?? columns[0], columns);
  color.setHSL(hue * 0.85, dim ? 0.25 : 0.78, dim ? 0.16 : stitch.col === highlightCol ? 0.64 : 0.52);
}

/** Longest axis of a stitch polygon. The low half is drawn as the front bed. */
function knitBedSplit(verts) {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const v of verts || []) {
    if (!v) continue;
    min.x = Math.min(min.x, v.x);
    min.y = Math.min(min.y, v.y);
    min.z = Math.min(min.z, v.z);
    max.x = Math.max(max.x, v.x);
    max.y = Math.max(max.y, v.y);
    max.z = Math.max(max.z, v.z);
  }
  const span = { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z };
  let axis = "x";
  if (span.y >= span.x && span.y >= span.z) axis = "y";
  else if (span.z >= span.x && span.z >= span.y) axis = "z";
  return { axis, mid: (min[axis] + max[axis]) / 2 };
}

function knitBedHalf(a, b, c, split) {
  const axis = split.axis;
  const mid = (a[axis] + b[axis] + c[axis]) / 3;
  return mid < split.mid ? "F" : "B";
}

function ringSliderN(bound) {
  const rings = (bound?.stitches || []).map((s) => s.ring).filter((r) => r != null && Number.isFinite(r));
  if (rings.length) return Math.max(...rings) + 1;
  return bound?.stitches?.length ?? 0;
}

// VTK cuts often append the boundary as `l` records in the same object.
// Three's OBJLoader then treats the whole object as lines and drops the faces.
function textForBodyFaces(text) {
  const src = String(text ?? "");
  if (!/^f\s/m.test(src) || !/^l\s/m.test(src)) return src;
  return src
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("l ") && !line.startsWith("l\t"))
    .join("\n");
}

function mergeObjectGeometry(root) {
  const pieces = [];
  root.updateMatrixWorld(true);
  root.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const geom = child.geometry.index
      ? child.geometry.toNonIndexed()
      : child.geometry.clone();
    geom.applyMatrix4(child.matrixWorld);
    pieces.push(geom);
  });
  if (!pieces.length) return null;
  const merged = pieces.length === 1 ? pieces[0] : mergePositions(pieces);
  for (const g of pieces) {
    if (g !== merged) g.dispose();
  }
  return merged;
}

function mergePositions(geoms) {
  let count = 0;
  for (const g of geoms) count += g.getAttribute("position").count;
  const pos = new Float32Array(count * 3);
  let offset = 0;
  for (const g of geoms) {
    const attr = g.getAttribute("position");
    pos.set(attr.array, offset);
    offset += attr.array.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return out;
}
