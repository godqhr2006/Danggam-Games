// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 줄 위치는 -1(우리가 빠짐)~1(상대가 빠짐), 시간은 초
  const CFG = {
    w: 480, h: 640, lives: 3, intro: 1.4, end: 1.5,
    pull: 0.2, tired: 0.35,            // 당기는 힘, 지쳤을 때 남는 비율
    drain: 0.24, rest: 0.55, pant: 0.3, // 1초에 빠지는 힘, 쉬면 차는 힘, 바닥나면 이만큼 찰 때까지 헉헉
    force: 0.165, forceUp: 0.018, forceMax: 0.5, // 상대가 버티는 힘
    heave: 0.85, slack: 0.4,          // 영차 때 끌려가는 빠르기, 놓고 있으면 끌려가는 비율(영차 때)
    early: 0.14, late: 0.15, windowDown: 0.007, windowMin: 0.09, // 영차 순간 앞뒤로 놓아야 하는 틈
    perfect: 0.07, fall: 1.5, fallPull: 1.6, // 넘어져 있는 시간, 그동안 당기는 배수
    fakeAt: 3, fake: 0.12, fakeUp: 0.03, fakeMax: 0.35,
    points: { trip: 50, perfect: 40, win: 150, clean: 2 }, comboMax: 10, healEvery: 3,
  };
  // [버티는 시간], 숨 들이쉬기, 영차 시간, 지친 시간, 힘
  const TEAMS = {
    raccoon: { name: '너구리 팀', n: 3, hold: [1.0, 1.9], breath: 0.62, heave: 0.55, rest: 0.8, f: 1 },
    mole: { name: '두더지 팀', n: 3, hold: [0.5, 1.1], breath: 0.42, heave: 0.35, rest: 0.45, f: 0.9 },  // 짧고 잦다
    badger: { name: '오소리 팀', n: 2, hold: [1.2, 2.6], breath: 0.8, heave: 0.8, rest: 1.0, f: 1.12 },  // 느리고 세다
    weasel: { name: '족제비 팀', n: 3, hold: [0.4, 2.2], breath: 0.48, heave: 0.45, rest: 0.6, f: 0.95 }, // 언제 당길지 모른다
    bear: { name: '대장 곰', n: 1, hold: [0.8, 1.8], breath: 0.6, heave: 0.75, rest: 0.6, f: 1.25 },
  };
  const ORDER = ['raccoon', 'mole', 'badger', 'weasel'];
  const speedAt = lv => Math.max(0.62, 1 - (lv - 1) * 0.022); // 숨과 쉬는 시간이 짧아지는 비율
  const winAt = lv => { const d = CFG.windowDown * (lv - 1); return [Math.max(CFG.windowMin, CFG.early - d), Math.max(CFG.windowMin, CFG.late - d)]; };
  const forceAt = lv => Math.min(CFG.forceMax, CFG.force + CFG.forceUp * (lv - 1));
  const fakeAt = lv => (lv < CFG.fakeAt ? 0 : Math.min(CFG.fakeMax, CFG.fake + CFG.fakeUp * (lv - CFG.fakeAt)));

  function holdTime(g) { const [a, b] = TEAMS[g.kind].hold; return (a + g.rng() * (b - a)) * Math.sqrt(speedAt(g.lv)); }
  function meet(g, again) {
    if (!again) g.kind = g.lv % 5 === 0 ? 'bear' : g.lv < 5 ? ORDER[g.lv - 1] : ORDER[Math.floor(g.rng() * 4)];
    g.phase = 'intro'; g.t = 0; g.rope = 0; g.power = 1; g.pant = false; g.foe = 'hold'; g.ft = holdTime(g) + 0.4; g.offAt = -9; g.judged = true; g.clean = true;
  }
  function createGame(rng = Math.random) {
    const g = { rng, time: 0, lv: 1, lives: CFG.lives, score: 0, combo: 0, best: 0, trips: 0, beaten: 0, held: false, over: false, events: [] };
    meet(g);
    return g;
  }

  // 누르고 있으면 당기고, 떼면 놓는다
  function hold(g, on) {
    if (g.over || g.held === on) return;
    g.held = on;
    if (on || g.phase !== 'play') return;
    g.offAt = g.time;
    if (g.foe === 'heave' && !g.judged && g.time - g.heaveAt <= winAt(g.lv)[1]) trip(g, g.time - g.heaveAt);
  }
  function trip(g, off) {
    g.judged = true; g.foe = 'fall'; g.ft = CFG.fall; g.trips++; g.combo++; g.best = Math.max(g.best, g.combo);
    const perfect = Math.abs(off) <= CFG.perfect, points = Math.round((CFG.points.trip + (perfect ? CFG.points.perfect : 0)) * (1 + Math.min(CFG.comboMax, g.combo - 1) / 5));
    g.score += points; g.power = Math.min(1, g.power + 0.35); g.pant = false;
    g.events.push({ type: 'trip', perfect, points, combo: g.combo });
  }
  function foeNext(g) {
    const T = TEAMS[g.kind], v = speedAt(g.lv);
    if (g.foe === 'hold') { g.foe = 'breath'; g.ft = T.breath * v; g.fake = g.rng() < fakeAt(g.lv); g.events.push({ type: 'breath' }); }
    else if (g.foe === 'breath' && g.fake) { g.foe = 'hold'; g.ft = holdTime(g) * 0.6; g.events.push({ type: 'fake' }); }
    else if (g.foe === 'breath') {
      g.foe = 'heave'; g.ft = T.heave; g.heaveAt = g.time; g.judged = false; g.events.push({ type: 'heave' });
      if (!g.held && g.time - g.offAt <= winAt(g.lv)[0]) trip(g, g.offAt - g.time); // 조금 먼저 놓아도 된다
    } else if (g.foe === 'heave') { g.foe = 'rest'; g.ft = T.rest * v; g.judged = true; }
    else { if (g.foe === 'fall') g.events.push({ type: 'up' }); g.foe = 'hold'; g.ft = holdTime(g); }
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    if (g.phase === 'intro' && g.t >= CFG.intro) { g.phase = 'play'; g.t = 0; g.events.push({ type: 'go' }); }
    else if (g.phase === 'play') {
      if ((g.ft -= dt) <= 0) foeNext(g);
      // 우리 힘
      const working = g.held && !g.pant;
      g.power = Math.max(0, Math.min(1, g.power + (working ? -CFG.drain * (g.foe === 'fall' ? 0.5 : 1) : CFG.rest) * dt));
      if (g.power <= 0 && !g.pant) { g.pant = true; g.events.push({ type: 'pant' }); }
      if (g.pant && g.power >= CFG.pant) g.pant = false;
      const mine = g.held ? CFG.pull * (g.pant ? CFG.tired : 1) * (g.foe === 'fall' ? CFG.fallPull : 1) : 0;
      // 상대 힘
      const f = forceAt(g.lv) * TEAMS[g.kind].f, big = CFG.heave * Math.sqrt(TEAMS[g.kind].f);
      const his = g.foe === 'heave' ? big * (g.held ? 1 : CFG.slack) : g.foe === 'fall' ? 0 : g.foe === 'rest' ? f * 0.25 : g.foe === 'breath' ? f * 0.5 : f;
      if (g.foe === 'heave' && !g.judged && g.time - g.heaveAt > winAt(g.lv)[1]) { g.judged = true; g.combo = 0; g.clean = false; g.events.push({ type: 'dragged', held: g.held }); }
      g.rope += (mine - his) * dt;
      if (g.rope >= 1) {
        g.rope = 1; g.phase = 'win'; g.t = 0; g.beaten++;
        const points = CFG.points.win * g.lv * (g.clean ? CFG.points.clean : 1); g.score += points;
        g.events.push({ type: 'win', points, clean: g.clean });
        if (g.beaten % CFG.healEvery === 0 && g.lives < CFG.lives) { g.lives++; g.events.push({ type: 'heal' }); }
      } else if (g.rope <= -1) {
        g.rope = -1; g.phase = 'lose'; g.t = 0; g.lives--; g.combo = 0; g.events.push({ type: 'lose' });
        if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
      }
    } else if ((g.phase === 'win' || g.phase === 'lose') && g.t >= CFG.end) { const won = g.phase === 'win'; if (won) g.lv++; meet(g, !won); g.events.push({ type: 'meet', lv: g.lv, up: won, kind: g.kind }); }
  }

  const api = { CFG, TEAMS, speedAt, winAt, forceAt, fakeAt, meet, createGame, hold, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
