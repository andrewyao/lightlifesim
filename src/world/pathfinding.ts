export interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface Grid {
  half: number;
  cell: number;
  n: number;
  blocked: Uint8Array;
}

export function makeGrid(half: number, rects: Rect[], cell = 0.5, pad = 0.25): Grid {
  const n = Math.ceil((half * 2) / cell);
  const blocked = new Uint8Array(n * n);
  for (const r of rects) {
    const x0 = toCell(r.x - r.w / 2 - pad, half, cell, n);
    const x1 = toCell(r.x + r.w / 2 + pad, half, cell, n);
    const z0 = toCell(r.z - r.d / 2 - pad, half, cell, n);
    const z1 = toCell(r.z + r.d / 2 + pad, half, cell, n);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) blocked[j * n + i] = 1;
  }
  return { half, cell, n, blocked };
}

function toCell(v: number, half: number, cell: number, n: number) {
  return Math.max(0, Math.min(n - 1, Math.floor((v + half) / cell)));
}

const center = (g: Grid, i: number) => -g.half + (i + 0.5) * g.cell;

function nearestFree(g: Grid, i: number, j: number): [number, number] {
  if (!g.blocked[j * g.n + i]) return [i, j];
  for (let r = 1; r < g.n; r++)
    for (let di = -r; di <= r; di++)
      for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di;
        const b = j + dj;
        if (a >= 0 && b >= 0 && a < g.n && b < g.n && !g.blocked[b * g.n + a]) return [a, b];
      }
  return [i, j];
}

/** A* over 8-connected cells, then string-pulled. Returns world-space [x, z] waypoints ending at the exact goal. */
export function findPath(g: Grid, from: [number, number], to: [number, number]): [number, number][] {
  const [si, sj] = nearestFree(g, toCell(from[0], g.half, g.cell, g.n), toCell(from[1], g.half, g.cell, g.n));
  const [gi, gj] = nearestFree(g, toCell(to[0], g.half, g.cell, g.n), toCell(to[1], g.half, g.cell, g.n));
  const n = g.n;
  const start = sj * n + si;
  const goal = gj * n + gi;
  const gScore = new Float32Array(n * n).fill(Infinity);
  const came = new Int32Array(n * n).fill(-1);
  const open: number[] = [start];
  const f = new Float32Array(n * n).fill(Infinity);
  gScore[start] = 0;
  f[start] = 0;
  const closed = new Uint8Array(n * n);
  let best = start;
  let bestH = Math.hypot(si - gi, sj - gj);
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    closed[cur] = 1;
    const ci = cur % n;
    const cj = (cur / n) | 0;
    const hCur = Math.hypot(ci - gi, cj - gj);
    if (hCur < bestH) {
      bestH = hCur;
      best = cur;
    }
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const a = ci + di;
        const b = cj + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const nb = b * n + a;
        if (g.blocked[nb] || closed[nb]) continue;
        if (di && dj && (g.blocked[cj * n + a] || g.blocked[b * n + ci])) continue;
        const cost = gScore[cur] + (di && dj ? 1.4142 : 1);
        if (cost < gScore[nb]) {
          if (gScore[nb] === Infinity) open.push(nb);
          gScore[nb] = cost;
          came[nb] = cur;
          f[nb] = cost + Math.hypot(a - gi, b - gj);
        }
      }
  }
  // Unreachable goal: walk to the closest cell we could reach instead of through furniture.
  const reached = goal === start || came[goal] !== -1;
  const end = reached ? goal : best;
  const cells: number[] = [];
  for (let c = end; c !== -1 && c !== start; c = came[c]) cells.push(c);
  cells.reverse();
  const pts: [number, number][] = cells.map((c) => [center(g, c % n), center(g, (c / n) | 0)]);
  const toCellIdx = toCell(to[1], g.half, g.cell, g.n) * g.n + toCell(to[0], g.half, g.cell, g.n);
  if (reached && !g.blocked[toCellIdx]) pts.push(to);
  if (!pts.length) return [];
  return smooth(g, from, pts);
}

function clear(g: Grid, a: [number, number], b: [number, number]): boolean {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (g.cell * 0.5));
  for (let k = 1; k < steps; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / steps;
    const z = a[1] + ((b[1] - a[1]) * k) / steps;
    if (g.blocked[toCell(z, g.half, g.cell, g.n) * g.n + toCell(x, g.half, g.cell, g.n)]) return false;
  }
  return true;
}

function smooth(g: Grid, from: [number, number], pts: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  let anchor = from;
  let k = 0;
  while (k < pts.length) {
    let far = k;
    for (let m = pts.length - 1; m > k; m--)
      if (clear(g, anchor, pts[m])) {
        far = m;
        break;
      }
    out.push(pts[far]);
    anchor = pts[far];
    k = far + 1;
  }
  return out;
}

export function isBlocked(g: Grid, x: number, z: number): boolean {
  if (Math.abs(x) > g.half - 0.3 || Math.abs(z) > g.half - 0.3) return true;
  return g.blocked[toCell(z, g.half, g.cell, g.n) * g.n + toCell(x, g.half, g.cell, g.n)] === 1;
}

/** Yaw-relative WASD direction to a world-space unit vector. */
export function steerDir(yaw: number, fwd: number, right: number): [number, number] {
  const x = -Math.sin(yaw) * fwd + Math.cos(yaw) * right;
  const z = -Math.cos(yaw) * fwd - Math.sin(yaw) * right;
  const len = Math.hypot(x, z) || 1;
  return [x / len, z / len];
}
