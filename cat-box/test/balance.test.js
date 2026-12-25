const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

const DIRS = Object.keys(L.DIRS);
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- 봇: 막 하면 금방 끝나고, 생각하면 훨씬 오래 간다 ---------- */
function play(bot, seed) {
  const g = L.createGame(seeded(seed * 991)), rng = seeded(seed * 77 + 5);
  while (!g.over && g.turns < 5000) { L.tilt(g, bot(g, rng)); g.events.length = 0; }
  return g;
}
const mad = (g, rng) => DIRS[Math.floor(rng() * 4)];
function greedy(g, rng) {
  let best = null, top = -1;
  for (const dir of DIRS) {
    const c = L.clone(g, seeded(1 + Math.floor(rng() * 1e6)));
    if (!L.tilt(c, dir)) continue;
    const s = c.freed - g.freed + rng() * 0.1;
    if (s > top) { top = s; best = dir; }
  }
  return best;
}
const median = a => a.sort((x, y) => x - y)[a.length >> 1];

test('밸런스: 막 밀면 금방 끝나고, 한 수 앞을 보면 2배 넘게 버틴다', () => {
  const a = [], b = [];
  for (let s = 1; s <= 40; s++) { a.push(play(mad, s).turns); b.push(play(greedy, s).turns); }
  const m = median(a), n = median(b);
  assert.ok(m >= 25 && m <= 80, '막 밀기 ' + m);
  assert.ok(n >= m * 2, `한 수 앞 ${n} / 막 밀기 ${m}`);
});

test('아무리 잘해도 언젠가는 끝난다', () => {
  for (let s = 1; s <= 20; s++) assert.ok(play(greedy, s).over);
});
