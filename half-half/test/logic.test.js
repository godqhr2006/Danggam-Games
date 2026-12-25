const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = (a, b, e = 0.001) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const go = (g, secs) => { for (let t = 0; t < secs; t += 1 / 60) L.step(g, 1 / 60); };
const cutLine = (g, l) => L.cut(g, ...l.a, ...l.b);

// 같은 종류의 주문을 앞에 놓는다
function table(type, lv = 9, seed = 3) {
  const g = L.createGame(seeded(seed));
  g.lv = lv;
  L.next(g, type);
  if (type !== 'move') g.order.move = null;
  go(g, CFG.enter + 0.05);
  g.events = [];
  return g;
}

test('넓이: 네모를 반으로 자르면 절반', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  near(Math.abs(L.area(sq)), 100);
  near(Math.abs(L.area(L.clip(sq, { a: [3, -5], b: [3, 20] }, 1))), 30);
  near(Math.abs(L.area(L.clip(sq, { a: [3, -5], b: [3, 20] }, -1))), 70);
});

test('오목한 모양과 구멍 난 모양도 조각을 더하면 전체와 같다', () => {
  const g = L.createGame(seeded(8)), rnd = seeded(5);
  for (const kind of Object.keys(L.FOODS)) for (let i = 0; i < 40; i++) {
    const f = L.makeFood(g, kind, { bitten: i % 2 === 1 });
    const l = { a: [rnd() * 200 - 100, rnd() * 200 - 100], b: [rnd() * 200 - 100, rnd() * 200 - 100] };
    near(L.split(f, L.piece(f, []), l).reduce((s, p) => s + p.frac, 0), 1);
  }
});

test('넓이가 점을 뿌려 센 값과 맞다 (도넛, 한 입 베인 것 포함)', () => {
  const g = L.createGame(seeded(8)), rnd = seeded(15);
  for (const kind of Object.keys(L.FOODS)) {
    const f = L.makeFood(g, kind, { bitten: true }), l = { a: [-20, 15], b: [40, -10] };
    const [p] = L.split(f, L.piece(f, []), l), h = p.planes[0];
    let all = 0, on = 0;
    for (let i = 0; i < 30000; i++) {
      const x = rnd() * 280 - 140, y = rnd() * 280 - 140;
      if (!L.inside(f.poly, x, y) || (f.hole && L.inside(f.hole, x, y))) continue;
      all++;
      if (((h.l.b[0] - h.l.a[0]) * (y - h.l.a[1]) - (h.l.b[1] - h.l.a[1]) * (x - h.l.a[0])) * h.s > 0) on++;
    }
    near(p.frac, on / all, 0.02);
  }
});

test('화면 좌표와 간식 좌표를 오가도 제자리', () => {
  const f = L.makeFood(L.createGame(seeded(2)), 'pear');
  f.x = 240; f.y = 400;
  const p = L.toWorld(f, L.toLocal(f, [201, 377]));
  near(p[0], 201); near(p[1], 377);
});

test('간식은 도마 안에 들어오고 크기가 비슷하다', () => {
  const g = L.createGame(seeded(4));
  for (const kind of Object.keys(L.FOODS)) for (let i = 0; i < 60; i++) {
    const f = L.makeFood(g, kind, { bitten: i % 2 === 1, size: 1.08 });
    const w = f.poly.map(p => L.toWorld(f, p)), A = Math.abs(L.area(w));
    assert.ok(A > 16000 && A < 38000, kind + ' 넓이 ' + A);
    assert.ok(w.every(p => Math.hypot(...p) < 190 && Math.abs(p[0]) < 165 && Math.abs(p[1]) < 165), kind + ' 크기');
  }
});

test('베어 물기는 넓이를 줄이고 모양을 망가뜨리지 않는다', () => {
  const g = L.createGame(seeded(6));
  let bitten = 0;
  for (let i = 0; i < 200; i++) {
    const kind = ['melon', 'pear', 'banana', 'fish', 'cookie'][i % 5], f = L.makeFood(g, kind, { bitten: true });
    bitten += f.bites;
    assert.ok(Math.abs(L.area(f.poly)) > 6000, kind);
    // 이웃한 점이 멀리 튀지 않는다
    f.poly.forEach((p, k) => { const q = f.poly[(k + 1) % f.poly.length]; assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 30, kind); });
  }
  assert.ok(bitten > 180);
});

test('딱 반으로 자르면 완벽, 조금 어긋나면 등급이 내려간다', () => {
  for (const [miss, grade] of [[0, 'perfect'], [0.02, 'great'], [0.04, 'good'], [0.065, 'ok'], [0.3, 'bad']]) {
    const g = table(null, 1);
    g.order.goals = [1, 1]; g.lv = 1;
    assert.equal(cutLine(g, L.lineFor(g.order.food, 0.7, 0.5 + miss)), 'cut');
    go(g, CFG.verdict + 0.05);
    assert.equal(g.result.grade, grade);
    assert.equal(g.lives, CFG.lives - (grade === 'bad' ? 1 : 0));
    assert.equal(g.score > 0, grade !== 'bad');
  }
});

