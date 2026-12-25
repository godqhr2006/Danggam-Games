const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 120;
const count = (g, t) => g.events.filter(e => e.type === t).length;
const run = (g, s) => { for (let t = 0; t < s - 1e-9; t += DT) L.step(g, DT); };
// 원하는 친구로 바로 시작
function ready(fs, lv = 1) { const g = L.createGame(seeded(5)); Object.assign(g, { friends: fs, lv, phase: 'play', t: 0 }); return g; }
// 줄이 이 박에 발밑을 지나게 누른다
function passAt(g, beat) { const u = L.unitAt(g.lv); g.beat = beat - CFG.swing / u; L.swing(g); run(g, CFG.swing + DT); }
const frog = { kind: 'frog', off: 0 };

test('친구는 정해진 박자로 뛰었다 내려온다', () => {
  assert.equal(L.hop(frog, 0).h, 0); assert.ok(Math.abs(L.hop(frog, 1.25).h - 1) < 1e-9); assert.equal(L.hop(frog, 3).h, 0); assert.ok(L.hop(frog, 5.25).h > 0.99); assert.ok(L.hop(frog, 9.25).h > 0.99);
});
test('시작 박이 밀리면 뛰는 때도 밀린다', () => { assert.ok(L.hop({ kind: 'frog', off: 3 }, 4.25).h > 0.99); assert.equal(L.hop({ kind: 'frog', off: 3 }, 3).h, 0); });
test('다 떠 있을 때 돌리면 넘는다', () => { const g = ready([frog]); passAt(g, 1.25); assert.equal(count(g, 'pass'), 1); assert.equal(g.lives, CFG.lives); assert.ok(g.events.find(e => e.type === 'pass').perfect); });
test('한 명이라도 땅에 있으면 걸린다', () => {
  const g = ready([frog, { kind: 'frog', off: 2 }]); passAt(g, 0.6); assert.equal(g.lives, CFG.lives - 1); assert.deepEqual(g.events.find(e => e.type === 'trip').who, [1]); assert.equal(g.combo, 0);
});
test('줄은 누르고 조금 뒤에 닿는다', () => { const g = ready([frog]); g.beat = 1; L.swing(g); run(g, CFG.swing - 0.02); assert.equal(count(g, 'pass'), 0); run(g, 0.03); assert.equal(count(g, 'pass'), 1); });
test('도는 동안 누른 것은 무시하고, 올라갈 때 누르면 이어서 돈다', () => {
  const g = ready([frog]); g.beat = 0.3; assert.ok(L.swing(g)); assert.ok(!L.swing(g)); run(g, CFG.swing + 0.02); assert.ok(L.swing(g)); assert.ok(!L.swing(g)); run(g, CFG.back); assert.equal(count(g, 'swing'), 2);
});
test('한 번 뜬 동안 두 번 넘으면 쌩쌩이', () => {
  const g = ready([{ kind: 'turtle', off: 0 }]); passAt(g, 0.5); L.swing(g); run(g, CFG.back + CFG.swing + 0.02); assert.equal(g.passes, 2); assert.equal(g.doubles, 1);
});
test('내려왔다 다시 뛰면 쌩쌩이가 아니다', () => { const g = ready([frog]); passAt(g, 1.25); const u = L.unitAt(1); run(g, 4 * u - CFG.swing); L.swing(g); run(g, CFG.swing + 0.02); assert.equal(g.passes, 2); assert.equal(g.doubles, 0); });
test('기다리게만 하면 심심해서 하트가 준다', () => { const g = ready([frog]); run(g, L.waitAt(1) + 0.1); assert.equal(g.lives, CFG.lives - 1); assert.equal(g.events.find(e => e.type === 'trip').why, 'bored'); });
test('하트가 없으면 한 번만 끝난다', () => { const g = ready([frog]); run(g, 60); assert.ok(g.over); assert.equal(count(g, 'over'), 1); assert.ok(!L.swing(g)); });
test('연속으로 넘으면 점수가 커지고 하트가 돌아온다', () => {
  const g = ready([frog]); g.lives = 1; g.combo = CFG.healEvery - 1; passAt(g, 1.25); assert.equal(g.lives, 2); const a = g.events.find(e => e.type === 'pass').points; const h = ready([frog]); passAt(h, 1.25); assert.ok(a > h.score);
});
test('다 넘으면 다음 모임이 되고 쉬는 동안은 안 돌아간다', () => {
  const g = ready([frog]); g.passed = CFG.need - 1; passAt(g, 1.25); run(g, CFG.back + 0.02); assert.equal(g.lv, 2); assert.equal(g.friends.length, 2); assert.equal(g.phase, 'join'); assert.ok(!L.swing(g)); run(g, CFG.rest); assert.ok(L.swing(g));
});
test('다 같이 뜨는 구간을 바로 찾는다', () => {
  const w = L.windows([frog]); assert.equal(w.length, 2); assert.ok(L.windows([frog, { kind: 'frog', off: 2 }]).length === 0 || L.best([frog, { kind: 'frog', off: 2 }]) < 0.3);
  for (const [s, len] of L.windows([frog, { kind: 'rabbit', off: 0.5 }])) assert.ok(L.allUp([frog, { kind: 'rabbit', off: 0.5 }], s + len / 2));
});
test('어느 레벨이든 넘을 수 있는 순간이 있다', () => {
  for (let s = 1; s <= 12; s++) { const r = seeded(s * 31); let fs = []; for (let lv = 1; lv <= 30; lv++) { fs = L.lineup(fs, lv, r); const w = L.best(fs) * L.unitAt(lv); assert.ok(w > 0.14, `lv ${lv} seed ${s}: ${w.toFixed(3)}`); assert.ok(L.waitAt(lv) > L.unitAt(lv) * CFG.loop * 1.4); assert.ok(fs.every(f => CFG.from[f.kind] <= lv)); } }
});
test('갈수록 빨라지고 틈이 좁아지지만 끝은 있다', () => { assert.ok(L.unitAt(5) < L.unitAt(1)); assert.ok(L.winAt(9)[0] < L.winAt(1)[0]); assert.equal(L.unitAt(99), CFG.unitMin); assert.ok(L.winAt(99)[0] >= CFG.winMin); });
test('모임이 바뀌어도 친구 대부분은 남는다', () => { const r = seeded(9), a = L.lineup([frog, { kind: 'bear', off: 0 }], 5, r); assert.equal(a.length, 3); });
