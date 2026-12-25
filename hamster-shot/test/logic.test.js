const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const has = (g, t) => g.events.some(e => e.type === t);
const go = (g, secs, until) => { for (let t = 0; t < secs; t += 1 / 60) { L.step(g, 1 / 60); if (until && until(g)) return true; } return false; };
const item = (kind, x, y, more) => Object.assign({ id: Math.round(x + y * 1000), kind, x, y, r: CFG.size[kind], sway: 0, spin: 0, move: 0 }, more);
// 놓을 것을 정해 둔 판. 별 하나를 구석에 두어 판이 끝나지 않게 한다
function board(items, more = {}) {
  const g = L.createGame(seeded(5));
  return Object.assign(g, { phase: 'aim', t: 0, items: items.concat(more.noStar ? [] : [item('star', 20, 100)]), events: [] }, more);
}

test('쏘면 날아가고 새총이 하나 준다', () => {
  const g = board([]); assert.ok(L.shoot(g, 0, 0.5)); assert.equal(g.shots, CFG.shots - 1);
  assert.equal(L.shoot(g, 0, 0.5), false, '나는 중에는 못 쏜다'); go(g, 0.2); assert.ok(g.ball.y < CFG.y);
});

test('올라갈 때는 먹으며 뚫고, 내려올 때는 튕긴다', () => {
  const g = board([item('cheese', 240, 400)]); L.shoot(g, 0, 0.6); assert.ok(go(g, 2, q => has(q, 'eat')));
  assert.ok(g.ball.vy < 0);
  const d = board([item('cheese', 240, 400)]); L.shoot(d, 0, 0); Object.assign(d.ball, { y: 330, vy: 100 }); go(d, 2, q => has(q, 'eat')); assert.ok(d.ball.vy < 0); assert.ok(g.ball.r > CFG.r); assert.equal(g.items.length, 1); assert.equal(g.score, CFG.points.eat);
});

test('한 번에 많이 먹을수록 점수가 크다', () => {
  const g = board([item('cheese', 240, 440), item('cheese', 240, 540)]); L.shoot(g, 0, 0.6); g.items.splice(1, 0, item('cheese', 240, 600)); go(g, 4, q => q.ball === null);
  const p = g.events.filter(e => e.type === 'eat').map(e => e.points); assert.ok(p.length >= 2 && p[1] > p[0], String(p));
});

test('쿠키는 튕기기만 하고, 빵빵하면 부순다', () => {
  const a = board([item('cookie', 240, 400)]); L.shoot(a, 0, 0.6); go(a, 0.8); assert.ok(has(a, 'bonk')); assert.equal(a.items.length, 2);
  const b = board([item('cookie', 240, 400)]); L.shoot(b, 0, 0.6); Object.assign(b.ball, { fat: true, r: CFG.fatR, n: 9 }); go(b, 0.6); assert.equal(b.items.length, 1); assert.ok(b.ball.vy < 0 || b.ball.y < 400);
});

test('일곱 개를 먹으면 빵빵해져 한 번 더 뛰어오른다', () => {
  const g = board([item('cheese', 240, 400)]); L.shoot(g, 0, 0.6); g.ball.n = CFG.fat - 1;
  assert.ok(go(g, 2, q => has(q, 'fat'))); assert.ok(g.ball.fat && g.ball.r === CFG.fatR && g.ball.vy < -400);
});

test('고추를 먹으면 위로 치솟으며 뚫고 간다', () => {
  const g = board([item('pepper', 240, 440), item('cookie', 240, 330)]); L.shoot(g, 0, 0.2); go(g, 1.2);
  assert.ok(has(g, 'fire')); assert.ok(g.events.some(e => e.type === 'eat' && e.kind === 'cookie'));
});

test('젤리는 세게 튕긴다', () => {
  const f = kind => { const g = board([item(kind, 240, 400)]); L.shoot(g, 0, 0.3); go(g, 2, q => has(q, 'bonk')); return g.ball.vy; };
  assert.ok(f('jelly') > f('cookie') + 100);
});

test('별치즈를 다 먹으면 다음 레벨, 남은 새총은 점수', () => {
  const g = board([item('star', 240, 400)], { noStar: true }); L.shoot(g, 0, 0.6); assert.ok(go(g, 2, q => has(q, 'clear')));
  const e = g.events.find(q => q.type === 'clear'); assert.equal(e.points, (CFG.shots - 1) * CFG.points.left * g.lv);
  go(g, CFG.clear + 0.1); assert.equal(g.lv, 2); assert.equal(g.shots, CFG.shots); assert.equal(g.phase, 'enter');
});

