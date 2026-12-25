// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const DT = 1 / 60;

// err: 영차 순간을 맞히는 손의 흔들림, miss: 숨을 못 보고 지나치는 비율, low: 힘이 이만큼 남으면 쉰다
function play(seed, { err, miss = 0, low = 0.25, always, tap }, secs = 900) {
  const r = seeded(seed), g = L.createGame(seeded(seed + 777)), gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r());
  let off = Infinity, back = 0, resting = false;
  while (!g.over && g.time < secs) {
    if (always) L.hold(g, true);
    else if (tap) L.hold(g, g.time % tap < tap * 0.6);
    else if (err !== undefined) {
      for (const e of g.events) {
        if (e.type === 'breath') off = r() < miss ? Infinity : g.time + g.ft + 0.02 + gauss() * err; // 버릇을 익혀 순간을 맞춘다
        if (e.type === 'trip') { back = g.time + 0.12; off = Infinity; }
        if (e.type === 'dragged') { back = g.time + 0.3; off = Infinity; }
        if (e.type === 'fake') { back = Math.max(back, g.time + 0.25); off = Infinity; }
      }
      if (g.time >= off) { L.hold(g, false); back = Infinity; if (g.time > off + 0.6) { off = Infinity; back = g.time; } }
      else if (g.time >= back) {
        if (g.power < low && g.foe !== 'fall') resting = true; if (g.power > 0.75 || g.foe === 'fall' || g.foe === 'breath') resting = false;
        L.hold(g, !resting);
      }
    }
    g.events.length = 0; L.step(g, DT);
  }
  return g;
}
const run = o => Array.from({ length: 30 }, (_, i) => play(i * 17 + 3, o));

test('순간을 잘 맞힐수록 오래 이긴다', () => {
  const all = { 가만히: run({}), 계속당기기: run({ always: true }), 톡톡: run({ tap: 0.8 }), 서툼: run({ err: 0.19, miss: 0.25, low: 0.1 }), 보통: run({ err: 0.12, miss: 0.12 }), 고수: run({ err: 0.06, miss: 0.03 }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '넘어뜨림', mid(k, g => g.trips), '최고연속', mid(k, g => g.best), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  for (const k of ['계속당기기', '톡톡']) assert.ok(mid(k, g => g.score) < mid('서툼', g => g.score), k);
  assert.ok(mid('서툼', g => g.time) > 50 && mid('서툼', g => g.score) < mid('보통', g => g.score) && mid('보통', g => g.score) < mid('고수', g => g.score) && mid('고수', g => g.time) < 900);
});
