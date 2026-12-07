/**
 * Knitting-code zoom and pan.
 *
 * The idle table is real DOM (same cells, colours, and sticky gutter as the
 * official view) but only the rows in the scrollport are mounted. Changing
 * --knit-scale on a 700-row table reflows every cell — about 90k boxes, most
 * of a second on Dense Thin. A gesture therefore paints the visible grid into
 * one canvas and only writes the DOM scale and scroll when the gesture ends.
 * Far zoomed out, more rows are on screen than the DOM budget, so the canvas
 * stays until the view is readable again.
 */

import { knitCodeDisplayRows, knitTableCells, knitTableColumns, knitZoomedScroll } from "./knit-code.js";

/** Mounted body rows, including a small overscan. Past this, the canvas stays. */
export const KNIT_DOM_ROW_BUDGET = 64;

export const KNIT_ROW_OVERSCAN = 8;

/**
 * Border-box geometry of the knitting-code table at one scale.
 * Mirrors the CSS: fit is min(1, scale) on a wide screen and the scale itself
 * on a phone; borders are 1px only at fit ≥ 1; the gutter does not grow while
 * zooming in on a wide screen.
 */
export function knitLayoutMetrics({
  scale = 1,
  phone = false,
  guide = true,
  descText = 0,
  columns = 1,
  dataWidths = null,
  viewportWidth = 1200,
} = {}) {
  const safe = Number(scale);
  const s = Number.isFinite(safe) && safe > 0 ? safe : 1;
  const fit = phone ? s : Math.min(1, s);
  const border = fit >= 0.999 ? 1 : 0;
  const idxW = guide ? 40 * fit : 0;
  let descW = 0;
  if (guide) {
    if (phone) {
      const cap = Math.max(0, Number(viewportWidth) - idxW - 128);
      descW = Math.max(0, Math.min(180 * s, cap));
    } else {
      descW = Math.max(0, Number(descText) || 0) * fit + 20 * fit + border;
    }
  }
  const dataCount = Array.isArray(dataWidths) && dataWidths.length
    ? dataWidths.length
    : Math.max(0, columns | 0);
  const cols = [];
  let x = 0;
  if (guide) {
    cols.push({ role: "idx", x, w: idxW, dataIndex: -1 });
    x += idxW;
    cols.push({ role: "desc", x, w: descW, dataIndex: -1 });
    x += descW;
  }
  for (let i = 0; i < dataCount; i += 1) {
    // dataWidths are the scale-1 sizes without the right border. A header such
    // as L20/R20 is wider than the 36px stitch, and the used width follows it.
    const content = Array.isArray(dataWidths) && dataWidths.length ? Number(dataWidths[i]) || 36 : 36;
    const extra = !guide && i === 0 ? border : 0;
    const w = content * s + border + extra;
    cols.push({ role: "data", x, w, dataIndex: i });
    x += w;
  }
  return {
    scale: s,
    fit,
    border,
    head: 32 * s + 2 * border,
    row: 32 * s + border,
    gutter: guide ? idxW + descW : 0,
    width: x,
    cols,
    idxW,
    descW,
  };
}

/** True when the rows on screen fit the DOM budget (crisp table, not canvas). */
export function knitDomFits(layout, viewHeight, padTop = 0, padBottom = 0, budget = KNIT_DOM_ROW_BUDGET) {
  const body = Math.max(0, Number(viewHeight) - Number(padTop) - Number(padBottom) - layout.head);
  const rows = Math.ceil(body / Math.max(1e-6, layout.row));
  return rows <= budget;
}

/**
 * Body rows to mount. `start` is inclusive, `end` exclusive, in display order
 * (top of the table is 0). Spacer heights fill the unmounted rows.
 */
