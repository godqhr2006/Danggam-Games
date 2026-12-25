// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// 한 번에 하나씩, think초마다 가장 급한 갈림길만 바꾸는 봇. slip: 깜빡하고 넘어갈 확률
function play(seed, think, slip, secs = 500) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 5), skip = new Set();
  let next = 0;
  while (!g.over && g.time < secs) {
    if (g.phase === 'play' && g.time >= next) {
      const a = L.advice(g);
      if (a) {
        const key = a.id + ':' + a.x + ',' + a.y;
        if (!skip.has(key)) { if (rnd() < slip) skip.add(key); else L.toggle(g, a.x, a.y); }
        next = g.time + think * (0.7 + rnd() * 0.6);
      }
    }
    L.step(g, 1 / 30);
    g.events.length = 0;
  }
  return g;
}
const run = (think, slip) => Array.from({ length: 20 }, (_, i) => play(i * 17 + 3, think, slip));

test('빨리 알아볼수록 오래가고, 가만히 있으면 금방 끝난다', () => {
  const all = { 가만히: run(999, 1), 서툼: run(1.1, 0.12), 보통: run(0.7, 0.05), 고수: run(0.42, 0.015) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '집에 온 친구', mid(k, g => g.sent), '끝남', all[k].filter(g => g.over).length);
  assert.ok(mid('가만히', g => g.score) * 4 < mid('서툼', g => g.score));
  assert.ok(mid('서툼', g => g.score) * 1.6 < mid('보통', g => g.score) && mid('보통', g => g.score) * 1.4 < mid('고수', g => g.score));
  assert.ok(mid('서툼', g => g.time) > 60 && mid('보통', g => g.time) > 120);
});
