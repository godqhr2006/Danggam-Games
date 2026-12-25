const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 키보드 속도로만 움직이며 받고 피하는 봇. aim: 이불 어디로 받을지(-1~1), null이면 아무 데나
function play(seed, secs, dt, aim, lv = 1) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 99), stat = { forced: 0, bounces: 0, most: 0, kinds: {} };
  g.lv = lv; g.rescued = L.levelAt(lv).at;
  const want = {};
  for (let t = 0; t < secs && !g.over; t += dt) {
    const next = L.flying(g)[0], key = next && next.id + ':' + next.bounces;
    if (next && !(key in want)) want[key] = aim == null ? rnd() * 1.8 - 0.9 : aim;
    const to = L.auto(g, next ? want[key] : 0), reach = CFG.keySpeed * dt * L.level(g).pace;
    L.step(g, dt, { move: Math.max(-1, Math.min(1, (to - g.blanket.x) / reach)) });
    stat.most = Math.max(stat.most, g.chicks.length);
    g.events.splice(0).forEach(e => {
      if (e.type === 'jump') stat.kinds[e.kind] = (stat.kinds[e.kind] || 0) + 1;
      if (e.type === 'bounce') { stat.bounces++; if (e.forced) stat.forced++; }
    });
  }
  return { g, stat };
}

// 원하는 종류를 하늘에 띄운다: 착지 직전에 종류만 바꾼다
function hitKind(kind, aim, away = 0) {
  const g = L.createGame(seeded(5)), c = untilLanding(g);
  c.kind = kind;
  g.blanket.x = c.landX - aim * L.level(g).half + away;
  g.events = [];
  L.step(g, 0.03);
  return { g, c };
}

// 첫 병아리가 떨어지기 직전까지 돌린다
function untilLanding(g) {
  while (!g.chicks.length) L.step(g, 0.01);
  const c = g.chicks[0];
  while (c.landAt - g.time > 0.02) L.step(g, 0.01);
  return c;
}
function hit(aim) {
  const g = L.createGame(seeded(5)), c = untilLanding(g);
  g.blanket.x = c.landX - aim * L.level(g).half;
  g.events = [];
  L.step(g, 0.03);
  return { g, c, e: g.events.find(e => e.type === 'bounce') };
}

for (const [name, aim] of [['한가운데', 0], ['왼쪽 끝', -0.9], ['오른쪽 끝', 0.9], ['아무 데나', null]]) {
  test('키보드 속도로도 전부 받을 수 있다: ' + name, () => {
    let forced = 0, bounces = 0, most = 0;
    for (let seed = 1; seed <= 40; seed++) {
      for (const dt of [1 / 60, 1 / 30]) {
        const { g, stat } = play(seed, 180, dt, aim);
        assert.equal(g.lives, CFG.lives, `seed ${seed}, dt ${dt}, 구한 수 ${g.rescued}`);
        forced += stat.forced; bounces += stat.bounces; most = Math.max(most, stat.most);
      }
    }
    assert.ok(forced < bounces * 0.01, `억지로 둥지에 보낸 횟수 ${forced}/${bounces}`);
    assert.ok(most >= 3);
  });
}

test('한가운데로 받으면 끝으로 받을 때보다 훨씬 높이 뜬다', () => {
  const mid = hit(0), edge = hit(0.9);
  assert.ok(mid.e.perfect && !edge.e.perfect);
  assert.ok(mid.c.air > edge.c.air * 1.4);
});

test('오른쪽으로 받으면 왼쪽으로 받을 때보다 멀리 간다', () => {
  assert.ok(hit(0.9).c.landX > hit(-0.9).c.landX + 80);
});

test('한가운데가 이어지면 점수가 불어나고, 빗맞으면 끊긴다', () => {
  const g = L.createGame(seeded(5));
  const points = [];
  for (const aim of [0, 0, 0.8]) {
    while (!g.chicks.length) L.step(g, 0.01);
    const n = points.length;
    while (points.length === n) {
      const c = g.chicks.filter(c => !c.nest).sort((a, b) => a.landAt - b.landAt)[0];
      L.step(g, 0.01, c ? { to: c.landX - aim * L.level(g).half } : {});
      g.events.splice(0).forEach(e => { if (e.type === 'bounce') points.push(e.points); });
    }
  }
  assert.deepEqual(points, [10, 20, 10]);
  assert.equal(g.combo, 0);
});

test('이불을 벗어나면 놓치고, 가만히 있으면 세 번 만에 끝난다', () => {
  const g = L.createGame(seeded(3));
  let misses = 0;
  for (let i = 0; i < 6000 && !g.over; i++) {
    L.step(g, 0.02, { to: CFG.maxX });
    g.events.splice(0).forEach(e => { if (e.type === 'miss') misses++; });
  }
  assert.ok(g.over);
  assert.equal(misses, 3);
});

