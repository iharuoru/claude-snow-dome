'use strict';
// Topology optimisation of the bridge, run live: plane-stress finite elements,
// banded Cholesky, SIMP with a density filter (the method used for the film).
class Topo {
  constructor(nx = 120, ny = 30) {
    this.nx = nx; this.ny = ny; const N = this.N = 2 * (nx + 1) * (ny + 1), B = this.B = 2 * (ny + 2) + 1; this.W = B + 1;
    this.K = new Float64Array(N * this.W); this.u = new Float64Array(N); this.ne = nx * ny;
    const nu = this.nu = .3, k = [1 / 2 - nu / 6, 1 / 8 + nu / 8, -1 / 4 - nu / 12, -1 / 8 + 3 * nu / 8, -1 / 4 + nu / 12, -1 / 8 - nu / 8, nu / 6, 1 / 8 - 3 * nu / 8].map(x => x / (1 - nu * nu));
    this.KE = Float64Array.from([0, 1, 2, 3, 4, 5, 6, 7, 1, 0, 7, 6, 5, 4, 3, 2, 2, 7, 0, 5, 6, 3, 4, 1, 3, 6, 5, 0, 7, 2, 1, 4, 4, 5, 6, 7, 0, 1, 2, 3, 5, 4, 3, 2, 1, 0, 7, 6, 6, 3, 4, 1, 2, 7, 0, 5, 7, 2, 1, 4, 3, 6, 5, 0].map(i => k[i]));
    this.el = new Int32Array(this.ne * 8); const nd = this.nd = (i, j) => (ny + 1) * i + j;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) [nd(i, j + 1), nd(i + 1, j + 1), nd(i + 1, j), nd(i, j)].forEach((n, a) => { const o = (i * ny + j) * 8 + a * 2; this.el[o] = 2 * n; this.el[o + 1] = 2 * n + 1; });
    this.fix = []; for (let i = 0; i <= nx; i++) if (i <= 4 || i >= nx - 4) this.fix.push(2 * nd(i, ny), 2 * nd(i, ny) + 1);
    this.fix.push(1, 2 * nd(nx, 0) + 1); // the deck ends rest on the banks
    this.solid = new Uint8Array(this.ne); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (j < 2 || (j >= ny - 2 && (i < 4 || i >= nx - 4))) this.solid[i * ny + j] = 1;
    this.x = new Float64Array(this.ne).fill(1); this.factor(this.x); this.K0 = this.K.slice(); this.it = 0; this.done = true; this.vf = .36;
  }
  load(f, c, w, a) { const { nx, nd } = this; let s = 0; const g = []; for (let i = 0; i <= nx; i++) { const v = Math.exp(-2 * ((i - c) / w) ** 2); g.push(v); s += v; } for (let i = 0; i <= nx; i++) f[2 * nd(i, 0) + 1] -= a * g[i] / s; }
  factor(x) {
    const { K, W, B, KE, el, ne, N } = this; K.fill(0);
    for (let e = 0; e < ne; e++) { const s = 1e-6 + x[e] * x[e] * x[e] * (1 - 1e-6), o = e * 8; for (let a = 0; a < 8; a++) { const r = el[o + a]; for (let b = 0; b < 8; b++) { const c = el[o + b]; if (c <= r) K[r * W + c - r + B] += s * KE[a * 8 + b]; } } }
    for (const d of this.fix) K[d * W + B] += 1e6;
    for (let i = 0; i < N; i++) {
      const ri = i * W + B - i, lo = Math.max(0, i - B);
      for (let j = lo; j <= i; j++) { const rj = j * W + B - j, k0 = Math.max(lo, j - B); let s = K[ri + j]; for (let k = k0; k < j; k++) s -= K[ri + k] * K[rj + k]; K[ri + j] = j < i ? s * K[rj + j] : 1 / Math.sqrt(s > 1e-14 ? s : 1e-14); }
    }
  }
  solve(f, K = this.K, u = this.u) {
    const { W, B, N } = this; u.set(f);
    for (let i = 0; i < N; i++) { const r = i * W + B - i; let s = u[i]; for (let k = Math.max(0, i - B); k < i; k++) s -= K[r + k] * u[k]; u[i] = s * K[r + i]; }
    for (let i = N - 1; i >= 0; i--) { const r = i * W + B - i, v = u[i] *= K[r + i]; for (let k = Math.max(0, i - B); k < i; k++) u[k] -= K[r + k] * v; }
    return u;
  }
  start(vf, kind) {
    const { nx, N } = this; this.vf = vf; this.it = 0; this.done = false; const mk = (c, a = 1) => { const f = new Float64Array(N); this.load(f, c * nx, 9, a); return f; };
    const all = a => [.15, .325, .5, .675, .85].map(c => mk(c, a));
    this.cases = kind === 'mid' ? [...all(.45), mk(.5, 1.7)] : kind === 'side' ? [...all(.45), mk(.24, 1.7)] : all(1);
    this.sym = kind !== 'side'; for (let e = 0; e < this.ne; e++) this.x[e] = this.solid[e] ? 1 : vf;
  }
  iterate() {
    const { nx, ny, ne, x, el, KE, solid } = this; this.factor(x); const dc = new Float64Array(ne), ue = new Float64Array(8);
    for (const f of this.cases) { const u = this.solve(f); for (let e = 0; e < ne; e++) { const o = e * 8; for (let a = 0; a < 8; a++) ue[a] = u[el[o + a]]; let c = 0; for (let a = 0; a < 8; a++) { let s = 0; for (let b = 0; b < 8; b++) s += KE[a * 8 + b] * ue[b]; c += s * ue[a]; } dc[e] += 3 * x[e] * x[e] * c; } }
    const fl = new Float64Array(ne); // filtered gain per element
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { let s = 0, w = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= nx || q >= ny) continue; const h = 1.6 - Math.hypot(a, b), e = p * ny + q; s += h * x[e] * dc[e]; w += h; } fl[i * ny + j] = s / w / Math.max(1e-3, x[i * ny + j]); }
    if (this.sym) for (let i = 0; i < nx >> 1; i++) for (let j = 0; j < ny; j++) { const a = i * ny + j, b = (nx - 1 - i) * ny + j; fl[a] = fl[b] = (fl[a] + fl[b]) / 2; }
    let lo = 0, hi = 1e9, y = new Float64Array(ne), ch = 0; const mv = .14;
    while ((hi - lo) / (hi + lo + 1e-12) > 1e-3) { const m = (lo + hi) / 2; let v = 0; for (let e = 0; e < ne; e++) { y[e] = solid[e] ? 1 : Math.max(1e-3, x[e] - mv, Math.min(1, x[e] + mv, x[e] * Math.sqrt(fl[e] / m))); v += y[e]; } if (v / ne > this.vf) lo = m; else hi = m; }
    for (let e = 0; e < ne; e++) { ch = Math.max(ch, Math.abs(y[e] - x[e])); x[e] = y[e]; }
    this.it++; if (this.it >= 70 || (this.it > 25 && ch < .012)) { this.done = true; this.factor(x); }
  }
  /** loads of the three vehicles with the engine at c (0..1), stresses and displacements for drawing */
  train(c, exag, sScale) {
    const { nx, ny, N, el, x, ne, nu } = this, f = new Float64Array(N); let on = 0;
    for (const [d, w] of [[0, 1], [-.28, .75], [-.51, .75]]) for (const a of [-.06, 0, .06]) { const p = c + d + a; if (p >= 0 && p <= 1) { this.load(f, p * nx, 3, w / 3); on++; } }
    const u = this.solve(f); this.disp = this.disp || new Float32Array(2 * (nx + 1) * (ny + 1)); this.str = this.str || new Uint8Array(ne); let mx = 0; for (let i = 0; i <= nx; i++) mx = Math.max(mx, -u[2 * this.nd(i, 0) + 1]); exag = Math.min(exag, .22 / (mx + 1e-9)); this.exag = exag;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const n = 2 * this.nd(i, j), o = 2 * (j * (nx + 1) + i); this.disp[o] = u[n] * exag; this.disp[o + 1] = u[n + 1] * exag; }
    const c0 = 1 / (1 - nu * nu);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const e = i * ny + j, o = e * 8, U = a => u[el[o + a]], ex = .5 * (U(2) - U(0) + U(4) - U(6)), ey = .5 * (U(7) - U(1) + U(5) - U(3)), g = .5 * (U(6) - U(0) + U(4) - U(2) + U(3) - U(1) + U(5) - U(7));
      const sx = c0 * (ex + nu * ey), sy = c0 * (ey + nu * ex), t = c0 * (1 - nu) / 2 * g; this.str[j * nx + i] = 255 * clamp(Math.pow(Math.sqrt(sx * sx - sx * sy + sy * sy + 3 * t * t) * Math.min(1, x[e]) / sScale, .8));
    }
    this.sag = mx; this.sag0 = 0; if (on) { this.u0 = this.u0 || new Float64Array(N); const v = this.solve(f, this.K0, this.u0); for (let i = 0; i <= nx; i++) this.sag0 = Math.max(this.sag0, -v[2 * this.nd(i, 0) + 1]); }
    this.on = on;
  }
  /** surface mesh of the current material: marching squares, extruded. Local size L x 2t x L/4 */
  mesh(L, t, frac) {
    const { nx, ny, x } = this; let thr = .5; if (this.it === 0) thr = .02; else if (frac < 1) { const s = Float64Array.from(x).sort(), q = s[Math.min(this.ne - 1, Math.floor((1 - mix(.995, this.vf, frac)) * this.ne))]; thr = clamp(mix(q, .5, smooth(.6, 1, frac)), .02, .97); }
    const nX = 2 * (nx + 1) + 1, nZ = 2 * (ny + 1) + 1, k = .5 / Math.max(.02, Math.min(thr, 1 - thr)); let g = this.g = this.g || new Float32Array(nX * nZ), h = this.h = this.h || new Float32Array(nX * nZ);
    const at = (i, j) => i < 0 || j < 0 || i >= nx || j >= ny ? 0 : clamp((x[i * ny + j] - thr) * k + .5);
    for (let i = 0; i < nX; i++) for (let j = 0; j < nZ; j++) { const p = i / 2 - 1, q = j / 2 - 1, a = Math.floor(p), b = Math.floor(q), f = p - a, w = q - b; g[i * nZ + j] = mix(mix(at(a, b), at(a + 1, b), f), mix(at(a, b + 1), at(a + 1, b + 1), f), w); }
    for (let i = 1; i < nX - 1; i++) for (let j = 1; j < nZ - 1; j++) { const o = i * nZ + j; h[o] = g[o] * .4 + .1 * (g[o - 1] + g[o + 1] + g[o - nZ] + g[o + nZ]) + .05 * (g[o - nZ - 1] + g[o - nZ + 1] + g[o + nZ - 1] + g[o + nZ + 1]); } g = h;
    const D = this.md = this.md || new Float32Array(150000 * 8); let n = 0; const X = i => (i / 2 - .5) / nx, Y = j => (j / 2 - .5) / ny; // grid -> 0..1 (y from top)
    const put = (u, v, y, a, b, c) => { const o = n++ * 8; D[o] = (u - .5) * L; D[o + 1] = y; D[o + 2] = (1 - v) * L / 4; D[o + 3] = a; D[o + 4] = b; D[o + 5] = c; D[o + 6] = clamp(u); D[o + 7] = clamp(v); };
    const grad = (i, j) => { const a = clamp(Math.round(i), 1, nX - 2), b = clamp(Math.round(j), 1, nZ - 2), l = V.norm([-(g[(a + 1) * nZ + b] - g[(a - 1) * nZ + b]), 0, g[a * nZ + b + 1] - g[a * nZ + b - 1]]); return l; };
    const poly = [];
    for (let i = 0; i < nX - 1; i++) for (let j = 0; j < nZ - 1; j++) {
      const c = [[i, j, g[i * nZ + j]], [i, j + 1, g[i * nZ + j + 1]], [i + 1, j + 1, g[(i + 1) * nZ + j + 1]], [i + 1, j, g[(i + 1) * nZ + j]]]; const m = (c[0][2] > .5) + (c[1][2] > .5) + (c[2][2] > .5) + (c[3][2] > .5); if (!m) continue; if (n > 148000) break;
      poly.length = 0; for (let e = 0; e < 4; e++) { const p = c[e], q = c[(e + 1) & 3], A = p[2] > .5, B = q[2] > .5; if (A) poly.push([p[0], p[1], 0]); if (A !== B) { const s = (.5 - p[2]) / (q[2] - p[2]); poly.push([mix(p[0], q[0], s), mix(p[1], q[1], s), 1]); } }
      for (let e = 1; e < poly.length - 1; e++) for (const s of [-1, 1]) for (const q of s < 0 ? [poly[0], poly[e], poly[e + 1]] : [poly[0], poly[e + 1], poly[e]]) put(X(q[0]), Y(q[1]), s * t, 0, s, 0);
      if (m < 4) for (let e = 0; e < poly.length; e++) { const p = poly[e], q = poly[(e + 1) % poly.length]; if (!p[2] || !q[2]) continue; const a = grad(p[0], p[1]), b = grad(q[0], q[1]); for (const [r, w, y] of [[p, a, -t], [p, a, t], [q, b, t], [p, a, -t], [q, b, t], [q, b, -t]]) put(X(r[0]), Y(r[1]), y, w[0], 0, w[2]); }
    }
    this.mn = n; return n;
  }
}
