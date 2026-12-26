const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;
const has = (g, t) => g.events.filter(e => e.type === t).length;
const run = (g, s) => { for (let t = 0; t < s - 1e-9; t += DT) L.step(g, DT); };
// 아무도 새로 오지 않는 고요한 판
function quiet() { const g = L.createGame(seeded(5)); g.left = 5; g.wait = 1e9; return g; }
function put(g, x, y, marks, kind = 'bunny') { const f = L.spawn(g, kind); Object.assign(f, { x, y, marks: marks.split(''), rise: 0 }); return f; }

const SHAPE = {
  h: [[0, 0], [1, 0]], v: [[0, 0], [0, 1]], V: [[0, 0], [0.5, 1], [1, 0]], A: [[0, 1], [0.5, 0], [1, 1]],
  Z: [[0, 0], [1, 0], [0, 1], [1, 1]], O: Array.from({ length: 25 }, (_, i) => [0.5 + Math.sin(i / 24 * 6.283) / 2, 0.5 - Math.cos(i / 24 * 6.283) / 2]),
};
// 손으로 그린 듯한 선: 크기, 비율, 기울기, 떨림, 끝의 삐침
function hand(mark, r, { tilt = 0.3, squash = 0.35, noise = 0.025 } = {}) {
  const s = 50 + r() * 200, sx = s * (1 - r() * squash), sy = s * (1 - r() * squash), a = (r() * 2 - 1) * tilt, out = [];
  let P = SHAPE[mark]; if (r() < 0.5) P = P.slice().reverse();
  P.slice(1).forEach((q, i) => { for (let k = 0; k < 12; k++) { const u = k / 12; out.push([P[i][0] + (q[0] - P[i][0]) * u, P[i][1] + (q[1] - P[i][1]) * u]); } }); out.push(P[P.length - 1]);
  const soft = out.map((p, i) => { const b = out.slice(Math.max(0, i - 2), i + 3); return [0, 1].map(k => b.reduce((t, q) => t + q[k], 0) / b.length); }); // 둥글어진 모서리
  const pts = soft.map(([x, y]) => { const X = x * sx + (r() - 0.5) * s * noise * 2, Y = y * sy + (r() - 0.5) * s * noise * 2; return [200 + X * Math.cos(a) - Y * Math.sin(a), 200 + X * Math.sin(a) + Y * Math.cos(a)]; });
  if (r() < 0.4) { const e = pts[pts.length - 1]; pts.push([e[0] + (r() - 0.5) * s * 0.1, e[1] + (r() - 0.5) * s * 0.1]); }
  return pts;
}

