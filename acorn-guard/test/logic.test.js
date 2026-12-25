const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const has = (g, t) => g.events.some(e => e.type === t);
const go = (g, secs, until) => { for (let t = 0; t < secs; t += 1 / 60) { L.step(g, 1 / 60); if (until && until(g)) return true; } return false; };
const friend = (kind, tier = 1) => ({ id: Math.random(), kind, tier, wait: 0, look: 1 });
// 도둑 하나만 있는 판
function field(kind, s, more = {}, fr = {}) {
  const g = L.createGame(seeded(3)); Object.assign(g, { phase: 'wave', wave: 1, waveStolen: 1 });
  const o = Object.assign({ id: 1, kind, s, hp: 50, max: 50, loot: 0, slow: 0, hit: 0, x: 0, y: 0, r: CFG.thieves[kind].r }, more);
  g.thieves = [o]; for (const k in fr) g.slots[k] = fr[k];
  return { g, o };
}

test('도토리를 내고 친구를 부른다', () => {
  const g = L.createGame(seeded(1)), i = L.call(g, 7);
  assert.equal(i, 7); assert.ok(g.slots[7]); assert.equal(g.acorns, CFG.acorns - CFG.cost);
});

test('도토리는 하나라도 남겨야 하고 자리가 없으면 못 부른다', () => {
  const g = L.createGame(seeded(1)); g.acorns = CFG.cost; assert.equal(L.call(g), -1); assert.equal(g.acorns, CFG.cost);
  g.acorns = 99; g.slots.fill(friend('owl')); assert.equal(L.call(g), -1);
});

test('부를수록 비싸진다', () => { const g = L.createGame(seeded(1)); g.acorns = 200; const a = L.price(g); for (let i = 0; i < 10; i++) L.call(g); assert.equal(L.price(g), a + 2 * CFG.costUp); });

test('처음 두 친구는 같아서 바로 합칠 수 있다', () => { const g = L.createGame(seeded(8)); L.call(g, 0); L.call(g, 1); assert.equal(L.move(g, 0, 1), 'merge'); assert.equal(g.slots[1].tier, 2); assert.equal(g.slots[0], null); });

test('같은 친구만 합쳐지고, 다르면 자리를 바꾼다', () => {
  const g = L.createGame(seeded(1)); g.slots[0] = friend('owl'); g.slots[1] = friend('rabbit'); g.slots[2] = friend('owl', 2);
  assert.equal(L.move(g, 0, 1), 'swap'); assert.equal(g.slots[1].kind, 'owl'); assert.equal(L.move(g, 1, 2), 'swap'); assert.equal(L.move(g, 2, 9), 'move'); assert.equal(L.move(g, 5, 6), '');
});

test('가장 큰 친구는 더 합쳐지지 않는다', () => { const g = L.createGame(seeded(1)); g.slots[0] = friend('owl', CFG.maxTier); g.slots[1] = friend('owl', CFG.maxTier); assert.equal(L.move(g, 0, 1), 'swap'); });

test('합친 친구는 둘을 합한 것보다 세다', () => { for (let t = 1; t < CFG.maxTier; t++) assert.ok(L.power(friend('squirrel', t + 1)) > 2 * L.power(friend('squirrel', t))); });

test('친구는 가까운 도둑을 맞히고, 쫓아내면 도토리를 얻는다', () => {
  const { g } = field('raccoon', 120, { hp: 5 }, { 0: friend('squirrel') }); const a = g.acorns;
  assert.ok(go(g, 2, q => has(q, 'chase'))); assert.equal(g.acorns, a + 1); assert.equal(g.thieves.length, 0);
});

test('멀리 있는 도둑은 안 맞는다', () => { const { g, o } = field('raccoon', 60, {}, { 14: friend('owl') }); go(g, 1); assert.equal(o.hp, 50); });

test('도둑은 도토리를 집어 온 길로 달아난다', () => {
  const { g, o } = field('badger', 0); o.s = g.path.len - 5; const a = g.acorns; go(g, 1); assert.equal(g.acorns, a - 2); assert.equal(o.loot, 2);
  assert.ok(go(g, 60, q => has(q, 'escape'))); assert.equal(g.acorns, a - 2);
});

test('달아나는 도둑을 쫓아내면 훔친 도토리도 돌아온다', () => {
  const { g } = field('raccoon', 120, { hp: 3, loot: 1 }, { 0: friend('squirrel') }); const a = g.acorns; go(g, 1, q => has(q, 'chase')); assert.equal(g.acorns, a + 2);
});

test('도토리가 없어지면 한 번만 끝난다', () => {
  const { g, o } = field('bear', 0); g.acorns = 3; o.s = g.path.len - 2; go(g, 2); assert.ok(g.over); assert.equal(g.acorns, 0); assert.equal(g.events.filter(e => e.type === 'over').length, 1); assert.equal(L.call(g), -1);
});

test('토끼는 여럿을 느리게 한다', () => {
  const { g, o } = field('raccoon', 120, { hp: 500 }, { 0: friend('rabbit') }), p = { ...o, id: 2, s: 135 }; g.thieves.push(p); go(g, 0.6); assert.ok(o.slow > 0 && p.slow > 0);
});

test('고슴도치는 한꺼번에 맞힌다', () => { const { g, o } = field('raccoon', 120, { hp: 500 }, { 0: friend('hedgehog') }), p = { ...o, id: 2, s: 140 }; g.thieves.push(p); go(g, 0.6); assert.ok(o.hp < 500 && p.hp < 500); });

test('두더지는 땅속에서는 안 맞지만 언제나 숨지는 않는다', () => {
  let on = 0, off = 0; for (let s = 1; s < 1500; s += 10) L.hidden({ kind: 'mole', s, loot: 0 }) ? on++ : off++; assert.ok(on > 50 && off > 50); assert.ok(!L.hidden({ kind: 'mole', s: 100, loot: 1 })); assert.ok(!L.hidden({ kind: 'bear', s: 100 }));
});

test('길은 모두 더미에서 끝나고 그루터기를 지나지 않는다', () => {
  for (let n = 0; n < 8; n++) {
    const p = L.route(n); assert.deepEqual(L.at(p, p.len), CFG.pile);
    for (let s = 0; s < p.len; s += 6) { const [x, y] = L.at(p, s); for (let i = 0; i < 15; i++) { const [a, b] = L.slotXY(i); assert.ok(Math.hypot(a - x, b - y) > 50, `route ${n} slot ${i}`); } }
  }
});

test('물결마다 도둑이 늘고 다섯 번째마다 곰이 온다', () => {
  assert.ok(!L.waveList(1, seeded(1)).some(k => k !== 'raccoon')); assert.ok(L.waveList(5, seeded(1)).includes('bear')); assert.ok(!L.waveList(6, seeded(1)).includes('bear')); assert.ok(L.waveList(10, seeded(1)).length > L.waveList(2, seeded(1)).length);
});

test('쉬는 시간에만 길이 바뀐다', () => {
  const g = L.createGame(seeded(4)); g.slots.fill(0).forEach((_, i) => { g.slots[i] = friend('squirrel', 4); });
  let p = g.path; for (let i = 0; i < 60 * 150; i++) { L.step(g, 1 / 60); if (g.path !== p) { p = g.path; assert.equal(g.phase, 'rest'); assert.equal(g.thieves.length, 0); } } assert.ok(g.wave > 4); assert.equal(g.stolen, 0);
});
