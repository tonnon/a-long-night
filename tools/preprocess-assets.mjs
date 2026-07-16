/**
 * Asset preprocessor for A Long Night.
 *
 * - Packs loose animation frames (survivor, monster1) into uniform grid
 *   spritesheets (max 8 columns) WITHOUT cropping, preserving the original
 *   canvas alignment (the art pivots the character at the canvas center).
 * - Chroma-keys and slices the labeled, opaque-background sheets
 *   (monster6.png, boss3.png) into clean transparent strips.
 * - Copies the regular 6x3 grid sheets (monster2-5, boss1-2) as-is.
 * - Emits public/sprites/gen/manifest.json consumed by PreloadScene.
 *
 * Run: npm run assets
 */
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'sprites');
const OUT = path.join(ROOT, 'public', 'sprites', 'gen');
fs.mkdirSync(OUT, { recursive: true });

const manifest = { textures: {} };

// ---------------------------------------------------------------- helpers

function readPng(file) {
  const buf = fs.readFileSync(file);
  // Some sheets are actually JPEGs with a .png extension.
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    return jpeg.decode(buf, { maxMemoryUsageInMB: 512 }); // {width,height,data} RGBA
  }
  return PNG.sync.read(buf);
}

function writePng(png, file) {
  fs.writeFileSync(file, PNG.sync.write(png));
}

function blank(width, height) {
  return new PNG({ width, height, fill: true });
}

/** Copy a rect from src into dst at (dx, dy). Clips to bounds. */
function blit(src, sx, sy, w, h, dst, dx, dy) {
  for (let y = 0; y < h; y++) {
    const srcY = sy + y;
    const dstY = dy + y;
    if (srcY < 0 || srcY >= src.height || dstY < 0 || dstY >= dst.height) continue;
    for (let x = 0; x < w; x++) {
      const srcX = sx + x;
      const dstX = dx + x;
      if (srcX < 0 || srcX >= src.width || dstX < 0 || dstX >= dst.width) continue;
      const si = (srcY * src.width + srcX) * 4;
      const di = (dstY * dst.width + dstX) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = src.data[si + 3];
    }
  }
}

function numericSort(files) {
  return files.slice().sort((a, b) => {
    const na = parseInt(a.match(/_(\d+)\.png$/)?.[1] ?? '0', 10);
    const nb = parseInt(b.match(/_(\d+)\.png$/)?.[1] ?? '0', 10);
    return na - nb;
  });
}

/**
 * Pack loose frame files into a grid sheet. Cell size = max frame size.
 * Frames are centered in cells (frames of one anim share dimensions, so
 * this is a no-op offset for them — it just guards against stragglers).
 */
function packFrames(key, dir, outName, maxCols = 8) {
  const files = numericSort(fs.readdirSync(dir).filter((f) => f.endsWith('.png')));
  if (files.length === 0) throw new Error(`no frames in ${dir}`);
  const pngs = files.map((f) => readPng(path.join(dir, f)));
  const cellW = Math.max(...pngs.map((p) => p.width));
  const cellH = Math.max(...pngs.map((p) => p.height));
  const cols = Math.min(maxCols, pngs.length);
  const rows = Math.ceil(pngs.length / cols);
  const sheet = blank(cellW * cols, cellH * rows);
  pngs.forEach((p, i) => {
    const cx = (i % cols) * cellW + Math.floor((cellW - p.width) / 2);
    const cy = Math.floor(i / cols) * cellH + Math.floor((cellH - p.height) / 2);
    blit(p, 0, 0, p.width, p.height, sheet, cx, cy);
  });
  writePng(sheet, path.join(OUT, outName));
  manifest.textures[key] = {
    file: `sprites/gen/${outName}`,
    frameWidth: cellW,
    frameHeight: cellH,
    frames: pngs.length,
  };
  console.log(`packed ${key}: ${pngs.length} frames @ ${cellW}x${cellH}`);
}

