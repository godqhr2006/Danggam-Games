// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// think: 하나를 보고 고르는 시간. 규칙이 어려울수록(다른 것 보기, 아닌 것, 돌려보내기) 더 걸리고 더 헷갈린다
function play(seed, think, slip, secs = 480) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 5);
  let id = 0, at = 0;
  while (!g.over && g.time < secs) {
    const p = g.belt[0];
    if (p && g.phase === 'play' && !p.veil) {
      const hard = 1 + (g.doors[0].key !== g.doors[1].key ? 0.25 : 0) + (g.doors.some(d => d.not) ? 0.3 : 0) + (L.levelAt(g.lv).none ? 0.15 : 0);
      if (p.id !== id) { id = p.id; at = g.time + think * hard * (0.7 + rnd() * 0.6); }
      if (g.time >= at) { const ok = L.answers(g, p)[0]; L.send(g, rnd() < slip * hard ? (ok === 'left' ? 'right' : 'left') : ok); }
    }
    L.step(g, 1 / 60);
    g.events.length = 0;
  }
  return g;
}
const run = (...o) => Array.from({ length: 20 }, (_, i) => play(i * 17 + 3, ...o));

test('빨리 알아볼수록 오래가고, 아무것도 안 하면 금방 끝난다', () => {
  const all = { 가만히: run(99, 0), 서툼: run(1.0, 0.06), 보통: run(0.68, 0.025), 고수: run(0.45, 0.009) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '보낸 택배', mid(k, g => g.sent), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  assert.ok(mid('서툼', g => g.score) * 1.6 < mid('보통', g => g.score) && mid('보통', g => g.score) * 1.4 < mid('고수', g => g.score));
  assert.ok(mid('서툼', g => g.time) > 45 && mid('보통', g => g.time) > 100 && mid('고수', g => g.time) < 480);
});
