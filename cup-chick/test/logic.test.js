const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 120;
const has = (g, t) => g.events.filter(e => e.type === t).length;
const run = (g, s) => { for (let t = 0; t < s - 1e-9; t += DT) L.step(g, DT); };
// 병아리 자리와 고양이(보는 자리, 눈)를 정한 판
function table(chicks, cats, n = 4) {
  const g = L.createGame(seeded(3));
  g.cups = Array.from({ length: n }, (_, i) => ({ id: i, chick: chicks.includes(i) }));
  g.cats = cats.map(([at, eye]) => ({ kind: 'cheese', at, eye, t: 99, result: '' }));
  g.phase = 'play'; g.t = 0; g.left = g.total = 20; return g;
}
const done = CFG.swap + DT * 2;

test('눈을 뜬 고양이는 컵을 따라간다', () => { const g = table([1], [[1, 'open']]); assert.ok(L.swap(g, 1, 1)); run(g, done); assert.ok(g.cups[2].chick); assert.equal(g.cats[0].at, 2); assert.equal(has(g, 'seen'), 1); assert.ok(!g.clean); assert.ok(g.left < 20 - CFG.seen); });
test('눈을 감은 고양이는 그 자리를 계속 믿는다', () => { const g = table([1], [[1, 'shut']]); L.swap(g, 1, 1); run(g, done); assert.equal(g.cats[0].at, 1); assert.equal(has(g, 'fool'), 1); assert.ok(!L.caught(g, g.cats[0])); assert.ok(g.clean); });
test('눈이 감기는 중에는 아직 보인다', () => { const g = table([1], [[1, 'droop']]); L.swap(g, 1, 1); run(g, done); assert.equal(has(g, 'seen'), 1); });
test('바꾸는 도중에 눈을 떠도 들킨다', () => { const g = table([1], [[1, 'shut']]); g.cats[0].t = CFG.swap / 2; L.swap(g, 1, 1); run(g, done); assert.equal(g.cats[0].at, 2); assert.equal(has(g, 'seen'), 1); });
test('속은 고양이는 엉뚱한 컵을 따라다닌다', () => { const g = table([1], [[1, 'shut']]); L.swap(g, 1, 1); run(g, done); g.cats[0].eye = 'open'; g.cats[0].t = 99; L.swap(g, 1, -1); run(g, done); assert.equal(g.cats[0].at, 0); assert.ok(!L.caught(g, g.cats[0])); assert.equal(has(g, 'seen'), 0); });
test('눈 감은 고양이가 믿는 자리로 되돌리면 다시 걸린다', () => { const g = table([1], [[1, 'shut']]); L.swap(g, 1, 1); run(g, done); L.swap(g, 2, -1); run(g, done); assert.equal(has(g, 'refind'), 1); assert.ok(L.caught(g, g.cats[0])); });
test('고양이마다 따로 속는다', () => { const g = table([1], [[1, 'shut'], [1, 'open']]); L.swap(g, 1, 1); run(g, done); assert.ok(!L.caught(g, g.cats[0])); assert.ok(L.caught(g, g.cats[1])); });
test('끝 자리 밖으로는 못 가고, 바꾸는 동안 누른 것은 하나만 기억한다', () => { const g = table([0], [[0, 'open']]); assert.ok(!L.swap(g, 0, -1)); assert.ok(!L.swap(g, 3, 1)); L.swap(g, 0, 1); L.swap(g, 1, 1); L.swap(g, 2, 1); run(g, done * 3); assert.ok(g.cups[2].chick); });
test('종을 치면 고양이가 차례로 고르고, 다 속으면 다음 판', () => {
  const g = table([1], [[0, 'open'], [2, 'open']]); assert.ok(L.ring(g)); assert.ok(!L.swap(g, 1, 1)); run(g, CFG.pick * 3 + 0.1); assert.equal(has(g, 'empty'), 2); assert.equal(has(g, 'win'), 1); assert.ok(g.score > 0); run(g, CFG.after); assert.equal(g.lv, 2); assert.equal(g.phase, 'intro');
});
test('하나라도 찾으면 하트가 하나 줄고 같은 판을 다시 한다', () => { const g = table([1], [[1, 'open'], [1, 'open']]); L.ring(g); run(g, CFG.pick * 3 + 0.1); assert.equal(g.lives, CFG.lives - 1); assert.equal(g.score, 0); run(g, CFG.after); assert.equal(g.lv, 1); });
test('시간이 다 되면 저절로 고른다', () => { const g = table([1], [[1, 'open']]); g.left = 0.2; run(g, 0.3); assert.equal(g.phase, 'pick'); assert.equal(has(g, 'ring'), 1); });
test('바꾸는 도중에 시간이 끝나도 판정이 남지 않는다', () => { const g = table([1], [[1, 'shut']]); g.left = 0.05; L.swap(g, 1, 1); L.swap(g, 2, 1); run(g, 0.1); assert.equal(g.phase, 'pick'); assert.equal(g.move, null); assert.ok(g.cups[2].chick); });
test('안 들키고 빨리 칠수록 점수가 크다', () => {
  const s = (clean, left) => { const g = table([1], [[0, 'open']]); g.clean = clean; g.left = left; L.ring(g); run(g, CFG.pick * 2 + 0.1); return g.score; };
  assert.ok(s(true, 8) > s(true, 2)); assert.equal(s(true, 8), 2 * s(false, 8));
});
test('하트가 없으면 한 번만 끝난다', () => { const g = L.createGame(seeded(2)); run(g, 90); assert.ok(g.over); assert.equal(has(g, 'over'), 1); assert.equal(g.lives, 0); assert.ok(!L.ring(g)); });
test('다섯 번 이어서 속이면 하트가 돌아온다', () => { const g = table([1], [[0, 'open']]); g.lives = 1; g.streak = CFG.healEvery - 1; L.ring(g); run(g, CFG.pick * 2 + 0.1); assert.equal(g.lives, 2); });
test('고양이는 처음에 모두 병아리를 보고 있다', () => { for (let lv = 1; lv < 25; lv++) { const g = L.createGame(seeded(lv + 7)); g.lv = lv; L.deal(g); assert.ok(g.cats.every(c => L.caught(g, c))); assert.equal(g.cups.filter(c => c.chick).length, L.setup(lv).chicks); assert.equal(g.cats.length, L.setup(lv).cats); } });
test('어느 레벨이든 바꿀 틈이 있고 눈을 여러 번 감는다', () => {
  for (const lv of [1, 9, 20, 60]) {
    const S = L.setup(lv); assert.ok(S.shut * 0.8 * 0.9 > CFG.swap + 0.1); const g = L.createGame(seeded(5)); g.lv = lv; L.deal(g); run(g, CFG.intro + 0.05);
    const n = g.cats.map(() => 0); let was = g.cats.map(() => false); for (let t = 0; t < S.time - 0.2; t += DT) { L.step(g, DT); g.cats.forEach((c, i) => { const s = !L.sees(c); if (s && !was[i]) n[i]++; was[i] = s; }); } assert.ok(n.every(k => k >= 2), `lv ${lv}: ${n}`);
  }
});