/** Copy an already-tiled 6x3 sheet, recording its frame geometry. */
function copyGridSheet(key, file, outName, cols = 6, rows = 3) {
  const png = readPng(file);
  writePng(png, path.join(OUT, outName));
  manifest.textures[key] = {
    file: `sprites/gen/${outName}`,
    frameWidth: png.width / cols,
    frameHeight: png.height / rows,
    frames: cols * rows,
  };
  console.log(`copied ${key}: ${cols}x${rows} @ ${png.width / cols}x${png.height / rows}`);
}

// ------------------------------------------- labeled-sheet slicing helpers

/**
 * Make the sheet's flat background transparent. Detects the most common
 * low-saturation colors (>=2% of pixels) and keys them out with tolerance.
 */
function chromaKey(png, tol = 12) {
  const { width, height, data } = png;
  const hist = new Map();
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const key = ((data[i] >> 2) << 12) | ((data[i + 1] >> 2) << 6) | (data[i + 2] >> 2);
      hist.set(key, (hist.get(key) ?? 0) + 1);
    }
  }
  const total = (width / 2) * (height / 2);
  const bgs = [];
  for (const [key, count] of [...hist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) {
    const r = ((key >> 12) & 63) << 2;
    const g = ((key >> 6) & 63) << 2;
    const b = (key & 63) << 2;
    const sat = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
    if (sat < 16 && count / total > 0.02) bgs.push([r, g, b]);
  }
  console.log('  bg colors keyed:', JSON.stringify(bgs));
  for (let i = 0; i < data.length; i += 4) {
    for (const [r, g, b] of bgs) {
      const d = Math.max(Math.abs(data[i] - r), Math.abs(data[i + 1] - g), Math.abs(data[i + 2] - b));
      if (d <= tol) {
        data[i + 3] = 0;
        break;
      } else if (d <= tol * 2) {
        data[i + 3] = Math.min(data[i + 3], Math.round(((d - tol) / tol) * 255));
      }
    }
  }
}

/**
 * Same idea as chromaKey but scoped to a rect, for sheets where different
 * regions need independently-detected background clusters (e.g. a section
 * with heavy ink/motion-line art where a single global tolerance either
 * eats the linework or leaves background behind).
 */
function chromaKeyRect(png, x0, y0, x1, y1, tol = 18) {
  const { width, data } = png;
  const hist = new Map();
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * width + x) * 4;
      const key = ((data[i] >> 2) << 12) | ((data[i + 1] >> 2) << 6) | (data[i + 2] >> 2);
      hist.set(key, (hist.get(key) ?? 0) + 1);
    }
  }
  const total = ((x1 - x0) / 2) * ((y1 - y0) / 2);
  const bgs = [];
  for (const [key, count] of [...hist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
    const r = ((key >> 12) & 63) << 2;
    const g = ((key >> 6) & 63) << 2;
    const b = (key & 63) << 2;
    const sat = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
    if (sat < 14 && count / total > 0.012) bgs.push([r, g, b]);
  }
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4;
      for (const [r, g, b] of bgs) {
        const d = Math.max(Math.abs(data[i] - r), Math.abs(data[i + 1] - g), Math.abs(data[i + 2] - b));
        if (d <= tol) {
          data[i + 3] = 0;
          break;
        } else if (d <= tol * 2) {
          data[i + 3] = Math.min(data[i + 3], Math.round(((d - tol) / tol) * 255));
        }
      }
    }
  }
}

/** Horizontal bands of rows containing content; label rows are short. */
function rowBands(png, { minHeight = 35, mergeGap = 3 } = {}) {
  const { width, height, data } = png;
  const hasContent = new Array(height).fill(false);
  for (let y = 0; y < height; y++) {
    let count = 0;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 24) count++;
    }
    hasContent[y] = count > 2;
  }
  const bands = [];
  let start = -1;
  let gap = 0;
  for (let y = 0; y <= height; y++) {
    const on = y < height && hasContent[y];
    if (on) {
      if (start === -1) start = y;
      gap = 0;
    } else if (start !== -1) {
      gap++;
      if (gap > mergeGap || y === height) {
        bands.push({ y0: start, y1: y - gap + (y === height && hasContent[height - 1] ? 1 : 0) });
        start = -1;
        gap = 0;
      }
    }
  }
  return bands.filter((b) => b.y1 - b.y0 >= minHeight);
}

