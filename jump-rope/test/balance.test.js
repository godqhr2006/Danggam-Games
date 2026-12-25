// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const DT = 1 / 60;

// err: 손이 어긋나는 정도(초), look: 새 모임을 보고 틈을 알아채는 데 걸리는 바퀴, twice: 쌩쌩이를 노리는지
function play(seed, { err, look = 0.5, twice = false, spam = 0 }, secs = 600) {
  const r = seeded(seed), g = L.createGame(seeded(seed + 1000)), gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r());
  let plan = null, lv = 0, seen = 0, wins = [];
  while (!g.over && g.time < secs) {
    const u = L.unitAt(g.lv);
    if (g.lv !== lv) { lv = g.lv; seen = g.time + CFG.rest * 0.5 + look * u * CFG.loop; wins = L.windows(g.friends); plan = null; }
    if (spam) { if (g.time % spam < DT) L.swing(g); } else if (err !== undefined && g.phase === 'play' && !g.rope && g.time > seen) {
      if (plan === null) {
        const top = Math.max(...wins.map(w => w[1])), next = wins.filter(w => w[1] > top * 0.75).map(([s, len]) => { const mid = twice && len * u > 0.5 ? s + len / 2 - 0.18 / u : s + len / 2; let d = (mid - g.beat) % 8; if (d < 0) d += 8; return [d, len, mid]; }).filter(q => q[0] * u > CFG.swing + 0.1).sort((a, b) => a[0] - b[0])[0];
        if (next) plan = { at: g.time + next[0] * u - CFG.swing + gauss() * err, more: twice && next[1] * u > 0.5 };
      }
      if (plan && g.time >= plan.at) { L.swing(g); plan = { more: plan.more, wait: true }; }
    }
    if (plan && plan.wait) { if (g.rope && g.rope.done && plan.more) { L.swing(g); plan = null; } else if (!g.rope || (g.rope.done && !plan.more)) plan = null; }
    L.step(g, DT); g.events.length = 0;
  }
  return g;
}
const run = o => Array.from({ length: 30 }, (_, i) => play(i * 17 + 3, o));

test('박자를 잘 읽을수록 오래 넘고, 막 누르면 금방 끝난다', () => {
  const all = { 가만히: run({}), 막누르기: run({ spam: 0.5 }), 서툼: run({ err: 0.13, look: 1 }), 보통: run({ err: 0.085, look: 0.8 }), 고수: run({ err: 0.05, look: 0.4, twice: true }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '넘기', mid(k, g => g.passes), '쌩쌩이', mid(k, g => g.doubles), '완벽', mid(k, g => g.perfects), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  assert.ok(mid('막누르기', g => g.score) * 3 < mid('서툼', g => g.score));
  assert.ok(mid('서툼', g => g.time) > 40 && mid('서툼', g => g.score) < mid('보통', g => g.score) && mid('보통', g => g.score) < mid('고수', g => g.score) && mid('고수', g => g.time) < 600);
});
