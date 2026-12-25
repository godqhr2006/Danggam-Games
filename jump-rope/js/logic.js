// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 시간은 초, 박자는 8박이 한 바퀴
  const CFG = {
    w: 480, h: 640, lives: 3, loop: 8, swing: 0.2, back: 0.16, // 누르고 줄이 발밑에 닿기까지, 다시 올라가기까지
    clear: 0.3, perfect: 0.75,                 // 뛴 높이의 이만큼보다 높으면 통과, 완벽
    unit: 0.4, unitDown: 0.012, unitMin: 0.25, // 한 박의 길이
    win: [0.62, 0.95], winDown: 0.03, winMin: 0.19, // 다 같이 떠 있는 시간(가장 긴 것)의 범위
    wait: 2.6, waitDown: 0.07, waitMin: 1.5,   // 친구들이 기다려 주는 바퀴 수
    need: 4, rest: 1.1, fall: 1.0, maxFriends: 5, healEvery: 12,
    points: { pass: 10, perfect: 5, double: 2 }, comboMax: 20,
    // 친구마다 뛰는 박자가 정해져 있다: [언제, 얼마나 오래]
    friends: {
      rabbit: [[0, 1.4], [2, 1.4], [4, 1.4], [6, 1.4]],
      frog: [[0, 2.5], [4, 2.5]],
      squirrel: [[0, 1.35], [1.6, 1.35], [4, 1.35], [5.6, 1.35]],
      bear: [[0, 1.8], [4, 1.8]],
      turtle: [[0, 2.7]],
    },
    from: { frog: 1, rabbit: 1, bear: 2, squirrel: 3, turtle: 5 }, // 이 레벨부터 나온다
  };
  const KINDS = Object.keys(CFG.friends);
  const mod = (a, n) => ((a % n) + n) % n;

  // 0이면 땅, 1이면 가장 높이 뜬 때. len은 이번 뜀의 길이
  function hop(f, beat) {
    const u = mod(beat - f.off, CFG.loop);
    for (const [s, len] of CFG.friends[f.kind]) if (u > s && u < s + len) { const x = (u - s) / len; return { h: 4 * x * (1 - x), len }; }
    return { h: 0, len: 0 };
  }
  const allUp = (fs, beat) => fs.every(f => hop(f, beat).h > CFG.clear);
  // 한 바퀴에서 다 같이 떠 있는 구간들 [시작 박, 길이]
  function windows(fs, n = 160) {
    const up = Array.from({ length: n }, (_, i) => allUp(fs, i / n * CFG.loop)), out = [];
    if (up.every(Boolean)) return [[0, CFG.loop]];
    const s0 = up.indexOf(false);
    for (let i = 0, run = 0; i <= n; i++) { if (up[(s0 + i) % n] && i < n) run++; else if (run) { out.push([mod(s0 + i - run, n) / n * CFG.loop, run / n * CFG.loop]); run = 0; } }
    return out;
  }
  const best = fs => windows(fs).reduce((a, w) => Math.max(a, w[1]), 0);
  const unitAt = lv => Math.max(CFG.unitMin, CFG.unit - CFG.unitDown * (lv - 1));
  const winAt = lv => CFG.win.map((w, i) => Math.max(CFG.winMin + i * 0.12, w - CFG.winDown * (lv - 1)));
  const waitAt = lv => Math.max(CFG.waitMin, CFG.wait - CFG.waitDown * (lv - 1)) * unitAt(lv) * CFG.loop;

  // 다음 줄넘기 모임. 반드시 다 같이 뜨는 순간이 있게 고른다
  function lineup(prev, lv, rng) {
    const pool = KINDS.filter(k => CFG.from[k] <= lv), size = lv === 1 ? 1 : lv <= 3 ? 2 : lv <= 6 ? 3 : lv <= 10 ? 4 : CFG.maxFriends;
    const [lo, hi] = winAt(lv), unit = unitAt(lv);
    let pick = null, miss = Infinity;
    for (let k = 0; k < 160 && miss > 0; k++) {
      const fs = prev.slice().sort(() => rng() - 0.5).slice(0, size - 1);
      while (fs.length < size) {
        const kinds = pool.filter(q => fs.filter(f => f.kind === q).length < 2);
        fs.push({ kind: kinds[Math.floor(rng() * kinds.length)], off: Math.floor(rng() * CFG.loop * 2) / 2 });
      }
      const w = best(fs) * unit, off = w < lo ? (lo - w) * 5 : Math.max(0, w - hi);
      const same = fs.length > 1 && new Set(fs.map(f => f.kind)).size < 2 ? 0.05 : 0; // 되도록 다른 친구끼리
      if (off + same < miss) { miss = off + same; pick = fs; }
    }
    return pick.map(f => ({ kind: f.kind, off: f.off }));
  }

  function createGame(rng = Math.random) {
    const g = { rng, time: 0, beat: 0, lv: 1, friends: lineup([], 1, rng), passed: 0, phase: 'join', t: 0, patience: 1, rope: null, queued: false, lastPass: -9,
      score: 0, lives: CFG.lives, combo: 0, bestCombo: 0, passes: 0, perfects: 0, doubles: 0, trips: 0, over: false, events: [] };
    return g;
  }

  // 줄 돌리기. 줄이 올라가는 동안 누르면 곧바로 한 번 더 돈다(쌩쌩이)
  function swing(g) {
    if (g.over || g.phase !== 'play') return false;
    if (g.rope) { if (!g.rope.done || g.queued) return false; g.queued = true; return true; }
    g.rope = { t: 0, done: false };
    g.events.push({ type: 'swing' });
    return true;
  }
  function lose(g, why, who = []) {
    g.lives--; g.combo = 0; g.trips++; g.phase = 'fall'; g.t = 0; g.rope = null; g.queued = false;
    g.events.push({ type: 'trip', why, who });
    if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
  }
  function pass(g) {
    const hs = g.friends.map(f => hop(f, g.beat).h), who = hs.map((h, i) => (h > CFG.clear ? -1 : i)).filter(i => i >= 0);
    if (who.length) { lose(g, 'rope', who); return; }
    // 마지막으로 넘은 뒤 아무도 땅에 내려오지 않았으면 쌩쌩이
    const double = g.lastPass >= 0 && g.air, perfect = Math.min(...hs) > CFG.perfect;
    g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo); g.passes++; g.passed++; g.patience = 1; g.air = true; g.lastPass = g.beat;
    if (perfect) g.perfects++;
    if (double) g.doubles++;
    const points = Math.round((CFG.points.pass * g.friends.length + (perfect ? CFG.points.perfect * g.friends.length : 0)) * (double ? CFG.points.double : 1) * (1 + Math.min(CFG.comboMax, g.combo - 1) / 10));
    g.score += points;
    g.events.push({ type: 'pass', points, perfect, double, combo: g.combo, n: g.friends.length });
    if (g.combo % CFG.healEvery === 0 && g.lives < CFG.lives) { g.lives++; g.events.push({ type: 'heal' }); }
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt; g.beat += dt / unitAt(g.lv);
    if (g.phase === 'join' && g.t >= CFG.rest) { g.phase = 'play'; g.t = 0; g.patience = 1; }
    if (g.phase === 'fall' && g.t >= CFG.fall) { g.phase = 'play'; g.t = 0; g.patience = 1; g.lastPass = -9; }
    if (g.air && !g.friends.every(f => hop(f, g.beat).h > 0)) g.air = false;
    if (g.phase !== 'play') return;
    if (g.rope) {
      g.rope.t += dt;
      if (!g.rope.done && g.rope.t >= CFG.swing) { g.rope.done = true; pass(g); if (g.phase !== 'play') return; }
      if (g.rope && g.rope.t >= CFG.swing + CFG.back) {
        g.rope = null;
        if (g.passed >= CFG.need && !g.queued) {
          g.lv++; g.passed = 0; g.phase = 'join'; g.t = 0; g.air = false; g.lastPass = -9;
          const old = g.friends; g.friends = lineup(old, g.lv, g.rng);
          g.events.push({ type: 'join', lv: g.lv });
          return;
        }
        if (g.queued) { g.queued = false; swing(g); }
      }
    } else if ((g.patience -= dt / waitAt(g.lv)) <= 0) lose(g, 'bored');
  }

  const api = { CFG, KINDS, hop, allUp, windows, best, unitAt, winAt, waitAt, lineup, createGame, swing, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
