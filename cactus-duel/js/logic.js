// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 시간은 초
  const CFG = {
    w: 480, h: 640, lives: 3, full: 3, guardMax: 2, // 물은 세 칸까지, 우산은 두 번까지만 이어서
    beat: 1.35, beatDown: 0.045, beatMin: 0.72, hurry: 0.985, // 한 박. 같은 상대와 오래 끌수록 조금씩 빨라진다
    show: 0.42, intro: 1.6, win: 1.5,               // 결과를 보여 주는 시간, 등장, 승리
    tell: 0.42, tellUp: 0.014, tellMax: 0.62,       // 몸짓이 나오는 때(한 박에서의 비율)
    fake: 0, fakeUp: 0.025, fakeMax: 0.3, fakeAt: 4, // 거짓 몸짓
    hp: 2, readAfter: 2, read: 6, points: { hit: 50, big: 120, block: 20, clash: 15, win: 100, clean: 2 }, comboMax: 10, healEvery: 3,
  };
  // 상대마다 버릇이 있다. 물이 0, 1~2, 3일 때 [마시기, 막기, 쏘기] 비율
  const FOES = {
    greedy: { name: '욕심쟁이', p: [[9, 1, 0], [8, 1, 1], [0, 1, 9]] },   // 세 칸까지 꾹 모은다
    hasty: { name: '성급이', p: [[9, 1, 0], [1, 1, 8], [0, 1, 9]] },      // 물만 생기면 쏜다
    shy: { name: '겁쟁이', p: [[4, 6, 0], [3, 5, 2], [0, 3, 7]] },        // 툭하면 막는다
    mimic: { name: '따라쟁이', p: [[7, 3, 0], [4, 3, 3], [0, 2, 8]] },    // 내가 방금 한 것을 따라 한다
    boss: { name: '왕선인장', p: [[7, 3, 0], [4, 3, 4], [0, 2, 8]] },
  };
  const ORDER = ['greedy', 'hasty', 'shy', 'mimic'];
  const ACTS = ['drink', 'guard', 'shoot'];

  const beatAt = (lv, n = 0) => Math.max(CFG.beatMin * 0.9, Math.max(CFG.beatMin, CFG.beat - CFG.beatDown * (lv - 1)) * Math.pow(CFG.hurry, n));
  const tellAt = lv => Math.min(CFG.tellMax, CFG.tell + CFG.tellUp * (lv - 1));
  const fakeAt = lv => (lv < CFG.fakeAt ? 0 : Math.min(CFG.fakeMax, CFG.fake + CFG.fakeUp * (lv - CFG.fakeAt + 1)));

  const side = hp => ({ hp, max: hp, water: 0, guards: 0, act: '', last: '', size: 0, rush: 0 });
  function canDo(s, act) { return act === 'drink' ? s.water < CFG.full : act === 'guard' ? s.guards < CFG.guardMax : act === 'shoot' ? s.water > 0 : false; }

  function weigh(g) {
    const f = g.foe, w = FOES[f.kind].p[f.water === 0 ? 0 : f.water < CFG.full ? 1 : 2].map((v, i) => (canDo(f, ACTS[i]) ? v : 0));
    if (f.kind === 'mimic' && g.me.last && canDo(f, g.me.last)) w[ACTS.indexOf(g.me.last)] += 14;
    // 물이 생기자마자 쏘기만 되풀이하면 읽힌다: 쏠 차례에는 막고, 마실 차례에는 쏜다
    if (g.me.rush >= CFG.readAfter) { const k = g.me.water ? 1 : 2; if (canDo(f, ACTS[k])) w[k] += CFG.read * (g.me.rush - CFG.readAfter + 1); }
    if (w.every(v => !v)) w[f.water ? 2 : 0] = 1;
    return w;
  }
  function roll(g) {
    const w = weigh(g); let r = g.rng() * (w[0] + w[1] + w[2]);
    const act = ACTS[w.findIndex(v => (r -= v) < 0)] || 'drink';
    g.foe.plan = act; g.foe.hint = act;
    if (g.rng() < fakeAt(g.lv)) { const other = ACTS.filter(a => a !== act && canDo(g.foe, a)); if (other.length) g.foe.hint = other[Math.floor(g.rng() * other.length)]; }
  }
  function meet(g) {
    const boss = g.lv % 5 === 0;
    g.foe = side(boss ? CFG.hp + 2 : CFG.hp + (g.lv > 6 ? 1 : 0));
    g.foe.kind = boss ? 'boss' : g.lv < 4 ? ORDER[g.lv - 1] : ORDER[Math.floor(g.rng() * 4)];
    g.me.water = 0; g.me.guards = 0; g.me.act = g.me.last = ''; g.phase = 'intro'; g.t = 0; g.beats = 0; g.clean = true; g.told = false;
    roll(g);
  }
  function createGame(rng = Math.random) {
    const g = { rng, time: 0, lv: 1, me: side(CFG.lives), score: 0, combo: 0, best: 0, beaten: 0, over: false, events: [] };
    meet(g);
    return g;
  }
  // 이번 박에 할 행동 고르기. 박이 끝나기 전까지는 바꿀 수 있다
  function choose(g, act) {
    if (g.over || g.phase !== 'beat' || !canDo(g.me, act)) return false;
    if (g.me.act !== act) { g.me.act = act; g.events.push({ type: 'choose', act }); }
    return true;
  }

  function spend(s, act) {
    s.size = 0;
    if (act === 'drink') s.water++;
    if (act === 'shoot') { s.size = s.water >= CFG.full ? 2 : 1; s.water -= s.size === 2 ? CFG.full : 1; } // 가득 찼으면 대포로 나간다
    s.guards = act === 'guard' ? s.guards + 1 : 0;
  }
  // a가 쏜 물이 b에게 닿는지: 맞쏘면 부딪쳐 사라지고, 우산은 대포를 못 막는다
  const lands = (a, b) => a.size > 0 && !b.size && !(b.did === 'guard' && a.size === 1);

  function clash(g) {
    const m = g.me, f = g.foe, P = CFG.points;
    if (m.water) m.rush = m.act === 'shoot' && m.water < CFG.full ? m.rush + 1 : 0;
    m.did = m.act; f.did = f.plan; spend(m, m.did); spend(f, f.did);
    const hit = lands(m, f), hurt = lands(f, m);
    let points = 0, kind = '';
    if (hit) { f.hp--; f.water = 0; kind = m.size === 2 ? 'big' : 'hit'; points = P[kind]; }
    else if (hurt) { m.hp--; m.water = 0; kind = 'hurt'; g.clean = false; }
    else if (m.size && f.size) { kind = 'clash'; points = P.clash; }
    else if (f.size && m.did === 'guard') { kind = 'block'; points = P.block; }
    else if (m.size) kind = 'blocked';
    if (hurt) g.combo = 0; else if (points) { g.combo++; g.best = Math.max(g.best, g.combo); points = Math.round(points * (1 + Math.min(CFG.comboMax, g.combo - 1) / 10)); g.score += points; }
    m.last = m.did; g.beats++; g.phase = 'show'; g.t = 0;
    g.events.push({ type: 'beat', me: m.did, foe: f.did, mySize: m.size, foeSize: f.size, kind, points, combo: g.combo });
    if (m.hp <= 0) { g.over = true; g.events.push({ type: 'over' }); }
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    if (g.phase === 'intro' && g.t >= CFG.intro) { g.phase = 'beat'; g.t = 0; g.events.push({ type: 'go' }); }
    else if (g.phase === 'beat') {
      const T = beatAt(g.lv, g.beats);
      if (!g.told && g.t >= T * tellAt(g.lv)) { g.told = true; g.events.push({ type: 'tell', act: g.foe.hint }); }
      if (g.t >= T) clash(g);
    } else if (g.phase === 'show' && g.t >= CFG.show) {
      g.t = 0; g.me.act = ''; g.told = false;
      if (g.foe.hp > 0) { g.phase = 'beat'; roll(g); return; }
      const points = CFG.points.win * g.lv * (g.clean ? CFG.points.clean : 1);
      g.score += points; g.beaten++; g.phase = 'win';
      g.events.push({ type: 'win', points, clean: g.clean });
      if (g.beaten % CFG.healEvery === 0 && g.me.hp < CFG.lives) { g.me.hp++; g.events.push({ type: 'heal' }); }
    } else if (g.phase === 'win' && g.t >= CFG.win) { g.lv++; meet(g); g.events.push({ type: 'meet', lv: g.lv, kind: g.foe.kind }); }
  }

  const api = { CFG, FOES, ACTS, beatAt, tellAt, fakeAt, canDo, weigh, roll, meet, createGame, choose, clash, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
