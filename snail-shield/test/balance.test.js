// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// lead: 닿기 몇 초 전에야 알아보는가, wobble: 겨냥 오차(라디안), slip: 못 보고 지나칠 확률
function play(seed, lead, wobble, slip, secs = 480) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 5), seen = {};
  while (!g.over && g.time < secs) {
    const b = L.threat(g);
    if (b && b.land - g.time < lead) {
      if (!seen[b.id]) seen[b.id] = rnd() < slip ? { a: b.to + Math.PI } : { a: b.to + (rnd() + rnd() - 1) * wobble };
      g.aim = L.wrap(seen[b.id].a);
    }
    L.step(g, 1 / 60);
    g.events.length = 0;
  }
  return g;
}
const run = (...o) => Array.from({ length: 20 }, (_, i) => play(i * 17 + 3, ...o));

test('잘 막을수록 오래가고, 가만히 있으면 금방 끝난다', () => {
  const all = { 가만히: run(-9, 0, 0), 서툼: run(0.32, 0.8, 0.07), 보통: run(0.4, 0.62, 0.025), 고수: run(0.5, 0.35, 0.007) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '쫓아낸 수', mid(k, g => g.sent), '끝남', all[k].filter(g => g.over).length);
  assert.ok(mid('가만히', g => g.score) * 4 < mid('서툼', g => g.score));
  assert.ok(mid('서툼', g => g.score) * 1.5 < mid('보통', g => g.score) && mid('보통', g => g.score) * 1.4 < mid('고수', g => g.score));
  assert.ok(mid('서툼', g => g.time) > 45 && mid('보통', g => g.time) > 100);
});
