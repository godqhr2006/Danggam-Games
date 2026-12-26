const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const has = (g, t) => g.events.some(e => e.type === t);
const go = (g, secs, until) => { for (let t = 0; t < secs; t += 1 / 60) { L.step(g, 1 / 60); if (until && until(g)) return true; } return false; };
const dishes = n => Array.from({ length: n }, () => ({ food: 'cake', gold: false, hue: 0 }));
// 손님도 말썽도 없는 식당
function room(n = 0, x = 240) {
  const g = L.createGame(seeded(7));
  Object.assign(g, { phase: 'play', left: 9, seatT: 1e9, catT: 1e9, windT: 1e9, stack: dishes(n), x, events: [] });
  return g;
}
const guest = (g, i, want, wait = 30) => (g.guests[i] = { id: 99, kind: 'pig', want, got: [], wait, full: wait, gone: 0, happy: false, t: 0 });
// from에서 to까지 v로 걸어간다
const carry = (n, v, to = 340) => { const g = room(n, 110); for (let i = 0; i < 60 * 5; i++) { g.to = g.x + Math.max(-v, Math.min(v, (to - g.x) * 3)) / CFG.follow; L.step(g, 1 / 60); } return g; };

test('주방 앞에 서 있으면 접시가 하나씩 쌓이고, 끝없이 쌓이지는 않는다', () => {
  const g = room(0, 60);
  go(g, 1.4); assert.ok(g.stack.length >= 3 && g.stack.length <= 4);
  go(g, 20); assert.equal(g.stack.length, CFG.max);
});

test('가만히 서 있으면 아무리 높아도 안 무너진다', () => {
  for (const n of [3, 8, CFG.max]) { const g = room(n); go(g, 10); assert.equal(g.stack.length, n); }
});

test('높이 쌓고 뛰면 쏟고, 천천히 가면 안 쏟는다', () => {
  assert.ok(has(carry(9, 250), 'crash')); assert.ok(!has(carry(9, 110), 'crash'));
  assert.ok(!has(carry(3, 250), 'crash'), '적게 들면 뛰어도 된다');
});

test('출발하면 뒤로, 멈추면 앞으로 기운다', () => {
  const g = room(5, 120); g.dir = 1; go(g, 0.15); assert.ok(g.lean < 0);
  const h = room(5, 240); h.v = 200; h.dir = 0; go(h, 0.15); assert.ok(h.lean > 0);
});

test('쏟으면 위쪽 절반쯤만 잃고 연속이 끊긴다', () => {
  const g = room(8); g.combo = 4; g.lean = L.limit(8) * 1.01;
  L.step(g, 1 / 60);
  const e = g.events.find(q => q.type === 'crash');
  assert.equal(e.n + g.stack.length, 8); assert.equal(e.out.length, e.n); assert.ok(g.stack.length >= 3); assert.equal(g.combo, 0); assert.equal(g.lives, CFG.lives);
});

test('위태롭게 기울었다 버티면 덤을 준다', () => {
  const g = room(6); g.lean = L.limit(6) * 0.85;
  assert.ok(go(g, 3, q => has(q, 'close'))); assert.ok(g.score > 0);
});

test('손님 앞에 서면 주문한 만큼만 내려놓는다', () => {
  const g = room(5, CFG.tables[1]); guest(g, 1, 3);
  go(g, 2); assert.equal(g.stack.length, 2); assert.ok(has(g, 'done')); assert.equal(g.served, 1); assert.equal(g.combo, 1);
});

test('높이 쌓아 온 접시가 점수가 더 크다', () => {
  const s = n => { const g = room(n, CFG.tables[0]); guest(g, 0, 2); go(g, 0.3); return g.score; };
  assert.ok(s(9) > s(2) * 2);
});

test('모자라면 나눠서 줘도 된다', () => {
  const g = room(2, CFG.tables[0]); const q = guest(g, 0, 4);
  go(g, 1); assert.equal(q.got.length, 2); g.stack = dishes(2); go(g, 1); assert.ok(has(g, 'done'));
});

test('빠르게 지나치면 내려놓지 않는다', () => {
  const g = room(2, 150); guest(g, 0, 2); g.v = 250; g.dir = 1;
  go(g, 0.5); assert.equal(g.stack.length, 2);
});

