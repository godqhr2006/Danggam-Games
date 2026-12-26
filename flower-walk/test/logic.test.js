const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const has = (g, t) => g.events.some(e => e.type === t);
const go = (g, secs) => { for (let t = 0; t < secs; t += 1 / 60) L.tick(g, 1 / 60); };
// 그림으로 적은 정원: . 덤불, 1 한 번, 2 두 번. sol은 칸 번호 차례
function garden(rows, sol, more = {}) {
  const g = L.createGame(seeded(3)), b = Object.assign({ w: rows[0].length, h: rows.length, need: rows.join('').split('').map(c => +c || 0), arrow: {}, hole: {}, key: -1, gate: -1, start: sol[0], sol }, more);
  Object.assign(g, { walk: L.begin(b), phase: 'play', t: 0, events: [] });
  return g;
}
const follow = (g, k = 0) => { const { sol, hole } = g.walk.b; for (let i = 1; i < sol.length - k; i++) { assert.ok(L.step(g, sol[i]), 'step ' + i); if (hole[sol[i]] !== undefined) i++; } };

test('모든 칸을 밟으면 정원이 피고 해가 돌아온다', () => {
  const g = garden(['11', '11'], [0, 1, 3, 2]); g.sun = 20; follow(g);
  assert.equal(g.phase, 'clear'); assert.equal(g.gardens, 1); assert.ok(g.sun > 20); assert.ok(g.events.find(e => e.type === 'bloom').star);
});

test('밟은 칸과 덤불로는 못 간다', () => {
  const g = garden(['111', '1.1'], [3, 0, 1, 2, 5]);
  L.step(g, 0); L.step(g, 1);
  assert.equal(L.step(g, 4), false); assert.equal(g.walk.path.length, 3);
  assert.equal(L.step(g, 5), false, '옆 칸이 아니다');
});

test('앞 칸으로 가면 되돌아가고 별은 없다', () => {
  const g = garden(['111'], [0, 1, 2]); L.step(g, 1); assert.ok(L.step(g, 0));
  assert.deepEqual(g.walk.path, [0]); L.step(g, 1); L.step(g, 2);
  assert.equal(g.stars, 0); assert.equal(g.streak, 0); assert.equal(g.gardens, 1);
});

test('지나온 칸을 누르면 거기까지 되돌린다', () => {
  const g = garden(['1111'], [0, 1, 2, 3]); L.step(g, 1); L.step(g, 2);
  assert.ok(L.rewind(g, 0)); assert.equal(g.walk.left, 3); assert.equal(L.rewind(g, 0), false); assert.equal(L.rewind(g, 3), false);
});

test('봉오리는 두 번 밟아야 핀다', () => {
  const g = garden(['.1.', '121', '.11'], [1, 4, 5, 8, 7, 4, 3]);
  follow(g); assert.equal(g.phase, 'clear');
  assert.ok(g.events.find(e => e.type === 'step' && e.c === 4).half);
});

test('굴에 들어가면 다른 굴로 나오고, 한 번에 되돌아간다', () => {
  const g = garden(['11.', '..1', '..1'], [0, 1, 5, 8], { hole: { 1: 5, 5: 1 } });
  L.step(g, 1); assert.equal(L.at(g.walk), 5); assert.equal(g.walk.left, 1);
  L.back(g); assert.deepEqual(g.walk.path, [0]); follow(g); assert.equal(g.phase, 'clear');
});

test('화살표 칸에서는 그쪽으로만 나간다', () => {
  const g = garden(['111', '111'], [0, 1, 2, 5, 4, 3], { arrow: { 1: 1 } });
  L.step(g, 1); assert.equal(L.step(g, 4), false); assert.equal(g.events.at(-1).why, 'arrow'); assert.ok(L.step(g, 2));
  L.rewind(g, 1); assert.ok(L.step(g, 0), '되돌리기는 언제나 된다');
});

test('문은 뼈다귀를 주워야 열리고, 되돌리면 다시 닫힌다', () => {
  const g = garden(['111', '111'], [0, 3, 4, 1, 2, 5], { key: 4, gate: 1 });
  assert.equal(L.step(g, 1), false); assert.equal(g.events.at(-1).why, 'gate');
  L.step(g, 3); L.step(g, 4); assert.ok(L.hasKey(g.walk)); assert.ok(L.canStep(g.walk, 1));
  L.back(g); assert.ok(!L.hasKey(g.walk));
});

test('갈 곳이 없으면 막혔다고 알린다', () => {
  const g = garden(['111', '.1.'], [0, 1, 2]); L.step(g, 1); L.step(g, 4); assert.ok(g.stuck && has(g, 'stuck')); L.back(g); assert.ok(!g.stuck);
});

test('나비는 다음 칸이나 돌아갈 칸을 가리킨다', () => {
  const g = garden(['11', '11'], [0, 1, 3, 2]);
  assert.deepEqual(L.guide(g), { c: 1, back: false }); L.step(g, 1); assert.equal(L.guide(g).c, 3);
  L.back(g); L.step(g, 2); assert.deepEqual(L.guide(g), { c: 0, back: true });
});