/** Vertical runs of columns containing content inside a row band. */
function colRuns(png, band, { mergeGap = 6, minWidth = 20 } = {}) {
  const { width, data } = png;
  const hasContent = new Array(width).fill(false);
  for (let x = 0; x < width; x++) {
    for (let y = band.y0; y < band.y1; y++) {
      if (data[(y * width + x) * 4 + 3] > 24) {
        hasContent[x] = true;
        break;
      }
    }
  }
  const runs = [];
  let start = -1;
  let gap = 0;
  for (let x = 0; x <= width; x++) {
    const on = x < width && hasContent[x];
    if (on) {
      if (start === -1) start = x;
      gap = 0;
    } else if (start !== -1) {
      gap++;
      if (gap > mergeGap || x === width) {
        runs.push({ x0: start, x1: x - gap });
        start = -1;
        gap = 0;
      }
    }
  }
  return runs.filter((r) => r.x1 - r.x0 >= minWidth);
}

/**
 * Slice `count` frames from a hand-measured section of a labeled sheet.
 * The section [x0..x1] x [y0..y1] is split into `count` uniform source
 * cells; each cell's content bbox is found and centered in the output
 * cell, which corrects for grid phase drift in the source art.
 */
function sliceSection(png, sec, count, cellW, cellH) {
  const { width, data } = png;
  const srcCellW = (sec.x1 - sec.x0) / count;
  const frames = [];
  for (let i = 0; i < count; i++) {
    const cx0 = Math.round(sec.x0 + i * srcCellW);
    const cx1 = Math.round(sec.x0 + (i + 1) * srcCellW);
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (let y = sec.y0; y < sec.y1; y++) {
      for (let x = cx0; x < cx1; x++) {
        if (data[(y * width + x) * 4 + 3] > 40) {
          if (x < bx0) bx0 = x;
          if (x > bx1) bx1 = x;
          if (y < by0) by0 = y;
          if (y > by1) by1 = y;
        }
      }
    }
    const frame = blank(cellW, cellH);
    if (bx1 >= bx0) {
      const w = bx1 - bx0 + 1;
      const h = by1 - by0 + 1;
      blit(png, bx0, by0, w, h, frame, Math.round((cellW - w) / 2), Math.round((cellH - h) / 2));
    }
    frames.push(frame);
  }
  return frames;
}

/**
 * Removes the background within [x0,x1) x [y0,y1) via gradient-tolerant
 * flood fill, seeded from the section's outer edges AND every internal
 * cols x rows grid divider line (so per-cell background pockets between
 * tightly-packed characters are reachable, not just the outer boundary).
 * Uses ONE background reference color for the whole section (sampled from
 * many outer-edge pixels) rather than per-cell corners, which is far more
 * consistent for JPEG art with a subtle background gradient.
 */
