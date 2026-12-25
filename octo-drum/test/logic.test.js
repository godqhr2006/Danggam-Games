const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const has = (g, t) => g.events.some(e => e.type === t);
const go = (g, secs) => { for (let i = 0; i < Math.round(secs * 200); i++) L.step(g, 1 / 200); };
// 1초부터 칠 것을 정해 둔 판
function song(...ns) {
  const g = L.createGame(seeded(4));
  g.notes = ns.map((n, i) => Object.assign({ id: 900 + i, kind: 'tap', side: 'L', t: 1 + i * 0.5 }, n)); g.events = [];
  return g;
}
const to = (g, t) => { while (g.time < t - 1e-6) L.step(g, Math.min(0.005, t - g.time)); };
// 모두 제때 친다
const perfect = (g, secs) => { const end = g.time + secs; while (g.time < end && !g.over) { const n = g.notes.filter(q => q.kind === 'tap').sort((a, b) => a.t - b.t)[0]; if (n && g.time >= n.t - 1e-6) L.hit(g, n.side); L.step(g, 1 / 200); } };

test('제때 치면 완벽, 조금 어긋나면 좋아', () => {
  const g = song({}, {}); to(g, 1.02); L.hit(g, 'L'); to(g, 1.59); L.hit(g, 'L');
  assert.deepEqual(g.events.filter(e => e.type === 'hit').map(e => e.rank), ['perfect', 'good']); assert.equal(g.combo, 2);
});

test('늦거나, 너무 이르거나, 다른 북이면 놓친다', () => {
  const a = song({}); go(a, 1.3); assert.equal(a.events.find(e => e.type === 'miss').why, 'late');
  const b = song({}); to(b, 0.84); L.hit(b, 'L'); assert.equal(b.events.find(e => e.type === 'miss').why, 'early');
  const c = song({}); to(c, 1); L.hit(c, 'R'); assert.equal(c.events.find(e => e.type === 'miss').why, 'side'); assert.ok(c.mood < CFG.mood);
});

test('칠 것이 없을 때 치면 소리만 난다', () => {
  const g = song({}); to(g, 0.5); L.hit(g, 'L'); assert.ok(has(g, 'drum') && !has(g, 'miss')); assert.equal(g.mood, CFG.mood);
});

test('두 북은 같이 누르거나 거의 같이 눌러야 한다', () => {
  const a = song({ side: 'B' }); to(a, 1); L.hit(a, 'B'); assert.equal(a.combo, 1);
  const b = song({ side: 'B' }); to(b, 0.98); L.hit(b, 'L'); assert.equal(b.combo, 0); to(b, 1.03); L.hit(b, 'R'); assert.equal(b.combo, 1);
  const c = song({ side: 'B' }); to(c, 0.95); L.hit(c, 'L'); to(c, 1.1); L.hit(c, 'R'); go(c, 0.3); assert.equal(c.combo, 0); assert.ok(has(c, 'miss'));
});

test('하나짜리에 두 북을 치면 틀린다', () => { const g = song({}); to(g, 1); L.hit(g, 'B'); assert.ok(has(g, 'miss')); });

test('마구 두드리면 손해다', () => {
  const g = L.createGame(seeded(5)); let i = 0; while (!g.over && g.time < 60) { if (++i % 12 === 0) L.hit(g, i % 24 ? 'L' : 'R'); L.step(g, 1 / 200); }
  assert.ok(g.over); assert.ok(g.time < 25);
});

test('연타는 칠수록 점수, 안 쳐도 잃지 않는다', () => {
  const g = song({ kind: 'roll', side: 'B', end: 2, n: 0 }); to(g, 1.1); for (let i = 0; i < 6; i++) { L.hit(g, i % 2 ? 'L' : 'R'); go(g, 0.1); }
  assert.equal(g.score, 6 * CFG.points.roll); go(g, 1); assert.ok(has(g, 'rolled')); assert.equal(g.mood, CFG.mood);
});

test('이어 치면 악기가 늘고, 놓치면 하나만 빠진다', () => {
  const g = song(...Array(22).fill({})); perfect(g, 11.8); assert.equal(g.layers, 2); assert.equal(g.combo, 22);
  g.notes.unshift({ id: 1, t: g.time + 0.1, side: 'L', kind: 'tap' }); go(g, 0.4); assert.equal(g.layers, 1); assert.equal(g.combo, CFG.layers[0]);
});

