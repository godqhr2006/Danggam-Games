// 봇으로 난이도를 재는 검사. SHOW=1이면 수치를 보여 준다
const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');
const { CFG } = L;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
const DT = 1 / 60;

// lag: 눈이 감긴 것을 보고 손이 나가는 시간, vary: 흔들림, think: 다음 수까지 쉬는 시간, slip: 헷갈려 아무 쪽으로 가는 비율
function play(seed, { lag, vary = 0.05, think = 0.3, slip = 0, spam, bell }, secs = 600) {
  const r = seeded(seed), g = L.createGame(seeded(seed + 999)); let busy = 0, lagNow = lag, shutAt = [];
  const danger = () => g.cats.filter(c => L.caught(g, c)).length;
  while (!g.over && g.time < secs) {
    if (g.phase !== 'play') shutAt = [];
    else if (spam) { if (g.time > busy) { busy = g.time + spam; L.swap(g, Math.floor(r() * g.cups.length), r() < 0.5 ? 1 : -1); } if (bell && !danger() && g.t > 2) L.ring(g); }
    else if (lag !== undefined && !g.move) {
      g.cats.forEach((c, i) => { if (L.sees(c)) shutAt[i] = 0; else if (!shutAt[i]) { shutAt[i] = g.time; lagNow = lag + (r() - 0.5) * 2 * vary; } });
      if (!danger() && g.time > busy + think) L.ring(g);
      else if (g.time > busy) {
        const known = g.cats.map((c, i) => shutAt[i] && g.time - shutAt[i] > lagNow); // 감긴 줄 아는 고양이
        let best = 0, pick = null;
        g.cups.forEach((cup, i) => { if (cup.chick) for (const d of [-1, 1]) { const j = i + d; if (j < 0 || j >= g.cups.length || g.cups[j].chick) continue;
          let v = 0; g.cats.forEach((c, k) => { if (known[k]) { if (c.at === i) v += 2; if (c.at === j) v -= 2; } else if (c.at === i) v -= 0.7; }); // 뜬 눈이 보고 있으면 시간을 잃는다
          if (v > best) { best = v; pick = [i, d]; } } });
        if (pick) { if (r() < slip) pick[1] *= -1; L.swap(g, ...pick); busy = g.time + think; }
      }
    }
    L.step(g, DT); g.events.length = 0;
  }
  return g;
}
const run = o => Array.from({ length: 30 }, (_, i) => play(i * 17 + 3, o));

test('눈치가 빠를수록 오래 속이고, 막 섞으면 금방 끝난다', () => {
  const all = { 가만히: run({}), 막섞기: run({ spam: 0.25 }), 섞다종: run({ spam: 0.25, bell: true }), 서툼: run({ lag: 0.42, vary: 0.12, think: 0.5, slip: 0.12 }), 보통: run({ lag: 0.3, vary: 0.09, think: 0.35, slip: 0.05 }), 고수: run({ lag: 0.17, vary: 0.05, think: 0.2, slip: 0.01 }) };
  const mid = (k, f) => median(all[k].map(f));
  if (process.env.SHOW) for (const k in all) console.log(k, '점수', mid(k, g => g.score), '레벨', mid(k, g => g.lv), '초', Math.round(mid(k, g => g.time)), '들킴', mid(k, g => g.seen), '끝남', all[k].filter(g => g.over).length);
  assert.equal(mid('가만히', g => g.score), 0);
  assert.ok(mid('막섞기', g => g.score) < mid('서툼', g => g.score) * 0.7);
  assert.ok(mid('서툼', g => g.time) > 50 && mid('서툼', g => g.score) < mid('보통', g => g.score) && mid('보통', g => g.score) < mid('고수', g => g.score));
});