test('기다리다 지치면 떠나고 하트가 준다', () => {
  const g = room(); guest(g, 0, 2, 1); go(g, 1.1);
  assert.equal(g.lives, CFG.lives - 1); assert.ok(has(g, 'leave')); go(g, 1); assert.equal(g.guests[0], null);
});

test('자는 고양이는 살금살금 지나면 안 깬다', () => {
  for (const [v, trip] of [[95, false], [230, true]]) {
    const g = room(4, 140); g.cat = { x: 242, t: 1, awake: false, dir: 1 };
    for (let i = 0; i < 60 * 3 && g.x < 320; i++) { g.to = g.x + v / CFG.follow; L.step(g, 1 / 60); }
    assert.equal(has(g, 'trip'), trip);
  }
});

test('키보드도 살금살금 키를 누르면 고양이를 깨우지 않고 지나간다', () => {
  for (const slow of [true, false]) for (const [x, dir] of [[140, 1], [340, -1]]) {
    const g = room(4, x); g.cat = { x: 242, t: 1, awake: false, dir: 1 }; g.dir = dir; g.slow = slow;
    go(g, 3, q => dir > 0 ? q.x > 320 : q.x < 160);
    assert.ok(dir > 0 ? g.x > 320 : g.x < 160); assert.equal(has(g, 'trip'), !slow); if (slow) assert.ok(!has(g, 'crash'));
  }
  const h = room(4, 110); h.cat = { x: 242, t: 1, awake: false, dir: 1 }; h.dir = 1;
  go(h, 3, q => q.x > 150); h.slow = true; go(h, 2); // 뛰다가 앞에서 늦춰도 된다
  assert.ok(!has(h, 'trip') && h.x > 280);
});

test('선풍기는 예고하고 나서 분다', () => {
  const g = room(4); g.wind = { dir: 1, t: 0 };
  go(g, CFG.wind.warn - 0.05); assert.ok(Math.abs(g.lean) < 0.001);
  go(g, 0.6); assert.ok(has(g, 'blow') && g.lean > 0.02); go(g, 2); assert.equal(g.wind, null);
});

test('벽에 닿아도 갑자기 멈추지 않는다', () => {
  for (const d of [-1, 1]) { const g = room(4); g.dir = d; go(g, 4); assert.ok(g.x >= CFG.left && g.x <= CFG.right); assert.ok(!has(g, 'crash')); }
});

test('접시 그림은 아래에서 위로 이어진다', () => {
  const g = room(10); g.lean = 0.3;
  for (let i = 1; i < 10; i++) { const a = L.slot(g, i - 1), b = L.slot(g, i), d = Math.hypot(a[0] - b[0], a[1] - b[1]); assert.ok(d > 12 && d < 27, d); }
});

test('손님은 서로 다른 동물이고 자리가 겹치지 않는다', () => {
  const g = L.createGame(seeded(3)); g.lv = 7; g.phase = 'clear'; g.t = 9;
  for (let i = 0; i < 60 * 60 && !g.over; i++) { L.step(g, 1 / 60); g.lives = 3; const k = g.guests.filter(Boolean).map(q => q.kind); assert.equal(new Set(k).size, k.length); }
});

test('다 대접하면 다음 레벨로, 깨끗이 마치면 하트가 돌아온다', () => {
  const g = room(2, CFG.tables[0]); g.lives = 1; g.left = 0; guest(g, 0, 2);
  assert.ok(go(g, 5, q => q.phase === 'clear')); assert.equal(g.lives, 2);
  assert.ok(go(g, 3, q => q.lv === 2));
});

test('하트를 다 잃으면 한 번만 끝난다', () => {
  const g = L.createGame(seeded(2)); go(g, 200);
  assert.ok(g.over); assert.equal(g.events.filter(e => e.type === 'over').length, 1);
});

test('레벨은 끝없이 어려워지되 바닥이 있다', () => {
  for (let lv = 8; lv < 80; lv++) { const a = L.levelAt(lv - 1), b = L.levelAt(lv); assert.ok(b.wait <= a.wait && b.wait >= 3 && b.want[1] <= 9 && b.want[0] <= b.want[1] && b.n <= 16); }
});