export function knitWindowRange({
  scrollTop = 0,
  viewHeight = 0,
  padBottom = 0,
  head = 0,
  rowH = 1,
  rowCount = 0,
  overscan = KNIT_ROW_OVERSCAN,
  budget = KNIT_DOM_ROW_BUDGET,
} = {}) {
  const stride = Math.max(1e-6, Number(rowH) || 1);
  const count = Math.max(0, rowCount | 0);
  const top = Math.max(0, Number(scrollTop) || 0);
  const view = Math.max(0, Number(viewHeight) || 0);
  const bodyTop = Math.max(0, top - head);
  const bodyBottom = Math.max(bodyTop, top + view - (Number(padBottom) || 0) - head);
  let first = Math.floor(bodyTop / stride) - overscan;
  let last = Math.ceil(bodyBottom / stride) + overscan;
  first = Math.max(0, Math.min(count, first));
  last = Math.max(first, Math.min(count, last));
  if (last - first > budget) {
    const visibleFirst = Math.max(0, Math.floor(bodyTop / stride));
    const visibleLast = Math.min(count, Math.max(visibleFirst + 1, Math.ceil(bodyBottom / stride)));
    const mid = Math.floor((visibleFirst + visibleLast) / 2);
    first = Math.max(0, mid - Math.floor(budget / 2));
    last = Math.min(count, first + budget);
    first = Math.max(0, last - budget);
  }
  return {
    start: first,
    end: last,
    top: first * stride,
    bottom: Math.max(0, (count - last) * stride),
  };
}

/**
 * Scroll position that keeps the same grid point under the cursor.
 * A sticky header or gutter uses the uniform scroll scaling; a body cell
 * keeps the cursor's fraction inside that cell.
 */
export function knitPinnedScroll({
  scrollLeft = 0,
  scrollTop = 0,
  viewX = 0,
  viewY = 0,
  edgeX = 0,
  edgeY = 0,
  oldLayout,
  newLayout,
  rowCount = 0,
} = {}) {
  const sticky = viewY < oldLayout.head || viewX < oldLayout.gutter;
  if (sticky) {
    return {
      scrollLeft: knitZoomedScroll(scrollLeft, edgeX, oldLayout.scale, newLayout.scale),
      scrollTop: knitZoomedScroll(scrollTop, edgeY, oldLayout.scale, newLayout.scale),
      pinned: false,
    };
  }
  const contentX = scrollLeft + viewX;
  const contentY = scrollTop + viewY;
  const displayIndex = Math.floor((contentY - oldLayout.head) / oldLayout.row);
  let column = -1;
  for (let i = 0; i < oldLayout.cols.length; i += 1) {
    const col = oldLayout.cols[i];
    if (contentX >= col.x && contentX < col.x + col.w) {
      column = i;
      break;
    }
  }
  if (displayIndex < 0 || displayIndex >= rowCount || column < 0) {
    return {
      scrollLeft: knitZoomedScroll(scrollLeft, edgeX, oldLayout.scale, newLayout.scale),
      scrollTop: knitZoomedScroll(scrollTop, edgeY, oldLayout.scale, newLayout.scale),
      pinned: false,
    };
  }
  const oldBox = oldLayout.cols[column];
  const fx = (contentX - oldBox.x) / oldBox.w;
  const rowY = oldLayout.head + displayIndex * oldLayout.row;
  const fy = (contentY - rowY) / oldLayout.row;
  const newBox = newLayout.cols[column];
  return {
    scrollLeft: newBox.x + fx * newBox.w - viewX,
    scrollTop: newLayout.head + displayIndex * newLayout.row + fy * newLayout.row - viewY,
    pinned: true,
    displayIndex,
    column,
  };
}

/**
 * The row and needle a viewport is looking at.
 * The row is the one under the center of the scrollport. When that point is
 * not on a body row, it is the first fully visible body row. The needle is
 * the column at the sticky gutter's right edge, so the same needles stay in
 * view when the row-label column changes width.
 */
