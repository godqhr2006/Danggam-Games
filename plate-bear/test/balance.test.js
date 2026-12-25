// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// most: 한 번에 드는 수, cap: 걷는 빠르기(접시가 많으면 더 천천히), care: 흔들림을 보고 받쳐 주는 정도, think: 반응 간격
function play(seed, { most, cap, care = 0, think = 0.2, rush = false }, secs = 420) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 5);
  let next = 0, goal = 240, top = 0;
  while (!g.over && g.time < secs) {
    if (g.time >= next) {
      next = g.time + think * (0.7 + rnd() * 0.6);
      goal = L.plan(g, most).x;
      top = rush ? 250 : cap / (1 + 0.045 * g.stack.length);
      if (g.cat && !g.cat.awake && Math.abs(g.cat.x - g.x) < 75 && !rush) top = Math.min(top, 100);
    }
    g.to = g.x + Math.max(-top, Math.min(top, (goal - g.x) * 3)) / L.CFG.follow + care * g.lean * 60;
    L.step(g, 1 / 60);
    g.events.length = 0;
  }
  return g;
}
const run = o => Array.from({ length: 15 }, (_, i) => play(i * 17 + 3, o));

test('조심조심 많이 나를수록 좋고, 마구 뛰면 쏟는다', () => {
  const all = {
    가만히: run({ most: 0, cap: 0, think: 1 }), 덤벙: run({ most: 8, cap: 250, rush: true, think: 0.3 }), 하나씩: run({ most: 2, cap: 200, think: 0.3 }),
    서툼: run({ most: 5, cap: 130, think: 0.6 }), 보통: run({ most: 7, cap: 175, care: 0.5, think: 0.25 }), 고수: run({ most: 10, cap: 215, care: 1, think: 0.1 }),
  };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '손님', mid(k, g => g.served), '깨뜨림', mid(k, g => g.broken), '가장 높이', mid(k, g => g.tallest), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  assert.ok(mid('덤벙', g => g.broken) > mid('보통', g => g.broken) * 2);
  assert.ok(mid('서툼', g => g.score) * 1.3 < mid('보통', g => g.score) && mid('보통', g => g.score) * 1.12 < mid('고수', g => g.score));
  assert.ok(mid('하나씩', g => g.score) < mid('보통', g => g.score));
  assert.ok(mid('서툼', g => g.time) > 60);
});
