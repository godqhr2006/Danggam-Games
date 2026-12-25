// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

// 이 칸으로 가면 못 가는 칸이 생기는지 (사람이 눈으로 보는 정도)
function bad(s, c) {
  L.push(s, c);
  const b = s.b, open = q => b.need[q] > s.seen[q], seen = new Set(), todo = [L.at(s)];
  while (todo.length) { const q = todo.pop(); L.near(b, q).concat(b.hole[q] === undefined ? [] : [b.hole[q]]).forEach(n => { if (open(n) && !seen.has(n)) { seen.add(n); todo.push(n); } }); }
  let lost = 0, ends = 0;
  b.need.forEach((n, q) => { if (open(q)) { if (!seen.has(q)) lost++; else if (b.hole[q] === undefined && b.need[q] === 1 && L.near(b, q).filter(m => open(m) || m === L.at(s)).length < 2) ends++; } });
  L.pop(s);
  return lost > 0 || ends > 1;
}
// pace: 한 칸 긋는 시간, look: 처음에 살펴보는 시간, eye: 막다른 길을 알아챌 확률, undo: 막혔을 때 되돌리는 데 드는 시간
function play(seed, { pace, look, eye, undo }, secs = 600) {
  const g = L.createGame(seeded(seed)), rnd = seeded(seed + 7);
  let at = 0, walk = null, tried = 0;
  while (!g.over && g.time < secs) {
    if (g.phase === 'play' && g.walk !== walk) { walk = g.walk; at = g.time + look; tried = 0; }
    if (g.phase === 'play' && g.time >= at && pace) {
      at = g.time + pace * (0.7 + rnd() * 0.6);
      const s = g.walk;
      if (g.hint) { const h = L.guide(g); if (h.back) L.rewind(g, h.c); else L.step(g, h.c); at += 0.25; } else {
        const m = L.moves(s), good = m.filter(c => rnd() > eye || !bad(s, c)), to = good.length ? good : m;
        if (!m.length || (!good.length && rnd() < eye)) { tried++; const n = 2 + Math.floor(rnd() * Math.min(s.path.length, 2 + tried * 3)); L.rewind(g, s.path[Math.max(0, s.path.length - 1 - n)]); at = g.time + undo; } else {
          const deg = q => L.near(s.b, q).filter(n => s.b.need[n] > s.seen[n]).length;
          let c = to[Math.floor(rnd() * to.length)]; if (rnd() < eye) c = to.reduce((a, q) => (deg(q) < deg(a) ? q : a), c);
          L.step(g, c);
        }
      }
    }
    L.tick(g, 1 / 30);
    g.events.length = 0;
  }
  return g;
}
const run = o => Array.from({ length: 16 }, (_, i) => play(i * 17 + 3, o));

test('길을 잘 볼수록 오래가고, 가만히 있으면 끝난다', () => {
  const all = {
    가만히: run({ pace: 0 }), 나비만: run({ pace: 0.4, look: 15.1, eye: 0, undo: 1 }),
    서툼: run({ pace: 0.5, look: 2, eye: 0.35, undo: 1.3 }), 보통: run({ pace: 0.33, look: 1.6, eye: 0.7, undo: 1 }), 고수: run({ pace: 0.2, look: 1.2, eye: 0.95, undo: 0.6 }),
  };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '정원', mid(k, g => g.gardens), '별', mid(k, g => g.stars), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  assert.ok(mid('나비만', g => g.score) < mid('서툼', g => g.score));
  assert.ok(mid('서툼', g => g.score) * 1.4 < mid('보통', g => g.score) && mid('보통', g => g.score) * 1.4 < mid('고수', g => g.score));
  assert.ok(mid('서툼', g => g.time) > 90 && mid('보통', g => g.time) > 140 && mid('고수', g => g.time) < 600);
});