test('새총이 다 떨어지면 한 번만 끝난다', () => {
  const g = board([]); g.shots = 1; L.shoot(g, 0, 0); g.clock = 0; Object.assign(g.ball, { x: 40, y: CFG.bed.y - 10, vx: 0, vy: 300 }); go(g, 3);
  assert.ok(g.over); assert.equal(g.events.filter(e => e.type === 'over').length, 1); assert.equal(L.shoot(g, 0, 1), false);
});

test('방석에 떨어지면 새총이 돌아온다', () => {
  const g = board([]); L.shoot(g, 0, 0); g.clock = 0; Object.assign(g.ball, { x: 240, y: CFG.bed.y - 10, vx: 0, vy: 300 }); go(g, 0.3);
  assert.ok(has(g, 'bed')); assert.equal(g.shots, CFG.shots);
});

test('마지막 새총이라도 방석에 떨어지면 이어진다', () => {
  const g = board([]); g.shots = 1; L.shoot(g, 0, 0); g.clock = 0; Object.assign(g.ball, { x: 240, y: CFG.bed.y - 10, vx: 0, vy: 300 }); go(g, 2); assert.ok(!g.over); assert.equal(g.phase, 'aim');
});

test('벽과 천장 밖으로 나가지 않는다', () => {
  for (let i = 0; i < 30; i++) { const g = board([]); L.shoot(g, -1.35 + i * 0.09, 1); go(g, 9, q => { if (q.ball) assert.ok(q.ball.x >= q.ball.r - 0.01 && q.ball.x <= CFG.w - q.ball.r + 0.01 && q.ball.y >= CFG.top); }); assert.ok(!g.ball); }
});

test('쿠키 사이에 끼어도 빠져나온다', () => {
  const g = board([item('cookie', 222, 420), item('cookie', 262, 420), item('cookie', 202, 400), item('cookie', 282, 400)]);
  L.shoot(g, 0, 0); Object.assign(g.ball, { x: 242, y: 360, vx: 0, vy: 0 }); assert.ok(go(g, 25, q => !q.ball), '언젠가는 떨어진다');
});

test('미리보기는 실제로 날아가는 길과 같다', () => {
  const g = L.createGame(seeded(11)); go(g, 1); const dots = L.preview(g, 0.3, 0.7), end = dots.at(-2); L.shoot(g, 0.3, 0.7);
  for (let i = 0; i < dots.length - 1; i++) L.step(g, CFG.dt);
  assert.ok(Math.hypot(g.ball.x - end[0], g.ball.y - end[1]) < 12);
});

test('치즈는 화면 안에 겹치지 않게 놓이고 별치즈 수가 맞다', () => {
  for (let lv = 1; lv <= 30; lv++) for (let s = 1; s <= 6; s++) {
    const spec = L.levelAt(lv), { items, name } = L.build(lv, seeded(lv * 50 + s), ''), g = { clock: 0, lv };
    assert.equal(items.filter(o => o.kind === 'star').length, spec.stars + (spec.mouse || 0), `${lv} ${name}`);
    for (const t of [0, 1.7, 4.1, 9.3]) items.forEach(o => { const [x, y] = L.where(g, o, t); assert.ok(x > 14 && x < 466 && y > CFG.top + 10 && y < 480, `${name} ${x | 0},${y | 0}`); });
    items.forEach((o, i) => items.forEach((q, k) => { if (k > i && !o.mouse && !q.mouse) assert.ok(Math.hypot(o.x - q.x, o.y - q.y) > 33); }));
  }
});

test('모든 무늬가 나오고 바로 앞 무늬는 다시 안 나온다', () => {
  const rng = seeded(3), seen = new Set(); let prev = '';
  for (let i = 0; i < 80; i++) { const { name } = L.build(4, rng, prev); assert.notEqual(name, prev); seen.add(prev = name); }
  assert.equal(seen.size, Object.keys(L.PATTERNS).length);
});

test('어떤 판도 멈추지 않는다', () => {
  for (let s = 1; s <= 12; s++) { const rnd = seeded(s * 9), g = L.createGame(seeded(s)); g.lv = s; for (let i = 0; i < 60 * 60 && !g.over; i++) { if (g.phase === 'aim') L.shoot(g, rnd() * 2.6 - 1.3, rnd()); L.step(g, 1 / 60); if (g.phase === 'fly') assert.ok(g.t < CFG.limit + 8); } }
});
