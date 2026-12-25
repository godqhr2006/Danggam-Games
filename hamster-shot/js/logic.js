// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 거리는 480×640 화면의 px, 시간은 초
  const CFG = {
    w: 480, h: 640, top: 74, x: 240, y: 548, // 새총 자리
    gravity: 480, speed: [380, 790], angle: 1.35, dt: 1 / 120, limit: 16,
    r: 13, rise: 0.9, grow: 2, fat: 7, fatR: 35, leap: 600, again: 9, // 7개를 먹으면 빵빵해지고, 그 뒤로 9개마다 한 번 더 뛴다
    bounce: { cheese: 0.9, star: 0.9, pepper: 0.9, cookie: 0.8, jelly: 1.25, wall: 0.8 },
    size: { cheese: 15, star: 16, pepper: 15, cookie: 19, jelly: 19 },
    fire: 690,                    // 고추를 먹으면 위로 치솟는 속도
    bed: { y: 622, w: 88, speed: 1.05 }, // 움직이는 방석: 받으면 새총 한 번 더
    shots: 6, settle: 0.45, enter: 0.9, clear: 1.7,
    points: { eat: 10, star: 40, bed: 100, left: 100 }, comboMax: 20,
    // stars: 별치즈 수, n: 전체 개수, cookie·jelly·pepper: 그중 몇 개, move: 흔들리거나 도는 정도
    levels: [
      { stars: 3, n: 26 },
      { stars: 5, n: 30, cookie: 3 },
      { stars: 6, n: 32, pepper: 1, cookie: 3 },
      { stars: 7, n: 34, jelly: 3, move: 0.5 },
      { stars: 8, n: 34, cookie: 5, pepper: 1, move: 0.6 },
      { stars: 9, n: 36, jelly: 3, cookie: 5, pepper: 1, move: 0.7, mouse: 1 },
    ],
  };
  const TAU = Math.PI * 2;

  function levelAt(lv) {
    const n = CFG.levels.length, k = lv - n, z = CFG.levels[n - 1];
    if (k <= 0) return CFG.levels[lv - 1];
    return Object.assign({}, z, { stars: Math.min(20, z.stars + k), n: 36, cookie: Math.min(9, 5 + Math.floor(k / 2)), move: Math.min(1.3, 0.7 + k * 0.05), mouse: Math.min(3, 1 + Math.floor(k / 3)) });
  }

  /* ---------- 치즈 놓기: 무늬마다 묶음(줄이나 고리)으로 돌려준다 ---------- */
  const PATTERNS = {
    rows: () => [0, 1, 2, 3, 4].map(j => ({ sway: j % 2 ? 1 : -1, at: Array.from({ length: j % 2 ? 7 : 8 }, (_, i) => [240 + (i - (j % 2 ? 3 : 3.5)) * 50, 150 + j * 62]) })),
    rings: () => [[240, 275, 118, 16], [240, 275, 58, 7], [66, 170, 0, 1], [414, 170, 0, 1], [66, 390, 0, 1], [414, 390, 0, 1], [46, 280, 0, 1], [434, 280, 0, 1]].map(([x, y, r, n], k) => ({ spin: r ? (k % 2 ? -1 : 1) : 0, c: [x, y], at: Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r]) })),
    twins: () => [[128, 220, 74, 11], [352, 220, 74, 11], [128, 220, 0, 1], [352, 220, 0, 1], [240, 375, 52, 8], [240, 375, 0, 1]].map(([x, y, r, n], k) => ({ spin: r ? (k ? -1 : 1) : 0, c: [x, y], at: Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r]) })),
    smile: () => [0, 1, 2, 3].map(j => ({ sway: j % 2 ? 1 : -1, at: Array.from({ length: 9 - (j % 2) }, (_, i) => { const u = (i - (8 - (j % 2)) / 2) / 4; return [240 + u * 184, 150 + j * 66 + (1 - u * u) * 62]; }) })),
    heart: () => [1, 0.55].map((s, k) => ({ sway: k ? 1 : -1, at: Array.from({ length: k ? 11 : 20 }, (_, i) => { const a = i / (k ? 11 : 20) * TAU; return [240 + 11.2 * s * 16 * Math.pow(Math.sin(a), 3), 268 - s * 10 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; }) })).concat([{ sway: 0, at: [[56, 420], [424, 420], [120, 440], [360, 440]] }]),
    vee: () => [0, 1, 2, 3].map(j => ({ sway: j % 2 ? 1 : -1, at: Array.from({ length: 9 }, (_, i) => [240 + (i - 4) * 47, 150 + j * 60 + (j % 2 ? 1 : -1) * (Math.abs(i - 4) * 13 - 26) + (j % 2 ? -2 : 24)]) })),
  };
  const spot = (o, t) => {
    if (!o.move) return [o.x, o.y];
    if (o.spin) { const a = t * o.spin * o.move * 0.5, dx = o.x - o.c[0], dy = o.y - o.c[1]; return [o.c[0] + dx * Math.cos(a) - dy * Math.sin(a), o.c[1] + dx * Math.sin(a) + dy * Math.cos(a)]; }
    return [o.x + Math.sin(t * o.move * 1.5) * (o.sway || 0) * 22, o.y];
  };

  function build(lv, rng, prev) {
    const spec = levelAt(lv), names = Object.keys(PATTERNS).filter(n => n !== prev), name = lv === 1 ? 'smile' : names[Math.floor(rng() * names.length)];
    let items = [];
    PATTERNS[name]().forEach(g => g.at.forEach(([x, y]) => {
      if (items.every(o => Math.hypot(o.x - x, o.y - y) > 33)) items.push({ x, y, sway: g.sway || 0, spin: g.spin || 0, c: g.c, move: spec.move || 0, kind: 'cheese' });
    }));
    while (items.length > spec.n) items.splice(Math.floor(rng() * items.length), 1);
    items.forEach((o, i) => { o.id = i; });
    const put = (kind, n) => { for (let i = 0; i < 200 && n > 0; i++) { const o = items[Math.floor(rng() * items.length)]; if (o.kind === 'cheese') { o.kind = kind; n--; } } };
    put('star', spec.stars); put('cookie', spec.cookie || 0); put('jelly', spec.jelly || 0); put('pepper', spec.pepper || 0);
    items.forEach(o => { o.r = CFG.size[o.kind]; });
    // 별치즈를 들고 달아나는 생쥐: 좌우로 오간다
    for (let i = 0; i < (spec.mouse || 0); i++) items.push({ id: 900 + i, kind: 'star', mouse: true, r: 18, x: 240, y: 468 - i * 0, sway: 0, spin: 0, move: 0, ph: i / Math.max(1, spec.mouse) * TAU, sp: 0.8 });
    return { name, items };
  }
  const where = (g, o, t = g.clock) => (o.mouse ? [240 + Math.sin(t * o.sp + o.ph) * 200, o.y] : spot(o, t));
  const bedX = (g, t = g.clock) => 240 + Math.sin(t * CFG.bed.speed) * (196 - Math.min(20, g.lv * 2));

  function createGame(rng = Math.random) {
    const g = { rng, time: 0, clock: 0, t: 0, phase: 'enter', lv: 0, shots: CFG.shots, items: [], pattern: '', ball: null, score: 0, eaten: 0, bestEat: 0, fired: 0, over: false, events: [] };
    nextLevel(g);
    return g;
  }
  function nextLevel(g) {
    g.lv++;
    const b = build(g.lv, g.rng, g.pattern);
    Object.assign(g, { items: b.items, pattern: b.name, shots: CFG.shots, phase: 'enter', t: 0, ball: null });
    g.events.push({ type: 'level', lv: g.lv });
  }
  const stars = g => g.items.reduce((n, o) => n + (o.kind === 'star' ? 1 : 0), 0);

  // angle: 위쪽이 0, 오른쪽이 +. power: 0~1
  const velocity = (angle, power) => { const a = Math.max(-CFG.angle, Math.min(CFG.angle, angle)), v = CFG.speed[0] + (CFG.speed[1] - CFG.speed[0]) * Math.max(0, Math.min(1, power)); return [Math.sin(a) * v, -Math.cos(a) * v]; };
  const makeBall = (angle, power) => { const [vx, vy] = velocity(angle, power); return { x: CFG.x, y: CFG.y, vx, vy, r: CFG.r, n: 0, fat: false, age: 0, slow: 0, leaps: 0 }; };
  function shoot(g, angle, power) {
    if (g.over || g.phase !== 'aim' || g.shots <= 0) return false;
    g.shots--; g.fired++;
    g.ball = makeBall(angle, power);
    g.phase = 'fly'; g.t = 0;
    g.events.push({ type: 'shoot', power });
    return true;
  }

  function leap(g, b) {
    b.vy = -CFG.leap; b.vx = Math.max(-260, Math.min(260, b.vx)) || 60; b.leaps++;
  }
  function eat(g, o, b) {
    g.items.splice(g.items.indexOf(o), 1);
    const food = o.kind !== 'cookie' && o.kind !== 'jelly';
    b.n++;
    const points = (o.kind === 'star' ? CFG.points.star : CFG.points.eat) * Math.min(CFG.comboMax, b.n);
    g.score += points;
    if (food) g.eaten++;
    g.bestEat = Math.max(g.bestEat, b.n);
    if (!b.fat) b.r = Math.min(CFG.fatR - 6, CFG.r + b.n * CFG.grow);
    g.events.push({ type: 'eat', kind: o.kind, mouse: !!o.mouse, x: o.px, y: o.py, n: b.n, points, left: stars(g), fat: b.fat });
    if (o.kind === 'pepper') { b.vy = -CFG.fire; b.hot = 0.5; g.events.push({ type: 'fire' }); }
    if (!b.fat && b.n >= CFG.fat) { b.fat = true; b.r = CFG.fatR; leap(g, b); g.events.push({ type: 'fat', x: b.x, y: b.y }); }
    else if (b.fat && (b.n - CFG.fat) % CFG.again === 0) { leap(g, b); g.events.push({ type: 'again', x: b.x, y: b.y }); }
  }

  // 공 하나를 아주 조금 움직인다. 화면 밖으로 나가면 true
  function fly(g, b, dt) {
    b.age += dt; b.vy += CFG.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.hot > 0) b.hot -= dt;
    const wall = CFG.bounce.wall;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * wall; g.events.push({ type: 'wall', x: 0, y: b.y }); }
    if (b.x > CFG.w - b.r) { b.x = CFG.w - b.r; b.vx = -Math.abs(b.vx) * wall; g.events.push({ type: 'wall', x: CFG.w, y: b.y }); }
    if (b.y < CFG.top + b.r && b.vy < 0) { b.y = CFG.top + b.r; b.vy = Math.abs(b.vy) * 0.5; g.events.push({ type: 'wall', x: b.x, y: CFG.top }); }
    const now = g.clock;
    for (let i = g.items.length - 1; i >= 0; i--) {
      const o = g.items[i];
      if (!o) continue;
      const [ox, oy] = where(g, o, now), dx = b.x - ox, dy = b.y - oy, gap = b.r + o.r;
      if (dx * dx + dy * dy >= gap * gap) continue;
      o.px = ox; o.py = oy;
      const plow = b.fat || b.hot > 0, hard = o.kind === 'cookie' || o.kind === 'jelly';
      if (!plow && !hard && b.vy < -60) { b.vx *= CFG.rise; b.vy *= CFG.rise; } // 올라갈 때는 먹으면서 뚫고 간다
      else if (!plow) {
        const d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
        b.x = ox + nx * gap; b.y = oy + ny * gap;
        if (vn < 0) {
          const k = CFG.bounce[o.kind], push = Math.max(-vn * (1 + k), (o.kind === 'jelly' ? 420 : 170) - vn);
          b.vx += nx * push; b.vy += ny * push;
          if (hard) g.events.push({ type: 'bonk', kind: o.kind, id: o.id, x: ox, y: oy });
        }
      }
      if (!hard || plow) { eat(g, o, b); if (!stars(g)) break; }
    }
    const v = Math.hypot(b.vx, b.vy), top = 1050;
    if (v > top) { b.vx *= top / v; b.vy *= top / v; }
    // 과자 사이에 끼면 통 튀어 나온다
    b.slow = v < 70 ? b.slow + dt : 0;
    if (b.slow > 0.35 || b.age > CFG.limit) { b.slow = 0; b.vy = b.age > CFG.limit ? 300 : -330; b.vx = b.x < 240 ? 130 : -130; if (b.age > CFG.limit) b.hot = 2; }
    return b.y > CFG.h + b.r + 20;
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    if (g.phase === 'enter') { g.clock += dt; if (g.t >= CFG.enter) { g.phase = 'aim'; g.t = 0; } return; }
    if (g.phase === 'clear') { g.clock += dt; if (g.t >= CFG.clear) nextLevel(g); return; }
    if (g.phase !== 'fly') {
      g.clock += dt;
      if (g.phase === 'settle' && g.t >= CFG.settle) {
        g.t = 0;
        if (g.shots > 0) g.phase = 'aim'; else { g.over = true; g.events.push({ type: 'over', left: stars(g) }); }
      }
      return;
    }
    const b = g.ball;
    for (let left = dt; left > 1e-9 && g.phase === 'fly'; left -= CFG.dt) {
      const d = Math.min(left, CFG.dt), y0 = b.y;
      g.clock += d;
      const out = fly(g, b, d);
      if (!stars(g)) { // 별치즈를 다 먹었다
        const points = g.shots * CFG.points.left * Math.min(10, g.lv);
        g.score += points; g.phase = 'clear'; g.t = 0;
        g.events.push({ type: 'clear', points, shots: g.shots, x: b.x, y: b.y });
        return;
      }
      if (b.vy > 0 && y0 <= CFG.bed.y && b.y > CFG.bed.y && Math.abs(b.x - bedX(g)) < CFG.bed.w / 2 + b.r * 0.4) {
        g.shots++; g.score += CFG.points.bed; g.ball = null; g.phase = 'settle'; g.t = 0;
        g.events.push({ type: 'bed', x: b.x });
      } else if (out) { g.ball = null; g.phase = 'settle'; g.t = 0; g.events.push({ type: 'miss', n: b.n }); }
    }
  }

  // 미리 보는 길: 처음 부딪힐 때까지
  function preview(g, angle, power, max = 0.9) {
    const b = makeBall(angle, power), dots = [];
    for (let t = 0; t < max; t += CFG.dt) {
      b.vy += CFG.gravity * CFG.dt; b.x += b.vx * CFG.dt; b.y += b.vy * CFG.dt;
      if (b.x < b.r || b.x > CFG.w - b.r) { b.x = Math.max(b.r, Math.min(CFG.w - b.r, b.x)); b.vx *= -CFG.bounce.wall; }
      if (b.y < CFG.top + b.r) break;
      if (dots.length % 1 === 0) dots.push([b.x, b.y]);
      if (g.items.some(o => { const [x, y] = where(g, o, g.clock + t); return Math.hypot(b.x - x, b.y - y) < b.r + o.r; })) break;
    }
    return dots;
  }

  const api = { CFG, PATTERNS, levelAt, build, createGame, step, shoot, preview, where, bedX, stars, velocity };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
