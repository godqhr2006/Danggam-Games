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

  // 밝은 부엌. 고양이는 식탁 너머에 앉는다
  function room(l, t, r, b, lv) {
    const S = [['#ffe6c7', '#ffd9ae'], ['#d9ecd0', '#c8e2bd'], ['#dbe4fa', '#cad6f5'], ['#f9d9e2', '#f5c9d5']][Math.floor((lv - 1) / 4) % 4];
    ctx.fillStyle = S[0]; ctx.fillRect(l, t, r - l, b - t);
    ctx.fillStyle = S[1]; for (let x = Math.floor(l / 64) * 64; x < r; x += 64) ctx.fillRect(x, t, 30, 345 - t);
    roundBox(150, 62, 180, 118, 14, '#cfeaf7', 4); stroke([[240, 64], [240, 178]], 4); stroke([[152, 121], [328, 121]], 4);
    ctx.fillStyle = '#e9bd8a'; ctx.fillRect(l, 338, r - l, b - 338); ctx.fillStyle = '#dba974'; ctx.fillRect(l, 338, r - l, 13);
    stroke([[l, 338], [r, 338]], 4); for (let y = 408; y < b; y += 74) stroke([[l, y], [r, y]], 3, 'rgba(160,105,60,.28)');
  }

  const FUR = { cheese: ['#ffd08a', '#e59b4c', '#ee7d5c'], sleepy: ['#d9d2de', '#a9a0b3', '#7a86d6'], sharp: ['#6f6677', '#504858', '#58b98a'] };
  // eye: open | droop | shut, look: 쳐다보는 곳, k: 눈꺼풀 0~1, mood: '' | found | empty
  function cat(kind, x, y, { eye = 'open', k = 0, look = [x, y + 200], mood = '', t = 0 } = {}) {
    const [fur, dark, scarf] = FUR[kind], dark2 = kind === 'sharp' ? '#fff' : INK, bob = Math.sin(t * 2.5 + x) * 1.5;
    ctx.save(); ctx.translate(x, y + bob);
    oval(0, 66, 42, 44, fur, 4, 1); dot(0, 78, 22, 'rgba(255,255,255,.7)', 26);
    for (const q of [-1, 1]) { poly([[q * 46, -8], [q * 42, -56], [q * 10, -36]], fur, 4, q + 2); poly([[q * 38, -22], [q * 36, -44], [q * 20, -34]], '#ffb9c0', 0, 1); }
    oval(0, 0, 50, 40, fur, 4, 2);
    for (const q of [-1, 0, 1]) stroke([[q * 11, -37 + Math.abs(q) * 2], [q * 9, -26]], 4.5, dark);
    smooth([[-32, 32], [0, 44], [32, 32], [30, 44], [0, 54], [-30, 44]]); paint(scarf, 3.4);
    const d = Math.atan2(look[1] - y, look[0] - x), ex = Math.cos(d) * 4.5, ey = Math.sin(d) * 4;
    for (const q of [-1, 1]) {
      if (mood === 'empty') { stroke([[q * 19 - 6, -10], [q * 19 + 6, -1]], 4, dark2); stroke([[q * 19 + 6, -10], [q * 19 - 6, -1]], 4, dark2); continue; }
      if (mood === 'found') { stroke([[q * 19 - 8, -2], [q * 19, -10], [q * 19 + 8, -2]], 4, dark2); continue; }
      if (eye === 'shut') { stroke([[q * 19 - 10, -6], [q * 19, 0], [q * 19 + 10, -6]], 4.4, dark2); continue; }
      ctx.save(); ctx.beginPath(); ctx.ellipse(q * 19, -5, 12, 13, 0, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip();
      ctx.beginPath(); ctx.arc(q * 19 + ex, -5 + ey, 7.4, 0, TAU); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.arc(q * 19 + ex + 2, -8 + ey, 2.4, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.fillStyle = fur; ctx.fillRect(q * 19 - 14, -20, 28, 27 * k); ctx.restore();
      ctx.beginPath(); ctx.ellipse(q * 19, -5, 12, 13, 0, 0, TAU); ctx.lineWidth = 3.6; ctx.strokeStyle = INK; ctx.stroke();
      if (k > 0.05) stroke([[q * 19 - 12, -19 + 27 * k], [q * 19 + 12, -19 + 27 * k]], 3.4);
    }
    poly([[-4, 7], [4, 7], [0, 12]], '#ff8a92', 2.4, 1);
    if (mood === 'empty') oval(0, 20, 6, 7, '#b8505a', 3, 1); else stroke([[-8, 15], [-4, 19], [0, 14], [4, 19], [8, 15]], 3, dark2);
    for (const q of [-1, 1]) { stroke([[q * 32, 9], [q * 52, 5]], 2.4, dark2 === INK ? INK : '#d8d0de'); stroke([[q * 32, 14], [q * 52, 16]], 2.4, dark2 === INK ? INK : '#d8d0de'); }
    if (eye === 'shut' && !mood) for (let i = 0; i < 3; i++) { const u = (t * 0.7 + i / 3) % 1; ctx.globalAlpha = 1 - u; text('z', 40 + u * 24, -40 - u * 34, 18 + u * 12, '#d6e8ff'); } ctx.globalAlpha = 1;
    ctx.restore();
  }
  function chick(x, y, s = 1, { t = 0, mood = '' } = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    for (const q of [-1, 1]) oval(q * 20, 5 + Math.sin(t * 14) * (mood === 'joy' ? 6 : 0), 7, 10, '#ffd040', 3.2, q + 2);
    oval(0, 0, 21, 20, '#ffe05e', 3.8, 1); stroke([[0, -19], [-4, -27]], 3.4); stroke([[1, -19], [5, -26]], 3.4);
    for (const q of [-1, 1]) { if (mood === 'joy') stroke([[q * 8 - 4, -3], [q * 8, -7], [q * 8 + 4, -3]], 3); else { dot(q * 8, -4, 3, INK, 4); dot(q * 8 + 1, -6, 1.1, '#fff'); } dot(q * 14, 3, 3.6, 'rgba(255,100,115,.5)', 2.6); }
    poly([[-5, 1], [5, 1], [0, 8]], '#ff9d3c', 2.8, 1); ctx.restore();
  }
  const CUPS = ['#ff9aa5', '#8ec9f5', '#a5dc92', '#ffc46b', '#c9b0f2'];
  // 뒤집힌 컵. 우리 쪽에는 창문이 있어 병아리가 보인다. open: 들린 정도 0~1
  function cup(x, y, c, { open = 0, w = 1, t = 0, mood = '', sel = false } = {}) {
    dot(x, y + 40, 40 * w, 'rgba(90,55,30,.28)', 10);
    if (open > 0 && c.chick) chick(x, y + 18 - (mood === 'joy' ? Math.abs(Math.sin(t * 9)) * 12 : 0), 1, { t, mood });
    ctx.save(); ctx.translate(x + open * 26, y - open * 74); ctx.rotate(open * 0.35); ctx.scale(w, w);
    smooth([[-26, -36], [-31, 0], [-38, 38], [0, 44], [38, 38], [31, 0], [26, -36], [0, -41]]); paint(CUPS[c.id % 5], sel ? 6 : 4);
    stroke([[-35, 26], [0, 32], [35, 26]], 6, 'rgba(255,255,255,.65)');
    if (!open) { ctx.save(); ctx.beginPath(); ctx.ellipse(0, 2, 19, 20, 0, 0, TAU); ctx.fillStyle = c.chick ? '#fff6d8' : 'rgba(91,58,50,.35)'; ctx.fill(); ctx.clip(); if (c.chick) chick(0, 7 + Math.sin(t * 5) * 1.5, 0.82, { t }); ctx.restore(); ctx.beginPath(); ctx.ellipse(0, 2, 19, 20, 0, 0, TAU); ctx.lineWidth = 3.4; ctx.strokeStyle = INK; ctx.stroke(); }
    ctx.restore();
  }
  function gaze(x0, y0, x1, y1, bad, t) {
    ctx.save(); ctx.setLineDash([2, 13]); ctx.lineDashOffset = -t * 30; stroke([[x0, y0], [x1, y1]], 9); stroke([[x0, y0], [x1, y1]], 5, bad ? '#ff7a66' : '#fff'); ctx.restore();
  }
  function bell(x, y, q, on) {
    dot(x, y + 30, 40, 'rgba(90,55,30,.28)', 9); roundBox(x - 38, y + 17, 76, 13, 6, '#a9714a', 4);
    ctx.beginPath(); ctx.moveTo(x - 32, y + 18); ctx.quadraticCurveTo(x - 32, y - 18 + q, x, y - 18 + q); ctx.quadraticCurveTo(x + 32, y - 18 + q, x + 32, y + 18); ctx.closePath(); paint(on ? '#ffd95a' : '#ddd3cc', 4);
    dot(x - 12, y - 1, 4, 'rgba(255,255,255,.8)', 8); oval(x, y - 24 + q, 7, 6, on ? '#ff9aa5' : '#c5b9b1', 3.6, 1);
  }

  window.Draw = {
    begin(c, t, ratio = 2) { ctx = c; boil = Math.floor(t * 7); dpr = ratio; },
    now: () => ctx,
    paint, oval, poly, stroke, text, roundBox, heart, star, dot, room, cat, chick, cup, gaze, bell,
  };
})();