test('둥지에 들어간 병아리는 한 번만 세고 사라진다', () => {
  const g = L.createGame(seeded(4));
  let rescues = 0;
  for (let i = 0; i < 6000; i++) {
    const c = g.chicks.filter(c => c.state === 'air' && !c.nest).sort((a, b) => a.landAt - b.landAt)[0];
    L.step(g, 0.01, c ? { to: c.landX } : {});
    g.events.splice(0).forEach(e => { if (e.type === 'rescue') rescues++; });
  }
  assert.ok(rescues > 5);
  assert.equal(g.rescued, rescues);
});

test('이불은 화면 밖으로 나가지 않는다', () => {
  const g = L.createGame(seeded(1));
  L.step(g, 0.01, { drag: -9999 });
  assert.equal(g.blanket.x, CFG.minX);
  L.step(g, 0.01, { drag: 9999 });
  assert.equal(g.blanket.x, CFG.maxX);
});

test('끝없는 레벨에서도 전부 받고 피할 수 있고, 모든 종류가 나온다', () => {
  for (const lv of [5, 6, 9, 14, 25]) for (let seed = 1; seed <= 12; seed++) for (const aim of [0, null]) {
    const { g, stat } = play(seed, 120, 1 / 60, aim, lv);
    assert.equal(g.lives, CFG.lives, `레벨 ${lv}, seed ${seed}, aim ${aim}`);
    assert.ok(stat.forced <= stat.bounces * 0.02, `레벨 ${lv}: ${stat.forced}/${stat.bounces}`);
    if (seed === 1) assert.deepEqual(Object.keys(stat.kinds).sort(), ['bomb', 'fluff', 'heavy', 'normal']);
  }
});

test('레벨은 구한 수로 오르고 끝없이 어려워진다', () => {
  for (let lv = 1; lv < 40; lv++) {
    const a = L.levelAt(lv), b = L.levelAt(lv + 1);
    assert.ok(b.at > a.at && b.half <= a.half && b.pace >= a.pace && b.chicks >= a.chicks);
  }
  const { g } = play(1, 60, 1 / 60, 0);
  assert.ok(g.lv > 3 && g.rescued >= L.level(g).at && g.rescued < L.levelAt(g.lv + 1).at);
});

test('처음 두 레벨에는 보통 병아리만 나온다', () => {
  for (const lv of [1, 2]) { const l = L.levelAt(lv); assert.equal(l.heavy + l.fluff + l.bomb, 0); }
});

test('묵직한 병아리는 낮게, 솜털 병아리는 오래 뜬다', () => {
  const air = k => hitKind(k, 0).c.air;
  assert.ok(air('heavy') < air('normal') && air('normal') < air('fluff'));
});

test('폭탄은 받으면 하트를 잃고, 피하면 아무 일도 없다', () => {
  const hit = hitKind('bomb', 0).g, dodge = hitKind('bomb', 0, 120).g;
  assert.equal(hit.lives, CFG.lives - 1);
  assert.ok(hit.events.some(e => e.type === 'boom'));
  assert.equal(dodge.lives, CFG.lives);
  assert.ok(dodge.events.some(e => e.type === 'fizz'));
  assert.equal(dodge.score, 0);
});

test('별은 병아리가 닿으면 한 번만 점수를 주고 사라진다', () => {
  const g = L.createGame(seeded(5));
  while (!g.chicks.length) L.step(g, 0.01);
  g.star = { x: g.chicks[0].x, y: g.chicks[0].y, t: 0 };
  L.step(g, 0.01); L.step(g, 0.01);
  assert.equal(g.score, CFG.star.points);
  assert.equal(g.star, null);
});

test('한가운데로만 받으면 별에 닿을 수 있다', () => {
  let stars = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const g = L.createGame(seeded(seed));
    for (let i = 0; i < 6000; i++) { L.step(g, 0.01, { to: L.auto(g) }); g.events.splice(0).forEach(e => { if (e.type === 'star') stars++; }); }
  }
  assert.ok(stars >= 10, `별 ${stars}개`);
});

test('놓친 병아리는 걸어서 화면 밖으로 나간다', () => {
  const { g, c } = hitKind('normal', 0, 150);
  assert.equal(c.state, 'miss');
  for (let i = 0; i < 400; i++) { g.wait = 9; L.step(g, 0.02); }
  assert.equal(g.chicks.length, 0);
});

test('끝난 뒤에는 아무것도 바뀌지 않는다', () => {
  const g = L.createGame(seeded(3));
  while (!g.over) L.step(g, 0.02, { to: CFG.maxX });
  const before = JSON.stringify(g);
  L.step(g, 0.5, { move: -1 });
  assert.equal(JSON.stringify(g), before);
});
