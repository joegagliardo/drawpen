import { interpolateWidthSettings } from '../constants.js';
import { calculateCanvasTextWidth } from './general.js';
import { createVectorPrototypeDefs } from './handwritingPrototypes.js';

const GRID_SIZE = 32;
const INNER_SIZE = 24;
const STROKE_RADIUS = 1.45;
const HOG_GRID = 7;
const ZONE_GRID = 8;
const RECOGNITION_THRESHOLD = 0.72;

// Letters whose uppercase and lowercase shapes are visually identical in isolation
const CASE_AMBIGUOUS_LETTERS = new Set(['c', 'k', 'o', 'p', 's', 'u', 'v', 'w', 'x', 'z']);

export function computeStrokesBBox(strokes) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const stroke of strokes) {
    for (const [x, y] of stroke) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }

  const width = maxX - minX;
  const height = maxY - minY;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function mergeBBoxes(a, b) {
  const minX = Math.min(a.minX, b.minX);
  const minY = Math.min(a.minY, b.minY);
  const maxX = Math.max(a.maxX, b.maxX);
  const maxY = Math.max(a.maxY, b.maxY);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function shouldMergeStrokeWithCluster(clusterBBox, strokeBBox, currentStrokeCount) {
  if (currentStrokeCount >= 5) return false;

  const combined = mergeBBoxes(clusterBBox, strokeBBox);
  const maxDim = Math.max(clusterBBox.width, clusterBBox.height, strokeBBox.width, strokeBBox.height, 36);

  if (combined.height > 15 && combined.width / combined.height > 1.85) {
    return false;
  }

  const padX = Math.max(12, Math.min(28, maxDim * 0.22));
  const padY = Math.max(14, Math.min(34, maxDim * 0.28));

  const overlapsX = strokeBBox.minX <= clusterBBox.maxX + padX && strokeBBox.maxX >= clusterBBox.minX - padX;
  const overlapsY = strokeBBox.minY <= clusterBBox.maxY + padY && strokeBBox.maxY >= clusterBBox.minY - padY;
  if (overlapsX && overlapsY) {
    return true;
  }

  const vertPad = Math.max(24, maxDim * 0.52);
  const horizAlignPad = Math.max(14, Math.max(clusterBBox.width, strokeBBox.width) * 0.45);
  const alignedX = strokeBBox.minX <= clusterBBox.maxX + horizAlignPad && strokeBBox.maxX >= clusterBBox.minX - horizAlignPad;
  const closeY = strokeBBox.minY <= clusterBBox.maxY + vertPad && strokeBBox.maxY >= clusterBBox.minY - vertPad;
  if (alignedX && closeY) {
    return true;
  }

  const isClusterTall = clusterBBox.height > 20 && clusterBBox.width < clusterBBox.height * 0.45;
  const isStrokeTall = strokeBBox.height > 20 && strokeBBox.width < strokeBBox.height * 0.45;
  if (isClusterTall && isStrokeTall && currentStrokeCount === 1) {
    const hGap = Math.max(strokeBBox.minX - clusterBBox.maxX, clusterBBox.minX - strokeBBox.maxX);
    const sameRow = Math.abs(clusterBBox.cy - strokeBBox.cy) < maxDim * 0.35;
    if (sameRow && hGap >= 0 && hGap < maxDim * 0.85) {
      return true;
    }
  }

  return false;
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function computePathLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return len;
}

function rotateStrokes(strokes, deg) {
  if (deg === 0) return strokes;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const bbox = computeStrokesBBox(strokes);
  return strokes.map((stroke) =>
    stroke.map(([x, y]) => {
      const dx = x - bbox.cx;
      const dy = y - bbox.cy;
      return [bbox.cx + dx * cos - dy * sin, bbox.cy + dx * sin + dy * cos];
    })
  );
}


function rasterizeStrokes(strokes, strokeRadius = STROKE_RADIUS) {
  const bbox = computeStrokesBBox(strokes);
  const maxDim = Math.max(bbox.width, bbox.height, 1e-3);
  const scale = INNER_SIZE / maxDim;
  const grid = new Float32Array(GRID_SIZE * GRID_SIZE);

  const normStrokes = strokes.map((stroke) =>
    stroke.map(([x, y]) => [
      (x - bbox.cx) * scale + GRID_SIZE / 2,
      (y - bbox.cy) * scale + GRID_SIZE / 2,
    ])
  );

  const outerR = strokeRadius + 0.9;

  for (const stroke of normStrokes) {
    if (stroke.length === 0) continue;

    if (stroke.length === 1) {
      const [px, py] = stroke[0];
      const x0 = Math.max(0, Math.floor(px - outerR));
      const x1 = Math.min(GRID_SIZE - 1, Math.ceil(px + outerR));
      const y0 = Math.max(0, Math.floor(py - outerR));
      const y1 = Math.min(GRID_SIZE - 1, Math.ceil(py + outerR));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
          const v = Math.max(0, Math.min(1, strokeRadius + 0.5 - d));
          const idx = y * GRID_SIZE + x;
          if (v > grid[idx]) grid[idx] = v;
        }
      }
      continue;
    }

    for (let i = 0; i < stroke.length - 1; i++) {
      const [ax, ay] = stroke[i];
      const [bx, by] = stroke[i + 1];
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - outerR));
      const x1 = Math.min(GRID_SIZE - 1, Math.ceil(Math.max(ax, bx) + outerR));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - outerR));
      const y1 = Math.min(GRID_SIZE - 1, Math.ceil(Math.max(ay, by) + outerR));

      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5;
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const d = Math.sqrt(pointToSegmentDistSq(px, py, ax, ay, bx, by));
          const v = Math.max(0, Math.min(1, strokeRadius + 0.5 - d));
          const idx = y * GRID_SIZE + x;
          if (v > grid[idx]) grid[idx] = v;
        }
      }
    }
  }

  return grid;
}

