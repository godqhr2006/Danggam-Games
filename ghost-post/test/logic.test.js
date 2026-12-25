const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const has = (g, t) => g.events.some(e => e.type === t);
const go = (g, secs, until) => { for (let t = 0; t < secs; t += 1 / 60) { L.step(g, 1 / 60); if (until && until(g)) return true; } return false; };
const RED = { key: 'color', v: 0, not: false }, ROUND = { key: 'shape', v: 1, not: false };
// 규칙과 택배를 정해 둔 벨트
function belt(doors, ...ps) {
  const g = L.createGame(seeded(7));
  Object.assign(g, { phase: 'play', t: 0, left: 0, swapAt: -1, doors, events: [] });
  g.belt = ps.map((p, i) => ({ id: 100 + i, color: p[0], shape: p[1], mark: 0, p: 0.7 - i * CFG.space, veil: false, front: 0 }));
  return g;
}
const solve = g => { if (g.belt[0] && g.phase === 'play') L.send(g, L.answers(g, g.belt[0])[0]); };

test('문에 맞는 쪽으로 보내면 점수와 연속이 는다', () => {
  const g = belt([RED, ROUND], [0, 0], [1, 1]);
  assert.ok(L.send(g, 'left')); assert.ok(L.send(g, 'right'));
  assert.equal(g.combo, 2); assert.equal(g.sent, 2); assert.equal(g.lives, CFG.lives); assert.ok(g.score >= 20);
});

test('틀린 문이면 하트가 줄고 연속이 끊긴다', () => {
  const g = belt([RED, ROUND], [0, 0]); g.combo = 7;
  L.send(g, 'right');
  assert.equal(g.lives, CFG.lives - 1); assert.equal(g.combo, 0);
  assert.deepEqual(g.events.find(e => e.type === 'wrong').right, ['left']);
});

test('둘 다 맞으면 어느 문이든 되고 덤이 있다', () => {
  for (const side of ['left', 'right']) { const g = belt([RED, ROUND], [0, 1]); L.send(g, side); assert.equal(g.lives, CFG.lives); assert.ok(g.events[0].both); }
  const g = belt([RED, ROUND], [0, 1]); L.send(g, 'down'); assert.equal(g.lives, CFG.lives - 1);
});

test('어느 문에도 안 맞으면 아래로 돌려보낸다', () => {
  const g = belt([RED, ROUND], [1, 0]);
  assert.deepEqual(L.answers(g, g.belt[0]), ['down']); L.send(g, 'down'); assert.equal(g.combo, 1);
});

test("'아닌 것' 문은 반대로 판정한다", () => {
  const g = belt([{ ...RED, not: true }, ROUND], [1, 0], [0, 1]);
  assert.deepEqual(L.answers(g, g.belt[0]), ['left']); assert.deepEqual(L.answers(g, g.belt[1]), ['right']);
});

test('벨트 끝까지 가면 떨어지고 하트가 준다', () => {
  const g = belt([RED, ROUND], [0, 0]);
  assert.ok(go(g, 8, q => has(q, 'drop'))); assert.equal(g.lives, CFG.lives - 1);
});

test('빨리 보내면 덤이 있다', () => {
  const a = belt([RED, ROUND], [0, 0]), b = belt([RED, ROUND], [0, 0]);
  L.send(a, 'left'); b.belt[0].front = 1; L.send(b, 'left');
  assert.ok(a.score > b.score);
});

test('규칙을 보여 주는 동안과 문이 도는 동안에는 보낼 수 없다', () => {
  const g = belt([RED, ROUND], [0, 0]);
  g.phase = 'show'; assert.equal(L.send(g, 'left'), false);
  g.phase = 'play'; g.turned = 0.4; assert.equal(L.send(g, 'left'), false); assert.equal(g.belt.length, 1);
});

test('문이 자리를 바꾸면 벨트는 멈추고 답도 바뀐다', () => {
  const g = belt([RED, ROUND], [0, 0]); g.swapAt = 0;
  L.step(g, 1 / 60); assert.ok(has(g, 'swap')); const p = g.belt[0].p;
  go(g, CFG.swap - 0.1); assert.equal(g.belt[0].p, p);
  assert.deepEqual(L.answers(g, g.belt[0]), ['right']);
});