test('비율 주문: 큰 조각은 많이 먹는 친구에게 가고, 반으로 자르면 틀린다', () => {
  const g = table('ratio', 3);
  const { food, goals } = g.order;
  assert.notEqual(goals[0], goals[1]);
  cutLine(g, L.lineFor(food, 0.4, Math.max(...goals) / 3));
  const big = goals.indexOf(Math.max(...goals));
  near(g.result.shares[big], 200 / 3, 0.5);
  assert.equal(g.result.grade, 'perfect');
  const h = table('ratio', 3);
  cutLine(h, L.lineFor(h.order.food, 0.4, 0.5));
  assert.equal(h.result.grade, 'bad');
});

test('많이 원하는 친구는 덩치가 크다', () => {
  for (let s = 1; s < 60; s++) {
    const { friends } = table('ratio', 6, s).order, [a, b] = friends.slice().sort((p, q) => q.want - p.want);
    assert.ok(['bear', 'pig'].includes(a.kind) && ['chick', 'mouse'].includes(b.kind));
    const kinds = table('three', 9, s).order.friends.map(f => f.kind);
    assert.equal(new Set(kinds).size, 3);
  }
});

test('딱딱한 씨를 지나면 튕기고 시간만 줄어든다', () => {
  const g = table('pit'), o = g.order, [x, y] = L.toWorld(o.food, o.food.pit), left = o.left;
  assert.equal(L.cut(g, x - 100, y, x + 100, y), 'clang');
  near(o.left, left - CFG.clang);
  assert.equal(o.pieces.length, 1);
  assert.equal(g.lives, CFG.lives);
  assert.equal(cutLine(g, L.aim(g)), 'cut');
  assert.notEqual(g.result.grade, 'bad');
});

test('딸기는 넓이가 맞아도 개수가 다르면 실패', () => {
  let wrong = 0, right = 0;
  for (let s = 1; s < 40; s++) {
    const g = table('berry', 9, s);
    for (let i = 0; i < 18; i++) {
      const l = L.lineFor(g.order.food, i / 18 * Math.PI, 0.5), two = L.split(g.order.food, g.order.pieces[0], l);
      if (two[0].berries === two[1].berries) continue;
      cutLine(g, l);
      assert.equal(g.result.grade, 'bad'); assert.equal(g.result.berries, false);
      wrong++;
      break;
    }
    const h = table('berry', 9, s);
    cutLine(h, L.aim(h));
    assert.equal(h.result.grade, 'perfect');
    right++;
  }
  assert.ok(wrong > 30 && right === 39);
});

test('셋이 나눌 때는 두 번 자르고, 두 번째 칼은 조각 하나만 자른다', () => {
  for (let s = 1; s < 40; s++) {
    const g = table('three', 9, s);
    cutLine(g, L.aim(g));
    assert.equal(g.phase, 'cut');
    assert.equal(g.order.pieces.length, 2);
    cutLine(g, L.aim(g));
    assert.equal(g.order.pieces.length, 3);
    assert.equal(g.result.grade, 'perfect', JSON.stringify(g.result));
    assert.deepEqual(g.order.pieces.map(p => p.who).sort(), [0, 1, 2]);
    near(g.result.shares.reduce((a, b) => a + b), 100, 0.01);
  }
});

test('빗나간 칼질은 아무 일도 없다', () => {
  const g = table(null, 1);
  assert.equal(L.cut(g, 0, 60, 480, 60), 'miss');
  assert.equal(L.cut(g, 100, 100, 100, 100), null);
  assert.equal(g.phase, 'cut');
  assert.equal(g.lives, CFG.lives);
});

test('시간이 다 되면 하트를 잃고 다음 주문으로 간다', () => {
  const g = L.createGame(seeded(1));
  go(g, CFG.enter + CFG.levels[0].time + 0.1);
  assert.equal(g.lives, CFG.lives - 1);
  assert.ok(g.events.some(e => e.type === 'late'));
  go(g, CFG.judge + 0.1);
  assert.equal(g.phase, 'enter');
});

test('하트를 다 잃으면 한 번만 끝나고 더 움직이지 않는다', () => {
  const g = L.createGame(seeded(1));
  go(g, 80);
  assert.ok(g.over);
  assert.equal(g.events.filter(e => e.type === 'over').length, 1);
  const { time } = g;
  go(g, 1);
  assert.equal(g.time, time);
});

