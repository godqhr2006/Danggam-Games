// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const DT = 1 / 30, SLOW = { h: 0.85, v: 0.85, V: 1, A: 1, Z: 1.25, O: 1.2 };

// every: 보고 그리는 데 걸리는 시간, miss: 잘못 그리는 비율, group: 몰아서 재우기
function play(seed, { every, miss = 0, group, random }, secs = 900) {
  const r = seeded(seed), g = L.createGame(seeded(seed + 333)); let next = 1.2, plan = null;
  while (!g.over && g.time < secs) {
    if (every && g.time >= next) {
      if (plan) { L.cast(g, r() < miss ? (r() < 0.5 ? null : L.MARKS[Math.floor(r() * L.markCount(g.level))]) : plan); plan = null; }
      const list = L.awake(g).filter(f => f.rise <= 0).sort((a, b) => L.dist(a) - L.dist(b)); let m = null;
      if (random) m = L.MARKS[Math.floor(r() * L.markCount(g.level))];
      else if (list.length) {
        m = list[0].marks[0];
        if (group && L.dist(list[0]) > 100) { // 같은 표시가 많고, 하품이 번질 곳을 고른다. 급한 친구도 조금 챙긴다
          let top = 0; for (const f of list) { const same = list.filter(q => q.marks[0] === f.marks[0]), v = same.reduce((t, q) => t + 1 + (L.dist(q) < 140 ? 0.6 : 0) + (q.marks.length === 1 ? 0.9 * list.filter(k => k !== q && k.marks[0] !== f.marks[0] && Math.hypot(k.x - q.x, k.y - q.y) < L.CFG.yawnR).length : 0), 0); if (v > top) { top = v; m = f.marks[0]; } }
        }
      }
      plan = m; next = g.time + (m ? every * SLOW[m] * (0.8 + r() * 0.4) : 0.15);
    }
    g.events.length = 0; L.step(g, DT);
  }
  return g;
}
const run = o => Array.from({ length: 20 }, (_, i) => play(i * 17 + 3, o));

test('빠르고 정확할수록, 몰아서 재울수록 점수가 높다', () => {
  const all = { 가만히: run({}), 아무거나: run({ every: 0.7, random: true }), 서툼: run({ every: 1.7, miss: 0.2 }), 보통: run({ every: 1.15, miss: 0.08 }), 보통몰이: run({ every: 1.15, miss: 0.08, group: true }), 고수: run({ every: 0.8, miss: 0.04, group: true }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.level), '초', Math.round(mid(k, g => g.time)), '재움', mid(k, g => g.slept), '번짐', mid(k, g => g.chain), '최고연속', mid(k, g => g.best), '끝남', all[k].filter(g => g.over).length);
  for (const k of ['가만히', '아무거나']) assert.ok(mid(k, g => g.score) < mid('서툼', g => g.score) * 0.8, k);
  const s = k => mid(k, g => g.score);
  assert.ok(mid('서툼', g => g.time) > 60 && s('서툼') < s('보통') && s('보통') < s('보통몰이') && s('보통몰이') < s('고수') && mid('고수', g => g.time) < 900);
});
