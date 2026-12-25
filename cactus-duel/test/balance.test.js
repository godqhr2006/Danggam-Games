// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const DT = 1 / 60;

// 상대가 할 행동을 알 때의 답
function answer(g, foe) {
  const m = g.me, ok = a => L.canDo(m, a), big = foe === 'shoot' && g.foe.water >= 3;
  if (foe === 'shoot') return big ? (ok('shoot') ? 'shoot' : 'guard') : ok('guard') ? 'guard' : ok('shoot') ? 'shoot' : 'drink';
  if (foe === 'drink') return ok('shoot') ? 'shoot' : 'drink';
  return ok('drink') ? 'drink' : 'shoot';
}
// lag: 몸짓을 보고 누르기까지, vary: 흔들림, habit: 버릇으로 미리 골라 두는지, miss: 잘못 읽는 비율
function play(seed, { lag, vary = 0.08, habit, miss = 0, random, drinkShoot }, secs = 900) {
  const r = seeded(seed), g = L.createGame(seeded(seed + 555)); let beat = -1, at = 0, n = 0;
  while (!g.over && g.time < secs) {
    if (g.phase === 'beat') {
      if (beat !== g.beats + g.lv * 1000) {
        beat = g.beats + g.lv * 1000; at = Infinity; n++;
        if (random) { const c = L.ACTS.filter(a => L.canDo(g.me, a)); L.choose(g, c[Math.floor(r() * c.length)]); }
        if (drinkShoot) L.choose(g, g.me.water ? 'shoot' : 'drink');
        if (habit) { const w = L.weigh(g); L.choose(g, answer(g, L.ACTS[w.indexOf(Math.max(...w))])); }
      }
      if (lag && g.told && at === Infinity) at = g.time + lag + (r() - 0.5) * 2 * vary;
      if (g.time >= at) { at = 1e9; L.choose(g, answer(g, r() < miss ? L.ACTS[Math.floor(r() * 3)] : g.foe.hint)); }
    }
    L.step(g, DT); g.events.length = 0;
  }
  return g;
}
const run = o => Array.from({ length: 40 }, (_, i) => play(i * 17 + 3, o));

test('몸짓과 버릇을 읽을수록 오래 이긴다', () => {
  const all = { 가만히: run({}), 아무거나: run({ random: true }), 마시고쏘기: run({ drinkShoot: true }), 버릇만: run({ habit: true }), 서툼: run({ lag: 0.5, vary: 0.15, miss: 0.25 }), 보통: run({ lag: 0.4, vary: 0.1, miss: 0.12, habit: true }), 고수: run({ lag: 0.28, vary: 0.05, miss: 0.03, habit: true }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '최고연속', mid(k, g => g.best), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  for (const k of ['아무거나', '마시고쏘기']) assert.ok(mid(k, g => g.score) < mid('서툼', g => g.score), k);
  assert.ok(mid('서툼', g => g.time) > 50 && mid('서툼', g => g.score) < mid('보통', g => g.score) && mid('보통', g => g.score) < mid('고수', g => g.score) && mid('고수', g => g.time) < 900);
});