export function knitViewportAnchor({
  scrollTop = 0,
  scrollLeft = 0,
  viewHeight = 0,
  padTop = 0,
  padBottom = 0,
  layout,
  rowCount = 0,
} = {}) {
  const count = Math.max(0, rowCount | 0);
  const rowH = Number(layout?.row);
  const head = Number(layout?.head) || 0;
  if (!layout || !(rowH > 0) || count < 1) return null;
  const top = Math.max(0, Number(scrollTop) || 0);
  const height = Math.max(0, Number(viewHeight) || 0);
  const padT = Number(padTop) || 0;
  const centerViewY = Math.max(0, height / 2 - padT);
  const contentY = top + centerViewY;
  let displayIndex = Math.floor((contentY - head) / rowH);
  let fy = 0;
  let viewY = centerViewY;
  const onRow = displayIndex >= 0 && displayIndex < count && contentY >= head;
  if (onRow) {
    fy = (contentY - (head + displayIndex * rowH)) / rowH;
    if (!Number.isFinite(fy)) fy = 0;
    fy = Math.min(1, Math.max(0, fy));
  } else {
    const limitTop = padT + head;
    const limitBottom = Math.max(limitTop, height - (Number(padBottom) || 0));
    let found = -1;
    for (let index = 0; index < count; index += 1) {
      const y = padT + head + index * rowH - top;
      if (y >= limitTop - 0.5 && y + rowH <= limitBottom + 0.5) {
        found = index;
        break;
      }
    }
    if (found < 0) found = Math.max(0, Math.min(count - 1, displayIndex));
    displayIndex = found;
    fy = 0;
    viewY = head + displayIndex * rowH - top;
  }
  const gutter = Number(layout.gutter) || 0;
  const contentX = (Number(scrollLeft) || 0) + gutter;
  const dataCols = (layout.cols || []).filter((col) => col.dataIndex >= 0);
  let dataIndex = dataCols.length ? dataCols[0].dataIndex : -1;
  let fx = 0;
  for (const col of dataCols) {
    if (contentX >= col.x && contentX < col.x + col.w) {
      dataIndex = col.dataIndex;
      fx = col.w > 0 ? (contentX - col.x) / col.w : 0;
      break;
    }
  }
  if (dataCols.length && contentX >= dataCols[dataCols.length - 1].x + dataCols[dataCols.length - 1].w) {
    const last = dataCols[dataCols.length - 1];
    dataIndex = last.dataIndex;
    fx = 1;
  }
  if (!Number.isFinite(fx)) fx = 0;
  fx = Math.min(1, Math.max(0, fx));
  return { displayIndex, fy, viewY, dataIndex, fx };
}

/** Scroll offsets that put a captured anchor back on the same viewport point. */
export function knitAnchoredScroll({
  viewY = 0,
  fy = 0,
  displayIndex = 0,
  dataIndex = -1,
  fx = 0,
  layout,
  rowCount = 0,
} = {}) {
  const count = Math.max(0, rowCount | 0);
  const head = Number(layout?.head) || 0;
  const rowH = Number(layout?.row) || 1;
  const index = Math.max(0, Math.min(Math.max(0, count - 1), displayIndex | 0));
  const fraction = Math.min(1, Math.max(0, Number(fy) || 0));
  const scrollTop = head + index * rowH + fraction * rowH - (Number(viewY) || 0);
  const cols = layout?.cols || [];
  let col = cols.find((item) => item.dataIndex === dataIndex);
  if (!col) {
    const dataCols = cols.filter((item) => item.dataIndex >= 0);
    col = dataCols.length ? dataCols[dataCols.length - 1] : null;
  }
  const gutter = Number(layout?.gutter) || 0;
  const scrollLeft = col ? col.x + (Math.min(1, Math.max(0, Number(fx) || 0)) * col.w) - gutter : 0;
  return { scrollLeft, scrollTop };
}

/** Clamp a scroll offset to the table, including the scrollport padding. */
export function clampKnitScroll(scrollLeft, scrollTop, layout, rowCount, clientWidth, clientHeight, pad) {
  const width = layout.width + (pad?.left || 0) + (pad?.right || 0);
  const height = layout.head + rowCount * layout.row + (pad?.top || 0) + (pad?.bottom || 0);
  const maxLeft = Math.max(0, width - Math.max(0, clientWidth));
  const maxTop = Math.max(0, height - Math.max(0, clientHeight));
  const left = Number(scrollLeft) || 0;
  const top = Number(scrollTop) || 0;
  return {
    scrollLeft: Math.min(maxLeft, Math.max(0, left)),
    scrollTop: Math.min(maxTop, Math.max(0, top)),
  };
}

