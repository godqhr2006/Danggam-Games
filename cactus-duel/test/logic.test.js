const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 120;
const has = (g, t) => g.events.filter(e => e.type === t).length;
const run = (g, s) => { for (let t = 0; t < s - 1e-9; t += DT) L.step(g, DT); };
// 한 박: 내 물·상대 물과 두 행동
function duel(me, foe, mw = 1, fw = 1) { const g = L.createGame(seeded(4)); g.phase = 'beat'; g.me.water = mw; g.foe.water = fw; g.foe.hp = g.foe.max = 3; g.foe.plan = foe; if (me) assert.ok(L.choose(g, me)); L.clash(g); return g; }
const kind = g => g.events.find(e => e.type === 'beat').kind;

test('마시면 물이 한 칸 찬다', () => { const g = duel('drink', 'drink'); assert.equal(g.me.water, 2); assert.equal(g.foe.water, 2); });
test('마시는 상대를 쏘면 맞는다', () => { const g = duel('shoot', 'drink'); assert.equal(g.foe.hp, 2); assert.equal(g.foe.water, 0); assert.equal(g.me.water, 0); assert.equal(kind(g), 'hit'); });
test('우산은 물총을 막는다', () => { const g = duel('shoot', 'guard'); assert.equal(g.foe.hp, 3); assert.equal(kind(g), 'blocked'); const h = duel('guard', 'shoot'); assert.equal(h.me.hp, CFG.lives); assert.equal(kind(h), 'block'); assert.ok(h.score > 0); });
test('맞쏘면 부딪쳐 사라진다', () => { const g = duel('shoot', 'shoot'); assert.equal(g.me.hp, CFG.lives); assert.equal(g.foe.hp, 3); assert.equal(kind(g), 'clash'); });
test('물이 가득하면 대포가 되어 우산을 뚫는다', () => { const g = duel('shoot', 'guard', 3); assert.equal(g.foe.hp, 2); assert.equal(g.me.water, 0); assert.equal(kind(g), 'big'); const h = duel('guard', 'shoot', 1, 3); assert.equal(h.me.hp, CFG.lives - 1); });
test('상대 대포는 맞쏘면 없앨 수 있다', () => { const g = duel('shoot', 'shoot', 1, 3); assert.equal(g.me.hp, CFG.lives); assert.equal(g.foe.water, 0); });
test('가만히 있거나 마시다가 맞으면 하트와 물을 잃는다', () => { for (const a of ['', 'drink']) { const g = duel(a, 'shoot'); assert.equal(g.me.hp, CFG.lives - 1); assert.equal(g.me.water, 0); assert.equal(g.combo, 0); assert.ok(!g.clean); } });
test('물이 없으면 못 쏘고 가득하면 못 마신다', () => { const g = L.createGame(seeded(1)); g.phase = 'beat'; assert.ok(!L.choose(g, 'shoot')); g.me.water = CFG.full; assert.ok(!L.choose(g, 'drink')); assert.ok(L.choose(g, 'shoot')); assert.ok(!L.choose(g, 'dance')); });
test('우산은 이어서 두 번까지만 편다', () => { const g = L.createGame(seeded(1)); for (let i = 0; i < CFG.guardMax; i++) { g.phase = 'beat'; assert.ok(L.choose(g, 'guard')); g.foe.plan = 'drink'; g.foe.water = 0; L.clash(g); } g.phase = 'beat'; g.me.act = ''; assert.ok(!L.choose(g, 'guard')); g.foe.plan = 'guard'; g.foe.guards = 0; L.choose(g, 'drink'); L.clash(g); g.phase = 'beat'; assert.ok(L.choose(g, 'guard')); });
test('박이 끝나기 전에는 바꿀 수 있고 마지막 선택이 나간다', () => { const g = duel('drink', 'drink'); assert.equal(has(g, 'choose'), 1); const h = L.createGame(seeded(2)); run(h, CFG.intro + 0.05); L.choose(h, 'drink'); L.choose(h, 'guard'); run(h, L.beatAt(1)); assert.equal(h.events.find(e => e.type === 'beat').me, 'guard'); });
test('준비와 결과를 보는 동안은 못 고른다', () => { const g = L.createGame(seeded(2)); assert.ok(!L.choose(g, 'drink')); run(g, CFG.intro + L.beatAt(1) + 0.05); assert.equal(g.phase, 'show'); assert.ok(!L.choose(g, 'drink')); });
test('상대는 박이 끝나기 전에 한 번 몸짓을 보인다', () => { const g = L.createGame(seeded(2)); run(g, CFG.intro + L.beatAt(1) * 0.9); assert.equal(has(g, 'tell'), 1); assert.equal(g.events.find(e => e.type === 'tell').act, g.foe.plan); });
test('거짓 몸짓은 나중에만, 정한 만큼만 나온다', () => {
  const rate = lv => { const g = L.createGame(seeded(77)); g.lv = lv; let n = 0; for (let i = 0; i < 3000; i++) { g.foe.water = 1; g.foe.guards = 0; L.roll(g); if (g.foe.hint !== g.foe.plan) n++; } return n / 3000; };
  assert.equal(rate(3), 0); assert.ok(rate(30) > 0.2 && rate(30) < 0.35);
});
test('상대는 할 수 없는 일을 고르지 않는다', () => { const g = L.createGame(seeded(6)); for (const k in L.FOES) for (let w = 0; w <= 3; w++) for (let u = 0; u <= 2; u++) for (let i = 0; i < 30; i++) { Object.assign(g.foe, { kind: k, water: w, guards: u }); g.me.last = L.ACTS[i % 3]; L.roll(g); assert.ok(L.canDo(g.foe, g.foe.plan), `${k} ${w} ${u} ${g.foe.plan}`); } });
test('버릇이 서로 다르다', () => {
  const share = (k, act, last = '') => { const g = L.createGame(seeded(9)); let n = 0; for (let i = 0; i < 1500; i++) { Object.assign(g.foe, { kind: k, water: 1, guards: 0 }); g.me.last = last; L.roll(g); if (g.foe.plan === act) n++; } return n / 1500; };
  assert.ok(share('hasty', 'shoot') > 0.7); assert.ok(share('greedy', 'drink') > 0.7); assert.ok(share('shy', 'guard') > 0.4); assert.ok(share('mimic', 'guard', 'guard') > 0.6);
});
test('이기면 점수를 받고 다음 상대가 온다. 셋을 이기면 하트가 돌아온다', () => {
  const g = duel('shoot', 'drink'); g.beaten = 2; g.me.hp = 1; g.foe.hp = 0; run(g, CFG.show + 0.05); assert.equal(has(g, 'win'), 1); assert.equal(g.me.hp, 2); run(g, CFG.win); assert.equal(g.lv, 2); assert.equal(g.phase, 'intro'); assert.equal(g.me.water, 0);
});
test('다섯 번째마다 왕선인장', () => { const g = L.createGame(seeded(3)); for (let lv = 1; lv <= 20; lv++) { g.lv = lv; L.meet(g); assert.equal(g.foe.kind === 'boss', lv % 5 === 0); } });
test('가만히 있으면 지고 한 번만 끝난다', () => { const g = L.createGame(seeded(3)); run(g, 60); assert.ok(g.over); assert.equal(has(g, 'over'), 1); assert.equal(g.score, 0); assert.ok(!L.choose(g, 'drink')); });
test('갈수록 빨라지지만 몸짓을 보고 고를 틈은 남는다', () => { assert.ok(L.beatAt(5) < L.beatAt(1)); assert.ok(L.beatAt(1, 10) < L.beatAt(1)); for (const lv of [1, 10, 50]) assert.ok(L.beatAt(lv, 99) * (1 - L.tellAt(lv)) > 0.24, `lv ${lv}`); });
test('물이 생기자마자 쏘기만 하면 상대가 읽고 막는다', () => {
  const share = rush => { const g = L.createGame(seeded(11)); let n = 0; for (let i = 0; i < 1000; i++) { Object.assign(g.foe, { kind: 'greedy', water: 1, guards: 0 }); g.me.water = 1; g.me.rush = rush; L.roll(g); if (g.foe.plan === 'guard') n++; } return n / 1000; };
  assert.ok(share(0) < 0.2); assert.ok(share(4) > 0.55); const g = duel('shoot', 'drink'); assert.equal(g.me.rush, 1); const h = duel('guard', 'drink'); assert.equal(h.me.rush, 0);
});