function removeBackgroundGrid(png, x0, y0, x1, y1, cols, rows, stepTol = 10, maxDrift = 40) {
  const { width, data } = png;
  const idx = (x, y) => (y * width + x) * 4;

  // Histogram-mode reference color over the WHOLE section (not just its
  // outer edge): background is the majority of pixels in any cell, so the
  // most common color bucket is robust against a handful of edge artifacts
  // (divider lines, label-text fringe, a character limb grazing the border)
  // that would otherwise skew a simple edge-pixel average.
  const hist = new Map();
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = idx(x, y);
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      hist.set(key, (hist.get(key) ?? 0) + 1);
    }
  }
  let bestKey = 0, bestCount = -1;
  for (const [key, count] of hist) {
    if (count > bestCount) { bestCount = count; bestKey = key; }
  }
  const refR = ((bestKey >> 10) & 31) << 3;
  const refG = ((bestKey >> 5) & 31) << 3;
  const refB = (bestKey & 31) << 3;

  const w = x1 - x0, h = y1 - y0;
  const visited = new Uint8Array(w * h);
  const removed = new Uint8Array(w * h);
  const stack = [];
  const pushSeed = (x, y) => {
    const lx = x - x0, ly = y - y0;
    if (lx < 0 || ly < 0 || lx >= w || ly >= h) return;
    if (!visited[ly * w + lx]) stack.push([x, y]);
  };

  const edgeStep = 3;
  for (let x = x0; x < x1; x += edgeStep) { pushSeed(x, y0); pushSeed(x, y1 - 1); }
  for (let y = y0; y < y1; y += edgeStep) { pushSeed(x0, y); pushSeed(x1 - 1, y); }
  for (let c = 1; c < cols; c++) {
    const gx = Math.round(x0 + (c * (x1 - x0)) / cols);
    for (let y = y0; y < y1; y += edgeStep) { pushSeed(gx - 1, y); pushSeed(gx, y); pushSeed(gx + 1, y); }
  }
  for (let r = 1; r < rows; r++) {
    const gy = Math.round(y0 + (r * (y1 - y0)) / rows);
    for (let x = x0; x < x1; x += edgeStep) { pushSeed(x, gy - 1); pushSeed(x, gy); pushSeed(x, gy + 1); }
  }

  while (stack.length) {
    const [x, y] = stack.pop();
    const lx = x - x0, ly = y - y0;
    if (visited[ly * w + lx]) continue;
    visited[ly * w + lx] = 1;
    const i = idx(x, y);
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (Math.max(Math.abs(r - refR), Math.abs(g - refG), Math.abs(b - refB)) > maxDrift) continue;
    removed[ly * w + lx] = 1;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < x0 || nx >= x1 || ny < y0 || ny >= y1) continue;
      const nlx = nx - x0, nly = ny - y0;
      if (visited[nly * w + nlx]) continue;
      const ni = idx(nx, ny);
      const step = Math.max(Math.abs(data[ni] - r), Math.abs(data[ni + 1] - g), Math.abs(data[ni + 2] - b));
      if (step <= stepTol) stack.push([nx, ny]);
    }
  }

  for (let ly = 0; ly < h; ly++) {
    for (let lx = 0; lx < w; lx++) {
      if (removed[ly * w + lx]) data[idx(x0 + lx, y0 + ly) + 3] = 0;
    }
  }
}

/**
 * Safety net for sliceGrid: flood-fills from the OUTPUT frame's own border
 * to mop up any background block that survived the main removal pass
 * (e.g. an enclosed pocket the grid-divider seeding didn't reach). The
 * character is always centered with padding, so anything touching the
 * frame's edge is background, never the subject.
 */
function cleanFrameBorder(frame, tol = 30) {
  const { width, height, data } = frame;
  const visited = new Uint8Array(width * height);
  const stack = [];
  for (let x = 0; x < width; x++) { stack.push([x, 0]); stack.push([x, height - 1]); }
  for (let y = 0; y < height; y++) { stack.push([0, y]); stack.push([width - 1, y]); }
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || x >= width || y < 0 || y >= height) continue;
    const li = y * width + x;
    if (visited[li]) continue;
    visited[li] = 1;
    const i = li * 4;
    if (data[i + 3] < 200) continue; // already transparent-ish, nothing to clean, don't spread further
    // background is neutral gray; character pixels are consistently far more colorful
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const sat = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
    if (sat > tol) continue; // saturated/colorful pixel — part of the subject, stop here
    data[i + 3] = 0;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
}

