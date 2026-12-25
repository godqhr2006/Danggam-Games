// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 시간은 초
  const CFG = {
    w: 480, h: 640, lives: 3, swap: 0.18, intro: 1.1, pick: 0.75, after: 1.0, // 컵 바꾸기, 시작 전, 고양이 하나가 고르는 시간, 결과를 보는 시간
    time: 12, timeDown: 0.17, timeMin: 8, seen: 0.8, // 들키면 줄어드는 시간
    droop: 0.38,                                     // 눈꺼풀이 내려오는 시간(아직 보고 있다)
    shut: 1.05, shutDown: 0.035, shutMin: 0.45, watch: [0.6, 1.5], fakeAt: 6, fake: 0.28, // 눈 감는 시간, 뜨고 있는 시간, 감는 척
    // 고양이마다 눈 감는 버릇이 다르다: [감는 시간, 뜨고 있는 시간] 배수
    cats: { cheese: [1, 1], sleepy: [1.35, 1.2], sharp: [0.8, 0.75] },
    points: { fool: 30, time: 5, clean: 2 }, streakMax: 10, healEvery: 5,
  };
  const KINDS = ['cheese', 'sleepy', 'sharp'];
  const setup = lv => ({
    cups: lv < 3 ? 3 : lv < 8 ? 4 : 5,
    cats: lv < 3 ? 1 : lv < 9 ? 2 : 3,
    chicks: lv < 6 || lv % 2 ? 1 : 2, // 여섯 번째부터 한 판 걸러 병아리가 둘
    time: Math.max(CFG.timeMin, CFG.time - CFG.timeDown * (lv - 1)),
    shut: Math.max(CFG.shutMin, CFG.shut - CFG.shutDown * (lv - 1)),
  });

  const between = (g, [a, b]) => a + g.rng() * (b - a);
  function deal(g) {
    const S = setup(g.lv), spots = [...Array(S.cups).keys()].sort(() => g.rng() - 0.5).slice(0, S.chicks);
    g.cups = Array.from({ length: S.cups }, (_, i) => ({ id: g.nextId++, chick: spots.includes(i) }));
    g.cats = Array.from({ length: S.cats }, (_, i) => {
      const kind = KINDS[(i + (g.lv > 4 ? Math.floor(g.rng() * 3) : 0)) % 3];
      return { kind, at: spots[i % spots.length], eye: 'open', t: 0.5 + g.rng() * 0.7 + i * 0.35, result: '' };
    });
    g.phase = 'intro'; g.t = 0; g.left = S.time; g.total = S.time; g.move = null; g.next = null; g.clean = true; g.turn = 0;
  }
  function createGame(rng = Math.random) {
    const g = { rng, time: 0, lv: 1, lives: CFG.lives, score: 0, streak: 0, best: 0, fooled: 0, seen: 0, nextId: 1, over: false, events: [] };
    deal(g);
    return g;
  }

  const sees = c => c.eye !== 'shut';
  const caught = (g, c) => g.cups[c.at].chick; // 이 고양이가 노리는 컵에 병아리가 있는지

  // 옆 컵과 자리 바꾸기. 바꾸는 동안 누르면 한 번만 기억해 둔다
  function swap(g, i, dir) {
    const j = i + dir;
    if (g.over || g.phase !== 'play' || i < 0 || i >= g.cups.length || j < 0 || j >= g.cups.length) return false;
    if (g.move) { g.next = g.next || [i, dir]; return false; }
    [g.cups[i], g.cups[j]] = [g.cups[j], g.cups[i]];
    g.move = { a: i, b: j, t: 0, had: g.cats.map(c => (c.at === i ? g.cups[j].chick : c.at === j ? g.cups[i].chick : g.cups[c.at].chick)), saw: g.cats.map(sees) };
    g.events.push({ type: 'swap', a: i, b: j });
    return true;
  }
  function settle(g) {
    const { a, b, had, saw } = g.move; g.move = null;
    let seen = false;
    g.cats.forEach((c, k) => {
      const on = c.at === a || c.at === b;
      if (saw[k] && on) { c.at = c.at === a ? b : a; if (g.cups[c.at].chick) { seen = true; g.events.push({ type: 'seen', cat: k }); } } // 보고 있으면 컵을 따라간다
      else if (on && had[k] !== caught(g, c)) g.events.push({ type: had[k] ? 'fool' : 'refind', cat: k }); // 못 봤으면 그 자리를 계속 믿는다
    });
    if (seen) { g.left = Math.max(0, g.left - CFG.seen); g.clean = false; g.seen++; }
    if (g.next) { const n = g.next; g.next = null; swap(g, ...n); }
  }
  // "골라 봐!" 고양이들이 차례로 컵을 연다
  function ring(g) {
    if (g.over || g.phase !== 'play' || g.move) return false;
    g.phase = 'pick'; g.t = 0; g.turn = 0;
    g.events.push({ type: 'ring' });
    return true;
  }

  function blink(g, c, dt) {
    if ((c.t -= dt) > 0) return;
    const [shut, watch] = CFG.cats[c.kind], S = setup(g.lv);
    if (c.eye === 'open') { c.eye = 'droop'; c.t = CFG.droop; c.fake = g.lv >= CFG.fakeAt && !c.fake && g.rng() < CFG.fake; } // 감는 척은 연달아 하지 않는다
    else if (c.eye === 'droop' && !c.fake) { c.eye = 'shut'; c.t = S.shut * shut * (0.9 + g.rng() * 0.2); }
    else { c.eye = 'open'; c.t = between(g, CFG.watch) * watch; }
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    if (g.phase === 'intro' && g.t >= CFG.intro) { g.phase = 'play'; g.t = 0; g.events.push({ type: 'start' }); }
    if (g.phase === 'play') {
      g.cats.forEach(c => blink(g, c, dt));
      if (g.move) { g.cats.forEach((c, k) => { if (sees(c)) g.move.saw[k] = true; }); if ((g.move.t += dt) >= CFG.swap) settle(g); }
      if ((g.left -= dt) <= 0) { g.left = 0; g.next = null; if (g.move) settle(g); ring(g); }
    } else if (g.phase === 'pick' && g.t >= CFG.pick) {
      g.t = 0;
      const c = g.cats[g.turn];
      if (c) { c.result = caught(g, c) ? 'found' : 'empty'; g.events.push({ type: c.result, cat: g.turn, at: c.at }); g.turn++; return; }
      const lost = g.cats.some(q => q.result === 'found');
      if (lost) { g.lives--; g.streak = 0; g.events.push({ type: 'lose' }); if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); return; } }
      else {
        g.streak++; g.best = Math.max(g.best, g.streak); g.fooled += g.cats.length;
        const points = Math.round((CFG.points.fool * g.cats.length + Math.ceil(g.left) * CFG.points.time) * (g.clean ? CFG.points.clean : 1) * (1 + Math.min(CFG.streakMax, g.streak - 1) / 10));
        g.score += points;
        g.events.push({ type: 'win', points, clean: g.clean });
        if (g.streak % CFG.healEvery === 0 && g.lives < CFG.lives) { g.lives++; g.events.push({ type: 'heal' }); }
      }
      g.phase = 'after'; g.won = !lost;
    } else if (g.phase === 'after' && g.t >= CFG.after) { if (g.won) g.lv++; deal(g); g.events.push({ type: 'deal', lv: g.lv, up: g.won }); }
  }

  const api = { CFG, KINDS, setup, createGame, deal, swap, ring, sees, caught, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
