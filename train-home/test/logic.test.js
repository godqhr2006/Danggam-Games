const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG, DIR } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const go = (g, secs, until) => { for (let t = 0; t < secs; t += 1 / 60) { L.step(g, 1 / 60); if (until && until(g)) return true; } return false; };
const types = g => g.events.map(e => e.type);
const solve = g => { for (let i = 0; i < 6; i++) { const a = L.advice(g, 1.2); if (!a) return; L.toggle(g, a.x, a.y); } };
const grown = (seed, houses) => { const g = L.createGame(seeded(seed)); while (g.houses.length < houses && L.growOne(g)); return g; };
// 다음 손님을 정해 준다
const only = (g, home, type) => { g.cars = []; g.left = 0; g.line = null; const c = { id: 900, home, type, at: L.id(g.start.x, g.start.y), k: -0.5, dist: -0.5, out: null, open: type !== 'box', nap: 0, napAt: 0, speed: 1, done: false }; g.cars.push(c); return c; };

test('철길은 모든 집으로 이어지고, 칸이 겹치지 않는다', () => {
  for (let s = 1; s <= 80; s++) {
    const g = grown(s * 7, 8);
    assert.equal(g.houses.length, 8, 'seed ' + s);
    const seen = new Set();
    const visit = c => { const k = L.id(c.x, c.y); assert.ok(!seen.has(k)); seen.add(k); c.outs.forEach(d => { const q = g.map[L.id(c.x + DIR[d][0], c.y + DIR[d][1])]; assert.equal(q.way, d); visit(q); }); };
    visit(g.start);
    assert.equal(seen.size, L.cells(g).length);
    assert.equal(L.junctions(g).length, 7);
    assert.equal(new Set(g.houses.map(h => h.kind)).size, 8);
  }
});

test('갈림길은 되도록 떨어져 있고, 터널 바로 앞에는 없다', () => {
  let touch = 0, all = 0;
  for (let s = 1; s <= 80; s++) {
    const g = grown(s * 7, 8), J = L.junctions(g);
    J.forEach(a => { assert.ok(a.depth >= 2); J.forEach(b => { if (a !== b) { all++; if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 2) touch++; } }); });
    assert.deepEqual(J.map(c => c.no).sort(), [1, 2, 3, 4, 5, 6, 7]);
  }
  assert.ok(touch / all < 0.05, touch / all);
});

test('자라도 있던 길과 집은 그대로다', () => {
  const g = L.createGame(seeded(4)), before = L.cells(g).map(c => [c.x, c.y, c.way, c.house]);
  L.growOne(g);
  before.forEach(([x, y, way, house]) => { const c = g.map[L.id(x, y)]; assert.equal(c.way, way); assert.equal(c.house, house); });
});

test('철길이 자라도 갈림길 번호는 바뀌지 않고, 새 갈림길은 다음 번호를 받는다', () => {
  for (let s = 1; s <= 40; s++) {
    const g = L.createGame(seeded(s * 7));
    while (g.houses.length < 8) {
      const old = L.junctions(g).map(c => [c, c.no]);
      assert.ok(L.growOne(g));
      old.forEach(([c, no]) => assert.equal(c.no, no));
      assert.equal(L.junctions(g).find(c => !old.some(o => o[0] === c)).no, old.length + 1);
    }
  }
});

test('길 그림은 칸과 칸 사이에서 끊기지 않는다', () => {
  const g = grown(3, 8);
  for (const c of L.cells(g)) for (const d of c.outs) {
    const [x, y] = L.along(c, d, 1), q = g.map[L.id(c.x + DIR[d][0], c.y + DIR[d][1])], [u, v] = L.along(q, q.outs[0] === undefined ? q.way : q.outs[0], 0);
    assert.ok(Math.hypot(x - u, y - v) < 0.01);
  }
});

test('제집에 가면 점수와 연속, 남의 집이면 하트가 준다', () => {
  for (const right of [true, false]) {
    const g = L.createGame(seeded(5)), c = only(g, 0, 'plain'), j = L.junctions(g)[0], want = L.exitFor(g, j, 0);
    j.on = right ? want : 1 - want;
    assert.ok(go(g, 20, q => types(q).some(t => t === 'home' || t === 'wrong')));
    assert.equal(types(g).includes('home'), right);
    assert.equal(g.lives, CFG.lives - (right ? 0 : 1));
    assert.equal(g.combo, right ? 1 : 0);
    assert.ok(c.done);
  }
});

