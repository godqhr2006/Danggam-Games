const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;
const has = (g, t) => g.events.filter(e => e.type === t).length;
const run = (g, s) => { for (let t = 0; t < s - 1e-9; t += DT) L.step(g, DT); };
const mid = L.CELLS.findIndex(([q, r]) => !q && !r), east = L.CELLS.findIndex(([q, r]) => q === 2 && r === 0), west = L.CELLS.findIndex(([q, r]) => q === -2 && r === 0);
// 동쪽에서 바람이 부는 고요한 판
function calm(warm = 0.8) { const g = L.createGame(seeded(5)); g.wind = 0; g.turnT = 99; g.birds.forEach(b => { b.warm = warm; }); return g; }

test('자리는 열아홉이고 이웃은 서로 이웃이다', () => { assert.equal(L.CELLS.length, 19); L.NEAR.forEach((n, i) => n.forEach(k => { if (k >= 0) assert.ok(L.NEAR[k].includes(i)); })); assert.ok(L.NEAR[mid].every(k => k >= 0)); });
test('바람맞이는 다 맞고 안쪽과 반대편은 아늑하다', () => { assert.equal(L.exposure(east, 0), 1); assert.equal(L.exposure(mid, 0), 0); assert.ok(L.cozy(west, 0)); assert.equal(L.exposure(west, Math.PI), 1); });
test('어느 바람이든 아늑한 자리와 추운 자리가 모두 넉넉하다', () => { for (let k = 0; k < 12; k++) { const n = L.CELLS.filter((_, i) => L.cozy(i, k * Math.PI / 6)).length; assert.ok(n >= 11 && n <= 15, `${k}: ${n}`); } });
test('바람을 맞으면 식고 아늑하면 데워진다', () => { const g = calm(0.5); run(g, 1); assert.ok(g.birds[east].warm < 0.5); assert.ok(g.birds[mid].warm > 0.5); });
test('아기는 더 빨리 식는다', () => { const a = calm(), b = calm(); b.birds[east].baby = true; run(a, 1); run(b, 1); assert.ok(b.birds[east].warm < a.birds[east].warm); });
test('끌어다 자리를 바꾼다. 움직이는 동안은 다시 못 바꾼다', () => { const g = calm(), A = g.birds[east], B = g.birds[mid]; assert.ok(L.swap(g, east, mid)); assert.equal(g.birds[mid], A); assert.equal(g.birds[east], B); assert.ok(!L.swap(g, mid, west)); run(g, CFG.swap + 0.05); assert.ok(L.swap(g, mid, west)); assert.ok(!L.swap(g, 3, 3)); });
test('식은 펭귄을 아늑한 곳에 옮기면 구조 점수가 쌓인다', () => { const g = calm(); g.birds[east].warm = 0.1; L.swap(g, east, mid); const e = g.events.find(q => q.type === 'save'); assert.ok(e.close); assert.equal(g.score, CFG.points.save); assert.equal(g.combo, 1); });
test('따뜻한 펭귄을 옮기거나 추운 곳끼리 바꾸면 점수가 없다', () => { const g = calm(); L.swap(g, east, mid); assert.equal(g.score, 0); const h = calm(0.1); L.swap(h, mid, west); assert.equal(h.score, 0); });
test('구조한 펭귄을 되돌려도 점수를 또 받지 못한다', () => { const g = calm(); g.birds[east].warm = 0.2; L.swap(g, east, mid); run(g, 0.3); const s = g.score; L.swap(g, east, mid); assert.equal(g.score, s); });
test('다 식으면 얼고, 연속이 끊긴다', () => { const g = calm(); g.combo = 4; g.birds[east].warm = 0.01; run(g, 0.5); assert.ok(g.birds[east].ice); assert.equal(g.combo, 0); assert.equal(has(g, 'freeze'), 1); assert.ok(!g.clean); });
test('언 펭귄도 아늑한 곳에서는 녹고 바람맞이에서는 그대로다', () => { const g = calm(1); g.birds[mid].ice = true; g.birds[east].ice = true; run(g, CFG.thaw + 0.1); assert.ok(!g.birds[mid].ice); assert.ok(g.birds[east].ice); assert.equal(has(g, 'thaw'), 1); });
test('언 펭귄이 너무 많으면 한 번만 끝난다', () => { const g = calm(); for (let i = 0; i < CFG.lives; i++) g.birds[i].ice = true; run(g, 0.2); assert.ok(g.over); assert.equal(has(g, 'over'), 1); assert.ok(!L.swap(g, 1, 2)); });
test('바람은 미리 알린 쪽으로만 바뀐다', () => { const g = calm(); g.turnT = CFG.warn + 0.05; run(g, 0.2); const to = g.events.find(e => e.type === 'warn').to; assert.equal(g.wind, 0); run(g, CFG.warn); assert.equal(g.wind, to); assert.equal(has(g, 'turn'), 1); });
test('밤을 넘기면 해가 뜨고 모두 녹고 아기가 태어난다', () => { const g = calm(1); g.birds[mid].ice = true; g.t = CFG.night - 0.05; run(g, 0.1); assert.equal(g.phase, 'dawn'); assert.equal(L.iced(g), 0); assert.equal(g.birds.filter(b => b.baby).length, 1); assert.ok(g.score > 0); run(g, CFG.dawn); assert.equal(g.night, 2); assert.equal(g.phase, 'night'); });
test('아기는 정한 수까지만 는다', () => { const g = calm(1); for (let k = 0; k < 12; k++) { g.phase = 'night'; g.birds.forEach(b => { b.warm = 1; b.ice = false; }); g.t = CFG.night; L.step(g, DT); } assert.equal(g.birds.filter(b => b.baby).length, CFG.babyMax); });
test('갈수록 추워지고 눈보라는 세 번째 밤부터 온다', () => { assert.ok(L.coolAt(5) > L.coolAt(1)); assert.equal(L.coolAt(99), CFG.coolMax); const g = calm(); let n = 0; for (let k = 0; k < 60; k++) { g.turnT = 0.001; g.next = 0; L.step(g, DT); if (g.gust > 0) n++; g.birds.forEach(b => { b.warm = 1; }); g.t = 0; } assert.equal(n, 0); });