test('반듯하게 그린 모양은 어느 방향으로 그려도 알아본다', () => { for (const m of L.MARKS) { const P = SHAPE[m].map(([x, y]) => [x * 100, y * 100]); assert.equal(L.recognize(P), m); assert.equal(L.recognize(P.slice().reverse()), m, m); } });
test('삐뚤빼뚤해도 거의 알아보고, 다른 모양으로 헷갈리지 않는다', () => {
  const r = seeded(77); for (const m of L.MARKS) { const seen = {}; for (let i = 0; i < 500; i++) { const k = L.recognize(hand(m, r)); seen[k] = (seen[k] || 0) + 1; } if (process.env.SHOW) console.log(m, seen); assert.ok(seen[m] >= 480, m + JSON.stringify(seen)); assert.ok(500 - seen[m] - (seen.null || 0) <= 8, m + JSON.stringify(seen)); }
});
test('한쪽이 짧은 V와 다 안 닫힌 동그라미도 알아본다', () => { assert.equal(L.recognize([[0, 50], [30, 100], [120, 0]]), 'V'); assert.equal(L.recognize([[0, 100], [70, 0], [100, 60]]), 'A'); assert.equal(L.recognize(Array.from({ length: 30 }, (_, i) => [Math.cos(i / 29 * 5.5) * 60, Math.sin(i / 29 * 5.5) * 50])), 'O'); });
test('톡 누르기, 어중간한 빗금, 낙서는 모르는 척한다', () => { assert.equal(L.recognize([[5, 5]]), null); assert.equal(L.recognize([[5, 5], [5, 5]]), null); assert.equal(L.recognize([[0, 0], [12, 3]]), null); assert.equal(L.recognize([[0, 0], [100, 100]]), null); assert.equal(L.recognize(Array.from({ length: 24 }, (_, i) => [i % 2 * 100, i * 5])), null); });
test('맨 앞 표시가 같은 친구 모두에게 통하고, 많을수록 점수가 크다', () => { const g = quiet(), a = put(g, 60, 200, 'hv'), b = put(g, 420, 200, 'hV'), c = put(g, 240, 560, 'vh'); assert.equal(L.cast(g, 'h'), 2); assert.deepEqual([a.marks, b.marks, c.marks], [['v'], ['V'], ['v', 'h']]); assert.equal(g.score, CFG.points.hit * 4); });
test('표시를 다 지우면 잠들고 사라진다', () => { const g = quiet(); put(g, 60, 200, 'h'); L.cast(g, 'h'); assert.equal(L.awake(g).length, 0); assert.equal(has(g, 'sleep'), 1); run(g, CFG.yawn + 0.1); assert.equal(g.friends.length, 0); assert.equal(g.slept, 1); });
test('하품은 가까운 친구의 표시를 모양과 상관없이 하나 지운다', () => { const g = quiet(); put(g, 60, 200, 'h'); const a = put(g, 130, 200, 'vV'), b = put(g, 420, 200, 'vV'); L.cast(g, 'h'); run(g, CFG.yawn + 0.1); assert.deepEqual(a.marks, ['V']); assert.deepEqual(b.marks, ['v', 'V']); });
test('하품은 줄줄이 번지고 뒤로 갈수록 점수가 크다', () => { const g = quiet(); put(g, 60, 200, 'h'); put(g, 130, 200, 'v'); put(g, 200, 200, 'V'); L.cast(g, 'h'); run(g, CFG.yawn * 3 + 0.2); assert.equal(g.friends.length, 0); assert.equal(g.chain, 2); const p = g.events.filter(e => e.type === 'sleep').map(e => e.points); assert.ok(p[0] < p[1] && p[1] < p[2]); });
test('맞는 친구가 없으면 연속이 끊기고 잠깐 못 그린다', () => { const g = quiet(); put(g, 60, 200, 'hvh'); L.cast(g, 'h'); assert.equal(g.combo, 1); assert.equal(L.cast(g, 'V'), 0); assert.equal(g.combo, 0); assert.equal(L.cast(g, 'v'), -1); run(g, CFG.lock + 0.05); assert.equal(L.cast(g, 'v'), 1); assert.equal(L.cast(g, null), -1); });
test('가만두면 곰에게 다가와 깨우고, 다른 친구는 밀려난다', () => { const g = quiet(); put(g, 240, CFG.cy + CFG.reach + 1, 'h'); const b = put(g, 240, CFG.cy - 90, 'h'); run(g, 0.3); assert.equal(g.lives, CFG.lives - 1); assert.equal(has(g, 'wake'), 1); assert.ok(L.dist(b) > 150); assert.equal(g.friends.length, 1); });
test('하트가 다 닳으면 한 번만 끝난다', () => { const g = quiet(); g.lives = 1; put(g, 240, CFG.cy + 50, 'h'); run(g, 1); assert.ok(g.over); assert.equal(has(g, 'over'), 1); assert.equal(L.cast(g, 'h'), -1); });
test('땅속 두더지는 나올 때까지 안 맞고 안 움직인다', () => { const g = quiet(), m = L.spawn(g, 'mole'), x = m.x; m.marks = ['h']; assert.equal(L.cast(g, 'h'), 0); run(g, 1); assert.equal(m.x, x); run(g, 0.5); assert.equal(L.cast(g, 'h'), 1); });
test('부엉이가 표시를 가려도 기억해서 그리면 통한다', () => { const g = quiet(), o = put(g, 60, 200, 'hv', 'owl'); assert.ok(!L.hidden(o)); run(g, L.KINDS.owl.show + 0.2); assert.ok(L.hidden(o)); assert.equal(L.cast(g, 'h'), 1); });
test('수탉 대장은 네 레벨마다 오고 삐약이를 부른다', () => { assert.ok(L.isBoss(4) && !L.isBoss(5)); const g = L.createGame(seeded(3)); g.level = 4; g.left = L.quotaAt(4); let seen = 0; for (let t = 0; t < 90; t += DT) { L.step(g, DT); seen += g.events.splice(0).filter(e => e.type === 'spawn' && e.kind === 'boss').length; g.friends = g.friends.filter(f => L.dist(f) > 80); } assert.equal(seen, 1); const q = quiet(); put(q, 60, 200, 'hvhvhv', 'boss'); run(q, L.KINDS.boss.call + 0.1); assert.equal(q.friends.filter(f => f.kind === 'chick').length, 2); });
test('다 재우면 쉬었다가 다음 레벨, 대장 레벨은 하트가 돌아온다', () => { const g = quiet(); g.level = 4; g.lives = 2; g.left = 0; run(g, 0.05); assert.equal(g.phase, 'rest'); assert.equal(g.lives, 3); run(g, CFG.rest + 0.1); assert.equal(g.level, 5); assert.equal(g.left, L.quotaAt(5)); });
test('아직 안 배운 모양은 나오지 않고, 같은 표시가 잇달아 붙지 않는다', () => { for (const lv of [1, 2, 4, 6, 12]) { const g = L.createGame(seeded(lv)); g.level = lv; for (let i = 0; i < 200; i++) { const k = Object.keys(L.KINDS).filter(q => q !== 'boss' && L.KINDS[q].from <= lv), f = L.spawn(g, k[i % k.length]); f.marks.forEach((m, j) => { assert.ok(L.MARKS.indexOf(m) < L.markCount(lv)); assert.ok(!j || m !== f.marks[j - 1]); }); if (g.friends.length > 6) g.friends.shift(); } } });
test('누구든 표시 하나에 1.5초는 넘게 남는다', () => { for (const lv of [1, 4, 8, 14, 16, 30, 40]) for (const k in L.KINDS) { if (k === 'boss' && !L.isBoss(lv)) continue; const K = L.KINDS[k], far = (CFG.rx * (K.start || 1) - CFG.reach) / (L.speedAt(lv) * K.speed), n = K.n[1] + (k === 'boss' ? Math.min(3, lv / 4 - 1) : 0); const t = (far + (n - 1) * CFG.push / (L.speedAt(lv) * K.speed)) / n; assert.ok(t > 1.5, `${lv} ${k} ${t}`); } });
test('겹쳐 나와도 서로 비켜선다', () => { const g = quiet(), a = put(g, 60, 372, 'h'), b = put(g, 62, 374, 'v'); run(g, 2); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 40); });
