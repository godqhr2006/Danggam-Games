// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// jitter: 박자가 흔들리는 정도(초), slip: 느긋할 때 북을 헷갈릴 확률, speed: 이보다 촘촘하면 급하게 헷갈린다, memory: 따라 치기 한 박을 잊을 확률
function play(seed, { jitter, slip, speed, memory }, secs = 420) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 7), plan = new Map();
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;
  let before = 0;
  while (!g.over && g.time < secs) {
    const n = g.notes.filter(q => q.kind === 'tap').sort((a, b) => a.t - b.t)[0];
    if (n && jitter) {
      if (!plan.has(n.id)) { const rush = Math.max(0, speed / Math.max(0.08, n.t - before) - 1), bad = slip * (1 + rush * 5) + (n.echo ? memory : 0); before = n.t; plan.set(n.id, { t: n.t + gauss() * jitter * (1 + rush * 0.6), side: rnd() < bad ? (n.side === 'L' ? 'R' : 'L') : n.side }); }
      const p = plan.get(n.id); if (g.time >= p.t) { L.hit(g, p.side); plan.set(n.id, { t: 1e9 }); }
    }
    const r = g.notes.find(q => q.kind === 'roll' && g.time > q.t && g.time < q.end); if (r && rnd() < 0.1) L.hit(g, 'L');
    L.step(g, 1 / 100);
    g.events.length = 0;
  }
  return g;
}
const run = o => Array.from({ length: 20 }, (_, i) => play(i * 17 + 3, o));

test('박자를 잘 탈수록 오래간다', () => {
  const all = { 가만히: run({}), 서툼: run({ jitter: 0.055, slip: 0.05, speed: 0.33, memory: 0.12 }), 보통: run({ jitter: 0.04, slip: 0.02, speed: 0.24, memory: 0.05 }), 고수: run({ jitter: 0.024, slip: 0.006, speed: 0.17, memory: 0.015 }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '친 수', mid(k, g => g.hits), '놓침', mid(k, g => g.misses), '연속', mid(k, g => g.bestCombo), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0); assert.ok(mid('가만히', g => g.time) < 15);
  assert.ok(mid('서툼', g => g.score) * 2 < mid('보통', g => g.score) && mid('보통', g => g.score) * 2 < mid('고수', g => g.score));
  assert.ok(mid('서툼', g => g.time) > 40 && mid('보통', g => g.time) > 100 && mid('고수', g => g.time) > mid('보통', g => g.time) * 1.4);
});
