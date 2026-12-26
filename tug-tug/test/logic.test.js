const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 120;
const has = (g, t) => g.events.filter(e => e.type === t).length;
const run = (g, s) => { for (let t = 0; t < s - 1e-9; t += DT) L.step(g, DT); };
// foe 상태가 ft초 남은 판
function pit(foe, ft, held = true, lv = 1) { const g = L.createGame(seeded(4)); Object.assign(g, { phase: 'play', t: 0, foe, ft, lv, fake: false, judged: true, time: 10 }); L.hold(g, held); return g; }

test('누르면 끌어오고 놓으면 끌려간다', () => { const a = pit('hold', 9); run(a, 1); assert.ok(a.rope > 0); const b = pit('hold', 9, false); run(b, 1); assert.ok(b.rope < 0); });
test('당기면 힘이 빠지고 놓으면 찬다', () => { const g = pit('hold', 99); run(g, 1); const p = g.power; assert.ok(p < 1); L.hold(g, false); run(g, 0.3); assert.ok(g.power > p); });
test('힘이 바닥나면 한동안 헉헉댄다', () => { const g = pit('hold', 99); run(g, 1 / CFG.drain + 0.1); assert.ok(g.pant); assert.equal(has(g, 'pant'), 1); L.hold(g, false); run(g, 1); assert.ok(!g.pant); });
test('영차 순간에 놓으면 상대가 넘어진다', () => { const g = pit('breath', 0.1); run(g, 0.15); assert.equal(g.foe, 'heave'); L.hold(g, false); assert.equal(g.foe, 'fall'); assert.equal(g.trips, 1); assert.ok(g.events.find(e => e.type === 'trip').perfect); });
test('조금 먼저 놓아도 넘어진다', () => { const g = pit('breath', 0.1); L.hold(g, false); run(g, 0.15); assert.equal(g.foe, 'fall'); assert.ok(!g.events.find(e => e.type === 'trip').perfect); const b = pit('breath', 0.2); L.hold(b, false); run(b, 0.25); assert.equal(b.trips, 0); });
test('너무 일찍 놓거나 늦게 놓으면 끌려간다', () => {
  const a = pit('breath', 0.4); L.hold(a, false); run(a, 0.7); assert.equal(a.trips, 0); assert.equal(has(a, 'dragged'), 1);
  const b = pit('breath', 0.05); run(b, 0.05 + CFG.late + 0.05); L.hold(b, false); assert.equal(b.trips, 0); assert.ok(b.rope < 0); assert.equal(b.combo, 0);
});
test('처음부터 놓고 있으면 넘어뜨릴 수 없다', () => { const g = pit('breath', 0.5, false); run(g, 0.8); assert.equal(g.trips, 0); });
test('버티고 있으면 놓고 있을 때보다 영차에 더 끌려간다', () => { const f = held => { const g = pit('heave', 0.5, held); g.heaveAt = 0; run(g, 0.4); return g.rope; }; assert.ok(f(true) < f(false)); });
test('넘어진 동안 당기면 훨씬 많이 끌려온다', () => { const a = pit('fall', 9), b = pit('rest', 9); run(a, 1); run(b, 1); assert.ok(a.rope > b.rope * 1.7); });
test('한 번 놓은 것으로 두 번 넘어뜨리지 않는다', () => { const g = pit('breath', 0.02); run(g, 0.05); L.hold(g, false); L.hold(g, true); L.hold(g, false); assert.equal(g.trips, 1); });
test('끝까지 끌면 이기고 다음 팀이 온다', () => { const g = pit('fall', 9); g.rope = 0.95; g.beaten = 2; g.lives = 1; run(g, 0.4); assert.equal(has(g, 'win'), 1); assert.equal(g.lives, 2); assert.ok(g.score >= CFG.points.win); run(g, CFG.end); assert.equal(g.lv, 2); assert.equal(g.phase, 'intro'); assert.equal(g.rope, 0); });
test('끌려가 빠지면 하트가 줄고 같은 팀과 다시 한다', () => { const g = pit('hold', 99, false), k = g.kind; g.rope = -0.99; run(g, 0.3); assert.equal(g.lives, CFG.lives - 1); run(g, CFG.end); assert.equal(g.kind, k); assert.equal(g.lv, 1); });
test('하트가 없으면 한 번만 끝난다', () => { const g = L.createGame(seeded(2)); run(g, 100); assert.ok(g.over); assert.equal(has(g, 'over'), 1); assert.equal(g.score, 0); });
test('숨 들이쉬기 뒤에 영차가 오고, 속임수는 나중에만 나온다', () => {
  for (const lv of [1, 12]) { const g = L.createGame(seeded(5)); g.lv = lv; g.phase = 'play'; let last = ''; for (let i = 0; i < 120 * 200; i++) { g.rope = 0; g.t = 0; L.step(g, DT); for (const e of g.events.splice(0)) { if (e.type === 'heave') assert.equal(last, 'breath'); if (['heave', 'breath', 'fake'].includes(e.type)) { last = e.type; g['n' + e.type] = (g['n' + e.type] || 0) + 1; } } } assert.ok(g.nheave > 20); if (lv === 1) assert.ok(!g.nfake); else assert.ok(g.nfake > 5 && g.nfake < g.nheave); }
});
test('갈수록 빠르고 세지만 놓을 틈은 남는다', () => { assert.ok(L.forceAt(9) > L.forceAt(1)); assert.ok(L.speedAt(9) < 1); const [a, b] = L.winAt(99); assert.ok(a + b >= 0.21 - 1e-9); assert.ok(0.42 * L.speedAt(99) > 0.25); });
test('상대를 안 보고 톡톡 누르기만 해서는 세 팀을 다 이기기 어렵다', () => {
  let won = 0;
  for (let s = 1; s <= 20; s++) { const g = L.createGame(seeded(s * 31)); while (!g.over && g.lv < 4 && g.time < 900) { L.hold(g, g.time % 0.8 < 0.48); L.step(g, DT); } if (g.lv > 3) won++; }
  assert.ok(won <= 10, won + '/20');
});
test('다섯 번째마다 대장 곰', () => { const g = L.createGame(seeded(3)); for (let lv = 1; lv < 21; lv++) { g.lv = lv; L.meet(g); assert.equal(g.kind === 'bear', lv % 5 === 0); } });
