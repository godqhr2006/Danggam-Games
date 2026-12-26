// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 거리는 px, 시간은 초, 기울기는 라디안
  const CFG = {
    w: 480, h: 640, floor: 474, left: 44, right: 436, // 곰이 다니는 바닥과 양 끝
    lives: 3,
    speed: 250, accel: 900, brake: 640, follow: 3.4,  // 손가락과의 거리에 비례해 걷는다
    tiptoe: 100,                                      // 키보드로 살금살금 걸을 때. 고양이가 깨는 빠르기(cat.quiet)보다 느리다
    kitchen: 92, load: 0.42, loadSpeed: 110, max: 15, // 주방 앞(x가 이보다 작으면)에서 접시가 얹히는 간격
    tables: [188, 296, 404], near: 40, serve: 0.14, serveSpeed: 130,
    dish: 17, tray: 106,                              // 접시 하나 높이, 바닥에서 쟁반까지
    // 기울기: 접시가 많을수록 천천히 크게 흔들리고, 견디는 각도(limit)는 줄어든다
    spring: 26, soft: 0.12, damp: 1.0, push: 220, tall: 0.06, limit: [0.64, 0.023, 0.3],
    close: 0.72,                                      // 견디는 각도의 이만큼을 넘었다 돌아오면 아슬아슬
    cat: { reach: 30, quiet: 115, jolt: 1.7, stay: 11 },
    wind: { warn: 1.1, blow: 1.5, power: 2.6 },
    clear: 1.2, ready: 0.9, leave: 0.8,
    points: { dish: 2, gold: 3, close: 3, clean: 50 }, multMax: 6,
    // n: 받을 손님 수, up: 한꺼번에 앉는 수, want: 주문 접시 수, wait: 기다려 주는 시간(접시마다 +1.6초), cat·wind: 나오는 간격
    levels: [
      { n: 3, up: 1, want: [2, 3], wait: 20 },
      { n: 5, up: 2, want: [2, 4], wait: 18 },
      { n: 6, up: 2, want: [2, 5], wait: 16, cat: 9 },
      { n: 7, up: 3, want: [2, 5], wait: 15, cat: 9 },
      { n: 7, up: 3, want: [3, 5], wait: 14, wind: 9 },
      { n: 8, up: 3, want: [3, 6], wait: 12, wind: 12, cat: 11 },
      { n: 9, up: 3, want: [3, 7], wait: 11, wind: 10, cat: 9 },
    ],
  };
  const FOOD = ['cake', 'burger', 'pudding', 'sushi', 'pancake', 'soup'];
  const GUESTS = ['pig', 'cat', 'rabbit', 'frog', 'chick', 'mouse', 'penguin'];

  function levelAt(lv) {
    const n = CFG.levels.length, k = lv - n, last = CFG.levels[n - 1];
    if (k <= 0) return CFG.levels[lv - 1];
    return { n: Math.min(16, last.n + k), up: 3, want: [Math.min(5, 3 + Math.floor(k / 3)), Math.min(9, 7 + Math.floor(k / 3))], wait: Math.max(3, last.wait - 1.1 * k), wind: Math.max(6, last.wind - 0.4 * k), cat: Math.max(6, last.cat - 0.4 * k) };
  }
  const limit = n => Math.max(CFG.limit[2], CFG.limit[0] - CFG.limit[1] * n);
  const pick = (g, list) => list[Math.floor(g.rng() * list.length)];

  function createGame(rng = Math.random) {
    const g = {
      rng, time: 0, t: 0, phase: 'ready', lv: 1, x: 240, v: 0, dir: 0, slow: false, to: null, // dir: 방향키, slow: 살금살금 키, to: 손가락 자리
      stack: [], lean: 0, turn: 0, peak: 0, loadT: 0, serveT: 0, nextId: 1,
      guests: [null, null, null], left: 0, seatT: 0, cat: null, catT: 0, wind: null, windT: 0, slips: 0,
      score: 0, combo: 0, bestCombo: 0, served: 0, tallest: 0, broken: 0, lives: CFG.lives, over: false, events: [],
    };
    begin(g);
    return g;
  }
  function begin(g) {
    const lv = levelAt(g.lv);
    Object.assign(g, { phase: 'ready', t: 0, left: lv.n, seatT: 0.1, cat: null, wind: null, catT: (lv.cat || 1e9) * 0.5, windT: (lv.wind || 1e9) * 0.6, slips: 0 });
    g.events.push({ type: 'level', lv: g.lv });
  }

  // 아래에서 i번째 접시의 가운데 [x, y, 기울기]. 위로 갈수록 더 휜다
  function slot(g, i, n = g.stack.length) {
    const k = (i + 0.5) / Math.max(4, n), a = g.lean * (0.45 + 0.75 * k), h = (i + 0.5) * CFG.dish;
    return [g.x + Math.sin(g.lean * (0.45 + 0.4 * k)) * h * 1.25, CFG.floor - CFG.tray - Math.cos(a * 0.6) * h, a];
  }

  /* ---------- 손님 ---------- */
  function seat(g, dt) {
    const lv = levelAt(g.lv), on = g.guests.filter(q => q && !q.gone).length;
    if (g.left <= 0 || on >= lv.up || (g.seatT -= dt) > 0) return;
    const free = g.guests.map((q, i) => q ? -1 : i).filter(i => i >= 0);
    if (!free.length) return;
    const used = g.guests.filter(Boolean).map(q => q.kind), want = lv.want[0] + Math.floor(g.rng() * (lv.want[1] - lv.want[0] + 1));
    const i = pick(g, free), wait = lv.wait + want * 1.6;
    g.guests[i] = { id: g.nextId++, kind: pick(g, GUESTS.filter(k => !used.includes(k))), want, got: [], wait, full: wait, gone: 0, happy: false, t: 0 };
    g.left--;
    g.seatT = 1.2 + g.rng() * 1.4;
    g.events.push({ type: 'seat', table: i, kind: g.guests[i].kind });
  }
  function guests(g, dt) {
    g.guests.forEach((q, i) => {
      if (!q) return;
      q.t += dt;
      if (q.gone) { if ((q.gone -= dt) <= 0) g.guests[i] = null; return; }
      if ((q.wait -= dt) > 0) return;
      q.wait = 0; q.gone = CFG.leave;
      g.lives--; g.combo = 0; g.slips++;
      g.events.push({ type: 'leave', table: i, lives: g.lives });
      if (g.lives <= 0 && !g.over) { g.over = true; g.events.push({ type: 'over' }); }
    });
  }
  const mult = g => Math.min(CFG.multMax, 1 + Math.floor(g.combo / 3));

  function serve(g, dt) {
    g.serveT = Math.max(0, g.serveT - dt);
    if (g.serveT > 0 || !g.stack.length || Math.abs(g.v) > CFG.serveSpeed) return;
    const i = CFG.tables.findIndex(x => Math.abs(x - g.x) <= CFG.near), q = i >= 0 && g.guests[i];
    if (!q || q.gone || q.got.length >= q.want) return;
    const height = g.stack.length, [x, y] = slot(g, height - 1), d = g.stack.pop();
    // 높이 쌓아 온 접시일수록 값이 크다
    const points = CFG.points.dish * height * mult(g) * (d.gold ? CFG.points.gold : 1);
    q.got.push(d); g.score += points; g.serveT = CFG.serve;
    g.events.push({ type: 'serve', table: i, dish: d, x, y, points, height, n: q.got.length });
    if (q.got.length < q.want) return;
    q.gone = CFG.leave; q.happy = true; g.served++; g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo);
    const tip = Math.ceil(q.wait / q.full * 10) * mult(g);
    g.score += tip;
    g.events.push({ type: 'done', table: i, points: tip, combo: g.combo });
  }

  function load(g, dt) {
    if (g.x > CFG.kitchen || Math.abs(g.v) > CFG.loadSpeed || g.stack.length >= CFG.max || g.phase !== 'play') { g.loadT = Math.min(g.loadT, CFG.load * 0.6); return; }
    if ((g.loadT -= dt) > 0) return;
    g.loadT = CFG.load;
    const d = { food: pick(g, FOOD), gold: g.rng() < 0.07, hue: Math.floor(g.rng() * 4) };
    g.stack.push(d);
    g.tallest = Math.max(g.tallest, g.stack.length);
    g.turn += (g.rng() - 0.5) * 0.14; // 얹힐 때 살짝 흔들린다
    g.events.push({ type: 'load', n: g.stack.length, gold: d.gold });
  }

  /* ---------- 걷기와 기울기 ---------- */
  function walk(g, dt) {
    let want = g.dir * (g.slow ? CFG.tiptoe : CFG.speed);
    if (!g.dir && g.to !== null) want = Math.max(-CFG.speed, Math.min(CFG.speed, (g.to - g.x) * CFG.follow));
    // 끝에서는 미리 천천히
    const room = want > 0 ? CFG.right - g.x : g.x - CFG.left, cap = Math.sqrt(Math.max(0, 2 * 420 * room));
    want = Math.sign(want) * Math.min(Math.abs(want), cap);
    const slow = Math.abs(want) < Math.abs(g.v) || want * g.v < 0, most = (slow ? CFG.brake : CFG.accel) * dt, old = g.v;
    g.v += Math.max(-most, Math.min(most, want - g.v));
    g.x += g.v * dt;
    if (g.x < CFG.left || g.x > CFG.right) { g.x = Math.max(CFG.left, Math.min(CFG.right, g.x)); g.v = 0; }
    return (g.v - old) / dt;
  }
  function sway(g, acc, dt) {
    const n = g.stack.length;
    if (!n) { g.lean *= Math.exp(-dt * 8); g.turn = 0; g.peak = 0; return; }
    const lim = limit(n), k = g.lean / lim, stiff = CFG.spring / (1 + CFG.soft * n);
    const blow = g.wind && g.wind.t > CFG.wind.warn ? g.wind.dir * CFG.wind.power * (0.5 + 0.06 * n) : 0;
    g.turn += (-stiff * g.lean * (1 - 0.55 * k * k) - acc / CFG.push * (1 + CFG.tall * n) - CFG.damp * g.turn + blow) * dt;
    g.lean += g.turn * dt;
    const now = Math.abs(g.lean) / lim;
    if (now >= 1) { crash(g); return; }
    // 아슬아슬하게 버티고 돌아오면 덤
    if (now > CFG.close) g.peak = Math.max(g.peak, now);
    else if (g.peak && now < 0.4) {
      g.peak = 0;
      if (n >= 4) { const points = CFG.points.close * n * mult(g); g.score += points; g.events.push({ type: 'close', points, n }); }
    }
  }
  function crash(g) { // 위쪽 절반쯤이 쏟아진다
    const n = g.stack.length, lost = Math.max(1, Math.ceil(n * 0.55)), out = [];
    for (let i = n - 1; i >= n - lost; i--) { const [x, y] = slot(g, i, n); out.push({ dish: g.stack[i], x, y }); }
    g.stack.length = n - lost;
    const side = Math.sign(g.lean);
    g.lean *= 0.25; g.turn = -side * 0.4; g.peak = 0; g.combo = 0; g.slips++; g.broken += lost;
    g.events.push({ type: 'crash', n: lost, side, out });
  }

  /* ---------- 낮잠 고양이와 선풍기 ---------- */
  function trouble(g, dt) {
    const lv = levelAt(g.lv), C = CFG.cat, W = CFG.wind;
    if (g.cat) {
      const c = g.cat, d = Math.abs(c.x - g.x);
      c.t += dt;
      if (c.awake) { c.x += c.dir * 260 * dt; if (c.x < -80 || c.x > CFG.w + 80) g.cat = null; }
      else if (c.t > 0.7 && d < C.reach && Math.abs(g.v) > C.quiet) { // 뛰다가 걸리면 휘청
        c.awake = true; c.dir = g.v > 0 ? 1 : -1;
        if (g.stack.length) g.turn += Math.sign(g.v) * C.jolt;
        g.v *= 0.35;
        g.events.push({ type: 'trip', x: c.x });
      } else if (c.t > C.stay && d > 60) { c.awake = true; c.dir = c.x > 240 ? 1 : -1; }
    } else if (lv.cat && g.left + g.guests.filter(Boolean).length > 1 && (g.catT -= dt) <= 0) {
      const spots = [140, 242, 350].filter(x => Math.abs(x - g.x) > 80);
      g.cat = { x: pick(g, spots), t: 0, awake: false, dir: 1 };
      g.catT = lv.cat * (0.8 + g.rng() * 0.5);
      g.events.push({ type: 'cat', x: g.cat.x });
    }
    if (g.wind) {
      const w = g.wind, before = w.t;
      w.t += dt;
      if (before <= W.warn && w.t > W.warn) g.events.push({ type: 'blow', dir: w.dir });
      if (w.t > W.warn + W.blow) g.wind = null;
    } else if (lv.wind && (g.windT -= dt) <= 0) {
      g.wind = { dir: g.rng() < 0.5 ? -1 : 1, t: 0 };
      g.windT = lv.wind * (0.8 + g.rng() * 0.5);
      g.events.push({ type: 'fan', dir: g.wind.dir });
    }
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    const acc = walk(g, dt);
    if (g.phase === 'play') { seat(g, dt); trouble(g, dt); }
    sway(g, acc, dt);
    load(g, dt);
    serve(g, dt);
    guests(g, dt);
    if (g.over) return;
    if (g.phase === 'ready') { if (g.t >= CFG.ready) { g.phase = 'play'; g.t = 0; } return; }
    if (g.phase === 'play') {
      if (!g.left && !g.guests.some(Boolean)) {
        const clean = !g.slips, points = clean ? CFG.points.clean * g.lv : 0;
        g.score += points;
        if (clean && g.lives < CFG.lives) g.lives++;
        g.phase = 'clear'; g.t = 0; g.wind = null;
        g.events.push({ type: 'clear', clean, points });
      }
    } else if (g.t >= CFG.clear) { g.lv++; begin(g); }
  }

  // 자동 플레이와 테스트용: 지금 어디로 가면 좋은가. most: 한 번에 드는 접시 수
  function plan(g, most = 6) {
    const open = g.guests.map((q, i) => ({ q, i })).filter(o => o.q && !o.q.gone), need = open.reduce((s, o) => s + o.q.want - o.q.got.length, 0);
    const n = g.stack.length, goal = Math.min(most, Math.max(2, need));
    if (!open.length) return n < Math.min(most, 3) ? { x: 60 } : { x: 130 };
    if (!n) g.fetch = true;
    if (n >= goal) g.fetch = false;
    if (g.fetch) return { x: 60 };
    const o = open.sort((a, b) => a.q.wait - b.q.wait)[0];
    return { x: CFG.tables[o.i], table: o.i };
  }

  const api = { CFG, FOOD, GUESTS, levelAt, limit, createGame, step, slot, mult, plan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