test('따라 치기는 부른 박자가 한 마디 뒤에 그대로 온다', () => {
  for (let s = 1; s <= 10; s++) {
    const g = L.createGame(seeded(s)), sec = g.sections[0], call = sec.bars.find(b => b.kind === 'call'), ns = g.notes.filter(n => n.echo === call.group);
    assert.equal(ns.length, call.call.length); ns.forEach((n, i) => { assert.ok(Math.abs(n.t - call.call[i].t - sec.beat * 4) < 1e-9); assert.equal(n.side, call.call[i].side); });
    assert.ok(!g.notes.some(n => n.t >= call.t - 0.01 && n.t < call.t + sec.beat * 4 - 0.01), '듣는 동안에는 칠 것이 없다');
  }
});

test('따라 치기를 모두 맞히면 덤, 하나라도 놓치면 없다', () => {
  const g = L.createGame(seeded(6)); perfect(g, g.sections[0].beat * 32 + 0.2); assert.equal(g.echoes, 1);
  const b = L.createGame(seeded(6)), first = b.notes.find(n => n.echo); b.notes.splice(b.notes.indexOf(first), 1); b.notes.push({ ...first, side: first.side === 'L' ? 'R' : 'L', t: first.t }); const end = b.sections[0].beat * 32 + 0.2;
  while (b.time < end) { const n = b.notes.filter(q => q.kind === 'tap').sort((x, y) => x.t - y.t)[0]; if (n && b.time >= n.t - 1e-6) L.hit(b, n.id === first.id ? first.side : n.side); L.step(b, 1 / 200); }
  assert.equal(b.echoes, 0);
});

test('모든 노래를 제때 치면 하나도 안 놓친다', () => {
  for (let s = 1; s <= 6; s++) { const g = L.createGame(seeded(s * 13)); perfect(g, 200); assert.equal(g.misses, 0, 'seed ' + s); assert.ok(g.lv >= 12); assert.ok(g.perfects === g.hits); }
});

test('같은 때 겹치거나 칠 수 없이 붙은 것은 없다', () => {
  for (let s = 1; s <= 10; s++) {
    const g = L.createGame(seeded(s * 3)); g.notes.length = 0; const all = [];
    for (let i = 0; i < 60 * 150; i++) { L.step(g, 1 / 60); all.push(...g.notes.splice(0)); g.mood = 100; }
    const t = all.sort((a, b) => a.t - b.t);
    for (let i = 1; i < t.length; i++) { const d = t[i].t - (t[i - 1].end || t[i - 1].t); assert.ok(d > 0.1, d); if (d < 0.17) assert.ok(t[i].side !== t[i - 1].side || t[i].side === 'B', '빠른 박자는 번갈아'); }
  }
});

test('레벨마다 빨라지되 끝이 있고, 노래는 끊기지 않는다', () => {
  for (let lv = 2; lv < 50; lv++) assert.ok(L.bpmAt(lv) >= L.bpmAt(lv - 1) && L.bpmAt(lv) <= CFG.bpmMax && L.leadAt(lv) >= CFG.leadMin);
  const g = L.createGame(seeded(9)); let last = 0;
  for (let i = 0; i < 60 * 120; i++) { L.step(g, 1 / 60); g.mood = 100; assert.ok(g.end > g.time + 3); g.events.splice(0).forEach(e => { if (e.type === 'level') { assert.equal(e.lv, last + 1); last = e.lv; } }); assert.ok(g.sections.length < 5); }
});

test('흥이 바닥나면 한 번만 끝난다', () => {
  const g = L.createGame(seeded(2)); go(g, 40); assert.ok(g.over); assert.equal(g.events.filter(e => e.type === 'over').length, 1); L.hit(g, 'L'); assert.ok(!g.combo);
});

test('처음 한 마디는 준비 시간이다', () => { for (let s = 1; s < 9; s++) assert.ok(L.createGame(seeded(s)).notes[0].t >= 60 / CFG.bpm * 4 - 0.01); });

test('두 손으로 치는 것, 연타, 먹물은 뒤에 나온다', () => {
  for (let s = 1; s < 9; s++) { const g = L.createGame(seeded(s)); assert.ok(g.notes.every(n => n.kind === 'tap' && n.side !== 'B')); assert.ok(!g.sections[0].ink); }
});