function edt1D(f, n, out) {
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;

  for (let q = 1; q < n; q++) {
    let s;
    while (true) {
      const r = v[k];
      s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * (q - r));
      if (k > 0 && s <= z[k]) k--;
      else break;
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const diff = q - v[k];
    out[q] = diff * diff + f[v[k]];
  }
}

function computeDistanceTransform(grid) {
  const INF = 1e9;
  const temp = new Float32Array(GRID_SIZE * GRID_SIZE);
  const dist = new Float32Array(GRID_SIZE * GRID_SIZE);
  const colIn = new Float32Array(GRID_SIZE);
  const colOut = new Float32Array(GRID_SIZE);
  const rowIn = new Float32Array(GRID_SIZE);
  const rowOut = new Float32Array(GRID_SIZE);

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      colIn[y] = grid[y * GRID_SIZE + x] >= 0.35 ? 0 : INF;
    }
    edt1D(colIn, GRID_SIZE, colOut);
    for (let y = 0; y < GRID_SIZE; y++) temp[y * GRID_SIZE + x] = colOut[y];
  }

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) rowIn[x] = temp[y * GRID_SIZE + x];
    edt1D(rowIn, GRID_SIZE, rowOut);
    for (let x = 0; x < GRID_SIZE; x++) dist[y * GRID_SIZE + x] = Math.sqrt(rowOut[x]);
  }

  return dist;
}

function extractInkIndices(grid) {
  const indices = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] >= 0.35) indices.push(i);
  }
  return new Uint16Array(indices);
}

function extractDirectionalHOG(grid) {
  const bins = 4;
  const feat = new Float32Array(HOG_GRID * HOG_GRID * bins);

  for (let y = 1; y < GRID_SIZE - 1; y++) {
    const gyCoord = (y / GRID_SIZE) * HOG_GRID - 0.5;
    const cy0 = Math.max(0, Math.min(HOG_GRID - 1, Math.floor(gyCoord)));
    const cy1 = Math.min(HOG_GRID - 1, cy0 + 1);
    const wy1 = Math.max(0, Math.min(1, gyCoord - cy0));
    const wy0 = 1 - wy1;

    for (let x = 1; x < GRID_SIZE - 1; x++) {
      const tl = grid[(y - 1) * GRID_SIZE + (x - 1)];
      const tc = grid[(y - 1) * GRID_SIZE + x];
      const tr = grid[(y - 1) * GRID_SIZE + (x + 1)];
      const ml = grid[y * GRID_SIZE + (x - 1)];
      const mr = grid[y * GRID_SIZE + (x + 1)];
      const bl = grid[(y + 1) * GRID_SIZE + (x - 1)];
      const bc = grid[(y + 1) * GRID_SIZE + x];
      const br = grid[(y + 1) * GRID_SIZE + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.hypot(gx, gy);
      if (mag < 1e-4) continue;

      let angle = Math.atan2(gy, gx) + Math.PI / 2;
      if (angle < 0) angle += Math.PI;
      if (angle >= Math.PI) angle -= Math.PI;

      const binFloat = (angle / Math.PI) * bins;
      const b0 = Math.floor(binFloat) % bins;
      const b1 = (b0 + 1) % bins;
      const wb1 = binFloat - Math.floor(binFloat);
      const wb0 = 1 - wb1;

      const gxCoord = (x / GRID_SIZE) * HOG_GRID - 0.5;
      const cx0 = Math.max(0, Math.min(HOG_GRID - 1, Math.floor(gxCoord)));
      const cx1 = Math.min(HOG_GRID - 1, cx0 + 1);
      const wx1 = Math.max(0, Math.min(1, gxCoord - cx0));
      const wx0 = 1 - wx1;

      const cells = [
        [cy0, cx0, wy0 * wx0],
        [cy0, cx1, wy0 * wx1],
        [cy1, cx0, wy1 * wx0],
        [cy1, cx1, wy1 * wx1],
      ];

      for (const [cy, cx, w] of cells) {
        const base = (cy * HOG_GRID + cx) * bins;
        feat[base + b0] += mag * w * wb0;
        feat[base + b1] += mag * w * wb1;
      }
    }
  }

  let normSq = 0;
  for (let i = 0; i < feat.length; i++) normSq += feat[i] * feat[i];
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < feat.length; i++) feat[i] /= norm;

  return feat;
}