/**
 * Hit test in viewport coordinates. `viewX` / `viewY` are from the padding
 * edge. Sticky header and gutter report `sticky` so zoom can use the uniform
 * fallback. Body hits carry the cell fraction.
 */
export function hitKnitPoint(layout, {
  scrollLeft = 0,
  scrollTop = 0,
  padLeft = 0,
  padTop = 0,
  rectLeft = 0,
  rectTop = 0,
  clientX = 0,
  clientY = 0,
  rowCount = 0,
} = {}) {
  const edgeX = clientX - rectLeft;
  const edgeY = clientY - rectTop;
  const viewX = edgeX - padLeft;
  const viewY = edgeY - padTop;
  const sticky = viewY < layout.head || viewX < layout.gutter || viewX < 0 || viewY < 0;
  if (sticky) return { sticky: true, edgeX, edgeY, viewX, viewY };
  const contentX = scrollLeft + viewX;
  const contentY = scrollTop + viewY;
  const displayIndex = Math.floor((contentY - layout.head) / layout.row);
  if (displayIndex < 0 || displayIndex >= rowCount) return { sticky: true, edgeX, edgeY, viewX, viewY };
  let column = -1;
  for (let i = 0; i < layout.cols.length; i += 1) {
    const col = layout.cols[i];
    if (contentX >= col.x && contentX < col.x + col.w) {
      column = i;
      break;
    }
  }
  if (column < 0 || layout.cols[column].role !== "data") return { sticky: true, edgeX, edgeY, viewX, viewY };
  const box = layout.cols[column];
  const rowY = layout.head + displayIndex * layout.row;
  return {
    sticky: false,
    edgeX,
    edgeY,
    viewX,
    viewY,
    displayIndex,
    column,
    dataIndex: box.dataIndex,
    fx: (contentX - box.x) / box.w,
    fy: (contentY - rowY) / layout.row,
  };
}

/** Screen rectangle of a body data cell, for the travel chip. */
export function knitCellScreenRect(layout, hit, { scrollLeft, scrollTop, padLeft, padTop, rectLeft, rectTop }) {
  const box = layout.cols[hit.column];
  const rowY = layout.head + hit.displayIndex * layout.row;
  const left = rectLeft + padLeft + box.x - scrollLeft;
  const top = rectTop + padTop + rowY - scrollTop;
  return { left, top, right: left + box.w, bottom: top + layout.row, width: box.w, height: layout.row };
}

/** Widest row label at the 1× desc font, in CSS pixels. */
export function measureKnitDescText(labels, font) {
  if (typeof document === "undefined") return 0;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return 0;
  ctx.font = font || "13px sans-serif";
  let max = 0;
  for (const label of labels || []) {
    const width = ctx.measureText(String(label || "")).width;
    if (width > max) max = width;
  }
  return Math.ceil(max);
}

/**
 * Display-order paint list. Pattern and rail values come from the same
 * knitTableCells the DOM uses, so the canvas cannot drift from the encoding.
 */
export function buildKnitLiveModel(knit) {
  const columns = knitTableColumns(knit);
  const display = knitCodeDisplayRows(knit);
  const rows = new Array(display.length);
  for (let i = 0; i < display.length; i += 1) {
    const { row, rowIndex } = display[i];
    rows[i] = {
      displayIndex: i,
      rowIndex,
      indexText: String(row.index),
      label: row.label || "",
      winding: row.winding || "",
      opening: row.bind === false,
      cells: knitTableCells(knit, rowIndex),
    };
  }
  return { columns, rows };
}

const GAP_FILL = "#5c6d84";
const GAP_INK = "#8ea0b5";
const GRID_INK = "#555555";
const HEADER_BG = "#222222";
const GUTTER_BG = "#1a1a1a";
const MARK_BG = "#3a3428";
const PAGE_BG = "#111111";
const ACCENT = "#5eead4";

