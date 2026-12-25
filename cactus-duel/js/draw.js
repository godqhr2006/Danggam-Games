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

  const SKY = [['#ffe9c4', '#ffd49a', '#f2c489'], ['#ffd9c9', '#ffbfa3', '#edb48c'], ['#d6ecf2', '#f7dfae', '#e8c98e'], ['#d5cdf0', '#c7a9cf', '#d9ae9c']];
  function desert(l, t, r, b, lv, time) {
    const S = SKY[Math.floor((lv - 1) / 5) % 4];
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    dot(240, 236, 74, 'rgba(255,255,255,.35)'); dot(240, 236, 54, '#fff6d8');
    const hill = (y, a, q, c, line) => { ctx.beginPath(); ctx.moveTo(l, b); for (let x = l; x <= r + 24; x += 24) ctx.lineTo(x, y + Math.sin(x / a + q) * 16); ctx.lineTo(r + 24, b); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); if (line) { ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); } };
    ctx.beginPath(); for (const [x, w, h] of [[70, 74, 92], [408, 90, 70]]) { ctx.moveTo(x - w * 0.6, 330); ctx.lineTo(x - w * 0.42, 330 - h); ctx.lineTo(x + w * 0.42, 330 - h); ctx.lineTo(x + w * 0.6, 330); } ctx.fillStyle = S[1]; ctx.fill();
    hill(322, 110, 1, S[1]); hill(372, 160, 0, S[2], true);
    const w = r - l + 120, x = l - 60 + (time * 60) % w; ctx.save(); ctx.translate(x, 392 - Math.abs(Math.sin(time * 3)) * 9); ctx.rotate(time * 3); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(0, 0, 13, 6, i * 0.8, 0, TAU); ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(130,90,60,.6)'; ctx.stroke(); } ctx.restore();
  }

  // 물통처럼 채워지는 물방울 셋
  function drops(x, y, n, t) {
    for (let i = 0; i < 3; i++) { const on = i < n, q = x + (i - 1) * 21, s = on && n > 2 ? 1.12 + Math.sin(t * 9 + i) * 0.1 : 1; ctx.save(); ctx.translate(q, y); ctx.scale(s, s); ctx.beginPath(); ctx.moveTo(0, -12); ctx.bezierCurveTo(9, -1, 9, 9, 0, 9); ctx.bezierCurveTo(-9, 9, -9, -1, 0, -12); paint(on ? '#6fc3f5' : 'rgba(255,255,255,.75)', 3); if (on) dot(-2, 3, 1.8, '#fff', 2.6); ctx.restore(); }
  }
  function cupOf(x, y, s = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); stroke([[4, -12], [9, -30]], 7); stroke([[4, -12], [9, -30]], 3, '#ff9aa5'); poly([[-13, -14], [13, -14], [9, 16], [-9, 16]], '#cfeaf7', 3.4, 1); poly([[-10, -3], [10, -3], [8, 13], [-8, 13]], '#6fc3f5', 0, 1); ctx.restore(); }
  function gun(x, y, s = 1, big = false) { ctx.save(); ctx.translate(x, y); ctx.scale(s * (big ? 1.35 : 1), s * (big ? 1.35 : 1)); poly([[-12, 2], [-2, 2], [-5, 19], [-15, 17]], '#ffb52e', 3.4, 2); roundBox(-17, -10, 34, 15, 6, big ? '#ff8a7a' : '#ffd95a', 3.4); roundBox(16, -6, 12, 8, 3, '#ff9d3c', 3.2); oval(-3, -15, 9, 7, '#8fd3fa', 3, 1); ctx.restore(); }
  function umbrella(x, y, s = 1, open = 1) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); stroke([[-26, 0], [2, 0]], 6); ctx.scale(Math.max(0.25, open), 1 - (1 - open) * 0.6); ctx.beginPath(); ctx.moveTo(0, -46); ctx.quadraticCurveTo(38, -34, 38, 0); ctx.quadraticCurveTo(38, 34, 0, 46); for (const [a, b] of [[23, 46], [0, 23], [-23, 0], [-46, -23]]) ctx.quadraticCurveTo(10, (a + b) / 2, 0, a); ctx.closePath(); paint('#ff9ab0', 4); stroke([[2, -23], [24, -18], [35, -7]], 3); stroke([[2, 23], [24, 18], [35, 7]], 3); ctx.restore(); }

  // [몸 색, 줄무늬, 꽃, 너비, 키]
  const LOOK = { me: ['#8fd07a', '#6fb45c', '#ff9ecb', 37, 84], greedy: ['#c5d063', '#a5b047', '#ffd040', 52, 86], hasty: ['#7cc8a0', '#58a982', '#ff6b57', 32, 104], shy: ['#b5dfa9', '#94c589', '#fff', 35, 72], mimic: ['#8fc3d9', '#6da6bf', '#c9b0f2', 38, 88], boss: ['#6fae62', '#558f4a', '#ffd95a', 58, 118] };
  // act: 지금 자세, pop: 자세가 바뀐 뒤 0~1, face: '' | hurt | happy | sad
  function cactus(kind, x, y, { act = '', pop = 1, dir = 1, face = '', t = 0, big = false, wet = 0, hint = false } = {}) {
    const [c, line, flower, w, h] = LOOK[kind], sway = Math.sin(t * 3 + x) * 0.025, kick = 1 - Math.min(1, pop), lean = act === 'shoot' ? 0.1 : act === 'drink' ? -0.13 : act === 'guard' ? 0.05 : 0;
    dot(x, y + 3, w + 14, 'rgba(110,70,40,.28)', 9);
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.rotate(sway + lean * (hint ? 0.8 : 1) + (face === 'hurt' ? -0.22 : 0));
    const sq = act === 'guard' ? 0.06 : 0; ctx.scale(1 + kick * 0.12 + sq, 1 - kick * 0.12 - sq);
    const arm = (q, up) => { const p = q < 0 ? [[-w + 6, -h * 0.42], [-w - 14, -h * 0.4], [-w - 16, -h * (up ? 0.75 : 0.6)]] : [[w - 6, -h * 0.4], [w + 12, -h * 0.4]]; stroke(p, 25); stroke(p, 17, c); };
    arm(-1, face === 'happy'); if (act) arm(1); else { const p = [[w - 6, -h * 0.36], [w + 14, -h * 0.34], [w + 16, -h * (face === 'happy' ? 0.72 : 0.54)]]; stroke(p, 25); stroke(p, 17, c); }
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w, -h + w); ctx.arc(0, -h + w, w, Math.PI, 0); ctx.lineTo(w, 0); ctx.quadraticCurveTo(0, 9, -w, 0); ctx.closePath(); paint(c, 4);
    for (const q of [-0.5, 0.5]) stroke([[q * w, -h + w * 0.35], [q * w * 1.1, -h * 0.72]], 3.4, line), stroke([[q * w * 1.1, -16], [q * w * 1.05, -5]], 3.4, line);
    if (kind === 'boss') poly([[-24, -h + 6], [-28, -h - 24], [-11, -h - 10], [0, -h - 32], [11, -h - 10], [28, -h - 24], [24, -h + 6]], '#ffd95a', 4, 1);
    else { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - 1.57; oval(Math.cos(a) * 9, -h - 4 + Math.sin(a) * 8, 6.4, 6.4, flower, 2.8, i); } dot(0, -h - 4, 4.5, '#ffb52e'); }
    const ey = -h * 0.56, d = Math.min(17, w * 0.42);
    for (const q of [-1, 1]) {
      const X = q * d + 3;
      if (face === 'hurt') { stroke([[X - 5, ey - 5], [X + 5, ey + 5]], 3.6); stroke([[X + 5, ey - 5], [X - 5, ey + 5]], 3.6); }
      else if (face === 'happy') stroke([[X - 6, ey + 2], [X, ey - 5], [X + 6, ey + 2]], 3.6);
      else { dot(X, ey, 4, INK, act === 'shoot' ? 3 : 5.4); dot(X + 1.4, ey - 2, 1.5, '#fff'); if (kind === 'hasty' || kind === 'boss' || act === 'shoot') stroke([[X - q * 7, ey - 8], [X + q * 6, ey - 13]], 3.6); if (kind === 'shy') stroke([[X - q * 6, ey - 13], [X + q * 6, ey - 8]], 3); }
      dot(X + q * 7, ey + 10, 5, 'rgba(255,100,115,.45)', 3.4);
    }
    if (face === 'hurt' || face === 'sad') oval(3, ey + 15, 5, 5, '#b8505a', 3, 1); else if (act === 'drink') oval(8, ey + 11, 4, 4, '#b8505a', 2.8, 1); else stroke([[-3, ey + 10], [3, ey + 14], [9, ey + 10]], 3.2);
    if (kind === 'greedy') stroke([[-3, ey + 22], [3, ey + 24], [9, ey + 22]], 2.6, line);
    if (kind === 'me') { oval(0, -h + 14, w + 10, 7, '#c98d5a', 3.6, 1); smooth([[-21, -h + 12], [-19, -h - 14], [-6, -h - 11], [6, -h - 11], [19, -h - 14], [21, -h + 12]]); paint('#d9a06b', 3.6); stroke([[-19, -h + 6], [19, -h + 6]], 5, '#ff9aa5'); }
    if (wet > 0) for (let i = 0; i < 5; i++) dot(-w + 8 + i * w * 0.45, -h * 0.8 + ((t * 90 + i * 37) % (h * 0.7)), 3, '#6fc3f5', 5);
    const s = hint ? 0.8 : 1, hx = w + 20, hy = -h * 0.42;
    if (act === 'drink') cupOf(hx - 2, hy - 8 - (hint ? 0 : 8), s); else if (act === 'guard') umbrella(hx + 14, hy, s, hint ? 0.35 : 1); else if (act === 'shoot') gun(hx + 10 - kick * 12, hy - 2, s, big);
    ctx.restore();
  }
  // 물줄기. u: 뻗은 정도 0~1
  function jet(x0, x1, y, u, big, t) {
    const n = 14, p = []; for (let i = 0; i <= n; i++) { const k = i / n * u; p.push([x0 + (x1 - x0) * k, y - Math.sin(k * Math.PI) * 16 + Math.sin(i * 1.7 + t * 40) * (big ? 4 : 2)]); }
    stroke(p, big ? 34 : 17); stroke(p, big ? 26 : 10, '#6fc3f5'); stroke(p, big ? 9 : 3.5, '#d9f2ff');
  }
  function button(x, y, w, h, act, { on = false, able = true, full = false, down = 0, t = 0 } = {}) {
    const q = on || down > 0 ? 4 : 0;
    roundBox(x - w / 2, y - h / 2 + 6, w, h, 20, INK, 4);
    roundBox(x - w / 2, y - h / 2 + q, w, h, 20, !able ? '#ddd3cc' : on ? '#fff27a' : { drink: '#cfeaf7', guard: '#ffd9e2', shoot: full ? '#ffb3a6' : '#fff0bf' }[act], 4);
    ctx.globalAlpha = able ? 1 : 0.35; const Y = y + q - 9;
    if (act === 'drink') cupOf(x, Y + 5, 1.05); else if (act === 'guard') { ctx.save(); ctx.translate(x, Y + 6); ctx.rotate(-1.57); umbrella(-8, 0, 0.62); ctx.restore(); } else gun(x - 4, Y + 3 + (full ? Math.sin(t * 20) * 1.5 : 0), 1.1, full);
    ctx.font = '900 17px "Jua","Malgun Gothic",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.fillText({ drink: '마시기', guard: '우산', shoot: full ? '대포!' : '쏘기' }[act], x, y + q + h / 2 - 15); ctx.globalAlpha = 1;
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    now: () => ctx,
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, desert, drops, cupOf, gun, umbrella, cactus, jet, button,
  };
})();
