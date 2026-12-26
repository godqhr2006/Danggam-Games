// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 거리 단위는 가상 픽셀, 시간은 초
  const CFG = {
    w: 480, h: 640, cx: 240, cy: 372, rx: 200, ry: 214, // 친구들이 나타나는 타원
    lives: 3, reach: 66,                       // 곰에게 이만큼 다가오면 깨운다
    speed: 15, speedUp: 1.3, speedMax: 31,     // 다가오는 빠르기
    quota: 9, quotaUp: 3, quotaMax: 60,        // 레벨마다 오는 친구 수
    gap: 2.6, gapDown: 0.2, gapMin: 0.62, hurry: 0.7, // 나타나는 간격, 아무도 없으면 이만큼만 기다린다
    pack: 0.42, packGap: 0.3,                  // 두 번째 레벨부터 친구와 나란히 올 확률
    crowd: 10, crowdUp: 0.5, crowdMax: 15,      // 한꺼번에 있을 수 있는 수
    rest: 2.2, space: 54,                      // 레벨 사이 쉬는 시간, 서로 떨어지는 거리
    yawn: 0.38, yawnR: 122,                     // 하품이 번지기까지 걸리는 시간과 거리
    push: 7, wake: 80,                         // 표시가 지워질 때, 곰이 깰 때 밀려나는 거리
    lock: 0.3, same: 0.4,                      // 헛손질 뒤 쉬는 시간, 이미 있는 표시와 같게 나올 확률
    points: { hit: 10, sleep: 20, level: 100 }, comboMax: 20,
  };
  const MARKS = ['h', 'v', 'V', 'A', 'Z', 'O'];
  const markCount = lv => lv < 2 ? 2 : lv < 4 ? 4 : lv < 6 ? 5 : 6;
  // from: 처음 나오는 레벨, n: 표시 수, start: 1이면 가장자리에서 시작
  const KINDS = {
    bunny: { from: 1, speed: 1, n: [1, 2], weight: 5 },
    chick: { from: 2, speed: 1.6, n: [1, 1], weight: 2 },
    raccoon: { from: 3, speed: 0.72, n: [3, 4], weight: 2 },
    mole: { from: 5, speed: 0.75, n: [1, 2], weight: 1.6, start: 0.7, rise: 1.3 },
    owl: { from: 7, speed: 0.85, n: [2, 3], weight: 1.8, show: 1.9, hide: 1.1 },
    boss: { speed: 0.35, n: [7, 7], start: 0.86, call: 5.5 },
  };
  const isBoss = lv => lv % 4 === 0;
  const quotaAt = lv => Math.min(CFG.quotaMax, CFG.quota + CFG.quotaUp * (lv - 1));
  const speedAt = lv => Math.min(CFG.speedMax, CFG.speed + CFG.speedUp * (lv - 1));
  const gapAt = lv => Math.max(CFG.gapMin, CFG.gap - CFG.gapDown * (lv - 1));
  const crowdAt = lv => Math.min(CFG.crowdMax, CFG.crowd + CFG.crowdUp * (lv - 1));

  /* ---------- 그린 선 알아보기 ---------- */
  const N = 32;
  function resample(pts) {
    let len = 0; const at = [0];
    for (let i = 1; i < pts.length; i++) at.push(len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const out = [];
    for (let k = 0, i = 1; k < N; k++) {
      const d = len * k / (N - 1); while (i < pts.length - 1 && at[i] < d) i++;
      const u = Math.max(0, Math.min(1, (d - at[i - 1]) / (at[i] - at[i - 1] || 1)));
      out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]);
    }
    return out;
  }
  const box = pts => { const x = pts.map(p => p[0]), y = pts.map(p => p[1]), a = Math.min(...x), b = Math.min(...y); return [a, b, Math.max(...x) - a, Math.max(...y) - b]; };
  // 크기와 비율은 맞추되 방향은 그대로 둔다. ㅡ와 ㅣ, V와 ∧는 방향만 다르다
  function fit(pts) { const p = resample(pts), [x, y, w, h] = box(p), m = Math.max(w, h) * 0.3; return p.map(q => [(q[0] - x - w / 2) / Math.max(w, m), (q[1] - y - h / 2) / Math.max(h, m)]); }
  const TEMPLATES = [];
  const add = (mark, pts) => TEMPLATES.push([mark, fit(pts)], [mark, fit(pts.slice().reverse())]);
  for (const x of [0.32, 0.5, 0.68]) for (const [a, b] of [[0, 0], [0.4, 0], [0, 0.4]]) { add('V', [[0, a], [x, 1], [1, b]]); add('A', [[0, 1 - a], [x, 0], [1, 1 - b]]); }
  for (const s of [0, 0.2]) add('Z', [[0, 0], [1, s], [0, 1 - s], [1, 1]]);
  for (let k = 0; k < 12; k++) for (const turn of [0.88, 1, 1.12]) add('O', Array.from({ length: 40 }, (_, i) => { const a = k / 12 * Math.PI * 2 + i / 39 * Math.PI * 2 * turn; return [Math.cos(a), Math.sin(a)]; }));

  function recognize(pts) {
    if (!pts || pts.length < 2) return null;
    const p = resample(pts), [, , w, h] = box(p), size = Math.hypot(w, h); if (size < 34) return null;
    const a = p[0], b = p[N - 1], dx = b[0] - a[0], dy = b[1] - a[1], chord = Math.hypot(dx, dy);
    if (chord > size * 0.8) { // 거의 곧은 선: 휜 정도가 작아야 한다
      const bend = Math.max(...p.map(q => Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / chord));
      if (bend < chord * 0.17) { const t = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI; return t < 38 ? 'h' : t > 52 ? 'v' : null; }
    }
    const q = fit(pts); let best = null, d = 0.2;
    for (const [mark, t] of TEMPLATES) { let s = 0; for (let i = 0; i < N; i++) s += Math.hypot(q[i][0] - t[i][0], q[i][1] - t[i][1]); if ((s /= N) < d) { d = s; best = mark; } }
    return best;
  }

  /* ---------- 한 판 ---------- */
  function createGame(rng = Math.random) {
    return { rng, time: 0, level: 1, phase: 'play', t: 0, left: quotaAt(1), wait: 0.6, side: null, friends: [], lives: CFG.lives, score: 0, combo: 0, best: 0, slept: 0, chain: 0, lock: 0, over: false, events: [], nextId: 1 };
  }
  const awake = g => g.friends.filter(f => f.yawn < 0);
  const dist = f => Math.hypot(f.x - CFG.cx, f.y - CFG.cy);

  function spawn(g, kind, near) {
    const K = KINDS[kind], r = g.rng, set = MARKS.slice(0, markCount(g.level)), n = K.n[0] + Math.floor(r() * (K.n[1] - K.n[0] + 1)) + (kind === 'boss' ? Math.min(3, g.level / 4 - 1) : 0);
    const marks = [], fronts = awake(g).map(f => f.marks[0]);
    for (let i = 0; i < n; i++) {
      let m = !i && fronts.length && r() < CFG.same ? fronts[Math.floor(r() * fronts.length)] : set[Math.floor(r() * set.length)];
      if (i && m === marks[i - 1]) m = set[(set.indexOf(m) + 1 + Math.floor(r() * (set.length - 1))) % set.length];
      marks.push(m);
    }
    let a = 0, far = -1; // 다른 친구와 가장 덜 겹치는 쪽
    for (let k = 0; k < 5; k++) { const q = near === undefined ? r() * Math.PI * 2 : near + (r() - 0.5) * 0.9, x = CFG.cx + Math.cos(q) * CFG.rx, y = CFG.cy + Math.sin(q) * CFG.ry, d = Math.min(999, ...g.friends.map(f => Math.hypot(f.x - x, f.y - y))); if (d > far) { far = d; a = q; } }
    const s = K.start || 1, f = { id: g.nextId++, kind, marks, total: n, x: CFG.cx + Math.cos(a) * CFG.rx * s, y: CFG.cy + Math.sin(a) * CFG.ry * s, age: 0, rise: K.rise || 0, yawn: -1, depth: 0, call: K.call || 0, back: 0 };
    g.friends.push(f); g.events.push({ type: 'spawn', kind, x: f.x, y: f.y }); return f;
  }
  const pick = g => { const list = Object.keys(KINDS).filter(k => KINDS[k].from <= g.level); let v = g.rng() * list.reduce((s, k) => s + KINDS[k].weight, 0); return list.find(k => (v -= KINDS[k].weight) < 0) || 'bunny'; };
  // 부엉이는 가끔 날개로 표시를 가린다. 가려도 맞는 모양을 그리면 통한다
  const hidden = f => { const K = KINDS[f.kind]; return !!K.show && f.age % (K.show + K.hide) > K.show; };

  function erase(g, f, depth) {
    const mark = f.marks.shift(); f.back = CFG.push;
    if (f.marks.length) { g.events.push({ type: 'erase', id: f.id, kind: f.kind, x: f.x, y: f.y, mark, depth }); return; }
    f.yawn = CFG.yawn; f.depth = depth; g.slept++; g.chain = Math.max(g.chain, depth);
    const points = CFG.points.sleep * (depth + 1) ** 2 * (f.kind === 'boss' ? 10 : 1); g.score += points;
    g.events.push({ type: 'sleep', id: f.id, kind: f.kind, x: f.x, y: f.y, mark, depth, points });
  }

  // 모양 하나를 그린다. 맨 앞 표시가 같은 친구 모두에게 통한다
  function cast(g, mark) {
    if (g.over || g.lock > 0 || !MARKS.includes(mark)) return -1;
    const hit = awake(g).filter(f => f.rise <= 0 && f.marks[0] === mark), n = hit.length;
    if (!n) { if (awake(g).length) { g.combo = 0; g.lock = CFG.lock; } g.events.push({ type: 'miss', mark }); return 0; }
    g.combo++; g.best = Math.max(g.best, g.combo);
    const points = Math.round(CFG.points.hit * n * n * (1 + Math.min(CFG.comboMax, g.combo - 1) / 10)); g.score += points;
    g.events.push({ type: 'cast', mark, n, points, combo: g.combo, x: hit.reduce((s, f) => s + f.x, 0) / n, y: hit.reduce((s, f) => s + f.y, 0) / n });
    hit.forEach(f => erase(g, f, 0));
    return n;
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt; g.lock = Math.max(0, g.lock - dt);
    if (g.phase === 'rest') { if (g.t >= CFG.rest) { g.phase = 'play'; g.t = 0; g.level++; g.left = quotaAt(g.level); g.wait = 0.4; g.events.push({ type: 'level', level: g.level, boss: isBoss(g.level) }); } return; }

    // 나타나기
    const up = awake(g).length; g.wait -= dt; if (!up) g.wait = Math.min(g.wait, CFG.hurry);
    if (g.left > 0 && g.wait <= 0 && up < crowdAt(g.level)) { 
      g.left--; spawn(g, isBoss(g.level) && g.left === Math.floor(quotaAt(g.level) / 2) ? 'boss' : pick(g), g.side === null ? undefined : g.side);
      const f = g.friends[g.friends.length - 1], pack = g.level > 1 && g.rng() < CFG.pack; g.side = pack ? Math.atan2((f.y - CFG.cy) / CFG.ry, (f.x - CFG.cx) / CFG.rx) : null;
      g.wait = pack ? CFG.packGap : gapAt(g.level) * (0.8 + g.rng() * 0.5) * (1 + CFG.pack * 0.6);
    }

    // 하품: 잠드는 친구 옆에 있으면 표시가 하나 지워진다
    for (const f of g.friends.filter(q => q.yawn >= 0)) if ((f.yawn -= dt) < 0) {
      f.gone = true; const near = awake(g).filter(q => q !== f && !q.gone && q.rise <= 0 && Math.hypot(q.x - f.x, q.y - f.y) < CFG.yawnR);
      g.events.push({ type: 'yawn', kind: f.kind, x: f.x, y: f.y, n: near.length, depth: f.depth }); near.forEach(q => erase(g, q, f.depth + 1));
    }
    g.friends = g.friends.filter(f => !f.gone);

    // 다가오기
    const v = speedAt(g.level);
    for (const f of g.friends) {
      f.age += dt; if (f.yawn >= 0) continue; if (f.rise > 0) { f.rise -= dt; continue; }
      const d = dist(f) || 1, K = KINDS[f.kind], back = Math.min(f.back, 60 * dt); f.back -= back;
      const go = v * K.speed * dt - (d < 205 ? back : 0); f.x -= (f.x - CFG.cx) / d * go; f.y -= (f.y - CFG.cy) / d * go;
      if (K.call && (f.call -= dt) <= 0) { f.call = K.call; if (up < crowdAt(g.level)) { const a = Math.atan2(f.y - CFG.cy, f.x - CFG.cx); spawn(g, 'chick', a + 0.7); spawn(g, 'chick', a - 0.7); g.events.push({ type: 'call', x: f.x, y: f.y }); } }
    }
    // 겹치면 옆으로 비켜선다
    for (let i = 0; i < g.friends.length; i++) for (let j = i + 1; j < g.friends.length; j++) {
      const a = g.friends[i], b = g.friends[j], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; if (d >= CFG.space) continue;
      const A = Math.atan2(a.y - CFG.cy, a.x - CFG.cx), B = Math.atan2(b.y - CFG.cy, b.x - CFG.cx), s = Math.sin(A - B) >= 0 ? 1 : -1, k = (CFG.space - d) * 2.5 * dt;
      a.x -= Math.sin(A) * k * s; a.y += Math.cos(A) * k * s; b.x += Math.sin(B) * k * s; b.y -= Math.cos(B) * k * s;
    }

    // 곰에게 닿으면 시끄러워서 뒤척인다
    const loud = g.friends.find(f => f.yawn < 0 && f.rise <= 0 && dist(f) < CFG.reach);
    if (loud) {
      g.lives--; g.combo = 0; g.friends = g.friends.filter(f => f !== loud);
      g.friends.forEach(f => { if (f.yawn >= 0) return; const d = dist(f), to = Math.max(d, Math.min(205, d + CFG.wake)); f.x = CFG.cx + (f.x - CFG.cx) / d * to; f.y = CFG.cy + (f.y - CFG.cy) / d * to; });
      g.events.push({ type: 'wake', kind: loud.kind, x: loud.x, y: loud.y, lives: g.lives });
      if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); return; }
    }
    if (!g.left && !g.friends.length) { const points = CFG.points.level * g.level, heal = isBoss(g.level) && g.lives < CFG.lives; if (heal) g.lives++; g.score += points; g.phase = 'rest'; g.t = 0; g.events.push({ type: 'clear', points, heal }); }
  }

  const api = { CFG, MARKS, KINDS, markCount, isBoss, quotaAt, speedAt, gapAt, recognize, createGame, awake, dist, spawn, hidden, cast, step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