function columnKind(column) {
  if (!column) return "pattern";
  if (column.role === "gap") return "gap";
  if (column.role === "function") return "fn";
  return "pattern";
}

function fillCell(ctx, x, y, w, h, fill, border, gridInk, leftBorder, topBorder, hair) {
  if (!(w > 0) || !(h > 0)) return;
  if (border > 0) {
    ctx.fillStyle = gridInk;
    ctx.fillRect(x, y, w, h);
    const left = leftBorder ? border : 0;
    const top = topBorder ? border : 0;
    ctx.fillStyle = fill;
    ctx.fillRect(x + left, y + top, Math.max(0, w - left - border), Math.max(0, h - top - border));
    return;
  }
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  // Below 1× the DOM grid is a subpixel shadow. A 1px line would cover a 2px cell.
  if (!(hair >= 0.45)) return;
  ctx.fillStyle = gridInk;
  ctx.fillRect(x + Math.max(0, w - hair), y, hair, h);
  ctx.fillRect(x, y + Math.max(0, h - hair), w, hair);
  if (leftBorder) ctx.fillRect(x, y, hair, h);
  if (topBorder) ctx.fillRect(x, y, w, hair);
}

function drawLabel(ctx, text, x, y, w, h, font, color) {
  if (!text || w < 8 || h < 8) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + w / 2, y + h / 2);
  ctx.restore();
}

/**
 * Paint the visible knitting-code grid into a canvas. Coordinates are CSS
 * pixels of the scrollport (the canvas backing store is already scaled by dpr).
 */