/**
 * Selects the subject's pixels within [x0,x1) x [y0,y1): the largest
 * connected component of alpha>150 pixels, PLUS any other component that
 * sits near it (same subject: e.g. a blade separated from its handle by a
 * thin gap in ink linework). A fragment bleeding in from a neighboring
 * cell (background not fully cleared between two tightly-packed
 * characters) lands far from the main blob and is excluded.
 *
 * Returns a per-pixel MASK of kept components, not just a bbox rectangle —
 * a bbox alone is unsafe here: merging in one small nearby fragment (e.g. a
 * stray antialiasing sliver) can widen the union rectangle enough to
 * re-cover an excluded neighboring component's pixels even though that
 * component itself was never selected, silently reintroducing the exact
 * "doubled character" bug a plain rectangular crop was meant to avoid.
 */
function selectSubjectMask(png, x0, y0, x1, y1, mergeDist = 22) {
  const { width, data } = png;
  const w = x1 - x0, h = y1 - y0;
  const labels = new Int32Array(w * h).fill(-1);
  const components = [];
  for (let sy = 0; sy < h; sy++) {
    for (let sx = 0; sx < w; sx++) {
      if (labels[sy * w + sx] !== -1) continue;
      const i0 = ((y0 + sy) * width + (x0 + sx)) * 4;
      if (data[i0 + 3] <= 150) {
        labels[sy * w + sx] = -2; // background, never a component
        continue;
      }
      const id = components.length;
      let bx0 = sx, bx1 = sx, by0 = sy, by1 = sy, size = 0;
      const stack = [[sx, sy]];
      labels[sy * w + sx] = id;
      while (stack.length) {
        const [cx, cy] = stack.pop();
        size++;
        if (cx < bx0) bx0 = cx;
        if (cx > bx1) bx1 = cx;
        if (cy < by0) by0 = cy;
        if (cy > by1) by1 = cy;
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          if (labels[ny * w + nx] !== -1) continue;
          const ni = ((y0 + ny) * width + (x0 + nx)) * 4;
          if (data[ni + 3] > 150) {
            labels[ny * w + nx] = id;
            stack.push([nx, ny]);
          } else {
            labels[ny * w + nx] = -2;
          }
        }
      }
      components.push({ id, bx0, bx1, by0, by1, size });
    }
  }
  if (components.length === 0) return null;
  components.sort((a, b) => b.size - a.size);
  const kept = [components[0]];
  const rectDist = (a, b) => {
    const dx = Math.max(a.bx0 - b.bx1, b.bx0 - a.bx1, 0);
    const dy = Math.max(a.by0 - b.by1, b.by0 - a.by1, 0);
    return Math.max(dx, dy);
  };
  // check every candidate against the FULL kept set (not a mutating union
  // rect) so a small kept fragment can never silently readmit a distant,
  // already-excluded component
  for (let i = 1; i < components.length; i++) {
    if (kept.some((k) => rectDist(k, components[i]) <= mergeDist)) kept.push(components[i]);
  }
  const keepIds = new Set(kept.map((k) => k.id));
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
  for (const k of kept) {
    bx0 = Math.min(bx0, k.bx0);
    bx1 = Math.max(bx1, k.bx1);
    by0 = Math.min(by0, k.by0);
    by1 = Math.max(by1, k.by1);
  }
  return { bx0: bx0 + x0, bx1: bx1 + x0, by0: by0 + y0, by1: by1 + y0, w, labels, keepIds };
}

/**
 * 2D version of sliceSection: divides [x0,x1] x [y0,y1] into cols x rows
 * uniform sub-cells (row-major order), content-bbox-crops each, and
 * centers into a shared (cellW,cellH) output frame. Call
 * removeBackgroundGrid on the same region first.
 */
