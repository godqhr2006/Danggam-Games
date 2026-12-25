// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// 이렇게 쏘면 별을 몇 개 먹을지 미리 날려 본다
function guess(g, a, p) {
  const c = Object.assign({}, g, { items: g.items.map(o => ({ ...o })), events: [], rng: () => 0.5 }), n = L.stars(c);
  L.shoot(c, a, p);
  for (let i = 0; i < 400 && c.phase === 'fly'; i++) { L.step(c, 1 / 40); c.events.length = 0; }
  return (n - L.stars(c)) * 3 + (g.items.length - c.items.length) * 0.4 + (c.shots === g.shots ? 3 : 0);
}
// 처음 닿는 것이 별치즈인지만 보고 고른다 (미리보기 점선을 보는 사람)
function first(g, a, p) {
  const d = L.preview(g, a, p, 1.4), [x, y] = d[d.length - 1] || [240, 500];
  return -Math.min(...g.items.filter(o => o.kind === 'star').map(o => { const [ox, oy] = L.where(g, o); return Math.hypot(ox - x, oy - y); }));
}
// tries: 살펴보는 방법 수, noise: 손 떨림, deep: 튕긴 뒤까지 내다보는 정도
function play(seed, { tries, noise, deep }, maxLv = 25) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 7);
  while (!g.over && g.lv < maxLv) {
    if (g.phase === 'aim') {
      let best = [rnd() * 2.4 - 1.2, 0.3 + rnd() * 0.7], top = -1e9;
      for (let i = 0; i < tries; i++) { const c = [rnd() * 2.2 - 1.1, 0.35 + rnd() * 0.65], v = (deep ? guess : first)(g, ...c); if (v > top) { top = v; best = c; } }
      L.shoot(g, best[0] + (rnd() - 0.5) * noise, best[1] + (rnd() - 0.5) * noise);
    }
    L.step(g, 1 / 60);
    g.fats = (g.fats || 0) + g.events.filter(e => e.type === 'fat').length;
    g.events.length = 0;
  }
  return g;
}
const run = (n, o) => Array.from({ length: n }, (_, i) => play(i * 17 + 3, o));

test('잘 겨눌수록 멀리 간다', () => {
  const all = { 아무렇게나: run(24, { tries: 0, noise: 0 }), 서툼: run(24, { tries: 6, noise: 0.2 }), 보통: run(24, { tries: 25, noise: 0.05 }), 고수: run(12, { tries: 9, noise: 0.02, deep: true }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '최고', Math.max(...all[k].map(g => g.lv)), '초', Math.round(mid(k, g => g.time)), '쏜 수', mid(k, g => g.fired), '한 번에', mid(k, g => g.bestEat), '빵빵', mid(k, g => g.fats / g.fired).toFixed(2), '끝남', all[k].filter(g => g.over).length);
  assert.ok(mid('아무렇게나', g => g.score) < mid('보통', g => g.score) && mid('서툼', g => g.lv) <= mid('보통', g => g.lv));
  assert.ok(mid('고수', g => g.score) > mid('보통', g => g.score) * 1.5);
  assert.ok(mid('보통', g => g.lv) >= 4 && mid('서툼', g => g.lv) >= 2);
});