function extractZoneDensity(grid) {
  const kernel = [0.06136, 0.24477, 0.38774, 0.24477, 0.06136];
  const half = 2;
  const tmp = new Float32Array(GRID_SIZE * GRID_SIZE);
  const blurred = new Float32Array(GRID_SIZE * GRID_SIZE);

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      let sum = 0;
      for (let k = -half; k <= half; k++) {
        const sx = Math.max(0, Math.min(GRID_SIZE - 1, x + k));
        sum += grid[y * GRID_SIZE + sx] * kernel[k + half];
      }
      tmp[y * GRID_SIZE + x] = sum;
    }
  }

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      let sum = 0;
      for (let k = -half; k <= half; k++) {
        const sy = Math.max(0, Math.min(GRID_SIZE - 1, y + k));
        sum += tmp[sy * GRID_SIZE + x] * kernel[k + half];
      }
      blurred[y * GRID_SIZE + x] = sum;
    }
  }

  const step = GRID_SIZE / ZONE_GRID;
  const zones = new Float32Array(ZONE_GRID * ZONE_GRID);
  for (let zy = 0; zy < ZONE_GRID; zy++) {
    for (let zx = 0; zx < ZONE_GRID; zx++) {
      let sum = 0;
      for (let dy = 0; dy < step; dy++) {
        for (let dx = 0; dx < step; dx++) {
          sum += blurred[(zy * step + dy) * GRID_SIZE + (zx * step + dx)];
        }
      }
      zones[zy * ZONE_GRID + zx] = sum;
    }
  }

  let normSq = 0;
  for (let i = 0; i < zones.length; i++) normSq += zones[i] * zones[i];
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < zones.length; i++) zones[i] /= norm;

  return zones;
}

function analyzeTopology(grid) {
  const visitedBg = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const queue = new Int32Array(GRID_SIZE * GRID_SIZE);
  const holes = [];

  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
    if (grid[i] >= 0.35 || visitedBg[i]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visitedBg[i] = 1;

    let touchesBorder = false;
    let count = 0;
    let sumX = 0;
    let sumY = 0;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % GRID_SIZE;
      const y = (idx - x) / GRID_SIZE;
      if (x === 0 || y === 0 || x === GRID_SIZE - 1 || y === GRID_SIZE - 1) {
        touchesBorder = true;
      }
      count++;
      sumX += x;
      sumY += y;

      const neighbors = [
        x > 0 ? idx - 1 : -1,
        x < GRID_SIZE - 1 ? idx + 1 : -1,
        y > 0 ? idx - GRID_SIZE : -1,
        y < GRID_SIZE - 1 ? idx + GRID_SIZE : -1,
      ];
      for (const n of neighbors) {
        if (n >= 0 && !visitedBg[n] && grid[n] < 0.35) {
          visitedBg[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    if (!touchesBorder && count >= 4) {
      holes.push({
        area: count,
        cx: sumX / count / GRID_SIZE,
        cy: sumY / count / GRID_SIZE,
      });
    }
  }

  const visitedFg = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const components = [];

  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
    if (grid[i] < 0.35 || visitedFg[i]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visitedFg[i] = 1;

    let count = 0;
    let minY = GRID_SIZE;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % GRID_SIZE;
      const y = (idx - x) / GRID_SIZE;
      count++;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sumX += x;
      sumY += y;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= GRID_SIZE) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= GRID_SIZE || (dx === 0 && dy === 0)) continue;
          const n = ny * GRID_SIZE + nx;
          if (!visitedFg[n] && grid[n] >= 0.35) {
            visitedFg[n] = 1;
            queue[tail++] = n;
          }
        }
      }
    }

    components.push({
      area: count,
      minY,
      maxY,
      cx: sumX / count / GRID_SIZE,
      cy: sumY / count / GRID_SIZE,
    });
  }

  let hasTopDot = false;
  if (components.length === 2) {
    components.sort((a, b) => a.area - b.area);
    const [small, large] = components;
    if (small.area <= large.area * 0.32 && small.maxY <= large.minY + 2 && small.cy < 0.38) {
      hasTopDot = true;
    }
  }

  return {
    holeCount: holes.length,
    holes,
    componentCount: components.length,
    hasTopDot,
  };
}