function sliceGrid(png, sec, cols, rows, cellW, cellH, mergeDist = 22) {
  const srcCellW = (sec.x1 - sec.x0) / cols;
  const srcCellH = (sec.y1 - sec.y0) / rows;
  const frames = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx0 = Math.round(sec.x0 + c * srcCellW);
      const cx1 = Math.round(sec.x0 + (c + 1) * srcCellW);
      const cy0 = Math.round(sec.y0 + r * srcCellH);
      const cy1 = Math.round(sec.y0 + (r + 1) * srcCellH);
      const sel = selectSubjectMask(png, cx0, cy0, cx1, cy1, mergeDist);
      const frame = blank(cellW, cellH);
      if (sel) {
        const w = sel.bx1 - sel.bx0 + 1;
        const h = sel.by1 - sel.by0 + 1;
        const offX = Math.round((cellW - w) / 2);
        const offY = Math.round((cellH - h) / 2);
        blit(png, sel.bx0, sel.by0, w, h, frame, offX, offY);
        // mask out any pixel in the crop that belongs to an excluded
        // component (e.g. a neighboring cell's character bleeding into
        // this cell's bbox) — a plain rectangular blit would silently
        // re-include it even though it was never selected as the subject
        for (let ly = 0; ly < h; ly++) {
          for (let lx = 0; lx < w; lx++) {
            const srcX = sel.bx0 + lx - cx0, srcY = sel.by0 + ly - cy0;
            if (srcX < 0 || srcY < 0 || srcX >= sel.w || srcY >= (sel.labels.length / sel.w)) continue;
            const label = sel.labels[srcY * sel.w + srcX];
            if (label >= 0 && !sel.keepIds.has(label)) {
              const di = ((offY + ly) * frame.width + (offX + lx)) * 4;
              frame.data[di + 3] = 0;
            }
          }
        }
        cleanFrameBorder(frame);
      }
      frames.push(frame);
    }
  }
  return frames;
}

function framesToStrip(key, frames, outName) {
  const cellW = frames[0].width;
  const cellH = frames[0].height;
  const sheet = blank(cellW * frames.length, cellH);
  frames.forEach((f, i) => blit(f, 0, 0, cellW, cellH, sheet, i * cellW, 0));
  writePng(sheet, path.join(OUT, outName));
  manifest.textures[key] = {
    file: `sprites/gen/${outName}`,
    frameWidth: cellW,
    frameHeight: cellH,
    frames: frames.length,
  };
  console.log(`sliced ${key}: ${frames.length} frames @ ${cellW}x${cellH}`);
}

// -------------------------------------------------------------- survivor

const S = (p) => path.join(SRC, 'survivor', p);
packFrames('survivor-knife-idle', S('knife/idle'), 'survivor-knife-idle.png');
packFrames('survivor-knife-move', S('knife/move'), 'survivor-knife-move.png');
packFrames('survivor-knife-melee', S('knife/meleeattack'), 'survivor-knife-melee.png');
packFrames('survivor-handgun-idle', S('handgun/idle'), 'survivor-handgun-idle.png');
packFrames('survivor-handgun-move', S('handgun/move'), 'survivor-handgun-move.png');
packFrames('survivor-handgun-shoot', S('handgun/shoot'), 'survivor-handgun-shoot.png');
packFrames('survivor-handgun-reload', S('handgun/reload'), 'survivor-handgun-reload.png');
packFrames('survivor-rifle-idle', S('rifle/idle'), 'survivor-rifle-idle.png');
packFrames('survivor-rifle-move', S('rifle/move'), 'survivor-rifle-move.png');
packFrames('survivor-rifle-shoot', S('rifle/shoot'), 'survivor-rifle-shoot.png');
packFrames('survivor-rifle-reload', S('rifle/reload'), 'survivor-rifle-reload.png');
packFrames('survivor-shotgun-idle', S('shotgun/idle'), 'survivor-shotgun-idle.png');
packFrames('survivor-shotgun-move', S('shotgun/move'), 'survivor-shotgun-move.png');
packFrames('survivor-shotgun-shoot', S('shotgun/shoot'), 'survivor-shotgun-shoot.png');
packFrames('survivor-shotgun-reload', S('shotgun/reload'), 'survivor-shotgun-reload.png');
packFrames('feet-walk', S('feet/walk'), 'feet-walk.png');
packFrames('feet-idle', S('feet/idle'), 'feet-idle.png');

// -------------------------------------------------------------- monster1

