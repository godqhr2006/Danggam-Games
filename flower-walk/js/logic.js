// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 시간은 초
  const CFG = {
    w: 480, h: 640,
    sun: 60,                       // 해가 떠 있는 시간. 정원을 다 피우면 조금 돌아온다
    enter: 0.55, clear: 1.25,      // 정원이 들어오는 시간, 다 핀 뒤 여운 (이 동안 해는 멈춘다)
    rate: 1.0, rateMin: 0.42, rateDown: 0.94, // 한 칸마다 돌려받는 시간. 레벨마다 줄어든다
    hint: 15,                      // 한 정원에서 이만큼 헤매면 나비가 길을 알려 준다
    sets: 3,                       // 한 레벨의 정원 수
    points: 5, star: 30, fast: 0.65, fastPoints: 40, multMax: 6,
    // len: 걷는 칸 수, ease: 대충 걸어도 풀릴 확률의 목표
    // dbl: 두 번 밟는 봉오리, hole: 두더지 굴, arrow: 한쪽으로만 나가는 칸, gate: 뼈다귀를 주워야 열리는 문, mix: 이 중 아무거나 몇 개
    levels: [
      { w: 4, h: 4, len: 11, ease: 0.6 },
      { w: 4, h: 5, len: 16, ease: 0.3 },
      { w: 5, h: 5, len: 19, ease: 0.2, dbl: 1 },
      { w: 5, h: 5, len: 21, ease: 0.15, hole: 1 },
      { w: 5, h: 6, len: 23, ease: 0.12, arrow: 2 },
      { w: 5, h: 6, len: 24, ease: 0.1, gate: 1 },
      { w: 6, h: 6, len: 26, ease: 0.08, dbl: 1, mix: 1 },
      { w: 6, h: 6, len: 28, ease: 0.05, mix: 2 },
    ],
  };
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 위 오른쪽 아래 왼쪽

  function levelAt(lv) {
    const n = CFG.levels.length, k = lv - n;
    if (k <= 0) return CFG.levels[lv - 1];
    return { w: 6, h: 7, len: Math.min(35, 29 + Math.floor(k / 2)), ease: 0, mix: Math.min(4, 2 + Math.floor(k / 3)) };
  }
  const rateAt = lv => Math.max(CFG.rateMin, CFG.rate * Math.pow(CFG.rateDown, lv - 1));

  const beside = (b, c, d) => {
    const x = c % b.w + DIRS[d][0], y = Math.floor(c / b.w) + DIRS[d][1];
    return x < 0 || y < 0 || x >= b.w || y >= b.h ? -1 : y * b.w + x;
  };
  const dirTo = (b, a, c) => [0, 1, 2, 3].find(d => beside(b, a, d) === c);
  const near = (b, c) => [0, 1, 2, 3].map(d => beside(b, c, d)).filter(q => q >= 0);

  /* ---------- 정원 만들기: 먼저 걸어 보고, 걸은 자리만 정원으로 남긴다. 그래서 언제나 풀린다 ---------- */
  function walk(rng, spec) {
    const b = { w: spec.w, h: spec.h, need: Array(spec.w * spec.h).fill(0), arrow: {}, hole: {}, key: -1, gate: -1 };
    const pick = a => a[Math.floor(rng() * a.length)], fresh = c => near(b, c).filter(q => !b.need[q]);
    let c = Math.floor(rng() * b.need.length), dbl = spec.dbl || 0, hole = spec.hole || 0;
    const sol = b.sol = [c];
    b.start = c; b.need[c] = 1;
    while (sol.length < spec.len) {
      const again = dbl && sol.length > 4 && rng() < 0.4 ? near(b, c).filter(q => b.need[q] === 1 && q !== b.start && q !== sol[sol.length - 2] && b.hole[q] === undefined && fresh(q).length) : [];
      if (again.length) { c = pick(again); b.need[c] = 2; dbl--; sol.push(c); continue; }
      let to = fresh(c);
      if (!to.length) return null;
      if (rng() < 0.6) { const m = Math.min(...to.map(q => fresh(q).length)); to = to.filter(q => fresh(q).length === m); }
      const from = c;
      c = pick(to); b.need[c] = 1; sol.push(c);
      if (hole && sol.length > 3 && sol.length < spec.len - 3 && rng() < 0.25) {
        const far = b.need.map((n, i) => i).filter(i => !b.need[i] && !near(b, c).includes(i) && !near(b, from).includes(i) && fresh(i).length);
        if (far.length) { const e = pick(far); b.need[e] = 1; b.hole[c] = e; b.hole[e] = c; sol.push(e); c = e; hole--; }
      }
    }
    if (dbl || hole) return null;
    const plain = i => i > 0 && i < sol.length - 1 && b.need[sol[i]] === 1 && b.hole[sol[i]] === undefined && b.arrow[sol[i]] === undefined;
    if (spec.gate) {
      const ks = sol.map((_, i) => i).filter(i => plain(i) && i > 1 && i < sol.length * 0.6);
      if (!ks.length) return null;
      const k = pick(ks), gs = sol.map((_, i) => i).filter(i => i > k + 2 && (plain(i) || (i === sol.length - 1 && b.need[sol[i]] === 1 && b.hole[sol[i]] === undefined)));
      if (!gs.length) return null;
      b.key = sol[k]; b.gate = sol[pick(gs)];
    }
    for (let n = spec.arrow || 0; n > 0; n--) {
      // 잘못 나갈 길이 있는 칸에만 화살표를 둔다
      const as = sol.map((_, i) => i).filter(i => plain(i) && sol[i] !== b.key && sol[i] !== b.gate && near(b, sol[i]).filter(q => b.need[q]).length > 2);
      if (!as.length) return null;
      const i = pick(as); b.arrow[sol[i]] = dirTo(b, sol[i], sol[i + 1]);
    }
    return b;
  }
  // 대충 걸어서 풀릴 확률
  function easeOf(b, rng, runs = 24) {
    let win = 0;
    for (let r = 0; r < runs; r++) {
      const s = begin(b);
      for (;;) {
        const to = moves(s);
        if (!to.length) break;
        let c = to[Math.floor(rng() * to.length)];
        if (rng() < 0.6) { const deg = q => near(b, q).filter(n => b.need[n] > s.seen[n]).length; c = to.reduce((a, q) => (deg(q) < deg(a) ? q : a), c); }
        push(s, c);
      }
      if (s.left === 0) win++;
    }
    return win / runs;
  }
  function makeGarden(lv, rng = Math.random) {
    const spec = Object.assign({}, levelAt(lv)), kinds = ['dbl', 'hole', 'arrow', 'gate'];
    for (let n = spec.mix || 0; n > 0; n--) { const k = kinds.splice(Math.floor(rng() * kinds.length), 1)[0]; spec[k] = (spec[k] || 0) + (k === 'arrow' ? 2 : 1); }
    let best = null, gap = 9;
    for (let i = 0, found = 0; i < 1500 && found < 7; i++) {
      const b = walk(rng, spec);
      if (!b) continue;
      found++;
      const e = Math.abs((b.ease = easeOf(b, rng)) - spec.ease);
      if (e < gap) { gap = e; best = b; }
    }
    return best || makeGarden(Math.max(1, lv - 1), rng);
  }

  /* ---------- 걷기 ---------- */
  // path: 밟은 칸 차례, hops: 한 걸음에 들어간 칸 수(굴은 2)
  function begin(b) {
    const s = { b, path: [b.start], hops: [], seen: Array(b.need.length).fill(0), left: b.need.reduce((a, n) => a + n, 0) - 1 };
    s.seen[b.start] = 1;
    return s;
  }
  const at = s => s.path[s.path.length - 1];
  const hasKey = s => s.b.key < 0 || s.seen[s.b.key] > 0;
  function canStep(s, c) {
    const a = at(s), b = s.b, d = dirTo(b, a, c);
    if (d === undefined || b.need[c] <= s.seen[c]) return false;
    if (b.arrow[a] !== undefined && b.arrow[a] !== d) return false;
    return c !== b.gate || hasKey(s);
  }
  const moves = s => near(s.b, at(s)).filter(c => canStep(s, c));
  function push(s, c) {
    const add = q => { s.path.push(q); s.seen[q]++; s.left--; };
    add(c);
    if (s.b.hole[c] !== undefined) { add(s.b.hole[c]); s.hops.push(2); } else s.hops.push(1);
  }
  function pop(s) {
    for (let n = s.hops.pop() || 0; n > 0; n--) { s.seen[s.path.pop()]--; s.left++; }
  }
  // 바로 앞에 서 있던 칸. 그리로 가면 되돌리기다
  const before = s => (s.hops.length ? s.path[s.path.length - 1 - s.hops[s.hops.length - 1]] : -1);

  function createGame(rng = Math.random) {
    const g = {
      rng, time: 0, t: 0, phase: 'enter', lv: 1, set: 0, sun: CFG.sun, walk: null, spent: 0, clean: true, hint: false, stuck: false,
      score: 0, streak: 0, bestStreak: 0, gardens: 0, stars: 0, flowers: 0, over: false, events: [],
    };
    g.events.push({ type: 'level', lv: 1 });
    open(g);
    return g;
  }
  function open(g) {
    g.walk = begin(makeGarden(g.lv, g.rng));
    Object.assign(g, { phase: 'enter', t: 0, spent: 0, clean: true, hint: false, stuck: false });
    g.events.push({ type: 'garden' });
  }
  const mult = g => Math.min(CFG.multMax, 1 + g.streak);

  // 옆 칸으로 한 걸음. 앞에 있던 칸이면 되돌아간다
  function step(g, c) {
    if (g.over || g.phase !== 'play') return false;
    const s = g.walk;
    if (c === before(s)) return back(g);
    if (!canStep(s, c)) {
      const d = dirTo(s.b, at(s), c);
      if (d !== undefined && s.b.need[c]) g.events.push({ type: 'bump', c, why: c === s.b.gate && !hasKey(s) && s.b.need[c] > s.seen[c] ? 'gate' : s.b.need[c] > s.seen[c] ? 'arrow' : 'full' });
      return false;
    }
    const key = c === s.b.key;
    push(s, c);
    g.stuck = false;
    g.events.push({ type: 'step', c, n: s.path.length, hole: s.b.hole[c], key, half: s.seen[c] < s.b.need[c] });
    if (!s.left) finish(g);
    else if (!moves(s).length) { g.stuck = true; g.events.push({ type: 'stuck' }); }
    return true;
  }
  // 한 걸음 되돌리기
  function back(g) {
    if (g.over || g.phase !== 'play' || !g.walk.hops.length) return false;
    pop(g.walk);
    g.clean = false; g.stuck = false;
    g.events.push({ type: 'back' });
    return true;
  }
  // 지나온 칸을 누르면 거기까지 되돌린다
  function rewind(g, c) {
    const s = g.walk;
    if (g.over || g.phase !== 'play' || at(s) === c || !s.path.includes(c)) return false;
    let n = 0;
    while (s.hops.length && at(s) !== c && s.path.includes(c)) { pop(s); n++; }
    g.clean = false; g.stuck = false;
    g.events.push({ type: 'back', n });
    return true;
  }
  // 나비가 앉을 칸. 길이 맞으면 다음 칸, 틀렸으면 돌아가야 할 칸
  function guide(g) {
    const { path, b } = g.walk;
    let i = 0;
    while (i < path.length && path[i] === b.sol[i]) i++;
    return i === path.length ? { c: b.sol[i], back: false } : { c: path[i - 1], back: true };
  }

  function finish(g) {
    const cells = g.walk.path.length, star = g.clean, fast = g.spent < cells * CFG.fast;
    g.streak = star ? g.streak + 1 : 0;
    const points = (cells * CFG.points + (star ? CFG.star : 0) + (fast ? CFG.fastPoints : 0)) * mult(g), gain = cells * rateAt(g.lv);
    g.sun = Math.min(CFG.sun, g.sun + gain);
    g.score += points; g.gardens++; g.flowers += cells; g.stars += star ? 1 : 0;
    g.bestStreak = Math.max(g.bestStreak, g.streak);
    g.phase = 'clear'; g.t = 0; g.hint = false;
    g.events.push({ type: 'bloom', points, star, fast, gain, streak: g.streak });
  }

  function tick(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    if (g.phase === 'enter') { if (g.t >= CFG.enter) { g.phase = 'play'; g.t = 0; } return; }
    if (g.phase === 'clear') {
      if (g.t < CFG.clear) return;
      if (++g.set >= CFG.sets) { g.set = 0; g.lv++; g.events.push({ type: 'level', lv: g.lv }); }
      open(g);
      return;
    }
    g.spent += dt;
    if (!g.hint && g.spent > CFG.hint) { g.hint = true; g.clean = false; g.events.push({ type: 'hint' }); }
    const old = g.sun;
    g.sun -= dt;
    if (old > 10 && g.sun <= 10) g.events.push({ type: 'dusk' });
    if (g.sun <= 0) { g.sun = 0; g.over = true; g.events.push({ type: 'over' }); }
  }

  const api = { CFG, levelAt, rateAt, makeGarden, begin, at, moves, canStep, push, pop, before, hasKey, near, beside, dirTo, createGame, tick, step, back, rewind, guide, mult };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