test('딱 좋아 이상이 이어지면 배율이 오르고 하트가 돌아온다', () => {
  const g = L.createGame(seeded(3));
  g.lives = 1;
  const got = [];
  for (let i = 0; i < CFG.heal; i++) {
    while (g.phase !== 'cut') { L.step(g, 1 / 60); if (g.phase === 'rush') g.rush.items.forEach(it => { it.state = 'gone'; }); }
    cutLine(g, L.aim(g));
    go(g, CFG.verdict + 0.05);
    got.push(g.result.points);
  }
  assert.equal(g.combo, CFG.heal);
  assert.equal(g.lives, 2);
  assert.ok(got[4] > got[0] * 1.5);
});

test('레벨이 오르면 간식 소나기가 오고, 끝나면 새 규칙이 먼저 나온다', () => {
  const g = L.createGame(seeded(3));
  g.lv = 2; g.served = 5;
  L.next(g); go(g, CFG.enter + 0.05);
  cutLine(g, L.aim(g));
  go(g, CFG.judge + 0.1);
  assert.equal(g.phase, 'rush');
  assert.equal(g.lv, 3);
  const { lives } = g;
  go(g, 9);
  assert.equal(g.phase === 'rush', false);
  assert.equal(g.lives, lives, '소나기에서는 하트가 줄지 않는다');
  assert.notEqual(g.order.goals[0], g.order.goals[1]);
});

test('소나기: 지나가면 잘리고, 멈추거나 스치면 안 잘린다', () => {
  const g = L.createGame(seeded(3));
  L.startRush(g);
  while (!(g.rush.items[0].state === 'fly' && g.rush.items[0].food.y < 420)) L.step(g, 1 / 60);
  const it = g.rush.items[0], f = it.food;
  L.swipe(g, f.x - 120, f.y);
  L.swipe(g, f.x + 2, f.y + 2);
  assert.equal(it.state, 'fly');
  L.lift(g);
  L.swipe(g, f.x - 120, f.y - 140); L.swipe(g, f.x + 120, f.y - 140); L.lift(g);
  assert.equal(it.state, 'fly');
  // 여러 번에 나눠 움직여도 잘린다
  for (let x = -120; x <= 120; x += 12) L.swipe(g, f.x + x, f.y);
  assert.equal(it.state, 'cut');
  assert.ok(g.score > 0);
  near(it.pieces[0].frac + it.pieces[1].frac, 1);
});

test('소나기: 단숨에 그어도, 키보드로도 잘린다. 다 맞히면 싹쓸이', () => {
  for (const keyboard of [false, true]) {
    const g = L.createGame(seeded(9));
    L.startRush(g);
    for (let t = 0; t < 12 && g.phase === 'rush'; t += 1 / 60) {
      g.rush.items.filter(it => it.state === 'fly' && it.food.y < 400).forEach(it => {
        const l = L.lineFor(it.food, 1.2, 0.5);
        if (keyboard) L.chop(g, ...l.a, ...l.b);
        else { L.swipe(g, ...l.a); L.swipe(g, ...l.b); L.lift(g); }
      });
      L.step(g, 1 / 60);
    }
    assert.ok(g.events.some(e => e.type === 'all'), keyboard ? '키보드' : '손가락');
  }
});

test('보자기는 잠깐 보여 준 뒤에 덮인다', () => {
  const g = table('cover');
  assert.equal(L.covered(g), false);
  go(g, CFG.peek);
  assert.equal(L.covered(g), true);
  assert.equal(g.events.filter(e => e.type === 'cover').length, 1);
});

test('움직이는 주문은 자르면 멈춘다', () => {
  for (const move of ['spin', 'slide']) {
    const g = table(null, 9);
    g.order.type = 'plain'; g.order.goals = [1, 1]; g.order.cuts = 1; g.order.move = move;
    const f = g.order.food, was = [f.x, f.rot];
    go(g, 0.5);
    assert.ok(f.x !== was[0] || f.rot !== was[1]);
    cutLine(g, L.aim(g));
    const now = [f.x, f.rot];
    go(g, 0.5);
    assert.deepEqual([f.x, f.rot], now);
  }
});

test('어느 레벨이든 풀 수 있는 주문만 나온다', () => {
  for (let lv = 1; lv <= 14; lv++) for (let s = 1; s <= 60; s++) {
    const g = L.createGame(seeded(s * 31));
    g.lv = lv;
    L.next(g, s === 1 ? L.levelAt(lv).first : null);
    go(g, CFG.enter + 0.05);
    assert.ok(L.ease(g.order) > 0.15, `lv ${lv}, seed ${s}, ${g.order.type}`);
    while (g.phase === 'cut') assert.equal(cutLine(g, L.aim(g)), 'cut');
    assert.equal(g.result.grade, 'perfect', `lv ${lv}, seed ${s}, ${g.order.type} ${g.result.err}`);
  }
});

test('레벨은 끝없이 어려워지되 바닥이 있다', () => {
  for (let lv = 2; lv < 60; lv++) {
    const a = L.levelAt(lv - 1), b = L.levelAt(lv);
    assert.ok(b.at > a.at && b.tol <= a.tol && b.time <= a.time && b.time >= 3.6 && b.tol >= 5);
  }
});