function buildFeatureBundle(grid, aspectRatio) {
  return {
    hog: extractDirectionalHOG(grid),
    zone: extractZoneDensity(grid),
    dist: computeDistanceTransform(grid),
    ink: extractInkIndices(grid),
    topo: analyzeTopology(grid),
    aspectRatio,
  };
}

function dotProduct(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function computeSymmetricChamferScore(featA, featB) {
  if (featA.ink.length === 0 || featB.ink.length === 0) return 0;

  let forward = 0;
  for (let i = 0; i < featA.ink.length; i++) forward += featB.dist[featA.ink[i]];
  forward /= featA.ink.length;

  let backward = 0;
  for (let i = 0; i < featB.ink.length; i++) backward += featA.dist[featB.ink[i]];
  backward /= featB.ink.length;

  return Math.exp(-(0.5 * (forward + backward)) / 2.25);
}


function buildFontPrototypes() {
  if (typeof document === 'undefined') return [];

  try {
    const canvas = document.createElement('canvas');
    const size = 96;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabdefghijmnqrtuy';
    const fontPrototypes = [];

    for (const ch of chars) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '68px Excalifont, sans-serif';
      ctx.fillText(ch, size / 2, size / 2);

      const img = ctx.getImageData(0, 0, size, size).data;

      let minX = size, minY = size, maxX = -1, maxY = -1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (img[(y * size + x) * 4 + 3] > 32) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) continue;

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspectRatio = bw / bh;
      const scale = INNER_SIZE / Math.max(bw, bh);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;

      const grid = new Float32Array(GRID_SIZE * GRID_SIZE);
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        const sy = (gy + 0.5 - GRID_SIZE / 2) / scale + cy;
        if (sy < 0 || sy >= size - 1) continue;
        const y0 = Math.floor(sy);
        const fy = sy - y0;

        for (let gx = 0; gx < GRID_SIZE; gx++) {
          const sx = (gx + 0.5 - GRID_SIZE / 2) / scale + cx;
          if (sx < 0 || sx >= size - 1) continue;
          const x0 = Math.floor(sx);
          const fx = sx - x0;

          const a00 = img[(y0 * size + x0) * 4 + 3] / 255;
          const a10 = img[(y0 * size + x0 + 1) * 4 + 3] / 255;
          const a01 = img[((y0 + 1) * size + x0) * 4 + 3] / 255;
          const a11 = img[((y0 + 1) * size + x0 + 1) * 4 + 3] / 255;

          grid[gy * GRID_SIZE + gx] =
            a00 * (1 - fx) * (1 - fy) +
            a10 * fx * (1 - fy) +
            a01 * (1 - fx) * fy +
            a11 * fx * fy;
        }
      }

      fontPrototypes.push({
        char: ch,
        source: 'font',
        tilt: 0,
        features: buildFeatureBundle(grid, aspectRatio),
      });
    }

    return fontPrototypes;
  } catch {
    return [];
  }
}

let cachedPrototypes = null;
let fontPrototypesLoaded = false;