test('갈림길은 들어서는 순간에 정해진다', () => {
  const g = L.createGame(seeded(5)), c = only(g, 0, 'plain'), j = L.junctions(g)[0];
  j.on = L.exitFor(g, j, 0);
  go(g, 20, () => c.at === L.id(j.x, j.y) && c.k > 0.1);
  L.toggle(g, j.x, j.y);
  go(g, 20, q => types(q).includes('home') || types(q).includes('wrong'));
  assert.ok(types(g).includes('home'), '이미 들어선 친구는 가던 길로 간다');
});

test('줄지어 와도 사이에 바꾸면 갈라져서 간다', () => {
  let ok = 0;
  for (let s = 1; s <= 20; s++) {
    const g = L.createGame(seeded(s)), a = only(g, 0, 'plain'), b = { ...a, id: 901, home: 1, k: -0.5 - CFG.space, dist: -0.5 - CFG.space };
    g.cars.push(b);
    for (let t = 0; t < 25 && g.cars.length; t += 1 / 60) { solve(g); L.step(g, 1 / 60); }
    if (types(g).filter(t => t === 'home').length === 2) ok++;
  }
  assert.equal(ok, 20);
});

test('갈 곳이 섞인 줄은 같은 곳에 가는 줄보다 띄엄띄엄 온다', () => {
  for (const mixed of [true, false]) {
    const g = L.createGame(seeded(5)), want = mixed ? CFG.spaceMixed : CFG.space;
    g.line = { n: 3, home: 0, mixed }; g.left = 3; g.wait = 0;
    go(g, 5, q => q.cars.length === 3);
    const d = g.cars.map(c => c.dist);
    assert.equal(d.length, 3);
    [d[0] - d[1], d[1] - d[2]].forEach(v => assert.ok(v >= want - 0.01 && v < want + 0.06, `${mixed}: ${v}`));
  }
});

test('앞차를 앞지르거나 겹치지 않는다', () => {
  for (let s = 1; s <= 12; s++) {
    const g = L.createGame(seeded(s * 5));
    g.lv = 8; while (g.houses.length < 8 && L.growOne(g)) { /* 끝까지 */ }
    for (let i = 0; i < 60 * 40 && !g.over; i++) {
      solve(g); L.step(g, 1 / 60); g.lives = 5;
      g.cars.forEach(a => g.cars.forEach(b => { if (a !== b && a.at === b.at && a.out === b.out) assert.ok(Math.abs(a.k - b.k) > 0.3, `${s}: ${a.type} ${b.type} ${a.k} ${b.k}`); }));
    }
  }
});

test('상자는 갈림길에 닿기 전에 열린다', () => {
  let n = 0;
  for (let s = 1; s <= 30; s++) {
    const g = grown(s, 6), c = only(g, 2, 'box'), opened = go(g, 20, () => c.open), left = L.ahead(g, c);
    if (opened && c.dist < 9) { n++; const J = L.junctions(g).some(j => j.depth > c.dist); assert.ok(!J || left > 1 || c.dist < 1, `남은 거리 ${left}`); }
  }
  assert.ok(n > 25);
});

test('잠꾸러기는 갈림길이 아닌 곳에서 졸다가 다시 간다', () => {
  const g = L.createGame(seeded(5)), c = only(g, 0, 'nap');
  c.napAt = 1.5;
  assert.ok(go(g, 20, q => types(q).includes('nap')));
  assert.ok(g.map[c.at].outs.length < 2);
  assert.ok(go(g, CFG.nap + 0.2, q => types(q).includes('wake')));
  assert.ok(go(g, 20, q => !q.cars.length));
});

test('이사: 두 집이 바뀌어도 손님은 자기 친구 집을 찾아간다', () => {
  const g = grown(9, 6), want = g.houses[2].kind;
  const c = only(g, 2, 'plain'); g.left = 0;
  go(g, 1);
  for (let i = 0; i < 6; i++) { L.swap(g); assert.ok(go(g, CFG.move + 0.1, q => q.phase === 'play')); assert.equal(g.houses[c.home].kind, want); }
});

