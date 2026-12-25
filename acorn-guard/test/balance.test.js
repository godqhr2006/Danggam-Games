// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
// 자리마다 지금 길이 얼마나 오래 사거리에 드는지
const seen = new Map();
const cover = (g, i, far) => { const k = g.path.pts.join() + i + '|' + far; if (!seen.has(k)) seen.set(k, look(g, i, far)); return seen.get(k); };
const look = (g, i, far) => { const [x, y] = L.slotXY(i); let n = 0; for (let s = 0; s < g.path.len; s += 20) { const [a, b] = L.at(g.path, s); if (Math.hypot(a - x, b - y) < far) n++; } return n; };

// every: 손이 움직이는 간격, keep: 남겨 두는 도토리, merge: 합칠지, place: 좋은 자리로 옮길지
function play(seed, { every, keep, merge, place }, secs = 480) {
  const g = L.createGame(seeded(seed)); let next = 0;
  while (!g.over && g.time < secs) {
    if (every && g.time >= next) {
      next = g.time + every;
      let done = false;
      if (merge) for (let a = 0; a < 15 && !done; a++) for (let b = a + 1; b < 15 && !done; b++) { const p = g.slots[a], q = g.slots[b]; if (p && q && p.kind === q.kind && p.tier === q.tier && p.tier < 5) { L.move(g, a, b); done = true; } }
      if (!done && g.acorns - L.price(g) >= keep) done = L.call(g) >= 0;
      if (!done && place) { // 센 친구를 길이 많이 보이는 자리로
        let gain = 3, pick = null;
        for (let a = 0; a < 15; a++) for (let b = 0; b < 15; b++) { const p = g.slots[a], q = g.slots[b]; if (!p || a === b) continue; const v = (i, f) => (f ? cover(g, i, L.reach(f)) * f.tier : 0), d = v(b, p) + v(a, q) - v(a, p) - v(b, q); if (d > gain) { gain = d; pick = [a, b]; } }
        if (pick) L.move(g, ...pick);
      }
    }
    L.step(g, 1 / 20);
    g.events.length = 0;
  }
  return g;
}
const run = o => Array.from({ length: 8 }, (_, i) => play(i * 17 + 3, o));

test('잘 부르고 합치고 옮길수록 오래 지킨다', () => {
  const all = { 가만히: run({}), 안합치기: run({ every: 1, keep: 1 }), 서툼: run({ every: 2.5, keep: 9, merge: true }), 보통: run({ every: 1.4, keep: 7, merge: true }), 고수: run({ every: 0.8, keep: 10, merge: true, place: true }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '물결', mid(k, g => g.wave), '초', Math.round(mid(k, g => g.time)), '쫓음', mid(k, g => g.chased), '부름', mid(k, g => g.called), '최고', mid(k, g => g.bestTier), '도토리', mid(k, g => g.acorns), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  assert.ok(mid('안합치기', g => g.score) < mid('보통', g => g.score), '합치지 않으면 손해');
  assert.ok(mid('서툼', g => g.time) > 90 && mid('서툼', g => g.score) < mid('고수', g => g.score) && mid('보통', g => g.time) < 480);
});
