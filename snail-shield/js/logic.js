// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 거리는 px, 시간은 초, 각도는 라디안(0이 오른쪽, 아래로 돈다)
  const CFG = {
    w: 480, h: 640, cx: 240, cy: 338, rx: 188, ry: 236, // 달팽이 자리, 장난꾸러기들이 서는 타원
    lives: 3,
    shield: { r: 70, inner: 44, half: 0.62, wide: 1.25, turn: 17, key: 5.4 }, // half: 방패 절반 너비, wide: 신나는 시간의 너비
    body: 26,                       // 여기까지 들어오면 맞는다
    perfect: 0.15, magnet: 0.3, hit: 0.3, // 한가운데 판정, 튕긴 것이 끌려가는 각도, 맞는 각도
    back: 560, backPerfect: 860,    // 튕겨 나가는 빠르기
    pop: 0.45, wind: 0.85, hide: 0.27, gone: 0.5, // 나타나기, 던질 준비, 던진 것이 닿은 뒤 두더지가 숨기까지, 도망가기
    clear: 1.1, ready: 1.0, fever: 6, feverEvery: 14, // 신나는 시간, 안 맞고 몇 번 맞혀야 켜지는지
    points: { hit: 10, perfect: 5, chain: 15, clash: 5, food: 20, boss: 200, clean: 50 }, multMax: 8,
    // n: 쫓아낼 수, up: 한꺼번에 나오는 수, speed: 날아오는 빠르기, rest: 던지고 쉬는 시간, gap: 도착 사이 최소 시간
    // monkey·mole·pot: 나올 확률, twin: 연달아 두 번 던질 확률, food: 먹을 것이 오는 간격
    levels: [
      { n: 4,  up: 1, speed: 165, rest: 1.0, gap: 0.8 },
      { n: 7,  up: 2, speed: 175, rest: 1.5, gap: 0.65 },
      { n: 9,  up: 3, speed: 180, rest: 1.8, gap: 0.6, food: 5 },
      { n: 10, up: 3, speed: 185, rest: 1.7, gap: 0.55, food: 6, monkey: 0.45 },
      { n: 5,  up: 2, speed: 190, rest: 1.8, gap: 0.5, food: 6, boss: 5 },
      { n: 11, up: 3, speed: 200, rest: 1.6, gap: 0.5, food: 6, monkey: 0.2, mole: 0.4 },
      { n: 12, up: 3, speed: 205, rest: 1.6, gap: 0.45, food: 6, monkey: 0.25, mole: 0.15, twin: 0.4 },
      { n: 13, up: 4, speed: 210, rest: 1.8, gap: 0.42, food: 5.5, monkey: 0.2, mole: 0.15, pot: 0.35, twin: 0.2 },
      { n: 14, up: 4, speed: 220, rest: 1.7, gap: 0.4, food: 5.5, monkey: 0.25, mole: 0.2, pot: 0.2, twin: 0.25 },
      { n: 6,  up: 3, speed: 225, rest: 1.7, gap: 0.38, food: 5.5, monkey: 0.3, twin: 0.2, boss: 7 },
    ],
  };
  const TAU = Math.PI * 2;
  const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  const diff = (a, b) => Math.abs(wrap(a - b));
  // a 방향으로 장난꾸러기가 서는 곳까지의 거리
  const reach = a => 1 / Math.hypot(Math.cos(a) / CFG.rx, Math.sin(a) / CFG.ry);
  const at = (a, r) => [CFG.cx + Math.cos(a) * r, CFG.cy + Math.sin(a) * r];

  function levelAt(lv) {
    const n = CFG.levels.length;
    if (lv <= n) return CFG.levels[lv - 1];
    const k = lv - n, boss = lv % 5 === 0, base = CFG.levels[boss ? n - 1 : n - 2];
    return Object.assign({}, base, {
      n: Math.min(boss ? 10 : 22, base.n + k), up: Math.min(boss ? 4 : 6, base.up + Math.floor(k / 3)), speed: Math.min(380, 224 + 9 * k),
      rest: Math.max(0.8, 1.7 - 0.06 * k), gap: Math.max(0.24, 0.38 - 0.012 * k), twin: Math.min(0.5, 0.25 + 0.02 * k),
    }, boss ? { boss: Math.min(14, 7 + Math.floor(k / 2)) } : null);
  }

  function createGame(rng = Math.random) {
    const g = {
      rng, time: 0, t: 0, phase: 'ready', lv: 1, left: 0, foes: [], balls: [], nextId: 1, foodAt: 0, bossLeft: false,
      a: -Math.PI / 2, aim: null, turn: 0, fever: 0, spark: 0, hits: 0, hurt: 0,
      score: 0, combo: 0, bestCombo: 0, sent: 0, lives: CFG.lives, over: false, events: [],
    };
    begin(g);
    return g;
  }
  function begin(g) {
    const lv = levelAt(g.lv);
    Object.assign(g, { phase: 'ready', t: 0, left: lv.n, foes: [], balls: [], hits: 0, bossLeft: !!lv.boss, foodAt: g.time + CFG.ready + (lv.food || 0) * 0.6 });
    g.events.push({ type: 'level', lv: g.lv, boss: !!lv.boss });
  }
  const half = g => g.fever > 0 ? CFG.shield.wide : CFG.shield.half;

  /* ---------- 장난꾸러기: pop(나타남) → rest(쉼) → wind(던질 준비) → rest … → gone(도망) / down(두더지가 숨음) ---------- */
  function freeAngle(g) {
    let best = null;
    for (let i = 0; i < 24; i++) {
      const a = g.rng() * TAU - Math.PI, near = Math.min(9, ...g.foes.map(f => diff(f.a, a)));
      if (near > 0.85) return a;
      if (!best || near > best.near) best = { a, near };
    }
    return best.near > 0.6 ? best.a : null;
  }
  function addFoe(g, kind) {
    const a = freeAngle(g);
    if (a === null) return null;
    const f = { id: g.nextId++, kind, a, hp: kind === 'boss' ? levelAt(g.lv).boss : kind === 'pot' ? 2 : 1, state: 'pop', t: 0, wait: 0.25 + g.rng() * 0.5, plan: null, more: 0, dir: g.rng() < 0.5 ? -1 : 1, hurt: 0 };
    if (kind === 'boss') f.max = f.hp;
    g.foes.push(f);
    g.events.push({ type: 'pop', kind, a });
    return f;
  }
  const alive = f => f.state !== 'gone';
  const open = f => alive(f) && f.state !== 'down' && f.state !== 'pop';

  function populate(g) {
    const lv = levelAt(g.lv), up = g.foes.filter(alive).length;
    if (g.bossLeft) { if (addFoe(g, 'boss')) g.bossLeft = false; return; }
    if (g.left <= 0 || up >= lv.up + (g.foes.some(f => f.kind === 'boss' && alive(f)) ? 1 : 0)) return;
    let r = g.rng(), kind = 'squirrel';
    for (const k of ['monkey', 'mole', 'pot']) if ((r -= lv[k] || 0) < 0) { kind = k; break; }
    if (addFoe(g, kind)) g.left--;
  }

  // 도착 시각 t에 방향 a로 오는 것이 이미 정해진 것들과 부딪히지 않는가 (방향키로도 늘 막을 수 있게)
  function fair(g, a, t, food) {
    const lv = levelAt(g.lv), S = CFG.shield, plans = g.balls.filter(b => !b.out && !b.done).map(b => ({ a: b.to, t: b.land, food: b.kind === 'food' || b.kind === 'heart' }));
    g.foes.forEach(f => { if (f.plan) plans.push(f.plan); });
    return plans.every(p => {
      const dt = Math.abs(p.t - t), d = diff(p.a, a);
      if (food && p.food) return dt > 1.5;
      if (food || p.food) return dt > 0.55 || d > S.half + 0.5; // 먹을 것이 오는 쪽에는 방패를 둘 일이 없게
      return dt >= Math.max(d < 0.1 ? 0.2 : lv.gap, Math.max(0, d - 0.35) / S.key + 0.14);
    });
  }
  const travel = (g, a, kind) => (reach(a) - 18 - CFG.shield.r) / (levelAt(g.lv).speed * (kind === 'food' || kind === 'heart' ? 0.62 : 1));

  function planThrow(g, f, wind) {
    const curve = f.kind === 'monkey' ? (g.rng() < 0.5 ? -1 : 1) * (0.7 + g.rng() * 0.5) : f.kind === 'boss' && g.rng() < 0.4 ? (g.rng() < 0.5 ? -0.8 : 0.8) : 0;
    const to = wrap(f.a + curve), t = g.time + wind + travel(g, f.a);
    if (!fair(g, to, t, false)) return false;
    f.plan = { a: to, t, curve };
    return true;
  }
  function launch(g, f) {
    const kind = { squirrel: 'acorn', monkey: 'banana', mole: 'clod', pot: 'acorn', boss: 'cone' }[f.kind];
    g.balls.push({ id: g.nextId++, kind, from: f.a, to: f.plan.a, a: f.a, r: reach(f.a) - 18, r0: reach(f.a) - 18, land: f.plan.t, owner: f.id, out: false, done: false, spin: 0 });
    f.plan = null;
    g.events.push({ type: 'throw', kind: f.kind, a: f.a });
  }

  function think(g, f, dt) {
    const lv = levelAt(g.lv);
    f.t += dt; f.hurt = Math.max(0, f.hurt - dt);
    if (f.kind === 'boss' && alive(f) && f.state !== 'wind') f.a = wrap(f.a + f.dir * 0.32 * dt);
    if (f.state === 'pop') { if (f.t >= CFG.pop) { f.state = 'rest'; f.t = 0; } return; }
    if (f.state === 'down') { if (f.t >= 1.1) { f.state = 'pop'; f.t = 0; f.wait = 0; f.threw = false; g.events.push({ type: 'pop', kind: f.kind, a: f.a }); } return; }
    if (f.state === 'gone') return;
    if (f.state === 'wind') {
      if (f.t < f.wind) return;
      launch(g, f);
      f.state = 'rest'; f.t = 0; f.threw = true; f.until = g.balls[g.balls.length - 1].land + CFG.hide;
      f.wait = f.more > 0 ? 0 : lv.rest * (0.8 + g.rng() * 0.5) * (f.kind === 'boss' ? 0.7 : 1);
      return;
    }
    if (f.kind === 'mole' && f.threw && g.time >= f.until) { f.state = 'down'; f.t = 0; g.events.push({ type: 'hide', a: f.a }); return; }
    if (f.kind === 'mole' && f.threw) return;
    if ((f.wait -= dt) > 0) return;
    const again = f.more > 0, wind = again ? 0.24 : CFG.wind;
    if (!planThrow(g, f, wind)) { f.wait = again ? 0 : 0.12; if (again && f.t > 0.4) { f.more = 0; f.wait = lv.rest; } return; }
    f.more = again ? f.more - 1 : f.kind === 'boss' ? 1 + Math.floor(g.rng() * 2) : f.kind !== 'mole' && g.rng() < (lv.twin || 0) ? 1 : 0;
    f.state = 'wind'; f.t = 0; f.wind = wind;
    g.events.push({ type: 'wind', a: f.a });
  }

  function food(g) {
    const lv = levelAt(g.lv);
    if (!lv.food || g.time < g.foodAt) return;
    const kind = g.lives < CFG.lives && g.rng() < 0.22 ? 'heart' : 'food';
    for (let i = 0; i < 8; i++) {
      const a = g.rng() * TAU - Math.PI, t = g.time + travel(g, a, kind);
      if (g.foes.some(f => alive(f) && diff(f.a, a) < 0.4) || !fair(g, a, t, true)) continue;
      g.balls.push({ id: g.nextId++, kind, from: a, to: a, a, r: reach(a) - 18, r0: reach(a) - 18, land: t, owner: 0, out: false, done: false, spin: 0 });
      g.foodAt = g.time + lv.food * (0.8 + g.rng() * 0.5);
      return;
    }
    g.foodAt = g.time + 0.3;
  }

  /* ---------- 날아오는 것 ---------- */
  const mult = g => Math.min(CFG.multMax, 1 + Math.floor(g.combo / 4));

  // 방패에 맞은 각도만큼 옆으로 튕긴다. 한가운데면 던진 쪽으로 곧장
  function bounce(g, b) {
    const off = wrap(b.a - g.a), perfect = Math.abs(off) <= CFG.perfect || g.fever > 0;
    let a = wrap(g.a - off);
    const owner = g.foes.find(f => f.id === b.owner && open(f));
    if (perfect) a = owner ? owner.a : b.from;
    else { // 가까이 있는 장난꾸러기 쪽으로 살짝 끌린다
      let best = null;
      g.foes.forEach(f => { const d = diff(f.a, a); if (open(f) && d < CFG.magnet && (!best || d < best.d)) best = { d, a: f.a }; });
      if (best) a = best.a;
    }
    Object.assign(b, { out: true, perfect, chain: perfect ? 1 : 0, chained: 0, hit: [] });
    [b.x, b.y] = at(b.a, CFG.shield.r);
    const [u, v] = at(a, reach(a)), d = Math.hypot(u - b.x, v - b.y); // 그 방향의 덤불을 향해 간다
    b.vx = (u - b.x) / d; b.vy = (v - b.y) / d; b.dir = a;
    b.speed = perfect ? CFG.backPerfect : CFG.back;
    g.events.push({ type: 'block', perfect, x: b.x, y: b.y, a: b.a, kind: b.kind });
  }
  const place = f => at(f.a, reach(f.a));

  function knock(g, f, b) {
    f.hp--;
    b.hit.push(f.id);
    g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo);
    const [x, y] = place(f), last = f.hp <= 0;
    const points = (CFG.points.hit + (b.perfect ? CFG.points.perfect : 0) + b.chained * CFG.points.chain) * mult(g) + (last && f.kind === 'boss' ? CFG.points.boss : 0);
    g.score += points;
    f.hurt = 0.4;
    g.events.push({ type: 'knock', kind: f.kind, x, y, points, combo: g.combo, chained: b.chained, perfect: b.perfect, last });
    if (last) { f.state = 'gone'; f.t = 0; f.plan = null; g.sent++; }
    if (g.fever <= 0 && ++g.spark >= CFG.feverEvery) { g.fever = CFG.fever; g.spark = 0; g.events.push({ type: 'fever' }); }
    // 완벽하게 튕긴 것은 가장 가까운 다음 친구에게 한 번 더 간다
    const next = b.chain > 0 && g.foes.filter(q => open(q) && !b.hit.includes(q.id)).map(q => { const [u, v] = place(q); return { q, u, v, d: Math.hypot(u - x, v - y) }; }).sort((p, q) => p.d - q.d)[0];
    if (next) { b.chain--; b.chained++; b.x = x; b.y = y; b.seek = next.q.id; } else b.done = true;
  }

  function fly(g, b, dt) {
    b.spin += dt * 7;
    if (b.out) {
      const seek = b.seek && g.foes.find(f => f.id === b.seek);
      if (seek) { const [u, v] = place(seek), d = Math.hypot(u - b.x, v - b.y) || 1; b.vx = (u - b.x) / d; b.vy = (v - b.y) / d; }
      b.x += b.vx * b.speed * dt; b.y += b.vy * b.speed * dt;
      for (const o of g.balls) { // 날아오던 것과 부딪히면 둘 중 날아오던 것이 떨어진다
        if (o.out || o.done || o.kind === 'food' || o.kind === 'heart') continue;
        const [u, v] = at(o.a, o.r);
        if (Math.hypot(u - b.x, v - b.y) < 24) { o.done = true; g.score += CFG.points.clash * mult(g); g.events.push({ type: 'clash', x: u, y: v, points: CFG.points.clash * mult(g) }); }
      }
      for (const f of g.foes) {
        if (!open(f) || b.hit.includes(f.id)) continue;
        const [u, v] = place(f);
        if (Math.hypot(u - b.x, v - b.y) < (f.kind === 'boss' ? 46 : 32)) { knock(g, f, b); return; }
      }
      if (b.seek && (!seek || !open(seek))) b.seek = 0;
      if (b.x < -160 || b.x > CFG.w + 160 || b.y < -200 || b.y > CFG.h + 200) b.done = true;
      return;
    }
    const treat = b.kind === 'food' || b.kind === 'heart', speed = (b.r0 - CFG.shield.r) / Math.max(0.01, b.span || (b.span = b.land - (g.time - dt)));
    b.r -= speed * dt;
    const k = Math.max(0, Math.min(1, (b.r0 - b.r) / (b.r0 - CFG.shield.r)));
    b.a = wrap(b.from + wrap(b.to - b.from) * (k * k * (3 - 2 * k)));
    if (b.r <= CFG.shield.r && b.r > CFG.shield.inner && diff(b.a, g.a) <= (treat ? CFG.shield.half : half(g)) + (treat ? -0.05 : 0.06)) {
      if (!treat) { bounce(g, b); return; }
      if (g.fever > 0) return; // 신나는 시간에는 먹을 것이 통과한다
      b.done = true;
      const [x, y] = at(b.a, b.r);
      g.events.push({ type: 'spill', x, y });
      return;
    }
    if (b.r > CFG.body) return;
    b.done = true;
    if (b.kind === 'heart') { g.lives = Math.min(CFG.lives, g.lives + 1); g.events.push({ type: 'heal' }); return; }
    if (treat) { const points = CFG.points.food * mult(g); g.score += points; g.events.push({ type: 'eat', points }); return; }
    g.lives--; g.hits++; g.combo = 0; g.spark = 0; g.hurt = 0.7;
    g.events.push({ type: 'hurt', a: b.a, lives: g.lives });
    if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    g.hurt = Math.max(0, g.hurt - dt);
    const S = CFG.shield;
    if (g.turn) { g.a = wrap(g.a + g.turn * S.key * dt); g.aim = null; }
    else if (g.aim !== null) { const d = wrap(g.aim - g.a); g.a = wrap(g.a + Math.sign(d) * Math.min(Math.abs(d), S.turn * dt)); }
    if (g.phase === 'ready') { if (g.t >= CFG.ready) { g.phase = 'play'; g.t = 0; } return; }
    if (g.fever > 0 && (g.fever -= dt) <= 0) { g.fever = 0; g.events.push({ type: 'calm' }); }
    if (g.phase === 'play') { populate(g); food(g); }
    g.foes.forEach(f => think(g, f, dt));
    for (const b of g.balls) { if (!b.done) fly(g, b, dt); if (g.over) return; }
    g.balls = g.balls.filter(b => !b.done);
    g.foes = g.foes.filter(f => f.state !== 'gone' || f.t < CFG.gone);
    if (g.phase === 'play') {
      if (!g.left && !g.bossLeft && !g.foes.some(alive) && !g.balls.some(b => !b.out)) {
        const clean = !g.hits, points = clean ? CFG.points.clean * g.lv : 0;
        g.score += points;
        if (clean && g.lives < CFG.lives) g.lives++;
        g.phase = 'clear'; g.t = 0;
        g.events.push({ type: 'clear', clean, points });
      }
    } else if (g.t >= CFG.clear) { g.lv++; begin(g); }
  }

  // 가장 먼저 막아야 할 것 (자동 플레이와 테스트용). 없으면 null
  function threat(g) {
    let best = null;
    g.balls.forEach(b => { if (!b.out && !b.done && b.kind !== 'food' && b.kind !== 'heart' && b.r > CFG.shield.inner && (!best || b.land < best.land)) best = b; });
    return best;
  }

  const api = { CFG, levelAt, createGame, step, wrap, diff, reach, at, place, half, open, alive, addFoe, threat, mult };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
