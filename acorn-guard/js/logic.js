// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 거리는 480×640 화면의 px, 시간은 초
  const CFG = {
    w: 480, h: 640, cols: 5, rows: 3, x0: 80, y0: 175, dx: 80, dy: 130, // 그루터기 자리
    lanes: [110, 240, 370, 500], left: 26, right: 454, pile: [240, 500],
    acorns: 20, cost: 3, costUp: 1, costEvery: 5, // 도토리는 목숨이자 돈. 다섯 번 부를 때마다 값이 오른다
    maxTier: 5, tier: [1, 2.3, 5.2, 11.5, 25], range: 8, // 합칠 때마다 세지는 배수와 늘어나는 사거리
    // dmg: 한 번에 주는 힘, every: 던지는 간격, area: 터지는 넓이, slow: 느려지는 정도
    friends: {
      squirrel: { dmg: 10, every: 0.55, range: 118 },
      owl: { dmg: 34, every: 1.6, range: 178 },
      hedgehog: { dmg: 9, every: 1.0, range: 100, area: 58 },
      rabbit: { dmg: 4, every: 1.1, range: 118, slow: 0.45, slowT: 1.6, area: 46 },
    },
    // hp·speed는 배수, steal: 한 번에 집는 도토리, drop: 쫓아내면 떨어뜨리는 도토리
    thieves: {
      raccoon: { hp: 1, speed: 1, steal: 1, drop: 1, r: 17 },
      weasel: { hp: 0.6, speed: 1.75, steal: 1, drop: 1, r: 14 },
      badger: { hp: 3.4, speed: 0.68, steal: 2, drop: 2, r: 21 },
      mole: { hp: 1.3, speed: 0.95, steal: 1, drop: 1, r: 16, dig: true },
      bear: { hp: 10, speed: 0.55, steal: 4, drop: 5, r: 32 },
    },
    hp: 30, hpUp: 1.46, speed: 122, speedUp: 0.015, runaway: 1.35, // 도토리를 든 도둑은 온 길로 달아난다
    count: 9, countUp: 1.8, countMax: 44, gap: 0.72, gapMin: 0.26, rest: 2.5, first: 5,
    points: { kill: 10, save: 30, wave: 50, merge: 20 }, clean: 2,
  };
  const KINDS = Object.keys(CFG.friends);

  /* ---------- 길: 네 줄을 어떤 차례로 지나는지. 세 물결마다 바뀐다 ---------- */
  const ROUTES = [[0, 1, 2, 3], [0, 2, 1, 3], [1, 0, 2, 3], [2, 1, 0, 3]];
  function route(n) {
    const order = ROUTES[Math.floor(n / 2) % ROUTES.length], flip = n % 2 === 1, pts = [];
    let side = flip; // true면 오른쪽에서 시작
    order.forEach((l, i) => {
      const y = CFG.lanes[l], a = side ? CFG.right : CFG.left, b = side ? CFG.left : CFG.right;
      if (!i) pts.push([side ? CFG.w + 40 : -40, y]);
      pts.push([a, y]);
      pts.push(i === order.length - 1 ? CFG.pile.slice() : [b, y]);
      side = !side;
    });
    const seg = []; let len = 0;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (d) seg.push({ a: pts[i - 1], b: pts[i], from: len, d }); len += d; }
    return { pts, seg, len };
  }
  function at(path, s) {
    const q = Math.max(0, Math.min(path.len, s)), e = path.seg.find(k => q <= k.from + k.d) || path.seg[path.seg.length - 1], u = (q - e.from) / e.d;
    return [e.a[0] + (e.b[0] - e.a[0]) * u, e.a[1] + (e.b[1] - e.a[1]) * u];
  }
  const slotXY = i => [CFG.x0 + (i % CFG.cols) * CFG.dx, CFG.y0 + Math.floor(i / CFG.cols) * CFG.dy];

  // 물결마다 나올 도둑들
  function waveList(wave, rng) {
    const n = Math.min(CFG.countMax, Math.floor(CFG.count + CFG.countUp * (wave - 1))), list = [];
    for (let i = 0; i < n; i++) {
      const r = rng();
      list.push(wave >= 6 && r < 0.16 ? 'mole' : wave >= 4 && r < 0.34 ? 'badger' : wave >= 2 && r < 0.6 ? 'weasel' : 'raccoon');
    }
    if (wave % 5 === 0) for (let i = 0; i < Math.ceil(wave / 15); i++) list.push('bear');
    return list;
  }

  function createGame(rng = Math.random) {
    return {
      rng, time: 0, t: CFG.rest - CFG.first, phase: 'rest', wave: 0, path: route(0), queue: [], wait: 0,
      slots: Array(CFG.cols * CFG.rows).fill(null), thieves: [], shots: [], acorns: CFG.acorns, called: 0, stolen: 0, waveStolen: 0, nextId: 1,
      score: 0, chased: 0, merges: 0, bestTier: 1, over: false, events: [],
    };
  }
  const price = g => CFG.cost + CFG.costUp * Math.floor(g.called / CFG.costEvery);

  // 친구 부르기. 도토리를 하나는 남겨야 한다
  function call(g, slot = -1) {
    if (g.over || g.acorns <= price(g)) return -1;
    const free = g.slots.map((f, i) => (f ? -1 : i)).filter(i => i >= 0);
    if (!free.length) return -1;
    const i = free.includes(slot) ? slot : free[Math.floor(g.rng() * free.length)];
    // 처음 셋은 다람쥐 둘을 보장해 합치기를 바로 해 볼 수 있다
    const kind = g.called < 2 ? 'squirrel' : KINDS[Math.floor(g.rng() * KINDS.length)];
    g.acorns -= price(g); g.called++;
    g.slots[i] = { id: g.nextId++, kind, tier: 1, wait: 0.3, look: 1 };
    g.events.push({ type: 'call', slot: i, kind });
    return i;
  }
  // 끌어서 옮기기: 빈자리면 이사, 같은 친구면 합체, 다르면 자리 바꾸기
  function move(g, a, b) {
    const p = g.slots[a], q = g.slots[b];
    if (g.over || !p || a === b || b < 0 || b >= g.slots.length) return '';
    if (q && q.kind === p.kind && q.tier === p.tier && p.tier < CFG.maxTier) {
      g.slots[a] = null; q.tier++; q.wait = 0.15; g.merges++;
      g.bestTier = Math.max(g.bestTier, q.tier);
      g.score += CFG.points.merge * q.tier;
      g.events.push({ type: 'merge', slot: b, kind: q.kind, tier: q.tier });
      return 'merge';
    }
    g.slots[a] = q; g.slots[b] = p;
    g.events.push({ type: 'move', slot: b });
    return q ? 'swap' : 'move';
  }
  const power = f => CFG.friends[f.kind].dmg * CFG.tier[f.tier - 1];
  const reach = f => CFG.friends[f.kind].range + CFG.range * (f.tier - 1);
  const hidden = o => o.kind === 'mole' && !o.loot && o.s > 0 && Math.floor((o.s + 60) / 150) % 2 === 1; // 두더지는 땅속에 있으면 못 맞힌다

  function hurt(g, o, dmg) {
    if (o.hp <= 0) return;
    o.hp -= dmg; o.hit = 0.12;
    if (o.hp > 0) return;
    const T = CFG.thieves[o.kind], back = o.loot;
    g.acorns += T.drop + back; g.stolen -= back;
    const points = (o.kind === 'bear' ? 20 : 1) * CFG.points.kill * Math.max(1, g.wave) + (back ? CFG.points.save : 0);
    g.score += points; g.chased++;
    g.events.push({ type: 'chase', kind: o.kind, x: o.x, y: o.y, points, drop: T.drop + back, back });
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    if (g.phase === 'rest' && g.t >= CFG.rest) {
      g.wave++; g.phase = 'wave'; g.t = 0; g.wait = 0; g.waveStolen = 0;
      g.queue = waveList(g.wave, g.rng);
      g.events.push({ type: 'wave', wave: g.wave, boss: g.wave % 5 === 0 });
    }
    if (g.queue.length && g.phase === 'wave' && (g.wait -= dt) <= 0) {
      const kind = g.queue.shift(), T = CFG.thieves[kind], max = CFG.hp * T.hp * Math.pow(CFG.hpUp, g.wave - 1);
      g.thieves.push({ id: g.nextId++, kind, s: 0, hp: max, max, loot: 0, slow: 0, hit: 0, x: -40, y: 0, r: T.r });
      g.wait = Math.max(CFG.gapMin, CFG.gap - g.wave * 0.03) * (0.7 + g.rng() * 0.6);
    }
    const base = CFG.speed * (1 + CFG.speedUp * g.wave);
    for (const o of g.thieves) {
      const T = CFG.thieves[o.kind], v = base * T.speed * (o.slow > 0 ? 1 - CFG.friends.rabbit.slow : 1) * (o.loot ? CFG.runaway : 1);
      o.slow = Math.max(0, o.slow - dt); o.hit = Math.max(0, o.hit - dt);
      o.s += (o.loot ? -v : v) * dt;
      const [x, y] = at(g.path, o.s); if (Math.abs(x - o.x) > 0.01) o.dir = Math.sign(x - o.x); o.x = x; o.y = y;
      if (!o.loot && o.s >= g.path.len) { // 도토리 더미에 닿았다
        o.loot = Math.min(T.steal, g.acorns); g.acorns -= o.loot; g.stolen += o.loot; g.waveStolen += o.loot;
        g.events.push({ type: 'steal', n: o.loot, kind: o.kind });
        if (g.acorns <= 0) { g.over = true; g.events.push({ type: 'over' }); return; }
      } else if (o.loot && o.s <= 0) { o.gone = true; g.events.push({ type: 'escape', n: o.loot, y: o.y }); }
    }
    g.slots.forEach((f, i) => {
      if (!f || (f.wait -= dt) > 0) return;
      const F = CFG.friends[f.kind], [x, y] = slotXY(i), far = reach(f);
      let best = null, top = -1;
      for (const o of g.thieves) {
        if (o.gone || o.hp <= 0 || hidden(o) || Math.hypot(o.x - x, o.y - y) > far + o.r) continue;
        const want = (o.loot ? 9999 - o.s : o.s) - (f.kind === 'rabbit' && o.slow > 0.4 ? 5000 : 0); // 훔쳐 달아나는 도둑부터, 그다음 더미에 가까운 도둑
        if (!best || want > top) { best = o; top = want; }
      }
      if (!best) { f.wait = 0.06; return; }
      f.wait = F.every; f.look = Math.sign(best.x - x) || 1; f.act = g.time;
      g.shots.push({ kind: f.kind, tier: f.tier, x, y: y - 10, to: best, tx: best.x, ty: best.y, t: 0, life: f.kind === 'owl' ? 0.16 : 0.22, sx: x, sy: y - 10 });
      g.events.push({ type: 'throw', kind: f.kind, slot: i });
    });
    for (const s of g.shots) {
      s.t += dt; const u = Math.min(1, s.t / s.life);
      if (s.to.hp > 0 && !s.to.gone) { s.tx = s.to.x; s.ty = s.to.y; }
      s.x = s.sx + (s.tx - s.sx) * u; s.y = s.sy + (s.ty - s.sy) * u - Math.sin(u * Math.PI) * 16;
      if (u < 1) continue;
      const F = CFG.friends[s.kind], dmg = F.dmg * CFG.tier[s.tier - 1], hits = F.area ? g.thieves.filter(o => !hidden(o) && Math.hypot(o.x - s.tx, o.y - s.ty) < F.area + s.tier * 4 + o.r * 0.5) : [s.to];
      hits.forEach(o => { if (F.slow) o.slow = Math.max(o.slow, F.slowT + s.tier * 0.25); hurt(g, o, dmg); });
      g.events.push({ type: 'hit', kind: s.kind, x: s.tx, y: s.ty, tier: s.tier });
    }
    g.shots = g.shots.filter(s => s.t < s.life);
    g.thieves = g.thieves.filter(o => o.hp > 0 && !o.gone);
    if (g.phase === 'wave' && !g.queue.length && !g.thieves.length) {
      const clean = g.waveStolen === 0, points = clean ? CFG.points.wave * g.wave : 0;
      g.score += points; if (clean) g.acorns += CFG.clean;
      g.phase = 'rest'; g.t = 0;
      g.events.push({ type: 'calm', clean, points });
      if (g.wave % 3 === 0) { g.path = route(g.wave / 3); g.events.push({ type: 'route' }); }
    }
  }

  const api = { CFG, KINDS, route, at, slotXY, waveList, createGame, price, call, move, power, reach, hidden, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
