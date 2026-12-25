// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const DT = 1 / 30;

// every: 한 번 옮기는 데 걸리는 시간, miss: 엉뚱하게 고르는 비율, under: 이만큼 식어야 옮긴다
function play(seed, { every, miss = 0, under = 0.6, random }, secs = 900) {
  const r = seeded(seed), g = L.createGame(seeded(seed + 333)); let next = 1;
  while (!g.over && g.time < secs) {
    if (every && g.time >= next && g.phase === 'night') {
      next = g.time + every * (0.8 + r() * 0.4);
      if (random || r() < miss) L.swap(g, Math.floor(r() * 19), Math.floor(r() * 19));
      else {
        let cold = -1, hot = -1, lo = under, hi = 0; const w = g.next !== null && r() > miss * 2 ? g.next : g.wind;
        g.birds.forEach((b, i) => { const e = L.exposure(i, w), v = b.ice ? 0.3 : b.warm * (b.baby ? 0.8 : 1); if (e >= L.CFG.calm) { if (v < lo && !(b.ice && L.iced(g) < 3 && lo < 0.45)) { lo = v; cold = i; } } else if (!b.ice && v > hi) { hi = v; hot = i; } });
        if (cold >= 0 && hot >= 0 && hi > lo + 0.15) L.swap(g, cold, hot);
      }
    }
    g.events.length = 0; L.step(g, DT);
  }
  return g;
}
const run = o => Array.from({ length: 20 }, (_, i) => play(i * 17 + 3, o));

test('빠르고 정확하게 옮길수록 오래 지킨다', () => {
  const all = { 가만히: run({}), 아무거나: run({ every: 0.7, random: true }), 서툼: run({ every: 1.5, miss: 0.25, under: 0.45 }), 보통: run({ every: 1.0, miss: 0.1 }), 고수: run({ every: 0.65, miss: 0.03 }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '밤', mid(k, g => g.night), '초', Math.round(mid(k, g => g.time)), '구조', mid(k, g => g.saves), '언 펭귄', mid(k, g => g.froze), '최고연속', mid(k, g => g.best), '끝남', all[k].filter(g => g.over).length);
  for (const k of ['가만히', '아무거나']) assert.ok(mid(k, g => g.score) < mid('서툼', g => g.score) * 0.8, k);
  assert.ok(mid('서툼', g => g.time) > 50 && mid('서툼', g => g.score) < mid('보통', g => g.score) && mid('보통', g => g.score) < mid('고수', g => g.score) && mid('고수', g => g.time) < 900);
});
