// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 길이는 480 × 640 화면 기준, 시간은 초
  const CFG = {
    w: 480, h: 640,
    ledge: { x: 58, y: 150 },             // 병아리가 뛰어내리는 창문
    blanketY: 560, groundY: 606,
    nest: { x: 436, y: 490, from: 392 },  // from보다 멀리 떨어질 병아리는 둥지로 들어간다
    minX: 75, maxX: 385,                  // 이불 가운데가 갈 수 있는 범위
    keySpeed: 620, grip: 8,               // grip: 이불 끝에서 봐주는 거리
    perfect: 0.3,                         // 이불 반폭의 30% 안쪽이면 한가운데
    aim: 70,                              // 튕겨 가는 거리 = step + 빗맞은 정도(-1~1) * aim
    // perfect·fall: 떠 있는 시간 [원하는 값, 최소, 최대], high·low: 한가운데 바로 옆·이불 끝, side: 그때의 [최소, 최대]
    kinds: {
      normal: { gravity: 900, step: 95, perfect: [1.75, 1.45, 2.15], high: 1.35, low: 1.0, side: [0.85, 1.42], fall: [1.2, 1.1, 1.3], rescue: 100 },
      heavy:  { gravity: 900, step: 80, perfect: [1.4, 1.2, 1.7],    high: 1.15, low: 0.9, side: [0.8, 1.2],   fall: [1.05, 1.0, 1.15], rescue: 150 },
      fluff:  { gravity: 500, step: 75, perfect: [2.3, 1.9, 2.7],    high: 1.8,  low: 1.4, side: [1.2, 1.9],   fall: [1.7, 1.55, 1.9], rescue: 150 },
      bomb:   { gravity: 900, fall: [1.25, 1.1, 1.45] },
    },
    safety: 0.85, slack: 0.12,            // 받을 수 있는 간격을 잴 때 두는 여유
    ready: 0.6, lives: 3, comboMax: 10,
    dodge: 20,                            // 폭탄을 피할 때 이불 끝에서 더 두는 여유
    star: { r: 34, life: 9, wait: 5, points: 50 },
    score: { bounce: 10 },
    // 구한 수(at)로 어려워진다. 6 다음은 levelAt이 계속 만든다
    // chicks: 동시에 나오는 수, gap: 나오는 간격, half: 이불 반폭, heavy·fluff·bomb: 나올 확률, pace: 전체 빠르기
    levels: [
      { at: 0,  chicks: 1, gap: 0.8, half: 54, heavy: 0,    fluff: 0,    bomb: 0,    pace: 1 },
      { at: 1,  chicks: 2, gap: 2.4, half: 54, heavy: 0,    fluff: 0,    bomb: 0,    pace: 1 },
      { at: 4,  chicks: 3, gap: 1.8, half: 52, heavy: 0.25, fluff: 0,    bomb: 0,    pace: 1 },
      { at: 9,  chicks: 3, gap: 1.0, half: 48, heavy: 0.2,  fluff: 0,    bomb: 0.2,  pace: 1 },
      { at: 16, chicks: 4, gap: 0.8, half: 44, heavy: 0.2,  fluff: 0.25, bomb: 0.15, pace: 1 },
      { at: 28, chicks: 4, gap: 0.4, half: 40, heavy: 0.25, fluff: 0.25, bomb: 0.2,  pace: 1 },
    ],
  };

  function levelAt(lv) {
    const n = CFG.levels.length, last = CFG.levels[n - 1], k = lv - n;
    if (k <= 0) return CFG.levels[lv - 1];
    return Object.assign({}, last, {
      at: last.at + 14 * k, half: Math.max(34, last.half - k),
      bomb: Math.min(0.3, last.bomb + 0.02 * k), pace: Math.min(1.4, 1 + 0.05 * k),
    });
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function createGame(rng = Math.random) {
    return {
      rng, time: 0, chicks: [], nextId: 1, wait: 0.5, ready: 0, kind: null,
      blanket: { x: 150 }, score: 0, combo: 0, rescued: 0, lv: 1, star: null, starWait: CFG.star.wait, lives: CFG.lives, over: false, events: [],
    };
  }

  const level = g => levelAt(g.lv);
  const flying = g => g.chicks.filter(c => c.state === 'air' && !c.nest).sort((a, b) => a.landAt - b.landAt);

  // 이미 정해진 착지들 사이에 (at초, x)를 끼워도 키보드 속도로 전부 받고 피할 수 있는가
  function fits(g, at, x, self) {
    const away = level(g).half + CFG.grip + CFG.dodge;
    return g.chicks.every(o => {
      if (o === self || o.state !== 'air' || o.nest) return true;
      // 폭탄은 어느 쪽으로 비켜도 되도록 비키는 거리까지 더한다
      const far = Math.abs(o.landX - x) + (o.kind === 'bomb' || self.kind === 'bomb' ? away : 0);
      return Math.abs(o.landAt - at) >= far / (CFG.keySpeed * CFG.safety) + CFG.slack;
    });
  }

  // 날아갈 길을 미리 정한다. 받을 수 없는 길뿐이면 false
  function launch(g, c, x, y, landX, [air, lo, hi]) {
    const nest = landX >= CFG.nest.from, { gravity } = CFG.kinds[c.kind];
    const endX = nest ? CFG.nest.x : landX, endY = nest ? CFG.nest.y : CFG.blanketY;
    let best = null;
    // 원하는 길에서 조금씩 벗어나며 찾는다
    for (const dx of nest ? [0] : [0, 20, -20, 40, -40, 60, -60, 80]) {
      const tx = nest ? endX : Math.min(endX + dx, CFG.maxX);
      for (let d = 0; d <= hi - lo; d += 0.02) {
        for (const t of [air + d, air - d]) {
          if (t < lo || t > hi) continue;
          const cost = Math.abs(t - air) + Math.abs(dx) / 100;
          if ((!best || cost < best.cost) && (nest || fits(g, g.time + t, tx, c))) best = { t, tx, cost };
        }
      }
    }
    if (!best) return false;
    const { t, tx } = best;
    Object.assign(c, {
      state: 'air', nest, x, y, x0: x, y0: y, t0: g.time, landAt: g.time + t, landX: tx, air: t,
      vx: (tx - x) / t, vy: (endY - y) / t - gravity * t / 2,
    });
    return true;
  }

  function roll(g) {
    const lv = level(g);
    let k = g.rng();
    for (const kind of ['bomb', 'heavy', 'fluff']) if ((k -= lv[kind]) < 0) return kind;
    return 'normal';
  }

  function spawn(g, dt) {
    const lv = level(g);
    if (g.chicks.filter(c => c.state === 'air').length >= lv.chicks) return;
    if ((g.wait -= dt) > 0) return;
    if (!g.kind) g.kind = roll(g);
    if ((g.ready += dt) < CFG.ready) return; // 창문에서 뛸 준비
    const c = { id: g.nextId, kind: g.kind, bounces: 0 };
    // 지금 뛰면 못 받는 때라면 다음 프레임에 다시 본다
    if (!launch(g, c, CFG.ledge.x, CFG.ledge.y, 110 + g.rng() * 70, CFG.kinds[c.kind].fall)) return;
    g.nextId++;
    g.chicks.push(c);
    g.wait = lv.gap;
    g.ready = 0;
    g.kind = null;
    g.events.push({ type: 'jump', id: c.id, kind: c.kind, x: c.x, y: c.y });
  }

  // 별: 한가운데로 높이 띄워야 닿는 곳에 뜬다
  function star(g, dt) {
    const S = CFG.star;
    if (!g.star) {
      if (g.lv > 1 && (g.starWait -= dt) <= 0) g.star = { x: 200 + g.rng() * 140, y: 235 + g.rng() * 55, t: 0 };
      return;
    }
    const s = g.star, c = g.chicks.find(c => c.state === 'air' && c.kind !== 'bomb' && Math.hypot(c.x - s.x, c.y - s.y) < S.r);
    s.t += dt;
    if (c) {
      g.score += S.points;
      g.events.push({ type: 'star', x: s.x, y: s.y, points: S.points });
    }
    if (c || s.t > S.life) { g.star = null; g.starWait = S.wait; }
  }

  function hurt(g, e) {
    g.combo = 0;
    g.lives--;
    g.events.push(e);
    if (g.lives <= 0) { g.over = true; g.events.push({ type: 'over' }); }
  }

  function land(g, c) {
    if (c.nest) {
      c.state = 'gone';
      g.rescued++;
      const points = CFG.kinds[c.kind].rescue;
      g.score += points;
      g.events.push({ type: 'rescue', kind: c.kind, x: CFG.nest.x, y: CFG.nest.y, points });
      if (g.rescued >= levelAt(g.lv + 1).at) g.events.push({ type: 'level', lv: ++g.lv });
      return;
    }
    const half = level(g).half, off = c.landX - g.blanket.x;
    const caught = Math.abs(off) <= half + CFG.grip;
    c.x = c.landX; c.y = CFG.blanketY;
    if (c.kind === 'bomb') {
      c.state = 'gone';
      if (caught) hurt(g, { type: 'boom', x: c.x, y: c.y });
      else g.events.push({ type: 'fizz', x: c.x, y: CFG.groundY });
      return;
    }
    if (!caught) {
      c.state = 'miss';
      hurt(g, { type: 'miss', x: c.x, y: CFG.groundY });
      return;
    }
    const aim = clamp(off / half, -1, 1), perfect = Math.abs(aim) <= CFG.perfect;
    g.combo = perfect ? Math.min(CFG.comboMax, g.combo + 1) : 0;
    const points = CFG.score.bounce * Math.max(1, g.combo);
    g.score += points;
    c.bounces++;
    const edge = (Math.abs(aim) - CFG.perfect) / (1 - CFG.perfect);
    const K = CFG.kinds[c.kind], x = c.landX, landX = x + K.step + aim * CFG.aim;
    const air = perfect ? K.perfect : [K.high + (K.low - K.high) * edge, ...K.side];
    // 자리가 전혀 없으면 둥지로 보내서, 받을 수 없는 병아리는 만들지 않는다
    const fair = launch(g, c, x, CFG.blanketY, landX, air) ||
      launch(g, c, x, CFG.blanketY, landX, [air[0], K.side[0], K.perfect[2]]);
    if (!fair) launch(g, c, x, CFG.blanketY, CFG.nest.from, [K.perfect[0], K.perfect[0], K.perfect[0]]);
    g.events.push({ type: 'bounce', id: c.id, kind: c.kind, x, y: CFG.blanketY, aim, perfect, points, combo: g.combo, forced: !fair });
  }

  // input: { move: -1~1 (키보드), drag: 끌어서 움직인 거리, to: 마우스 위치 }
  function step(g, dt, input = {}) {
    if (g.over) return;
    dt *= level(g).pace; // 이불까지 함께 빨라지므로 받을 수 있는지는 그대로다
    g.time += dt;
    const b = g.blanket;
    if (input.to != null) b.x = input.to;
    b.x = clamp(b.x + (input.drag || 0) + (input.move || 0) * CFG.keySpeed * dt, CFG.minX, CFG.maxX);

    // 같은 프레임에 둘이 떨어져도 먼저 닿은 쪽부터
    g.chicks.filter(c => c.state === 'air' && c.landAt <= g.time).sort((p, q) => p.landAt - q.landAt)
      .forEach(c => { if (!g.over) land(g, c); });
    for (const c of g.chicks) {
      if (c.state === 'air') {
        const t = g.time - c.t0;
        c.x = c.x0 + c.vx * t;
        c.y = c.y0 + c.vy * t + CFG.kinds[c.kind].gravity * t * t / 2;
      } else if (c.state === 'miss') { // 삐쳐서 걸어 나간다
        c.y = Math.min(CFG.groundY, c.y + 400 * dt);
        if (c.y >= CFG.groundY) c.x -= 90 * dt;
        if (c.x < -30) c.state = 'gone';
      }
    }
    g.chicks = g.chicks.filter(c => c.state !== 'gone');
    if (!g.over) { star(g, dt); spawn(g, dt); }
  }

  // 자동 플레이가 가려는 이불 위치 (테스트와 타이틀 뒤 배경에서 쓴다). aim: 이불 어디로 받을지(-1~1)
  function auto(g, aim = 0) {
    const c = flying(g)[0], half = level(g).half;
    if (!c) return g.blanket.x;
    if (c.kind !== 'bomb') return clamp(c.landX - aim * half, CFG.minX, CFG.maxX);
    const away = half + CFG.grip + CFG.dodge * 0.6;
    const left = c.landX - away, right = c.landX + away;
    return left >= CFG.minX && g.blanket.x < c.landX ? left : right;
  }

  const api = { CFG, levelAt, createGame, step, level, flying, fits, auto };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
