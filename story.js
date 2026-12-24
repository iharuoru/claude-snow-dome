'use strict';
// The film as eight scenes. A click outside the model turns the page; the model itself answers in its own way.
// Arrows only show how; every move of the model is the visitor's. The cursor marked Claude appears when Claude does its share.
const Story = (() => {
  const $ = s => document.querySelector(s), eo = (a, b, x) => 1 - (1 - clamp((x - a) / (b - a))) ** 3, back = (a, b, x, k = 1.5) => { x = clamp((x - a) / (b - a)); return x <= 0 ? 0 : 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2; }, ease = x => { x = clamp(x); return x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2; };
  let A, R, i = 0, t = 0, idle = 0, pose = null, orb = [0, 0], drag = null, textB = 0, ready = false; const gh = { x: 0, y: 0, a: 0, down: 0, show: false };
  const rows = (a, b, n) => `<div class="vs f f2"><span class="o">Opus 5.5</span><span class="o">${a}</span><span class="m">Opus 5.6</span><span class="w">${b}</span></div><p class="n f f3">${n}</p>`, NUM = '数字はAnthropicの発表より';
  const TEXT = [
    { tag: 'Claude Opus 5.6で、できるようになったこと', h: ['画面を見て、', '手を動かす'], b: '<p class="f">マウスとキーボードの操作だけで、<br>ジグソーパズルを完成。</p>' + rows('完成できず', '5回中 5回', '1回あたり13〜17分'), src: NUM },
    { h: ['回路を、', '自分で設計する'], b: '<p class="f">電気を流すと回る、<br>モーター一体型の基板を設計。</p>' + rows('5回中 0回', '5回中 3回', 'チェックにすべて合格した回数<br>（シミュレーション）'), src: NUM },
    { h: ['ことばから、', '立体をつくる'], b: '<p class="f">「3D Builds」（ベータ）なら、説明やスケッチを3Dモデルに。<br>3Dプリント用のデータにも書き出せます。</p><p class="n f f2">Pro・Max・Ultraプラン</p>', wide: 1 },
    { h: ['長い仕事を、', 'まかせられる'], b: '<p class="f">ひとつの指示から24時間、<br>作業を続けた例も。</p><b id="clock" class="f"><span id="ch">0</span><small>時間</small></b>', src: '先行して使った企業の報告より' },
    { h: ['ぜんぶ合わせて、', 'ひとつに'], b: '' },
    { h: ['このページも、', 'ぜんぶコードです'], b: '<p class="f">絵も、動きも、雪のシミュレーションも、<br>音も、Claudeが書きました。</p>' },
    { h: ['つぎは、', '何をつくる？'], b: '<p class="f"><b>Opus 5.6</b>　有料プランで使えます<br><b>Sonnet 5.6</b>　無料プランでも使えます</p><p class="cr f f2">Anthropicの発表（2026年12月21日）をもとに作成</p>' }], LAST = TEXT.length - 1;

  // ---------- helpers
  let hinted = null; const hint = (s, sub = '') => { const k = s + '|' + sub; if (k === hinted) return; hinted = k; const e = $('#hint'); e.textContent = s; if (sub) { const m = document.createElement('small'); m.textContent = sub; e.append(m); } };
  const narrow = () => { const r = A.cv.getBoundingClientRect(); return r.width <= 760 || r.width <= r.height; };
  const region = () => { const r = A.cv.getBoundingClientRect(), st = i === 1 ? 46 : 0; if (narrow()) return [0, (textB + st) / r.height, 1, 1 - 142 / r.height]; const b = 1 - 152 / r.height; return i === 2 ? [.03, .36, .97, b] : [.43, .08 + st / r.height, 1, b]; };
  const inside = (x, y) => { const r = A.cv.getBoundingClientRect(), g = region(), u = (x - r.left) / r.width, v = (y - r.top) / r.height; return u > g[0] + (i === 2 ? 0 : .01) && u < g[2] && v > g[1] - .03 && v < g[3] + .03; };
  // guide drawn over the model: a dotted arrow, a target ring and a moving fingertip. It never moves the model.
  const gd = { pts: null, ring: null, k: 0 }, arc = (c, r, a0, a1, n = 40) => Array.from({ length: n + 1 }, (_, k) => { const a = mix(a0, a1, k / n); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; });
  const guide = (pts, ring = null) => { gd.pts = pts; gd.ring = ring; }, onScreen = l => l.map(w => local(R.project(w)));
  const line = (a, b, bow = 0) => { const n = 22, d = [b[0] - a[0], b[1] - a[1]]; return Array.from({ length: n + 1 }, (_, k) => { const u = k / n, h = Math.sin(Math.PI * u) * bow; return [a[0] + d[0] * u - d[1] * h, a[1] + d[1] * u + d[0] * h]; }); };
  const drawGuide = dt => {
    const e = $('#guide'), on = (gd.pts || gd.ring) && (!drag || !gd.pts); e.style.opacity = on ? 1 : 0; if (!on) { gd.k = 0; return; } const q = s => e.querySelector(s), P = gd.pts;
    for (const s of ['.u', '.o', '.hd', '.tc']) q(s).style.display = P ? '' : 'none'; q('.rg').style.display = gd.ring ? '' : 'none'; if (gd.ring) { q('.rg').setAttribute('cx', gd.ring[0]); q('.rg').setAttribute('cy', gd.ring[1]); }
    if (P) { const d = P.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(''); q('.u').setAttribute('d', d); q('.o').setAttribute('d', d); let L = 0; const S = P.map((p, k) => L += k ? Math.hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1]) : 0), n = P.length - 1, b = P[n], c = P[Math.max(0, n - 3)], a = Math.atan2(b[1] - c[1], b[0] - c[0]), h = (u, v) => `${(b[0] + u * Math.cos(a) - v * Math.sin(a)).toFixed(1)} ${(b[1] + u * Math.sin(a) + v * Math.cos(a)).toFixed(1)}`; q('.hd').setAttribute('d', `M${h(14, 0)}L${h(-9, 13)}L${h(-9, -13)}Z`);
      gd.k = (gd.k + dt / (L / 300 + 1.1)) % 1; const u = ease(clamp(gd.k * 1.25 - .08)) * L; let k = 1; while (k < n && S[k] < u) k++; const f = clamp((u - S[k - 1]) / (S[k] - S[k - 1] || 1)); q('.tc').setAttribute('cx', mix(P[k - 1][0], P[k][0], f)); q('.tc').setAttribute('cy', mix(P[k - 1][1], P[k][1], f)); q('.tc').style.opacity = gd.k > .93 ? 0 : 1; }
  };
  const planeY = (x, y, Y) => { const r = R.rayAt(x, y), e = R.cam.eye, k = (Y - e[1]) / r[1]; return [e[0] + r[0] * k, e[2] + r[2] * k]; };
  const local = p => { const r = A.cv.getBoundingClientRect(); return [p[0] - r.left, p[1] - r.top]; };
  const ghost = (w, down = 0, k = 1) => { const p = local(R.project(w)); gh.x += (p[0] - gh.x) * k; gh.y += (p[1] - gh.y) * k; gh.down = down; gh.show = true; };
  const show = (d = .8) => !drag && idle > d;

  // ---------- 0: the plan, in pieces. Claude places them one by one and the visitor can join in
  const pz = { p: null, ph: 0, t: 0, n: 0 };
  const S0 = { az: -91, el: 62, tgt: () => [0, -.02, 0], fit: () => A.puzzle.done ? (narrow() ? [3.7, 3.0] : [4.1, 3.1]) : narrow() ? [4.1, 5.1] : [6.1, 4.1],
    enter() { const g = region(), r = A.cv.getBoundingClientRect(); A.puzzle.scatter(0, (g[2] - g[0]) * r.width / ((g[3] - g[1]) * r.height)); A.puzzle.pcs.forEach(p => { p.x = p.tx; p.y = p.ty; p.z = p.tz; p.a = p.ta; p.hold = false; p.hz = p.ha = 0; }); Object.assign(pz, { p: null, n: 0 }); },
    step(dt) {
      const P = A.puzzle; if (P.done) { hint('できあがり', 'これから作る、スノードームの設計図です'); P.step(dt); return true; }
      hint(drag && drag.p ? '近くで離すと、はまります' : `いっしょにはめられます　${P.n} / 24`);
      if (t > 1) {
        if (!pz.p || pz.p.ok || pz.p.hold) { pz.p = P.pcs.find(p => !p.ok && !p.hold); pz.ph = 0; pz.t = 0; } const p = pz.p;
        if (p) { const D = Math.max(.42, 1.15 - .05 * pz.n) * (A.still ? .5 : 1); pz.t += dt / D; if (!pz.ph) { ghost([p.x, p.y, .12], 0, 1 - Math.exp(-dt * 14 / D)); if (pz.t > .42) { pz.ph = 1; pz.t = 0; pz.o = [p.x, p.y, p.a % TAU]; } }
          else { const u = ease(pz.t / .62); p.x = p.tx = mix(pz.o[0], p.home[0], u); p.y = p.ty = mix(pz.o[1], p.home[1], u); p.a = p.ta = pz.o[2] * (1 - eo(0, 1, pz.t / .6)); p.z = p.tz = .03 + .24 * Math.sin(Math.PI * clamp(pz.t / .62)) ** .7; ghost([p.x + .04, p.y - .04, p.z + .06], 1); if (pz.t >= .62) { P.put(p); landed(); pz.p = null; } } }
      }
      P.step(dt); return true;
    },
    down(x, y) { const o = A.objAt(x, y); if (!o || o.piece === undefined || A.puzzle.done || o.ok) return null; if (pz.p === o) pz.p = null; const q = A.onPlane(x, y, .2); o.hold = true; o.tz = .24; o.ta = 0; return { p: o, dx: o.x - q[0], dy: o.y - q[1] }; },
    move(x, y, d) { if (d.p) { const q = A.onPlane(x, y, .2); d.p.x = d.p.tx = q[0] + d.dx; d.p.y = d.p.ty = q[1] + d.dy; } }, up(d) { if (d.p) { A.puzzle.drop(d.p); if (d.p.ok) landed(); else Sound.wood(500, .3); } },
    build: () => A.puzzle.build() };
  const landed = () => { pz.n++; Sound.wood(760 + 90 * (pz.n % 4), .5); Sound.next(.5); if (A.puzzle.done) setTimeout(() => Sound.chime(), 350); };

  // ---------- 1: build the board that is a motor, in four steps
  const PP = 6, CR = .56, CHIP = [-90, -62, -118, -38, 18, 162].map(d => [.875 * Math.cos(d * Math.PI / 180), .875 * Math.sin(d * Math.PI / 180)]), CAP = [60, 72, 84, 96, 108, 120].map(d => [.885 * Math.cos(d * Math.PI / 180), .885 * Math.sin(d * Math.PI / 180)]), TRAY = [[0, -1.36], [.46, -1.30], [-.46, -1.30]];
  const coilAt = k => { const a = TAU * k / 9 + Math.PI / 2; return [CR * Math.cos(a), CR * Math.sin(a)]; };
  const mo = { th: 0, w: 0, cmd: 0, wc: 0, on: false, acc: 0, st: 0, coil: [], arcs: 0, pc: [], cl: 0, lift: 1.2, ran: 0 }, STEP = ['コイル', 'チップ', '磁石', '電気'];
  const S1 = { az: -94, el: 50, fit: () => mo.st === 0 ? [2.2, 1.75] : mo.st === 1 ? [2.35, 2.3] : mo.st === 2 ? [2.3, 2.35] : [2.2, 1.7], tgt: () => mo.st === 0 ? [0, 0, .02] : mo.st === 1 ? [0, -.34, .02] : mo.st === 2 ? [0, 0, .34] : [0, 0, .06],
    enter() { Object.assign(mo, { th: .2, w: 0, cmd: 0, wc: 0, on: false, acc: 0, st: 0, coil: Array(9).fill(0), arcs: 0, cl: 0, lift: 1.2, ran: 0, pc: TRAY.map(p => ({ x: p[0], y: p[1], z: -.055, ok: false })) }); },
    step(dt) {
      if (mo.st === 0) {
        const left = mo.coil.findIndex(c => c < 1);
        if (left < 0) { mo.arcs = Math.min(1, mo.arcs + dt / 1.3); const a = mix(-250, 75, ease(mo.arcs)) * Math.PI / 180; ghost([.79 * Math.cos(a), .79 * Math.sin(a), .06], 1, 1 - Math.exp(-dt * 16)); hint('配線は、Claudeがつなぎます', 'コイル9個に、順番に電気が届くようにします'); if (mo.arcs >= 1) { mo.st = 1; idle = 0; } }
        else { const n = mo.coil.filter(c => c >= 1).length; hint('コイルの上を、ぐるっと一周なぞる', n ? `巻けたコイル ${n} / 9` : 'コイルは、電気を流すと磁石になる部品です'); if (show(.5)) { const a = TAU * left / 9 + Math.PI / 2; guide(onScreen(Array.from({ length: 46 }, (_, k) => { const b = a + k / 45 * TAU * .72; return [CR * Math.cos(b), CR * Math.sin(b), .05]; }))); } }
      } else if (mo.st === 1) {
        const k = mo.pc.findIndex(p => !p.ok), mine = mo.pc.filter(p => p.ok).length, tg = n => local(R.project([...CHIP[n], .06]));
        for (const p of mo.pc) if (!p.hold) { const n = mo.pc.indexOf(p), g = p.ok ? [...CHIP[n], 0] : [...TRAY[n], -.055], q = 1 - Math.exp(-dt * 12); p.x += (g[0] - p.x) * q; p.y += (g[1] - p.y) * q; p.z += (g[2] - p.z) * q; }
        if (mine > 0 && mo.cl < 9 && !(drag && drag.pc)) { mo.cl = Math.min(9, mo.cl + dt * 2.6); const c = Math.min(8, Math.floor(mo.cl)), w = c < 3 ? CHIP[3 + c] : CAP[c - 3]; ghost([w[0], w[1], .09], 1, 1 - Math.exp(-dt * 13)); }
        if (drag && drag.pc) { guide(null, tg(drag.n)); hint('まるの場所へ', '近くで離すと、くっつきます'); } else if (k >= 0) { hint(mine ? 'つぎのチップも、矢印の先へ' : 'チップを、矢印の先へ置く', mine ? '小さな部品は、Claudeがならべます' : 'どのコイルに電気を流すか、順番を決める部品です'); if (show(.6)) guide(line(local(R.project([mo.pc[k].x, mo.pc[k].y, .04])), tg(k), 0), tg(k)); } else { hint('あと少し', '小さな部品を、Claudeがならべています'); if (mo.cl >= 9) { mo.st = 2; idle = 0; } }
      } else if (mo.st === 2) {
        hint('磁石の輪を、軸までおろす', 'コイルの磁力に引っぱられて回る部品です'); if (mo.drop) { mo.lift = Math.max(0, mo.lift - dt * 3.2); if (!mo.lift) { mo.st = 3; idle = 0; Sound.thump(120, .35); } } else if (show(.6)) guide(line(local(R.project([CR, 0, .13 + mo.lift])), local(R.project([CR, 0, .16])), 0));
      } else if (mo.st === 3) { hint('黒いチップを押して、電気を流す', 'コイルが順番に磁石になって、輪が回りだします'); if (show(.4)) guide(null, local(R.project([...CHIP[0], .09]))); }
      else { mo.ran += dt; hint(mo.on ? mo.ran < 6 ? '回りました' : '輪をつまんで、手でも回せます' : Math.abs(mo.w) > .5 ? 'こんどは発電しています' : '輪を回すか、黒いチップを押す', mo.on ? mo.ran < 6 ? '光っているコイルが、いま磁石になっています' : '手で回すと、逆に電気が生まれます' : Math.abs(mo.w) > .5 ? '速く回すほど、コイルが強く光ります' : ''); }
      const h = dt / 24, a = mo.th, held = drag && drag.rot; for (let k = 0; k < 24; k++) { if (mo.on) { mo.wc = Math.min(2.6, mo.wc + .9 * h); mo.cmd += mo.wc * h; mo.w += (26 * Math.sin(PP * (mo.cmd - mo.th)) - 2.2 * mo.w) * h; } else if (!held) mo.w *= Math.exp(-.42 * h); if (!held) mo.th += mo.w * h; }
      Sound.motor(mo.st > 3 ? mo.w : 0); if (held) mo.w *= Math.exp(-dt * 9); mo.acc += Math.abs(mo.th - a) + (mo.hand || 0); mo.hand = 0; if (mo.acc > Math.PI / 2) { mo.acc %= Math.PI / 2; Sound.next(.4); } return true;
    },
    power() { mo.on = !mo.on; if (mo.st === 3) { mo.st = 4; mo.ran = 0; } if (mo.on) { mo.cmd = mo.th; mo.wc = Math.max(0, Math.min(2, mo.w)); } Sound.wood(1200, .3); },
    wind(x, y, l) { const q = A.onPlane(x, y, .05); let b = -1, m = .27; for (let k = 0; k < 9; k++) { const c = coilAt(k), d = Math.hypot(q[0] - c[0], q[1] - c[1]); if (d < m) { m = d; b = k; } } if (b >= 0 && mo.coil[b] < 1) { mo.coil[b] = Math.min(1, mo.coil[b] + l * 4); if (mo.coil[b] >= 1) Sound.next(.4); } },
    down(x, y) {
      if (mo.st === 0) { const q = A.onPlane(x, y, .05); return mo.coil.every(c => c >= 1) || Math.hypot(q[0], q[1]) > 1 ? null : { wind: 1, q }; }
      if (mo.st === 1) { const q = A.onPlane(x, y, .05); let n = -1, m = .22; mo.pc.forEach((p, k) => { const d = Math.hypot(p.x - q[0], p.y - q[1]); if (!p.ok && d < m) { m = d; n = k; } }); if (n < 0) return null; mo.pc[n].hold = true; return { pc: mo.pc[n], n, dx: mo.pc[n].x - q[0], dy: mo.pc[n].y - q[1] }; }
      if (mo.st === 2) return mo.drop ? null : { rl: mo.lift, y }; const q = A.onPlane(x, y, .13), r = Math.hypot(q[0], q[1]), o = A.objAt(x, y); if (o && o.i >= 300 && o.i < 350 || r > .77 && r < 1) return { chip: 1 }; if (mo.st > 3 && r < .77) { mo.on = false; return { rot: 1, a: Math.atan2(q[1], q[0]), at: performance.now() }; } return null;
    },
    move(x, y, d) {
      if (d.wind) { const q = A.onPlane(x, y, .05), l = Math.hypot(q[0] - d.q[0], q[1] - d.q[1]), n = Math.max(1, Math.ceil(l / .05)); const X = d.lx, Y = d.ly; for (let k = 1; k <= n; k++) this.wind(mix(X, x, k / n), mix(Y, y, k / n), l / n); d.q = q; return; }
      if (d.pc) { const q = A.onPlane(x, y, .05); d.pc.x = q[0] + d.dx; d.pc.y = q[1] + d.dy; d.pc.z = .10; return; }
      if (d.rl !== undefined) { const k = 2 * pose[2] * Math.tan(13 * Math.PI / 180) / A.cv.getBoundingClientRect().height / Math.cos(this.el * Math.PI / 180); mo.lift = clamp(d.rl - (y - d.y) * k, 0, 1.3); if (mo.lift < .22) mo.drop = true; return; }
      if (!d.rot) return; const q = A.onPlane(x, y, .13), a = Math.atan2(q[1], q[0]), n = performance.now(); let k = a - d.a; k -= TAU * Math.round(k / TAU); mo.th += k; mo.hand = (mo.hand || 0) + Math.abs(k); mo.w = mix(mo.w, clamp(k / Math.max(.008, (n - d.at) / 1000), -16, 16), .45); d.a = a; d.at = n;
    },
    up(d, tap) { if (d.pc) { const p = d.pc, g = CHIP[d.n]; p.hold = false; if (Math.hypot(p.x - g[0], p.y - g[1]) < .24) { p.ok = true; Sound.wood(900, .3); Sound.next(.4); } } if (d.chip && tap && mo.st > 2) this.power(); },
    build() {
      const e = clamp(Math.abs(mo.w) / 6), cu = [0, 1, 2].map(k => mo.st < 4 ? 0 : mo.on ? Math.min(1, mo.wc / .5) * Math.sin(PP * mo.cmd - k * TAU / 3) : e * Math.cos(PP * mo.th - k * TAU / 3)), extra = [];
      const f = A.motor.build({ cu, th: mo.th, lift: mo.st < 2 ? null : mo.lift, vis: l => l.filter(o => {
        const cut = v => { o.n = Math.floor(o.mesh.n / 18 * v) * 18; return o.n > 0; }; if (o.i >= 11 && o.i <= 13) return cut(mo.arcs); if (o.i >= 14 && o.i <= 16) return true;
        if (o.i >= 20 && o.i < 30) { const v = mo.coil[o.i - 20]; if (v < 1) extra.push(Object.assign({}, o, { n: undefined, c: lin('#46a87e'), e: null, M: Mat.mul(Mat.T(0, 0, -.005), o.M) })); return cut(v); } if (o.i >= 40 && o.i < 50) return mo.arcs > .15 + (o.i - 40) * .08;
        if (o.i >= 300) { if (mo.st === 0) return false; const cap = o.i >= 360, k = cap ? o.i - 366 : (o.i - 300) >> 1; if (!cap && k < 3) { const p = mo.pc[k], g = CHIP[k]; if (o.i & 1 && !p.ok) extra.push(Object.assign({}, o, { c: lin('#f0c27a'), M: Mat.mul(o.M, Mat.S(1, 1, .12)) })); if (mo.st === 1) o.M = Mat.mul(Mat.T(p.x - g[0], p.y - g[1], p.z), o.M); return true; } const s = clamp((mo.cl - (cap ? 3 + k : k - 3)) * 1.4); if (s <= 0) return false; o.M = Mat.mul(Mat.T(0, 0, (1 - s) ** 2 * .35), o.M); } return true; }).concat(extra) });
      f.env.ext = 2.5; f.env.soft = 6; return f;
    } };

  // ---------- 2: rub the block, the solver removes what carries nothing
  const br = { e: 0, pos: -.12, shown: 0, drop: 1, dust: [], last: 0, na: 0, live: 0, demo: 0 };
  const S2 = { az: -100, el: 13, fit: () => narrow() ? [3.9, 2.3] : [5.5, 2.3], tgt: () => [0, 0, .60],
    enter() { const B = A.bridge; B.init(); B.topo.start(.36, 'all'); B.shown = 0; Object.assign(br, { e: 0, pos: narrow() ? -.02 : -.12, drop: 1, dust: [], last: 0, na: 0, live: 0, over: false }); B.redraw(-.5, true); },
    get cut() { return A.bridge.topo.done && A.bridge.shown >= 1; },
    chips(x, z) { for (let k = 0; k < 2; k++) if (br.dust.length < 160) br.dust.push([x, -.44, z, (Math.random() - .5) * 1.2, -.3 - Math.random() * .8, .6 + Math.random() * 1.3, .012 + Math.random() * .022]); },
    step(dt) {
      const B = A.bridge, T = B.topo; let re = false;
      if (!this.cut) {
        const pct = Math.round(mix(1, T.vf, clamp(T.it / 42)) * 100); hint(T.it < 2 ? 'ブロックを、指やマウスでこする' : T.it < 42 ? 'そのまま、こすって削る' : '仕上げています', T.it < 2 ? 'こすった分だけ、重さを支えない部分が削れます' : `残っている材料 ${pct}%`);
        if (T.it < 42 && show(T.it ? 1.6 : .6)) guide(onScreen(Array.from({ length: 49 }, (_, k) => [-1.15 + 2.3 * k / 48, -.42, .40 + .2 * Math.sin(k / 48 * Math.PI * 5)])));
        if (T.it >= 42) br.e += 2;
        br.e = Math.min(br.e, 6); const s = performance.now(); while (br.e >= 1 && !T.done && performance.now() - s < 22) { T.iterate(); br.e--; re = true; if (T.it % 7 === 0) Sound.next(.45); } if (T.done) { B.shown = Math.min(1, B.shown + dt * 1.8); re = true; if (B.shown >= 1) { Sound.thump(100, .4); idle = Math.min(idle, .3); } } else B.shown = Math.max(B.shown, Math.min(.98, T.it / 42)); if (re) B.redraw(-.5, true);
      } else {
        br.drop = Math.max(0, br.drop - dt * 2.2); if (br.pos > 1.25) br.over = true; if (br.drop > 0) hint(''); else if (br.over) hint('橋を渡れました', '列車はいつでも、つまんで動かせます'); else hint('列車をつまんで、向こう岸まで動かす', br.pos > .05 ? '色が濃いほど、強い力がかかっています' : '橋にかかる力が、色で見えます');
        if (br.drop === 0 && !br.over && show(.6)) guide(line(local(R.project([(br.pos - .5) * 3, 0, 1.15])), local(R.project([Math.min(2.5, (br.pos - .5) * 3 + 3.2), 0, 1.15])), 0));
        if (Math.abs(br.pos - br.last) > .001) { br.na += Math.abs(br.pos - br.last); br.last = br.pos; if (br.na > .10) { br.na = 0; Sound.next(.45); } re = true; } if (re || t < .1 || br.drop > 0) B.redraw(br.pos, false);
      }
      br.live = Math.max(0, br.live - dt * 5); Sound.rub(this.cut ? 0 : br.live);  for (const d of br.dust) { d[5] -= 7 * dt; for (let k = 0; k < 3; k++) d[k] += d[k + 3] * dt; } br.dust = br.dust.filter(d => d[2] > -.02); return true;
    },
    down(x, y) { if (this.cut) { const q = planeY(x, y, 0), o = A.objAt(x, y); if (o && o.train || q[1] > .7 && q[1] < 1.9 && Math.abs(q[0] - (br.pos - .5) * 3 + .5) < 1.6) return { tr: br.pos, x: q[0] }; return null; } const q = planeY(x, y, -.4); return Math.abs(q[0]) < 1.8 && q[1] > -.3 && q[1] < 1.2 ? { rub: 1, x, y } : null; },
    move(x, y, d) { if (d.tr !== undefined) { br.pos = clamp(d.tr + (planeY(x, y, 0)[0] - d.x) / 3, -.25, 1.6); return; } if (d.rub && !this.cut) { const l = Math.hypot(x - d.x, y - d.y); d.x = x; d.y = y; const q = planeY(x, y, -.4); if (Math.abs(q[0]) < 1.6 && q[1] > -.05 && q[1] < .85) { br.e += l / 17; br.live = 1; if (l > 3) this.chips(q[0], q[1]); } } },
    build() { const f = A.bridge.build(this.cut ? { pos: br.pos, drop: br.drop ** 2 * 1.6 } : { block: true, pos: -.5 }); if (br.dust.length) { const c = lin('#e9e2d2'); f.env.pts = new Float32Array(br.dust.flatMap(d => [d[0], d[1], d[2], d[6], c[0] * 1.0 + .1, c[1], c[2], 0])); } return f; } };

  // ---------- 3 to 6: the globe
  const gl = { u: 0, ex: 0, dusk: 0, closed: false, beat: 0, closing: false, demo: 0 }, STEPS = [1, 2, 3.2, 3.7, 5, 6, 7.2, 8.2, 9.4, 10.6, 12.1, 13];
  const drop = (a, x, h) => x < a ? h * (1 - clamp((x - (a - .84)) / .84) ** 2) : .07 * h * Math.max(0, Math.sin(clamp((x - a) / .5) * Math.PI));
  const grow = b => l => { const out = []; for (const o of l) { const n = o.i, S = (s, all) => { if (s <= 0) return; if (s !== 1) o.M = Mat.mul(o.M, all ? Mat.S(s) : Mat.S(1, 1, s)); out.push(o); };
    if (n <= 50 || n >= 300 && n < 400) out.push(o); else if (n >= 70 && n <= 72) { if (b > .16) out.push(o); } else if (b <= 1.16) continue; else if (n === 60 || n === 61) out.push(o); else if (n === 63 || n === 64 || n === 68) S(back(2.4, 3.2, b, .8)); else if (n === 62) S(back(2.9, 3.7, b)); else if (n === 65) { const s = eo(4.1, 5, b); if (s > 0) { o.M = Mat.mul(Mat.T(0, 0, (1 - s) * 1.2), o.M); out.push(o); } }
    else if (n === 66) { const s = smooth(5, 7, b); o.n = Math.floor(o.mesh.n / 36 * s) * 36; if (o.n) out.push(o); } else if (n === 67) { const s = smooth(5, 7, b), h = o.mesh.n / 2; if (s >= 1) out.push(o); else if (s > 0) { const k = Math.floor(h / 18 * s) * 18; out.push(Object.assign({}, o, { n: k }), Object.assign({}, o, { n: k, first: h })); } }
    else if (n >= 80 && n < 90) S(back(6.6, 7.3, b), 1); else if (n >= 90 && n < 100) S(back(7.6, 8.3, b), 1); else if (n >= 120 && n < 200) S(back(0, 1, clamp((b - 8.6) / 2.6 * 17 - (n >= 160 ? n - 160 : n - 120))), 1); else if (n >= 200 && n <= 205) S(back(11.4, 12.2, b), 1); else if (n >= 5000) { const s = eo(12.3, 13, b); if (s > 0) { o.M = Mat.mul(Mat.T(0, 0, (1 - s) * .8), o.M); out.push(o); } } else out.push(o); } return out; };
  const rest = () => { const b = A.globe.body; b.tx = b.tz = 0; };
  const ring = () => { const r = A.cv.getBoundingClientRect(), g = region(), w = (g[2] - g[0]) * r.width, h = (g[3] - g[1]) * r.height; return { c: [(g[0] + g[2]) / 2 * r.width, (g[1] + g[3]) / 2 * r.height], r: Math.min(w * .5 - 34, h * .5 - 12) }; }, sunA = u => ((9 + u) / 24 - .75) * TAU; // screen angle: noon on top, clockwise
  const S3 = { az: -100, el: 22, fit: () => [3.35, 3.35], tgt: () => [0, 0, .62],
    enter(from) { gl.u = from > 3 ? 24 : 0; gl.beat = gl.u * 14 / 24; gl.ex = 0; gl.dusk = 0; gl.closed = gl.closing = false; A.S.cover = 0; A.globe.ta = A.GA - .1; rest(); },
    step(dt) {
      const b = gl.u * 14 / 24; for (const s of STEPS) if (gl.beat < s && b >= s) Sound.next(.4); gl.beat = b; A.setNum('#ch', String(Math.floor(gl.u + 1e-6)));
      hint(gl.u >= 24 ? '24時間で、組み上がりました' : gl.u > .3 ? 'そのまま、太陽を回す' : '太陽をつかんで、円を描いて回す', gl.u >= 24 ? '逆に回すと、時間がもどります' : gl.u > .3 ? '時間が進むと、部品が組み上がっていきます' : '一周で24時間進みます'); if (gl.u < 24 && show(.6)) { const o = ring(), a = sunA(gl.u); guide(arc(o.c, o.r, a + .16, a + Math.min(1.9, Math.max(.5, (24 - gl.u) / 24 * TAU)))); } A.globe.swing(dt); return true;
    },
    ang(x, y) { const o = ring(), p = local([x, y]); return Math.atan2(p[1] - o.c[1], p[0] - o.c[0]); }, down(x, y) { return { a: this.ang(x, y) }; },
    move(x, y, d) { const o = ring(), p = local([x, y]), a = this.ang(x, y); if (Math.hypot(p[0] - o.c[0], p[1] - o.c[1]) < o.r * .18) { d.a = a; return; } let k = a - d.a; k -= TAU * Math.round(k / TAU); d.a = a; gl.u = clamp(gl.u + k / TAU * 24, 0, 24); },
    build() { const b = gl.u * 14 / 24; return A.globe.build({ hour: 9 + gl.u, flip: true, dome: false, snow: false, ta: A.GA - .1, lit: [eo(6.6, 7.3, b), eo(7.6, 8.3, b), eo(11.4, 12.2, b), eo(12.3, 13, b)], dz: { pcb: 0, rotor: drop(1, b, 1.7), land: drop(2, b, 2), dome: 0 }, vis: grow(b) }); } };
  const orbit = on => { const e = $('#orbit'); e.style.opacity = on ? 1 : 0; if (!on) return; const o = ring(), a = sunA(gl.u), at = (q, r) => [o.c[0] + r * Math.cos(q), o.c[1] + r * Math.sin(q)], T = (s, p) => e.querySelector(s).setAttribute('transform', `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`), c = e.querySelector('.tr'); c.setAttribute('cx', o.c[0]); c.setAttribute('cy', o.c[1]); c.setAttribute('r', o.r); T('.sn', at(a, o.r)); T('.mn', at(a + Math.PI, o.r));
    if (!e.querySelector('.ray').firstChild) e.querySelector('.ray').innerHTML = Array.from({ length: 8 }, (_, k) => { const q = k * TAU / 8; return `<line x1="${27 * Math.cos(q)}" y1="${27 * Math.sin(q)}" x2="${34 * Math.cos(q)}" y2="${34 * Math.sin(q)}"/>`; }).join('');
    const s = sunA(0), p = at(s, o.r), z = at(s + Math.min(gl.u / 24, .9999) * TAU, o.r); e.querySelector('.pg').setAttribute('d', gl.u > .05 ? `M${p[0]} ${p[1]}A${o.r} ${o.r} 0 ${gl.u > 12 ? 1 : 0} 1 ${z[0]} ${z[1]}` : ''); e.querySelectorAll('text').forEach((t, k) => { const q = at(-Math.PI / 2 + k * Math.PI / 2, o.r - 24); t.setAttribute('x', q[0]); t.setAttribute('y', q[1]); }); };
  const stack = x => ({ pcb: .42 * smooth(.62, .95, x), rotor: .80 * smooth(.42, .85, x), land: 1.55 * smooth(.18, .72, x), dome: 2.6 * x ** .85 });
  const S4 = { az: -98, el: 14, fit: () => [2.6 + .7 * gl.ex, 2.75 + 2.75 * gl.ex], tgt: () => [0, 0, 1.13 + 1.3 * gl.ex],
    enter(from) { gl.u = 24; if (from > 4) { gl.closed = true; gl.dusk = 1; gl.ex = 0; } else { gl.ex = from === 3 ? 0 : 1; gl.dusk = 0; gl.closed = gl.closing = false; A.S.cover = 0; } gl.open = !gl.closed; gl.demo = 0; A.globe.ta = A.GA - .1; rest(); },
    step(dt) {
      if (gl.open) { gl.ex = Math.min(1, gl.ex + dt * 1.15); if (gl.ex >= 1 || drag) gl.open = false; }
      if (!gl.open && !gl.closed && !gl.closing && show(.5)) { const z = A.LAND + 1.2 + stack(gl.ex).dome; guide(line(local(R.project([0, -1.1, z])), local(R.project([0, -1.1, z - 1.9])), 0)); }
      if (gl.closing) { gl.ex = Math.max(0, gl.ex - dt * Math.max(.35, gl.ex * 3)); if (gl.ex <= 0) { gl.closing = false; gl.closed = true; Sound.thump(75, .6); Sound.chime(); A.globe.shake(); } }
      const q = gl.ex > .72 ? 3 : gl.ex > .45 ? 2 : gl.ex > .2 ? 1 : 0; if (gl.q !== undefined && q < gl.q) { Sound.thump(100, .3); Sound.next(.45); } gl.q = q; if (gl.closed) gl.dusk = Math.min(1, gl.dusk + dt / 3);
      hint(gl.closed ? 'できました' : 'ガラスをつまんで、下までおろす', gl.closed ? '夜になると、あかりがつきます' : '中の部品も、順番に組み合わさります'); A.globe.swing(dt); A.globe.step(dt, { speed: gl.closed ? .5 * gl.dusk : 0, snow: gl.closed }); if (!gl.closed) A.S.cover = 0; return true;
    },
    down(x, y) { gl.open = false; return gl.closed ? { sh: [x, y] } : { y, ex: gl.ex }; }, move(x, y, d) { if (d.sh) return shakeTo(x, y, d); const g = region(), h = (g[3] - g[1]) * A.cv.getBoundingClientRect().height; gl.ex = clamp(d.ex - (y - d.y) / h * 1.5, 0, 1); }, up(d) { if (d.sh) return rest(); if (gl.ex < .3) gl.closing = true; },
    build: () => globeNight() };
  const globeNight = () => { const e = ease(gl.dusk); return A.globe.build({ hour: 9 + 11.6 * e, flip: true, snow: gl.closed, dz: stack(gl.ex), ta: A.globe.ta }); };
  const shakeTo = (x, y, d) => { const c = pose, k = 2 * c[2] * Math.tan(13 * Math.PI / 180) / A.cv.getBoundingClientRect().height, b = A.globe.body; b.tx = clamp((x - d.sh[0]) * k, -.6, .6); b.tz = clamp((d.sh[1] - y) * k, -.05, .55); };
  const S5 = { az: -100, el: 14, fit: () => [2.6, 2.7], tgt: () => [0, 0, 1.13],
    enter() { Object.assign(gl, { u: 24, ex: 0, closed: true, closing: false, open: false, shaken: false }); rest(); },
    step(dt) {
      gl.dusk = Math.min(1, gl.dusk + dt / 1.5); Sound.loop(dt); if (!drag) rest(); if (i === 5 && !gl.shaken && show(1.2)) { const c = local(R.project([0, -.6, 1.1])), w = Math.min(120, R.cv ? 120 : 110); guide(line([c[0] - w, c[1]], [c[0] + w, c[1]], 0)); }
      hint(i === 5 ? 'ドームをつかんで、左右に振る' : '', i === 5 ? '振った勢いで、雪が舞い上がります' : ''); A.globe.swing(dt); A.globe.step(dt, { speed: .8, snow: true }); return true;
    },
    down: (x, y) => { gl.shaken = true; return { sh: [x, y] }; }, move: shakeTo2, up: () => rest(), build: () => globeNight() };
  function shakeTo2(x, y, d) { shakeTo(x, y, d); }
  const S6 = Object.assign({}, S5, { az: -94 }), SC = [S0, S1, S2, S3, S4, S5, S6];

  // ---------- turning the page: the new scene opens from where you clicked
  const wipe = { t: 1 }, soft = (a, b) => a >= 3 && b >= 3;
  const snapshot = (x, y) => { const w = $('#wipe'), s = wipe.s = wipe.s || document.createElement('canvas'); s.width = A.cv.width; s.height = A.cv.height; s.getContext('2d').drawImage(A.cv, 0, 0); w.width = s.width; w.height = s.height; w.getContext('2d').drawImage(s, 0, 0); w.hidden = false; const r = A.cv.getBoundingClientRect(), k = s.width / r.width; wipe.x = (x - r.left) * k; wipe.y = (y - r.top) * k; wipe.t = 0; };
  const wipeStep = dt => { if (wipe.t >= 1) return; wipe.t += dt / .62; const w = $('#wipe'); if (wipe.t >= 1) { w.hidden = true; return; } const g = w.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w.width, w.height); g.drawImage(wipe.s, 0, 0); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(wipe.x, wipe.y, ease(wipe.t) * Math.hypot(w.width, w.height) * 1.02, 0, TAU); g.fill(); };
  const stepper = () => { const e = $('#steps'), g = region(), r = A.cv.getBoundingClientRect(); if (!e.firstChild) e.innerHTML = STEP.map(s => `<li>${s}</li>`).join(''); [...e.children].forEach((l, k) => { l.className = k < mo.st ? 'ok' : k === mo.st ? 'now' : ''; }); e.style.left = (g[0] + g[2]) / 2 * r.width + 'px'; e.style.top = g[1] * r.height - 44 + 'px'; };
  const measure = () => { const e = document.querySelector('.sc.on'), r = A.cv.getBoundingClientRect(); textB = e ? e.getBoundingClientRect().bottom - r.top + 6 : r.height * .4; };

  // a finished scene turns the page by itself: [is it finished, seconds to enjoy it untouched]
  const DONE = [() => [A.puzzle.done, .5], () => [mo.st > 3 && mo.ran > 1.6, .4], () => [br.over, .4], () => [gl.u >= 24, .4], () => [gl.closed, .5], () => [gl.shaken, .8]], au = { t: 0, armed: false };
  const auto = dt => { const b = $('#next'); let p = 0; if (i < LAST) { const [ok, s] = DONE[i](); if (!ok) { au.armed = true; au.t = 0; } else if (au.armed) { au.t = drag || idle < .05 ? 0 : au.t + dt; p = clamp(au.t / s); if (p >= 1) { au.t = 0; au.armed = false; b.style.setProperty('--g', '0%'); self.next(); return; } } } b.style.setProperty('--g', (p * 100).toFixed(1) + '%'); };
  const self = {
    on: true, get i() { return i; }, get t() { return t; }, SC, mo, br, gl, gh,
    init(app) {
      A = app; R = A.R; $('#texts').innerHTML = TEXT.map((s, k) => `<article class="sc${s.wide ? ' wide' : ''}" id="s${k}">${s.tag ? `<div class="tag f">${s.tag}</div>` : ''}<h2>${s.wide && !narrow() ? `<span class="ln"><span>${s.h.join('')}</span></span>` : s.h.map(l => `<span class="ln"><span>${l}</span></span>`).join('')}</h2>${s.b}</article>${s.src ? `<p class="src" id="r${k}">${s.src}</p>` : ''}`).join(''); $('#prog').innerHTML = TEXT.map(() => '<li></li>').join('');
      $('#next').addEventListener('click', e => { Sound.wake(); i === LAST ? this.show(0) : this.next(e.clientX, e.clientY); }); $('#back').addEventListener('click', e => { Sound.wake(); this.show(i - 1, e.clientX, e.clientY); }); $('#free').addEventListener('click', () => { Sound.wake(); A.go(['puzzle', 'motor', 'bridge', 'globe', 'globe', 'globe', 'globe'][i]); });
      const sb = $('#snd'), lab = () => { sb.textContent = Sound.on ? '音 オン' : '音 オフ'; sb.setAttribute('aria-pressed', Sound.on); }; sb.addEventListener('click', () => { Sound.set(!Sound.on); lab(); }); lab();
      addEventListener('keydown', e => { if (!this.on || e.altKey || e.ctrlKey || e.metaKey) return; const b = e.target.closest?.('button'); if (e.key === 'ArrowRight' || (e.key === ' ' || e.key === 'Enter') && !b) { e.preventDefault(); Sound.wake(); if (i < LAST) this.next(); } else if (e.key === 'ArrowLeft') { Sound.wake(); this.show(i - 1); } }); addEventListener('resize', () => { if (this.on) measure(); }); document.fonts?.ready.then(() => this.on && measure());
    },
    show(n, x, y) {
      n = clamp(n | 0, 0, LAST); const was = this.on && ready ? i : -1; if (was === n && ready) return; const r = A.cv.getBoundingClientRect(); if (was >= 0 && !soft(was, n) && !A.still) { A.render(); snapshot(x === undefined ? r.left + r.width * .7 : x, y === undefined ? r.top + r.height * .5 : y); }
      this.on = true; ready = true; document.body.classList.add('story'); if (drag) drag = null; i = n; t = 0; idle = 0; au.t = 0; au.armed = false; orb = [0, 0]; gh.show = false; Sound.rub(0); Sound.motor(0); mo.drop = false; hinted = null; guide(null); orbit(false); $('#steps').hidden = n !== 1; if (n === 0) Sound.rewind();
      document.querySelectorAll('.sc,.src').forEach(e => e.classList.toggle('on', e.id === 's' + n || e.id === 'r' + n)); document.querySelectorAll('#prog li').forEach((e, k) => e.classList.toggle('on', k <= n)); $('#back').hidden = n === 0; $('#next').textContent = n === LAST ? 'もう一度見る' : '次へ'; $('#hint').textContent = '';
      measure(); SC[n].enter(was); if (!soft(was, n) || was < 0) pose = null; const h = n ? '#step-' + (n + 1) : ''; if (location.hash !== h) { if (h) location.hash = h; else if (location.hash) location.hash = '#step-1'; } A.wake();
    },
    next(x, y) { this.show(i + 1, x, y); },
    leave() { if (!this.on) return; this.on = false; ready = false; document.body.classList.remove('story'); $('#wipe').hidden = true; wipe.t = 1; Sound.rub(0); Sound.motor(0); rest(); },
    step(dt) { t += dt; if (!drag) idle += dt; gh.show = false; guide(null); const r = SC[i].step(dt); orbit(i === 3); drawGuide(dt); if (i === 1) stepper(); wipeStep(dt); auto(dt); gh.a = gh.show && !drag ? 1 : 0; const e = $('#ghost'); e.style.opacity = gh.a; if (gh.show) e.style.transform = `translate(${gh.x - 5}px,${gh.y - 3}px) scale(${gh.down ? .88 : 1})`; const c = A.cv.getBoundingClientRect(), g = region(), h = $('#hint'); h.style.left = clamp((g[0] + g[2]) / 2 * c.width, 0, c.width) + 'px'; h.style.top = c.height - 84 + 'px'; return r || true; },
    build() { return SC[i].build(); },
    camera() {
      const s = SC[i], g = region(), [w, h] = s.fit(), q = s.tgt(), ty = Math.tan(13 * Math.PI / 180), as = R.w / R.h, rw = g[2] - g[0], rh = g[3] - g[1], want = [s.az + orb[0], clamp(s.el + orb[1], 3, 86), Math.max(h / (2 * ty * rh), w / (2 * ty * as * rw)) + .4, ...q, g[0] + g[2] - 1, 1 - g[1] - g[3]];
      if (!pose || !pose.every(Number.isFinite)) pose = want.slice(); else { const k = 1 - Math.exp(-(self.dt || .016) * 4.5); pose = pose.map((v, n) => v + (want[n] - v) * k); }
      const [az, el, d, tx, tY, tz, sx, sy] = pose, a = az * Math.PI / 180, e = el * Math.PI / 180; R.camera([tx + d * Math.cos(e) * Math.cos(a), tY + d * Math.cos(e) * Math.sin(a), tz + d * Math.sin(e)], [tx, tY, tz], [sx, sy]);
    },
    down(e) { Sound.wake(); if (drag) return; const x = e.clientX, y = e.clientY, on = inside(x, y); drag = on ? SC[i].down(x, y) || { orb: 1 } : { page: 1 }; if (typeof drag === 'string') drag = { k: drag }; Object.assign(drag, { id: e.pointerId, sx: x, sy: y, lx: x, ly: y, far: 0 }); if (on) { idle = 0; } },
    move(e) {
      const x = e.clientX, y = e.clientY; if (!drag) { A.cv.style.cursor = inside(x, y) ? 'grab' : 'pointer'; if (SC[i].hover && e.pointerType === 'mouse' && inside(x, y)) { idle = 0; SC[i].hover(x, y); } return; } if (e.pointerId !== drag.id) return;
      drag.far = Math.max(drag.far, Math.hypot(x - drag.sx, y - drag.sy)); if (drag.orb) { orb[0] -= (x - drag.lx) * .3; orb[1] = clamp(orb[1] + (y - drag.ly) * .22, -40, 45); if (i < 3) orb[0] = clamp(orb[0], -34, 34); } else if (!drag.page && SC[i].move) SC[i].move(x, y, drag); drag.lx = x; drag.ly = y; idle = drag.page ? idle : 0;
    },
    up(e) { if (!drag || e.pointerId !== drag.id) return; const d = drag, tap = d.far < 9 && e.type === 'pointerup'; if (!d.page && !d.orb && SC[i].up) SC[i].up(d, tap); drag = null; if (d.page && tap) { if (i < LAST) this.next(e.clientX, e.clientY); } else if (d.orb && tap) { const h = $('#hint'); h.classList.remove('ping'); void h.offsetWidth; h.classList.add('ping'); } if (!d.page) idle = 0; },
  };
  return self;
})();
