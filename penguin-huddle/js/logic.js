// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 시간은 초, 온기는 0~1
  const CFG = {
    w: 480, h: 640, cx: 240, cy: 330, gap: 76, ring: 2, // 벌집 모양 자리 19개
    lives: 5,                              // 한꺼번에 이만큼 얼면 끝
    cool: 0.105, coolUp: 0.013, coolMax: 0.28, warm: 0.12, calm: 0.4, // 바람맞이에서 식는 빠르기, 안쪽에서 데워지는 빠르기, 바람을 이만큼보다 덜 맞으면 데워진다
    baby: 1.5, babyMax: 6,                 // 아기는 빨리 식는다
    thaw: 5, thawTo: 0.5,                  // 얼음은 아늑한 자리에서 이만큼 있으면 녹는다
    night: 24, dawn: 2.6, turn: [6.5, 9], turnDown: 0.35, turnMin: 3.2, warn: 1.3, // 한 밤의 길이, 바람이 바뀌는 간격, 미리 알려 주는 시간
    gustAt: 3, gust: 1.7, gustT: 2.2, gustP: 0.4,    // 세 번째 밤부터 눈보라
    swap: 0.22, cold: 0.38, points: { sec: 1, save: 20, night: 20, clean: 2 }, comboMax: 15,
  };
  const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const CELLS = [];
  for (let r = -CFG.ring; r <= CFG.ring; r++) for (let q = -CFG.ring; q <= CFG.ring; q++) if (Math.abs(q + r) <= CFG.ring) CELLS.push([q, r]);
  const XY = CELLS.map(([q, r]) => [CFG.cx + (q + r / 2) * CFG.gap, CFG.cy + r * CFG.gap * 0.86]);
  const NEAR = CELLS.map(([q, r]) => DIRS.map(([a, b]) => CELLS.findIndex(c => c[0] === q + a && c[1] === r + b)));
  const ANG = DIRS.map(([a, b]) => Math.atan2(b * 0.86, a + b / 2));

  // 바람을 얼마나 맞는지 0~1. 바람이 불어오는 쪽 이웃이 막아 준다
  const WIND = new Map();
  function exposure(i, from) {
    const key = i + '|' + from.toFixed(3); if (WIND.has(key)) return WIND.get(key);
    let open = 0, all = 0;
    NEAR[i].forEach((n, d) => { const c = Math.cos(ANG[d] - from); if (c > 0.2) { all += c; if (n < 0) open += c; } });
    if (WIND.size > 5000) WIND.clear();
    WIND.set(key, open / all); return open / all;
  }
  const cozy = (i, from) => exposure(i, from) < CFG.calm;
  const coolAt = night => Math.min(CFG.coolMax, CFG.cool + CFG.coolUp * (night - 1));
  const turnAt = (g) => Math.max(CFG.turnMin, CFG.turn[0] + g.rng() * (CFG.turn[1] - CFG.turn[0]) - CFG.turnDown * (g.night - 1));

  function createGame(rng = Math.random) {
    const g = { rng, time: 0, night: 1, t: 0, phase: 'night', wind: Math.floor(rng() * 6) * Math.PI / 3, next: null, turnT: 0, gust: 0, score: 0, frac: 0, combo: 0, best: 0, saves: 0, froze: 0, clean: true, over: false, events: [], nextId: 1 };
    g.birds = CELLS.map(() => ({ id: g.nextId++, warm: 0.75 + rng() * 0.25, baby: false, ice: false, thaw: 0, move: 9, from: -1 }));
    g.turnT = turnAt(g);
    return g;
  }
  const iced = g => g.birds.filter(b => b.ice).length;

  // 두 펭귄의 자리 바꾸기. 꽁꽁 언 펭귄도 밀어 옮길 수 있다
  function swap(g, a, b) {
    if (g.over || a === b || !g.birds[a] || !g.birds[b] || g.birds[a].move < CFG.swap || g.birds[b].move < CFG.swap) return false;
    const A = g.birds[a], B = g.birds[b];
    g.birds[a] = B; g.birds[b] = A; A.move = B.move = 0; A.from = a; B.from = b;
    g.events.push({ type: 'swap', a, b });
    if (g.phase === 'night') for (const [p, was, now] of [[A, a, b], [B, b, a]]) if (!p.ice && p.warm < CFG.cold && !cozy(was, g.wind) && cozy(now, g.wind)) {
      g.combo++; g.best = Math.max(g.best, g.combo); g.saves++;
      const points = Math.round(CFG.points.save * (p.baby ? 2 : 1) * (1 + Math.min(CFG.comboMax, g.combo - 1) / 5)); g.score += points;
      g.events.push({ type: 'save', at: now, points, combo: g.combo, close: p.warm < 0.15 });
    }
    return true;
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    g.birds.forEach(b => { b.move += dt; });
    if (g.phase === 'dawn') { // 해가 뜨면 모두 녹고 쉰다
      g.birds.forEach(b => { b.warm = Math.min(1, b.warm + dt * 0.45); });
      if (g.t >= CFG.dawn) { g.night++; g.t = 0; g.phase = 'night'; g.clean = true; g.wind = Math.floor(g.rng() * 12) * Math.PI / 6; g.next = null; g.turnT = turnAt(g); g.events.push({ type: 'night', night: g.night }); }
      return;
    }
    // 바람: 방향이 바뀌기 전에 미리 알려 준다
    if ((g.turnT -= dt) <= CFG.warn && g.next === null) { const s = g.night < 3 ? 1 + Math.floor(g.rng() * 2) : 1 + Math.floor(g.rng() * 5); g.next = g.wind + s * Math.PI / 3 * (g.rng() < 0.5 ? -1 : 1); g.events.push({ type: 'warn', to: g.next }); }
    if (g.turnT <= 0) { g.wind = g.next; g.next = null; g.turnT = turnAt(g); g.gust = g.night >= CFG.gustAt && g.rng() < CFG.gustP ? CFG.gustT : 0; g.events.push({ type: 'turn', gust: g.gust > 0 }); }
    g.gust = Math.max(0, g.gust - dt);

    const cool = coolAt(g.night) * (g.gust > 0 ? CFG.gust : 1);
    g.birds.forEach((b, i) => {
      const e = exposure(i, g.wind);
      if (b.ice) { b.thaw = Math.max(0, b.thaw + (e < CFG.calm ? dt : -dt * 0.5)); if (b.thaw >= CFG.thaw) { b.ice = false; b.warm = CFG.thawTo; b.thaw = 0; g.events.push({ type: 'thaw', at: i }); } return; }
      if (e < CFG.calm) b.warm = Math.min(1, b.warm + CFG.warm * (1 - e / CFG.calm * 0.7) * dt);
      else b.warm -= cool * e * (b.baby ? CFG.baby : 1) * dt;
      if (b.warm <= 0) { b.warm = 0; b.ice = true; b.thaw = 0; g.combo = 0; g.froze++; g.clean = false; g.events.push({ type: 'freeze', at: i, left: CFG.lives - iced(g) }); }
    });
    if (iced(g) >= CFG.lives) { g.over = true; g.events.push({ type: 'over' }); return; }
    if (g.t >= CFG.night) {
      const ok = g.birds.length - iced(g), points = CFG.points.night * ok * (g.clean ? CFG.points.clean : 1) + 50 * (g.night - 1);
      g.score += points; g.phase = 'dawn'; g.t = 0; g.gust = 0;
      g.birds.forEach(b => { if (b.ice) { b.ice = false; b.warm = 0.3; b.thaw = 0; } });
      const adults = g.birds.filter(b => !b.baby), born = adults.length > g.birds.length - CFG.babyMax ? adults[Math.floor(g.rng() * adults.length)] : null; if (born) born.baby = true;
      g.events.push({ type: 'dawn', points, clean: g.clean, born: born ? g.birds.indexOf(born) : -1 });
    }
  }

  const api = { CFG, CELLS, XY, NEAR, exposure, cozy, coolAt, createGame, iced, swap, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
