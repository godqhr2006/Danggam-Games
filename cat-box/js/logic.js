// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기
  const CFG = {
    match: 3, start: 8,
    score: 10, bigBonus: 10,              // 냥이 1마리 점수, 3마리를 넘길 때마다 마리당 추가 점수
    streakMax: 10, streakStep: 0.1,       // 매번 빼내면 점수가 조금씩 불어난다
    clearBonus: 1000,                     // 상자를 싹 비웠을 때
    churuGroup: 5, churuChain: 3,         // 한 번에 5마리, 또는 3연쇄면 츄르
    crowd: 0.75,                          // 이만큼 차면 위험
    // 레벨은 빼낸 냥이 수(goal)로 오른다. 5 다음은 levelAt이 계속 만든다
    // size: 상자 한 변의 칸 수, kinds: 냥이 종류, spawn: 한 번에 들어오는 수, box: 택배 상자 확률, sleepy: 잠꾸러기 확률
    levels: [
      { goal: 0,   size: 6, kinds: 5, spawn: 3, box: 0,    sleepy: 0 },
      { goal: 60,  size: 6, kinds: 5, spawn: 4, box: 0,    sleepy: 0 },
      { goal: 150, size: 6, kinds: 5, spawn: 4, box: 0.06, sleepy: 0 },
      { goal: 300, size: 7, kinds: 6, spawn: 4, box: 0.08, sleepy: 0.05 },
      { goal: 480, size: 8, kinds: 7, spawn: 6, box: 0.08, sleepy: 0.06 },
    ],
  };

  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

  function levelAt(lv) {
    const n = CFG.levels.length;
    if (lv <= n) return CFG.levels[lv - 1];
    const last = CFG.levels[n - 1], k = lv - n;
    return {
      goal: last.goal + 150 * k + 10 * k * (k - 1),
      size: last.size, kinds: last.kinds,
      spawn: last.spawn + Math.floor(k / 3),
      box: Math.min(0.2, last.box + 0.015 * k),
      sleepy: Math.min(0.15, last.sleepy + 0.01 * k),
    };
  }

  // 칸에는 { id, type: cat | box | sleepy | churu, kind } 또는 null
  function createGame(rng = Math.random) {
    const g = {
      rng, size: levelAt(1).size, grid: Array(levelAt(1).size ** 2).fill(null), next: [], nextId: 1,
      score: 0, freed: 0, lv: 1, streak: 0, turns: 0, over: false, events: [],
    };
    const cells = g.grid.map((_, i) => i);
    for (let n = 0; n < CFG.start; n++) {
      const at = cells.splice(Math.floor(rng() * cells.length), 1)[0];
      // 시작하자마자 셋이 붙어 있지 않게 한다
      let piece;
      do { piece = g.grid[at] = { id: g.nextId, type: 'cat', kind: pick(g, levelAt(1).kinds) }; } while (groups(g).length);
      g.nextId++;
    }
    refill(g);
    return g;
  }

  const pick = (g, n) => Math.floor(g.rng() * n);
  const count = g => g.grid.reduce((n, p) => n + (p ? 1 : 0), 0);
  const fill = g => count(g) / g.grid.length;

  // 다음에 들어올 냥이들. lane은 들어올 줄: 옆으로 기울이면 위에서 몇째, 위아래면 왼쪽에서 몇째
  function refill(g) {
    const L = levelAt(g.lv);
    while (g.next.length < L.spawn) {
      const r = g.rng();
      const type = r < L.box ? 'box' : r < L.box + L.sleepy ? 'sleepy' : 'cat';
      // 가장 덜 겹치는 줄 가운데 하나
      const load = Array(g.size).fill(0);
      g.next.forEach(p => load[p.lane]++);
      const low = Math.min(...load), free = load.map((n, i) => i).filter(i => load[i] === low);
      g.next.push({ id: g.nextId++, type, kind: pick(g, L.kinds), lane: free[pick(g, free.length)] });
    }
  }

  // 기울인 쪽 벽에서부터 한 줄씩의 칸 번호
  function lanes(size, dir) {
    const [dx, dy] = DIRS[dir], out = [];
    for (let l = 0; l < size; l++) {
      const lane = [];
      for (let k = 0; k < size; k++) {
        const far = dx + dy > 0 ? size - 1 - k : k;
        lane.push(dx ? l * size + far : far * size + l);
      }
      out.push(lane);
    }
    return out;
  }

  // 모두 기울인 쪽으로 미끄러진다. 잠꾸러기는 꿈쩍도 안 하고 길을 막는다
  function slide(g, dir) {
    const moves = [];
    for (const lane of lanes(g.size, dir)) {
      let to = 0;
      lane.forEach((at, k) => {
        const p = g.grid[at];
        if (!p) return;
        if (p.type === 'sleepy') { to = k + 1; return; }
        if (to !== k) {
          g.grid[lane[to]] = p;
          g.grid[at] = null;
          moves.push({ id: p.id, from: at, to: lane[to] });
        }
        to++;
      });
    }
    return moves;
  }

  function around(size, at) {
    const x = at % size, y = Math.floor(at / size), out = [];
    if (x > 0) out.push(at - 1);
    if (x < size - 1) out.push(at + 1);
    if (y > 0) out.push(at - size);
    if (y < size - 1) out.push(at + size);
    return out;
  }

  // 셋 이상 붙은 같은 냥이 무리 (자는 냥이도 색이 맞으면 낀다)
  function groups(g) {
    const seen = new Set(), out = [];
    const isCat = p => p && (p.type === 'cat' || p.type === 'sleepy');
    g.grid.forEach((p, i) => {
      if (!isCat(p) || seen.has(i)) return;
      const group = [i];
      seen.add(i);
      for (let k = 0; k < group.length; k++)
        for (const n of around(g.size, group[k])) {
          const q = g.grid[n];
          if (!seen.has(n) && isCat(q) && q.kind === p.kind) { seen.add(n); group.push(n); }
        }
      if (group.length >= CFG.match) out.push(group);
    });
    return out;
  }

  // 츄르가 기울인 쪽에서 냥이와 부딪히면 그 종류를 전부 불러낸다
  function lure(g, dir, ready) {
    const [dx, dy] = DIRS[dir];
    for (let i = 0; i < g.grid.length; i++) {
      const p = g.grid[i];
      if (!p || p.type !== 'churu' || !ready.has(p.id)) continue;
      const x = i % g.size + dx, y = Math.floor(i / g.size) + dy;
      if (x < 0 || y < 0 || x >= g.size || y >= g.size) continue;
      const hit = g.grid[y * g.size + x];
      if (!hit || (hit.type !== 'cat' && hit.type !== 'sleepy')) continue;
      const cells = [];
      g.grid.forEach((q, k) => { if (q && (q.type === 'cat' || q.type === 'sleepy') && q.kind === hit.kind) cells.push(k); });
      return { at: i, id: p.id, kind: hit.kind, cells };
    }
    return null;
  }

  // 냥이들을 내보내고, 옆에 있던 상자는 열리고 잠꾸러기는 깬다
  function free(g, cells, chain, extra) {
    const n = cells.length;
    const gain = Math.round(n * (CFG.score + Math.max(0, n - CFG.match) * CFG.bigBonus) * chain
      * (1 + Math.min(g.streak, CFG.streakMax) * CFG.streakStep));
    const out = cells.map(at => ({ id: g.grid[at].id, at, kind: g.grid[at].kind }));
    const near = new Set();
    cells.forEach(at => around(g.size, at).forEach(k => near.add(k)));
    cells.forEach(at => { g.grid[at] = null; });
    g.score += gain;
    g.freed += n;
    g.events.push(Object.assign({ type: 'pop', cats: out, chain, gain }, extra));
    near.forEach(at => {
      const p = g.grid[at];
      if (!p || (p.type !== 'box' && p.type !== 'sleepy')) return;
      g.events.push({ type: p.type === 'box' ? 'open' : 'wake', id: p.id, at, kind: p.kind });
      p.type = 'cat';
    });
  }

  // 더 터질 게 없을 때까지. chain은 이어서 센다
  function settle(g, dir, chain, ready) {
    for (;;) {
      const c = lure(g, dir, ready);
      if (c) {
        chain++;
        g.grid[c.at] = null;
        free(g, c.cells, chain, { churu: { id: c.id, at: c.at } });
      } else {
        const found = groups(g);
        if (!found.length) return chain;
        chain++;
        const biggest = found.reduce((a, b) => b.length > a.length ? b : a);
        found.forEach(cells => free(g, cells, chain));
        // 크게 빼내면 그 자리에 츄르가 떨어진다. 한 번 기울일 때 하나만
        if (!g.gift && (biggest.length >= CFG.churuGroup || chain >= CFG.churuChain)) {
          g.gift = true;
          const at = biggest[Math.floor(biggest.length / 2)];
          g.grid[at] = { id: g.nextId++, type: 'churu', kind: -1 };
          g.events.push({ type: 'gift', id: g.grid[at].id, at });
        }
      }
      const moves = slide(g, dir);
      if (moves.length) g.events.push({ type: 'slide', dir, moves });
    }
  }

  // 기울인 반대쪽에서 정해진 줄로 들어온다. 그 줄이 막혔으면 가장 가까운 줄로
  function enter(g, dir) {
    const all = lanes(g.size, dir), used = Array(g.size).fill(0), cats = [];
    const depth = lane => { // 새 냥이가 멈출 자리
      let k = lane.length;
      while (k > 0 && !g.grid[lane[k - 1]]) k--;
      return k;
    };
    while (g.next.length) {
      const p = g.next[0];
      let l = -1;
      all.forEach((lane, i) => {
        if (depth(lane) < g.size && (l < 0 || Math.abs(i - p.lane) < Math.abs(l - p.lane))) l = i;
      });
      if (l < 0) break;
      g.next.shift();
      const at = all[l][depth(all[l])];
      g.grid[at] = p;
      cats.push({ id: p.id, kind: p.kind, cat: p.type, at, lane: p.lane, wait: used[l]++ });
    }
    if (cats.length) g.events.push({ type: 'enter', dir, cats });
    return cats.length;
  }

  function wakeAll(g) {
    let n = 0;
    g.grid.forEach((p, at) => {
      if (!p || p.type !== 'sleepy') return;
      p.type = 'cat';
      g.events.push({ type: 'wake', id: p.id, at, kind: p.kind });
      n++;
    });
    return n;
  }

  // 한 수: 미끄러지고 → 빠져나가고 → 새 냥이가 들어오고 → 또 빠져나간다
  function tilt(g, dir) {
    if (g.over || !DIRS[dir]) return false;
    const ready = new Set(g.grid.filter(p => p && p.type === 'churu').map(p => p.id));
    const moves = slide(g, dir);
    // 이미 다 쏠려 있으면 수로 치지 않는다 (츄르가 새로 닿아 있으면 먹인다)
    if (!moves.length && count(g) && !lure(g, dir, ready)) {
      g.events.push({ type: 'bump', dir });
      return false;
    }
    g.turns++;
    g.gift = false;
    g.events.push({ type: 'tilt', dir });
    if (moves.length) g.events.push({ type: 'slide', dir, moves });
    let chain = settle(g, dir, 0, ready);
    if (!count(g)) {
      g.score += CFG.clearBonus;
      g.events.push({ type: 'clear', gain: CFG.clearBonus });
    }
    // 아무도 못 들어올 만큼 꽉 끼면 자던 냥이가 깬다. 안 그러면 그 뒤의 빈칸이 갇혀 끝나지 않는다
    if (!enter(g, dir) && wakeAll(g)) {
      const more = slide(g, dir);
      if (more.length) g.events.push({ type: 'slide', dir, moves: more });
      chain = settle(g, dir, chain, ready);
      enter(g, dir);
    }
    chain = settle(g, dir, chain, ready);
    g.streak = chain ? g.streak + 1 : 0;
    while (g.freed >= levelAt(g.lv + 1).goal) g.events.push({ type: 'level', lv: ++g.lv });
    if (levelAt(g.lv).size > g.size) grow(g, levelAt(g.lv).size);
    refill(g);
    g.events.push({ type: 'end', chain, streak: g.streak, fill: fill(g), score: g.score, freed: g.freed, lv: g.lv });
    // 빈칸이 있어도 잠꾸러기 때문에 아무 데로도 못 기울이면 끝
    if (stuck(g)) { g.over = true; g.events.push({ type: 'over' }); }
    return true;
  }

  // 상자가 커진다. 오른쪽과 아래에 빈 줄이 생기고 냥이들의 이웃 관계는 그대로다
  function grow(g, size) {
    const old = g.size, grid = Array(size * size).fill(null);
    g.grid.forEach((p, i) => { grid[Math.floor(i / old) * size + i % old] = p; });
    g.grid = grid;
    g.size = size;
    g.events.push({ type: 'grow', from: old, size });
  }

  function stuck(g) {
    if (!count(g)) return false;
    const ready = new Set(g.grid.filter(p => p && p.type === 'churu').map(p => p.id));
    return Object.keys(DIRS).every(dir => {
      const copy = { grid: g.grid.slice(), size: g.size };
      return !slide(copy, dir).length && !lure(copy, dir, ready);
    });
  }

  // 되돌릴 걱정 없이 미리 기울여 볼 복사본
  function clone(g, rng) {
    return Object.assign({}, g, {
      rng, grid: g.grid.map(p => p && Object.assign({}, p)), next: g.next.map(p => Object.assign({}, p)), events: [],
    });
  }

  const api = { CFG, DIRS, levelAt, createGame, tilt, slide, groups, stuck, fill, count, clone };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
