// 손그림 느낌의 캔버스 렌더링
(function () {
  'use strict';

  const INK = '#5b3a32';
  const TAU = Math.PI * 2;
  let ctx, boil = 0, dpr = 1;

  // 선이 살짝 떨리는 낙서 느낌
  const jit = (i, seed, amp) => Math.sin(i * 12.9898 + seed * 78.233 + boil * 37.7) * amp;

  function paint(fill, line = 4) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke(); }
  }

  function smooth(pts) {
    const n = pts.length;
    const mid = i => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
    ctx.beginPath();
    ctx.moveTo(...mid(n - 1));
    for (let i = 0; i < n; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], ...mid(i));
    ctx.closePath();
  }

  function oval(x, y, rx, ry, fill, line = 4, seed = 1) {
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU, w = jit(i, seed, Math.min(2.2, rx * 0.05));
      pts.push([x + Math.cos(a) * (rx + w), y + Math.sin(a) * (ry + w)]);
    }
    smooth(pts);
    paint(fill, line);
  }

  function poly(pts, fill, line = 4, seed = 1) {
    ctx.beginPath();
    pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0] + jit(i, seed, 0.9), p[1] + jit(i, seed + 3, 0.9)));
    ctx.closePath();
    paint(fill, line);
  }

  function stroke(points, width, color = INK) {
    ctx.beginPath();
    points.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function text(str, x, y, size, color) {
    ctx.font = `900 ${size}px "Jua","Malgun Gothic",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.22;
    ctx.strokeStyle = INK;
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function roundBox(x, y, w, h, r, fill, line = 4) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y + jit(1, 2, 1), x + w, y + h, r);
    ctx.arcTo(x + w + jit(2, 2, 1), y + h, x, y + h, r);
    ctx.arcTo(x, y + h + jit(3, 2, 1), x, y, r);
    ctx.arcTo(x + jit(4, 2, 1), y, x + w, y, r);
    ctx.closePath();
    paint(fill, line);
  }

  function heart(x, y, r, color, line = 2.5) {
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r * 0.9, y - r * 1.4, x, y - r * 0.4);
    ctx.bezierCurveTo(x + r * 0.9, y - r * 1.4, x + r * 1.9, y - r * 0.2, x, y + r);
    ctx.closePath();
    paint(color, line);
  }

  function star(x, y, r, color = '#ffe14d', line = 3, rot = 0) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU - Math.PI / 2 + rot, q = i % 2 ? r * 0.52 : r;
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]);
    }
    poly(pts, color, line, 2);
  }

  const dot = (x, y, r, color, q = r) => oval(x, y, r, q, color, 0, 1);

  const RED = '#f0705f';
  // 뽁뽁이. rot 0이면 고무가 오른쪽을 본다
  function plunger(x, y, rot = 0, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    stroke([[-30, 0], [-4, 0]], 9); stroke([[-30, 0], [-4, 0]], 4, '#f3c98b');
    ctx.beginPath(); ctx.moveTo(-6, -5); ctx.quadraticCurveTo(2, -7, 7, -13); ctx.lineTo(10, -13); ctx.lineTo(10, 13); ctx.lineTo(7, 13); ctx.quadraticCurveTo(2, 7, -6, 5); ctx.closePath(); paint(RED, 3.2);
    ctx.restore();
  }
  function tomato(x, y, r, rot = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); oval(0, 0, r, r * 0.9, '#ff6a55', 3.2, 2); star(0, -r * 0.7, r * 0.6, '#7fc26a', 2.2, 0.3); dot(-r * 0.35, -r * 0.1, r * 0.2, '#ffc2b5'); ctx.restore(); }

  // 관객 여섯 가지: [털, 귀 안쪽, 귀 모양]
  const FANS = [['#f3efe9', '#ffc7d2', 'round'], ['#ffdfe4', '#ffb3c1', 'flop'], ['#a9db8b', '#fff', 'eye'], ['#ffe27a', '#ffb347', 'tuft'], ['#e8c39a', '#b98a63', 'long'], ['#bcd3ea', '#93b3d3', 'horn']];
  const STICK = ['#ff9ecb', '#8fd6f0', '#fff27a', '#b9f0a0', '#d0b8ff', '#ffc08a'];
  function ears(kind, c, q) {
    if (kind === 'round') for (const d of [-1, 1]) { oval(d * 17, -19, 11, 11, c, 3.4, 1); dot(d * 17, -19, 6, q); }
    if (kind === 'flop') for (const d of [-1, 1]) poly([[d * 8, -20], [d * 25, -29], [d * 23, -9]], q, 3.4, 1);
    if (kind === 'eye') for (const d of [-1, 1]) oval(d * 13, -21, 9, 9, c, 3.4, 1);
    if (kind === 'tuft') { stroke([[-3, -23], [-7, -34]], 4); stroke([[2, -23], [4, -35]], 4); }
    if (kind === 'long') for (const d of [-1, 1]) oval(d * 24, -5, 8, 16, q, 3.4, 1);
    if (kind === 'horn') for (const d of [-1, 1]) poly([[d * 7, -22], [d * 15, -36], [d * 20, -17]], '#fff3c4', 3.2, 1);
  }
  function eyes(mood, y = -3, gap = 9) {
    for (const d of [-1, 1]) {
      const X = d * gap;
      if (mood === 'joy') stroke([[X - 5, y + 2], [X, y - 4], [X + 5, y + 2]], 3.2);
      else if (mood === 'shut') stroke([[X - 5, y - 1], [X, y + 3], [X + 5, y - 1]], 3.2);
      else if (mood === 'dizzy') { stroke([[X - 4, y - 4], [X + 4, y + 4]], 3.2); stroke([[X + 4, y - 4], [X - 4, y + 4]], 3.2); }
      else { dot(X, y, 3.6, INK, 4.6); dot(X + 1, y - 2, 1.3, '#fff'); }
      if (mood === 'mad') stroke([[X - d * 6, y - 5], [X + d * 6, y - 11]], 4.2);
      if (mood === 'sad') stroke([[X - d * 5, y - 10], [X + d * 5, y - 6]], 3);
    }
  }
  function mouth(mood, y = 8, open = 1) {
    if (mood === 'joy') { ctx.beginPath(); ctx.moveTo(-7, y - 2); ctx.quadraticCurveTo(0, y + 13 * open, 7, y - 2); ctx.closePath(); paint('#e8707c', 3); }
    else if (mood === 'mad') stroke([[-6, y + 4], [0, y], [6, y + 4]], 3.4);
    else if (mood === 'boo' || mood === 'dizzy') oval(0, y + 3, 5.5, 6 * open, '#b8505a', 3, 1);
    else if (mood === 'sad') stroke([[-5, y + 4], [0, y + 1], [5, y + 4]], 3);
    else stroke([[-5, y], [0, y + 4], [5, y]], 3);
  }
  // 관객 한 명. kind: '' 착함 | boo | tomato | sign | spy, heat: 화난 정도 0~1
  function fan(x, y, look, { kind = '', heat = 0, duck = 0, stuck = false, pop = 1, hp = 2, t = 0, size = 1, face = '' } = {}) {
    if (kind === 'spy') { spy(x, y, t, size * pop); return; }
    const bad = !!kind, [c, q, ear] = FANS[look % 6], hop = bad ? 0 : Math.abs(Math.sin(t * 4.4 + x * 0.05)) * 6;
    ctx.save(); ctx.translate(x + (bad ? Math.sin(t * 46) * heat * 2.6 : 0), y + duck * 24 - hop * (1 - duck) + (1 - pop) * 40); ctx.scale(size, size * (1 - duck * 0.3));
    oval(0, 34, 21, 18, bad ? '#8a6f9e' : STICK[(look + 2) % 6], 3.6, 1); // 옷
    if (!bad && !duck) { // 응원봉
      const a = Math.sin(t * 4.4 + x) * 0.35 + 0.35; ctx.save(); ctx.translate(21, 26); ctx.rotate(a); stroke([[0, 0], [0, -20]], 9); stroke([[0, 0], [0, -20]], 4, c); stroke([[0, -23], [0, -40]], 11); stroke([[0, -23], [0, -40]], 6, STICK[look % 6]); ctx.restore();
    }
    ears(ear, bad ? mixRed(c, 0.35 + heat * 0.4) : c, q);
    oval(0, 0, 25, 23, bad ? mixRed(c, 0.35 + heat * 0.4) : c, 3.8, look);
    if (look % 6 === 1) { oval(0, 5, 7, 5, q, 2.6, 1); dot(-2.4, 5, 1.3, INK); dot(2.4, 5, 1.3, INK); }
    if (look % 6 === 3) poly([[-5, 3], [5, 3], [0, 9]], '#ff9d3c', 2.6, 1);
    const low = look % 6 === 1 || look % 6 === 3 ? 13 : 8, m = face || (duck ? 'shut' : bad ? 'mad' : 'joy');
    eyes(m, -4);
    if (!duck && !(kind === 'boo')) mouth(m === 'shut' ? '' : m, low, 0.8);
    if (!bad) for (const d of [-1, 1]) dot(d * 17, 5, 4, 'rgba(255,100,115,.4)', 3);
    if (bad && Math.sin(t * 9 + x) > -0.2) { ctx.save(); ctx.translate(17, -19); stroke([[-5, -2], [-1, -1], [-2, -6]], 3, '#e2402f'); stroke([[5, 1], [1, 1], [2, 6]], 3, '#e2402f'); ctx.restore(); }
    if (kind === 'boo') { // 확성기
      poly([[-4, 6], [4, 6], [15, 24], [-15, 24]], '#ffb35c', 3.4, 1); oval(0, 24, 15, 6, '#fff0cf', 3, 1);
      for (let i = 0; i < 2; i++) { const k = (t * 1.6 + i / 2) % 1; ctx.globalAlpha *= 1 - k; stroke([[-13 - k * 12, 32 + k * 10], [0, 38 + k * 13], [13 + k * 12, 32 + k * 10]], 3.4, '#8c5fb8'); ctx.globalAlpha /= 1 - k || 1; }
    }
    if (kind === 'tomato') { const up = Math.min(1, heat * 1.4); stroke([[20, 28], [27, 8 - up * 22]], 11); stroke([[20, 28], [27, 8 - up * 22]], 5, c); tomato(28, -4 - up * 24, 10 + heat * 3, Math.sin(t * 8) * 0.2); }
    if (kind === 'sign') {
      stroke([[-19, 34], [-19, -30]], 7); stroke([[-19, 34], [-19, -30]], 3, '#f3c98b'); stroke([[19, 34], [19, -30]], 7); stroke([[19, 34], [19, -30]], 3, '#f3c98b');
      roundBox(-31, -61, 62, 34, 6, '#fffdf8', 3.6); text(hp > 1 ? '별로!' : '별…', 0, -44, 17, '#ff8a7a');
      if (hp < 2) { stroke([[-8, -60], [2, -50], [-5, -42], [6, -29]], 3); }
    }
    if (stuck) plunger(0, -20, Math.PI / 2, 0.72);
    ctx.restore();
  }
  function mixRed(hex, k) { const n = i => parseInt(hex.length < 5 ? hex[i + 1] + hex[i + 1] : hex.slice(1 + i * 2, 3 + i * 2), 16), to = [238, 106, 96]; return `rgb(${[0, 1, 2].map(i => Math.round(n(i) + (to[i] - n(i)) * k)).join()})`; }

  // 밴드: 고양이 보컬, 여우 기타, 곰 베이스
  const BAND = { vocal: ['#ffd98a', '#fff3d6', '#ff8fb0'], guitar: ['#ff9f5e', '#fff0de', '#7cc8e8'], bass: ['#b98a68', '#ecd2b4', '#a7d67c'] };
  function bandHead(id, mood, t) {
    const [c, q] = BAND[id];
    if (id === 'bass') for (const d of [-1, 1]) { oval(d * 20, -20, 10, 10, c, 3.8, 1); dot(d * 20, -20, 5, q); }
    else for (const d of [-1, 1]) { poly([[d * 7, -22], [d * 24, -40], [d * 27, -10]], c, 3.8, 1); poly([[d * 14, -23], [d * 22, -32], [d * 23, -17]], q, 0, 1); }
    oval(0, 0, 29, 26, c, 4, 1);
    if (id === 'guitar') { oval(-15, 9, 11, 9, q, 0, 1); oval(15, 9, 11, 9, q, 0, 1); } else oval(0, 9, 13, 9, q, 0, 1);
    if (id === 'vocal') { stroke([[-4, -25], [-4, -17]], 3.4); stroke([[4, -25], [4, -17]], 3.4); for (const d of [-1, 1]) stroke([[d * 20, 7], [d * 33, 5]], 2.4); }
    if (id === 'bass') { roundBox(-19, -10, 15, 11, 4, INK, 0); roundBox(4, -10, 15, 11, 4, INK, 0); stroke([[-6, -6], [6, -6]], 3); if (mood === 'sad') stroke([[-10, 6], [-10, 14]], 4, '#8fd6f0'); }
    else eyes(mood === 'sing' ? 'joy' : mood, -4, 11);
    dot(0, 5, 3.6, INK, 2.6); mouth(mood === 'sing' ? 'joy' : mood, 11, mood === 'sing' ? 0.7 + Math.sin(t * 13) * 0.4 : 0.6);
    for (const d of [-1, 1]) dot(d * 20, 5, 4.4, 'rgba(255,100,115,.4)', 3.2);
  }
  function axe(kind, t) { // 기타와 베이스
    ctx.save(); ctx.rotate(-0.42); const bass = kind === 'bass';
    stroke([[8, 0], [bass ? 56 : 46, 0]], 10); stroke([[8, 0], [bass ? 56 : 46, 0]], 5, '#c98d5a'); roundBox(bass ? 52 : 42, -7, 12, 14, 3, '#fff0de', 3);
    if (bass) { oval(-10, 0, 21, 15, '#8fb5f0', 3.8, 1); } else poly([[-30, -16], [-10, -7], [8, -11], [10, 9], [-8, 7], [-25, 19], [-17, 1]], '#ff6f7d', 3.8, 1);
    dot(-8, 0, 4, '#fffdf8'); stroke([[-15, Math.sin(t * 40) * 0.8], [bass ? 52 : 42, 0]], 1.4, '#fffdf8'); ctx.restore();
  }
  // x, y는 몸 한가운데. act: home | tell | go | sulk, rot: 기울기
  function member(id, x, y, { act = 'home', rot = 0, t = 0, stuck = false, size = 1, k = 0 } = {}) {
    const [c, , cloth] = BAND[id], sad = act === 'sulk', hop = act === 'home' ? Math.abs(Math.sin(t * 6 + x)) * 5 : act === 'tell' ? Math.abs(Math.sin(t * 22)) * 7 : 0, slide = act === 'go' && id === 'guitar', surf = act === 'go' && id === 'vocal';
    ctx.save(); ctx.translate(x, y - hop); ctx.scale(size, size); ctx.rotate(rot + (act === 'home' ? Math.sin(t * 6 + x) * 0.05 : 0)); if (act === 'tell') ctx.scale(1 + Math.sin(t * 22) * 0.05, 1 - Math.sin(t * 22) * 0.05);
    const legs = slide ? [[-10, 24, -26, 40], [10, 24, -4, 42]] : [[-9, 26, -12, 45], [9, 26, 12, 45]];
    legs.forEach(([a, b, d, e]) => { stroke([[a, b], [d, e]], 13); stroke([[a, b], [d, e]], 6, c); });
    if (id !== 'bass') { const w = Math.sin(t * 7) * 6; stroke([[-14, 26], [-32, 22], [-37, 6 + w]], 12); stroke([[-14, 26], [-32, 22], [-37, 6 + w]], 6, c); }
    oval(0, 18, 19, 18, cloth, 4, 1);
    if (sad) { stroke([[-16, 12], [-4, 22], [10, 18]], 11); stroke([[-16, 12], [-4, 22], [10, 18]], 5, c); }
    else if (surf) for (const d of [-1, 1]) { stroke([[d * 15, 10], [d * 32, -10]], 12); stroke([[d * 15, 10], [d * 32, -10]], 6, c); }
    else if (id === 'vocal') { stroke([[14, 12], [27, 6], [18, -4]], 12); stroke([[14, 12], [27, 6], [18, -4]], 6, c); }
    ctx.save(); ctx.translate(0, -16); ctx.rotate(slide ? -0.2 : 0); bandHead(id, sad ? 'sad' : act === 'go' || act === 'tell' || id === 'vocal' ? 'sing' : 'joy', t); ctx.restore();
    if (id === 'vocal' && !sad && !surf) mic(16, 0, -0.6);
    if (id !== 'vocal') { ctx.save(); ctx.translate(0, 21); if (act === 'tell') ctx.rotate(-0.8); axe(id, sad ? 0 : t); ctx.restore(); if (!sad) { const w = Math.sin(t * 24) * 5; oval(-10, 20 + w, 6, 6, c, 3.2, 1); } }
    if (stuck) plunger(0, -36, Math.PI / 2, 0.85);
    ctx.restore();
    if (act === 'tell') { const s = 1 + Math.sin(t * 20) * 0.12; text('!', x, y - 74, 40 * s, '#fff27a'); }
    if (sad) { ctx.save(); ctx.translate(x + 26, y - 58); for (const q of [0, 1.57, 3.14, 4.71]) { ctx.rotate(1.57); stroke([[3, 8], [3, 3], [8, 3]], 3.4, '#e2402f'); } ctx.restore(); }
  }
  function mic(x, y, rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); stroke([[0, 0], [0, 16]], 9); stroke([[0, 0], [0, 16]], 4, '#8c7a86'); oval(0, -3, 7, 7, '#e9e3ef', 3, 1); ctx.restore(); }
  function micStand(x, y, shake = 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(shake); stroke([[0, 0], [0, -46]], 7); stroke([[0, 0], [0, -46]], 3, '#e9e3ef'); oval(0, 2, 16, 5, '#8c7a86', 3.2, 1); mic(0, -52, 0.5); ctx.restore(); }
  // 변장한 보컬: 고양이 귀와 코주부 안경으로 알아본다
  function spy(x, y, t, size) {
    ctx.save(); ctx.translate(x, y - Math.abs(Math.sin(t * 5)) * 5); ctx.scale(size * 0.86, size * 0.86);
    oval(0, 38, 22, 18, '#c9b28f', 3.8, 1); bandHead('vocal', '', t);
    for (const d of [-1, 1]) { oval(d * 12, -4, 10, 9, 'rgba(255,255,255,.75)', 4, 1); dot(d * 12 + Math.sin(t * 3) * 4, -4, 3.2, INK); }
    oval(0, 5, 6, 8, '#ffb9a0', 3, 1); poly([[-17, 14], [0, 10], [17, 14], [11, 20], [0, 16], [-11, 20]], INK, 0, 1); mic(27, 24, 0.2);
    ctx.restore();
  }
  // 무대로 뛰어드는 관객
  function runner(x, y, look, { act = 'run', t = 0, k = 1 } = {}) {
    const [c, q, ear] = FANS[look % 6], r = mixRed(c, 0.55);
    ctx.save(); ctx.translate(x, y);
    if (act === 'climb') { ctx.beginPath(); ctx.rect(-50, -80, 100, 92); ctx.clip(); ctx.translate(0, 44 - k * 40); }
    else { ctx.translate(0, -Math.abs(Math.sin(t * 15)) * 7); ctx.rotate(Math.sin(t * 15) * 0.1); for (const d of [-1, 1]) { const w = Math.sin(t * 15 + d) * 8; stroke([[d * 8, 30], [d * 8 + w, 45]], 12); stroke([[d * 8, 30], [d * 8 + w, 45]], 5, r); } }
    for (const d of [-1, 1]) { const p = [[d * 15, 20], [d * 31, act === 'climb' ? 12 : -4 + Math.sin(t * 15) * 5 * d]]; stroke(p, 12); stroke(p, 6, r); }
    oval(0, 22, 19, 17, '#8a6f9e', 3.8, 1); ears(ear, r, q); oval(0, -4, 25, 23, r, 4, look); eyes('mad', -8); mouth('joy', 4, 1);
    ctx.restore();
    if (act === 'climb') text('!', x, y - 52, 34 * (1 + Math.sin(t * 24) * 0.12), '#ff8a7a');
  }
  // 드럼 치는 문어
  function drummer(x, y, t, beat = 0) {
    ctx.save(); ctx.translate(x, y); oval(0, -34 - beat * 4, 24, 24, '#c9a6ee', 4, 1); eyes('joy', -36, 9); mouth('joy', -25, 0.6);
    for (const d of [-1, 1]) { const a = beat * (Math.sin(t * 3) * d > 0 ? 1 : 0.3); stroke([[d * 20, -20], [d * 34, -30 + a * 18]], 11); stroke([[d * 20, -20], [d * 34, -30 + a * 18]], 5, '#c9a6ee'); oval(d * 42, -14, 17, 6, '#ffe27a', 3.4, 1); stroke([[d * 42, -12], [d * 42, 14]], 4); }
    oval(0, 4, 27, 25, '#fffdf8', 4, 1); oval(0, 4, 27 - beat * 5, 25 - beat * 5, '#ff9ab0', 3, 1); star(0, 4, 12, '#fff27a', 3); ctx.restore();
  }
  // 건반 치는 펭귄. (x, y)는 건반 한가운데
  function pianist(x, y, t, beat = 0, sad = false) {
    const c = '#5f6f9c', sway = sad ? 0 : Math.sin(t * 3) * 0.09;
    ctx.save(); ctx.translate(x, y);
    for (const d of [-1, 1]) { stroke([[d * 26, 14], [-d * 20, 40]], 8); stroke([[d * 26, 14], [-d * 20, 40]], 3.4, '#e9e3ef'); }
    ctx.save(); ctx.rotate(sway);
    oval(0, -8, 23, 22, c, 4, 1); oval(0, -4, 14, 16, '#fffdf8', 0, 1);
    ctx.save(); ctx.translate(0, -36 - beat * 4);
    oval(0, 0, 25, 23, c, 4, 1); for (const d of [-1, 1]) oval(d * 8, 3, 11, 13, '#fffdf8', 0, 1);
    eyes(sad ? 'sad' : 'joy', -1, 9); poly([[-6, 5], [6, 5], [0, 12]], '#ffb347', 2.8, 1); for (const d of [-1, 1]) dot(d * 16, 8, 4, 'rgba(255,100,115,.45)', 3);
    poly([[-13, -20], [-8, -36], [12, -33], [13, -19]], '#ff8fb0', 3.6, 1); stroke([[-20, -18], [19, -17]], 7); stroke([[-20, -18], [19, -17]], 3, '#fff27a'); // 모자
    ctx.restore();
    poly([[0, -13], [-10, -19], [-10, -7]], '#f0705f', 2.8, 1); poly([[0, -13], [10, -19], [10, -7]], '#f0705f', 2.8, 1); // 나비넥타이
    ctx.restore();
    roundBox(-39, 0, 78, 20, 5, '#ff9ecb', 4); roundBox(-34, 4, 68, 13, 2, '#fffdf8', 2.4);
    for (let i = 1; i < 9; i++) { const q = -34 + i * 7.55; stroke([[q, 5], [q, 16]], 1.6); if (i !== 3 && i !== 7) stroke([[q, 5], [q, 10]], 4.4); }
    for (const d of [-1, 1]) { const hit = sad ? 0 : Math.max(0, Math.sin(t * 13 + d * 1.6)), q = d * 17 + (sad ? 0 : Math.sin(t * 2.3 + d) * 8); stroke([[d * 20, -14], [q, 5 - hit * 9]], 13); stroke([[d * 20, -14], [q, 5 - hit * 9]], 6, c); }
    if (!sad) for (let i = 0; i < 2; i++) { const k = (t * 0.55 + i / 2) % 1; ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 2); ctx.translate((i ? 30 : -30) + Math.sin(k * 6) * 4, -30 - k * 34); stroke([[4, 0], [4, -13], [10, -10]], 3); dot(0, 1, 4.6, INK, 3.6); ctx.restore(); }
    ctx.restore();
  }
  // 뽁뽁이 샷건. (x, y)를 축으로 돌고, open이면 꺾여서 장전 중
  function gun(x, y, rot, { load = 2, kick = 0, pump = 0, solo = false, s = 1, t = 0 } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s); ctx.translate(-kick * 16, 0);
    poly([[-44, -2], [-12, -9], [-10, 9], [-26, 12], [-42, 22]], '#d99a63', 4, 1); // 개머리판
    for (const d of [-1, 1]) { if (load > (d + 1) / 2) plunger(82, d * 8, 0, 0.72); roundBox(-12, d * 8 - 7, 78, 14, 5, solo ? ['#ff9ecb', '#fff27a', '#8fd6f0'][Math.floor(t * 12 + d + 1) % 3] : '#8fd6c0', 3.8); }
    roundBox(12 + 18 * (1 - pump), -13, 27, 26, 7, '#ffb35c', 4); star(-2, 0, 7, '#fff27a', 2.4); // 앞뒤로 당기는 손잡이
    ctx.restore();
  }
  // 샷건 담당 토끼. 뒷모습과 옆얼굴이 살짝 보인다
  function bunny(x, y, rot, { load = 2, kick = 0, pump = 0, solo = false, t = 0, mood = '', front = false } = {}) {
    const side = Math.cos(rot) < 0 ? -1 : 1, bob = Math.abs(Math.sin(t * 6)) * 3;
    ctx.save(); ctx.translate(x - (front ? 0 : 20), y + kick * 8 - bob);
    for (const d of [-1, 1]) { ctx.save(); ctx.translate(d * 13, -22); ctx.rotate(d * (0.16 + kick * 0.5) + Math.sin(t * 6) * 0.04); oval(0, -26, 10, 27, '#fffdf8', 4, 1); if (front) oval(0, -24, 4.5, 18, '#ffc7d2', 0, 1); ctx.restore(); }
    oval(0, 40, 35, 32, '#6d5a78', 4, 1); star(0, 42, 13, '#ffb35c', 3); oval(0, 0, 33, 29, '#fffdf8', 4, 1);
    if (front) { for (const d of [-1, 1]) { mood === 'cry' ? eyes('sad', 0, 12) : 0; } if (mood !== 'cry') { roundBox(-25, -9, 22, 14, 5, INK, 0); roundBox(3, -9, 22, 14, 5, INK, 0); stroke([[-5, -4], [5, -4]], 4); stroke([[-20, -5], [-15, -5]], 3, '#fff'); stroke([[8, -5], [13, -5]], 3, '#fff'); } dot(0, 8, 3.4, '#ff8fa3', 2.6); mouth(mood === 'cry' ? 'sad' : 'joy', 13, 0.7); }
    else { stroke([[-31, -6], [0, -2], [31, -6]], 9); stroke([[-31, -6], [0, -2], [31, -6]], 4.5, RED); oval(side * -4, 18, 4, 3, '#ffc7d2', 0, 1); }
    ctx.restore();
    gun(x + (front ? 0 : 10), y + (front ? 32 : 10) - bob, rot, { load, kick, pump, solo, t });
    for (const [a, w] of [[-14, 8], [26 + 18 * (1 - pump) - kick * 16, 8]]) { const c = Math.cos(rot), n = Math.sin(rot); oval(x + (front ? 0 : 10) + c * a, y + (front ? 32 : 10) - bob + n * a, w, w, '#fffdf8', 3.6, 1); }
  }
  function shell(x, y, on, s = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); roundBox(-8, -13, 16, 22, 4, on ? RED : 'rgba(255,255,255,.5)', 3.2); roundBox(-9, 5, 18, 8, 3, on ? '#ffd95a' : 'rgba(255,255,255,.5)', 3.2); ctx.restore(); }

  // 공연장. mood 0~1에 따라 조명이 살아난다
  const HALL = [['#d9cdf2', '#c4b3e8', '#a893d6'], ['#cfe3f7', '#b2cdee', '#8fb0dc'], ['#fbd3da', '#f3b6c4', '#d893ab'], ['#cdebdc', '#a9d8c2', '#83bba3']];
  function hall(l, t, r, b, lv, time, mood, beat) {
    const S = HALL[Math.floor((lv - 1) / 2) % 4];
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    for (let i = 0; i < 4; i++) { const x = 60 + i * 120, a = Math.sin(time * 1.1 + i * 1.7) * 0.4; ctx.save(); ctx.globalAlpha = 0.1 + mood * 0.28; ctx.translate(x, Math.min(t, 0) - 20); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(70, 420); ctx.lineTo(-70, 420); ctx.closePath(); ctx.fillStyle = STICK[(i + lv) % 6]; ctx.fill(); ctx.restore(); }
    const flags = []; for (let x = l; x <= r + 30; x += 30) flags.push([x, 92 + Math.sin(x / 48) * 10]); stroke(flags, 3); flags.forEach(([x, y], i) => dot(x, y + 7, 6, mood > i % 3 * 0.25 ? STICK[i % 6] : '#efe6f5'));
    [[S[1], 178], [S[2], 242], [S[1], 306]].forEach(([c, y]) => { ctx.fillStyle = c; ctx.fillRect(l, y, r - l, 90); });
  }
  function stageFloor(l, r, b, beat) {
    ctx.fillStyle = '#c98d63'; ctx.fillRect(l, 352, r - l, 34); ctx.fillStyle = '#efc797'; ctx.fillRect(l, 372, r - l, b - 372);
    for (let y = 412; y < b; y += 40) stroke([[l, y], [r, y]], 2.4, 'rgba(140,90,60,.32)');
    for (let x = 34; x < 480; x += 59) { dot(x, 362, 6 + beat * 2, '#fff6c9'); }
    stroke([[l, 352], [r, 352]], 4); stroke([[l, 373], [r, 373]], 4);
  }
  // 정전: 돌아다니는 조명 둘만 밝다
  function blackout(l, t, r, b, spots, k) {
    ctx.save(); for (const [x, y, q] of spots) { ctx.beginPath(); ctx.rect(l, t, r - l, b - t); ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU); ctx.clip('evenodd'); } ctx.globalAlpha = 0.58 * k; ctx.fillStyle = '#2f2440'; ctx.fillRect(l, t, r - l, b - t); ctx.restore();
  }
  function glare(x, y) { for (const d of [-1, 1]) stroke([[x + d * 4, y - 3], [x + d * 13, y - 8]], 5, '#ff6a55'); }
  function sight(x, y, r, hot, t) {
    ctx.save(); ctx.translate(x, y); ctx.setLineDash([13, 11]); ctx.lineDashOffset = -t * 30;
    for (const [w, c] of [[7, INK], [3.4, hot ? '#ff8a7a' : '#fffdf8']]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
    ctx.setLineDash([]); for (const [w, c] of [[8, INK], [4, hot ? '#ff8a7a' : '#fffdf8']]) { stroke([[-9, 0], [9, 0]], w, c); stroke([[0, -9], [0, 9]], w, c); } ctx.restore();
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    now: () => ctx,
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, plunger, tomato, fan, member, mic, micStand, runner, drummer, pianist, gun, bunny, shell, hall, stageFloor, blackout, glare, sight,
  };
})();