const M1 = path.join(SRC, 'monsters', 'monster1');
{
  const files = fs.readdirSync(M1);
  const groups = { idle: [], move: [], attack: [] };
  for (const f of files) {
    const m = f.match(/^skeleton-(\w+)_\d+\.png$/);
    if (m && groups[m[1]]) groups[m[1]].push(f);
  }
  const tmp = path.join(OUT, '.m1tmp');
  for (const [anim, list] of Object.entries(groups)) {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    for (const f of list) fs.copyFileSync(path.join(M1, f), path.join(tmp, f));
    packFrames(`monster1-${anim}`, tmp, `monster1-${anim}.png`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

// -------------------------------------------------- monster2-5, boss1-2

copyGridSheet('monster2', path.join(SRC, 'monsters/monster2/monster2.png'), 'monster2.png');
copyGridSheet('monster3', path.join(SRC, 'monsters/monster3/monster3.png'), 'monster3.png');
copyGridSheet('monster4', path.join(SRC, 'monsters/monster4/monster4.png'), 'monster4.png');
copyGridSheet('monster5', path.join(SRC, 'monsters/monster5/monster5.png'), 'monster5.png');
copyGridSheet('boss1', path.join(SRC, 'bosses/boss1/boss_spritesheet.png'), 'boss1.png');
copyGridSheet('boss2', path.join(SRC, 'bosses/boss2/boss2.png'), 'boss2.png');

// ------------------------------------------------------------- monster6

{
  console.log('slicing monster6...');
  const png = readPng(path.join(SRC, 'monsters/monster6/monster6.png'));
  chromaKey(png, 20);
  // Hand-measured row sections (y-ranges exclude the text labels).
  const sections = {
    idle: { y0: 33, y1: 150 },
    move: { y0: 190, y1: 320 },
    attack: { y0: 574, y1: 705 },
    death: { y0: 912, y1: 1024 },
  };
  const cellW = 112;
  const cellH = Math.max(...Object.values(sections).map((s) => s.y1 - s.y0)) + 4;
  for (const [anim, sec] of Object.entries(sections)) {
    const frames = sliceSection(png, { ...sec, x0: 0, x1: png.width }, 8, cellW, cellH);
    framesToStrip(`monster6-${anim}`, frames, `monster6-${anim}.png`);
  }
}

// ---------------------------------------------------------------- boss3
//
// v3 sheet (1920x1440, real PNG alpha — no chroma-key/flood-fill needed at
// all, background pixels are already fully transparent). Clean 8x6 grid, one
// animation per row, 8 frames each, same flat-shaded robot design as v2 (just
// more frames per animation):
//   row 0 idle / row 1 move / row 2 attack (scythe swing) /
//   row 3 attack2 (tentacle lash) / row 4 hurt (flash) / row 5 death
{
  console.log('slicing boss3 (v3 sheet)...');
  const png = readPng(path.join(SRC, 'bosses/boss3/boss3.png'));
  // gutter beyond the largest measured content bbox (172x147, the scythe
  // swing frame) so flipX bilinear filtering can't bleed a neighbor frame in
  const cellW = 195;
  const cellH = 175;
  const cols = 8;
  const rowH = png.height / 6;
  const cut = (r) => sliceGrid(png, { x0: 0, x1: png.width, y0: Math.round(r * rowH), y1: Math.round((r + 1) * rowH) }, cols, 1, cellW, cellH, 10);
  framesToStrip('boss3-idle', cut(0), 'boss3-idle.png');
  framesToStrip('boss3-move', cut(1), 'boss3-move.png');
  framesToStrip('boss3-attack', cut(2), 'boss3-attack.png');
  framesToStrip('boss3-attack2', cut(3), 'boss3-attack2.png');
  framesToStrip('boss3-hurt', cut(4), 'boss3-hurt.png');
  framesToStrip('boss3-death', cut(5), 'boss3-death.png');
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`\nmanifest written with ${Object.keys(manifest.textures).length} textures`);
