// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 자리(p)는 0이 벨트 처음, 1이 벨트 끝. 시간은 초
  const CFG = {
    w: 480, h: 640, lives: 3,
    space: 0.27,                       // 벨트 위 택배 사이 간격
    show: 1.9, showFirst: 2.4, clear: 1.0, swap: 0.75, // 새 규칙을 보여 주는 시간, 레벨 끝 여운, 문이 자리를 바꾸는 시간
    peek: 0.5,                         // 보자기가 벗겨지는 자리
    help: 5, helpEvery: 15, helpGap: 0.17, // 유령들이 도와주는 개수, 연속 몇 번마다, 처리 간격
    fast: 0.35, points: { ok: 10, fast: 5, both: 10, clean: 50 }, multMax: 8,
    // n: 묶음마다 택배 수, sets: 묶음 수(묶음마다 규칙이 바뀐다), run: 벨트를 지나는 시간, gap: 나오는 간격
    // mix: 두 문이 서로 다른 것을 볼 확률, not: '아닌 것' 문, none: 돌려보낼 택배, both: 아무 문이나, swap: 문 자리 바꾸기, veil: 보자기
    levels: [
      { n: 6,  sets: 2, run: 6.0, gap: 1.5 },
      { n: 8,  sets: 2, run: 5.4, gap: 1.25, mix: 0.5 },
      { n: 9,  sets: 2, run: 5.0, gap: 1.15, mix: 1, both: 0.12 },
      { n: 9,  sets: 3, run: 4.8, gap: 1.1, mix: 0.6, swap: 1, both: 0.1 },
      { n: 9,  sets: 3, run: 4.7, gap: 1.1, mix: 0.5, not: 0.6 },
      { n: 10, sets: 3, run: 4.7, gap: 1.12, mix: 0.7, none: 0.25 },
      { n: 10, sets: 3, run: 4.5, gap: 1.05, mix: 0.7, none: 0.12, veil: 0.35, swap: 0.4 },
      { n: 11, sets: 3, run: 4.3, gap: 1.0, mix: 0.8, not: 0.35, none: 0.18, veil: 0.2, swap: 0.5, both: 0.08 },
    ],
  };
  const KEYS = ['color', 'shape', 'mark'], SIDES = ['left', 'right', 'down'];

  function levelAt(lv) {
    const n = CFG.levels.length, k = lv - n, last = CFG.levels[n - 1];
    if (k <= 0) return CFG.levels[lv - 1];
    return Object.assign({}, last, { n: Math.min(16, last.n + Math.floor(k / 2)), run: Math.max(1.6, last.run * Math.pow(0.91, k)), gap: Math.max(0.36, last.gap * Math.pow(0.89, k)), not: Math.min(0.6, last.not + 0.03 * k), swap: Math.min(0.9, last.swap + 0.05 * k) });
  }
  const int = (g, n) => Math.floor(g.rng() * n);
  const fits = (p, r) => (p[r.key] === r.v) !== !!r.not;

  function createGame(rng = Math.random) {
    const g = {
      rng, time: 0, t: 0, phase: 'show', lv: 1, set: 0, left: 0, wait: 0, belt: [], doors: [], swapAt: -1, turned: 0,
      helpers: 0, helpT: 0, spark: 0, slips: 0, nextId: 1, first: true,
      score: 0, combo: 0, bestCombo: 0, sent: 0, lives: CFG.lives, over: false, events: [],
    };
    g.events.push({ type: 'level', lv: 1 });
    open(g);
    return g;
  }

  // 문 두 개의 규칙. 앞 묶음과 똑같은 규칙은 다시 나오지 않는다
  function open(g) {
    const lv = levelAt(g.lv), look = () => g.doors.map(d => JSON.stringify(d)).sort().join(), old = look();
    for (let i = 0; i < 50; i++) {
      const a = { key: KEYS[int(g, 3)], v: int(g, 3), not: false }, b = { key: a.key, v: 0, not: false };
      if (g.rng() < (lv.mix || 0)) while (b.key === a.key) b.key = KEYS[int(g, 3)];
      b.v = b.key === a.key ? (a.v + 1 + int(g, 2)) % 3 : int(g, 3);
      if (a.key !== b.key && g.rng() < (lv.not || 0)) (g.rng() < 0.5 ? a : b).not = true;
      g.doors = [a, b];
      if (look() !== old) break;
    }
    Object.assign(g, { phase: 'show', t: 0, left: lv.n, wait: 0, belt: [], swapAt: g.rng() < (lv.swap || 0) ? Math.floor(lv.n * (0.35 + g.rng() * 0.3)) : -1 });
    g.events.push({ type: 'rule', doors: g.doors });
  }

  // want: 'left' | 'right' | 'down'(어느 문도 아님) | 'both'
  function make(g, want) {
    let p;
    for (let i = 0; i < 400; i++) {
      p = { color: int(g, 3), shape: int(g, 3), mark: int(g, 3) };
      const l = fits(p, g.doors[0]), r = fits(p, g.doors[1]);
      if ((want === 'both' && l && r) || (want === 'down' && !l && !r) || (want === 'left' && l && !r) || (want === 'right' && r && !l)) break;
    }
    return p;
  }
  function spawn(g, dt) {
    const lv = levelAt(g.lv);
    if (g.left <= 0 || (g.wait -= dt) > 0) return;
    const last = g.belt[g.belt.length - 1];
    if (last && last.p < CFG.space) return;
    let r = g.rng(), want = null;
    if ((r -= lv.none || 0) < 0) want = 'down';
    else if ((r -= lv.both || 0) < 0 && g.doors[0].key !== g.doors[1].key) want = 'both';
    if (!want) { // 같은 쪽만 줄줄이 나오지 않게
      want = g.rng() < 0.5 ? 'left' : 'right';
      if (g.same >= 3 && want === g.prev) want = want === 'left' ? 'right' : 'left';
      g.same = want === g.prev ? g.same + 1 : 1; g.prev = want;
    }
    g.belt.push(Object.assign(make(g, want), { id: g.nextId++, p: 0, veil: g.rng() < (lv.veil || 0), front: 0 }));
    g.left--;
    g.wait = lv.gap * (0.8 + g.rng() * 0.4);
    g.events.push({ type: 'spawn' });
  }

  // 이 택배를 보내도 되는 쪽들
  function answers(g, p) {
    const a = [];
    if (fits(p, g.doors[0])) a.push('left');
    if (fits(p, g.doors[1])) a.push('right');
    return a.length ? a : ['down'];
  }
  const mult = g => Math.min(CFG.multMax, 1 + Math.floor(g.combo / 5));

  function lose(g, type, p, side) {
    g.lives--; g.slips++; g.combo = 0; g.spark = 0;
    g.events.push({ type, p, side, right: answers(g, p), lives: g.lives });
    if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
  }
  // 맨 앞 택배를 side로 보낸다
  function send(g, side, helper) {
    if (g.over || g.phase !== 'play' || g.turned > 0 || !g.belt.length || !SIDES.includes(side) || (g.helpers > 0 && !helper)) return false;
    const p = g.belt[0], ok = answers(g, p);
    if (p.p < 0.06) return false; // 아직 벨트에 다 올라오지 않았다
    g.belt.shift();
    p.veil = false;
    if (!ok.includes(side)) { lose(g, 'wrong', p, side); return true; }
    const fast = !helper && p.front < CFG.fast;
    g.combo++; g.sent++; g.bestCombo = Math.max(g.bestCombo, g.combo);
    const points = (CFG.points.ok + (fast ? CFG.points.fast : 0) + (ok.length > 1 ? CFG.points.both : 0)) * mult(g);
    g.score += points;
    g.events.push({ type: 'send', p, side, points, combo: g.combo, fast, both: ok.length > 1, helper: !!helper });
    if (!helper && ++g.spark >= CFG.helpEvery) { g.spark = 0; g.helpers = CFG.help; g.helpT = 0.5; g.events.push({ type: 'help' }); }
    return true;
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    const lv = levelAt(g.lv);
    if (g.phase === 'show') { if (g.t >= (g.first ? CFG.showFirst : CFG.show)) { g.phase = 'play'; g.t = 0; g.first = false; } return; }
    if (g.phase === 'clear') {
      if (g.t < CFG.clear) return;
      g.lv++; g.set = 0;
      g.events.push({ type: 'level', lv: g.lv });
      open(g);
      return;
    }
    if (g.turned > 0) { g.turned = Math.max(0, g.turned - dt); return; } // 문이 자리를 바꾸는 동안은 벨트도 멈춘다
    if (g.swapAt >= 0 && g.left <= g.swapAt && !g.helpers) {
      g.swapAt = -1; g.turned = CFG.swap; g.doors.reverse();
      g.events.push({ type: 'swap' });
      return;
    }
    spawn(g, dt);
    if (g.helpers > 0) { // 유령들이 대신 보내 준다
      if ((g.helpT -= dt) <= 0) {
        if (g.belt.length && g.belt[0].p >= 0.06) { send(g, answers(g, g.belt[0])[0], true); g.helpers--; g.helpT = CFG.helpGap; } else if (!g.belt.length && !g.left) g.helpers = 0;
        if (!g.helpers) g.events.push({ type: 'bye' });
      }
      g.belt.forEach((p, i) => { p.p += dt * 1.6 / lv.run; if (i && p.p > g.belt[i - 1].p - CFG.space) p.p = Math.max(p.p - dt * 1.6 / lv.run, g.belt[i - 1].p - CFG.space); p.p = Math.min(p.p, 0.96); });
    } else {
      g.belt.forEach((p, i) => { p.p += dt / lv.run; if (!i) p.front += dt; if (p.veil && p.p > CFG.peek) { p.veil = false; g.events.push({ type: 'peek', p }); } });
      if (g.belt.length && g.belt[0].p >= 1) { const p = g.belt.shift(); lose(g, 'drop', p); if (g.over) return; }
    }
    if (!g.left && !g.belt.length) {
      g.helpers = 0;
      if (++g.set < lv.sets) { open(g); return; }
      const clean = !g.slips, points = clean ? CFG.points.clean * g.lv : 0;
      g.score += points;
      if (clean && g.lives < CFG.lives) g.lives++;
      g.slips = 0; g.phase = 'clear'; g.t = 0;
      g.events.push({ type: 'clear', clean, points });
    }
  }

  const api = { CFG, KEYS, levelAt, createGame, step, send, answers, fits, mult };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