test('보자기는 고르기 전에 벗겨진다', () => {
  const g = belt([RED, ROUND], [0, 0]); g.belt[0].veil = true; g.belt[0].p = 0.1;
  assert.ok(go(g, 5, q => has(q, 'peek'))); assert.ok(g.belt[0].p < CFG.peek + 0.02);
});

test('안 틀리고 이어 가면 유령들이 도와준다', () => {
  const g = belt([RED, ROUND], ...Array.from({ length: 3 }, () => [0, 0])); g.spark = CFG.helpEvery - 1;
  L.send(g, 'left'); assert.ok(has(g, 'help')); assert.equal(L.send(g, 'right'), false, '돕는 동안 잘못 누를 일이 없다');
  go(g, 2); assert.equal(g.sent, 3); assert.equal(g.lives, CFG.lives); assert.equal(g.helpers, 0);
});

test('모든 택배는 답이 있고, 레벨에 없는 답은 나오지 않는다', () => {
  for (let s = 1; s <= 12; s++) {
    const g = L.createGame(seeded(s * 7));
    for (let i = 0; i < 60 * 600 && g.lv < 12; i++) {
      const lv = L.levelAt(g.lv);
      g.belt.forEach(p => { const a = L.answers(g, p); if (a[0] === 'down') assert.ok(lv.none, 'lv ' + g.lv); if (a.length > 1) assert.ok(lv.both, 'lv ' + g.lv); });
      solve(g); L.step(g, 1 / 60);
    }
    assert.ok(g.lv >= 12); assert.equal(g.lives, CFG.lives);
  }
});

test('같은 쪽만 줄줄이 나오지 않는다', () => {
  const g = L.createGame(seeded(3)); let run = 0, prev = '', worst = 0, sides = { left: 0, right: 0 };
  for (let i = 0; i < 60 * 90; i++) { if (g.belt[0] && g.phase === 'play' && g.belt[0].p > 0.06 && !g.helpers) { const a = L.answers(g, g.belt[0])[0]; run = a === prev ? run + 1 : 1; prev = a; worst = Math.max(worst, run); sides[a]++; } solve(g); L.step(g, 1 / 60); if (g.lv > 3) break; }
  assert.ok(worst <= 5, worst); assert.ok(sides.left > 5 && sides.right > 5);
});

test('묶음마다 규칙이 바뀐다', () => {
  const g = L.createGame(seeded(9)); let prev = '', n = 0;
  for (let i = 0; i < 60 * 200; i++) { solve(g); L.step(g, 1 / 60); g.events.splice(0).forEach(e => { if (e.type === 'rule') { const now = JSON.stringify(e.doors); assert.notEqual(now, prev); prev = now; n++; } }); }
  assert.ok(n > 10);
});

test('택배끼리 벨트에서 겹치지 않는다', () => {
  for (let s = 1; s <= 5; s++) { const g = L.createGame(seeded(s)); g.lv = 20; for (let i = 0; i < 60 * 40 && !g.over; i++) { if (i % 40 === 0) solve(g); g.lives = 3; L.step(g, 1 / 60); g.belt.forEach((p, k) => { if (k) assert.ok(g.belt[k - 1].p - p.p > CFG.space - 0.03, g.belt[k - 1].p - p.p); }); } }
});

test('안 틀리고 레벨을 마치면 하트가 돌아온다', () => {
  const g = L.createGame(seeded(5)); g.lives = 1;
  for (let i = 0; i < 60 * 60 && g.phase !== 'clear'; i++) { solve(g); L.step(g, 1 / 60); }
  assert.equal(g.lives, 2);
});

test('하트를 다 잃으면 한 번만 끝난다', () => {
  const g = L.createGame(seeded(2)); go(g, 60);
  assert.ok(g.over); assert.equal(g.events.filter(e => e.type === 'over').length, 1); assert.equal(L.send(g, 'left'), false);
});

test('레벨은 끝없이 어려워지되 바닥이 있다', () => {
  for (let lv = 9; lv < 80; lv++) { const a = L.levelAt(lv - 1), b = L.levelAt(lv); assert.ok(b.run <= a.run && b.run >= 1.6 && b.gap <= a.gap && b.gap >= 0.36 && b.n <= 16); }
});