function getPrototypes() {
  if (!cachedPrototypes) {
    cachedPrototypes = [];
    const defs = createVectorPrototypeDefs();
    const tiltAngles = [-10, 0, 10];

    for (const def of defs) {
      for (const angle of tiltAngles) {
        const tilted = rotateStrokes(def.strokes, angle);
        const bbox = computeStrokesBBox(tilted);
        const aspect = Math.max(bbox.width, 0.08) / Math.max(bbox.height, 0.08);
        const grid = rasterizeStrokes(tilted, STROKE_RADIUS);
        cachedPrototypes.push({
          char: def.char,
          source: 'vector',
          tilt: angle,
          features: buildFeatureBundle(grid, aspect),
        });
      }
    }
  }

  if (!fontPrototypesLoaded && typeof document !== 'undefined') {
    const fontReady = !document.fonts || document.fonts.check('48px Excalifont');
    if (fontReady) {
      const fontProtos = buildFontPrototypes();
      if (fontProtos.length > 0) {
        cachedPrototypes.push(...fontProtos);
        fontPrototypesLoaded = true;
      }
    }
  }

  return cachedPrototypes;
}


function isLikelyNonLetter(strokes, bbox) {
  if (!strokes || strokes.length === 0 || strokes.length > 5) return true;

  const maxDim = Math.max(bbox.width, bbox.height);
  if (maxDim < 18 || maxDim > 450) return true;

  if (bbox.height < 14 || bbox.width / Math.max(bbox.height, 1) > 2.35) {
    return true;
  }

  let totalPathLen = 0;
  for (const stroke of strokes) {
    totalPathLen += computePathLength(stroke);
  }
  if (totalPathLen < 16) return true;
  if (totalPathLen / maxDim > 8.5) return true;

  if (strokes.length === 1 && strokes[0].length >= 2) {
    const pts = strokes[0];
    const start = pts[0];
    const end = pts[pts.length - 1];
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const directDist = Math.hypot(dx, dy);
    const straightness = directDist / Math.max(totalPathLen, 1);

    if (straightness > 0.93) {
      const angleFromVertical = Math.abs(Math.atan2(Math.abs(dx), Math.abs(dy))) * (180 / Math.PI);
      if (angleFromVertical > 16) return true;
      if (bbox.height > 220) return true;
    }
  }

  return false;
}

function scoreAgainstPrototype(inputFeat, proto) {
  const protoFeat = proto.features;
  const hogScore = dotProduct(inputFeat.hog, protoFeat.hog);
  const chamferScore = computeSymmetricChamferScore(inputFeat, protoFeat);
  const zoneScore = dotProduct(inputFeat.zone, protoFeat.zone);

  let score = 0.44 * hogScore + 0.36 * chamferScore + 0.20 * zoneScore;

  const inHoles = inputFeat.topo.holeCount;
  const prHoles = protoFeat.topo.holeCount;

  if (inHoles === prHoles) {
    if (prHoles >= 1) {
      score += 0.04;
      if (inHoles === 1 && prHoles === 1) {
        const dy = Math.abs(inputFeat.topo.holes[0].cy - protoFeat.topo.holes[0].cy);
        const dx = Math.abs(inputFeat.topo.holes[0].cx - protoFeat.topo.holes[0].cx);
        if (dx + dy < 0.22) score += 0.03;
        else if (dx + dy > 0.45) score -= 0.06;
      }
    }
  } else {
    const diff = Math.abs(inHoles - prHoles);
    const openLoopTolerant = 'AaBbDdEeGgPpQqRr'.includes(proto.char);
    score -= (openLoopTolerant ? 0.045 : 0.075) * Math.min(diff, 2);
  }

  if (inputFeat.topo.hasTopDot) {
    if (proto.char === 'i' || proto.char === 'j') score += 0.09;
    else if (proto.char === 'I' || proto.char === 'l' || proto.char === 'J') score -= 0.08;
  } else if (proto.char === 'i' || proto.char === 'j') {
    score -= 0.11;
  }

  const logAspectDiff = Math.abs(
    Math.log(Math.max(inputFeat.aspectRatio, 0.12) / Math.max(protoFeat.aspectRatio, 0.12))
  );
  if (logAspectDiff > 0.55) {
    score -= Math.min(0.16, (logAspectDiff - 0.55) * 0.11);
  }

  if (proto.source === 'vector' && proto.tilt === 0) {
    score += 0.005;
  }

  return score;
}


