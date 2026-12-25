// 판정 로직 (DOM 없이 동작). 브라우저에서는 window.Logic, Node에서는 module.exports.
(function (root) {
  'use strict';

  // 밸런스 수치는 전부 여기. 시간은 초, 박자 무늬는 한 마디를 여덟 칸(또는 열여섯 칸)으로 적는다
  const CFG = {
    w: 480, h: 640,
    bpm: 100, bpmUp: 6, bpmMax: 196,
    lead: 1.7, leadMin: 1.0, leadDown: 0.06, // 물고기가 내려오는 시간. 레벨마다 짧아진다
    perfect: 0.055, good: 0.125, goodMin: 0.08, goodDown: 0.003, early: 0.2, // 이만큼 이르면 헛친 것으로 본다
    pair: 0.09,                              // 두 북을 같이 친 것으로 보는 차이
    mood: 60, max: 100, gain: { perfect: 2.2, good: 1 }, gainDown: 0.93, loss: 11, lossUp: 1, lossMax: 26,
    points: { perfect: 100, good: 50, roll: 20, echo: 500 },
    layers: [8, 20, 36, 56, 80],             // 연속이 여기까지 이어지면 악기가 하나씩 늘어난다
    bars: 8,
  };
  // x: 친다, 2: 두 북 같이, r: 연타 시작(-가 이어짐). 쉬운 것부터
  const EASY = ['x.x.x.x.', 'x...x...', 'x.x.x...', 'x...x.x.'];
  const MID = ['x.xxx.x.', 'x.x.xxx.', 'xxx.x...', 'x.x.2...', '2...x.x.', 'xxx.xxx.'];
  const HARD = ['x..x..x.', '..x.x.xx', 'x.xx.xx.', 'xxxxx.x.', '2..x..2.', '.x.x.xx.', 'xxxxxxx.'];
  const FAST = ['x.xxx.x.x...x...', 'xxx.x.x.xxx.x...', 'x...xxx.x...xxx.', 'x.x.xxx.x.xxx...', 'xxxxx...2...x...'];
  const ROLL = ['r---x.x.', 'r-----2.'];
  const ECHO = [['x.x.x...', 'x...x.x.', 'x.x.....'], ['x.xxx...', 'xxx.x...', 'x..x..x.', 'x.x.xx..'], ['xx.xx.x.', 'x.xx.xx.', 'xxx.xxx.', '2.x..xx.']];

  const bpmAt = lv => Math.min(CFG.bpmMax, CFG.bpm + CFG.bpmUp * (lv - 1));
  const leadAt = lv => Math.max(CFG.leadMin, CFG.lead - CFG.leadDown * (lv - 1));

  const goodAt = lv => Math.max(CFG.goodMin, CFG.good - CFG.goodDown * Math.max(0, lv - 1));

  function createGame(rng = Math.random) {
    const g = {
      rng, time: 0, lv: 0, end: 0, sections: [], notes: [], press: null, nextId: 1, made: 0, failed: 0, bar: null,
      score: 0, combo: 0, bestCombo: 0, layers: 0, mood: CFG.mood, hits: 0, perfects: 0, misses: 0, echoes: 0, over: false, events: [],
    };
    section(g);
    return g;
  }

  // 레벨 하나 = 여덟 마디. 뒤쪽 두 마디(또는 네 마디)는 꼬마 문어 따라 치기
  function section(g) {
    const lv = ++g.made, beat = 60 / bpmAt(lv), start = g.end, pick = a => a[Math.floor(g.rng() * a.length)];
    const bar = beat * 4, s = { lv, start, beat, ink: lv >= 5 && lv % 2 === 1, bars: [] }, echoes = lv >= 4 ? 2 : 1;
    let side = g.rng() < 0.5 ? 'L' : 'R', same = 0;
    const next = quick => { // 빠른 박자는 번갈아, 느린 박자는 같은 쪽이 셋까지
      if (quick || same >= 2 || g.rng() < 0.55) { side = side === 'L' ? 'R' : 'L'; same = 0; } else same++;
      return side;
    };
    const lay = (pat, at, more) => {
      const cell = bar / pat.length, out = [];
      let last = -9;
      for (let i = 0; i < pat.length; i++) {
        const c = pat[i], t = at + i * cell;
        if (c === 'x' || c === '2') { out.push(Object.assign({ id: g.nextId++, t, side: c === '2' ? 'B' : next(cell * (i - last) < 0.26), kind: 'tap' }, more)); last = i; }
        if (c === 'r') { let k = i; while (pat[k + 1] === '-') k++; out.push({ id: g.nextId++, t, end: at + (k + 0.4) * cell, side: 'B', kind: 'roll', n: 0 }); }
      }
      return out;
    };
    for (let i = 0; i < CFG.bars; i++) {
      const at = start + i * bar, echo = CFG.bars - i <= echoes * 2;
      if (echo) {
        if ((CFG.bars - i) % 2) continue; // 대답 마디는 부르는 마디에서 함께 만든다
        const pat = pick(ECHO[lv < 3 ? 0 : lv < 6 ? 1 : 2]), group = g.nextId++;
        const call = lay(pat, at, {}).map(n => ({ t: n.t, side: n.side, done: false }));
        s.bars.push({ kind: 'call', t: at, call, group }, { kind: 'echo', t: at + bar, call, group });
        call.forEach((n, k) => g.notes.push({ id: g.nextId++, t: n.t + bar, side: n.side, kind: 'tap', echo: group, last: k === call.length - 1 }));
        continue;
      }
      let pool = lv === 1 ? EASY : lv === 2 ? EASY.concat(MID) : lv < 5 ? MID : lv < 8 ? MID.concat(HARD, HARD) : HARD;
      if (lv >= 6 && bpmAt(lv) < 150 && g.rng() < 0.3) pool = FAST;
      if (lv >= 3 && i === 3) pool = ROLL;
      const pat = lv === 1 && i === 0 ? '........' : pick(pool); // 맨 처음 한 마디는 준비
      s.bars.push({ kind: 'fish', t: at });
      g.notes.push(...lay(pat, at, {}));
    }
    g.sections.push(s);
    g.end = start + bar * CFG.bars;
  }
  const sectionAt = (g, t = g.time) => g.sections.filter(s => s.start <= t).pop() || g.sections[0];
  const barAt = (g, t = g.time) => { const s = sectionAt(g, t); return s.bars.filter(b => b.t <= t).pop() || s.bars[0]; };

  function land(g, n, off) {
    const rank = Math.abs(off) <= CFG.perfect ? 'perfect' : 'good';
    g.notes.splice(g.notes.indexOf(n), 1);
    g.combo++; g.hits++; g.bestCombo = Math.max(g.bestCombo, g.combo);
    if (rank === 'perfect') g.perfects++;
    const layers = CFG.layers.filter(c => g.combo >= c).length;
    if (layers > g.layers) { g.layers = layers; g.events.push({ type: 'layer', n: layers }); }
    const points = CFG.points[rank] * (1 + g.layers);
    g.score += points;
    g.mood = Math.min(CFG.max, g.mood + CFG.gain[rank] * Math.pow(CFG.gainDown, g.lv - 1));
    g.events.push({ type: 'hit', rank, off, side: n.side, points, combo: g.combo, echo: !!n.echo });
    if (n.echo && n.last && !g.notes.some(q => q.echo === n.echo) && g.failed !== n.echo) { const bonus = CFG.points.echo * (1 + g.layers); g.score += bonus; g.echoes++; g.events.push({ type: 'echo', points: bonus }); }
  }
  function miss(g, n, why) {
    g.notes.splice(g.notes.indexOf(n), 1);
    if (n.echo) g.failed = n.echo;
    g.combo = 0; g.misses++;
    if (g.layers) { g.layers--; g.combo = g.layers ? CFG.layers[g.layers - 1] : 0; } // 악기는 하나만 빠지고, 거기서부터 다시 쌓는다
    g.mood -= Math.min(CFG.lossMax, CFG.loss + CFG.lossUp * (g.lv - 1));
    g.events.push({ type: 'miss', why, side: n.side, echo: !!n.echo });
    if (g.mood <= 0) { g.mood = 0; g.over = true; g.events.push({ type: 'over' }); }
  }

  // side: 'L' | 'R' | 'B'(두 북 같이)
  function hit(g, side) {
    if (g.over) return;
    g.events.push({ type: 'drum', side });
    const roll = g.notes.find(n => n.kind === 'roll' && g.time >= n.t - goodAt(g.lv) && g.time <= n.end + 0.05);
    if (roll) { roll.n++; const points = CFG.points.roll * (1 + g.layers); g.score += points; g.events.push({ type: 'roll', n: roll.n, points, side }); return; }
    const n = g.notes.filter(q => q.kind === 'tap').sort((a, b) => a.t - b.t).find(q => q.t - g.time < CFG.early && g.time - q.t <= goodAt(g.lv));
    if (!n) { g.press = null; return; } // 칠 것이 없을 때는 그냥 북소리
    const off = g.time - n.t;
    if (n.side === 'B' && side !== 'B') { // 두 손을 차례로 짚어도 된다
      const p = g.press;
      if (p && p.id === n.id && p.side !== side && g.time - p.t <= CFG.pair) { g.press = null; if (-off > goodAt(g.lv)) miss(g, n, 'early'); else land(g, n, off); } else g.press = { id: n.id, side, t: g.time };
      return;
    }
    if (-off > goodAt(g.lv)) miss(g, n, 'early');
    else if (n.side !== side) miss(g, n, 'side');
    else land(g, n, off);
  }

  function step(g, dt) {
    if (g.over) return;
    g.time += dt;
    if (g.end - g.time < 5) section(g);
    const s = sectionAt(g);
    if (s.lv !== g.lv) { g.lv = s.lv; g.events.push({ type: 'level', lv: g.lv }); }
    const bar = barAt(g);
    if (bar !== g.bar) { g.bar = bar; if (bar.kind !== 'fish') g.events.push({ type: bar.kind === 'call' ? 'listen' : 'follow' }); }
    if (bar.kind === 'call') bar.call.forEach(n => { if (!n.done && g.time >= n.t) { n.done = true; g.events.push({ type: 'call', side: n.side }); } });
    for (const n of g.notes.slice()) {
      if (g.over) return;
      if (n.kind === 'roll') { if (g.time > n.end + 0.05) { g.notes.splice(g.notes.indexOf(n), 1); g.events.push({ type: 'rolled', n: n.n }); } } else if (g.time - n.t > goodAt(g.lv)) miss(g, n, 'late');
    }
    while (g.sections.length > 1 && g.sections[1].start < g.time - 2) g.sections.shift();
  }

  const api = { CFG, bpmAt, goodAt, leadAt, createGame, step, hit, sectionAt, barAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