export function drawKnitLive(ctx, model, layout, view) {
  const dpr = view.dpr || 1;
  const width = view.cssWidth;
  const height = view.cssHeight;
  const pad = view.pad || { top: 0, right: 0, bottom: 0, left: 0 };
  const scrollLeft = view.scrollLeft || 0;
  const scrollTop = view.scrollTop || 0;
  const clientW = view.clientWidth || width;
  const clientH = view.clientHeight || height;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PAGE_BG;
  ctx.fillRect(0, 0, width, height);
  if (!model?.rows?.length || !layout) return;

  const border = layout.border;
  const scale = layout.scale;
  const fit = layout.fit;
  const family = view.fontFamily || "sans-serif";
  const cellFont = (wide) => `${wide ? 600 : 700} ${Math.max(1, (wide ? 11 : 13) * scale)}px ${family}`;
  const headFont = `650 ${Math.max(1, 13 * scale)}px ${family}`;
  const gutterFont = `400 ${Math.max(1, 13 * fit)}px ${family}`;
  const showText = layout.row >= 8 && 36 * scale >= 8;
  const pressed = view.pressed;
  const columns = model.columns;
  const rowCount = model.rows.length;
  const firstRow = Math.max(0, Math.floor((scrollTop - layout.head) / layout.row) - 1);
  const lastRow = Math.min(rowCount, Math.ceil((scrollTop + clientH) / layout.row) + 1);

  const visLeft = scrollLeft + layout.gutter - 2;
  const visRight = scrollLeft + Math.max(0, clientW - pad.left) + 2;

  function dataOrigin(col) {
    return pad.left + col.x - scrollLeft;
  }
  function rowOrigin(index) {
    return pad.top + layout.head + index * layout.row - scrollTop;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.left + layout.gutter, pad.top + layout.head, Math.max(0, clientW - pad.left - layout.gutter), Math.max(0, clientH - pad.top - layout.head));
  ctx.clip();
  for (let r = firstRow; r < lastRow; r += 1) {
    const row = model.rows[r];
    const y = rowOrigin(r);
    if (y > clientH || y + layout.row < pad.top) continue;
    for (let c = 0; c < layout.cols.length; c += 1) {
      const col = layout.cols[c];
      if (col.role !== "data") continue;
      if (col.x + col.w < visLeft || col.x > visRight) continue;
      const spec = columns[col.dataIndex];
      const cell = row.cells[col.dataIndex];
      const kind = columnKind(spec);
      const x = dataOrigin(col);
      let fill = PAGE_BG;
      let grid = GRID_INK;
      if (kind === "gap") {
        fill = GAP_FILL;
        grid = GAP_INK;
      } else if (kind === "fn") {
        fill = cell?.fill || (spec.slot === "mark" ? MARK_BG : PAGE_BG);
      } else if (cell?.fill) fill = cell.fill;
      const leftBorder = !layout.gutter && col.dataIndex === 0;
      fillCell(ctx, x, y, col.w, layout.row, fill, border, grid, leftBorder, false, layout.fit);
      if (showText && cell?.text) {
        const innerX = x + (leftBorder ? border : 0);
        const innerW = col.w - (leftBorder ? border : 0) - border;
        const wide = String(cell.text).length > 2;
        drawLabel(ctx, cell.text, innerX, y, innerW, layout.row - border, cellFont(wide), cell.ink || "#ffffff");
      }
      if (pressed && kind === "pattern" && cell && pressed.has(`${row.rowIndex},${cell.needleIndex}`)) {
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, Math.max(0, col.w - 6), Math.max(0, layout.row - 6));
      }
    }
  }
  ctx.restore();

  if (layout.gutter > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top + layout.head, layout.gutter, Math.max(0, clientH - pad.top - layout.head));
    ctx.clip();
    const idx = layout.cols[0];
    const desc = layout.cols[1];
    for (let r = firstRow; r < lastRow; r += 1) {
      const row = model.rows[r];
      const y = rowOrigin(r);
      fillCell(ctx, pad.left + idx.x, y, idx.w, layout.row, GUTTER_BG, border, GRID_INK, true, false, layout.fit);
      fillCell(ctx, pad.left + desc.x, y, desc.w, layout.row, GUTTER_BG, border, GRID_INK, false, false, layout.fit);
      if (layout.row >= 8) {
        drawLabel(ctx, row.indexText, pad.left + idx.x, y, idx.w, layout.row, gutterFont, "#cccccc");
        ctx.save();
        ctx.beginPath();
        ctx.rect(pad.left + desc.x, y, desc.w, layout.row);
        ctx.clip();
        ctx.font = gutterFont;
        ctx.fillStyle = "#cccccc";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(row.label, pad.left + desc.x + 10 * fit, y + (layout.row - border) / 2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.left, pad.top, Math.max(0, clientW - pad.left), layout.head);
  ctx.clip();
  for (let c = 0; c < layout.cols.length; c += 1) {
    const col = layout.cols[c];
    const sticky = col.role !== "data";
    const x = sticky ? pad.left + col.x : dataOrigin(col);
    if (!sticky && (col.x + col.w < visLeft || col.x > visRight)) continue;
    if (!sticky && x > clientW) continue;
    let fill = HEADER_BG;
    let ink = "#dddddd";
    let font = headFont;
    let grid = GRID_INK;
    let text = "";
    if (col.role === "idx") text = "行";
    else if (col.role === "desc") text = "说明";
    else {
      const spec = columns[col.dataIndex];
      const kind = columnKind(spec);
      text = spec?.header || "";
      if (kind === "gap") {
        fill = GAP_FILL;
        grid = GAP_INK;
        text = "";
      }
      // Header cells use class "function", not "fn", so they keep the plain
      // header colours. The blue/brown slots are body cells only.
    }
      const leftBorder = col.role === "idx" || (!layout.gutter && col.dataIndex === 0);
      fillCell(ctx, x, pad.top, col.w, layout.head, fill, border, grid, leftBorder, true, layout.fit);
      if (layout.head >= 8 && text) {
        const innerX = x + (leftBorder ? border : 0);
        const innerW = col.w - (leftBorder ? border : 0) - border;
        if (col.role === "desc") {
          ctx.save();
          ctx.beginPath();
          ctx.rect(innerX, pad.top, innerW, layout.head);
          ctx.clip();
          ctx.font = font;
          ctx.fillStyle = ink;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(text, innerX + 10 * fit, pad.top + layout.head / 2);
          ctx.restore();
        } else {
          drawLabel(ctx, text, innerX, pad.top, innerW, layout.head, font, ink);
        }
      }
  }
  ctx.restore();
}