function resolveAmbiguousCase(char, bbox, options = {}) {
  const lower = char.toLowerCase();
  if (!CASE_AMBIGUOUS_LETTERS.has(lower)) {
    return char;
  }

  const { nearbyTextFigures = [], widthIndex = 1 } = options;
  let bestNeighbor = null;
  let bestDist = Infinity;

  for (const fig of nearbyTextFigures) {
    if (!fig || fig.type !== 'text' || !fig.text || !fig.points || !fig.points[0]) continue;
    const figX = fig.points[0][0];
    const figY = fig.points[0][1];
    const figW = (fig.width || 20) * (fig.scale || 1);
    const figH = (fig.height || 30) * (fig.scale || 1);
    const figRight = figX + figW;
    const figCy = figY + figH / 2;

    const horizGap = bbox.minX - figRight;
    const sameLine = Math.abs(figCy - bbox.cy) < Math.max(figH, bbox.height) * 0.85;

    if (sameLine && horizGap >= -figW * 0.3 && horizGap < Math.max(figH, bbox.height) * 2.5) {
      const dist = Math.abs(horizGap);
      if (dist < bestDist) {
        bestDist = dist;
        bestNeighbor = { fig, figH };
      }
    }
  }

  if (bestNeighbor) {
    const lastChar = bestNeighbor.fig.text.trim().slice(-1);
    if (lastChar >= 'a' && lastChar <= 'z') return lower;
    if (lastChar >= 'A' && lastChar <= 'Z') {
      return bbox.height < bestNeighbor.figH * 0.72 ? lower : lower.toUpperCase();
    }
  }

  const widthInfo = interpolateWidthSettings(widthIndex);
  return bbox.height < widthInfo.font_size * 0.65 ? lower : lower.toUpperCase();
}

export function recognizeHanddrawnLetter(strokes, options = {}) {
  const bbox = computeStrokesBBox(strokes);
  if (isLikelyNonLetter(strokes, bbox)) {
    return null;
  }

  const aspectRatio = Math.max(bbox.width, 4) / Math.max(bbox.height, 4);
  const grid = rasterizeStrokes(strokes, STROKE_RADIUS);
  const inputFeat = buildFeatureBundle(grid, aspectRatio);
  const prototypes = getPrototypes();

  const bestByChar = new Map();
  for (const proto of prototypes) {
    const score = scoreAgainstPrototype(inputFeat, proto);
    const prev = bestByChar.get(proto.char);
    if (prev === undefined || score > prev) {
      bestByChar.set(proto.char, score);
    }
  }

  let bestChar = null;
  let bestScore = -Infinity;
  for (const [ch, score] of bestByChar.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestChar = ch;
    }
  }

  const threshold = options.threshold ?? RECOGNITION_THRESHOLD;
  if (!bestChar || bestScore < threshold) {
    return null;
  }

  const finalChar = resolveAmbiguousCase(bestChar, bbox, options);

  return {
    char: finalChar,
    confidence: Math.min(1, Math.max(0, bestScore)),
    bbox,
  };
}

export function computeTextPlacementForBBox(char, bbox, widthIndex) {
  const widthInfo = interpolateWidthSettings(widthIndex);
  const fontSize = widthInfo.font_size;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const yComp = dpr > 1
    ? widthInfo.font_y_offset_compensation_retina
    : widthInfo.font_y_offset_compensation;

  const [textWidth, textHeight] = calculateCanvasTextWidth(char, widthIndex);

  let glyphHeight = fontSize * 0.72;
  let glyphCenterX = textWidth / 2;
  let glyphCenterY = yComp + fontSize * 0.5;

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = `${fontSize}px Excalifont`;
      ctx.textBaseline = 'top';
      const metrics = ctx.measureText(char);

      const ascent = metrics.actualBoundingBoxAscent;
      const descent = metrics.actualBoundingBoxDescent;
      const left = metrics.actualBoundingBoxLeft;
      const right = metrics.actualBoundingBoxRight;

      if (Number.isFinite(ascent) && Number.isFinite(descent) && ascent + descent > 0) {
        glyphHeight = ascent + descent;
        glyphCenterY = yComp + (descent - ascent) / 2;
      }
      if (Number.isFinite(left) && Number.isFinite(right) && left + right > 0) {
        glyphCenterX = (right - left) / 2;
      }
    }
  }

  const targetHeight = Math.max(bbox.height, 22);
  let scale = targetHeight / Math.max(glyphHeight, 1);

  if (bbox.width > 12 && textWidth * scale > bbox.width * 2.2) {
    scale = (bbox.width * 2.2) / Math.max(textWidth, 1);
  }
  scale = Math.max(0.35, Math.min(6.0, scale));

  return {
    startAt: [bbox.cx - glyphCenterX * scale, bbox.cy - glyphCenterY * scale],
    scale,
    width: textWidth,
    height: textHeight,
  };
}

