// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 거리는 칸, 시간은 초
  const CFG = {
    w: 480, h: 640, cols: 6, rows: 8, cell: 72, ox: 24, oy: 50, // 화면에서 철길 판이 놓이는 자리
    lives: 5, space: 0.78, spaceMixed: 1.1, // 앞차와의 최소 거리, 갈 곳이 섞인 줄은 길을 바꿀 틈을 더 준다
    clear: 0.9, grow: 1.9, move: 1.7, // 레벨 끝 여운, 철길이 자라는 시간, 이사하는 시간
    reveal: 2.2,                    // 상자가 열리는 곳(갈림길에 닿기 전 남은 거리)
    nap: 1.7, express: 1.75,        // 조는 시간, 급행의 빠르기
    points: { home: 10, gold: 50, clean: 100 }, comboMax: 10,
    // n: 이번 레벨에 오는 손님 수, houses: 집 수, speed: 초당 칸, gap: 손님 사이(초)
    // line: 줄줄이 올 확률, mixed: 줄 안에서 갈 곳이 다를 확률, box·nap·express: 특별 손님, swap: 이사 횟수
    levels: [
      { n: 5,  houses: 2, speed: 1.35, gap: 2.4 },
      { n: 8,  houses: 3, speed: 1.35, gap: 2.2 },
      { n: 10, houses: 4, speed: 1.35, gap: 2.15, line: 0.3 },
      { n: 12, houses: 5, speed: 1.35, gap: 2.1, line: 0.25, express: 0.2 },
      { n: 14, houses: 6, speed: 1.35, gap: 2.05, line: 0.35, mixed: 0.5, express: 0.12 },
      { n: 15, houses: 6, speed: 1.4,  gap: 2.0, line: 0.25, mixed: 0.5, box: 0.25, express: 0.1 },
      { n: 16, houses: 7, speed: 1.4,  gap: 1.95, line: 0.25, mixed: 0.5, box: 0.12, nap: 0.2, express: 0.1 },
      { n: 18, houses: 8, speed: 1.45, gap: 1.9, line: 0.3, mixed: 0.6, box: 0.15, nap: 0.15, express: 0.12, swap: 1 },
    ],
  };
  const KINDS = ['frog', 'pig', 'chick', 'penguin', 'bear', 'mouse', 'cat', 'rabbit'];

  function levelAt(lv) {
    const n = CFG.levels.length, last = CFG.levels[n - 1], k = lv - n;
    if (k <= 0) return CFG.levels[lv - 1];
    return Object.assign({}, last, {
      n: Math.min(30, last.n + k), speed: Math.min(2.1, last.speed + 0.05 * k), gap: Math.max(1.05, last.gap - 0.07 * k),
      line: Math.min(0.5, last.line + 0.02 * k), swap: Math.min(3, 1 + Math.floor(k / 2)),
    });
  }

  /* ---------- 철길: 칸마다 들어오는 방향(way)과 나가는 방향(outs) ---------- */
  const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 위, 오른쪽, 아래, 왼쪽
  const back = d => (d + 2) % 4;
  const id = (x, y) => y * CFG.cols + x;
  const inGrid = (x, y) => x >= 0 && x < CFG.cols && y >= 0 && y < CFG.rows;
  const pick = (g, list) => list[Math.floor(g.rng() * list.length)];
  function shuffle(g, list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(g.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // (x, y)에서 d로 나가 빈칸을 len칸 지나는 길. 없으면 null
  function walk(g, map, x, y, d, len) {
    const seen = new Set(), out = [];
    const go = (cx, cy, dir, left) => {
      const nx = cx + DIR[dir][0], ny = cy + DIR[dir][1], k = id(nx, ny);
      if (!inGrid(nx, ny) || map[k] || seen.has(k)) return false;
      seen.add(k); out.push({ x: nx, y: ny, way: dir });
      if (left <= 1) return true;
      // 되도록 곧게, 가끔 꺾는다
      const next = shuffle(g, [0, 1, 2, 3].filter(q => q !== back(dir))).sort((a, b) => (b === dir) - (a === dir) + (g.rng() < 0.45 ? 1.5 : 0));
      for (const q of next) if (go(nx, ny, q, left - 1)) return true;
      out.pop();
      return false;
    };
    return go(x, y, d, len) ? out : null;
  }
  function lay(g, path) { // 마지막 칸이 집
    path.forEach((p, i) => {
      const end = i === path.length - 1;
      g.map[id(p.x, p.y)] = { x: p.x, y: p.y, way: p.way, outs: end ? [] : [path[i + 1].way], on: 0, house: end ? g.houses.length : -1, born: g.lv };
    });
    const last = path[path.length - 1];
    g.houses.push({ x: last.x, y: last.y, way: last.way, kind: g.pool[g.houses.length] });
  }
  const cells = g => Object.values(g.map);
  const junctions = g => cells(g).filter(c => c.outs.length > 1);

  // 갈림길 하나와 새 집을 붙인다. 나중에 쓸 빈칸이 넉넉히 남는 자리를 고른다
  function growOne(g) {
    let best = null;
    const spots = cells(g).filter(c => c.house < 0 && c.outs.length === 1 && c.depth > 1);
    const beside = c => DIR.filter(([dx, dy]) => { const q = inGrid(c.x + dx, c.y + dy) && g.map[id(c.x + dx, c.y + dy)]; return q && q.outs.length > 1; }).length;
    for (let i = 0; i < 70 && spots.length; i++) {
      const c = pick(g, spots), dirs = [0, 1, 2, 3].filter(d => d !== back(c.way) && d !== c.outs[0]), d = pick(g, dirs);
      const path = walk(g, g.map, c.x, c.y, d, 2 + Math.floor(g.rng() * 4));
      if (!path) continue;
      const h = path[path.length - 1], used = new Set(path.map(p => id(p.x, p.y)));
      const crowd = DIR.filter(([dx, dy]) => { const q = inGrid(h.x + dx, h.y + dy) && g.map[id(h.x + dx, h.y + dy)]; return q && q.house >= 0; }).length;
      let free = 0; // 다음에 갈라질 수 있는 자리
      for (const q of cells(g)) if (q.house < 0 && q.outs.length === 1) free += DIR.some(([dx, dy]) => inGrid(q.x + dx, q.y + dy) && !g.map[id(q.x + dx, q.y + dy)] && !used.has(id(q.x + dx, q.y + dy))) ? 1 : 0;
      const score = free * 0.5 - crowd * 1.5 - Math.abs(path.length - 3.5) * 0.7 - beside(c) * 4 + g.rng() * 2.5 - (c.depth < 3 ? 1 : 0);
      if (!best || score > best.score) best = { score, c, path };
    }
    if (!best) return false;
    best.c.outs.push(best.path[0].way);
    lay(g, best.path);
    measure(g);
    return true;
  }
  // 터널에서 몇 칸째인지, 갈림길 번호. 한 번 붙은 번호는 바뀌지 않고, 새 갈림길은 다음 번호를 받는다
  function measure(g) {
    const go = (c, depth) => { c.depth = depth; for (const d of c.outs) go(g.map[id(c.x + DIR[d][0], c.y + DIR[d][1])], depth + 1); };
    go(g.start, 0);
    const all = junctions(g);
    let no = Math.max(0, ...all.map(c => c.no || 0));
    all.forEach(c => { if (!c.no) c.no = ++no; });
  }

  function build(g) {
    for (let i = 0; ; i++) {
      Object.assign(g, { map: {}, houses: [], pool: shuffle(g, KINDS) });
      const x = 1 + Math.floor(g.rng() * (CFG.cols - 2)), path = walk(g, g.map, x, -1, 2, 8 + Math.floor(g.rng() * 3));
      if (!path || path[1].way !== 2 || path[path.length - 1].y < 3) continue;
      lay(g, path);
      g.start = g.map[id(x, 0)];
      measure(g);
      // 끝까지 자랄 수 있는 땅인지 미리 해 본다
      const save = JSON.stringify([g.map, g.houses]), most = CFG.levels[CFG.levels.length - 1].houses;
      let ok = 0;
      for (let k = 0; k < 4; k++) {
        while (g.houses.length < most && growOne(g)) { /* 계속 */ }
        if (g.houses.length === most) ok++;
        [g.map, g.houses] = JSON.parse(save);
        g.start = g.map[id(x, 0)];
      }
      if (ok >= 3 || (ok && i > 60)) break;
    }
    while (g.houses.length < levelAt(1).houses && growOne(g)) { /* 첫 갈림길 */ }
  }

  function createGame(rng = Math.random) {
    const g = {
      rng, time: 0, t: 0, phase: 'play', lv: 1, map: {}, houses: [], start: null, pool: [], cars: [], nextId: 1,
      left: 0, wait: 0.8, line: null, fresh: [], swaps: 0, moving: null, slips: 0,
      score: 0, combo: 0, bestCombo: 0, sent: 0, lives: CFG.lives, over: false, events: [],
    };
    build(g);
    begin(g);
    return g;
  }
  function begin(g) {
    const lv = levelAt(g.lv);
    Object.assign(g, { phase: 'play', t: 0, left: lv.n, wait: 0.8, line: null, slips: 0, swaps: lv.swap || 0 });
  }

  /* ---------- 갈림길 ---------- */
  function toggle(g, x, y) {
    const c = g.map[id(x, y)];
    if (g.over || !c || c.outs.length < 2) return false;
    c.on = 1 - c.on;
    g.events.push({ type: 'switch', x, y });
    return true;
  }
  const center = c => [CFG.ox + (c.x + 0.5) * CFG.cell, CFG.oy + (c.y + 0.5) * CFG.cell];
  // 화면 좌표 (px, py)에서 가장 가까운 갈림길
  function near(g, px, py, reach = 62) {
    let best = null;
    for (const c of junctions(g)) { const [x, y] = center(c), d = Math.hypot(px - x, py - y); if (d < reach && (!best || d < best.d)) best = { c, d }; }
    return best && best.c;
  }

  // 칸 안에서 way로 들어와 out으로 나가는 길의 k(0~1) 지점 [x, y, 각도]
  function along(c, out, k) {
    const [cx, cy] = center(c), h = CFG.cell / 2, a = DIR[c.way], b = DIR[out], x0 = cx - a[0] * h, y0 = cy - a[1] * h;
    if (out === c.way) return [x0 + a[0] * h * 2 * k, y0 + a[1] * h * 2 * k, Math.atan2(a[1], a[0])];
    const t = k * Math.PI / 2, s = Math.sin(t), q = 1 - Math.cos(t);
    return [x0 + a[0] * h * s + b[0] * h * q, y0 + a[1] * h * s + b[1] * h * q, Math.atan2(a[1] * Math.cos(t) + b[1] * s, a[0] * Math.cos(t) + b[0] * s)];
  }
  function spot(g, car) { // 아직 터널 안이면 위쪽에
    const c = g.map[car.at];
    if (car.k < 0) { const [x, y] = along(c, c.way, 0); return [x, y + car.k * CFG.cell, Math.PI / 2]; }
    return along(c, car.out === null ? c.way : car.out, car.k);
  }

  /* ---------- 손님 ---------- */
  // 갈림길 c에서 집 h로 가려면 몇 번째 출구인가. 못 가면 -1
  function exitFor(g, c, h) {
    const has = q => q.house === h || q.outs.some(d => has(g.map[id(q.x + DIR[d][0], q.y + DIR[d][1])]));
    return c.outs.findIndex(d => has(g.map[id(c.x + DIR[d][0], c.y + DIR[d][1])]));
  }

  function newCar(g, home, type, room = CFG.space) { // room: 앞차와 띄울 거리
    const c = { id: g.nextId++, home, type, at: id(g.start.x, g.start.y), k: -0.55, out: null, way: 0, open: type !== 'box', nap: 0, napAt: 0, done: false, room };
    c.dist = c.k;
    c.speed = type === 'express' ? CFG.express : 1;
    if (type === 'nap') c.napAt = 2 + g.rng() * 2;
    g.cars.push(c);
    g.events.push({ type: 'spawn', kind: type, x: g.start.x });
    return c;
  }

  function spawn(g, dt) {
    if (g.left <= 0 || (g.wait -= dt) > 0) return;
    const lv = levelAt(g.lv);
    const room = g.line && g.line.mixed ? CFG.spaceMixed : CFG.space;
    if (g.cars.some(c => c.dist < room - 0.55)) { g.wait = 0.05; return; } // 앞차가 아직 터널 앞
    if (g.line) {
      newCar(g, g.line.mixed ? pick(g, g.houses.map((_, i) => i)) : g.line.home, 'plain', room);
      g.left--;
      if (--g.line.n > 0) g.wait = 0; else { g.line = null; g.wait = lv.gap; }
      return;
    }
    if (g.fresh.length) { // 새로 이사 온 친구가 먼저 한 번씩, 얼굴이 보이는 보통 기차로 온다
      newCar(g, g.fresh.shift(), 'plain');
      g.left--; g.wait = lv.gap;
      return;
    }
    const home = Math.floor(g.rng() * g.houses.length);
    let r = g.rng(), type = 'plain';
    for (const k of ['express', 'box', 'nap', 'line']) if ((r -= lv[k] || 0) < 0) { type = k; break; }
    if (g.combo >= 12 && g.combo % 12 < 2 && !g.cars.some(c => c.type === 'gold')) type = 'gold';
    if (type === 'line' && g.left > 1) {
      g.line = { n: Math.min(g.left, 2 + Math.floor(g.rng() * (g.lv > 5 ? 3 : 2))), home, mixed: g.rng() < (lv.mixed || 0) };
      return;
    }
    if (type === 'line') type = 'plain';
    // 급행은 앞차를 다 따라잡지 않을 만큼 기다렸다 나온다
    if (type === 'express' && g.cars.some(c => !c.done && c.dist < 2.6)) { g.wait = 0.3; return; }
    newCar(g, home, type);
    g.left--;
    g.wait = lv.gap * (0.85 + g.rng() * 0.3);
  }

  function drive(g, c, dt) {
    if (c.nap > 0) { c.nap -= dt; if (c.nap <= 0) g.events.push({ type: 'wake', id: c.id }); return; }
    let go = levelAt(g.lv).speed * c.speed * dt;
    // 같은 길 앞차에 부딪히지 않는다
    for (const o of g.cars) {
      if (o === c || o.dist <= c.dist) continue;
      const here = g.map[c.at], next = c.out === null ? null : id(here.x + DIR[c.out][0], here.y + DIR[c.out][1]);
      if ((o.at === c.at && (o.out === c.out || c.out === null || c.k < 0.3)) || o.at === next) go = Math.min(go, Math.max(0, o.dist - c.dist - (c.room || CFG.space)));
    }
    if (c.napAt && c.dist + go >= c.napAt && c.k > 0.2 && g.map[c.at].outs.length < 2) { c.napAt = 0; c.nap = CFG.nap; g.events.push({ type: 'nap', id: c.id }); return; }
    c.k += go; c.dist += go;
    let cell = g.map[c.at];
    if (c.k >= 0 && c.out === null) enter(g, c, cell);
    while (c.k >= 1 && !c.done) {
      cell = g.map[id(cell.x + DIR[c.out][0], cell.y + DIR[c.out][1])];
      c.at = id(cell.x, cell.y); c.k -= 1; c.out = null;
      enter(g, c, cell);
    }
    if (!c.open && ahead(g, c) <= CFG.reveal) { c.open = true; g.events.push({ type: 'open', id: c.id }); }
    if (cell.house >= 0 && c.k >= 0.42) arrive(g, c, cell.house);
  }
  function enter(g, c, cell) { c.out = cell.outs.length ? cell.outs[cell.outs.length > 1 ? cell.on : 0] : cell.way; }

  // 다음 갈림길까지 남은 거리. 갈림길이 없으면 0
  function ahead(g, c) {
    let cell = g.map[c.at], d = -c.k, out = c.out;
    for (let i = 0; i < 40; i++) {
      if ((i || c.out === null) && cell.outs.length > 1) return d;
      if (cell.house >= 0) return 0;
      const q = i || out === null ? cell.outs[0] : out;
      cell = g.map[id(cell.x + DIR[q][0], cell.y + DIR[q][1])]; d += 1;
    }
    return 0;
  }

  function arrive(g, c, house) {
    c.done = true;
    const h = g.houses[house], e = { x: h.x, y: h.y, house, kind: g.houses[c.home].kind, car: c.type };
    if (house === c.home) {
      g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.sent++;
      const points = CFG.points[c.type === 'gold' ? 'gold' : 'home'] * Math.min(CFG.comboMax, 1 + Math.floor((g.combo - 1) / 3));
      g.score += points;
      g.events.push(Object.assign(e, { type: 'home', points, combo: g.combo }));
    } else {
      g.combo = 0; g.lives--; g.slips++;
      g.events.push(Object.assign(e, { type: 'wrong', lives: g.lives }));
      if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
    }
  }

  // 두 집이 자리를 바꾼다. 그동안 모두 멈춘다. 이미 갈림길을 지나 못 가게 되는 손님이 생기는 짝은 고르지 않는다
  function swap(g) {
    const n = g.houses.length, pairs = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push([a, b]);
    const fair = shuffle(g, pairs).find(([a, b]) => g.cars.every(c => {
      const to = c.home === a ? b : c.home === b ? a : c.home;
      return to === c.home || !reach(g, c, c.home) || reach(g, c, to);
    }));
    if (!fair) return false;
    const [a, b] = fair;
    g.moving = { a, b };
    g.phase = 'move'; g.t = 0; g.swaps--;
    g.events.push({ type: 'move', a, b });
    return true;
  }
  // 손님이 지금 자리에서 집 h까지 갈 수 있는가
  function reach(g, c, h) {
    const has = q => q.house === h || q.outs.some(d => has(g.map[id(q.x + DIR[d][0], q.y + DIR[d][1])]));
    const cell = g.map[c.at];
    if (c.out === null || cell.house >= 0) return has(cell);
    return has(g.map[id(cell.x + DIR[c.out][0], cell.y + DIR[c.out][1])]);
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    if (g.phase === 'move') {
      if (g.t < CFG.move) return;
      const { a, b } = g.moving, A = g.houses[a], B = g.houses[b];
      [A.kind, B.kind] = [B.kind, A.kind];
      // 손님은 집 번호가 아니라 친구를 따라간다
      g.cars.forEach(c => { if (c.home === a) c.home = b; else if (c.home === b) c.home = a; });
      if (g.line && g.line.home === a) g.line.home = b; else if (g.line && g.line.home === b) g.line.home = a;
      g.moving = null; g.phase = 'play';
      return;
    }
    if (g.phase === 'clear') {
      if (g.t < CFG.clear) return;
      g.lv++; g.phase = 'grow'; g.t = 0;
      const before = g.houses.length;
      while (g.houses.length < levelAt(g.lv).houses && growOne(g)) g.fresh.push(g.houses.length - 1);
      g.events.push({ type: 'level', lv: g.lv, grew: g.houses.length > before });
      return;
    }
    if (g.phase === 'grow') { if (g.t >= CFG.grow) begin(g); return; }

    spawn(g, dt);
    g.cars.slice().sort((a, b) => b.dist - a.dist).forEach(c => { if (!g.over && !c.done) drive(g, c, dt); });
    g.cars = g.cars.filter(c => !c.done);
    if (g.over) return;
    const lv = levelAt(g.lv);
    // 집 바로 앞에 손님이 없을 때만 이사한다
    if (g.swaps > 0 && g.left < lv.n * (g.swaps / ((lv.swap || 0) + 1)) && g.left > 2 && !g.cars.some(c => toHouse(g, c) < 2.5)) swap(g);
    else if (!g.left && !g.cars.length) {
      const clean = !g.slips;
      if (clean) { g.score += CFG.points.clean * g.lv; if (g.lives < CFG.lives) g.lives++; }
      g.phase = 'clear'; g.t = 0;
      g.events.push({ type: 'clear', clean, points: clean ? CFG.points.clean * g.lv : 0 });
    }
  }
  // 더는 갈림길이 없는 손님이 집까지 남은 거리 (갈림길이 남았으면 넉넉한 값)
  function toHouse(g, c) {
    let cell = g.map[c.at], d = -c.k, out = c.out;
    for (let i = 0; i < 40 && cell.house < 0; i++) {
      if ((i || out === null) && cell.outs.length > 1) return 9;
      const q = i || out === null ? cell.outs[0] : out;
      cell = g.map[id(cell.x + DIR[q][0], cell.y + DIR[q][1])]; d++;
    }
    return d;
  }

  // 지금 바꿔야 할 갈림길 (가장 급한 것). 자동 플레이와 테스트에서 쓴다
  function advice(g, look = 2.2) {
    let best = null;
    for (const j of junctions(g)) {
      // 이 갈림길에 가장 먼저 닿을 손님만 본다
      let first = null;
      for (const c of g.cars) {
        if (!c.open) continue;
        const d = distTo(g, c, j);
        if (d !== null && d >= 0 && (!first || d < first.d)) first = { c, d };
      }
      if (!first || first.d > look) continue;
      const want = exitFor(g, j, first.c.home);
      if (want >= 0 && want !== j.on && (!best || first.d < best.d)) best = { x: j.x, y: j.y, d: first.d, id: first.c.id };
    }
    return best;
  }
  function distTo(g, c, j) { // 지금 갈림길 상태로 갔을 때 j까지의 거리
    let cell = g.map[c.at], d = -c.k, out = c.out;
    for (let i = 0; i < 40; i++) {
      if (cell === j && (i || c.out === null)) return d;
      if (cell.house >= 0) return null;
      const q = i || out === null ? cell.outs[cell.outs.length > 1 ? cell.on : 0] : out;
      cell = g.map[id(cell.x + DIR[q][0], cell.y + DIR[q][1])]; d++;
    }
    return null;
  }

  const api = { CFG, KINDS, DIR, levelAt, createGame, step, toggle, near, center, along, spot, junctions, cells, growOne, exitFor, advice, ahead, swap, id };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