test('나비는 오래 헤매야 오고, 오면 별이 없다', () => {
  const g = garden(['11'], [0, 1]); go(g, CFG.hint - 0.5); assert.ok(!g.hint); go(g, 1); assert.ok(g.hint); L.step(g, 1); assert.equal(g.stars, 0);
});

test('한붓이 이어지면 배율이 오른다', () => {
  const a = garden(['11'], [0, 1]), b = garden(['11'], [0, 1]); b.streak = 3; L.step(a, 1); L.step(b, 1);
  assert.ok(b.score > a.score); assert.equal(L.mult({ streak: 99 }), CFG.multMax);
});

test('만든 정원은 모두 답대로 걸으면 풀린다', () => {
  for (let lv = 1; lv <= 24; lv++) for (let s = 1; s <= 4; s++) {
    const b = L.makeGarden(lv, seeded(lv * 100 + s)), g = garden(['1'], [0]);
    g.walk = L.begin(b); assert.ok(b.need.filter(n => n).length > 8);
    follow(g); assert.equal(g.phase, 'clear', `lv ${lv} seed ${s}`); assert.ok(g.stars);
  }
});

test('레벨에 맞는 장치만 나온다', () => {
  for (let s = 1; s <= 6; s++) {
    const m = lv => L.makeGarden(lv, seeded(s * 31)), n = o => Object.keys(o).length;
    const plain = m(2); assert.ok(!n(plain.hole) && !n(plain.arrow) && plain.key < 0 && !plain.need.includes(2));
    assert.ok(m(3).need.includes(2)); assert.equal(n(m(4).hole), 2); assert.ok(n(m(5).arrow) >= 1); assert.ok(m(6).gate >= 0);
  }
});

test('나비만 따라가도 언제나 풀린다', () => {
  for (let lv = 1; lv <= 12; lv++) {
    const g = L.createGame(seeded(lv)); g.lv = lv; g.walk = L.begin(L.makeGarden(lv, g.rng)); g.phase = 'play';
    const rnd = seeded(lv + 50);
    for (let i = 0; i < 6; i++) { const m = L.moves(g.walk); if (m.length && g.phase === 'play') L.step(g, m[Math.floor(rnd() * m.length)]); }
    for (let i = 0; i < 80 && g.phase === 'play'; i++) { const h = L.guide(g); if (h.back) L.rewind(g, h.c); else L.step(g, h.c); }
    assert.equal(g.phase, 'clear', 'lv ' + lv);
  }
});

test('정원이 들어오고 다 핀 동안에는 해가 멈춘다', () => {
  const g = L.createGame(seeded(4)); go(g, CFG.enter - 0.1); assert.equal(g.sun, CFG.sun);
  go(g, 0.2); follow(g); const s = g.sun; go(g, CFG.clear - 0.1); assert.equal(g.sun, s); go(g, 0.2); assert.equal(g.phase, 'enter');
});

test('해가 지면 한 번만 끝난다', () => {
  const g = L.createGame(seeded(2)); go(g, CFG.sun + 3);
  assert.ok(g.over); assert.equal(g.events.filter(e => e.type === 'over').length, 1); assert.ok(has(g, 'dusk')); assert.equal(L.step(g, L.moves(g.walk)[0]), false);
});

test('정원 셋마다 레벨이 오른다', () => {
  const g = L.createGame(seeded(8)); for (let i = 0; i < 3; i++) { go(g, CFG.enter + 0.05); follow(g); go(g, CFG.clear + 0.05); }
  assert.equal(g.lv, 2); assert.equal(g.stars, 3);
});

test('돌려받는 시간은 레벨마다 끝없이 줄어든다', () => {
  for (let lv = 2; lv < 60; lv++) assert.ok(L.rateAt(lv) < L.rateAt(lv - 1) && L.rateAt(lv) > 0);
});

test('정원을 만드는 데 오래 걸리지 않는다', () => {
  const ts = []; for (let i = 0; i < 80; i++) { const t = process.hrtime.bigint(); L.makeGarden(1 + i % 20, seeded(i + 9)); ts.push(Number(process.hrtime.bigint() - t) / 1e6); }
  ts.sort((a, b) => a - b); if (process.env.SHOW) console.log('만들기 ms 가운데', ts[40], '최대', ts[79]);
  assert.ok(ts[40] < 15);
});

test('길을 다 아는 사람이 쉬지 않고 걸어도 언젠가는 해가 진다', () => {
  const g = L.createGame(seeded(6));
  let next = 0;
  while (!g.over && g.lv < 60) {
    if (g.phase === 'play' && g.time >= next) { next = g.time + 0.2; L.step(g, L.guide(g).c); }
    L.tick(g, 1 / 30); g.events.length = 0;
  }
  assert.ok(g.over && g.lv > 15, '레벨 ' + g.lv);
});
