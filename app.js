'use strict';
{
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], fmt = n => Math.round(n).toLocaleString('ja-JP');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, cv = $('#cv'), stage = $('#stage');
  let R; try { R = new Renderer(cv); } catch (e) { $('#msg').textContent = 'このブラウザでは3D表示（WebGL2）を使えませんでした。別のブラウザか端末で開いてください。'; throw e; }
  if (matchMedia('(pointer: coarse)').matches) R.quality = 1;
  const D = MODELS, C = D.const, RT = C.RT, HT = C.HT, LAND = C.LAND, GA = Math.PI * 1.5, BL = C.ARC * RT;

  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); $('#msg').hidden = false; $('#msg').textContent = '3D表示が止まりました。ページを読み込み直してください。'; });

  // ---------- meshes from the film
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), P = new Int16Array(bytes(D.P).buffer), N = new Int8Array(bytes(D.N).buffer), F = new Uint16Array(bytes(D.F).buffer), U = new Uint16Array(bytes(D.U).buffer);
  const meshes = D.mesh.map(m => {
    const o = new Float32Array(m.t * 24);
    for (let i = 0; i < m.t * 3; i++) { const k = F[m.f + i], q = m.p + k * 3; for (let a = 0; a < 3; a++) { o[i * 8 + a] = P[q + a] / 32767 * m.s + m.c[a]; o[i * 8 + 3 + a] = N[q + a] / 127; } const u = m.u === undefined ? 65535 : U[m.u + k * 2]; o[i * 8 + 6] = u === 65535 ? -1 : u / 6e4; o[i * 8 + 7] = u === 65535 ? -1 : U[m.u + k * 2 + 1] / 6e4; }
    return R.mesh(o);
  });
  D.P = D.N = D.F = D.U = '';
  const box = (out, x0, x1, y0, y1, z0, z1, u = -1) => {
    const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], uv = x => typeof u === 'function' ? [u(x), 0] : [-1, -1];
    for (const [a, b, c, d, n] of [[0, 3, 2, 1, [0, 0, -1]], [4, 5, 6, 7, [0, 0, 1]], [0, 1, 5, 4, [0, -1, 0]], [2, 3, 7, 6, [0, 1, 0]], [1, 2, 6, 5, [1, 0, 0]], [3, 0, 4, 7, [-1, 0, 0]]]) for (const k of [a, b, c, a, c, d]) out.push(...p[k], ...n, ...uv(p[k][0]));
  };
  const mk = f => { const o = []; f(o); return R.mesh(new Float32Array(o)); };

  // ---------- names shown when a part is tapped
  const NAMES = [[1, 1, '台座'], [2, 3, '真ちゅうの輪'], [4, 4, '銘板'], [10, 10, '基板'], [11, 13, '3相の配線'], [14, 16, '基板の模様'], [20, 28, 'コイル（6.5周のうず巻き）'], [30, 38, 'コイルの端子'], [40, 48, '引き出し線'], [50, 50, '軸'], [60, 60, '地面'], [61, 61, '川'], [62, 62, '山'], [63, 63, '線路の土手'], [64, 64, '橋台'], [65, 65, '橋（計算で決めた形）'], [66, 66, '枕木 96本'], [67, 67, 'レール'], [68, 68, '丘'], [70, 70, '回転子'], [71, 71, '磁石 N極 6個'], [72, 72, '磁石 S極 6個'], [80, 80, '家の壁'], [81, 81, '家の屋根'], [82, 82, '煙突'], [83, 83, 'ドア'], [84, 84, '家の窓'], [90, 90, '家の壁'], [91, 91, '家の屋根'], [92, 92, '煙突'], [93, 93, 'ドア'], [94, 94, '家の窓'], [120, 159, '木'], [160, 199, '木の幹'], [200, 200, 'クリスマスツリー'], [201, 201, 'ツリーの幹'], [202, 202, 'ツリーの星'], [203, 205, 'ツリーの飾り'], [300, 301, '制御用のチップ'], [302, 340, 'ICチップ'], [360, 380, 'コンデンサ'], [5000, 5000, '機関車の車体'], [5001, 5001, '機関車のボイラー'], [5002, 5002, '機関車の車輪と金具'], [5003, 5003, '前照灯'], [5004, 5004, '機関車の窓'], [5010, 5010, '貨車'], [5011, 5011, '貨車の車輪'], [5012, 5015, '荷物のプレゼント'], [5020, 5020, '貨車'], [5021, 5021, '貨車の車輪'], [5022, 5025, '荷物のプレゼント']];
  const nameOf = i => (NAMES.find(n => i >= n[0] && i <= n[1]) || [0, 0, '部品'])[2];
  let plateTex, planTex;
  const load = (l, fix = 0) => l.map(o => ({ mesh: meshes[o.m], mesh0: meshes[o.m], M0: o.M, M: o.M, c: lin(o.c), c0: lin(o.c), s: o.s, f: o.f, i: o.i, g: o.g, e: null, name: nameOf(o.i), plate: !!o.x }));
  const G = { base: load(D.scene.base), pcb: load(D.scene.pcb), rotor: load(D.scene.rotor), land: load(D.scene.land), train: load(D.scene.train) };
  const veh = o => o.i < 5010 ? 0 : o.i < 5020 ? 1 : 2, OFF = [0, -.205, -.375];
  const place = (l, M) => l.forEach(o => { o.M = Mat.mul(M, o.M0); o.n = undefined; });

  // ---------- shared state
  const S = { tab: 'globe', mode: 0, ex: 0, hour: 20.5, speed: still ? 0 : .5, cover: .45, mSpeed: .6, mLoad: 4, mEx: 0, vf: .36, kind: 'all', pos: .55, heat: 1, own: false };
  if (matchMedia('(prefers-color-scheme: light)').matches && document.documentElement.dataset.theme !== 'dark' || document.documentElement.dataset.theme === 'light') S.hour = 16;
  const cams = { globe: { az: -98, el: 17, z: 1 }, motor: { az: -100, el: 42, z: 1 }, bridge: { az: -82, el: 14, z: 1 }, puzzle: { az: -90, el: 62, z: 1 } };
  const setNum = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };

  // ---------- globe
  const KEY = [[9, '#d5e3ec', '#c4d7e3'], [15, '#dfe6e2', '#d2d9cf'], [17.4, '#f4bd8f', '#e9a27c'], [19.3, '#4a4a7c', '#6a5a86'], [20.5, '#22305c', '#2c3b69'], [24, '#141f42', '#1d2a52'], [28.2, '#1d2b57', '#2c3b69'], [29.8, '#c98fa0', '#e3a797'], [31, '#f0cdb4', '#ecc3a4'], [33, '#d5e3ec', '#c4d7e3']].map(k => [k[0], lin(k[1]), lin(k[2])]);
  const globe = (() => {
    const n = 2000, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), age = new Float32Array(n).fill(1), sz = new Float32Array(n), J = new Float32Array(n), pts = new Float32Array(n * 8), rnd = Math.random;
    const gh = (x, y) => (Math.hypot(x, y) < .62 ? HT : 0) + clamp(.67 * (1 - Math.hypot(x, y - .13) / .38), 0, 1);
    const spawn = (i, zmin) => { let x, y, z; do { x = rnd() * 2.2 - 1.1; y = rnd() * 2.2 - 1.1; z = rnd() * 2.2 - 1.1; } while (x * x + y * y + z * z > 1.18 || z + .6 < zmin); pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z + .6; vel.fill(0, i * 3, i * 3 + 3); };
    for (let i = 0; i < n; i++) { spawn(i, .25); sz[i] = .0052 + rnd() * .0065; J[i] = .72 + rnd() * .56; }
    const K = 7, k = [], d = [], ph = []; for (let i = 0; i < K; i++) { const a = V.norm([rnd() - .5, rnd() - .5, rnd() - .5]), l = 2.2 + i * 1.35; k.push(a.map(x => x * l)); d.push(V.norm(V.cross(a, [rnd() - .5, rnd() - .5, rnd() - .5]))); ph.push(rnd() * TAU); }
    let T = 5, ta = GA - .1, wob = 9, clock = 0, rot = .25; const body = { x: 0, z: 0, vx: 0, vz: 0, tx: 0, tz: 0, ax: 0, az: 0 };
    const snow = dt => {
      T += dt; const om = 2 * Math.exp(-T / 2.4) + .16, up = 1.25 * Math.exp(-T / .9) * Math.min(1, T / .12), amp = .46 * Math.exp(-T / 2.6) + .075, q = Math.min(1, dt * 7), re = 1 - Math.pow(1 - .05, dt * 90);
      for (let i = 0; i < n; i++) {
        const a = i * 3; let x = pos[a], y = pos[a + 1], z = pos[a + 2]; const r = Math.hypot(x, y); let vx = -y * om * J[i], vy = x * om * J[i], vz = up * J[i] * (.5 - .5 * Math.cos(clamp(r / .95) * Math.PI)) - .07 - sz[i] * 9.5;
        for (let m = 0; m < K; m++) { const w = amp * (1.25 - .1 * m) * Math.sin(x * k[m][0] + y * k[m][1] + z * k[m][2] + ph[m] + T * (.8 + .5 * m)); vx += w * d[m][0]; vy += w * d[m][1]; vz += w * d[m][2]; }
        vel[a] -= body.ax * dt * J[i] * .75; vel[a + 2] -= body.az * dt * J[i] * .75; vel[a] += (vx - vel[a]) * q; vel[a + 1] += (vy - vel[a + 1]) * q; vel[a + 2] += (vz - vel[a + 2]) * q; x += vel[a] * dt; y += vel[a + 1] * dt; z += vel[a + 2] * dt;
        const l = Math.hypot(x, y, z - .6); if (l > 1.12) { const s = 1.12 / l; x *= s; y *= s; z = .6 + (z - .6) * s; }
        const h = gh(x, y); pos[a] = x; pos[a + 1] = y; pos[a + 2] = Math.max(z, h); age[i] = Math.min(1, age[i] + dt / .7); if (z < h && T > 1.6 && rnd() < re * .55) { spawn(i, .75); age[i] = 0; }
      }
    };
    return {
      fit: () => { const n = R.w / R.h < 1.25; return [mix(2.5, 3.2, S.ex), mix(n ? 3.3 : 2.75, n ? 6.4 : 5.5, S.ex)]; }, tgt: () => [0, 0, mix(1.12, 2.38, S.ex) - (R.w / R.h < 1.25 ? .06 : 0)],
      body, get ta() { return ta; }, set ta(v) { ta = v; }, get energy() { return Math.exp(-T / 2.4); },
      /** the globe hangs on a spring from the hand; its acceleration is what moves the snow */
      swing(dt) { const b = body; for (let i = 0; i < 4; i++) { const h = dt / 4, ax = 150 * (b.tx - b.x) - 13 * b.vx, az = 150 * (b.tz - b.z) - 13 * b.vz; b.ax = ax; b.az = az; b.vx += ax * h; b.vz += az * h; b.x += b.vx * h; b.z += b.vz * h; } const k = Math.hypot(b.ax, b.az); if (k > 5) T = Math.max(.12, Math.min(T, 9) - k * dt * .55); if (k > 9) S.cover *= Math.exp(-dt * 2.2); },
      shake() { T = 0; wob = 0; for (let i = 0; i < n; i++) if (rnd() < .6) age[i] = 1; },
      step(dt, o = {}) {
        clock += dt; wob += dt; const w = o.speed === undefined ? S.speed : o.speed; ta += w * dt; rot += w * dt; if (o.snow === undefined ? S.ex < .02 : o.snow) { snow(dt); S.cover = T < 1 ? S.cover * Math.exp(-dt * 5) : Math.min(.97, S.cover + dt / 38); }
        return true;
      },
      build(q = {}) {
        const x = S.ex, z = q.dz || { pcb: .42 * x, rotor: .80 * x, land: 1.55 * x, dome: 2.55 * x }, dx = body.x + (wob < 1.6 ? .07 * Math.sin(wob * 26) * Math.exp(-wob * 2.6) : 0), hr = q.hour === undefined ? S.hour : q.hour, h = hr < 9 ? hr + 24 : hr, dn = smooth(17.6, 19.6, h) * (1 - smooth(28.8, 30.4, h)), day = h % 24, O = Mat.T(dx, 0, body.z), up = z => Mat.mul(O, Mat.T(0, 0, z));
        let i = 0; while (i < KEY.length - 2 && h > KEY[i + 1][0]) i++; const u = clamp((h - KEY[i][0]) / (KEY[i + 1][0] - KEY[i][0])), bgT = mix3(KEY[i][1], KEY[i + 1][1], u), bgB = mix3(KEY[i][2], KEY[i + 1][2], u);
        const sunUp = day >= 6 && day < 18, a = Math.PI * (sunUp ? day - 6 : (day - 18 + 24) % 24) / 12, kk = Math.pow(Math.max(0, Math.sin(a)), .55), warm = 1 - smooth(0, .6, Math.sin(a)), sunc = (sunUp ? mix3([1, .96, .86], [1.05, .62, .36], warm).map(v => v * .84 * kk) : [.62, .76, 1.15].map(v => v * .36 * kk));
        place(G.base, O); place(G.pcb, up(.14 + z.pcb)); place(G.rotor, Mat.mul(up(.235 + z.rotor), Mat.Rz(rot))); const L = up(z.land); place(G.land, L);
        const A = Mat.mul(up(LAND + z.land), Mat.id()); G.train.forEach(o => { o.n = undefined; const t = (q.ta === undefined ? ta : q.ta) + OFF[veh(o)] / RT; o.M = Mat.mul(A, Mat.mul(Mat.Rz(t), Mat.mul(Mat.T(RT, 0, HT + .026), Mat.Rz(Math.PI / 2)))); });
        const g = dn; for (const o of [...G.land, ...G.train]) { if (!o.g) continue; o.e = o.g.map(v => v * g * (o.i > 5000 ? .8 : 1)); if (o.i === 84 || o.i === 94 || o.i === 5004) o.c = mix3(lin('#5b7396'), lin('#ffd98a'), g); }
        const pl = [], gl = [], z0 = LAND + z.land + HT + body.z, lt = q.lit || [1, 1, 1, 1], add = (x, y, z, c, r, s, m = 1) => { if (m < .01) return; c = c.map(v => v * m); pl.push([x + dx, y, z, ...c.map(v => v * g), r]); if (s) gl.push(x + dx, y - .02, z, s, ...c.map(v => v * g * .42), 0); };
        if (g > .01) { const t = (q.ta === undefined ? ta : q.ta) + .13; add(-.43, -.32, z0 + .09, [1.25, .70, .22], .24, .20, lt[0]); add(-.27, -.48, z0 + .07, [1.1, .60, .19], .20, .16, lt[1]); add(.40, -.36, z0 + .30, [.85, .55, .25], .26, 0, lt[2]); if (lt[2] > .5) gl.push(.40 + dx, -.19, z0 + .51, .15, .5 * g, .4 * g, .12 * g, 0); add(RT * Math.cos(t), RT * Math.sin(t), z0 + .13, [1.2, .85, .4], .13, .12, lt[3]); add(.1, -1.25, LAND + .95 + z.land * .6, [.42, .30, .20], 1); }
        let pt = null; if (q.snow === undefined ? x < .02 : q.snow) { for (let i = 0; i < n; i++) { const o = i * 8, s = mix3([1, 1, 1], [.86, .91, 1], dn); pts[o] = pos[i * 3]; pts[o + 1] = pos[i * 3 + 1]; pts[o + 2] = pos[i * 3 + 2]; pts[o + 3] = sz[i] * age[i]; pts[o + 4] = s[0]; pts[o + 5] = s[1]; pts[o + 6] = s[2]; } pt = pts; }
        const dm = z.dome, own = S.own && bridge.bent; let list = [...G.base, ...G.pcb, ...G.rotor, ...G.land, ...G.train].map(o => own && o.i === 65 ? Object.assign(o, { mesh: bridge.bent }) : o);
        if (q.vis) list = q.vis(list);
        return { objs: list, night: dn, env: { sun: [q.flip ? -Math.cos(a) : Math.cos(a), -.62, Math.sin(a) * 1.1 + .18], sunc, sky: mix3([.54, .61, .72], [.20, .26, .46], dn), gnd: mix3([.42, .40, .40], [.13, .13, .22], dn), bgT, bgB, ink: mix3(lin('#16243a'), lin('#070d20'), dn), pl, ext: 3 + .72 * z.dome, shC: [0, 0, .8 + .5 * z.dome], soft: 9, shStr: mix(.5, .4, dn), snow: S.cover, dome: q.dome === false ? null : { c: [dx, 0, LAND + .6 + dm + body.z], r: 1.15, z: LAND + dm + body.z, col: mix3([.95, .98, 1], [.55, .68, .95], dn), refl: mix(.5, .34, dn) }, pts: pt, ptOff: [dx, 0, LAND + body.z], glow: gl.length ? new Float32Array(gl) : null } };
      },
    };
  })();

  // ---------- motor: three phase currents drive a rotor that is integrated, not animated
  const motor = (() => {
    const PP = 6, TQ = 26; let th = 0, w = 0, cmd = 0, wc = 0, slip = 0, lost = false, wa = 0; const hist = [];
    const COP = lin('#e08a4a'), BLU = lin('#3f78e0'), LINE = ['#fff3dc', '#f0b94a', '#8fc3ff'];
    return {
      fit: () => [2.25, 1.75 + .7 * S.mEx], tgt: () => [0, 0, .04 + .32 * S.mEx], get rpm() { return wa * 60 / TAU; }, get lost() { return lost; },
      step(dt) {
        const goal = S.mSpeed * TAU, sub = 48, h = dt / sub;
        for (let i = 0; i < sub; i++) { wc += clamp(goal - wc, -7 * h, 7 * h); cmd += wc * h; const el = TQ * Math.sin(PP * (cmd - th)), fr = S.mLoad; let t = el - 2.2 * w; if (Math.abs(w) < .02 && Math.abs(t) < fr) { w = 0; t = 0; } else t -= fr * Math.tanh(w * 12); w += t * h; th += w * h; }
        wa += (w - wa) * Math.min(1, dt * 2.5); slip = slip * Math.exp(-dt * 2) + Math.abs(wc - wa) * dt * 2; const L = slip > .8 + .1 * wc && Math.abs(wc - wa) > .6; if (L !== lost) lost = L;
        hist.push(PP * cmd); if (hist.length > 120) hist.shift();
        setNum('#rpm', wa < .15 ? '0' : fmt(wa * 60 / TAU)); setNum('#want', fmt(wc * 60 / TAU)); const b = $('#sync'), st = goal < .05 && wc < .05 ? '停止中' : lost ? '脱調' : '同期'; setNum('#sync', st); b.dataset.bad = lost ? 1 : 0;
        setNum('#syncnote', lost ? '磁石が電気の回転に置いていかれました。速さか負荷を下げると、また回ります。' : `磁石は電気より ${Math.round(Math.abs(Math.asin(clamp(Math.sin(PP * (cmd - th)), -1, 1))) * 180 / Math.PI)}° 遅れて回っています。90°を超えると追いつけなくなります。`);
        this.graph(); return S.mSpeed > 0 || wc > .01 || Math.abs(w) > .01;
      },
      graph() {
        const c = $('#wave'), r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; if (c.width !== Math.round(r.width * d)) { c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); }
        const g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = d; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
        const M = Math.min(119, Math.max(30, r.width / 3.4)), i0 = Math.max(0, Math.floor((hist.length - 1 - M) * 5)); for (let k = 0; k < 3; k++) { g.strokeStyle = LINE[k]; g.lineWidth = 2.2 * d; g.beginPath(); for (let i = i0; i < (hist.length - 1) * 5; i++) { const a = Math.floor(i / 5), p = mix(hist[a], hist[a + 1], i / 5 - a), x = W - (hist.length - 1 - i / 5) / M * W, y = H / 2 - Math.sin(p - k * TAU / 3) * H * .40; i > i0 ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      },
      build(q = {}) {
        const x = q.cu ? 0 : S.mEx, on = Math.min(1, wc / .4), cu = q.cu || [0, 1, 2].map(k => on * Math.sin(PP * cmd - k * TAU / 3));
        G.pcb.forEach(o => { o.n = undefined; const z = o.i >= 300 ? .30 * x : o.i >= 20 && o.i < 50 ? .15 * x : 0; o.M = Mat.mul(Mat.T(0, 0, .02 + z), o.M0); if (o.i >= 20 && o.i < 29) { const c = cu[(o.i - 20) % 3], p = Math.max(c, 0), n = Math.max(-c, 0); o.c = mix3(COP, BLU, n); o.e = [.55 * p, .28 * p + .10 * n, .42 * n]; } });
        place(G.rotor, Mat.mul(Mat.T(0, 0, .115 + .78 * x + (q.lift || 0)), Mat.Rz(q.cu ? q.th : th)));
        let l = [...G.pcb, ...(q.lift === null ? [] : G.rotor)]; if (q.vis) l = q.vis(l); return { objs: l, after() { G.pcb.forEach(o => { o.c = o.c0; o.e = null; }); }, env: { sun: [-.5, -.6, .9], sunc: [.82, .77, .66], sky: [.60, .58, .56], gnd: [.44, .40, .34], bgT: lin('#f3dd9c'), bgB: lin('#ebcd7e'), ink: lin('#2a2312'), pl: [], ext: 1.9, shC: [0, 0, .2], soft: 8, shStr: .55, snow: 0 } };
      },
    };
  })();

  // ---------- bridge: the optimiser runs here, in the page
  const bridge = (() => {
    const LEN = 3, TH = .405, nu = x => x / LEN + .5, SC = LEN / BL; let topo = null, shown = 0, dirty = true, sagU = null;
    const bm = R.mesh(new Float32Array(24), 0, true), cliff = [1, -1].map(s => mk(o => box(o, ...(s > 0 ? [LEN / 2, 9] : [-9, -LEN / 2]), -1.25, .95, 0, .75)));
    const slp = mk(o => { for (let x = -8.96; x < 9; x += .16) box(o, x - .037, x + .037, -.235, .235, .75, .785, () => nu(x)); }), rail = mk(o => { for (const y of [-.147, .147]) for (let i = 0; i < 120; i++) box(o, -9 + i * .15, -9 + (i + 1) * .15, y - .022, y + .022, .785, .845, nu); });
    const B = { mesh: bm, M: Mat.id(), c: lin('#e9e2d2'), s: .05, f: 0, name: '橋（いま計算した形）', fem: 1, heat: 1 }, X = [{ mesh: cliff[0], M: Mat.id(), c: lin('#a9c2ae'), name: '岸' }, { mesh: cliff[1], M: Mat.id(), c: lin('#a9c2ae'), name: '岸' }, { mesh: slp, M: Mat.id(), c: lin('#6d4a35'), name: '枕木', fem: 1 }, { mesh: rail, M: Mat.id(), c: lin('#59637a'), s: .6, name: 'レール', fem: 1 }];
    const self = {
      fit: () => [4.7, 2.5], tgt: () => [0, 0, .62], bent: null, get shown() { return shown; }, set shown(v) { shown = v; }, LEN, SC,
      /** story: refresh the surface and the loads by hand */
      redraw(pos, remesh) { topo.train(pos, .0005, .5); R.setFem(topo.nx, topo.ny, topo.disp, topo.str); if (remesh) { const n = topo.mesh(LEN, TH, topo.done && shown >= 1 ? 1 : shown); R.update(bm, topo.md, n); } },
      init() { if (topo) return; topo = new Topo(); self.topo = topo; topo.start(S.vf, S.kind); for (let i = 0; i < (still ? 70 : 9) && !topo.done; i++) topo.iterate(); shown = still ? 1 : .16; },
      run() { self.init(); topo.start(S.vf, S.kind); shown = 0; dirty = true; setNum('#toast', ''); }, touch() { dirty = true; },
      step(dt) {
        self.init(); const busy = !topo.done || shown < 1; if (busy) { if (!topo.done) topo.iterate(); shown = topo.done ? Math.min(1, shown + dt * 1.6) : Math.max(shown, Math.min(.98, topo.it / 42)); dirty = true; }
        if (dirty) { topo.train(S.pos * 1.62 - .06, .0005, .5); R.setFem(topo.nx, topo.ny, topo.disp, topo.str); if (busy || !bm.n) { const n = topo.mesh(LEN, TH, topo.done && shown >= 1 ? 1 : shown); R.update(bm, topo.md, n); } }
        setNum('#iter', String(topo.it)); setNum('#mass', String(Math.round((topo.done && shown >= 1 ? S.vfDone = topo.vf : mix(1, topo.vf, shown)) * 100)));
        setNum('#sag', topo.on && !busy ? (topo.sag / topo.sag0).toFixed(1) : '—'); setNum('#calc', busy ? '計算しています' : '計算が終わりました'); $('#putin').disabled = busy; const d = dirty; dirty = false; return busy || d;
      },
      build(q = {}) {
        const c = q.pos === undefined ? S.pos * 1.62 - .06 : q.pos, dr = q.drop || 0; X[2].M = Mat.T(0, 0, dr); X[3].M = Mat.T(0, 0, dr * 1.25); const off = i => { const u = c + OFF[i] * SC / LEN; if (!topo.disp || u < 0 || u > 1) return 0; const q = u * topo.nx, i0 = Math.min(topo.nx - 1, Math.floor(q)), f = q - i0; return mix(topo.disp[2 * i0 + 1], topo.disp[2 * i0 + 3], f); };
        G.train.forEach(o => { const v = veh(o); o.M = Mat.mul(Mat.T((c - .5) * LEN + OFF[v] * SC, 0, .845 + off(v) + dr * .8), Mat.S(SC)); o.train = true; o.n = undefined; }); B.heat = S.heat * (topo.done && shown >= 1 ? 1 : 0);
        for (const o of G.train) o.e = null;
        return { objs: q.block ? [B, X[0], X[1]] : [B, ...X, ...G.train], env: { sun: [-.55, -.75, .95], sunc: [.84, .80, .70], sky: [.52, .62, .62], gnd: [.42, .44, .40], bgT: lin('#d3e6d9'), bgB: lin('#b7d2c1'), ink: lin('#17302a'), pl: [], ext: 4.2, shC: [0, 0, .5], soft: 6, shStr: .5, snow: 0 } };
      },
      // wrap the calculated bridge onto the round track, as in the film
      bend() {
        const n = bm.n, s = bm.data, o = new Float32Array(n * 8), k = BL / LEN; for (let i = 0; i < n; i++) { const q = i * 8, a = GA + s[q] * k / RT, r = RT - s[q + 1] * k, c = Math.cos(a), d = Math.sin(a); o[q] = r * c; o[q + 1] = r * d; o[q + 2] = s[q + 2] * k; o[q + 3] = -d * s[q + 3] - c * s[q + 4]; o[q + 4] = c * s[q + 3] - d * s[q + 4]; o[q + 5] = s[q + 5]; o[q + 6] = o[q + 7] = -1; }
        self.bent = R.mesh(o); S.own = true;
      },
    };
    return self;
  })();

  // ---------- puzzle
  const puzzle = (() => {
    const Z = D.puzzle, mat = mk(o => box(o, -Z.w / 2 - .1, Z.w / 2 + .1, -Z.h / 2 - .1, Z.h / 2 + .1, 0, .02)), matO = { mesh: mat, M: Mat.id(), c: lin('#b9cbd9'), name: '台' };
    const pcs = Z.pieces.map((p, i) => ({ mesh: meshes[p.m], M: Mat.id(), c: lin('#e4d3b0'), name: 'ピース', piece: i, home: p.c, x: p.c[0], y: p.c[1], z: .02, a: 0, tx: 0, ty: 0, tz: .02, ta: 0, ok: true })); let won = 0;
    const count = () => pcs.filter(p => p.ok).length;
    const self = {
      fit: () => { const t = R.w / R.h < 1; return t ? [4.2, 5.4] : [5.9, 3.8]; }, tgt: () => [0, -.05, 0], pcs,
      scatter(keep = 0, asp = 0) {
        const b = cv.getBoundingClientRect(), t = (asp || b.width / b.height) < 1; self.laid = true; const nx = t ? 5 : 8, ny = t ? 8 : 5, W = t ? 3.5 : 5.3, H = t ? 5.4 : 3.6, s = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = ((i + .5) / nx - .5) * W, y = ((j + .5) / ny - .5) * H; if (Math.abs(x) < 1.15 && Math.abs(y) < .75) continue; s.push([x, y]); }
        for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
        pcs.forEach((p, i) => { if (i < keep) { p.ok = true; p.tx = p.home[0]; p.ty = p.home[1]; p.tz = .02; p.ta = 0; } else { const q = s[(i - keep) % s.length]; p.ok = false; p.tx = q[0] + (Math.random() - .5) * .1; p.ty = q[1] + (Math.random() - .5) * .1; p.tz = .075 + .006 * (i % 9); p.ta = (Math.random() - .5) * 5; } }); won = 0; self.wake = 1;
      },
      help() { const p = pcs.find(q => !q.ok); if (p) self.put(p); },
      put(p) { p.ok = true; p.tx = p.home[0]; p.ty = p.home[1]; p.tz = .02; p.ta = 0; self.wake = 1; if (count() === pcs.length) won = .001; },
      get done() { return count() === pcs.length; }, get n() { return count(); },
      drop(p) { p.hold = false; if (Math.hypot(p.x - p.home[0], p.y - p.home[1]) < .24) self.put(p); else { p.tz = .08; self.wake = 1; } },
      step(dt) {
        const k = still ? 1 : 1 - Math.exp(-dt * 13); let m = false; for (const p of pcs) for (const [a, b] of [['x', 'tx'], ['y', 'ty'], ['z', 'tz'], ['a', 'ta']]) { const e = p[b] - p[a]; if (Math.abs(e) > 1e-4) { p[a] += e * k; m = true; } } if (won) { won += dt; m = m || won < 2; }
        setNum('#pn', String(count())); const f = count() === pcs.length; setNum('#ptext', f ? 'できあがり。これは、このスノードームの設計図です。' : '近くで離すと、ぴたっとはまります。'); $('#help1').disabled = f; const r = m || self.wake; self.wake = 0; return r;
      },
      build() {
        pcs.forEach(p => { p.n = undefined; const h = won && !still ? .16 * Math.max(0, Math.sin(clamp((won * 2.2 - (p.home[0] + 1.6) * .35) * Math.PI, 0, Math.PI))) : 0; p.M = Mat.mul(Mat.T(p.x, p.y, p.z + h + (p.hz || 0)), Mat.Rz(p.a + (p.ha || 0))); p.tex = planTex; });
        return { objs: [matO, ...pcs], env: { sun: [-.45, .35, .8], sunc: [.80, .77, .70], sky: [.56, .62, .72], gnd: [.42, .40, .42], bgT: lin('#d5e3ec'), bgB: lin('#c0d3df'), ink: lin('#16243a'), pl: [], ext: 4.4, shC: [0, 0, .1], soft: 7, shStr: .5, snow: 0 } };
      },
    };
    pcs.forEach(p => { p.tx = p.x; p.ty = p.y; }); return self;
  })();

  // ---------- frame loop
  const ST = { globe, motor, bridge, puzzle }; let last = 0, frame = null, sel = null, need = true, slow = 0, quiet = 0, idle = !still; const cur = {};
  const globeRest = () => { const b = globe.body; b.tx = b.tz = 0; }; const story = () => typeof Story !== 'undefined' && Story.on;
  const camera = () => {
    if (story()) return Story.camera();
    const c = cams[S.tab], st = ST[S.tab], [w, h] = st.fit(), t = st.tgt(), ty = Math.tan(13 * Math.PI / 180), as = R.w / R.h, d = Math.max(h / (2 * ty), w / (2 * ty * as)) * c.z * 1.04 + .9, a = c.az * Math.PI / 180, e = c.el * Math.PI / 180;
    R.camera([t[0] + d * Math.cos(e) * Math.cos(a), t[1] + d * Math.cos(e) * Math.sin(a), t[2] + d * Math.sin(e)], t);
  };
  const tick = now => {
    requestAnimationFrame(tick); if (document.hidden || !ready) { last = now; return; } const dt = Math.min(.034, (now - last) / 1000 || .016), raw = now - last; last = now;
    if (story()) { if (Story.step(dt)) need = true; } else {
    if (idle && S.tab !== 'puzzle' && S.tab !== 'bridge') { cams[S.tab].az += dt * 2.2; need = true; }
    if (S.tab === 'globe') { globeRest(); globe.swing(dt); } if (ST[S.tab].step(dt)) need = true; }
    if (sel && sel.t > 0) { sel.t -= dt; need = true; } const r = cv.getBoundingClientRect(); if (Math.abs(r.width - cur.w) > .5 || Math.abs(r.height - cur.h) > .5) { cur.w = r.width; cur.h = r.height; need = true; }
    if (!need) return; need = false; render(); quiet++; if (quiet > 12 && raw > 46) { if (++slow > 24 && R.quality > 0) { R.quality--; R.w = 0; slow = 0; quiet = 0; } } else if (slow > 0) slow -= .5;
  };
  const render = () => {
    R.resize(); camera(); frame = story() ? Story.build() : ST[S.tab].build(); for (const o of frame.objs) { o.sel = sel && sel.o === o && sel.t > 0 ? Math.min(1, sel.t * 1.4) * .9 : 0; if (o.plate) o.tex = plateTex; } R.draw(frame.objs, frame.env, story() ? 0 : S.mode); frame.after && frame.after();
    const e = frame.env, l = S.mode === 2 && !story() ? 1 : (e.bgT[0] * .3 + e.bgT[1] * .6 + e.bgT[2] * .1); stage.dataset.tone = l < .28 ? 'dark' : 'light';
  };

  // ---------- pointer: orbit, zoom, tap a part, drag a piece or the train
  const ptr = new Map(); let grab = null, moved = 0, pinch = 0;
  const onPlane = (x, y, z) => { const r = R.rayAt(x, y), e = R.cam.eye, t = (z - e[2]) / r[2]; return [e[0] + r[0] * t, e[1] + r[1] * t]; }, onBridge = (x, y) => { const r = R.rayAt(x, y), e = R.cam.eye, t = -e[1] / r[1]; return e[0] + r[0] * t; };
  const objAt = (x, y) => frame && frame.objs[R.pick(x, y) - 1];
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); if (story()) return Story.down(e); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; idle = false; grab = null; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); return; }
    const o = objAt(e.clientX, e.clientY); if (S.tab === 'puzzle' && o && o.piece !== undefined && !(o.ok && puzzle.pcs.every(p => p.ok))) { const q = onPlane(e.clientX, e.clientY, .2); grab = { p: o, dx: o.x - q[0], dy: o.y - q[1] }; o.hold = true; o.ok = false; o.tz = .22; o.ta = 0; puzzle.wake = 1; } else if (S.tab === 'bridge' && o && o.train) grab = { train: S.pos, x: onBridge(e.clientX, e.clientY) };
  });
  cv.addEventListener('pointermove', e => {
    if (story()) { need = true; return Story.move(e); }
    const p = ptr.get(e.pointerId); if (!p) { cv.style.cursor = 'grab'; return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); need = true; const c = cams[S.tab];
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); c.z = clamp(c.z * pinch / d, .35, 1.7); pinch = d; return; }
    if (grab && grab.p) { const q = onPlane(e.clientX, e.clientY, .2); grab.p.x = grab.p.tx = clamp(q[0] + grab.dx, -3.2, 3.2); grab.p.y = grab.p.ty = clamp(q[1] + grab.dy, -3, 3); puzzle.wake = 1; return; }
    if (grab) { S.pos = clamp(grab.train + (onBridge(e.clientX, e.clientY) - grab.x) / 3 / 1.62); $('#pos').value = S.pos * 100; show('pos'); bridge.touch(); return; }
    const lim = S.tab === 'puzzle' ? [35, 86] : S.tab === 'bridge' ? [2, 70] : [3, 86]; c.az -= dx * .35; c.el = clamp(c.el + dy * .28, ...lim); if (S.tab === 'puzzle') c.az = clamp(c.az, -125, -55);
  });
  const up = e => {
    if (story()) return Story.up(e);
    if (!ptr.delete(e.pointerId)) return; if (grab && grab.p) { puzzle.drop(grab.p); grab = null; return; } const g = grab; grab = null; if (moved < 7 && !ptr.size && e.type === 'pointerup') { const o = objAt(e.clientX, e.clientY); info(o); } else if (g) return;
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (story()) return; e.preventDefault(); idle = false; const c = cams[S.tab]; c.z = clamp(c.z * Math.exp(e.deltaY * .0012), .35, 1.7); need = true; }, { passive: false });
  cv.addEventListener('keydown', e => { if (story()) return; const c = cams[S.tab], k = { ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (k) { c.az += k[0]; c.el = clamp(c.el + k[1], 3, 86); } else if (e.key === '+' || e.key === '=') c.z = clamp(c.z * .9, .35, 1.7); else if (e.key === '-') c.z = clamp(c.z * 1.1, .35, 1.7); else return; e.preventDefault(); idle = false; need = true; });
  const info = o => { const c = $('#part'); if (!o || S.tab === 'puzzle') { c.hidden = true; sel = null; need = true; return; } sel = { o, t: 1.2 }; c.hidden = false; $('#partn').textContent = o.name; $('#partt').textContent = `三角形 ${fmt(o.mesh.n / 3)}枚`; need = true; };

  // ---------- controls
  const fill = r => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
  const labels = { ex: v => v < 1 ? '組み立て済み' : v > 99 ? 'ぜんぶ分解' : `${v}%`, hour: v => `${Math.floor(v)}:${String(Math.round(v % 1 * 60)).padStart(2, '0')}`, speed: v => v == 0 ? '停車' : `1周 ${(TAU / (v / 100)).toFixed(0)}秒`, mspeed: v => `${v} 回転/分`, mload: v => v == 0 ? 'なし' : v > 20 ? '重い' : v > 9 ? 'ふつう' : '軽い', mex: labelEx, vf: v => `${v}%`, pos: v => v < 5 || v > 97 ? '橋の外' : `${v}%` };
  function labelEx(v) { return v < 1 ? '組み立て済み' : v > 99 ? 'ぜんぶ分解' : `${v}%`; }
  const apply = { ex: v => S.ex = v / 100, hour: v => S.hour = +v, speed: v => S.speed = v / 100, mspeed: v => S.mSpeed = v / 60, mload: v => S.mLoad = +v, mex: v => S.mEx = v / 100, vf: v => S.vf = v / 100, pos: v => { S.pos = v / 100; bridge.touch(); } };
  const show = id => { const r = $('#' + id); fill(r); $('#' + id + '-v').textContent = labels[id](+r.value); r.setAttribute('aria-valuetext', labels[id](+r.value)); };
  for (const id in apply) { const r = $('#' + id); r.addEventListener('input', () => { apply[id](r.value); show(id); need = true; }); }
  $('#vf').addEventListener('change', () => bridge.run());
  const sync = () => { const v = { ex: S.ex * 100, hour: S.hour, speed: S.speed * 100, mspeed: S.mSpeed * 60, mload: S.mLoad, mex: S.mEx * 100, vf: S.vf * 100, pos: S.pos * 100 }; for (const id in v) { $('#' + id).value = v[id]; show(id); } $$('[name=kind]').forEach(r => r.checked = r.value === S.kind); $$('[name=mode]').forEach(r => r.checked = +r.value === S.mode); $('#heat').checked = !!S.heat; };
  $$('[name=kind]').forEach(r => r.addEventListener('change', () => { S.kind = r.value; bridge.run(); need = true; })); $$('[name=mode]').forEach(r => r.addEventListener('change', () => { S.mode = +r.value; need = true; }));
  $('#heat').addEventListener('change', e => { S.heat = e.target.checked ? 1 : 0; need = true; }); $('#shake').addEventListener('click', () => { if (S.ex > .01) { S.ex = 0; sync(); } globe.shake(); }); $('#again').addEventListener('click', () => { bridge.run(); need = true; });
  $('#putin').addEventListener('click', () => { bridge.bend(); S.ex = 0; Object.assign(cams.globe, { az: -92, el: 13, z: .8 }); idle = false; sync(); go('globe'); });
  $('#replay').addEventListener('click', () => { S.own = false; G.land.forEach(o => { o.mesh = o.mesh0; }); Story.show(0); }); $('#mix').addEventListener('click', () => puzzle.scatter()); $('#help1').addEventListener('click', () => puzzle.help());
  const total = () => { const l = { globe: [...G.base, ...G.pcb, ...G.rotor, ...G.land, ...G.train], motor: [...G.pcb, ...G.rotor], bridge: null, puzzle: puzzle.pcs }[S.tab]; return l ? `部品 ${l.length}個　三角形 ${fmt(l.reduce((a, o) => a + o.mesh.n / 3, 0))}枚` : '橋 120×30マスの計算'; };
  const go = (t, hash = true) => { if (!Object.hasOwn(ST, t)) t = 'globe'; Story.leave(); S.tab = t; $$('nav a').forEach(a => a.getAttribute('href') === '#' + t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); $$('.ctl').forEach(c => c.hidden = c.id !== 'c-' + t); $('#total').textContent = total(); if (t === 'puzzle' && !puzzle.laid) { puzzle.scatter(9); puzzle.pcs.forEach(p => { p.x = p.tx; p.y = p.ty; p.z = p.tz; p.a = p.ta; }); } info(null); need = true; if (hash && location.hash !== '#' + t) location.hash = t; for (const o of [...G.train, ...G.land]) o.sel = 0; };
  const route = () => { const k = location.hash.slice(1); if (Object.hasOwn(ST, k)) { if (Story.on || S.tab !== k) go(k, false); } else Story.show((+(k.match(/^step-(\d)$/) || [])[1] || 1) - 1); };
  addEventListener('hashchange', route);

  // ---------- STL of whatever is on the stage
  let dl = null; const stl = $('#stl'); { // plain browser download: this copy is served outside claude.ai
    dl = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); } }; stl.hidden = false;
  }
  const buildSTL = () => { const k = S.tab === 'puzzle' ? 50 : 40, l = (S.tab === 'bridge' ? frame.objs.slice(0, 1) : frame.objs).filter(o => o.mesh.n), n = l.reduce((a, o) => a + o.mesh.n / 3, 0), b = new ArrayBuffer(84 + n * 50), v = new DataView(b); v.setUint32(80, n, true); let q = 84; for (const o of l) { const m = o.M, d = o.mesh.data; for (let i = 0; i < o.mesh.n; i += 3) { const p = [0, 1, 2].map(j => { const a = (i + j) * 8, x = d[a], y = d[a + 1], z = d[a + 2]; return [0, 1, 2].map(r => (m[r * 4] * x + m[r * 4 + 1] * y + m[r * 4 + 2] * z + m[r * 4 + 3]) * k); }), nn = V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]))); for (const w of [nn, ...p]) for (const c of w) { v.setFloat32(q, c, true); q += 4; } q += 2; } } return b; };
  stl.addEventListener('click', async () => { const t = $('#toast'); try { await dl.save({ filename: { globe: 'snow-dome', motor: 'motor-board', bridge: 'bridge', puzzle: 'puzzle' }[S.tab] + '.stl', data: new Blob([buildSTL()]) }); t.textContent = '保存しました'; } catch (e) { t.textContent = e?.code === 'declined' ? '' : '保存できませんでした。もう一度押してみてください。'; } setTimeout(() => t.textContent = '', 4000); });

  // ---------- start
  let ready = false;
  const plate = () => { const c = document.createElement('canvas'); c.width = 640; c.height = 236; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 236); l.addColorStop(0, '#e8bd62'); l.addColorStop(1, '#cf9738'); g.fillStyle = l; g.fillRect(0, 0, 640, 236); g.strokeStyle = '#6b4715'; g.lineWidth = 6; g.beginPath(); g.roundRect(18, 18, 604, 200, 16); g.stroke(); g.fillStyle = '#5a3a0e'; g.font = '900 104px "Zen Maru Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('No. 5.6', 320, 124); return c; };
  const start = d => {
    if (d && d.S) { Object.assign(S, d.S, { own: false }); Object.assign(cams, d.cams); } R.resize(); sync(); if (d && d.pz) puzzle.pcs.forEach((p, i) => { const q = d.pz[i]; if (q) { p.ok = q[0]; p.x = p.tx = q[1]; p.y = p.ty = q[2]; p.a = p.ta = q[3]; p.z = p.tz = q[0] ? .02 : .08; } }); 
    if (d && d.pz) puzzle.laid = true;
    Story.init(App); if (d && d.step !== undefined && !location.hash) Story.show(d.step); else route(); ready = true; $('#msg').hidden = true; requestAnimationFrame(tick);
  };
  const h = window.claude?.hot; h?.snapshot?.(() => ({ S, cams, step: Story.on ? Story.i : undefined, pz: puzzle.pcs.map(p => [p.ok, p.x, p.y, p.a]) }));
  const img = new Image(); img.src = 'plan.webp';
  Promise.all([img.decode().then(() => planTex = R.imageTex(img)).catch(() => {}), document.fonts.load('900 104px "Zen Maru Gothic"', 'No. 5.6').catch(() => {})]).then(() => { plateTex = R.imageTex(plate()); h?.ready ? h.ready(start) : start(h?.data); });
  const App = { S, R, G, D, RT, HT, LAND, GA, cv, stage, still, globe, motor, bridge, puzzle, onPlane, objAt, go, render, setNum, wake: () => { need = true; } };
}
