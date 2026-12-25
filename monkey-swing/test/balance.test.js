// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = rnd => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(rnd() * Math.PI * 2);
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// 놓을 때가 sd초만큼 어긋나는 봇. blind: 틈을 보지 않고 아무 때나 놓는다
function play(seed, sd, blind) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 9);
  let at = null;
  while (!g.over && g.time < 400) {
    if (g.phase !== 'swing') at = null;
    else if (at === null) { if (blind) at = g.time + 0.2 + rnd() * 1.6; else if (L.willGrab(g)) at = g.time + 0.07 + gauss(rnd) * sd; }
    if (at !== null && g.time >= at) { L.release(g); at = null; }
    L.step(g, 1 / 60);
    g.events.length = 0;
  }
  return g;
}
const run = (sd, blind) => Array.from({ length: 24 }, (_, i) => play(i * 11 + 1, sd, blind));

test('박자를 잘 맞출수록 오래가고, 아무 때나 누르면 금방 끝난다', () => {
  const all = { 아무때나: run(0, true), 서툼: run(0.13), 보통: run(0.08), 고수: run(0.04) };
  const score = k => median(all[k].map(g => g.score)), time = k => median(all[k].map(g => g.time));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', score(k), '레벨', median(all[k].map(g => g.lv)), '초', Math.round(time(k)), '최다 아기', median(all[k].map(g => g.best)));
  assert.ok(score('아무때나') * 4 < score('서툼'));
  assert.ok(score('서툼') * 1.8 < score('보통') && score('보통') * 1.5 < score('고수'));
  assert.ok(time('서툼') > 25 && time('보통') > 60);
});
