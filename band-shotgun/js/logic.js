// 규칙만 있는 파일. 화면 없이도 돌아간다
(function (root) {
  'use strict';

  const CFG = {
    w: 480, h: 640,
    spread: 78,      // 불량 관객이 맞는 거리(옆자리까지 닿는다)
    fanR: 23,        // 착한 관객은 똑바로 겨눴을 때만 맞는다. 원 가장자리에서는 숙인다
    ring: 70,        // 화면에 보이는 산탄 원. 멤버는 몸이 이 원에 걸치기만 해도 맞는다
    memberPad: 12,   // 이만큼 가까이 겨누면 멤버가 뽁뽁이를 다 막는다
    grace: 0.28,     // 막 끼어든 멤버는 봐준다
    shells: 2, gap: 0.24, reload: 1, idle: 1.1, // idle: 한 발 남기고 쉬면 알아서 채운다
    mood: 80, max: 100,
    song: 36, intro: 1.6, clear: 2.4,
    tell: 0.85,      // 묘기 전에 몸짓을 보이는 시간
    sulk: 4.5,       // 삐친 시간
    cost: { tomato: 7, sign: 5, steal: 20, fan: 9, member: 13 }, boo: 0.6,
    solo: 5, hype: 14,
    seen: 1.5, mic: [264, 455], edge: 356,
  };

  // 관객석: 벌집처럼 엇갈린 세 줄
  const SEATS = [];
  [[6, 55, 158], [5, 92, 222], [6, 55, 286]].forEach(([n, x, y], row) => { for (let i = 0; i < n; i++) SEATS.push({ x: x + i * 74, y, row }); });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const NEAR = SEATS.map(a => SEATS.map((b, i) => i).filter(i => SEATS[i] !== a && dist(a, SEATS[i]) < 80));

  const HOME = { guitar: [54, 540], vocal: [140, 552], bass: [404, 540] };
  const STUNT = { guitar: 4.8, vocal: 3.4, bass: 3.3 }; // 몸짓 뒤에 이어지는 시간

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  // 곡(레벨)마다 달라지는 것
  function songAt(lv) {
    return {
      every: Math.max(0.62, 2.05 * Math.pow(0.915, lv - 1)),
      charge: Math.max(2.3, 5.6 * Math.pow(0.935, lv - 1)),
      cap: Math.min(12, 4 + lv),
      stunt: Math.max(1.5, 5 * Math.pow(0.9, lv - 1)),
      both: lv >= 4 ? 2 : 1,
      band: lv === 1 ? ['guitar'] : lv === 2 ? ['guitar', 'vocal'] : ['guitar', 'vocal', 'bass'],
      sign: lv >= 3 ? 0.2 : 0,
      run: lv >= 2 ? Math.max(3.6, 10 - lv * 0.7) : 0,
      pack: lv >= 4 ? Math.min(3, 1 + Math.floor((lv - 1) / 3)) : 1,
      speed: Math.min(130, 58 + lv * 5),
      spy: lv >= 5 ? 0.35 : 0,
      dark: lv >= 6 && lv % 3 === 0,
      harm: 0.62 + (lv - 1) * 0.135,
    };
  }

  function createGame(rng = Math.random) {
    const g = {
      rng, score: 0, lv: 1, mood: CFG.mood, shells: CFG.shells, cool: 0, reload: 0, idle: 0,
      combo: 0, best: 0, hits: 0, big: 0, hype: 0, solo: 0, phase: 'intro', t: 0, time: 0, clock: 0, over: false, events: [],
      seats: SEATS.map((s, i) => ({ i, x: s.x, y: s.y, row: s.row, look: Math.floor(rng() * 6), kind: '', t: 0, max: 1, hp: 1, out: 0, duck: 0, stuck: false })),
      band: Object.keys(HOME).map(id => ({ id, act: 'home', t: 0, dir: 1, sulk: 0, col: 240 })),
      runs: [], nextBad: 1, nextStunt: 3, nextRun: 4, uid: 1,
    };
    return g;
  }

  // 멤버가 있는 자리와 크기. dt만큼 전의 자리도 물어볼 수 있다
  function where(m, ago = 0) {
    const [hx, hy] = HOME[m.id], T = STUNT[m.id], t = m.t - ago, body = { x: hx, y: hy - 50, rx: 25, ry: 44, rot: 0, air: 0 };
    if (m.act !== 'go' || t < 0) return body;
    const k = t / T;
    if (m.id === 'guitar') { // 무대 끝을 무릎으로 미끄러진다
      const a = m.dir > 0 ? 36 : 444, b = 480 - a, y = 336;
      if (k < 0.2) { const q = ease(k / 0.2); return { ...body, x: mix(hx, a, q), y: mix(hy - 50, y, q) }; }
      if (k < 0.8) { const q = (k - 0.2) / 0.6; return { x: mix(a, b, q), y, rx: 30, ry: 38, rot: -0.35 * m.dir, air: 0 }; }
      const q = ease((k - 0.8) / 0.2); return { ...body, x: mix(b, hx, q), y: mix(y, hy - 50, q) };
    }
    if (m.id === 'vocal') { // 관객석으로 몸을 던져 둥둥 떠다닌다
      const a = m.dir > 0 ? 90 : 390, b = 480 - a, y = 202;
      if (k < 0.18) { const q = k / 0.18; return { x: mix(hx, a, q), y: mix(hy - 50, y, q) - Math.sin(q * Math.PI) * 40, rx: 30, ry: 36, rot: 1.3 * m.dir * q, air: 1 }; }
      if (k < 0.84) { const q = (k - 0.18) / 0.66; return { x: mix(a, b, q), y: y + Math.sin(t * 7) * 5, rx: 44, ry: 23, rot: 1.45 * m.dir, air: 1 }; }
      const q = (k - 0.84) / 0.16; return { x: mix(b, hx, q), y: mix(y, hy - 50, q) - Math.sin(q * Math.PI) * 40, rx: 30, ry: 36, rot: 1.45 * m.dir * (1 - q), air: 1 };
    }
    // 베이스: 무대 끝에서 두 번 높이 뛴다
    if (k < 0.16) { const q = ease(k / 0.16); return { ...body, x: mix(hx, m.col, q), y: mix(hy - 50, 336, q) }; }
    if (k < 0.86) { const q = (k - 0.16) / 0.7 * 2 % 1; return { ...body, x: m.col, y: 336 - Math.sin(q * Math.PI) * 150, air: 1 }; }
    const q = ease((k - 0.86) / 0.14); return { ...body, x: mix(m.col, hx, q), y: mix(336, hy - 50, q) };
  }
  const inside = (b, x, y, pad) => { const dx = x - b.x, dy = y - b.y; return (dx / (b.rx + pad)) ** 2 + (dy / (b.ry + pad)) ** 2 < 1; };
  const covered = (g, x, y) => g.band.some(m => inside(where(m), x, y, CFG.ring));
  // 산탄 원에 걸친 멤버들. 방금 끼어든 멤버는 뺀다
  const caught = (g, x, y) => g.band.filter(m => m.act !== 'spy' && inside(where(m), x, y, CFG.ring) && inside(where(m, CFG.grace), x, y, CFG.ring));
  const blocker = (g, x, y) => caught(g, x, y)[0];

  const bads = g => g.seats.filter(s => s.kind && s.kind !== 'spy' && !s.out);
  // 그 자리에 쐈을 때 맞는 것들
  function aimAt(g, x, y) {
    const p = { x, y }, members = caught(g, x, y), up = g.seats.filter(s => !s.out);
    const seats = up.filter(s => s.kind && s.kind !== 'spy' && dist(s, p) <= CFG.spread);
    // 불량 관객 둘 이상을 노렸으면 사이에 낀 착한 관객은 알아서 숙인다. 변장한 멤버는 못 숙인다
    const near = up.filter(s => (s.kind === 'spy' || !s.kind && seats.length < 2) && dist(s, p) < CFG.fanR);
    return { members, member: members[0] || null, wall: members.some(m => inside(where(m), x, y, CFG.memberPad)), seats, runs: g.runs.filter(r => dist({ x: r.x, y: r.y }, p) <= CFG.ring), fans: near };
  }

  const emit = (g, type, o) => g.events.push({ type, ...o });
  function hurt(g, v) { if (g.solo > 0) return; g.mood = clamp(g.mood - v * songAt(g.lv).harm, 0, CFG.max); }

  function calm(s) { s.kind = ''; s.t = 0; s.hp = 1; s.stuck = false; }

  function shoot(g, x, y) {
    if (g.over || g.phase !== 'song' || g.cool > 0) return false;
    if (g.reload > 0 || (g.shells <= 0 && g.solo <= 0)) { emit(g, 'click', { x, y }); return false; }
    const free = g.solo > 0;
    if (!free) g.shells--;
    g.cool = free ? 0.15 : CFG.gap; g.idle = 0;
    const hit = aimAt(g, x, y), got = [];
    emit(g, 'shoot', { x, y, left: g.shells, solo: free });
    g.seats.forEach(s => { if (!s.kind && !s.out && dist(s, { x, y }) < CFG.spread) s.duck = 0.5; });
    let bad = 0;
    for (const m of hit.members) {
      const b = where(m); bad++;
      Object.assign(m, { act: 'home', t: 0, sulk: CFG.sulk });
      hurt(g, CFG.cost.member);
      emit(g, 'member', { id: m.id, x: b.x, y: b.y });
    }
    if (!hit.wall) { // 멤버가 바로 앞을 막으면 뒤는 안 맞는다
      for (const s of hit.fans) {
        bad++; s.duck = 0;
        const spy = s.kind === 'spy';
        if (spy) g.band[1].sulk = CFG.sulk;
        calm(s); s.out = 2.4; s.stuck = !spy;
        hurt(g, spy ? CFG.cost.member : CFG.cost.fan);
        emit(g, spy ? 'member' : 'fan', { id: 'vocal', x: s.x, y: s.y, look: s.look, spy });
      }
      for (const s of hit.seats) {
        if (--s.hp > 0) { emit(g, 'crack', { x: s.x, y: s.y }); got.push(s); continue; }
        emit(g, 'hit', { x: s.x, y: s.y, look: s.look, kind: s.kind }); got.push(s);
        calm(s); s.out = 2.2; s.stuck = true;
      }
      for (const r of hit.runs) { emit(g, 'hit', { x: r.x, y: r.y, look: r.look, kind: 'run' }); got.push(r); }
      g.runs = g.runs.filter(r => !hit.runs.includes(r));
    }
    const n = got.length;
    if (bad) { g.combo = 0; g.hype = Math.max(0, g.hype - 5); }
    else if (!n) { g.combo = 0; emit(g, 'miss', { x, y }); }
    if (n) {
      if (!bad) g.combo++;
      g.best = Math.max(g.best, g.combo); g.hits += n; g.big = Math.max(g.big, n);
      const pts = Math.round(50 * n * n * (n + 1) * (1 + Math.min(10, Math.max(0, g.combo - 1)) * 0.05) / 10) * 10;
      g.score += pts;
      g.mood = clamp(g.mood + (n > 1 ? n * 1.3 : 0), 0, CFG.max);
      emit(g, 'multi', { n, points: pts, combo: g.combo, x, y });
      if (!free && !bad) { g.hype += n; if (g.hype >= CFG.hype) soloStart(g); }
    }
    if (g.solo <= 0 && g.shells <= 0) { g.reload = CFG.reload; emit(g, 'pump', {}); }
    return true;
  }

  function soloStart(g) {
    g.hype = 0; g.solo = CFG.solo; g.shells = CFG.shells; g.reload = 0; g.nextBad = 0.1;
    g.band.forEach(m => { if (m.act === 'tell') Object.assign(m, { act: 'home', t: 0 }); });
    emit(g, 'solo', {});
  }

  // 불량 관객은 되도록 이미 있는 불량 관객 옆에 생긴다
  function addBad(g) {
    const S = songAt(g.lv), now = bads(g), solo = g.solo > 0;
    if (now.length >= (solo ? 12 : S.cap)) return;
    let pool = g.seats.filter(s => !s.kind && !s.out && !covered(g, s.x, s.y));
    const by = pool.filter(s => NEAR[s.i].some(i => g.seats[i].kind && g.seats[i].kind !== 'spy'));
    if (by.length && g.rng() < 0.5) pool = by;
    if (!pool.length) return;
    const s = pool[Math.floor(g.rng() * pool.length)], r = g.rng();
    s.kind = r < S.sign ? 'sign' : r < S.sign + (1 - S.sign) * 0.5 ? 'boo' : 'tomato';
    s.hp = s.kind === 'sign' ? 2 : 1; s.t = 0; s.stuck = false;
    s.max = S.charge * (s.kind === 'boo' ? 0.85 : 1) * (0.9 + g.rng() * 0.25);
    emit(g, 'bad', { kind: s.kind, x: s.x, y: s.y });
  }

  function stunt(g, S) {
    const busy = g.band.filter(m => m.act !== 'home').length, can = g.band.filter(m => S.band.includes(m.id) && m.act === 'home' && m.sulk <= 0);
    if (busy >= S.both || !can.length) return;
    const m = can[Math.floor(g.rng() * can.length)], seat = g.seats[m.id === 'vocal' ? 1 : 0];
    if (m.id === 'vocal' && !g.seats.some(s => s.kind === 'spy') && g.rng() < S.spy) { // 관객인 척 앉아 있기
      const free = g.seats.filter(s => !s.kind && !s.out); if (!free.length) return;
      const s = free[Math.floor(g.rng() * free.length)] || seat;
      Object.assign(s, { kind: 'spy', t: 0, max: 6, hp: 1, stuck: false }); m.act = 'spy'; m.t = 0;
      emit(g, 'spy', { x: s.x, y: s.y }); return;
    }
    m.act = 'tell'; m.t = 0; m.dir = g.rng() < 0.5 ? 1 : -1; m.col = 92 + Math.floor(g.rng() * 5) * 74;
    emit(g, 'tell', { id: m.id });
  }

  function addRun(g, S) {
    const n = 1 + Math.floor(g.rng() * S.pack), x = 70 + g.rng() * 340;
    for (let i = 0; i < n; i++) g.runs.push({ id: g.uid++, x: clamp(x + (i - (n - 1) / 2) * 52, 40, 440), y: CFG.edge, t: 0, seen: 0, look: Math.floor(g.rng() * 6), act: 'climb' });
    emit(g, 'climb', { x, y: CFG.edge, n });
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt; g.t += dt;
    g.cool = Math.max(0, g.cool - dt);
    if (g.reload > 0 && (g.reload -= dt) <= 0) { g.reload = 0; g.shells = CFG.shells; emit(g, 'ready', {}); }
    g.idle += dt;
    if (g.shells > 0 && g.shells < CFG.shells && !g.reload && g.solo <= 0 && g.idle > CFG.idle) { g.reload = CFG.reload * 0.6; g.shells = 0; emit(g, 'pump', {}); }
    for (const s of g.seats) { s.duck = Math.max(0, s.duck - dt); if (s.out > 0) s.out = Math.max(0, s.out - dt); }
    for (const m of g.band) {
      m.sulk = Math.max(0, m.sulk - dt);
      if (m.act === 'home') continue;
      m.t += dt;
      if (m.act === 'tell' && m.t >= CFG.tell) { m.act = 'go'; m.t = 0; emit(g, 'go', { id: m.id }); }
      else if (m.act === 'go' && m.t >= STUNT[m.id]) { m.act = 'home'; m.t = 0; }
      else if (m.act === 'spy' && !g.seats.some(s => s.kind === 'spy')) { m.act = 'home'; m.t = 0; }
    }
    if (g.phase === 'intro') { if (g.t >= CFG.intro) { g.phase = 'song'; g.t = 0; g.clock = 0; } return; }
    if (g.phase === 'clear') {
      if (g.t >= CFG.clear) { g.phase = 'intro'; g.t = 0; g.lv++; emit(g, 'level', { lv: g.lv }); }
      return;
    }

    const S = songAt(g.lv);
    g.clock += dt;
    if (g.solo > 0 && (g.solo -= dt) <= 0) { g.solo = 0; g.shells = CFG.shells; emit(g, 'soloEnd', {}); }
    for (const s of g.seats) {
      if (!s.kind || s.out) continue;
      if (s.kind === 'spy') { if ((s.t += dt) >= s.max) calm(s); continue; }
      if (s.kind === 'boo') hurt(g, CFG.boo * dt);
      if (g.solo > 0 || covered(g, s.x, s.y)) continue; // 멤버에게 가려진 동안은 봐준다
      if ((s.t += dt) < s.max) continue;
      s.t = 0;
      if (s.kind === 'boo') { // 야유는 옆자리로 번진다
        const near = NEAR[s.i].map(i => g.seats[i]).filter(q => !q.kind && !q.out);
        if (near.length && bads(g).length < S.cap + 3) { const q = near[Math.floor(g.rng() * near.length)]; Object.assign(q, { kind: 'boo', t: 0, max: S.charge * 1.1, hp: 1, stuck: false }); emit(g, 'spread', { x: q.x, y: q.y, from: [s.x, s.y] }); }
      } else {
        hurt(g, CFG.cost[s.kind]);
        emit(g, s.kind, { x: s.x, y: s.y, at: Math.floor(g.rng() * 3) });
      }
    }
    for (const r of g.runs) {
      const hid = covered(g, r.x, r.y);
      if (!hid) r.seen += dt; else if (r.seen < CFG.seen) continue; // 볼 틈을 준 다음에만 나아간다
      r.t += dt;
      if (r.act === 'climb') { if (r.t > 0.9) { r.act = 'run'; r.t = 0; } continue; }
      if (g.solo > 0) continue;
      const dx = CFG.mic[0] - r.x, dy = CFG.mic[1] - r.y, d = Math.hypot(dx, dy), v = S.speed * (hid ? 0.35 : 1);
      if (d < 26) { if (r.seen < CFG.seen) continue; r.done = true; hurt(g, CFG.cost.steal); g.combo = 0; emit(g, 'steal', { x: r.x, y: r.y }); continue; }
      r.x += dx / d * v * dt; r.y += dy / d * v * dt;
    }
    g.runs = g.runs.filter(r => !r.done);

    if (g.mood <= 0) { g.over = true; emit(g, 'over', {}); return; }
    if (g.clock >= CFG.song && g.solo <= 0) {
      const bonus = Math.round(g.mood) * 10;
      g.score += bonus; g.phase = 'clear'; g.t = 0; g.mood = clamp(g.mood + 16, 0, CFG.max);
      g.seats.forEach(calm); g.runs = []; g.shells = CFG.shells; g.reload = 0;
      g.band.forEach(m => { m.act = 'home'; m.t = m.sulk = 0; });
      g.nextBad = 0.6; g.nextStunt = 2.2; g.nextRun = 4;
      emit(g, 'clear', { points: bonus });
      return;
    }
    if ((g.nextBad -= dt) <= 0) { addBad(g); g.nextBad = g.solo > 0 ? 0.2 : S.every * (0.7 + g.rng() * 0.6); }
    if (g.solo <= 0) {
      if ((g.nextStunt -= dt) <= 0) { stunt(g, S); g.nextStunt = S.stunt * (0.8 + g.rng() * 0.5); }
      if (S.run && (g.nextRun -= dt) <= 0) { addRun(g, S); g.nextRun = S.run * (0.8 + g.rng() * 0.4); }
    }
  }

  const api = { CFG, SEATS, NEAR, HOME, STUNT, songAt, createGame, where, covered, caught, blocker, aimAt, bads, shoot, step, addBad, addRun, soloStart };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
