// 봇으로 난이도와 재미를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = rnd => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(rnd() * Math.PI * 2);
const cutLine = (g, l) => L.cut(g, ...l.a, ...l.b);

// 눈썰미가 sd(비율)만큼 흔들리는 봇. think: 자르기까지 걸리는 시간
function play(seed, { sd = 0.03, think = 2.5, secs = 900, dt = 1 / 30, line = null } = {}) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 77);
  let next = null;
  while (!g.over && g.time < secs) {
    if (g.phase === 'cut') {
      if (next === null) next = Math.min(think * (0.7 + rnd() * 0.6), g.order.time * 0.93) + g.t;
      // 급하게 자를수록, 움직이거나 가려져 있을수록 더 흔들린다
      const hard = (g.order.move ? 1.3 : 1) * (g.order.type === 'cover' ? 1.7 : 1) * (g.order.time < 6 ? 6 / g.order.time : 1);
      if (g.t >= next) { cutLine(g, line ? line(g, rnd) : L.aim(g, () => gauss(rnd) * sd * hard)); next = null; }
    } else {
      next = null;
      if (g.phase === 'rush') for (const it of g.rush.items) {
        if (it.state === 'fly' && it.food.y < 420 && rnd() < 0.1) {
          const l = L.lineFor(it.food, rnd() * 3, 0.5 + gauss(rnd) * sd * 1.6);
          L.swipe(g, ...l.a); L.swipe(g, ...l.b); L.lift(g);
        }
      }
    }
    L.step(g, dt);
    g.events.length = 0;
  }
  return g;
}
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

test('눈썰미가 좋을수록 오래가고 점수가 높다', () => {
  const run = o => Array.from({ length: 30 }, (_, i) => play(i * 13 + 1, o));
  const poor = run({ sd: 0.07, think: 4 }), fair = run({ sd: 0.035, think: 3 }), good = run({ sd: 0.018, think: 2 });
  const [a, b, c] = [poor, fair, good].map(r => median(r.map(g => g.score)));
  if (process.env.SHOW) for (const [n, r] of [['서툼', poor], ['보통', fair], ['고수', good]]) console.log(n, '점수', median(r.map(g => g.score)), '레벨', median(r.map(g => g.lv)), '나눔', median(r.map(g => g.served)), '시간', Math.round(median(r.map(g => g.time))), '끝남', r.filter(g => g.over).length);
  assert.ok(b > a * 2 && c > b * 1.5, [a, b, c].join());
  assert.ok(median(poor.map(g => g.time)) > 30 && median(fair.map(g => g.time)) > 90);
  assert.ok(fair.every(g => g.over), '보통 솜씨는 언젠가 끝난다');
});

test('늘 가운데만 긋거나 아무렇게나 긋는 꼼수는 오래 못 간다', () => {
  const lazy = line => Array.from({ length: 30 }, (_, i) => play(i * 7 + 1, { think: 0.6, line }));
  const mid = lazy(g => { const { x, y } = CFG.board; return { a: [x, y - 200], b: [x, y + 200] }; });
  const any = lazy((g, r) => ({ a: [r() * 480, 260], b: [r() * 480, 600] }));
  const fair = Array.from({ length: 30 }, (_, i) => play(i * 13 + 1, { sd: 0.035, think: 3 }));
  if (process.env.SHOW) console.log('가운데', median(mid.map(g => g.score)), median(mid.map(g => g.lv)), '아무데나', median(any.map(g => g.score)), '보통', median(fair.map(g => g.score)));
  assert.ok(median(mid.map(g => g.score)) * 2 < median(fair.map(g => g.score)));
  assert.ok(median(any.map(g => g.score)) * 5 < median(fair.map(g => g.score)));
});