test('이사: 이미 갈림길을 지난 손님이 길을 잃는 이사는 하지 않는다', () => {
  for (let s = 1; s <= 30; s++) {
    const g = grown(s, 8), c = only(g, s % 8, 'plain'), kind = g.houses[c.home].kind;
    for (let i = 0; i < 60 * 150 && g.cars.length; i++) {
      solve(g); L.step(g, 1 / 60);
      if (i % 90 === 60 && g.phase === 'play' && g.cars.length) L.swap(g);
    }
    const end = g.events.find(e => e.type === 'home' || e.type === 'wrong');
    assert.equal(end.type, 'home', 'seed ' + s); assert.equal(end.kind, kind);
  }
});

test('레벨을 마치면 철길이 자라고 다음 레벨이 시작된다', () => {
  const g = L.createGame(seeded(8));
  for (let i = 0; i < 60 * 60 && g.lv < 3; i++) { solve(g); L.step(g, 1 / 60); }
  assert.equal(g.lv, 3);
  assert.equal(g.houses.length, L.levelAt(3).houses);
  assert.equal(g.lives, CFG.lives);
  assert.equal(g.events.filter(e => e.type === 'clear' && e.clean).length, 2);
});

test('새 집이 생기면 그 친구가 첫 손님으로 온다', () => {
  for (let s = 1; s <= 10; s++) {
    const g = L.createGame(seeded(s * 3)), first = {}, last = CFG.levels.length;
    for (let i = 0; i < 60 * 500 && g.lv <= last; i++) {
      solve(g); L.step(g, 1 / 60); g.events.length = 0;
      if (!first[g.lv] && g.phase === 'play' && g.cars.length) first[g.lv] = { home: g.cars[0].home, type: g.cars[0].type };
    }
    for (let lv = 2; lv <= last; lv++) {
      const n = L.levelAt(lv).houses;
      if (n > L.levelAt(lv - 1).houses) assert.deepEqual(first[lv], { home: n - 1, type: 'plain' }, `seed ${s} 레벨 ${lv}`);
    }
    assert.equal(g.fresh.length, 0);
  }
});

test('실수 없이 마치면 하트가 돌아온다', () => {
  const g = L.createGame(seeded(8));
  g.lives = 2;
  for (let i = 0; i < 60 * 60 && g.phase !== 'clear'; i++) { solve(g); L.step(g, 1 / 60); }
  assert.equal(g.lives, 3);
});

test('제때만 바꾸면 어느 레벨도 하트를 잃지 않는다', () => {
  for (let s = 1; s <= 6; s++) {
    const g = L.createGame(seeded(s * 3));
    let slips = 0;
    for (let i = 0; i < 30 * 700 && g.lv < 16; i++) { solve(g); L.step(g, 1 / 30); slips += g.events.filter(e => e.type === 'wrong').length; g.events = []; }
    assert.ok(g.lv >= 14, `seed ${s}: 레벨 ${g.lv}`);
    assert.equal(slips, 0, 'seed ' + s);
  }
});

test('하트를 다 잃으면 한 번만 끝난다', () => {
  const g = L.createGame(seeded(2));
  go(g, 400, q => { const a = L.junctions(q)[0]; if (q.cars[0]) a.on = 1 - Math.max(0, L.exitFor(q, a, q.cars[0].home)); return q.over; });
  assert.ok(g.over);
  assert.equal(types(g).filter(t => t === 'over').length, 1);
  assert.equal(L.toggle(g, L.junctions(g)[0].x, L.junctions(g)[0].y), false);
});

test('누른 곳에서 가까운 갈림길만 바뀐다', () => {
  const g = grown(3, 8), j = L.junctions(g)[2], [x, y] = L.center(j);
  assert.equal(L.near(g, x + 20, y - 15), j);
  assert.equal(L.near(g, -200, -200), null);
  const h = L.cells(g).find(c => c.outs.length === 1);
  assert.equal(L.toggle(g, h.x, h.y), false);
});

test('레벨은 끝없이 어려워지되 바닥이 있다', () => {
  for (let lv = 2; lv < 60; lv++) {
    const a = L.levelAt(lv - 1), b = L.levelAt(lv);
    assert.ok(b.speed >= a.speed && b.speed <= 2.1 && b.gap <= a.gap && b.gap >= 1.05 && b.n >= a.n && b.houses >= a.houses);
  }
});
