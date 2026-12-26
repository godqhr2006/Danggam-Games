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

  // 같은 그림은 한 번만 그려 두고 다시 쓴다. 떨리는 선은 세 장을 돌려 쓴다
  let cache = new Map(), cacheAt = 0;
  function sprite(name, x, y, s, fn, rot = 0, grow = 1) {
    if (cacheAt !== dpr || cache.size > 500) { cache = new Map(); cacheAt = dpr; }
    const key = name + '|' + s.toFixed(1) + '|' + boil % 3, half = s * 0.75;
    let c = cache.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = Math.ceil(half * 2 * dpr);
      const main = ctx; ctx = c.getContext('2d'); ctx.scale(dpr, dpr); ctx.translate(half, half);
      fn(0, 0, s);
      ctx = main; cache.set(key, c);
    }
    if (!rot && grow === 1) { ctx.drawImage(c, x - half, y - half, half * 2, half * 2); return; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(grow, grow); ctx.drawImage(c, -half, -half, half * 2, half * 2); ctx.restore();
  }
  /* ---------- 표시 ---------- */
  const COLOR = { h: '#ff8a92', v: '#6fb7f2', V: '#ffd24a', A: '#7fd08a', Z: '#b58cf0', O: '#ffa65c' };
  const PATH = {
    h: [[-1, 0], [1, 0]], v: [[0, -1], [0, 1]], V: [[-0.85, -0.8], [0, 0.85], [0.85, -0.8]], A: [[-0.85, 0.8], [0, -0.85], [0.85, 0.8]],
    Z: [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]], O: Array.from({ length: 25 }, (_, i) => [Math.sin(i / 24 * TAU) * 0.9, -Math.cos(i / 24 * TAU) * 0.9]),
  };
  function mark(m, x, y, s) { const p = PATH[m].map(q => [x + q[0] * s, y + q[1] * s]); stroke(p, s * 0.5 + 5); stroke(p, s * 0.5, COLOR[m]); }
  // 그리고 있는 선. k: 남은 진하기
  function trail(pts, color, k = 1, w = 13) { if (pts.length < 2) return; ctx.globalAlpha = k; stroke(pts, w + 6); stroke(pts, w, color); stroke(pts, w * 0.35, 'rgba(255,255,255,.75)'); ctx.globalAlpha = 1; }
  // 머리 위 말풍선. 맨 앞 표시는 크게, 다음 표시는 작게
  const bubbleW = n => 36 + (n > 1 && 4) + Math.min(3, n - 1) * 17 + (n > 4 ? 14 : 0);
  function bubble(x, y, marks, { hide = false, jolt = 0, danger = false } = {}) {
    if (!marks.length) return; const rest = Math.min(3, marks.length - 1), more = marks.length - 1 - rest, w = bubbleW(marks.length), s = 1 + jolt * 0.25;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); roundBox(-w / 2, -17, w, 34, 12, danger ? '#ffe0dc' : '#fffdf8', 3.4);
    const l = -w / 2 + 18;
    if (hide) for (const q of [-1, 0, 1]) dot(q * 8, 0, 3, INK);
    else { mark(marks[0], l, 0, 10); for (let i = 1; i <= rest; i++) mark(marks[i], l + 8 + i * 17, 2, 4.6); if (more) for (const q of [0, 1]) dot(l + 22 + rest * 17 + q * 6, 4, 2, INK); }
    ctx.restore();
  }

  /* ---------- 밤 들판 ---------- */
  function night(l, t, r, b, time, warm) {
    ctx.fillStyle = '#a7a6de'; ctx.fillRect(l, t, r - l, b - t);
    oval(240, 372, 262, 268, '#b9b9ea', 0, 1); dot(240, 372, 176, '#cbcaf3', 182); ctx.globalAlpha = 0.6 + Math.sin(time * 1.5) * 0.08; dot(240, 372, 104, warm ? '#ffd9d2' : '#fff1cf', 96); ctx.globalAlpha = 1;
    for (let i = 0; i < 46; i++) { const x = l + (i * 197.3 % (r - l)), y = t + (i * 131.7 % (b - t)), d = Math.hypot(x - 240, y - 372); if (d < 120) continue; const k = 0.6 + Math.sin(time * 2 + i) * 0.4;
      if (i % 3) { stroke([[x - 5, y - 6], [x - 2, y]], 2.6, 'rgba(98,104,170,.5)'); stroke([[x + 5, y - 6], [x + 2, y]], 2.6, 'rgba(98,104,170,.5)'); } else { ctx.globalAlpha = 0.45 + k * 0.4; dot(x, y, 2 + k * 2, '#fff6c9'); ctx.globalAlpha = 1; } }
  }

  // 잠든 아기 곰. wake: 0~1 놀라서 뒤척이는 중
  function bed(x, y, { t = 0, wake = 0, cry = false } = {}) {
    const br = Math.sin(t * 2.2) * 2; dot(x, y + 34, 66, 'rgba(80,75,140,.3)', 14);
    roundBox(x - 58, y - 38, 116, 76, 24, '#ffe3b8', 4); oval(x, y - 20, 40, 18, '#fff', 3.2, 4);
    ctx.save(); ctx.translate(x + (wake ? Math.sin(t * 40) * wake * 4 : 0), y - 18 - wake * 8);
    for (const q of [-1, 1]) { oval(q * 21, -17, 10, 10, '#c98f5f', 3.6, q + 2); dot(q * 21, -16, 5, '#f3c9a0'); }
    oval(0, 0, 30, 25, '#c98f5f', 4, 1); dot(0, 8, 13, '#f6dcbc', 9); oval(0, 3, 4.5, 3.4, INK, 0, 1);
    for (const q of [-1, 1]) { if (wake || cry) { dot(q * 13, -3, 4, INK, 5); dot(q * 13 + 1.4, -5, 1.5, '#fff'); if (cry) oval(q * 17, 8 + (t * 20 + q * 4 + 4) % 10, 3.4, 5, '#8fd3fa', 2, 1); } else stroke([[q * 13 - 5, -3], [q * 13, 0], [q * 13 + 5, -3]], 3); dot(q * 20, 6, 5, 'rgba(255,100,115,.5)', 3.4); }
    if (wake || cry) oval(0, 12, 5, 5, '#e8705a', 2.6, 1); else stroke([[-4, 9], [0, 12], [4, 9]], 2.6);
    ctx.restore();
    smooth([[x - 60, y + 4 - br], [x - 30, y - br], [x, y + 3 - br], [x + 30, y - br], [x + 60, y + 4 - br], [x + 62, y + 26], [x + 50, y + 42], [x, y + 44], [x - 50, y + 42], [x - 62, y + 26]]); paint('#8fb8ee', 4);
    for (const [a, b] of [[-36, 24], [-10, 14], [14, 30], [40, 18]]) star(x + a, y + b, 5.5, '#fff2a8', 0);
    if (!wake && !cry) for (let i = 0; i < 2; i++) { const k = (t * 0.45 + i / 2) % 1; ctx.globalAlpha = Math.min(1, (1 - k) * 2); text('z', x + 34 + k * 14, y - 42 - k * 30, 13 + k * 9, '#fff'); ctx.globalAlpha = 1; }
  }

  // 별 지팡이를 든 양. cast: 1에서 0으로 줄며 휘두른다
  function sheep(x, y, { t = 0, cast = 0, color = '#ffe14d', mood = 'idle', size = 1 } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(size, size); const hop = cast * 9 + (mood === 'joy' ? Math.abs(Math.sin(t * 7)) * 8 : 0); dot(0, 26, 19, 'rgba(80,75,140,.3)', 5); ctx.translate(0, -hop); ctx.rotate(Math.sin(cast * 6) * 0.16);
    for (const q of [-1, 1]) stroke([[q * 8, 16], [q * 8, 25]], 7);
    ctx.save(); ctx.translate(17, 6); ctx.rotate(0.45 - cast * 1.5 + Math.sin(t * 2) * 0.06); stroke([[0, 4], [0, -26]], 7); stroke([[0, 4], [0, -26]], 3, '#ffe3b8'); if (cast > 0) { ctx.globalAlpha = 0.5 * cast; dot(0, -32, 22, color); ctx.globalAlpha = 1; } star(0, -32, 11 + cast * 5, cast > 0 ? color : '#ffe14d', 3, t); ctx.restore();
    const W = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; W.push([Math.cos(a) * 16, 6 + Math.sin(a) * 12]); }
    ctx.beginPath(); W.forEach(p => { ctx.moveTo(p[0] + 8, p[1]); ctx.arc(p[0], p[1], 8, 0, TAU); }); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = '#fffaf0'; ctx.fill(); dot(0, 6, 18, '#fffaf0', 14);
    for (const q of [-1, 1]) { ctx.save(); ctx.translate(q * 15, -8); ctx.rotate(q * 0.5); oval(q * 4, 2, 8, 4.6, '#f3cdb8', 3, q + 2); ctx.restore(); }
    oval(0, -7, 14.5, 13.5, '#ffe6d6', 3.6, 1);
    for (const q of [-1, 1]) { if (mood === 'joy') stroke([[q * 6 - 3, -6], [q * 6, -9], [q * 6 + 3, -6]], 2.6); else if (mood === 'sad') { dot(q * 6, -7, 2.4, INK, 3); stroke([[q * 9, -12], [q * 4, -14]], 2.2); } else { dot(q * 6, -7, 2.5, INK, 3.4); dot(q * 6 + 0.8, -8.4, 1, '#fff'); } dot(q * 10, -2, 3, 'rgba(255,100,115,.5)', 2.2); }
    if (cast > 0.2 || mood === 'joy') oval(0, 0, 3.4, 3.6, '#e8705a', 2, 1); else stroke(mood === 'sad' ? [[-3, 1], [0, -1], [3, 1]] : [[-3, -1], [0, 1], [3, -1]], 2.2);
    smooth([[-14, -14], [-10, -27], [4, -36], [19, -32], [25, -20], [16, -22], [14, -14], [0, -18]]); paint('#a998ee', 3.4); stroke([[-14, -14], [0, -18], [14, -14]], 7); stroke([[-14, -14], [0, -18], [14, -14]], 3.4, '#fff'); oval(25, -18, 5, 5, '#fff2a8', 2.8, 2);
    ctx.restore();
  }

  /* ---------- 시끄러운 친구들 ---------- */
  const COAT = { bunny: ['#fff6ee', '#ffd1dc'], chick: ['#ffe27a', '#ffb03c'], raccoon: ['#a9abc0', '#e9e9f3'], mole: ['#9b7f86', '#f7c3c3'], owl: ['#c9a27c', '#f6e2c4'], boss: ['#fff3e2', '#ff7d6b'] };
  // mood: loud | hit | yawn | sleep
  function body(kind, mood, beat) {
    const [C, D] = COAT[kind], off = mood === 'yawn' || mood === 'sleep', bang = beat && !off;
    for (const q of [-1, 1]) oval(q * 9, 22, 7, 4.4, kind === 'chick' || kind === 'boss' || kind === 'owl' ? '#ffb03c' : C, 3.2, q + 2);
    if (kind === 'bunny') for (const q of [-1, 1]) { ctx.save(); ctx.translate(q * 9, -17); ctx.rotate(q * (off ? 1.5 : bang ? 0.4 : 0.12)); oval(0, -13, 6.5, 15, C, 3.4, q + 2); dot(0, -12, 3, D, 9); ctx.restore(); }
    if (kind === 'raccoon') { ctx.save(); ctx.translate(-18, 14); ctx.rotate(0.9); oval(0, 9, 7, 13, C, 3.2, 3); stroke([[-6, 8], [6, 8]], 4); stroke([[-5, 15], [5, 15]], 4); ctx.restore(); for (const q of [-1, 1]) oval(q * 15, -18, 7, 8, C, 3.4, q + 2); }
    if (kind === 'owl') for (const q of [-1, 1]) poly([[q * 19, -12], [q * 17, -28], [q * 6, -20]], C, 3.4, q + 2);
    if (kind === 'mole') for (const q of [-1, 1]) oval(q * 17, -13, 5, 5, C, 3.2, q + 2);
    if (kind === 'boss') { for (const [a, b] of [[-26, -4], [-30, 6], [-26, 14]]) oval(a, b, 9, 6, '#7fb6a8', 3, 2); for (const [a, b] of [[-8, -25], [1, -29], [10, -25]]) oval(a, b, 6.5, 8, D, 3.4, a); }
    if (kind === 'chick') stroke([[0, -20], [-3, -28]], 3.4);
    oval(0, 0, 22, 23, C, 3.8, 1);
    if (kind === 'raccoon') for (const q of [-1, 1]) { ctx.save(); ctx.rotate(q * 0.25); dot(q * 9, -5, 8, '#6d6a86', 6); ctx.restore(); }
    else if (kind === 'owl') { for (const q of [-1, 1]) dot(q * 8, -6, 9, D); dot(0, 11, 12, D, 9); } else if (kind === 'boss') dot(0, 12, 13, '#ffe0b8', 8); else if (kind !== 'chick') dot(0, 11, 12, kind === 'bunny' ? '#ffe6ea' : D, 9);
    const eye = kind === 'raccoon' ? '#fff' : INK;
    for (const q of [-1, 1]) {
      if (mood === 'hit') { stroke([[q * 11, -9], [q * 5, -6], [q * 11, -3]], 2.8, eye); }
      else if (off) stroke([[q * 8 - 4, -6], [q * 8, -3], [q * 8 + 4, -6]], 2.8, eye);
      else { dot(q * 8, -5, 3.2, eye, 4); if (kind !== 'mole') stroke([[q * 13, -13], [q * 4, -10]], 2.8); }
      dot(q * 14, 2, 3.8, 'rgba(255,100,115,.5)', 2.7);
    }
    const open = mood === 'yawn' ? 8 : bang ? 5.5 : 3.5;
    if (kind === 'chick' || kind === 'owl' || kind === 'boss') { poly([[-6, 1], [6, 1], [0, mood === 'sleep' ? 6 : 3 + open * 1.4]], '#ffb03c', 2.8, 1); if (kind === 'boss') oval(0, 14, 4.5, 6, D, 2.6, 2); }
    else if (mood === 'sleep') stroke([[-3, 5], [0, 7], [3, 5]], 2.6); else { if (kind === 'mole') oval(0, -1, 5, 3.6, '#ff9aa5', 2.4, 1); oval(0, 7, open * 0.9, open, '#e8705a', 2.6, 1); if (kind === 'bunny' && mood !== 'yawn') { ctx.fillStyle = '#fff'; ctx.fillRect(-2, 7 - open + 1, 4, 3); } }
    if (off) return;
    const g = bang ? 0 : 9; // 악기: 한 박자마다 두드린다
    if (kind === 'bunny') for (const q of [-1, 1]) { oval(q * (9 + g), 17, 5, 10, '#ffd24a', 3, q + 2); }
    if (kind === 'raccoon') { oval(13, 17, 12, 8, '#8f94ad', 3.2, 1); stroke([[24, 16], [32, 13]], 6); stroke([[-14, 14 - g], [6, 12 - g * 0.6]], 7); stroke([[-14, 14 - g], [6, 12 - g * 0.6]], 3, '#ffe3b8'); }
    if (kind === 'mole') { poly([[4, 10], [24, 3 - g * 0.3], [28, 21 + g * 0.3], [4, 14]], '#ffd24a', 3, 1); }
    if (kind === 'owl') for (const q of [-1, 1]) { stroke([[q * 20, 16], [q * 24, 6 - g]], 5); oval(q * 25, 1 - g, 6.5, 8, q > 0 ? '#ff8a92' : '#7fd08a', 3, q + 2); }
    if (kind === 'chick' && bang) for (const q of [-1, 1]) stroke([[q * 25, -8], [q * 31, -12]], 3);
    if (kind === 'boss') for (const q of [-1, 1]) { ctx.save(); ctx.translate(q * 21, 4); ctx.rotate(q * (bang ? -1.7 : -0.4)); oval(0, 9, 6.5, 12, C, 3.4, q + 2); ctx.restore(); }
  }
  const SIZE = { bunny: 1, chick: 0.78, raccoon: 1.12, mole: 0.96, owl: 1.04, boss: 1.55 };
  function friend(x, y, kind, { t = 0, id = 0, mood = 'loud', grow = 1, rot = 0, size = 1 } = {}) {
    const s = SIZE[kind] * size, beat = Math.floor(t * 5 + id * 0.7) % 2, calm = mood === 'yawn' || mood === 'sleep', hop = calm ? 0 : Math.abs(Math.sin(t * 7 + id)) * 5;
    if (mood !== 'sleep') dot(x, y + 24 * s, 19 * s * grow, 'rgba(80,75,140,.3)', 5);
    sprite('f' + kind + mood + beat, x + (mood === 'hit' ? Math.sin(t * 60) * 3 : 0), y - hop, 92 * s, (a, c, z) => { ctx.save(); ctx.scale(z / 92, z / 92); body(kind, mood, beat); ctx.restore(); }, rot + (calm ? Math.sin(t * 3 + id) * 0.08 : Math.sin(t * 7 + id) * 0.07), grow);
  }
  // 두더지가 나올 자리. k: 0에서 1로 솟는다
  function mound(x, y, k, t) { oval(x + Math.sin(t * 40) * 1.6, y + 18, 22 + k * 5, 7 + k * 6, '#b08a78', 3.6, 2); for (const q of [-1, 0, 1]) dot(x + q * 11, y + 8 - Math.abs(Math.sin(t * 9 + q)) * 12 * k, 3.6, '#8f6c5f'); }
  // 구름을 타고 떠나는 잠든 친구
  function doze(x, y, kind, k, t) {
    const up = k * k * 90, a = Math.min(1, (1 - k) * 3); ctx.globalAlpha = a; y -= up;
    ctx.beginPath(); for (const [q, w, r] of [[-20, 22, 13], [20, 22, 13], [0, 24, 17]]) { ctx.moveTo(x + q + r, y + w); ctx.arc(x + q, y + w, r, 0, TAU); } ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fill();
    friend(x, y, kind, { t: t * 0.6, mood: 'sleep', rot: 0.25 }); text('z', x + 26, y - 24 - k * 16, 18, '#fff'); ctx.globalAlpha = 1;
  }
  function ring(x, y, r, k) { ctx.globalAlpha = (1 - k) * 0.75; ctx.beginPath(); ctx.arc(x, y, r * (1 - (1 - k) * (1 - k)), 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fill(); ctx.lineWidth = 5; ctx.setLineDash([12, 11]); ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    now: () => ctx, COLOR, PATH,
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, mark, trail, bubble, bubbleW, night, bed, sheep, friend, mound, doze, ring,
  };
})();
