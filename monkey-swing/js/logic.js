// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 길이는 480 × 640 화면 기준, 시간은 초, 각도는 라디안(오른쪽 위가 +)
  const CFG = {
    w: 480, h: 640, tick: 1 / 120,
    river: 572,
    swingG: 1200, flyG: 840,           // 매달렸을 때, 날 때의 중력
    amp: 1.18, pump: 2.6,              // 늘 이만큼 흔들리도록 조금씩 힘을 보탠다
    boost: 1.34,                       // 놓을 때 튀어 나가는 힘
    grab: 25, gripFrom: 60, tip: 16,   // 덩굴을 잡는 거리, 덩굴 위쪽은 못 잡음, 끝에서 봐주는 길이
    regrab: 0.35, slide: 90,           // 방금 놓은 덩굴을 다시 잡기까지, 덩굴 끝으로 미끄러지는 속도
    perfect: [0.62, 0.98],             // 이 각도에서 놓으면 공중제비
    lives: 3, splash: 1.15,
    tail: { gap: 25, max: 12, from: 60, r: 24 },
    bee: { r: 25, range: 46, speed: 2.1 },
    croc: { period: 2.5, warn: 1.35, up: 1.65, w: 46, high: 150 },
    hippo: { w: 46, bounce: 680, x: 95 },
    points: { grab: 20, combo: 10, banana: 10, baby: 30, home: 50 },
    comboMax: 10,
    // 집에 도착할 때마다 레벨이 오른다. 5 다음은 levelAt이 계속 만든다
    // vines: 집까지 덩굴 수, gap: 덩굴 사이, win: 놓아도 되는 시간(최소), tear: 덩굴이 끊어지기까지 흔들리는 수, pace: 전체 빠르기
    levels: [
      { vines: 8,  pace: 0.95, gap: [235, 275], win: 0.24, len: [175, 205] },
      { vines: 11, pace: 1,    gap: [240, 290], win: 0.2,  len: [160, 220], tear: 9, croc: 0.3 },
      { vines: 13, pace: 1.03, gap: [245, 300], win: 0.18, len: [150, 225], tear: 8, croc: 0.35, move: 0.35 },
      { vines: 14, pace: 1.06, gap: [250, 305], win: 0.16, len: [140, 230], tear: 7, croc: 0.35, move: 0.25, bee: 0.3 },
      { vines: 15, pace: 1.1,  gap: [255, 315], win: 0.14, len: [130, 235], tear: 6, croc: 0.4, move: 0.35, bee: 0.35 },
    ],
  };

  function levelAt(lv) {
    const n = CFG.levels.length, last = CFG.levels[n - 1], k = lv - n;
    if (k <= 0) return CFG.levels[lv - 1];
    return Object.assign({}, last, {
      vines: Math.min(20, last.vines + k), pace: Math.min(1.45, last.pace + 0.03 * k), gap: [last.gap[0] + Math.min(20, 4 * k), last.gap[1] + Math.min(30, 6 * k)],
      win: Math.max(0.09, last.win - 0.008 * k), tear: Math.max(3, last.tear - Math.floor(k / 2)),
      croc: Math.min(0.7, last.croc + 0.05 * k), move: Math.min(0.65, last.move + 0.05 * k), bee: Math.min(0.65, last.bee + 0.04 * k),
    });
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const between = (g, a, b) => a + g.rng() * (b - a);

  const anchorX = (v, time) => v.x + (v.move ? Math.sin(time * v.move.f + v.move.p) * v.move.w : 0);
  const beeY = (b, time) => b.y + Math.sin(time * CFG.bee.speed + b.p) * CFG.bee.range;
  // 악어: 0~1이면 물 밖으로 나온 정도
  function crocUp(c, time) {
    const C = CFG.croc, t = (time + c.p) % C.period;
    if (t < C.warn) return 0;
    return t < C.up ? (t - C.warn) / (C.up - C.warn) : Math.max(0, 1 - (t - C.up) / (C.period - C.up) * 1.4);
  }

  /* ---------- 길 만들기: 사람이 놓을 수 있는 틈이 있는 자리에만 덩굴을 건다 ---------- */
  // 덩굴 v에서 보통으로 흔들리다 각도 a에서 놓았을 때의 출발
  function launchFrom(v, a, x = v.x) {
    const w = Math.sqrt(Math.max(0, 2 * CFG.swingG / v.len * (Math.cos(a) - Math.cos(CFG.amp)))), s = w * v.len * CFG.boost;
    return { x: x + Math.sin(a) * v.len, y: v.y + Math.cos(a) * v.len, vx: Math.cos(a) * s, vy: -Math.sin(a) * s, w };
  }
  const nearRope = (v, ax, x, y) => { // 가만히 늘어진 덩굴
    const reach = clamp(y - v.y, CFG.gripFrom, v.len + CFG.tip);
    return Math.hypot(x - ax, y - v.y - reach) < CFG.grab;
  };
  function flight(p, v, ax) { // 날아가서 v를 잡으면 지나간 길, 못 잡으면 null
    const path = [], dt = 1 / 60;
    let { x, y, vx, vy } = p;
    for (let i = 0; i < 120; i++) {
      vy += CFG.flyG * dt; x += vx * dt; y += vy * dt;
      path.push([x, y]);
      if (nearRope(v, ax, x, y)) return path;
      if (y > CFG.river || x > ax + 60) return null;
    }
    return null;
  }
  // 덩굴 a에서 b로 건너갈 수 있는 놓는 순간들. dx: 덩굴이 움직여 생기는 차이
  function windowOf(a, b, dx = 0) {
    const ok = [];
    let secs = 0;
    for (let t = -0.1; t < CFG.amp - 0.02; t += 0.04) {
      const p = launchFrom(a, t), path = flight(p, b, b.x + dx);
      if (path) { ok.push({ a: t, path }); secs += 0.04 / p.w; }
    }
    return { ok, secs };
  }

  function addVine(g) {
    const from = g.vines[g.vines.length - 1], lv = levelAt(g.madeLv), home = g.madeIn + 1 >= lv.vines;
    let v = null, win = null;
    for (let i = 0; i < 40; i++) {
      const ease = Math.min(1, i / 30), len = between(g, ...lv.len);
      v = { id: g.nextId++, x: from.x + between(g, ...lv.gap) - ease * 60, y: between(g, 52, 128), len, home, tear: home ? 0 : lv.tear || 0, move: null };
      if (!home && lv.move && !from.move && g.rng() < lv.move && i < 15) v.move = { w: between(g, 20, 38), f: between(g, 1.3, 1.9), p: g.rng() * 6.28 };
      // 움직이는 덩굴은 어디에 있든 건너갈 수 있어야 한다
      const w = v.move ? v.move.w : from.move ? from.move.w : 0, tries = (w ? [-w, 0, w] : [0]).map(dx => windowOf(from, v, dx));
      win = tries.reduce((p, q) => (q.secs < p.secs ? q : p));
      if (win.secs >= lv.win && win.ok.some(o => o.a > CFG.perfect[0] && o.a < CFG.perfect[1])) break;
    }
    g.vines.push(v);
    g.madeIn++;

    // 날아갈 길 위에 바나나와 아기를 놓는다. 언제 놓느냐에 따라 먹는 게 달라진다
    const mid = (from.x + v.x) / 2 + 30, path = win.ok.length ? win.ok[Math.floor(win.ok.length * between(g, 0.2, 0.85))].path : null;
    if (path && path.length > 8) {
      const spot = path[Math.floor(path.length * between(g, 0.45, 0.6))];
      if (g.rng() < 0.74) g.items.push({ kind: 'baby', x: spot[0], y: spot[1], look: Math.floor(g.rng() * 4) });
      if (g.rng() < 0.45) for (const k of [0.2, 0.34, 0.76]) { const [x, y] = path[Math.floor(path.length * k)]; g.items.push({ kind: 'banana', x, y }); }
    }
    let bee = null;
    if (lv.bee && g.rng() < lv.bee) {
      const b = { x: mid + between(g, -20, 20), y: between(g, 130, 380), p: g.rng() * 6.28, hit: false };
      // 벌이 어디 있든 피해 갈 길이 남아야 한다
      const clear = win.ok.filter(o => o.path.every(([x, y]) => Math.abs(x - b.x) > CFG.bee.r + 14 || Math.abs(y - b.y) > CFG.bee.range + CFG.bee.r + 14));
      if (clear.reduce((s, o) => s + 0.04 / launchFrom(from, o.a).w, 0) >= lv.win * 0.6) { g.bees.push(b); bee = b; }
    }
    // 악어는 덩굴 바로 밑에서 기다린다. 줄이 길수록 닿기 쉽다
    if (lv.croc && !home && g.rng() < lv.croc) g.crocs.push({ x: v.x + between(g, -30, 30), p: g.rng() * 2 });
    if (!bee && g.rng() < 0.25) g.hippos.push({ x: mid + between(g, -15, 35), dip: 0 });

    if (home) { g.madeLv++; g.madeIn = 0; }
  }

  function createGame(rng = Math.random) {
    const first = { id: 1, x: 120, y: 90, len: 190, home: false, tear: 0, move: null };
    const g = {
      rng, time: 0, rest: 0, vines: [first], nextId: 2, madeLv: 1, madeIn: 0, items: [], bees: [], crocs: [], hippos: [],
      m: { x: 0, y: 0, vx: 0, vy: 0 }, tail: [], phase: 'swing', vine: first, a: -CFG.amp, w: 0, len: 190, turns: 0, air: 0, perfect: false, left: null,
      score: 0, combo: 0, bestCombo: 0, lv: 1, inLv: 0, grabbed: 0, saved: 0, best: 0, lives: CFG.lives, over: false, events: [],
    };
    place(g);
    fillAhead(g);
    return g;
  }

  function fillAhead(g) { while (g.vines[g.vines.length - 1].x < g.m.x + 1500) addVine(g); }

  function place(g) {
    const v = g.vine, ax = anchorX(v, g.time), m = g.m;
    m.x = ax + Math.sin(g.a) * g.len;
    m.y = v.y + Math.cos(g.a) * g.len;
  }

  /* ---------- 놓기와 잡기 ---------- */
  function release(g) {
    if (g.over || g.phase !== 'swing') return false;
    const s = g.w * g.len * CFG.boost, m = g.m;
    g.perfect = g.w > 0 && g.a >= CFG.perfect[0] && g.a <= CFG.perfect[1];
    m.vx = Math.cos(g.a) * s; m.vy = -Math.sin(g.a) * s;
    g.phase = 'fly'; g.air = 0; g.left = g.vine;
    if (g.perfect) { g.combo = Math.min(CFG.comboMax, g.combo + 1); g.bestCombo = Math.max(g.bestCombo, g.combo); } else g.combo = 0;
    g.events.push({ type: 'release', perfect: g.perfect, combo: g.combo, x: m.x, y: m.y });
    return true;
  }

  function grab(g, v) {
    const m = g.m, ax = anchorX(v, g.time), dx = m.x - ax, dy = Math.max(20, m.y - v.y), forward = v.x > g.vine.x;
    g.a = clamp(Math.atan2(dx, dy), -CFG.amp, CFG.amp);
    g.len = clamp(Math.hypot(dx, dy), CFG.gripFrom, v.len);
    g.w = clamp((m.vx * Math.cos(g.a) - m.vy * Math.sin(g.a)) / v.len, -5, 5);
    g.phase = 'swing'; g.turns = 0;
    g.vine = v;
    place(g);
    let points = 0;
    if (forward && !v.used) {
      points = CFG.points.grab + CFG.points.combo * g.combo;
      g.score += points; g.grabbed++; g.inLv++;
    }
    g.events.push({ type: 'grab', x: m.x, y: m.y, points, perfect: g.perfect, combo: g.combo });
    if (v.home && !v.used) home(g, v);
    v.used = true;
  }

  // 집에 도착: 매달린 아기가 많을수록 한 마리 값이 커진다
  function home(g, v) {
    const n = g.tail.length, points = CFG.points.home * n * (n + 1) / 2 + CFG.points.home;
    g.events.push({ type: 'home', n, points, x: v.x, y: v.y, babies: g.tail.map(b => ({ x: b.x, y: b.y, look: b.look })) });
    g.score += points; g.saved += n; g.best = Math.max(g.best, n);
    g.tail = [];
    g.lv++; g.inLv = 0;
    if (n >= 5 && g.lives < CFG.lives) { g.lives++; g.events.push({ type: 'heal' }); }
    g.events.push({ type: 'level', lv: g.lv });
  }

  function drop(g, from, why) {
    const gone = g.tail.splice(from);
    if (gone.length) g.events.push({ type: 'lose', why, n: gone.length, babies: gone.map(b => ({ x: b.x, y: b.y, look: b.look })) });
    return gone.length;
  }

  function hurt(g, e) {
    g.lives--; g.combo = 0;
    g.events.push(e);
    if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
  }

  /* ---------- 시간 ---------- */
  function step(g, dt) {
    g.rest += Math.min(dt, 0.1) * levelAt(g.lv).pace;
    while (g.rest >= CFG.tick && !g.over) { g.rest -= CFG.tick; tick(g, CFG.tick); }
  }

  function tick(g, dt) {
    g.time += dt;
    const m = g.m;
    if (g.phase === 'swing') swing(g, dt);
    else if (g.phase === 'fly') fly(g, dt);
    else if ((g.air += dt) >= CFG.splash) { // 거북이가 마지막 덩굴까지 데려다준다
      Object.assign(g, { phase: 'swing', a: -CFG.amp, w: 0, len: g.vine.len, turns: 0, perfect: false });
      g.vine.gone = false;
      place(g);
      g.tail.forEach((b, i) => { b.x = b.px = m.x; b.y = b.py = m.y + CFG.tail.from + i * CFG.tail.gap; });
      g.events.push({ type: 'back', x: m.x, y: m.y });
    }
    if (g.over) return;
    tail(g, dt);
    if (g.phase !== 'splash') touch(g);
    for (const h of g.hippos) h.dip = Math.max(0, h.dip - dt * 3);
    fillAhead(g);
    const behind = g.vine.x - 700;
    if (g.vines[0].x < behind - 300) for (const k of ['vines', 'items', 'bees', 'crocs', 'hippos']) g[k] = g[k].filter(o => o.x > behind);
  }

  function swing(g, dt) {
    const v = g.vine;
    g.len = Math.min(v.len, g.len + CFG.slide * dt);
    const was = g.w, G = CFG.swingG / g.len;
    g.w -= G * Math.sin(g.a) * dt;
    // 작게 흔들리면 보태고 크게 흔들리면 덜어서 늘 비슷한 높이까지 간다
    const E = g.w * g.w / 2 + G * (1 - Math.cos(g.a)), goal = G * (1 - Math.cos(CFG.amp));
    g.w *= 1 + clamp((goal - E) / goal, -1, 1) * CFG.pump * dt;
    if (Math.abs(g.w) < 0.02 && Math.abs(g.a) < 0.02) g.w = 0.4;
    g.a += g.w * dt;
    place(g);
    if (was * g.w < 0) {
      g.turns++;
      if (v.tear && g.turns >= v.tear) { // 덩굴이 뚝
        g.events.push({ type: 'snap', x: anchorX(v, g.time), y: v.y });
        Object.assign(g, { phase: 'fly', air: 0, left: v, perfect: false, combo: 0 });
        v.gone = true;
        g.m.vx = g.m.vy = 0;
      } else if (v.tear && v.tear - g.turns <= 2) g.events.push({ type: 'crack', left: v.tear - g.turns, x: anchorX(v, g.time), y: v.y });
    }
  }

  function fly(g, dt) {
    const m = g.m;
    g.air += dt;
    m.vy += CFG.flyG * dt;
    m.x += m.vx * dt; m.y += m.vy * dt;
    for (const v of g.vines) {
      if (v.gone || Math.abs(v.x - m.x) > 120 || (v === g.left && g.air < CFG.regrab)) continue;
      if (nearRope(v, anchorX(v, g.time), m.x, m.y)) { grab(g, v); return; }
    }
    if (m.vy > 0) for (const h of g.hippos) {
      if (Math.abs(h.x - m.x) < CFG.hippo.w && m.y > CFG.river - 34 && m.y < CFG.river + 12) {
        // 하마 등은 다음 덩굴 쪽으로 튕겨 준다
        const to = g.vines.find(v => v.x > h.x) || g.vine;
        m.y = CFG.river - 34; m.vy = -CFG.hippo.bounce;
        m.vx = clamp((anchorX(to, g.time) - m.x) / 0.95, -240, 260);
        h.dip = 1;
        g.events.push({ type: 'hippo', x: h.x, y: CFG.river - 24 });
        return;
      }
    }
    if (m.y > CFG.river + 6) {
      const n = g.tail.length;
      drop(g, Math.floor(n / 2), 'splash');
      g.phase = 'splash'; g.air = 0;
      hurt(g, { type: 'splash', x: m.x, y: CFG.river });
    }
  }

  // 꼬리에 줄줄이 매달린 아기들
  function tail(g, dt) {
    const T = CFG.tail, m = g.m;
    g.tail.forEach(b => {
      const vx = (b.x - b.px) * 0.995, vy = (b.y - b.py) * 0.995;
      b.px = b.x; b.py = b.y;
      b.x += vx; b.y += vy + 1300 * dt * dt;
    });
    for (let k = 0; k < 6; k++) g.tail.forEach((b, i) => {
      const p = i ? g.tail[i - 1] : m, gap = i ? T.gap : T.from + 6;
      const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1, off = (d - gap) / d;
      if (i) { b.x -= dx * off * 0.5; b.y -= dy * off * 0.5; p.x += dx * off * 0.5; p.y += dy * off * 0.5; } else { b.x -= dx * off; b.y -= dy * off; }
    });
  }

  function touch(g) {
    const m = g.m, near = (o, r) => Math.hypot(o.x - m.x, o.y - m.y) < r + 6 || g.tail.some(b => Math.hypot(o.x - b.x, o.y - b.y) < r);
    g.items = g.items.filter(o => {
      if (Math.abs(o.x - m.x) > 320 || !near(o, CFG.tail.r)) return true;
      if (o.kind === 'banana') { g.score += CFG.points.banana; g.events.push({ type: 'banana', x: o.x, y: o.y, points: CFG.points.banana }); return false; }
      g.score += CFG.points.baby;
      if (g.tail.length < CFG.tail.max) { const e = g.tail[g.tail.length - 1] || m; g.tail.push({ x: o.x, y: o.y, px: o.x, py: o.y, look: o.look, from: e === m }); }
      g.events.push({ type: 'baby', x: o.x, y: o.y, n: g.tail.length, points: CFG.points.baby });
      return false;
    });
    for (const b of g.bees) {
      if (b.hit || Math.hypot(b.x - m.x, beeY(b, g.time) - m.y) > CFG.bee.r + 10) continue;
      b.hit = true;
      g.events.push({ type: 'sting', x: b.x, y: beeY(b, g.time) });
      if (!drop(g, Math.max(0, g.tail.length - 2), 'bee')) hurt(g, { type: 'ouch', x: m.x, y: m.y });
      g.combo = 0;
      if (g.over) return;
    }
    for (const c of g.crocs) {
      const up = crocUp(c, g.time);
      if (up < 0.25 || Math.abs(c.x - m.x) > 300) continue;
      const top = CFG.river - CFG.croc.high * up, i = g.tail.findIndex(b => Math.abs(b.x - c.x) < CFG.croc.w && b.y > top);
      if (i >= 0) { g.events.push({ type: 'bite', x: c.x, y: top }); drop(g, i, 'croc'); }
    }
  }

  // 지금 놓으면 다음 덩굴을 잡는가 (자동 플레이·테스트)
  function willGrab(g) {
    if (g.phase !== 'swing' || g.w <= 0) return false;
    const s = g.w * g.len * CFG.boost, next = g.vines.find(v => v.x > g.vine.x);
    let x = g.m.x, y = g.m.y, vx = Math.cos(g.a) * s, vy = -Math.sin(g.a) * s;
    for (let t = 1 / 60; t < 2; t += 1 / 60) {
      vy += CFG.flyG / 60; x += vx / 60; y += vy / 60;
      if (g.bees.some(b => !b.hit && Math.hypot(b.x - x, beeY(b, g.time + t) - y) < CFG.bee.r + 13)) return false;
      if (nearRope(next, anchorX(next, g.time + t), x, y)) return true;
      if (y > CFG.river || x > next.x + 100) return false;
    }
    return false;
  }

  const api = { CFG, levelAt, createGame, step, release, willGrab, windowOf, launchFrom, flight, nearRope, anchorX, beeY, crocUp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
